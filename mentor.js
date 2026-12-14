/* 14.12 (Коля): «Наставничество» в приложении.
   • Ученик: страница nikolaisept.vercel.app → кнопка «Перейти к оплате» → t.me/your_vocal_teacher_bot?startapp=mentor_1|mentor_2
     → приложение сразу открывается на экране «Наставничество»: выбранный формат, как проходит, условия,
     реквизиты, «Прикрепить чек». На каждом шаге — «Написать Николаю» (@nikolaisept1).
   • Николай: Админ → «Наставничество» — чеки ждут подтверждения, активные ученики и до какого числа.
   Данные — /api/bot?path=mentor (api/_mentor.js, своя таблица в Postgres). */
(function () {
  var API = "/api/bot?path=mentor";
  var CONTACT_URL = "https://t.me/nikolaisept1";
  var M = window.MENTOR = { data: null, busy: false, err: "", list: null, listBusy: false };
  var PLANS = {
    1: { title: "1 раз в неделю", amount: "2 000 ₽", reviews: "4 разбора записей в месяц" },
    2: { title: "2 раза в неделю", amount: "4 000 ₽", reviews: "8 разборов записей в месяц" }
  };
  var MON = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  function dmy(s) { var d = new Date(s); return isNaN(d) ? "" : d.getDate() + " " + MON[d.getMonth()]; }
  function hdrs(js) {
    var h = { "x-tg-init-data": (tg && tg.initData) || "", "x-site-auth": state._siteAuth || "" };
    if (js) h["content-type"] = "application/json";
    return h;
  }

  /* ---------- вход по ссылке ---------- */
  function linkPlan() {
    var sp = (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || "";
    if (!sp) { try { var q = new URLSearchParams(location.search); sp = q.get("startapp") || q.get("tgWebAppStartParam") || ""; } catch (e) {} }
    var m = /^mentor(?:_([12]))?$/.exec(String(sp));
    return m ? (+m[1] || 1) : 0;
  }
  window.openMentorFromLink = function () {
    try { if (/[?&]go=mentors(&|$)/.test(location.search) && state.isAdmin) { go("admin-mentors"); return true; } } catch (e) {}
    var p = linkPlan();
    if (!p) return false;
    state.mentorPlan = p;
    M.data = null;
    go("mentor");
    return true;
  };
  window.openMentor = function (plan) { state.mentorPlan = plan || state.mentorPlan || 1; M.data = null; go("mentor"); };

  function load() {
    if (M.data || M.busy) return;
    M.busy = true;
    fetch(API, { headers: hdrs() }).then(function (r) { return r.json(); })
      .then(function (d) { M.busy = false; M.data = d && d.ok ? d : { ok: false, e: (d && d.e) || "" }; if (state.screen === "mentor") render(); },
            function () { M.busy = false; M.data = { ok: false }; if (state.screen === "mentor") render(); });
  }

  /* ---------- куски экрана ---------- */
  function top(sub) {
    return '<div class="top pb8">' + backBtn("back") + '<div><div class="top-title lg">Наставничество</div>' + (sub ? '<div class="top-sub">' + sub + "</div>" : "") + "</div></div>";
  }
  function wrap(h) { return '<div style="padding:8px 18px 210px;display:flex;flex-direction:column;gap:12px;">' + h + "</div>"; }
  function card(h, st) { return '<div class="cab-card" style="margin:0;' + (st || "") + '">' + h + "</div>"; }
  function head(t) { return '<div style="font-size:16px;font-weight:700;margin-bottom:8px;">' + t + "</div>"; }
  function contact(txt) {
    return '<button type="button" data-m="contact" style="display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:14px 16px;border-radius:18px;border:1px solid color-mix(in oklch, var(--gray) 22%, transparent);background:transparent;color:inherit;font:inherit;cursor:pointer;">' +
      '<span style="width:36px;height:36px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:color-mix(in oklch, var(--terra) 16%, transparent);">' +
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--terra)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 4L3 11l6 2.2M21 4l-3.5 16-5.6-4.6M21 4L9 13.2v5.3l2.9-3.1"/></svg></span>' +
      '<span style="flex:1;min-width:0;"><span style="display:block;font-size:14.5px;font-weight:600;">Написать Николаю</span>' +
      '<span class="lesson-sub" style="display:block;font-size:12.5px;margin-top:2px;line-height:1.4;">' + (txt || "Что-то не грузится или не получается оплатить — напиши в Telegram @nikolaisept1") + "</span></span>" +
      (window.SVG && SVG.chevronRight ? SVG.chevronRight : "") + "</button>";
  }
  function planPicker(sel) {
    return card(head("Выбери формат") + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">' +
      [1, 2].map(function (n) {
        var p = PLANS[n], on = n === sel;
        return '<button type="button" data-m="plan" data-n="' + n + '" style="text-align:left;padding:14px 12px;border-radius:16px;cursor:pointer;font:inherit;color:inherit;transition:border-color .25s ease, background .25s ease;' +
          "border:1.5px solid " + (on ? "var(--terra)" : "color-mix(in oklch, var(--gray) 22%, transparent)") + ";background:" + (on ? "color-mix(in oklch, var(--terra) 12%, transparent)" : "transparent") + ';">' +
          '<div style="font-size:14px;font-weight:700;">' + p.title + "</div>" +
          '<div style="font-size:20px;font-weight:800;margin-top:6px;color:' + (on ? "var(--terra)" : "inherit") + ';">' + p.amount + '<span style="font-size:12px;font-weight:600;opacity:.7;"> /мес</span></div>' +
          '<div class="lesson-sub" style="font-size:12px;margin-top:4px;line-height:1.35;">' + p.reviews + "</div></button>";
      }).join("") + "</div>");
  }
  function howHtml() {
    var steps = [
      "Оплачиваешь здесь и прикрепляешь чек.",
      "Встреча-знакомство в Телемосте — 10 минут, бесплатно. Время выберем после оплаты. Покажу, как заниматься с приложением, и договоримся, как тебе удобнее получать ответ: текстом, кружочком или голосовым.",
      "Занимаешься сам по приложению и присылаешь мне запись занятия — видео или аудио, до 10 минут.",
      "Я слушаю и отвечаю: что уже получается и над чем работать дальше."
    ];
    return card(head("Как это проходит") + steps.map(function (s, i) {
      return '<div style="display:flex;gap:12px;padding:8px 0;' + (i ? "border-top:1px solid color-mix(in oklch, var(--gray) 14%, transparent);" : "") + '">' +
        '<span style="width:24px;height:24px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;font-size:12.5px;font-weight:700;color:var(--terra);background:color-mix(in oklch, var(--terra) 14%, transparent);">' + (i + 1) + "</span>" +
        '<span style="font-size:14px;line-height:1.45;">' + s + "</span></div>";
    }).join(""));
  }
  function termsHtml(p) {
    var t = [
      "Срок — 1 месяц со дня, когда я подтвердил оплату.",
      "В месяц — " + p.reviews.replace(" в месяц", "") + ".",
      "Одна запись — до 10 минут.",
      "Разборы, которые не успел использовать за месяц, на следующий месяц не переносятся.",
      "В потоке — до 10 человек, чтобы на каждого хватало внимания.",
      "Деньги возвращаю только при форс-мажоре или по здоровью."
    ];
    return card(head("Условия") + '<ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px;">' +
      t.map(function (x) { return '<li style="font-size:14px;line-height:1.45;">' + x + "</li>"; }).join("") + "</ul>");
  }
  function payHtml(p, pay) {
    var row = function (k, v, copy) {
      return '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 0;border-top:1px solid color-mix(in oklch, var(--gray) 18%, transparent);">' +
        '<div><div class="lesson-sub" style="font-size:12px;">' + k + '</div><div style="font-size:16px;font-weight:600;margin-top:2px;">' + esc(v || "") + "</div></div>" +
        (copy ? '<button class="filter-btn" data-act="book-copy" data-v="' + esc(copy) + '" style="height:36px;padding:0 14px;flex:none;">Скопировать</button>' : "") + "</div>";
    };
    return card('<div class="lesson-sub">Оплата · ' + p.title + "</div>" +
        '<div style="font-size:30px;font-weight:800;margin:4px 0 8px;color:var(--terra);">' + p.amount + "</div>" +
        row("Перевод по номеру телефона", pay.phone, String(pay.phone || "").replace(/\s/g, "")) +
        row("Банк", pay.bank) + row("Получатель", pay.to)) +
      (M.err ? '<div class="lesson-sub" style="color:oklch(65% 0.17 25);">' + esc(M.err) + "</div>" : "") +
      '<label class="cta terra" style="margin-top:4px;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;' + (M.sending ? "opacity:.6;pointer-events:none;" : "") + '">' +
        (M.sending ? "Отправляю чек…" : "Прикрепить чек") +
        '<input type="file" id="mt-receipt" accept="image/*,application/pdf" style="display:none;"></label>' +
      '<div class="lesson-sub" style="text-align:center;margin-top:-4px;">Фото, скриншот или PDF чека. Копия придёт тебе в чат с ботом.</div>';
  }
  function statusCard(icon, title, sub, body) {
    return card('<div style="text-align:center;padding:16px 4px 6px;">' +
      '<div style="width:72px;height:72px;border-radius:50%;margin:0 auto 14px;display:flex;align-items:center;justify-content:center;font-size:32px;color:oklch(72% 0.13 150);background:oklch(72% 0.13 150 / .14);">' + icon + "</div>" +
      '<div style="font-size:20px;font-weight:700;">' + title + "</div>" +
      '<div class="lesson-sub" style="margin-top:6px;font-size:14px;">' + sub + "</div>" +
      '<div class="lesson-sub" style="margin-top:12px;line-height:1.45;">' + body + "</div></div>");
  }

  window.renderMentor = function () {
    load();
    var d = M.data;
    if (!d) { app.innerHTML = top("") + wrap('<div class="courses-empty">Загружаю…</div>' + contact()); wire(); return; }
    var cur = d.ok ? d.current : null;
    if (cur && cur.status === "receipt_sent") {
      var pp = PLANS[cur.plan] || PLANS[1];
      app.innerHTML = top("Чек на проверке") + wrap(statusCard("✓", "Чек у Николая", pp.title + " · " + pp.amount + "/мес",
        "Он проверит перевод и напишет тебе в бот. Копия чека уже в чате с ботом.") + contact("Есть вопрос — напиши в Telegram @nikolaisept1"));
      wire(); return;
    }
    if (cur && cur.status === "active") {
      var pa = PLANS[cur.plan] || PLANS[1];
      app.innerHTML = top("Активно") + wrap(statusCard("✓", "Наставничество активно", pa.title + (cur.ends_on ? " · до " + dmy(cur.ends_on) : ""),
        "Следующий шаг — встреча-знакомство в Телемосте на 10 минут. Я напишу тебе в Telegram, чтобы выбрать время, и пришлю ссылку на встречу. На встрече покажу, как заниматься с приложением и как присылать записи.") +
        contact("Хочешь договориться о встрече быстрее — напиши в Telegram @nikolaisept1"));
      wire(); return;
    }
    var p = PLANS[state.mentorPlan] || PLANS[1];
    var pay = (d.ok && d.pay) || { phone: "+7 904 474 87 13", bank: "Сбербанк", to: "Николай С." };
    app.innerHTML = top("Оплата") + wrap(
      '<div class="lesson-sub" style="font-size:14.5px;line-height:1.5;margin:0 2px;">Ты занимаешься сам по моему приложению и присылаешь записи занятий, а я слушаю и подсказываю, над чем работать.</div>' +
      planPicker(state.mentorPlan || 1) + howHtml() + termsHtml(p) + payHtml(p, pay) + contact());
    wire();
  };

  function wire() {
    wireActs();
    Array.prototype.forEach.call(app.querySelectorAll("[data-m]"), function (el) {
      el.addEventListener("click", function (e) {
        e.stopPropagation();
        var k = el.getAttribute("data-m");
        if (k === "contact") { if (tg && tg.openTelegramLink) tg.openTelegramLink(CONTACT_URL); else window.open(CONTACT_URL, "_blank"); }
        if (k === "plan") { state.mentorPlan = +el.getAttribute("data-n"); M.err = ""; render(); }
        if (k === "a-confirm" || k === "a-reject") adminDecide(el.getAttribute("data-id"), k === "a-confirm" ? "confirm" : "reject", el);
        if (k === "a-chat") { var u = el.getAttribute("data-u"); var link = u ? "https://t.me/" + u : ""; if (link) { if (tg && tg.openTelegramLink) tg.openTelegramLink(link); else window.open(link, "_blank"); } }
      });
    });
    var inp = document.getElementById("mt-receipt");
    if (inp) inp.addEventListener("change", function () {
      var f = inp.files && inp.files[0];
      if (!f || M.sending) return;
      M.sending = true; M.err = ""; render();
      bkReadReceipt(f).then(function (r) {
        return fetch(API, { method: "POST", headers: hdrs(true), body: JSON.stringify({ action: "receipt", plan: state.mentorPlan || 1, file: r.data, mime: r.mime }) })
          .then(function (x) { return x.json(); });
      }).then(function (d) {
        M.sending = false;
        if (d && d.ok) M.data = null;
        else M.err = (d && d.e) || "Не получилось, нажми ещё раз";
        render();
      }, function (e) { M.sending = false; M.err = (typeof e === "string" && e) || "Нет связи, нажми ещё раз"; render(); });
    });
  }

  /* ---------- Николай: Админ → Наставничество ---------- */
  function loadList() {
    if (M.list || M.listBusy) return;
    M.listBusy = true;
    fetch(API + "&list=1", { headers: hdrs() }).then(function (r) { return r.json(); })
      .then(function (d) { M.listBusy = false; M.list = d && d.ok ? d.list : []; if (state.screen === "admin-mentors" || state.screen === "admin-hub") render(); },
            function () { M.listBusy = false; M.list = []; });
  }
  window.mentorPendingCount = function () { loadList(); return (M.list || []).filter(function (r) { return r.status === "receipt_sent"; }).length; };
  function adminDecide(id, action, el) {
    if (el) { el.disabled = true; el.textContent = "Отправляю…"; }
    fetch(API, { method: "POST", headers: hdrs(true), body: JSON.stringify({ action: action, id: +id }) })
      .then(function (r) { return r.json(); })
      .then(function () { M.list = null; render(); }, function () { M.list = null; render(); });
  }
  window.renderAdminMentors = function () {
    loadList();
    var L = M.list;
    var body;
    if (!L) body = '<div class="courses-empty">Загружаю…</div>';
    else if (!L.length) body = '<div class="courses-empty">Пока никто не оплатил наставничество. Ссылки для страницы: t.me/your_vocal_teacher_bot?startapp=mentor_1 и …mentor_2</div>';
    else body = L.filter(function (r) { return r.status !== "rejected"; }).map(function (r) {
      var p = PLANS[r.plan] || PLANS[1];
      var st = r.status === "receipt_sent" ? '<span style="color:oklch(70% 0.13 80);font-weight:700;">Ждёт подтверждения</span>'
        : r.status === "active" ? '<span style="color:oklch(72% 0.13 150);font-weight:700;">Активно' + (r.ends_on ? " до " + dmy(r.ends_on) : "") + "</span>" : esc(r.status);
      return card('<div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start;">' +
          '<div style="min-width:0;"><div style="font-size:16px;font-weight:700;">' + esc(r.name || "Без имени") + "</div>" +
          '<div class="lesson-sub" style="font-size:13px;margin-top:2px;">' + (r.username ? "@" + esc(r.username) + " · " : "") + p.title + " · " + p.amount + "</div>" +
          '<div class="lesson-sub" style="font-size:12.5px;margin-top:6px;">Чек от ' + dmy(r.created_at) + " · " + st + "</div></div>" +
          (r.username ? '<button class="filter-btn" data-m="a-chat" data-u="' + esc(r.username) + '" style="height:34px;padding:0 12px;flex:none;">Написать</button>' : "") + "</div>" +
        (r.status === "receipt_sent" ? '<div style="display:flex;gap:8px;margin-top:12px;">' +
          '<button class="filter-btn" data-m="a-reject" data-id="' + r.id + '" style="flex:1;">Не нашёл перевод</button>' +
          '<button class="cta terra" data-m="a-confirm" data-id="' + r.id + '" style="flex:1.4;margin:0;">Подтвердить</button></div>' : ""));
    }).join("");
    app.innerHTML = '<div class="top pb8">' + backBtn("back") + '<div><div class="top-title lg">Наставничество</div><div class="top-sub">Чеки и активные ученики</div></div></div>' +
      '<div style="padding:8px 16px 130px;display:flex;flex-direction:column;gap:10px;">' + body + "</div>";
    wire();
  };
})();
