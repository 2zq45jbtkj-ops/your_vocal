/* Ответ Николая по ДЗ (голосовое/видео): разрешение загрузить файл в хранилище
   Blob, папка fb/ (19.12). Только Николаю: подпись Telegram или ключ сайта —
   приложение кладёт их в clientPayload. Файлы не удаляются (support-cleanup
   чистит только support/), ученик пересматривает разбор когда угодно. */

import { handleUpload } from "@vercel/blob/client";
import { isAdminReq } from "./_db.js";
import { json } from "./_support.mjs";

async function allowed(clientPayload) {
  var p = {};
  try { p = JSON.parse(clientPayload || "{}"); } catch (e) { return false; }
  var fake = new Request("https://x/", { headers: {
    "x-tg-init-data": String(p.initData || "").slice(0, 4096),
    "x-site-auth": String(p.siteAuth || "").slice(0, 400)
  } });
  return isAdminReq(fake);
}

export async function POST(request) {
  var body;
  try { body = await request.json(); } catch (e) { return json({ error: "Некорректный запрос" }, 400); }
  try {
    var result = await handleUpload({
      body: body,
      request: request,
      onBeforeGenerateToken: async function (pathname, clientPayload) {
        if (!/^fb\/[\w.\-]+$/.test(pathname)) throw new Error("Неверное имя файла");
        if (!(await allowed(clientPayload))) throw new Error("Нет доступа");
        return {
          allowedContentTypes: ["audio/*", "video/*"],
          maximumSizeInBytes: 2 * 1024 * 1024 * 1024,
          addRandomSuffix: true,
          validUntil: Date.now() + 3 * 60 * 60 * 1000
        };
      }
    });
    return json(result);
  } catch (e) {
    console.log("fb-upload: failed", String(e && e.message ? e.message : e));
    return json({ error: String(e && e.message ? e.message : e) }, 400);
  }
}
