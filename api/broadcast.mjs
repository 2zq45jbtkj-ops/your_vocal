/* 18.12 (Коля): разовая рассылка ученикам через бота @your_vocal_teacher_bot.
   Запускает Vercel Cron (vercel.json) 19.12 около 12:00 по Екатеринбургу.
   Список учеников берём из baza-dannih (ветка student-public?bcast=1, общий
   секрет BROADCAST_SECRET), шлём каждому, потом Николаю в бота — отчёт:
   сколько дошло и кому не дошло. Повторный запуск не шлёт второй раз:
   рассылка «занимается» строкой в таблице broadcasts. Дата зашита —
   в другие дни (и через год, когда снова наступит 19.12) крон ничего не делает. */

import { db } from "./_db.js";

var ID = "login-2026-12-19";
var DAY = "2026-12-19"; // по Екатеринбургу (UTC+5)
var BAZA = "https://baza-dannih.vercel.app";

var TEXT = "Привет! Если у тебя в приложении открывается «Тест-драйв» вместо твоего аккаунта, это легко исправить 🙌\n\n" +
  "1. Полностью закрой приложение.\n" +
  "2. Открой его заново из Telegram по этой ссылке: https://t.me/your_vocal_teacher_bot?startapp\n" +
  "3. Готово: откроется твой личный аккаунт, и задания будут уходить мне.\n\n" +
  "Если приложение открылось в браузере и ты видишь «Тест-драйв», нажми внизу кнопку «Я уже занимаюсь — открыть мой аккаунт». Она перенесёт тебя в Telegram, в твой аккаунт.\n\n" +
  "📌 Главное правило: открывай приложение только из моего бота в Telegram или значком на рабочем столе.\n\n" +
  "Если что-то не получается, пришли мне скрин 🙂";

async function tgSend(token, chatId, text) {
  try {
    var r = await fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: text, disable_web_page_preview: true })
    });
    return await r.json();
  } catch (e) { return { ok: false, description: String(e && e.message || e) }; }
}

function why(d) {
  var s = String((d && d.description) || "");
  if (/blocked/i.test(s)) return "заблокировал бота";
  if (/chat not found|initiate|user is deactivated/i.test(s)) return "не нажимал Start в боте";
  return s || "ошибка Telegram";
}

function out(obj, status) {
  return new Response(JSON.stringify(obj), { status: status || 200, headers: { "content-type": "application/json" } });
}

export async function GET(request) {
  var secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret) return out({ ok: false }, 403);
  var today = new Date(Date.now() + 5 * 3600 * 1000).toISOString().slice(0, 10);
  if (today !== DAY) return out({ ok: true, skipped: "not the day", today: today });

  var token = process.env.TELEGRAM_BOT_TOKEN, admin = process.env.ADMIN_CHAT_ID, bs = process.env.BROADCAST_SECRET;
  var sql = db();
  if (!token || !bs || !sql) return out({ ok: false, error: "env" }, 503);

  await sql`CREATE TABLE IF NOT EXISTS broadcasts (id TEXT PRIMARY KEY, started_at TIMESTAMPTZ DEFAULT now(), report JSONB)`;
  var claim = await sql`INSERT INTO broadcasts (id) VALUES (${ID}) ON CONFLICT DO NOTHING RETURNING id`;
  if (!claim.length) return out({ ok: true, skipped: "already sent" });

  var list = [];
  try {
    var r = await fetch(BAZA + "/api/student-public?bcast=1", { headers: { "x-broadcast-secret": bs } });
    var d = await r.json();
    list = (d && d.students) || [];
  } catch (e) {
    if (admin) await tgSend(token, admin, "⚠️ Рассылка «вход в аккаунт» не ушла: не удалось получить список учеников из базы.");
    await sql`DELETE FROM broadcasts WHERE id = ${ID}`;
    console.error("broadcast list:", e && e.message);
    return out({ ok: false, error: "list" }, 502);
  }

  var sent = [], failed = [];
  for (var i = 0; i < list.length; i++) {
    var s = list[i];
    if (!s.tg || String(s.tg) === String(admin)) continue;
    var res = await tgSend(token, s.tg, TEXT);
    if (res && res.ok) sent.push(s.name || s.tg);
    else failed.push((s.name || s.tg) + " — " + why(res));
    await new Promise(function (ok) { setTimeout(ok, 60); });
  }
  var total = sent.length + failed.length;
  var rep = "📨 Рассылка «Как попасть в свой аккаунт»\n\n" +
    (failed.length ? "Дошло: " + sent.length + " из " + total + "." : "✅ Все получили: " + sent.length + " из " + total + ".") +
    (failed.length ? "\n\nНе дошло:\n" + failed.map(function (x) { return "• " + x; }).join("\n") : "");
  if (admin) await tgSend(token, admin, rep);
  await sql`UPDATE broadcasts SET report = ${JSON.stringify({ sent: sent.length, failed: failed })}::jsonb WHERE id = ${ID}`;
  console.log("broadcast done:", sent.length, "/", total);
  return out({ ok: true, sent: sent.length, total: total });
}
