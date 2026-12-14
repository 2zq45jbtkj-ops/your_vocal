/* 14.12 (Коля): «Наставничество» — оплата в приложении.
   Человек выбирает формат на странице nikolaisept.vercel.app, ссылка открывает приложение
   со start_param mentor_1 / mentor_2, там условия, реквизиты и чек. Чек уходит Николаю и
   самому человеку в чат с ботом; Николай подтверждает в приложении (Админ → Наставничество).
   Хранение — своя таблица mentor_requests в Postgres (Neon). Вызывается из api/bot.js. */
import { db, json } from "./_db.js";

export var MENTOR_PLANS = {
  1: { title: "1 раз в неделю", amount: 2000, reviews: 4 },
  2: { title: "2 раза в неделю", amount: 4000, reviews: 8 }
};
var APP_URL = "https://your-vocal.vercel.app/";
var CONTACT = "@nikolaisept1";

async function ensureTable(sql) {
  await sql`CREATE TABLE IF NOT EXISTS mentor_requests (
    id SERIAL PRIMARY KEY,
    tg_id TEXT NOT NULL,
    name TEXT DEFAULT '',
    username TEXT DEFAULT '',
    plan INT NOT NULL,
    amount INT NOT NULL,
    status TEXT NOT NULL DEFAULT 'receipt_sent',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    decided_at TIMESTAMPTZ,
    ends_on DATE
  )`;
}
function rub(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " ₽"; }
function ruDate(d) { var x = new Date(d); return ("0" + x.getUTCDate()).slice(-2) + "." + ("0" + (x.getUTCMonth() + 1)).slice(-2) + "." + x.getUTCFullYear(); }

async function tg(token, method, payload) {
  var r = await fetch("https://api.telegram.org/bot" + token + "/" + method, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
  return r.json().catch(function () { return {}; });
}
async function sendFile(token, chatId, dataUrl, mime, caption, markup) {
  var m = /^data:([^;]+);base64,(.+)$/.exec(String(dataUrl || ""));
  if (!m) return { ok: false };
  var bin = atob(m[2]), bytes = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  var isPdf = /pdf/i.test(mime || m[1]);
  var form = new FormData();
  form.append("chat_id", String(chatId));
  form.append("caption", caption);
  if (markup) form.append("reply_markup", JSON.stringify(markup));
  form.append(isPdf ? "document" : "photo", new Blob([bytes], { type: isPdf ? "application/pdf" : "image/jpeg" }), isPdf ? "chek.pdf" : "chek.jpg");
  var r = await fetch("https://api.telegram.org/bot" + token + "/" + (isPdf ? "sendDocument" : "sendPhoto"), { method: "POST", body: form });
  return r.json().catch(function () { return {}; });
}

// реквизиты бота записи; если бот их не отдал — те же, что в «Пробном режиме»
function payOf(p) {
  p = p || {};
  return { phone: p.phone || "+7 904 474 87 13", bank: p.bank || "Сбербанк", to: p.to || "Николай С." };
}
/* ctx: { req, uid, isAdmin, user, token, admin, pay } */
export async function mentorHandler(ctx) {
  var sql = db();
  if (!sql) return json({ ok: false, e: "База не подключена" }, 500);
  await ensureTable(sql);
  var req = ctx.req, url = new URL(req.url);

  if (req.method === "GET") {
    if (url.searchParams.get("list") === "1") {
      if (!ctx.isAdmin) return json({ ok: false }, 403);
      var all = await sql`SELECT * FROM mentor_requests ORDER BY (status = 'receipt_sent') DESC, created_at DESC LIMIT 100`;
      return json({ ok: true, list: all });
    }
    var mine = await sql`SELECT id, plan, amount, status, created_at, ends_on FROM mentor_requests
      WHERE tg_id = ${ctx.uid} AND status IN ('receipt_sent', 'active') ORDER BY created_at DESC LIMIT 1`;
    var cur = mine[0] || null;
    if (cur && cur.status === "active" && cur.ends_on && new Date(cur.ends_on) < new Date(Date.now() - 864e5)) cur = null;
    return json({ ok: true, plans: MENTOR_PLANS, current: cur, pay: payOf(ctx.pay), contact: CONTACT });
  }

  var body = {};
  try { body = await req.json(); } catch (e) {}

  if (body.action === "receipt") {
    var plan = MENTOR_PLANS[Number(body.plan)];
    if (!plan) return json({ ok: false, e: "Выбери формат" }, 400);
    if (!body.file || String(body.file).length > 6e6) return json({ ok: false, e: "Файл чека не подошёл. Пришли фото или скриншот." }, 400);
    var dup = await sql`SELECT id FROM mentor_requests WHERE tg_id = ${ctx.uid} AND status = 'receipt_sent'`;
    if (dup.length) return json({ ok: false, e: "Чек уже у Николая — он проверит и напишет тебе." }, 409);
    var u = ctx.user || {};
    var name = [u.first_name, u.last_name].filter(Boolean).join(" ");
    var ins = await sql`INSERT INTO mentor_requests (tg_id, name, username, plan, amount)
      VALUES (${ctx.uid}, ${name}, ${u.username || ""}, ${Number(body.plan)}, ${plan.amount}) RETURNING id`;
    var who = (name || "Без имени") + (u.username ? " (@" + u.username + ")" : "");
    var r1 = await sendFile(ctx.token, ctx.admin, body.file, body.mime,
      "🎓 Наставничество — новый чек\n" + who + "\nФормат: " + plan.title + " · " + rub(plan.amount) + "/мес\n\nПроверь перевод и подтверди в приложении.",
      { inline_keyboard: [[{ text: "📱 Открыть в приложении", web_app: { url: APP_URL + "?adm=1&go=mentors" } }]] });
    if (!r1 || !r1.ok) {
      await sql`DELETE FROM mentor_requests WHERE id = ${ins[0].id}`;
      return json({ ok: false, e: "Чек не отправился. Попробуй ещё раз или напиши Николаю " + CONTACT }, 502);
    }
    await sendFile(ctx.token, ctx.uid, body.file, body.mime,
      "Твой чек за наставничество («" + plan.title + "», " + rub(plan.amount) + ") у Николая. Он проверит перевод и напишет тебе здесь.");
    return json({ ok: true, id: ins[0].id });
  }

  if (body.action === "confirm" || body.action === "reject") {
    if (!ctx.isAdmin) return json({ ok: false }, 403);
    var rows = await sql`SELECT * FROM mentor_requests WHERE id = ${Number(body.id)}`;
    var r = rows[0];
    if (!r) return json({ ok: false, e: "Заявка не найдена" }, 404);
    if (r.status !== "receipt_sent") return json({ ok: false, e: "Уже решено" }, 409);
    var p = MENTOR_PLANS[r.plan] || { title: "", reviews: 0 };
    if (body.action === "confirm") {
      var end = new Date(); end.setUTCMonth(end.getUTCMonth() + 1);
      var endIso = end.toISOString().slice(0, 10);
      await sql`UPDATE mentor_requests SET status = 'active', decided_at = now(), ends_on = ${endIso} WHERE id = ${r.id}`;
      await tg(ctx.token, "sendMessage", { chat_id: r.tg_id,
        text: "Оплата подтверждена ✅\n\nНаставничество «" + p.title + "» — " + p.reviews + " разборов до " + ruDate(endIso) + ".\n\n" +
          "Дальше — встреча-знакомство на 10 минут онлайн: покажу, как заниматься с приложением, и договоримся, как тебе удобнее получать ответы — текстом, кружочком или голосовым. Я напишу тебе, чтобы выбрать время 🙌",
        reply_markup: { inline_keyboard: [[{ text: "📱 Открыть приложение", web_app: { url: APP_URL + "?startapp=mentor" } }]] } });
    } else {
      await sql`UPDATE mentor_requests SET status = 'rejected', decided_at = now() WHERE id = ${r.id}`;
      await tg(ctx.token, "sendMessage", { chat_id: r.tg_id,
        text: "Николай не нашёл этот перевод за наставничество. Напиши ему " + CONTACT + " — разберётесь вместе." });
    }
    return json({ ok: true });
  }
  return json({ ok: false, e: "action" }, 400);
}
