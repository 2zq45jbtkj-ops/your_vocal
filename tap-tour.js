/* 19.12 (Николай): подсказки по тапу прямо на экране караоке.
   Показываются на первой разметке (один раз на устройстве), потом — по кнопке «?»
   в шапке режима разметки. Каждый шаг подсвечивает настоящую кнопку экрана:
   строка → ТАП → «Назад на строку» → «Готово» → как исправить тап потом.
   Музыка на время подсказок стоит на паузе. Берёт из karaoke.js: KP, KAE, KE, karPause. */
(function () {
  var KEY = "tap-tour-done";

  var STEPS = [
    { sel: ".lyr", t: "Это текст песни", d: "Подсвеченная строка — та, которую ты сейчас отмечаешь. После тапа подсветка переходит на следующую." },
    { sel: '[data-kp="tap"]', t: "Нажимай ТАП в начале строки", d: "Первое нажатие включает музыку. Дальше жми ТАП ровно тогда, когда артист начинает петь подсвеченную строку — на первом слоге, не раньше и не в конце строки." },
    { sel: '[data-kp="undo"]', t: "Ошибся — не страшно", d: "Нажми «Назад на строку»: последний тап снимется, а музыка вернётся на 2 секунды назад. Дождись начала строки и нажми ТАП ещё раз." },
    { sel: '[data-kp="fix-done"]', t: "Дошёл до конца — «Готово»", d: "Всё сохранится само. Можно остановиться на середине и доделать потом." },
    { sel: null, t: "Если потом строка подсвечивается не вовремя", d: "Открой песню → «Настройки» → «Исправить тап» → нажми на эту строку и перетапай только её. Остальные строки не сбросятся." }
  ];

  var T = { i: 0, el: null };

  function close(done) {
    if (T.el && T.el.parentNode) T.el.parentNode.removeChild(T.el);
    T.el = null;
    window.removeEventListener("resize", paint);
    if (done) { try { localStorage.setItem(KEY, "1"); } catch (e) {} }
  }

  function paint() {
    if (!T.el) return;
    if (state.screen !== "karaoke-play" || !KP.root || !document.body.contains(KP.root)) { close(false); return; }
    var st = STEPS[T.i], hole = T.el.querySelector(".tt-hole"), bub = T.el.querySelector(".tt-bub");
    var target = st.sel && KP.root ? KP.root.querySelector(st.sel) : null;
    var vh = window.innerHeight, vw = window.innerWidth;
    if (target) {
      var r = target.getBoundingClientRect(), pad = 6;
      hole.style.cssText = "display:block;left:" + (r.left - pad) + "px;top:" + (r.top - pad) + "px;width:" + (r.width + pad * 2) + "px;height:" + (r.height + pad * 2) + "px;";
      var below = r.top + r.height / 2 < vh / 2;
      bub.style.top = below ? (r.bottom + 18) + "px" : "auto";
      bub.style.bottom = below ? "auto" : (vh - r.top + 18) + "px";
      bub.classList.toggle("up", below); bub.classList.toggle("down", !below);
      var cx = Math.max(28, Math.min(vw - 28, r.left + r.width / 2));
      bub.style.setProperty("--ax", (cx - 16) + "px");
    } else {
      hole.style.cssText = "display:block;left:50%;top:50%;width:0;height:0;";
      bub.style.top = "auto"; bub.style.bottom = Math.round(vh * 0.36) + "px";
      bub.classList.remove("up", "down");
    }
    bub.querySelector(".tt-t").textContent = st.t;
    bub.querySelector(".tt-d").textContent = st.d;
    bub.querySelector(".tt-dots").innerHTML = STEPS.map(function (_, k) { return "<i" + (k === T.i ? ' class="on"' : "") + "></i>"; }).join("");
    bub.querySelector('[data-tt="next"]').textContent = T.i === STEPS.length - 1 ? "Понятно, начинаю" : "Далее";
    bub.querySelector('[data-tt="back"]').style.visibility = T.i ? "visible" : "hidden";
  }

  function open() {
    close(false);
    try { if (KE && KE.playing) karPause(); } catch (e) {}
    T.i = 0;
    var o = document.createElement("div");
    o.className = "tt-wrap";
    o.innerHTML = '<div class="tt-hole"></div>' +
      '<div class="tt-bub" role="dialog" aria-label="Как размечать песню"><div class="tt-t"></div><div class="tt-d"></div>' +
        '<div class="tt-row"><div class="tt-dots"></div><span class="tt-skip" data-tt="skip">Пропустить</span></div>' +
        '<div class="tt-row"><button class="tt-btn" data-tt="back">Назад</button><button class="tt-btn main" data-tt="next">Далее</button></div></div>';
    document.body.appendChild(o);
    T.el = o;
    o.querySelector('[data-tt="next"]').onclick = function () { if (T.i < STEPS.length - 1) { T.i++; paint(); } else close(true); };
    o.querySelector('[data-tt="back"]').onclick = function () { if (T.i > 0) { T.i--; paint(); } };
    o.querySelector('[data-tt="skip"]').onclick = function () { close(true); };
    window.addEventListener("resize", paint);
    (function watch() { if (!T.el) return; if (state.screen !== "karaoke-play") { close(false); return; } setTimeout(watch, 400); })();
    paint();
  }
  window.openTapTour = open;
  window.closeTapTour = function () { close(false); };

  function seen() { try { return !!localStorage.getItem(KEY); } catch (e) { return true; } }

  // После каждой отрисовки караоке: в режиме разметки — кнопка «?» в шапке и,
  // в первый раз, подсказки сами
  if (typeof window.renderKaraokePlay === "function") {
    var orig = window.renderKaraokePlay;
    window.renderKaraokePlay = function () {
      orig.apply(this, arguments);
      if (!KP.tap || !KP.root) { close(false); return; }
      var hd = KP.root.querySelector(".hd");
      if (hd && !hd.querySelector(".tt-help")) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "tt-help"; b.setAttribute("aria-label", "Как размечать"); b.textContent = "?";
        b.onclick = open;
        hd.appendChild(b);
      }
      if (!seen() && !(typeof karIsAdm === "function" && karIsAdm())) setTimeout(open, 350);
      window.TAP_TOUR_PENDING = false;
    };
  }
})();
