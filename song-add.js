/* 19.12 (Николай): ученик сам добавляет свою песню — минус, плюс, текст и тап.
   Экран «song-add» в стиле «Разметки караоке» Николая (классы .kadm/.kstep).
   Шаги по порядку, всё сохраняется само:
     1. Минус (создаёт песню, название и исполнитель — из тегов файла)
     2. Плюс — та же песня с голосом артиста (обязательно)
     3. Название и исполнитель (можно поправить)
     4. Текст — вставить, каждая строка с новой строки
     5. Тап — открывает караоке в режиме разметки (karFixTapGo), с подсказками (TapTour)
   Песни Николая ученик тоже открывает здесь, но только шаги «Текст» и «Тап».
   Когда всё готово — Николаю уведомление в бот (api/karaoke {added}).
   Берёт из app.js/karaoke.js/tracks.js: state, app, render, go, esc, plural, KAR, karSession,
   karAdmPeaks, karBuildLines, karFixTapGo, karToast, trkHaptic, CoverExtractor, PaletteResolver,
   TrackCovers, trkBlobToB64, BAZA_API, cabBack, wireActs, karAdmStep. */
(function () {
  var MAX = 25 * 1024 * 1024;
  var SA = window.SA = { song: null, busy: {}, msg: "", err: false, lyrOpen: false, done: false };

  function mine(s) { return !s || s.addedBy === "student"; }
  function nLines(s) { return s ? karBuildLines(s, null).length : 0; }
  function nTimed(s) { return s ? karBuildLines(s, null).filter(function (l) { return l.t != null; }).length : 0; }
  function has(s, k) { return !!(s && s[k] && s[k].url); }

  var SongAdd = window.SongAdd = {
    // песня ученика, где чего-то не хватает: из «Мои треки» открываем этот экран, а не караоке
    incomplete: function (s) {
      if (!s || s.addedBy !== "student") return false;
      var n = nLines(s);
      return !has(s, "music") || !has(s, "voice") || !n || nTimed(s) < n;
    },
    open: function (song) {
      SA.song = song || null; SA.busy = {}; SA.msg = ""; SA.err = false; SA.lyrOpen = !!(song && !nLines(song)); SA.done = false;
      go("song-add");
    }
  };

  function msg(t, err) { SA.msg = t || ""; SA.err = !!err; var m = app.querySelector(".kadm .msg"); if (m) { m.textContent = SA.msg; m.classList.toggle("err", SA.err); } }

  function patch(fields) {
    var s = SA.song;
    return karSession().then(function (sess) {
      return fetch(BAZA_API + "/api/player-tracks?id=" + encodeURIComponent(s.id), {
        method: "PATCH", headers: { "Content-Type": "application/json", "X-Player-Session": sess }, body: JSON.stringify(fields)
      });
    }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
      if (d && d.song) Object.keys(d.song).forEach(function (k) { s[k] = d.song[k]; });
      KAR.songs = null; // «Мои треки» перечитаются
      return s;
    });
  }

  function blobClient() {
    return new Promise(function (res, rej) {
      if (window.BlobClient && window.BlobClient.upload) return res(window.BlobClient);
      var sc = document.createElement("script");
      sc.src = "/vendor/blob-client.js";
      sc.onload = function () { window.BlobClient ? res(window.BlobClient) : rej(new Error("no client")); };
      sc.onerror = rej;
      document.head.appendChild(sc);
    });
  }

  function label(kind, t) { var el = app.querySelector('[data-sa="' + kind + '"] .sub'); if (el) el.textContent = t; }

  // kind: "music" (минус) | "voice" (плюс)
  function upload(kind, file) {
    if (file.size > MAX) { msg("Файл больше 25 МБ — выбери поменьше", true); return; }
    if (file.type && !/^audio\//.test(file.type)) { msg("Это не аудиофайл", true); return; }
    SA.busy[kind] = true; msg("");
    label(kind, "Читаю файл…");
    var sess, tags = null, dur = 0, probeUrl = URL.createObjectURL(file), probe = new Audio();
    probe.preload = "metadata"; probe.src = probeUrl;
    probe.onloadedmetadata = function () { dur = isFinite(probe.duration) ? probe.duration : 0; };
    var ext = (file.name.split(".").pop() || "mp3").toLowerCase().replace(/[^a-z0-9]/g, "") || "mp3";
    var name = "tracks/" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + "." + ext;
    var blobUrl = null;
    CoverExtractor.read(file, file.name).then(function (r) {
      tags = r;
      return karSession();
    }).then(function (s) {
      sess = s;
      if (SA.song) return SA.song;
      // песни ещё нет — создаём её с названием и исполнителем из тегов минуса
      return fetch(BAZA_API + "/api/player-tracks", {
        method: "POST", headers: { "Content-Type": "application/json", "X-Player-Session": sess },
        body: JSON.stringify({ title: tags.title, artist: tags.artist })
      }).then(function (r) {
        if (r.status === 409) throw new Error("limit");
        if (!r.ok) throw new Error(r.status);
        return r.json();
      }).then(function (d) { SA.song = d.song; return d.song; });
    }).then(function () { return blobClient(); }).then(function (BC) {
      label(kind, "Загружаю… 0%");
      return BC.upload(name, file, {
        access: "public", contentType: file.type || "audio/mpeg",
        handleUploadUrl: BAZA_API + "/api/player-upload", clientPayload: "ps:" + sess,
        onUploadProgress: function (p) { label(kind, "Загружаю… " + Math.round(p.percentage) + "%"); }
      });
    }).then(function (blob) {
      blobUrl = blob.url;
      label(kind, "Сохраняю…");
      return karAdmPeaks(file).catch(function () { return null; }).then(function (pk) {
        var f = {};
        f[kind] = { url: blob.url, name: file.name, durationSec: Math.round(dur) };
        if (pk) { if (kind === "music") { f.peaksMusic = pk; f.peaks = pk; } else f.peaksVoice = pk; }
        return patch(f);
      });
    }).then(function () {
      URL.revokeObjectURL(probeUrl);
      // обложка — из тегов файла, если её ещё нет
      var s = SA.song;
      if (tags && tags.picture && !(KAR.covers && KAR.covers[s.id])) {
        CoverExtractor.thumb(tags.picture).then(function (t) {
          var rec = { src: blobUrl, tagTitle: tags.titleFromTags ? tags.title : "", tagArtist: tags.artist || "", status: "cover", manual: false, v: 0,
            palette: PaletteResolver.fromPixels(t.pixels, t.size, t.size), local: URL.createObjectURL(t.jpeg) };
          return trkBlobToB64(t.jpeg).then(function (b64) { TrackCovers.tried[s.id + "|" + blobUrl] = true; return TrackCovers.store(s, rec, b64); });
        }).catch(function () {});
      }
      SA.busy[kind] = false;
      if (typeof trkHaptic === "function") trkHaptic();
      if (state.screen === "song-add") render();
    }).catch(function (e) {
      URL.revokeObjectURL(probeUrl);
      SA.busy[kind] = false;
      if (state.screen === "song-add") render();
      msg(e && e.message === "limit" ? "Уже 15 треков — сначала удали ненужные" : "Не загрузилось. Проверь интернет и попробуй ещё раз.", true);
    });
  }

  function pickFile(kind) {
    if (SA.busy[kind]) return;
    var inp = document.createElement("input");
    inp.type = "file"; inp.accept = "audio/*,.mp3,.m4a,.wav,.flac,.aac,.ogg"; inp.style.display = "none";
    document.body.appendChild(inp);
    inp.addEventListener("change", function () {
      var f = inp.files && inp.files[0];
      inp.parentNode.removeChild(inp);
      if (f) upload(kind, f);
    });
    inp.click();
  }

  function saveLyrics(txt) {
    var s = SA.song;
    txt = String(txt || "").replace(/\r/g, "");
    // время остаётся у строк, текст которых не поменялся
    var keep = {};
    karBuildLines(s, null).forEach(function (l) { if (l.t != null && keep[l.text] == null) keep[l.text] = l.t; });
    var times = [];
    txt.split("\n").forEach(function (line, i) { var t = line.trim(); if (t && keep[t] != null) times.push({ i: i, t: keep[t], text: t }); });
    msg("Сохраняю текст…");
    return patch({ lyrics: txt, lyricTimes: times }).then(function () { SA.lyrOpen = false; msg(""); render(); })
      .catch(function () { msg("Текст не сохранился. Проверь интернет и нажми ещё раз.", true); });
  }

  function openTap() {
    var s = SA.song;
    var lines = karBuildLines(s, null), first = 0;
    for (var i = 0; i < lines.length; i++) if (lines[i].t == null) { first = i; break; }
    KAR.song = s; KAR.fromSongAdd = true; KAR.fromAdmEdit = false; KAR.startK = null; KAR.tapMode = false;
    window.TAP_TOUR_PENDING = true; // подсказки на экране караоке (tap-tour.js)
    go("karaoke-play");
    setTimeout(function () { karFixTapGo(first); }, 0);
  }

  function notifyAdded() {
    var s = SA.song, key = "sa-added-" + s.id;
    try { if (localStorage.getItem(key)) return; } catch (e) {}
    karSession().then(function (sess) {
      return fetch("/api/karaoke", {
        method: "POST", headers: { "Content-Type": "application/json", "X-Player-Session": sess },
        body: JSON.stringify({ added: true, songId: s.id, initData: (window.tg && tg.initData) || "",
          name: (state.studentPublicData && state.studentPublicData.student && state.studentPublicData.student.name) || "" })
      });
    }).then(function (r) { if (r.ok) { try { localStorage.setItem(key, "1"); } catch (e) {} } }).catch(function () {});
  }

  window.renderSongAdd = function () {
    if (window.closeTapTour) closeTapTour();
    var s = SA.song, own = mine(s);
    var hasM = has(s, "music"), hasV = has(s, "voice");
    var lines = s ? karBuildLines(s, null) : [], n = lines.length, timed = lines.filter(function (l) { return l.t != null; }).length;
    var files = own ? (hasM && hasV) : true;
    var ready = !!s && files && n > 0 && timed >= n;
    function fsub(f) { return f.name ? String(f.name).slice(0, 48) : "Загружен"; }
    var st = function (key, num, done, title, sub, act, extra, off) {
      return karAdmStep(key, num, done, title, sub, act, extra).replace('class="kstep"', 'class="kstep' + (off ? " off" : "") + '"').replace('data-ka="', 'data-sa="');
    };
    var k = 0, html = "";
    if (own) {
      html += st("music", ++k, hasM, "Минус", SA.busy.music ? "Читаю файл…" : (hasM ? fsub(s.music) : "Музыка без голоса — под неё ты поёшь"), hasM ? "Заменить" : "Выбрать файл", "", false);
      html += st("voice", ++k, hasV, "Плюс", SA.busy.voice ? "Читаю файл…" : (hasV ? fsub(s.voice) : "Та же песня с голосом артиста"), hasV ? "Заменить" : "Выбрать файл", "", !s);
      if (s) html += '<div class="kstep sa-name" data-sa-name><div class="kstep-top"><div class="kstep-n done">✓</div><div class="kstep-t"><b>Название и исполнитель</b>' +
        '<div class="sa-fields"><input type="text" data-sa-f="title" maxlength="160" placeholder="Название песни" value="' + esc(s.title || "") + '">' +
        '<input type="text" data-sa-f="artist" maxlength="120" placeholder="Исполнитель" value="' + esc(s.artist || "") + '"></div></div></div></div>';
    }
    html += st("lyrics", ++k, n > 0, "Текст", n ? n + " " + plural(n, "строка", "строки", "строк") : "Скопируй текст песни с любого сайта и вставь", n ? "Изменить" : "Вставить",
      SA.lyrOpen ? '<div class="sa-lyr" style="margin-top:12px;"><textarea rows="10" placeholder="Вставь текст. Каждая строка песни — с новой строки, куплеты раздели пустой строкой.">' + esc((s && s.lyrics) || "") + "</textarea>" +
        '<div class="row2"><button class="btn2" data-sa-l="cancel">Отмена</button><button class="btn2 main" data-sa-l="save">Сохранить текст</button></div></div>'
        : (n ? '<div class="kprev">' + lines.slice(0, 2).map(function (l) { return "<div>" + esc(l.text) + "</div>"; }).join("") +
          (n > 2 ? '<div class="more">… ещё ' + (n - 2) + " " + plural(n - 2, "строка", "строки", "строк") + "</div>" : "") + "</div>" : ""),
      !(s && (own ? files : true)));
    html += st("tap", ++k, n > 0 && timed >= n, "Разметка (тап)", n ? (timed >= n ? "Все строки размечены" : "Размечено " + timed + " из " + n) : "Отмечаешь, когда начинается каждая строка", timed ? "Исправить" : "Начать",
      "", !(n > 0 && (own ? hasM : has(s, "music"))));

    app.innerHTML = '<div style="padding:var(--screen-top) 0 130px;">' +
      '<div style="padding:0 20px;">' + cabBack().replace("<span>Кабинет</span>", "<span>Мои треки</span>") + '<div class="cab-screen-title">' + (s ? esc(s.title || "Новая песня") : "Новая песня") + "</div>" +
      '<div class="lesson-sub" style="margin:-4px 0 4px;line-height:1.4;">' + (own ? "Шаги по порядку — всё сохраняется само. Можно закрыть и доделать потом." : "Песню добавил Николай — здесь ты можешь поправить текст и разметку.") + "</div></div>" +
      '<div class="kadm"><div class="ksteps">' + html + "</div>" +
      (ready ? '<div class="sa-ready"><b>Песня готова 🎉</b><span>' + (own ? "Николай получил уведомление и сможет её проверить." : "Изменения сохранены.") + '</span><button class="cta terra" data-sa="sing" style="margin-top:12px;">Петь</button></div>' : "") +
      '<div class="msg' + (SA.err ? " err" : "") + '">' + esc(SA.msg) + "</div></div></div>";
    wireActs();
    if (ready && own) notifyAdded();

    function on(key, fn) { var el = app.querySelector('[data-sa="' + key + '"]'); if (el && !el.classList.contains("off")) el.onclick = fn; }
    on("music", function () { pickFile("music"); });
    on("voice", function () { pickFile("voice"); });
    on("lyrics", function (ev) { if (ev.target.closest(".sa-lyr")) return; SA.lyrOpen = !SA.lyrOpen; render(); });
    on("tap", openTap);
    on("sing", function () { KAR.song = SA.song; KAR.fromSongAdd = true; KAR.fromAdmEdit = false; KAR.startK = null; KAR.tapMode = false; go("karaoke-play"); });
    var sv = app.querySelector('[data-sa-l="save"]');
    if (sv) sv.onclick = function (ev) { ev.stopPropagation(); saveLyrics(app.querySelector(".sa-lyr textarea").value); };
    var cn = app.querySelector('[data-sa-l="cancel"]');
    if (cn) cn.onclick = function (ev) { ev.stopPropagation(); SA.lyrOpen = false; render(); };
    var ta = app.querySelector(".sa-lyr textarea");
    if (ta) ta.addEventListener("click", function (ev) { ev.stopPropagation(); });
    Array.prototype.forEach.call(app.querySelectorAll("[data-sa-f]"), function (inp) {
      inp.addEventListener("change", function () {
        var f = {}; f[inp.getAttribute("data-sa-f")] = inp.value.trim();
        if (f.title === "") { inp.value = SA.song.title || ""; return; }
        patch(f).then(function () { msg("Сохранено ✓"); }).catch(function () { msg("Не сохранилось. Проверь интернет.", true); });
      });
    });
  };

  // «Готово» в разметке — назад на этот экран, если пришли отсюда
  if (typeof window.karFixTapDone === "function") {
    var orig = window.karFixTapDone;
    window.karFixTapDone = function () {
      orig.apply(this, arguments);
      if (KAR.fromSongAdd && SA.song) { KAR.fromSongAdd = false; setTimeout(function () { go("song-add"); }, 600); }
    };
  }
})();
