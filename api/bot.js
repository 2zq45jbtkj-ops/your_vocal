/* 26.11: мост приложение → бот записи (vocal-bot /api/app_admin, /api/app_book).
   Приложение не всегда открыто внутри Telegram (иконка на экране, браузер) — тогда у него
   нет подписи Telegram, и бот отказывал. Здесь личность проверяется так же, как во всём
   приложении (подпись Telegram или ключ преподавателя), и бот получает свежую подпись
   от имени того же бота (TELEGRAM_BOT_TOKEN — тот же бот, через который открыто приложение). */
import { json, isAdminReq, verifiedTgId } from "./_db.js";
import { mentorHandler } from "./_mentor.js";
export const config = { runtime: "edge" };
var BOT = "https://vocal-bot.vercel.app/api/";
var PATHS = { app_admin: 1, app_book: 1, studio_sync: 1, app_extra: 1, slots: 1, mentor: 1 };
function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }
async function hmac(key, msg) {
  var k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg));
}
async function sign(user, token) {
  var p = { auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify(user) };
  var dcs = Object.keys(p).sort().map(function (k) { return k + "=" + p[k]; }).join("\n");
  var secret = await hmac(new TextEncoder().encode("WebAppData"), token);
  p.hash = hex(await hmac(new Uint8Array(secret), dcs));
  return new URLSearchParams(p).toString();
}
export default async function handler(req) {
  var url = new URL(req.url);
  var path = url.searchParams.get("path") || "";
  if (!PATHS[path]) return json({ ok: false, e: "path" }, 404);
  var token = process.env.TELEGRAM_BOT_TOKEN, admin = process.env.ADMIN_CHAT_ID;
  if (!token) return json({ ok: false, e: "Бот не настроен" }, 500);
  /* 14.12 (Коля): «Свободные окна» на странице-ссылке nikolaisept.vercel.app — то же свободное
     время, что видит новый клиент в приложении (как «Пробный режим»), но без входа.
     Отдаём только дни и время начала, без имён и занятых уроков. Записывает уже приложение. */
  if (path === "slots") {
    var cors = { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "public, max-age=60, s-maxage=60" };
    if (req.method === "OPTIONS") return new Response("", { status: 204, headers: Object.assign({ "access-control-allow-methods": "GET", "access-control-allow-headers": "content-type" }, cors) });
    if (req.method !== "GET") return new Response(JSON.stringify({ ok: false }), { status: 405, headers: cors });
    try {
      var sr = await fetch(BOT + "app_book", { headers: { "X-Tg-Init-Data": await sign({ id: 1, first_name: "Новый клиент" }, token) } });
      var sd = await sr.json();
      if (!sd || !sd.ok) return new Response(JSON.stringify({ ok: false }), { status: 502, headers: cors });
      var days = (sd.days || []).map(function (d) {
        return { day: d.day, starts: (d.starts || []).filter(function (m) { return typeof m === "number"; }), best: (d.best || []).filter(function (m) { return typeof m === "number"; }) };
      }).filter(function (d) { return d.starts.length; });
      return new Response(JSON.stringify({ ok: true, days: days, teacherOffset: sd.teacherOffset || 5 }), { headers: cors });
    } catch (e) {
      return new Response(JSON.stringify({ ok: false }), { status: 502, headers: cors });
    }
  }
  var uid = null;
  if (await isAdminReq(req)) uid = String(admin);
  else uid = await verifiedTgId(req);
  if (!uid) return json({ ok: false, e: "Открой приложение через бота" }, 403);
  var orig = {};
  try { orig = JSON.parse(new URLSearchParams(req.headers.get("x-tg-init-data") || "").get("user") || "{}") || {}; } catch (e) {}
  var user = { id: Number(uid), first_name: orig.first_name || (uid === String(admin) ? "Николай" : "Ученик") };
  if (orig.last_name) user.last_name = orig.last_name;
  if (orig.username) user.username = orig.username;
  /* 14.12 (Коля): «Наставничество» — оплата и подтверждение (api/_mentor.js).
     Реквизиты те же, что у пробного урока: берём их у бота записи от имени нового клиента. */
  if (path === "mentor") {
    var adm = uid === String(admin) && await isAdminReq(req);
    var pay = null;
    if (req.method === "GET" && url.searchParams.get("list") !== "1") {
      try {
        var pbr = await fetch(BOT + "app_book", { headers: { "X-Tg-Init-Data": await sign({ id: 1, first_name: "Новый клиент" }, token) } });
        var pbd = await pbr.json();
        pay = (pbd && pbd.pay) || null;
      } catch (e) {}
    }
    return mentorHandler({ req: req, uid: uid, isAdmin: adm, user: user, token: token, admin: admin, pay: pay });
  }
  /* studio_sync: расписание студии (data/studio.json, обновляет Claude из кабинета педагога)
     → в календарь бота как занятия «студия»: их видно в «Сегодня»/«Расписании», и запись
     учеников их обходит. Только от имени Николая. */
  if (path === "studio_sync") {
    if (uid !== String(admin)) return json({ ok: false }, 403);
    var st = await (await fetch(new URL("/data/studio.json", req.url))).text();
    var rr = await fetch(BOT + "app_admin?op=studio_set", { method: "POST",
      headers: { "X-Tg-Init-Data": await sign({ id: Number(uid), first_name: "Николай" }, token), "content-type": "application/json" }, body: st });
    return new Response(await rr.text(), { status: rr.status, headers: { "content-type": "application/json" } });
  }
  /* 26.11: «Пробный режим» Николая — запись глазами нового клиента: свободное время как у
     гостя (пользователь без карточки), отправить запись нельзя. */
  if (path === "app_book" && url.searchParams.get("peek") === "1") {
    if (uid !== String(admin) || req.method !== "GET") return json({ ok: false, e: "Только просмотр" }, 403);
    var pr = await fetch(BOT + "app_book", { headers: { "X-Tg-Init-Data": await sign({ id: 1, first_name: "Новый клиент" }, token) } });
    return new Response(await pr.text(), { status: pr.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  }
  url.searchParams.delete("path");
  var qs = url.searchParams.toString();
  var init = { method: req.method, headers: { "X-Tg-Init-Data": await sign(user, token), "content-type": "application/json" } };
  if (req.method === "POST") init.body = await req.text();
  var r = await fetch(BOT + path + (qs ? "?" + qs : ""), init);
  return new Response(await r.text(), { status: r.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
