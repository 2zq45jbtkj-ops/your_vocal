/* Переписка по ДЗ в приложении (19.12, просьба Николая).
   Николай отвечает на сдачу прямо в «Домашних заданиях»: текст, голосовое,
   видео. Ответ сохраняется в приложении (ученик видит его в «Кабинет → Ответы
   Николая»), а в бот ученику приходит копия с кнопкой «Открыть в приложении».
   Уточнить что-то лично ученик пишет Николаю в Telegram (@nikolaisept1).

   Николай (isAdminReq):
     GET  ?item=<id>                         — переписка по сдаче
     POST {action:"send", id, kind:"text"|"voice"|"video", text, pathname, size, duration, width, height}
   Ученик (подпись Telegram и/или код доступа в теле):
     POST {action:"count", initData, accessToken} — сколько непрочитанных
     POST {action:"mine",  initData, accessToken} — все ответы по сдачам, помечает прочитанными

   Чат ученика: tg_id сдачи → hw_links (код ↔ чат) → baza-dannih (по коду). */

import { get } from "@vercel/blob";
import { db, isAdminReq, verifyInitData } from "./_db.js";
import { ensureHw, HW_CAT_LABEL } from "./_hw.js";
import { fileLink, botToken, json } from "./_support.mjs";

var APP_URL = "https://your-vocal.vercel.app/";
var BAZA = "https://baza-dannih.vercel.app";
var TEACHER_TG = "nikolaisept1";
var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
var PATH_RE = /^fb\/[\w.\-]+$/;
var TG_MAX = 49 * 1024 * 1024;

function tgUrl(m) { return "https://api.telegram.org/bot" + botToken() + "/" + m; }
async function tgJson(m, p) {
  var r = await fetch(tgUrl(m), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(p) });
  return r.json().catch(function () { return { ok: false }; });
}
async function tgForm(m, f) {
  var r = await fetch(tgUrl(m), { method: "POST", body: f });
  return r.json().catch(function () { return { ok: false }; });
}

/* ---------- чат ученика ---------- */
async function bazaChat(code) {
  var bs = process.env.BROADCAST_SECRET;
  if (!bs) return "";
  try {
    var ctl = new AbortController();
    var t = setTimeout(function () { ctl.abort(); }, 5000);
    var r = await fetch(BAZA + "/api/student-public?tgfor=1&token=" + encodeURIComponent(code), { headers: { "x-broadcast-secret": bs }, signal: ctl.signal });
    clearTimeout(t);
    var d = await r.json().catch(function () { return null; });
    return d && d.ok && /^\d{5,}$/.test(String(d.tg || "")) ? String(d.tg) : "";
  } catch (e) { return ""; }
}
async function chatFor(sql, it) {
  if (it.tg_id) return String(it.tg_id);
  var sk = String(it.skey || "");
  if (sk.indexOf("tg:") === 0) return sk.slice(3);
  if (sk.indexOf("code:") !== 0) return "";
  var code = sk.slice(5);
  var l = await sql`SELECT tg_id FROM hw_links WHERE code = ${code}`;
  if (l.length) return l[0].tg_id;
  var tg = await bazaChat(code);
  if (tg) await sql`INSERT INTO hw_links (code, tg_id) VALUES (${code}, ${tg}) ON CONFLICT (code) DO UPDATE SET tg_id = ${tg}, updated_at = now()`;
  return tg;
}

function lessonOf(it) {
  return it.topic ? (it.lesson_no ? "урок " + it.lesson_no + " «" + it.topic + "»" : "«" + it.topic + "»") : "";
}
function kb() {
  return JSON.stringify({ inline_keyboard: [
    [{ text: "📱 Открыть в приложении", web_app: { url: APP_URL + "?startapp=fb" } }],
    [{ text: "✉️ Уточнить лично у Николая", url: "https://t.me/" + TEACHER_TG }]
  ] });
}

async function deliver(chat, it, m) {
  var lesson = lessonOf(it);
  var head = "💬 Николай ответил на твоё ДЗ — " + (it.title || "задание") + (lesson ? " (" + lesson + ")" : "");
  if (m.kind === "text") {
    return tgJson("sendMessage", { chat_id: chat, text: head + ":\n\n" + m.body, reply_markup: JSON.parse(kb()) });
  }
  var cap = head + (m.kind === "voice" ? " — голосовое" : " — видео");
  if (m.meta.size && m.meta.size > TG_MAX) {
    // Telegram не берёт от бота файлы больше 50 МБ — смотреть в приложении
    return tgJson("sendMessage", { chat_id: chat, text: cap + ". Видео большое — открой его в приложении 👇", reply_markup: JSON.parse(kb()) });
  }
  var f = await get(m.blob, { access: "private" });
  if (!f || f.statusCode !== 200 || !f.stream) throw new Error("Файл не найден в хранилище");
  var buf = await new Response(f.stream).arrayBuffer();
  var type = m.mime || f.blob.contentType || "application/octet-stream";
  var ext = (m.blob.match(/\.([A-Za-z0-9]{1,5})$/) || [])[1] || (m.kind === "voice" ? "m4a" : "mp4");
  var tries = m.kind === "voice" ? [["sendVoice", "voice"], ["sendAudio", "audio"], ["sendDocument", "document"]]
    : [["sendVideo", "video"], ["sendDocument", "document"]];
  var last = null;
  for (var i = 0; i < tries.length; i++) {
    var form = new FormData();
    form.append("chat_id", chat);
    form.append("caption", cap);
    form.append("reply_markup", kb());
    if (tries[i][0] === "sendVideo") {
      form.append("supports_streaming", "true");
      if (m.meta.width) form.append("width", String(Math.round(m.meta.width)));
      if (m.meta.height) form.append("height", String(Math.round(m.meta.height)));
    }
    if (m.meta.duration && tries[i][0] !== "sendDocument") form.append("duration", String(Math.round(m.meta.duration)));
    form.append(tries[i][1], new Blob([buf], { type: type }), (m.kind === "voice" ? "golosovoe." : "video.") + ext.toLowerCase());
    last = await tgForm(tries[i][0], form);
    if (last && last.ok) return last;
  }
  return last || { ok: false };
}

/* ---------- сообщения → JSON для приложения ---------- */
function msgOut(origin, m) {
  return {
    id: String(m.id), at: m.created_at, kind: m.kind, text: m.body,
    src: m.blob ? fileLink(origin, m.blob) : "", meta: m.meta || {},
    delivered: !!m.delivered, read: !!m.read_at
  };
}
function legacyOut(it) {
  // ответ, написанный до 19.12 (одним текстом в hw_items.reply)
  return { id: "r" + it.id, at: it.checked_at || it.created_at, kind: "text", text: it.reply, src: "", meta: {}, delivered: !!it.tg_id, read: true };
}

/* ---------- ученик ---------- */
async function studentKeys(sql, b) {
  var tgId = await verifyInitData(b.initData).catch(function () { return null; });
  var code = String(b.accessToken || "").trim().toLowerCase();
  if (!UUID.test(code)) code = "";
  if (!tgId && !code) return null;
  if (tgId && code) {
    try { await sql`INSERT INTO hw_links (code, tg_id) VALUES (${code}, ${tgId}) ON CONFLICT (code) DO UPDATE SET tg_id = ${tgId}, updated_at = now()`; } catch (e) {}
  }
  var keys = [];
  if (tgId) keys.push("tg:" + tgId);
  if (code) keys.push("code:" + code);
  var more = tgId
    ? await sql`SELECT code FROM hw_links WHERE tg_id = ${tgId}`
    : await sql`SELECT tg_id AS code FROM hw_links WHERE code = ${code}`;
  more.forEach(function (r) { keys.push(tgId ? "code:" + r.code : "tg:" + r.code); });
  return keys.filter(function (k, i) { return keys.indexOf(k) === i; });
}

async function studentApi(sql, b, origin) {
  var keys = await studentKeys(sql, b);
  if (!keys) return json({ ok: false, error: "Нет доступа" }, 403);
  if (b.action === "count") {
    var c = await sql`SELECT count(*)::int AS n FROM hw_msgs WHERE skey = ANY(${keys}) AND read_at IS NULL`;
    return json({ ok: true, unread: c[0] ? c[0].n : 0 });
  }
  var items = await sql`SELECT id, created_at, skey, tg_id, cat, kind, lesson_no, topic, title, reply, checked_at
    FROM hw_items WHERE skey = ANY(${keys})
      AND (reply <> '' OR EXISTS (SELECT 1 FROM hw_msgs m WHERE m.item_id = hw_items.id))
    ORDER BY created_at DESC LIMIT 100`;
  var ids = items.map(function (x) { return x.id; });
  var msgs = ids.length ? await sql`SELECT * FROM hw_msgs WHERE item_id = ANY(${ids}) ORDER BY created_at` : [];
  var threads = items.map(function (it) {
    var list = [];
    if (it.reply) list.push(legacyOut(it));
    msgs.forEach(function (m) { if (String(m.item_id) === String(it.id)) list.push(msgOut(origin, m)); });
    return {
      id: String(it.id), at: it.created_at, cat: it.cat, kind: it.kind, lessonNo: it.lesson_no, topic: it.topic,
      title: it.kind === "quiz" ? "Тест после лекции" : it.title, catLabel: HW_CAT_LABEL[it.cat] || "",
      last: list.length ? list[list.length - 1].at : it.created_at, msgs: list
    };
  });
  threads.sort(function (a, z) { return new Date(z.last) - new Date(a.last); });
  if (b.markRead !== false) await sql`UPDATE hw_msgs SET read_at = now() WHERE skey = ANY(${keys}) AND read_at IS NULL`;
  return json({ ok: true, threads: threads, teacher: TEACHER_TG });
}

/* ---------- Николай ---------- */
async function adminThread(sql, id, origin) {
  var rows = await sql`SELECT * FROM hw_items WHERE id = ${id}`;
  if (!rows.length) return json({ ok: false, error: "Сдача не найдена" }, 404);
  var it = rows[0];
  var msgs = await sql`SELECT * FROM hw_msgs WHERE item_id = ${id} ORDER BY created_at`;
  var list = [];
  if (it.reply) list.push(legacyOut(it));
  msgs.forEach(function (m) { list.push(msgOut(origin, m)); });
  var chat = await chatFor(sql, it).catch(function () { return ""; });
  return json({ ok: true, msgs: list, canTg: !!chat });
}

async function adminSend(sql, b, origin) {
  var id = Number(b.id) || 0;
  var kind = b.kind === "voice" || b.kind === "video" ? b.kind : "text";
  var rows = await sql`SELECT * FROM hw_items WHERE id = ${id}`;
  if (!rows.length) return json({ ok: false, error: "Сдача не найдена" }, 404);
  var it = rows[0];
  var text = kind === "text" ? String(b.text || "").trim().slice(0, 3500) : "";
  var path = kind === "text" ? "" : String(b.pathname || "");
  if (kind === "text" && !text) return json({ ok: false, error: "Пустое сообщение" }, 400);
  if (kind !== "text" && !PATH_RE.test(path)) return json({ ok: false, error: "Файл не загрузился" }, 400);
  var meta = {
    size: Number(b.size) || 0, duration: Number(b.duration) || 0,
    width: Number(b.width) || 0, height: Number(b.height) || 0
  };
  var mime = String(b.mime || "").slice(0, 60);
  var ins = await sql`INSERT INTO hw_msgs (item_id, skey, kind, body, blob, mime, meta)
    VALUES (${id}, ${it.skey}, ${kind}, ${text}, ${path}, ${mime}, ${JSON.stringify(meta)}) RETURNING *`;
  var m = ins[0];
  m.meta = m.meta || meta;
  var chat = await chatFor(sql, it).catch(function () { return ""; });
  var delivered = false, why = "";
  if (chat) {
    try {
      var r = await deliver(chat, it, m);
      delivered = !!(r && r.ok);
      if (!delivered) why = (r && r.description) || "Telegram не доставил";
    } catch (e) { why = String(e && e.message ? e.message : e); }
  } else why = "no-tg";
  if (delivered) { await sql`UPDATE hw_msgs SET delivered = true WHERE id = ${m.id}`; m.delivered = true; }
  await sql`UPDATE hw_items SET status = 'checked', checked_at = COALESCE(checked_at, now()) WHERE id = ${id}`;
  return json({ ok: true, msg: msgOut(origin, m), delivered: delivered, why: why });
}

export async function GET(req) {
  if (!(await isAdminReq(req))) return json({ ok: false, error: "Доступно только преподавателю" }, 403);
  var sql = db();
  if (!sql) return json({ ok: false, error: "База не подключена" }, 500);
  await ensureHw(sql);
  var u = new URL(req.url);
  var id = Number(u.searchParams.get("item")) || 0;
  if (!id) return json({ ok: false, error: "item" }, 400);
  return adminThread(sql, id, u.origin);
}

export async function POST(req) {
  var b = {};
  try { b = await req.json(); } catch (e) {}
  var sql = db();
  if (!sql) return json({ ok: false, error: "База не подключена" }, 500);
  await ensureHw(sql);
  var origin = new URL(req.url).origin;
  if (b.action === "send") {
    if (!(await isAdminReq(req))) return json({ ok: false, error: "Доступно только преподавателю" }, 403);
    return adminSend(sql, b, origin);
  }
  if (b.action === "count" || b.action === "mine") return studentApi(sql, b, origin);
  return json({ ok: false, error: "Неизвестное действие" }, 400);
}
