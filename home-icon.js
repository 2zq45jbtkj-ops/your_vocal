/* 19.12 (Коля): «Значок на экран «Домой»» в разделе «Ещё».
   Проблема: Артём вставил в Safari ссылку без личного ключа и добавил значок —
   значок открывал пробный режим. Telegram передаёт приложению, кто ученик, а Safari
   и значок на экране — нет: им нужен личный адрес /?k=<код доступа>
   (index.html подставляет по нему манифест /api/manifest?k=, значок запоминает ключ).
   Здесь ученик одной кнопкой открывает в Safari/Chrome СВОЙ адрес и видит 2 шага.
   Берёт из app.js: tg, state, esc, wireSheetSwipe. */
(function () {
  function standalone() {
    try { return !!(navigator.standalone || (window.matchMedia && matchMedia("(display-mode: standalone)").matches)); } catch (e) { return false; }
  }
  function isAndroid() {
    var p = (tg && tg.platform) || "";
    return p === "android" || p === "android_x" || /android/i.test(navigator.userAgent || "");
  }
  function realStudent() {
    return !!(state.accessToken && !window.GUEST_ON && !/guest/.test(state.accessToken));
  }
  // Пункт в «Ещё»: есть личный ключ, это не тест-драйв и значок ещё не стоит
  window.homeIconAvailable = function () { return realStudent() && !standalone(); };

  var SHARE_ICO = '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" style="vertical-align:-2px;"><path d="M8 10V1.8M5.2 4.4L8 1.6l2.8 2.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.5 6.5H4a1 1 0 00-1 1v6a1 1 0 001 1h8a1 1 0 001-1v-6a1 1 0 00-1-1h-1.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

  function close() { var o = document.getElementById("home-icon-sheet"); if (o) o.remove(); }

  function step(n, html) {
    return '<div style="display:flex;gap:12px;align-items:flex-start;margin-top:12px;">' +
      '<div style="flex:none;width:26px;height:26px;border-radius:50%;background:var(--terra);color:#fff;font:700 13px Manrope,sans-serif;display:flex;align-items:center;justify-content:center;">' + n + "</div>" +
      '<div style="font-size:15px;line-height:1.4;padding-top:3px;">' + html + "</div></div>";
  }

  /* inBrowser = уже открыто в Safari/Chrome по личной ссылке: осталось добавить значок */
  function open(inBrowser) {
    close();
    var andr = isAndroid();
    var browser = andr ? "Chrome" : "Safari";
    var steps = inBrowser ? "" : step(1, "Нажми кнопку внизу — приложение откроется в " + browser + ", уже с твоим кабинетом.");
    var k = inBrowser ? 1 : 2;
    steps += andr
      ? step(k, "Нажми <b>⋮</b> в правом верхнем углу браузера.") + step(k + 1, "Выбери <b>«Добавить на главный экран»</b> → <b>«Добавить»</b>.")
      : step(k, "Нажми <b>«Поделиться»</b> " + SHARE_ICO + " внизу экрана (если не видно — сначала нажми <b>⋯</b>).") +
        step(k + 1, "Выбери <b>«На экран «Домой»»</b> → <b>«Добавить»</b>.");
    var o = document.createElement("div");
    o.id = "home-icon-sheet";
    o.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.42);display:flex;align-items:flex-end;justify-content:center;";
    o.innerHTML =
      '<div class="hi-sheet" style="width:100%;max-width:520px;background:var(--bg);color:var(--ink);border-radius:22px 22px 0 0;padding:12px 20px calc(20px + env(safe-area-inset-bottom));box-shadow:0 -8px 30px rgba(0,0,0,.25);">' +
        '<div style="width:38px;height:5px;border-radius:3px;background:var(--line);margin:0 auto 16px;"></div>' +
        '<div style="font:700 19px Manrope,sans-serif;">Значок на экране «Домой»</div>' +
        '<div class="lesson-sub" style="margin-top:6px;line-height:1.4;">Приложение будет открываться в один тап — сразу в твоём кабинете.</div>' +
        steps +
        (inBrowser ? "" :
          '<div style="display:flex;gap:10px;align-items:flex-start;margin-top:16px;padding:12px;border-radius:14px;background:var(--bgmuted);">' +
            (typeof icoWarn === "function" ? '<span style="flex:none;width:20px;height:20px;display:inline-flex;">' + icoWarn(20) + "</span>" : "") +
            '<div style="font-size:13.5px;line-height:1.4;">Не копируй ссылку вручную: в ней твой личный ключ. Без него откроется пробный режим. Если значок уже стоит и открывает пробный режим — удали его и поставь заново отсюда.</div>' +
          "</div>") +
        '<button class="cta terra" id="hi-go" style="margin-top:18px;">' + (inBrowser ? "Понятно" : "Открыть в " + browser) + "</button>" +
      "</div>";
    o.addEventListener("click", function (ev) { if (ev.target === o) close(); });
    document.body.appendChild(o);
    if (typeof wireSheetSwipe === "function") wireSheetSwipe(o.querySelector(".hi-sheet"), close, o);
    o.querySelector("#hi-go").onclick = function () {
      if (inBrowser || !tg) { close(); return; }
      var url = location.origin + "/?k=" + encodeURIComponent(state.accessToken) + "&home=1";
      try { tg.openLink(url, { try_instant_view: false }); } catch (e) { location.href = url; }
      close();
    };
  }

  window.openHomeIcon = function () { open(!tg); };

  // Пришли из Telegram по кнопке (…&home=1) — в Safari сразу подсказка, как добавить значок
  try {
    if (!tg && !standalone() && new URLSearchParams(location.search).get("home") === "1" && /[?&]k=/.test(location.search)) {
      var tries = 0;
      (function wait() {
        if (window.state && state.accessToken && document.body) { setTimeout(function () { open(true); }, 2200); return; }
        if (++tries < 40) setTimeout(wait, 150);
      })();
    }
  } catch (e) {}
})();
