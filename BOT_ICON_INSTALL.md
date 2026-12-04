# Bot: pick app icon → personal install link (spec, Dec 4)

Status: app side READY in this repo (not released yet). Bot side (vocal-bot) TODO —
needs access to the Vercel account that hosts `vocal-bot` and `your-vocal`
(the connected Vercel account only sees ya-segodnya / talony-businki).

## App side (done here)

- Link format: `https://<your-vocal domain>/?k=<student access code>&icon=<a|b|v|g>`
  - `a` голубой (A_steklo_DZ), `b` терракотовый (B_terrakota_DZ),
    `v` ночной (V_noch_DZ), `g` только камертон (G_kamerton)
  - `k` optional: without it (guest) the icon opens the test drive as before.
- `index.html`: inline script swaps `apple-touch-icon` → `/icons/home/<icon>-180.png`
  and manifest → `/api/manifest?k=…&icon=…` before Add to Home Screen.
- `api/manifest.js`: `icon` param → icons `/icons/home/<icon>-192/512.png`,
  `start_url` keeps both `k` and `icon`.
- Assets: `icons/home/{a,b,v,g}-{180,192,512}.png`, picker image `icons/home/vybor.png`.

## Bot side (TODO in vocal-bot)

Entry: student menu button «Как установить приложение на рабочий стол».

1. Send `vybor.png` (photo) + inline keyboard, 2×2:
   `1 · Голубой` `2 · Терракотовый` / `3 · Ночной` `4 · Только камертон`
   callback data: `icon:a|b|v|g`.
2. On tap: build link with the student's access code (same `k` as the existing
   personal link) + `icon`. Send the install video (existing) + text below + URL button
   «📲 Установить приложение». Store chosen icon on the student (optional, for re-send).
3. Re-pick allowed any time: same flow, new link; text tells to delete the old icon.

Open questions for Nikolai (asked Dec 4, unanswered): guests too or students only;
video + text or step pictures; Android needed.

### Draft student text (iOS 26, verified Dec 2026)

Отличный выбор! Теперь поставим приложение на экран телефона — это займёт минуту 🙂

1. Нажми кнопку «Установить приложение» ниже. Если ссылка открылась внутри Telegram — нажми «⋯» и выбери «Открыть в Safari». Добавить значок можно только из Safari.
2. В Safari нажми «⋯» справа от адресной строки → «Поделиться».
3. Пролистай вниз и нажми «На экран „Домой“».
4. Проверь, что включено «Открыть как веб-приложение», и нажми «Добавить».

Готово — на экране появится значок, который ты выбрал. Он сразу открывает твой кабинет.

Захочешь другой значок — выбери его здесь заново, а старый удали с экрана (долгое нажатие → «Удалить»).
