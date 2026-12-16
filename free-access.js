/* 16.12 (Коля): «Бесплатный доступ» в режиме админа — пригласить человека по
   никнейму Telegram прямо из бота/приложения, без захода в базу.
   Тот же механизм, что кнопка в базе (baza-dannih api/_free.js):
   POST /api/students?invite=1 { username, name, studioName } с токеном преподавателя.
   Человек получает темы как у всех, в Кабинете ∞ и ряд из 8 точек, бот присылает
   ему приветствие со ссылкой. Берёт из app.js: state, app, render, go, ACTS,
   backBtn, wireActs, esc, BAZA_API, bazaAuthHeaders. */
(function () {
  var F = window.FREEX = { list: null, busy: false, msg: "", sending: false, form: { u: "", n: "", lz: "" } };

  function load(force) {
    if ((F.list && !force) || F.busy) return;
    F.busy = true;
    fetch(BAZA_API + "/api/students", { headers: bazaAuthHeaders() })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        F.list = ((d && d.students) || []).filter(function (s) { return s.free && s.inviteUsername; });
      }, function () { F.list = F.list || []; F.msg = "Не удалось загрузить список. Проверь интернет."; })
      .then(function () { F.busy = false; if (state.screen === "admin-free") render(); });
  }

  function field(id, label, ph, val) {
    return '<label style="display:block;margin-top:12px;"><div class="lesson-sub" style="margin-bottom:6px;">' + label + "</div>" +
      '<input id="' + id + '" class="field-input" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' + ph + '" value="' + esc(val || "") + '"></label>';
  }

  window.renderAdminFree = function () {
    load();
    var form = '<div class="cab-card" style="margin:0;">' +
      '<div style="font:700 15px Manrope,sans-serif;">Открыть доступ</div>' +
      '<div class="lesson-sub" style="margin-top:4px;line-height:1.4;">Темы как у всех, в Кабинете ∞ вместо числа уроков. Бот сам пришлёт человеку ссылку на приложение.</div>' +
      field("fx-u", "Никнейм в Telegram", "@ivan_petrov", F.form.u) +
      field("fx-n", "Имя для карточки — можно пусто, возьму из Telegram", "Иван Петров", F.form.n) +
      field("fx-lz", "Фамилия в расписании ЛЗ — если ходит в студию", "Петров", F.form.lz) +
      '<button class="cta terra" data-fx="send" style="margin-top:14px;"' + (F.sending ? " disabled" : "") + ">" + (F.sending ? "Открываю…" : "Открыть доступ") + "</button>" +
      (F.msg ? '<div class="lesson-sub" style="margin-top:10px;line-height:1.4;">' + esc(F.msg) + "</div>" : "") +
      "</div>";

    var listHtml;
    if (!F.list) listHtml = '<div class="courses-empty">Загружаю…</div>';
    else if (!F.list.length) listHtml = '<div class="lesson-sub">Пока никого.</div>';
    else listHtml = F.list.map(function (s) {
      var st = !s.tgId ? "ждёт Start в боте" : (s.freeWelcomeAt ? "ссылка отправлена" : "привязан");
      return '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:11px 0;border-top:1px solid var(--line);">' +
        '<div><div style="font:700 15px Manrope,sans-serif;">' + esc(s.name) + "</div>" +
        '<div class="lesson-sub" style="margin-top:2px;">@' + esc(s.inviteUsername) + (s.studioName ? " · ЛЗ: " + esc(s.studioName) : "") + "</div></div>" +
        '<span class="lesson-sub" style="text-align:right;' + (!s.tgId ? "color:oklch(78% 0.12 80);" : "") + '">' + st + "</span></div>";
    }).join("");
    var listCard = '<div class="cab-card" style="margin:0;"><div class="lesson-sub">С бесплатным доступом' + (F.list && F.list.length ? " · " + F.list.length : "") + "</div>" + listHtml + "</div>";

    app.innerHTML = '<div class="top pb8">' + backBtn("back") +
      '<div><div class="top-title lg">Бесплатный доступ</div><div class="top-sub">Админ</div></div></div>' +
      '<div style="padding:8px 16px 130px;display:flex;flex-direction:column;gap:12px;">' + form + listCard + "</div>";
    wireActs();

    ["fx-u", "fx-n", "fx-lz"].forEach(function (id, i) {
      var el = document.getElementById(id);
      if (el) el.addEventListener("input", function () { F.form[["u", "n", "lz"][i]] = el.value; });
    });
    var b = app.querySelector('[data-fx="send"]');
    if (b) b.addEventListener("click", function (e) {
      e.stopPropagation();
      var u = String(F.form.u || "").trim();
      if (!u) { F.msg = "Вставь никнейм — например @ivan_petrov."; render(); return; }
      F.sending = true; F.msg = ""; render();
      fetch(BAZA_API + "/api/students?invite=1", {
        method: "POST", headers: bazaAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ username: u, name: F.form.n, studioName: F.form.lz })
      }).then(function (r) { return r.json().then(function (d) { return { st: r.status, d: d }; }); })
        .then(function (x) {
          F.sending = false;
          if (x.st !== 200) { F.msg = (x.d && x.d.error) || "Не получилось, попробуй ещё раз."; render(); return; }
          var s = x.d.student || {}, w = x.d.welcome || {};
          F.msg = !x.d.found
            ? "Готово. @" + s.inviteUsername + " ещё не нажимал Start в боте — как нажмёт, бот сам пришлёт ему ссылку (в течение суток или когда откроешь этот экран)."
            : (w.sent ? "Готово. Бот отправил " + s.name + " ссылку на приложение." : (s.freeWelcomeAt ? "Доступ уже был открыт, ссылку он получал раньше." : "Доступ открыт, но сообщение не ушло: " + (w.error || "бот не смог написать") + "."));
          F.form = { u: "", n: "", lz: "" };
          F.list = null; render();
        }, function () { F.sending = false; F.msg = "Нет связи, попробуй ещё раз."; render(); });
    });
  };

  ACTS["admin-hub-free"] = function () { F.msg = ""; F.list = null; go("admin-free"); };
  if (window.app && state && state.screen === "admin-free") render();
})();
