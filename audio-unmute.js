/* 19.12 (Николай): звук при беззвучном режиме и напоминалка.
   На iPhone переключатель «Беззвучно» глушит Web Audio — а на нём играют пианино
   в распевках, тихий фон тренажёра, смена тональности в караоке, звук камертона.
   1) Просим систему считать звук приложения «воспроизведением», как музыку:
      navigator.audioSession.type = "playback" (iOS 17+), а где его нет — тихий
      зацикленный <audio> (audio/silence.wav) переводит звук в ту же категорию.
   2) Один раз за запуск, когда звук впервые начинает играть, — подсказка сверху:
      «Не слышно? Выключи беззвучный режим и прибавь громкость».
   Подключён самым первым скриптом: подменяет AudioContext до того, как его
   создадут остальные модули. */
(function () {
  var ua = navigator.userAgent || "";
  var IOS = /iP(hone|ad|od)/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var ANDROID = /Android/i.test(ua);
  var tag = null, need = false, hinted = false;

  // Заставка нарочно ставит "ambient" (камертон слушается беззвучного режима) и
  // раньше так и оставляла его — из-за этого молчали и распевки. Меняем только
  // "ambient"/"auto": "play-and-record" (камера, микрофон) не трогаем, иначе запись сломается.
  function session() {
    try {
      var s = navigator.audioSession;
      if (s && (s.type === "ambient" || s.type === "auto")) s.type = "playback";
    } catch (e) {}
  }
  function splashOn() { var el = document.getElementById("splash"); return !!(el && el.isConnected && el.style.display !== "none"); }
  function silent() {
    if (navigator.audioSession) return; // хватает audioSession
    if (document.hidden) return;
    if (!tag) {
      tag = document.createElement("audio");
      tag.src = "/audio/silence.wav"; tag.loop = true; tag.preload = "auto";
      tag.setAttribute("playsinline", ""); tag.setAttribute("x-webkit-airplay", "deny");
      tag.setAttribute("data-unmute", "1");
      try { tag.disableRemotePlayback = true; } catch (e) {}
    }
    if (tag.paused) { var p = tag.play(); if (p && p.catch) p.catch(function () {}); }
  }
  function unmute() { if (!IOS || splashOn()) return; need = true; session(); silent(); }

  // Если первый звук стартовал без касания (play() запрещён), доразблокируем на касании
  function onTouch() { if (need) { session(); silent(); } }
  document.addEventListener("touchend", onTouch, true);
  document.addEventListener("click", onTouch, true);
  document.addEventListener("visibilitychange", function () { if (document.hidden && tag && !tag.paused) tag.pause(); });

  function hint() {
    if (hinted || !(IOS || ANDROID) || splashOn()) return;
    hinted = true;
    setTimeout(function () {
      if (!document.body) return;
      var d = document.createElement("div");
      d.className = "unmute-hint";
      d.setAttribute("role", "status");
      d.innerHTML = '<span class="uh-ico">🔈</span><span>' + (IOS
        ? "Не слышно звук? Выключи беззвучный режим на iPhone (переключатель или кнопка сбоку) и прибавь громкость."
        : "Не слышно звук? Прибавь громкость кнопками сбоку телефона.") + "</span>";
      d.style.cssText = "position:fixed;left:12px;right:12px;top:calc(env(safe-area-inset-top, 0px) + var(--tg-content-safe-area-inset-top, 0px) + 10px);z-index:10060;" +
        "max-width:460px;margin:0 auto;display:flex;gap:10px;align-items:flex-start;padding:12px 14px;border-radius:16px;" +
        "background:rgba(30,26,23,.94);color:#f4eee8;font:600 13.5px/1.4 Inter,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.35);" +
        "transform:translateY(-16px);opacity:0;transition:transform .3s ease,opacity .3s ease;";
      d.firstChild.style.cssText = "font-size:18px;line-height:1.1;flex:none;";
      document.body.appendChild(d);
      requestAnimationFrame(function () { d.style.transform = "none"; d.style.opacity = "1"; });
      function off() { d.style.opacity = "0"; d.style.transform = "translateY(-16px)"; setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 320); }
      d.addEventListener("click", off);
      setTimeout(off, 7000);
    }, 400);
  }

  // Web Audio: каждый новый контекст и его resume — это «сейчас будет звук»
  var AC = window.AudioContext || window.webkitAudioContext;
  if (AC) {
    try {
      var Patched = function (opts) {
        var ctx = opts === undefined ? new AC() : new AC(opts);
        unmute();
        var res = ctx.resume;
        if (res) ctx.resume = function () { unmute(); hint(); return res.apply(ctx, arguments); };
        return ctx;
      };
      Patched.prototype = AC.prototype;
      if (window.AudioContext) window.AudioContext = Patched;
      if (window.webkitAudioContext) window.webkitAudioContext = Patched;
    } catch (e) {}
  }
  // <audio>: караоке, распевки с mp3, ответы Николая голосом
  try {
    var play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.tagName === "AUDIO" && !this.hasAttribute("data-unmute") && !this.muted && this.volume > 0) { unmute(); hint(); }
      return play.apply(this, arguments);
    };
  } catch (e) {}
  window.audioUnmute = unmute;
})();
