/* Переписка по ДЗ (19.12, просьба Николая).
   Николай: «Админ → Домашние задания → Ответить» — шторка с перепиской по сдаче:
   текст, голосовое (запись прямо в приложении), видео (снять или выбрать).
   Ученик: «Кабинет → Ответы Николая» — все ответы по его сдачам; копия каждого
   ответа приходит ему в бот. Уточнить лично — кнопкой в Telegram Николаю.
   Сервер — api/hw-fb.mjs, загрузка файлов — api/fb-upload.mjs (хранилище Blob). */
(function () {
  var API = "/api/hw-fb";
  var TEACHER = "nikolaisept1";
  var FB = window.FBK = { count: null, countAt: 0, data: null, loading: false };

  var css = document.createElement("style");
  css.textContent =
    ".fb-thread{display:flex;flex-direction:column;gap:8px;max-height:42vh;overflow-y:auto;margin:14px -4px 0;padding:2px 4px;-webkit-overflow-scrolling:touch}" +
    ".fb-empty{font:500 13px/1.45 Inter,sans-serif;color:var(--gray);text-align:center;padding:10px 0}" +
    ".fb-msg{align-self:flex-end;max-width:88%;background:var(--bgmuted);border-radius:16px 16px 6px 16px;padding:9px 12px 7px;box-shadow:var(--raised-sm)}" +
    ".fb-msg.st{align-self:stretch;max-width:none;border-radius:14px}" +
    ".fb-text{font:500 14.5px/1.45 Inter,sans-serif;color:var(--ink);white-space:pre-wrap;word-break:break-word}" +
    ".fb-meta{margin-top:3px;font:500 11px Inter,sans-serif;color:var(--gray);text-align:right}" +
    ".fb-meta .no{color:var(--terra)}" +
    ".fb-msg audio{display:block;width:240px;max-width:100%;height:40px}" +
    ".fb-msg.st audio{width:100%}" +
    ".fb-msg video{display:block;width:100%;max-width:260px;max-height:340px;border-radius:12px;background:#000}" +
    ".fb-msg.st video{max-width:none;max-height:440px}" +
    ".fb-comp{margin-top:12px;display:flex;align-items:flex-end;gap:8px}" +
    ".fb-ta{flex:1;min-height:44px;max-height:140px;box-sizing:border-box;border:none;border-radius:22px;padding:11px 14px;background:var(--bg);box-shadow:var(--inset);font:500 15px/1.4 Inter,sans-serif;color:var(--ink);resize:none;outline:none}" +
    ".fb-ib{flex:none;width:44px;height:44px;border-radius:50%;border:none;display:inline-flex;align-items:center;justify-content:center;background:var(--bgmuted);color:var(--ink);box-shadow:var(--raised-sm);cursor:pointer;padding:0}" +
    ".fb-ib svg{width:22px;height:22px}" +
    ".fb-ib.send{background:var(--terra);color:#fff}" +
    ".fb-ib.rec{background:#E5484D;color:#fff}" +
    ".fb-ib:disabled{opacity:.45}" +
    ".fb-recbar{flex:1;height:44px;border-radius:22px;background:var(--bg);box-shadow:var(--inset);display:flex;align-items:center;gap:10px;padding:0 14px;font:600 15px Inter,sans-serif;color:var(--ink)}" +
    ".fb-recbar i{width:10px;height:10px;border-radius:50%;background:#E5484D;animation:fbpulse 1s ease-in-out infinite}" +
    ".fb-recbar audio{flex:1;min-width:0;height:34px}" +
    "@keyframes fbpulse{50%{opacity:.25}}" +
    ".fb-prog{margin-top:10px;height:6px;border-radius:3px;background:var(--bgmuted);overflow:hidden}" +
    ".fb-prog b{display:block;height:100%;width:0;background:var(--terra);transition:width .2s}" +
    ".fb-note{margin-top:8px;font:500 12.5px/1.45 Inter,sans-serif;color:var(--gray)}" +
    ".fb-err{margin-top:6px;font:500 12.5px/1.45 Inter,sans-serif;color:oklch(62% 0.2 25)}" +
    ".fb-card{background:var(--bg);border-radius:18px;box-shadow:var(--raised);padding:14px 14px 12px;margin-bottom:12px}" +
    ".fb-card-h{display:flex;align-items:center;gap:10px;margin-bottom:10px}" +
    ".fb-card-h b{display:block;font:700 15px Manrope,Inter,sans-serif;color:var(--ink);line-height:1.3}" +
    ".fb-card-h .fb-sub{display:block;font:500 12px Inter,sans-serif;color:var(--gray);margin-top:2px}" +
    ".fb-card .fb-msg{align-self:stretch;max-width:none;margin-top:8px;border-radius:14px}" +
    ".fb-card .fb-msg:first-of-type{margin-top:0}" +
    ".fb-new{display:inline-block;line-height:1.5;margin-left:6px;padding:1px 7px;border-radius:8px;background:var(--terra);color:#fff;font:700 10.5px Inter,sans-serif;vertical-align:middle}" +
    ".fb-ask{background:var(--bg);border-radius:18px;box-shadow:var(--raised);padding:14px;margin-top:4px}" +
    ".fb-ask .cta{margin-top:10px;height:48px}" +
    ".cab-badge{flex:none;min-width:22px;height:22px;padding:0 7px;border-radius:11px;background:var(--terra);color:#fff;font:700 12px Inter,sans-serif;display:inline-flex;align-items:center;justify-content:center;margin-left:auto}";
  document.head.appendChild(css);

  var ICO = {
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.8 11a6.2 6.2 0 0 0 12.4 0M12 17.3V21"/></svg>',
    cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6.5" width="13" height="11" rx="2.5"/><path d="M16 10.5l5-3v9l-5-3"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="7" y="7" width="10" height="10" rx="2"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/></svg>',
    tg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" style="vertical-align:-4px;margin-right:6px"><path d="M21.4 4.3 2.9 11.4c-1.3.5-1.2 1.2-.2 1.5l4.7 1.5 1.8 5.6c.2.6.4.8.9.8.4 0 .6-.2.9-.4l2.3-2.2 4.7 3.5c.9.5 1.5.2 1.7-.8l3.1-14.6c.3-1.3-.5-1.9-1.4-1.5ZM8.6 14l9-5.7c.4-.3.8-.1.5.2l-7.4 6.8-.3 3.1L8.6 14Z"/></svg>'
  };

  function e(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  var MON = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  function when(iso) {
    var d = new Date(iso), now = new Date();
    var hm = ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
    var diff = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    if (diff === 0) return "сегодня " + hm;
    if (diff === 1) return "вчера " + hm;
    return d.getDate() + " " + MON[d.getMonth()] + " " + hm;
  }
  function msgHtml(m, wide, forAdmin) {
    var inner = "";
    if (m.kind === "voice") inner = '<audio controls preload="metadata" src="' + e(m.src) + '"></audio>';
    else if (m.kind === "video") {
      var ar = m.meta && m.meta.width && m.meta.height ? "aspect-ratio:" + m.meta.width + "/" + m.meta.height + ";" : "";
      inner = '<video controls playsinline webkit-playsinline preload="metadata" style="' + ar + '" src="' + e(m.src) + '#t=0.1"></video>';
    } else inner = '<div class="fb-text">' + e(m.text) + "</div>";
    var meta = when(m.at);
    if (forAdmin) meta += m.delivered ? " · в Telegram ✓" : ' · <span class="no">только в приложении</span>';
    return '<div class="fb-msg' + (wide ? " st" : "") + '">' + inner + '<div class="fb-meta">' + meta + "</div></div>";
  }
  function openTg() {
    var url = "https://t.me/" + TEACHER;
    if (window.tg && tg.openTelegramLink) tg.openTelegramLink(url);
    else window.open(url, "_blank");
  }

  /* ================= Николай: шторка-переписка ================= */
  function admHdrs() {
    return { "content-type": "application/json", "x-tg-init-data": (window.tg && tg.initData) || "", "x-site-auth": (window.state && state._siteAuth) || "" };
  }
  function pickMime(list) {
    if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return "";
    for (var i = 0; i < list.length; i++) if (MediaRecorder.isTypeSupported(list[i])) return list[i];
    return "";
  }
  function extOf(type, fallback) {
    if (/mp4|m4a|aac/.test(type)) return /video/.test(type) ? "mp4" : "m4a";
    if (/quicktime/.test(type)) return "mov";
    if (/webm/.test(type)) return "webm";
    if (/ogg/.test(type)) return "ogg";
    if (/mpeg/.test(type)) return "mp3";
    return fallback;
  }
  function mediaMeta(file, isVideo) {
    return new Promise(function (res) {
      var el = document.createElement(isVideo ? "video" : "audio");
      var url = URL.createObjectURL(file), done = false;
      function fin(o) { if (done) return; done = true; URL.revokeObjectURL(url); res(o); }
      el.preload = "metadata"; el.muted = true;
      el.onloadedmetadata = function () {
        fin({ duration: isFinite(el.duration) ? el.duration : 0, width: el.videoWidth || 0, height: el.videoHeight || 0 });
      };
      el.onerror = function () { fin({}); };
      setTimeout(function () { fin({}); }, 4000);
      el.src = url;
    });
  }

  window.openHwThread = function (it, name, onChange) {
    var c = (window.hwCatLabel && hwCatLabel(it.cat)) || "";
    var S = { msgs: null, canTg: true, busy: false, rec: null, recBlob: null, recUrl: "", recT0: 0, timer: 0 };
    var o = admSheetOpen(
      '<div style="display:flex;align-items:center;gap:10px;">' + (window.hwBall ? hwBall(it.cat, 30) : "") +
        '<div style="min-width:0;"><div style="font:700 17px Manrope,Inter,sans-serif;">Ответ: ' + e(name) + "</div>" +
        '<div class="lesson-sub" style="margin-top:2px;">' + e([c, it.kind === "quiz" ? "Тест после лекции" : it.title].filter(Boolean).join(" · ")) + "</div></div></div>" +
      '<div class="fb-thread" id="fb-th"><div class="fb-empty">Загружаю…</div></div>' +
      '<div id="fb-tgnote"></div>' +
      '<div class="fb-comp" id="fb-comp"></div>' +
      '<div class="fb-prog" id="fb-prog" style="display:none;"><b></b></div>' +
      '<div class="fb-err" id="fb-err"></div>' +
      '<input type="file" id="fb-file" accept="video/*" style="display:none;">');
    var sheet = o.firstChild;
    if (window.wireSheetSwipe) wireSheetSwipe(sheet, close);
    var th = o.querySelector("#fb-th"), comp = o.querySelector("#fb-comp"), err = o.querySelector("#fb-err");
    var prog = o.querySelector("#fb-prog"), file = o.querySelector("#fb-file");
    o.addEventListener("click", function (ev) { if (ev.target === o) stopRec(true); });

    function close() { stopRec(true); admSheetClose(); }
    function paint() {
      if (!S.msgs) return;
      th.innerHTML = S.msgs.length ? S.msgs.map(function (m) { return msgHtml(m, false, true); }).join("") :
        '<div class="fb-empty">Напиши текст, запиши голосовое или видео — ученик увидит ответ в приложении, а копия придёт ему в бот.</div>';
      th.scrollTop = th.scrollHeight;
      o.querySelector("#fb-tgnote").innerHTML = S.canTg ? "" :
        '<div class="fb-note">Бот пока не знает Telegram этого ученика — ответ появится у него в приложении (Кабинет → Ответы Николая), но уведомление в бот не придёт.</div>';
    }
    function load() {
      fetch(API + "?item=" + encodeURIComponent(it.id), { headers: admHdrs() }).then(function (r) { return r.json(); }).then(function (d) {
        S.msgs = d && d.ok ? d.msgs : [];
        S.canTg = !(d && d.ok && d.canTg === false);
        if (!(d && d.ok)) err.textContent = "Не удалось загрузить переписку: " + ((d && d.error) || "нет связи");
        paint();
      }, function () { S.msgs = []; err.textContent = "Нет связи. Попробуй ещё раз."; paint(); });
    }

    /* ----- поле ввода: обычный вид ----- */
    function compIdle(keep) {
      var val = keep || "";
      comp.innerHTML =
        '<button class="fb-ib" type="button" id="fb-cam" aria-label="Видео">' + ICO.cam + "</button>" +
        '<textarea class="fb-ta" id="fb-ta" rows="1" placeholder="Сообщение…"></textarea>' +
        '<button class="fb-ib" type="button" id="fb-act" aria-label="Голосовое">' + ICO.mic + "</button>";
      var ta = comp.querySelector("#fb-ta"), act = comp.querySelector("#fb-act");
      ta.value = val;
      function sync() {
        ta.style.height = "auto"; ta.style.height = Math.min(140, ta.scrollHeight) + "px";
        var has = !!ta.value.trim();
        act.className = "fb-ib" + (has ? " send" : "");
        act.innerHTML = has ? ICO.send : ICO.mic;
        act.setAttribute("aria-label", has ? "Отправить" : "Голосовое");
      }
      ta.oninput = sync; sync();
      act.onclick = function () {
        if (S.busy) return;
        var t = ta.value.trim();
        if (t) sendText(t, ta); else startRec();
      };
      comp.querySelector("#fb-cam").onclick = function () { if (!S.busy) { file.value = ""; file.click(); } };
    }

    function sendText(t, ta) {
      S.busy = true; err.textContent = "";
      post({ action: "send", id: it.id, kind: "text", text: t }).then(function (r) {
        S.busy = false;
        if (r.ok) { ta.value = ""; compIdle(); added(r); }
        else err.textContent = "Не отправилось: " + (r.error || "нет связи") + ". Попробуй ещё раз.";
      });
    }
    function added(r) {
      S.msgs = (S.msgs || []).concat([r.msg]);
      if (!r.delivered && r.why !== "no-tg") err.textContent = "В приложении сохранено, но Telegram не доставил: " + r.why;
      if (r.why === "no-tg") S.canTg = false;
      paint();
      if (onChange) onChange();
    }
    function post(body) {
      return fetch(API, { method: "POST", headers: admHdrs(), body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return { ok: false }; }); }, function () { return { ok: false }; });
    }

    /* ----- голосовое ----- */
    function startRec() {
      err.textContent = "";
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { err.textContent = "Этот браузер не умеет записывать звук."; return; }
      navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then(function (stream) {
        var mime = pickMime(["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"]);
        var rec;
        try { rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream); } catch (x) { rec = new MediaRecorder(stream); }
        var chunks = [];
        rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
        rec.onstop = function () {
          stream.getTracks().forEach(function (t) { t.stop(); });
          if (S.rec && S.rec._cancel) { S.rec = null; return; }
          var type = (rec.mimeType || mime || "audio/mp4").split(";")[0];
          S.recBlob = new Blob(chunks, { type: type });
          S.recDur = (Date.now() - S.recT0) / 1000;
          S.rec = null;
          compPreview();
        };
        S.rec = rec; S.recT0 = Date.now();
        rec.start(250);
        compRecording();
      }, function () { err.textContent = "Нет доступа к микрофону. Разреши его в настройках и попробуй ещё раз."; });
    }
    function stopRec(cancel) {
      clearInterval(S.timer);
      if (S.rec) { if (cancel) S.rec._cancel = true; try { S.rec.stop(); } catch (x) {} }
      if (cancel && S.recUrl) { URL.revokeObjectURL(S.recUrl); S.recUrl = ""; S.recBlob = null; }
    }
    function compRecording() {
      comp.innerHTML =
        '<button class="fb-ib" type="button" id="fb-del" aria-label="Удалить">' + ICO.trash + "</button>" +
        '<div class="fb-recbar"><i></i><span id="fb-t">0:00</span><span style="font-weight:500;color:var(--gray);font-size:13px;">идёт запись</span></div>' +
        '<button class="fb-ib rec" type="button" id="fb-stop" aria-label="Стоп">' + ICO.stop + "</button>";
      var tEl = comp.querySelector("#fb-t");
      S.timer = setInterval(function () {
        var s = Math.floor((Date.now() - S.recT0) / 1000);
        tEl.textContent = Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2);
      }, 250);
      comp.querySelector("#fb-stop").onclick = function () { stopRec(false); };
      comp.querySelector("#fb-del").onclick = function () { stopRec(true); compIdle(); };
    }
    function compPreview() {
      S.recUrl = URL.createObjectURL(S.recBlob);
      comp.innerHTML =
        '<button class="fb-ib" type="button" id="fb-del" aria-label="Удалить">' + ICO.trash + "</button>" +
        '<div class="fb-recbar" style="padding:0 6px 0 10px;"><audio controls preload="auto" src="' + S.recUrl + '"></audio></div>' +
        '<button class="fb-ib send" type="button" id="fb-go" aria-label="Отправить">' + ICO.send + "</button>";
      comp.querySelector("#fb-del").onclick = function () { stopRec(true); compIdle(); };
      comp.querySelector("#fb-go").onclick = function () {
        var b = S.recBlob, type = b.type || "audio/mp4";
        var f = new File([b], "voice." + extOf(type, "m4a"), { type: type });
        upload(f, "voice", { duration: S.recDur || 0 });
      };
    }

    /* ----- видео: снять или выбрать ----- */
    file.onchange = function () {
      var f = file.files && file.files[0];
      if (!f) return;
      if (!/^video\//.test(f.type || "") && !/\.(mov|mp4|m4v|webm|3gp)$/i.test(f.name || "")) { err.textContent = "Это не видео."; return; }
      mediaMeta(f, true).then(function (m) { upload(f, "video", m); });
    };

    function upload(f, kind, m) {
      S.busy = true; err.textContent = "";
      var keepText = (comp.querySelector("#fb-ta") || {}).value || "";
      comp.innerHTML = '<div class="fb-recbar" style="justify-content:center;font-weight:600;" id="fb-up">' +
        (kind === "voice" ? "Отправляю голосовое…" : "Загружаю видео… 0%") + "</div>";
      prog.style.display = kind === "video" ? "" : "none";
      var bar = prog.firstChild; bar.style.width = "0";
      var upEl = comp.querySelector("#fb-up");
      var type = f.type || (kind === "voice" ? "audio/mp4" : "video/mp4");
      var path = "fb/" + kind + "-" + Date.now().toString(36) + "." + extOf(type, kind === "voice" ? "m4a" : "mp4");
      loadBlobClient().then(function (client) {
        return client.upload(path, f, {
          access: "private",
          handleUploadUrl: "/api/fb-upload",
          clientPayload: JSON.stringify({ initData: (window.tg && tg.initData) || "", siteAuth: (window.state && state._siteAuth) || "" }),
          contentType: type,
          multipart: f.size > 8 * 1024 * 1024,
          onUploadProgress: function (ev) {
            var p = Math.round(100 * Math.min(1, (ev.loaded || 0) / (f.size || 1)));
            bar.style.width = p + "%";
            if (kind === "video") upEl.textContent = (p < 100 ? "Загружаю видео… " + p + "%" : "Отправляю ученику…");
          }
        });
      }).then(function (blob) {
        return post({ action: "send", id: it.id, kind: kind, pathname: blob.pathname, mime: type, size: f.size,
          duration: m.duration || 0, width: m.width || 0, height: m.height || 0 });
      }).then(function (r) {
        S.busy = false; prog.style.display = "none";
        if (S.recUrl) { URL.revokeObjectURL(S.recUrl); S.recUrl = ""; S.recBlob = null; }
        if (r && r.ok) { compIdle(keepText); added(r); }
        else { compIdle(keepText); err.textContent = "Не отправилось: " + ((r && r.error) || "нет связи") + ". Попробуй ещё раз."; }
      }).catch(function (x) {
        S.busy = false; prog.style.display = "none";
        compIdle(keepText);
        err.textContent = "Файл не загрузился: " + ((x && x.message) || "нет связи") + ". Попробуй ещё раз.";
      });
    }

    compIdle();
    load();
  };

  /* ================= Ученик: «Ответы Николая» ================= */
  function who() {
    return {
      initData: (window.tg && tg.initData) || "",
      accessToken: (window.state && !state.adminMode && state.accessToken) || ""
    };
  }
  function stPost(body) {
    var b = who(); Object.keys(body).forEach(function (k) { b[k] = body[k]; });
    if (!b.initData && !b.accessToken) return Promise.resolve({ ok: false });
    return fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }); }, function () { return { ok: false }; });
  }
  window.loadFbCount = function (force) {
    if (FB._cLoading || (!force && FB.count !== null && Date.now() - FB.countAt < 30000)) return;
    FB._cLoading = true;
    stPost({ action: "count" }).then(function (d) {
      FB._cLoading = false; FB.countAt = Date.now();
      var n = d && d.ok ? d.unread : 0;
      if (n !== FB.count) { FB.count = n; if (state.screen === "profile") render(); }
    });
  };
  window.fbRowHtml = function () {
    loadFbCount();
    var n = FB.count || 0;
    return '<div class="cab-row" data-act="cab-fb"><div class="cab-ico">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--terra)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12.5a7.5 7.5 0 0 1-11 6.6L4 20l1.1-4.2A7.5 7.5 0 1 1 20 12.5Z"/><path d="M9 11h6M9 14h4"/></svg>' +
      '</div><div class="cab-row-txt"><b>Ответы Николая</b><div>' + (n ? "Новых: " + n : "Разбор твоих ДЗ — текстом, голосом и видео") + "</div></div>" +
      (n ? '<span class="cab-badge">' + n + "</span>" : '<div class="cab-chev">›</div>') + "</div>";
  };
  window.renderCabFb = function () {
    if (!FB.data && !FB.loading) {
      FB.loading = true;
      stPost({ action: "mine" }).then(function (d) {
        FB.loading = false;
        FB.data = d && d.ok ? d : { ok: false, threads: [] };
        FB.count = 0; FB.countAt = Date.now();
        if (state.screen === "cab-fb") render();
      });
    }
    var d = FB.data, body;
    if (!d) body = '<div class="courses-empty">Загружаю…</div>';
    else if (!d.ok) body = '<div class="instruction-note">Не получилось загрузить ответы. Открой экран ещё раз через минуту.</div>';
    else if (!d.threads.length) body = '<div class="instruction-note">Здесь появятся ответы Николая на твои домашние задания — текстом, голосом или видео. Сдай ДЗ, и он посмотрит его 🙌</div>';
    else body = d.threads.map(function (t) {
      var sub = [t.lessonNo ? "Урок " + t.lessonNo : "", t.topic, t.catLabel].filter(Boolean).join(" · ");
      var hasNew = t.msgs.some(function (m) { return !m.read; });
      return '<div class="fb-card"><div class="fb-card-h">' + (window.hwBall ? hwBall(t.cat, 32) : "") +
        '<div style="min-width:0;"><b>' + e(t.title) + (hasNew ? '<span class="fb-new">новое</span>' : "") + "</b><span class=\"fb-sub\">" + e(sub) + "</span></div></div>" +
        t.msgs.map(function (m) { return msgHtml(m, true, false); }).join("") + "</div>";
    }).join("");
    return '<div class="cab-screen-title">Ответы Николая</div>' + body +
      '<div class="fb-ask"><div class="cab-mute" style="font-size:13.5px;color:var(--ink);">Хочешь что-то уточнить лично? Напиши Николаю в Telegram — он ответит.</div>' +
      '<button class="cta" type="button" data-fb-tg="1">' + ICO.tg + "Написать Николаю</button></div>";
  };
  window.wireCabFb = function (root) {
    var b = root.querySelector("[data-fb-tg]");
    if (b) b.onclick = openTg;
  };
  window.fbResetData = function () { FB.data = null; };

  /* открытие из бота: кнопка «Открыть в приложении» → ?startapp=fb */
  window.fbFromLink = function () {
    var sp = "";
    try { sp = (window.tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || ""; } catch (x) {}
    if (!sp) { try { var q = new URLSearchParams(location.search); sp = q.get("startapp") || q.get("tgWebAppStartParam") || ""; } catch (x) {} }
    return sp === "fb";
  };
})();
