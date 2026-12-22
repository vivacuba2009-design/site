/* Синапс · демо-кабинет «ИИ-отдел продаж» — клиентская логика.
   SPA на статике: hash-роутинг, роли, все разделы. Никаких сетевых запросов. */
(function () {
  'use strict';

  var D = window.DEMO_DATA;
  var META = D.meta;
  var LS_KEY = 'synaps-sales-demo-v1';
  var ROLES = { owner: 'Собственник', rop: 'РОП', manager: 'Менеджер' };
  var ROLE_NOTE = {
    owner: 'Видит всё: деньги, команду, отчёт и настройки.',
    rop: 'Видит команду и отчёт. Маржа в смете скрыта.',
    manager: 'Видит только свои звонки, сделки и платежи. Без рейтинга, отчёта и настроек.'
  };
  var RISK = { low: 'Низкий', mid: 'Средний', high: 'Высокий' };
  var STAGE_STATUS = { ok: 'отработан', weak: 'слабо', skip: 'пропущен' };
  var MGR_ROLE = 'm4'; /* менеджер по умолчанию в роли «Менеджер» (демо) */

  /* ---------- состояние ---------- */
  var state = {
    role: 'owner',
    landingRole: 'owner',
    filterManager: 'all',
    filterScore: 'all',
    ratingId: 'm1',
    openLesson: null,
    trainer: { current: 'price', answers: { price: null, think: null } },
    checklist: {},
    lessonsDone: [],
    estimate: { model: 'm2', foundation: 'f0', options: ['electric', 'plumbing', 'roof'], delivery: 'suburb', km: 18 },
    player: { id: null, pos: 0, playing: false },
    paymentFilter: 'all',
    reminderDraftDeal: null,
    managerId: 'm4',
    managerProgress: {}
  };
  var playerTimer = null;
  var toastTimer = null;

  /* ---------- DOM ---------- */
  var coverEl = document.getElementById('cover');
  var appEl = document.getElementById('app');
  var mainEl = document.getElementById('app-main');
  var sidebarEl = document.getElementById('sidebar');
  var backdropEl = document.getElementById('backdrop');
  var toastEl = document.getElementById('toast');

  /* ---------- утилиты ---------- */
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n) {
    var v = Math.round(Number(n) || 0);
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }
  function money(n) { return fmt(n) + ' BYN'; }
  function pct(x) { return (x * 100).toFixed(1).replace('.', ',') + '%'; }
  function pct1(x) { return (x * 100).toFixed(1).replace('.', ',') + '%'; }
  function pp(x) { return (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(1).replace('.', ',') + ' п.п.'; }
  function plural(n, one, few, many) {
    var n10 = n % 10, n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return few;
    return many;
  }
  function dealsWord(n) { return plural(n, 'договор', 'договора', 'договоров'); }
  function callsWord(n) { return plural(n, 'звонок', 'звонка', 'звонков'); }
  function mgr(id) { for (var i = 0; i < D.managers.length; i++) if (D.managers[i].id === id) return D.managers[i]; return null; }
  function currentManagerId() { return mgr(state.managerId) ? state.managerId : MGR_ROLE; }
  function managerProgressFor(id) {
    if (!state.managerProgress[id]) state.managerProgress[id] = { lessonsDone: [], trainer: { current: D.trainer.objections[0].id, answers: { price: null, think: null } }, checklist: {} };
    return state.managerProgress[id];
  }
  function progress() { return state.role === 'manager' ? managerProgressFor(currentManagerId()) : state; }
  function callById(id) { for (var i = 0; i < D.calls.length; i++) if (D.calls[i].id === id) return D.calls[i]; return null; }
  function stageLabel(id) { for (var i = 0; i < D.stages.length; i++) if (D.stages[i].id === id) return D.stages[i].label; return id; }
  function scoreTier(score) { return score >= 80 ? 'ok' : score >= 65 ? 'mid' : 'low'; }
  function mmss(sec) {
    sec = Math.max(0, Math.round(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function totals() {
    var plan = D.planTotal, fact = 0, calls = 0, deals = 0, weighted = 0;
    D.managers.forEach(function (m) { fact += m.fact; calls += m.calls; deals += m.deals; weighted += m.score * m.calls; });
    return {
      plan: plan, fact: fact, paid: D.paidTotal, calls: calls, deals: deals,
      avgCheck: fact / deals, conv: deals / calls, avgScore: weighted / calls,
      planPct: fact / plan, margin: D.marginPct / 100
    };
  }
  function lostItems(t) {
    var a = t.avgCheck;
    var late = D.response.over2min * (D.response.fastConv - D.response.lateConv) * a;
    var noNext = D.lost.noNextCalls * (D.lost.withNextConv - D.lost.withoutNextConv) * a;
    var disc = D.lost.discountDeals * D.lost.avgDiscount * a;
    return [
      {
        title: 'Долгий первый ответ',
        text: D.response.over2min + ' звонков ждали ответа дольше 2 минут. Конверсия ' + pct(D.response.lateConv) + ' против ' + pct(D.response.fastConv) + ' при ответе быстрее минуты.',
        amount: Math.round(late / 100) * 100
      },
      {
        title: 'Звонок без следующего шага',
        text: D.lost.noNextCalls + ' звонков из ' + t.calls + ' закончились без даты и времени. Конверсия ' + pct(D.lost.withoutNextConv) + ' против ' + pct(D.lost.withNextConv) + ' там, где шаг назначен.',
        amount: Math.round(noNext / 100) * 100
      },
      {
        title: 'Скидка без обмена',
        text: D.lost.discountDeals + ' сделок недели с просьбой о скидке, средняя скидка ' + pct(D.lost.avgDiscount) + ' — прямые потери маржи.',
        amount: Math.round(disc / 100) * 100
      }
    ];
  }
  function lostTotal(t) { return lostItems(t).reduce(function (s, x) { return s + x.amount; }, 0); }
  function strongAnswers() {
    var count = 0;
    D.trainer.objections.forEach(function (o) {
      var chosen = progress().trainer.answers[o.id];
      if (chosen) { var opt = o.options.filter(function (x) { return x.id === chosen; })[0]; if (opt && opt.verdict === 'best') count += 1; }
    });
    return count;
  }
  function checkedCount() { var c = progress().checklist; return Object.keys(c).filter(function (k) { return c[k]; }).length; }

  /* ---------- сохранение (только localStorage браузера) ---------- */
  function save() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({
        role: state.role, landingRole: state.landingRole, lessonsDone: state.lessonsDone,
        checklist: state.checklist, trainer: state.trainer, estimate: state.estimate, ratingId: state.ratingId,
        managerId: state.managerId, managerProgress: state.managerProgress
      }));
    } catch (e) { /* приватный режим — просто работаем без сохранения */ }
  }
  function loadSaved() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return;
      var s = JSON.parse(raw);
      if (s.role && ROLES[s.role]) state.role = s.role;
      if (s.landingRole && D.landing.roles[s.landingRole]) state.landingRole = s.landingRole;
      if (s.managerId && mgr(s.managerId)) state.managerId = s.managerId;
      if (s.managerProgress && typeof s.managerProgress === 'object') {
        D.managers.forEach(function (m) {
          var mp = s.managerProgress[m.id];
          if (!mp || typeof mp !== 'object') return;
          var clean = { lessonsDone: [], trainer: { current: D.trainer.objections[0].id, answers: { price: null, think: null } }, checklist: {} };
          if (Array.isArray(mp.lessonsDone)) clean.lessonsDone = mp.lessonsDone.filter(function (id) { return D.lessons.some(function (l) { return l.id === id; }); });
          if (mp.checklist && typeof mp.checklist === 'object') clean.checklist = mp.checklist;
          if (mp.trainer && mp.trainer.answers) {
            if (D.trainer.objections.some(function (o) { return o.id === mp.trainer.current; })) clean.trainer.current = mp.trainer.current;
            D.trainer.objections.forEach(function (o) {
              var a = mp.trainer.answers[o.id];
              if (a && o.options.some(function (x) { return x.id === a; })) clean.trainer.answers[o.id] = a;
            });
          }
          state.managerProgress[m.id] = clean;
        });
      }
      if (Array.isArray(s.lessonsDone)) state.lessonsDone = s.lessonsDone.filter(function (id) { return D.lessons.some(function (l) { return l.id === id; }); });
      if (s.checklist && typeof s.checklist === 'object') state.checklist = s.checklist;
      if (s.trainer && s.trainer.answers && D.trainer.objections.some(function (o) { return o.id === s.trainer.current; })) {
        state.trainer.current = s.trainer.current;
        D.trainer.objections.forEach(function (o) {
          var a = s.trainer.answers[o.id];
          if (a && o.options.some(function (x) { return x.id === a; })) state.trainer.answers[o.id] = a;
        });
      }
      if (s.estimate) {
        var E = D.estimate;
        if (E.models.some(function (m) { return m.id === s.estimate.model; })) state.estimate.model = s.estimate.model;
        if (E.foundations.some(function (f) { return f.id === s.estimate.foundation; })) state.estimate.foundation = s.estimate.foundation;
        if (Array.isArray(s.estimate.options)) state.estimate.options = s.estimate.options.filter(function (id) { return E.options.some(function (o) { return o.id === id; }); });
        if (s.estimate.delivery === 'city' || s.estimate.delivery === 'suburb') state.estimate.delivery = s.estimate.delivery;
        if (s.estimate.km !== undefined) state.estimate.km = s.estimate.km;
      }
      if (s.ratingId && mgr(s.ratingId)) state.ratingId = s.ratingId;
    } catch (e) { /* повреждённое сохранение игнорируем */ }
  }

  /* ---------- навигация ---------- */
  var NAV = [
    { group: 'Кабинет', items: [
      { id: 'dashboard', label: 'Дашборд', roles: ['owner', 'rop', 'manager'] },
      { id: 'calls', label: 'Звонки', roles: ['owner', 'rop', 'manager'] },
      { id: 'rating', label: 'Рейтинг менеджеров', roles: ['owner', 'rop'] },
      { id: 'deals', label: 'Сделки', roles: ['owner', 'rop', 'manager'] }
    ] },
    { group: 'Развитие', items: [
      { id: 'training', label: 'Обучение', roles: ['owner', 'rop', 'manager'] },
      { id: 'scripts', label: 'Скрипты', roles: ['owner', 'rop', 'manager'] }
    ] },
    { group: 'Деньги и отчёт', items: [
      { id: 'estimate', label: 'Смета', roles: ['owner', 'rop', 'manager'] },
      { id: 'payments', label: 'Платежи', roles: ['owner', 'rop', 'manager'] },
      { id: 'report', label: 'Отчёт', roles: ['owner', 'rop'] },
      { id: 'settings', label: 'Настройки', roles: ['owner', 'rop'] }
    ] }
  ];
  var VIEWS = {
    dashboard: viewDashboard, calls: viewCalls, rating: viewRating, training: viewTraining,
    scripts: viewScripts, deals: viewDeals, estimate: viewEstimate, payments: viewPayments, report: viewReport, settings: viewSettings
  };
  function findNav(id) {
    for (var g = 0; g < NAV.length; g++) for (var i = 0; i < NAV[g].items.length; i++) if (NAV[g].items[i].id === id) return NAV[g].items[i];
    return null;
  }
  function parseRoute() {
    var hash = location.hash || '';
    if (hash.indexOf('#/app') === 0) {
      var parts = hash.slice(1).split('/').filter(Boolean);
      return { kind: 'app', view: parts[1] || 'dashboard', param: parts[2] || null };
    }
    if (hash && hash !== '#' && hash.indexOf('#/') !== 0) return { kind: 'cover', anchor: hash.slice(1) };
    return { kind: 'cover', anchor: null };
  }
  function handleRoute() {
    stopPlayer(true);
    var r = parseRoute();
    if (r.kind === 'app') {
      var nav = findNav(r.view);
      if (!nav || !VIEWS[r.view]) { history.replaceState(null, '', '#/app/dashboard'); showApp('dashboard', null); return; }
      if (nav.roles.indexOf(state.role) === -1) {
        toast('Роль «' + ROLES[state.role] + '» не видит раздел «' + nav.label + '». Открыли дашборд.');
        history.replaceState(null, '', '#/app/dashboard'); showApp('dashboard', null); return;
      }
      if (r.view === 'calls' && r.param) {
        var c = callById(r.param);
        if (!c || (state.role === 'manager' && c.managerId !== currentManagerId())) { history.replaceState(null, '', '#/app/calls'); showApp('calls', null); return; }
      }
      if (r.view === 'deals' && r.param) {
        var dd = dealById(r.param);
        if (!dd || (state.role === 'manager' && dd.managerId !== currentManagerId())) { history.replaceState(null, '', '#/app/deals'); showApp('deals', null); return; }
      }
      showApp(r.view, r.param);
    } else {
      showCover(r.anchor);
    }
  }
  window.addEventListener('hashchange', handleRoute);
  function showCover(anchor) {
    appEl.hidden = true; coverEl.hidden = false;
    document.body.classList.remove('mode-app');
    closeMenu();
    if (anchor) {
      var el = document.getElementById(anchor);
      if (el) { requestAnimationFrame(function () { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }); return; }
    }
    window.scrollTo(0, 0);
  }
  function showApp(view, param) {
    if (!VIEWS[view]) view = 'dashboard';
    coverEl.hidden = true; appEl.hidden = false;
    document.body.classList.add('mode-app');
    closeMenu();
    syncRoleButtons();
    renderSidebar(view);
    renderView(view, param);
    window.scrollTo(0, 0);
  }
  function renderSidebar(activeView) {
    var html = '<button type="button" class="side-close" data-action="close-menu" aria-label="Закрыть меню разделов">×</button>';
    html += '<div class="side-company"><p class="side-eyebrow">Демо-компания</p><p class="side-company-name">' + esc(META.company) + '</p><p class="side-company-note">' + esc(META.companyNote) + '</p></div>';
    html += '<nav class="side-nav" aria-label="Разделы кабинета">';
    NAV.forEach(function (g) {
      var items = g.items.filter(function (it) { return it.roles.indexOf(state.role) !== -1; });
      if (!items.length) return;
      html += '<p class="side-group">' + esc(g.group) + '</p>';
      items.forEach(function (it) {
        var active = it.id === activeView;
        var label = it.label;
        if (it.id === 'calls' && state.role === 'manager') label = 'Мои звонки';
        if (it.id === 'deals' && state.role === 'manager') label = 'Мои сделки';
        if (it.id === 'payments' && state.role === 'manager') label = 'Мои платежи';
        html += '<a class="side-link' + (active ? ' is-active' : '') + '" href="#/app/' + it.id + '"' + (active ? ' aria-current="page"' : '') + '>' + esc(label) + '</a>';
      });
    });
    html += '</nav>';
    html += '<div class="side-role"><p class="side-role-name">Роль: ' + esc(ROLES[state.role]) + (state.role === 'manager' ? ' · ' + esc(mgr(currentManagerId()).name) : '') + '</p><p class="side-role-note">' + esc(ROLE_NOTE[state.role]) + '</p></div>';
    html += '<a class="side-back" href="#/cover">← На обложку</a>';
    sidebarEl.innerHTML = html;
  }
  function renderView(view, param) {
    view = view || 'dashboard';
    var html = '';
    if (view === 'calls' && param) html = viewCall(param);
    else if (view === 'deals' && param) html = viewDealCard(param);
    else html = VIEWS[view](param);
    mainEl.innerHTML = html;
    mainEl.setAttribute('data-view', view);
    if (view === 'calls' && param) syncPlayerDom();
  }
  function rerender() {
    var r = parseRoute();
    if (r.kind !== 'app') return;
    renderView(r.view, r.param);
  }
  function syncRoleButtons() {
    var btns = document.querySelectorAll('[data-action="set-role"]');
    Array.prototype.forEach.call(btns, function (b) {
      var on = b.getAttribute('data-role') === state.role;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    syncManagerUI();
  }
  function syncManagerUI() {
    var wrap = document.getElementById('view-as');
    var sel = document.getElementById('view-manager');
    if (!wrap || !sel) return;
    wrap.hidden = state.role !== 'manager';
    if (state.role !== 'manager') return;
    var cur = currentManagerId();
    sel.innerHTML = D.managers.map(function (m) { return '<option value="' + m.id + '"' + (m.id === cur ? ' selected' : '') + '>' + esc(m.name) + '</option>'; }).join('');
    sel.value = cur;
  }
  function applyLandingRole() {
    var role = D.landing.roles[state.landingRole] || D.landing.roles.owner;
    var btns = document.querySelectorAll('[data-landing-role]');
    Array.prototype.forEach.call(btns, function (b) {
      var on = b.getAttribute('data-landing-role') === state.landingRole;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var note = document.getElementById('role-note');
    if (note) note.textContent = role.note;
    var bullets = document.getElementById('role-bullets');
    if (bullets) bullets.innerHTML = role.bullets.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('');
    var openBtn = document.querySelector('.hero [data-action="open-app"]');
    if (openBtn) openBtn.setAttribute('data-role', state.landingRole);
  }
  function setRole(role) {
    if (!ROLES[role] || role === state.role) return;
    state.role = role; state.paymentFilter = 'all'; state.reminderDraftDeal = null;
    if (role === 'manager') { state.filterManager = 'all'; state.filterScore = 'all'; }
    save();
    syncRoleButtons();
    var r = parseRoute();
    if (r.kind !== 'app') return;
    var nav = findNav(r.view);
    var allowed = nav && nav.roles.indexOf(role) !== -1;
    if (allowed && r.view === 'calls' && r.param) {
      var c = callById(r.param);
      if (!c || (role === 'manager' && c.managerId !== currentManagerId())) allowed = false;
    }
    if (allowed && r.view === 'deals' && r.param) {
      var sd = dealById(r.param);
      if (!sd || (role === 'manager' && sd.managerId !== currentManagerId())) allowed = false;
    }
    if (!allowed) {
      if (nav && nav.roles.indexOf(role) === -1) toast('Роль «' + ROLES[role] + '» не видит раздел «' + nav.label + '». Открыли дашборд.');
      history.replaceState(null, '', '#/app/dashboard');
      renderSidebar('dashboard'); renderView('dashboard', null); window.scrollTo(0, 0);
    } else {
      renderSidebar(r.view); renderView(r.view, r.param);
    }
  }

  /* ---------- общие куски разметки ---------- */
  function viewHead(eyebrow, title, lead, actions) {
    return '<div class="view-head"><div class="view-head-copy"><p class="eyebrow">' + esc(eyebrow) + '</p><h1>' + title + '</h1>' +
      (lead ? '<p class="lead">' + lead + '</p>' : '') + '</div>' + (actions ? '<div class="view-actions">' + actions + '</div>' : '') + '</div>';
  }
  function kpiCard(k) {
    return '<div class="kpi' + (k.accent ? ' kpi-accent' : '') + '"><p class="kpi-label">' + esc(k.label) + '</p><p class="kpi-value">' + k.value + '</p><p class="kpi-note">' + k.note + '</p></div>';
  }
  function scoreBadge(score, big) {
    return '<span class="score-badge ' + scoreTier(score) + (big ? ' big' : '') + '">' + score + '</span>';
  }
  function stageDots(c) {
    return '<span class="stage-dots" aria-hidden="true">' + D.stages.map(function (s) { return '<i class="dot-' + c.stageStatus[s.id] + '"></i>'; }).join('') + '</span>';
  }

  /* ---------- дашборд ---------- */
  function chartDaily() {
    var W = 640, H = 280, top = 34, bottom = 46, padL = 6, padR = 6;
    var plotH = H - top - bottom, plotW = W - padL - padR;
    var max = 200000, planDay = D.planTotal / 7;
    var slot = plotW / D.daily.length, barW = 48;
    var planY = top + plotH - (planDay / max) * plotH;
    var parts = [];
    parts.push('<svg class="svg-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Договоры по дням недели: всего 645 700 BYN при плане 980 000 BYN">');
    /* сетка: план */
    parts.push('<line x1="' + padL + '" y1="' + planY.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + planY.toFixed(1) + '" stroke="#16161A" stroke-width="1.5" stroke-dasharray="5 5" opacity="0.55"/>');
    parts.push('<text x="' + (padL + 4) + '" y="' + (planY - 8).toFixed(1) + '" text-anchor="start" font-size="17" fill="#62615A">план ' + fmt(Math.round(planDay / 1000)) + ' тыс. в день</text>');
    D.daily.forEach(function (d, i) {
      var x = padL + i * slot + (slot - barW) / 2;
      var h = (d.fact / max) * plotH;
      var y = top + plotH - h;
      if (d.fact > 0) {
        parts.push('<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW + '" height="' + h.toFixed(1) + '" rx="1" fill="#9A3B12"><title>' + d.day + ', ' + d.date + ': ' + money(d.fact) + '</title></rect>');
        parts.push('<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (y - 9).toFixed(1) + '" text-anchor="middle" font-size="17" fill="#16161A">' + fmt(Math.round(d.fact / 1000)) + '</text>');
      } else {
        parts.push('<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (top + plotH - 9) + '" text-anchor="middle" font-size="17" fill="#62615A">0</text>');
      }
      parts.push('<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (H - 18) + '" text-anchor="middle" font-size="19" fill="#16161A">' + d.day + '</text>');
      parts.push('<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (H - 2) + '" text-anchor="middle" font-size="15" fill="#62615A">' + d.date + '</text>');
    });
    parts.push('<line x1="' + padL + '" y1="' + (top + plotH) + '" x2="' + (W - padR) + '" y2="' + (top + plotH) + '" stroke="#DFDDD6" stroke-width="1"/>');
    parts.push('</svg>');
    return parts.join('');
  }
  function convBars(t) {
    var rows = D.managers.map(function (m) {
      var conv = m.deals / m.calls;
      var w = Math.max(4, conv / t.conv * 62);
      return '<div class="hbar"><div class="hbar-top"><span>' + esc(m.name) + '</span><b>' + pct(conv) + '</b></div>' +
        '<div class="hbar-track"><span class="hbar-fill" style="width:' + w.toFixed(1) + '%"></span></div>' +
        '<div class="hbar-note">' + m.deals + ' ' + dealsWord(m.deals) + ' из ' + m.calls + ' ' + callsWord(m.calls) + '</div></div>';
    }).join('');
    return '<div class="hbars">' + rows + '</div>';
  }
  function funnelHtml(t) {
    var max = D.funnel[0].count;
    return '<div class="funnel">' + D.funnel.map(function (f, i) {
      var prev = i === 0 ? null : D.funnel[i - 1].count;
      var conv = prev ? pct(f.count / prev) : '100%';
      return '<div class="funnel-row"><div class="funnel-label"><span>' + esc(f.stage) + '</span><b>' + f.count + '</b></div>' +
        '<div class="funnel-track"><span class="funnel-fill" style="width:' + (f.count / max * 100).toFixed(1) + '%"></span></div>' +
        '<div class="funnel-conv">' + (i === 0 ? '<span class="muted">старт</span>' : conv + ' <span class="muted">от пред.</span>') + '</div></div>';
    }).join('') + '</div>';
  }
  function reasonsHtml() {
    var top = D.reasons.slice(0, 3), max = D.reasons[0].count;
    var rest = D.reasons.slice(3);
    return '<div class="reasons">' + top.map(function (r, i) {
      return '<div class="reason"><div class="reason-top"><span class="reason-n">' + (i + 1) + '</span><span class="reason-name">' + esc(r.reason) + '</span><b>' + r.count + '</b><span class="reason-pct">' + pct(r.count / D.reasonsBase) + '</span></div>' +
        '<div class="reason-bar"><span style="width:' + (r.count / max * 100).toFixed(1) + '%"></span></div>' +
        '<p class="reason-comment">' + esc(r.comment) + '</p></div>';
    }).join('') + '</div>' +
      (rest.length ? '<p class="panel-foot">Ещё: ' + rest.map(function (r) { return esc(r.reason.toLowerCase()) + ' — ' + r.count + ' (' + pct(r.count / D.reasonsBase) + ')'; }).join('; ') + '.</p>' : '');
  }
  function lostHtml(t) {
    var items = lostItems(t);
    return '<section class="panel lost-panel"><div class="panel-head"><h2>Где теряем деньги</h2><span class="panel-sub">оценка по демо-данным за неделю</span></div>' +
      '<div class="lost-total"><span>Упущенный потенциал недели</span><b>≈ ' + money(lostTotal(t)) + '</b></div>' +
      '<div class="lost-grid">' + items.map(function (it) {
        return '<div class="lost-item"><p class="lost-item-title">' + esc(it.title) + '</p><p class="lost-item-text">' + esc(it.text) + '</p><p class="lost-item-amount">≈ ' + money(it.amount) + '</p></div>';
      }).join('') + '</div>' +
      '<p class="panel-foot">Оценка: разница конверсии умножается на средний чек ' + money(t.avgCheck) + '. Это не прогноз, а направление, где искать потери.</p></section>';
  }
  function viewDashboard() {
    var t = totals();
    if (state.role === 'manager') return viewManagerDashboard(t);
    var isOwner = state.role === 'owner';
    var lost = lostTotal(t);
    var title = isOwner
      ? 'Неделя: ' + pct(t.planPct) + ' плана и <span class="nowrap">' + fmt(lost) + ' BYN</span> упущенного потенциала'
      : 'Команда выполнила план на ' + pct(t.planPct) + '. Точки роста — ниже';
    var lead = isOwner
      ? 'ДомСтрой, ' + META.week + '. Восемь KPI, воронка, причины отказов и оценка потерь. Все цифры — демо.'
      : 'ДомСтрой, ' + META.week + '. Смотрите, на каком этапе команда теряет сделки и кого чему учить.';
    var kpis = [
      { label: 'План недели', value: money(t.plan), note: 'Планы четырёх менеджеров, ' + META.week },
      { label: 'Факт: договоры', value: money(t.fact), note: pct(t.planPct) + ' плана · ' + t.deals + ' ' + dealsWord(t.deals), accent: true },
      { label: 'Оплачено', value: money(t.paid), note: pct(t.paid / t.fact) + ' факта · 6 из 8 договоров оплачены' },
      { label: 'Средний чек', value: money(t.avgCheck), note: t.deals + ' ' + dealsWord(t.deals) + ' за неделю' }
    ];
    if (isOwner) kpis.push({ label: 'Маржа', value: pct1(t.margin), note: 'демо-маржа по договорам недели' });
    kpis.push(
      { label: 'Конверсия звонок → договор', value: pct(t.conv), note: t.deals + ' ' + dealsWord(t.deals) + ' из ' + t.calls + ' ' + callsWord(t.calls) },
      { label: 'Скорость первого ответа', value: D.response.avgSec + ' сек', note: 'цель ≤ ' + D.response.targetSec + ' сек · ' + D.response.over2min + ' звонков ждали дольше 2 минут' },
      { label: 'Средний балл звонка', value: Math.round(t.avgScore) + ' / 100', note: t.calls + ' ' + callsWord(t.calls) + ' за неделю · 8 разборов в демо' }
    );
    var html = viewHead(isOwner ? 'Дашборд собственника' : 'Дашборд РОПа', title, lead,
      '<a class="btn ghost btn-sm" href="#/app/report">Открыть отчёт</a>');
    html += '<div class="kpi-grid">' + kpis.map(kpiCard).join('') + '</div>';
    if (isOwner) html += ownerPaymentsBlock();
    html += '<div class="dash-grid">' + durationPanelHtml(D.calls, { extra: true, note: 'по 8 разобранным звонкам · не смешивать с 116 звонками недели' }) + channelsPanelHtml() + '</div>';
    html += '<div class="dash-grid"><section class="panel chart-panel"><div class="panel-head"><h2>Договоры по дням недели</h2><span class="panel-sub">тыс. BYN · план ' + fmt(Math.round(t.plan / 7)) + ' в день</span></div>' + chartDaily() + '</section>' +
      '<section class="panel"><div class="panel-head"><h2>Конверсия звонок → договор</h2><span class="panel-sub">по менеджерам</span></div>' + convBars(t) + '</section></div>';
    html += '<div class="dash-grid"><section class="panel"><div class="panel-head"><h2>Воронка недели</h2><span class="panel-sub">от звонка до оплаты · ' + D.funnel[0].count + ' → ' + D.funnel[D.funnel.length - 1].count + '</span></div>' + funnelHtml(t) + '<p class="panel-foot">Конверсия шага — к предыдущему этапу. Из 8 договоров 6 оплачены полностью, 2 — частично.</p></section>' +
      '<section class="panel"><div class="panel-head"><h2>Топ-3 причин отказа</h2><span class="panel-sub">' + D.reasonsBase + ' отказов после сметы · со слов менеджера</span></div>' + reasonsHtml() + '</section></div>';
    html += lostHtml(t);
    html += '<div class="dash-grid"><section class="panel"><div class="panel-head"><h2>Недельная сводка</h2><span class="panel-sub">' + META.week + '</span></div><ul class="summary-list">' + D.report.summary.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul></section>' +
      '<section class="panel"><div class="panel-head"><h2>Задачи на следующую неделю</h2><span class="panel-sub">что сделать первым</span></div><ol class="action-list">' + D.report.actions.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol></section></div>';
    return html;
  }
  function viewManagerDashboard(t) {
    var mid = currentManagerId();
    var m = mgr(mid);
    var myCalls = D.calls.filter(function (c) { return c.managerId === mid; });
    var myDeals = D.deals.filter(function (d) { return d.managerId === mid; });
    var rank = 1;
    D.managers.forEach(function (x) { if (x.score > m.score) rank += 1; });
    var html = viewHead('Личный дашборд · ' + m.name, 'План на неделю выполнен на ' + pct(m.fact / m.plan) + '. Начните с квалификации',
      'Личный кабинет: ' + esc(m.name) + '. Вы видите только свои звонки, сделки и платежи. Балл, план обучения и следующий шаг — ниже. Сменить менеджера можно в шапке — «Кто смотрит».');
    var kpis = [
      { label: 'Личный план недели', value: money(m.plan), note: META.week },
      { label: 'Факт', value: money(m.fact), note: pct(m.fact / m.plan) + ' плана · ' + m.deals + ' ' + dealsWord(m.deals), accent: true },
      { label: 'Звонков за неделю', value: String(m.calls), note: pct(m.calls / t.calls) + ' всех звонков команды · ' + myCalls.length + ' разобрано в демо' },
      { label: 'Средний балл звонка', value: m.score + ' / 100', note: 'место в рейтинге: ' + rank + ' из ' + D.managers.length },
      { label: 'Конверсия в договор', value: pct(m.deals / m.calls), note: m.deals + ' ' + dealsWord(m.deals) + ' из ' + m.calls + ' звонков' },
      { label: 'Сильных ответов в тренажёре', value: strongAnswers() + ' из ' + D.trainer.objections.length, note: 'обучение · прогресс в браузере' }
    ];
    html += '<div class="kpi-grid kpi-grid-3">' + kpis.map(kpiCard).join('') + '</div>';
    html += '<div class="dash-grid"><section class="panel"><div class="panel-head"><h2>Слабое место недели</h2><span class="panel-sub">по разбору звонков</span></div>' +
      '<p class="weak-lead">' + esc(m.weak) + '</p><p class="panel-foot">Квалификация пропущена в ' + m.qualSkipped + ' из ' + m.calls + ' звонков. Урок «Пять этапов звонка» — обязательный, дальше отработка с наставником.</p>' +
      '<div class="mgr-actions"><a class="btn btn-sm" href="#/app/training">Открыть обучение</a><a class="btn ghost btn-sm" href="#/app/calls/' + myCalls[1].id + '">Послушать свой звонок</a></div></section>' +
      '<section class="panel"><div class="panel-head"><h2>Мой план обучения</h2><span class="panel-sub">составлен РОПом</span></div><ol class="action-list">' + m.training.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol></section></div>';
    html += '<div class="dash-grid"><section class="panel"><div class="panel-head"><h2>Мои звонки</h2><span class="panel-sub">' + myCalls.length + ' ' + callsWord(myCalls.length) + ' за неделю</span></div><div class="call-list call-list-compact">' +
      myCalls.map(function (c) { return callRow(c); }).join('') + '</div></section>' +
      '<section class="panel"><div class="panel-head"><h2>Мои сделки</h2><span class="panel-sub">' + myDeals.length + ' карточки · ' + money(myDeals.reduce(function (s, d) { return s + d.amount; }, 0)) + '</span></div><div class="mini-deals">' +
      myDeals.map(function (d) { return '<div class="mini-deal"><div><b>' + esc(d.title) + '</b><span>' + esc(d.client) + ' · ' + esc(d.nextStep) + '</span></div><span class="risk-chip risk-' + d.risk + '"><i></i>' + RISK[d.risk] + ' риск</span></div>'; }).join('') +
      '</div><div class="mgr-actions"><a class="btn ghost btn-sm" href="#/app/deals">Открыть мои сделки</a></div></section></div>';
    return html;
  }

  /* ---------- оплаты, рассрочка и напоминания (демо) ---------- */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function isoDay(s) { var p = s.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function daysBetween(fromIso, toIso) { return Math.round((isoDay(toIso) - isoDay(fromIso)) / 86400000); }
  function isoAddDays(iso, days) {
    var d = new Date(isoDay(iso) + days * 86400000);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }
  function fmtDateRu(iso) { var p = iso.split('-'); return p[2] + '.' + p[1] + '.' + p[0]; }
  function fmtDateShort(iso) { var p = iso.split('-'); return p[2] + '.' + p[1]; }
  function dealById(id) { for (var i = 0; i < D.deals.length; i++) if (D.deals[i].id === id) return D.deals[i]; return null; }

  function paymentInfo(pd) {
    var deal = dealById(pd.dealId);
    var today = D.payments.today;
    var paidTotal = 0;
    var insts = pd.installments.map(function (it) {
      if (it.paid) paidTotal += it.amount;
      return { due: it.due, amount: it.amount, paid: !!it.paid, paidAt: it.paidAt || null, days: daysBetween(today, it.due) };
    }).sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : 0; });
    var unpaid = insts.filter(function (x) { return !x.paid; });
    var overdue = unpaid.filter(function (x) { return x.days < 0; });
    var next = unpaid.length ? unpaid[0] : null;
    var status = !next ? 'paid' : overdue.length ? 'overdue' : next.days <= D.payments.soonDays ? 'soon' : 'in_schedule';
    return {
      deal: deal, planType: pd.planType, planNote: pd.planNote, installments: insts, paidTotal: paidTotal,
      remain: deal.amount - paidTotal, paidPct: paidTotal / deal.amount, overdue: overdue, next: next, status: status,
      overdueAmount: overdue.reduce(function (s, x) { return s + x.amount; }, 0),
      nextDays: next ? next.days : null
    };
  }
  function paymentInfos() {
    var list = D.payments.deals.map(paymentInfo);
    if (state.role === 'manager') list = list.filter(function (p) { return p.deal.managerId === currentManagerId(); });
    return list;
  }
  function paymentTotals(list) {
    var t = { contract: 0, received: 0, remain: 0, overdueAmount: 0, overdueCount: 0, overdueDeals: 0, dueSoonAmount: 0, dueSoonCount: 0, unpaidCount: 0 };
    var today = D.payments.today;
    var horizon = isoAddDays(today, D.payments.aheadDays);
    list.forEach(function (p) {
      t.contract += p.deal.amount; t.received += p.paidTotal; t.remain += p.remain;
      t.overdueAmount += p.overdueAmount; t.overdueCount += p.overdue.length;
      if (p.overdue.length) t.overdueDeals += 1;
      p.installments.forEach(function (it) {
        if (it.paid) return;
        t.unpaidCount += 1;
        if (it.due >= today && it.due <= horizon) { t.dueSoonAmount += it.amount; t.dueSoonCount += 1; }
      });
    });
    t.paidPct = t.contract ? t.received / t.contract : 0;
    return t;
  }
  function payMatchesFilter(p, filter) {
    if (filter === 'overdue') return p.overdue.length > 0;
    if (filter === 'today') return p.installments.some(function (x) { return !x.paid && x.due === D.payments.today; });
    if (filter === 'week') return p.installments.some(function (x) { var d = daysBetween(D.payments.today, x.due); return !x.paid && d >= 0 && d <= D.payments.soonDays; });
    return true;
  }
  function payStatusLabel(status) { return status === 'overdue' ? 'просрочено' : status === 'soon' ? 'скоро' : status === 'paid' ? 'оплачено' : 'в графике'; }
  function payStatusChip(status) { return '<span class="pay-status ' + status + '">' + payStatusLabel(status) + '</span>'; }
  function payKpisHtml(t, scopeLabel) {
    return '<div class="pay-kpis">' +
      '<div class="pay-kpi"><p class="kpi-label">Получено</p><p class="pay-kpi-value">' + money(t.received) + '</p><p class="kpi-note">' + (t.contract ? pct(t.paidPct) + ' от ' + money(t.contract) + (scopeLabel ? ' · ' + esc(scopeLabel) : '') : 'нет договоров в стадии «Оплата»') + '</p></div>' +
      '<div class="pay-kpi"><p class="kpi-label">Осталось</p><p class="pay-kpi-value">' + money(t.remain) + '</p><p class="kpi-note">' + t.unpaidCount + ' ' + plural(t.unpaidCount, 'платёж', 'платежа', 'платежей') + ' по графику</p></div>' +
      '<div class="pay-kpi pay-kpi-bad"><p class="kpi-label">Просрочено</p><p class="pay-kpi-value">' + money(t.overdueAmount) + '</p><p class="kpi-note">' + t.overdueCount + ' ' + plural(t.overdueCount, 'платёж', 'платежа', 'платежей') + ' · ' + t.overdueDeals + ' ' + plural(t.overdueDeals, 'договор', 'договора', 'договоров') + '</p></div>' +
      '<div class="pay-kpi"><p class="kpi-label">Ближайшие 30 дней</p><p class="pay-kpi-value">' + money(t.dueSoonAmount) + '</p><p class="kpi-note">' + t.dueSoonCount + ' ' + plural(t.dueSoonCount, 'платёж', 'платежа', 'платежей') + ' до ' + fmtDateRu(isoAddDays(D.payments.today, D.payments.aheadDays)) + '</p></div>' +
    '</div>';
  }
  function paymentsChart(list) {
    var today = D.payments.today;
    var start = isoAddDays(today, -((new Date(isoDay(today)).getUTCDay() + 6) % 7));
    var weeks = 10, sums = [];
    for (var i = 0; i < weeks; i++) sums.push(0);
    list.forEach(function (p) {
      p.installments.forEach(function (it) {
        if (it.paid) return;
        var dd = daysBetween(start, it.due);
        if (dd < 0) return;
        var idx = Math.floor(dd / 7);
        if (idx >= 0 && idx < weeks) sums[idx] += it.amount;
      });
    });
    var W = 660, H = 280, top = 34, bottom = 44, padL = 40, padR = 8;
    var plotH = H - top - bottom, plotW = W - padL - padR;
    var maxVal = Math.max.apply(null, sums);
    var max = Math.max(10000, Math.ceil(maxVal / 5000) * 5000);
    var slot = plotW / weeks, barW = 32;
    var parts = [];
    parts.push('<svg class="svg-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Ожидаемые поступления по неделям: ' + sums.map(fmt).join(', ') + ' BYN">');
    for (var k = 1; k <= 3; k++) {
      var gy = top + plotH - (plotH * k / 3);
      parts.push('<line x1="' + padL + '" y1="' + gy.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + gy.toFixed(1) + '" stroke="#DFDDD6" stroke-width="1"/>');
      parts.push('<text x="' + (padL - 6) + '" y="' + (gy + 4).toFixed(1) + '" text-anchor="end" font-size="13" fill="#62615A">' + fmt(Math.round(max * k / 3 / 1000)) + '</text>');
    }
    for (var j = 0; j < weeks; j++) {
      var x = padL + j * slot + (slot - barW) / 2;
      var h = (sums[j] / max) * plotH;
      var y = top + plotH - h;
      if (sums[j] > 0) {
        parts.push('<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW + '" height="' + h.toFixed(1) + '" rx="1" fill="#9A3B12"><title>Неделя ' + fmtDateShort(isoAddDays(start, j * 7)) + ': ' + money(sums[j]) + '</title></rect>');
        parts.push('<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (y - 8).toFixed(1) + '" text-anchor="middle" font-size="15" fill="#16161A">' + fmt(sums[j]) + '</text>');
      } else {
        parts.push('<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (top + plotH - 8) + '" text-anchor="middle" font-size="14" fill="#62615A">0</text>');
      }
      parts.push('<text x="' + (padL + j * slot + slot / 2).toFixed(1) + '" y="' + (H - 16) + '" text-anchor="middle" font-size="15" fill="#16161A">' + fmtDateShort(isoAddDays(start, j * 7)) + '</text>');
    }
    parts.push('<line x1="' + padL + '" y1="' + (top + plotH) + '" x2="' + (W - padR) + '" y2="' + (top + plotH) + '" stroke="#DFDDD6" stroke-width="1"/>');
    parts.push('<text x="' + (padL - 6) + '" y="' + (top - 12) + '" text-anchor="end" font-size="12" fill="#62615A">тыс.</text>');
    parts.push('</svg>');
    return parts.join('');
  }
  function ownerPaymentsBlock() {
    var list = paymentInfos();
    var t = paymentTotals(list);
    var overdueRows = [];
    list.forEach(function (p) { p.overdue.forEach(function (it) { overdueRows.push({ p: p, it: it }); }); });
    overdueRows.sort(function (a, b) { return a.it.days - b.it.days; });
    var overdueHtml = overdueRows.length ? '<ul class="overdue-list">' + overdueRows.map(function (o) {
      var d = o.p.deal, m = mgr(d.managerId), n = Math.abs(o.it.days);
      return '<li><div class="overdue-who"><b>' + esc(d.client) + '</b><span>' + esc(d.id + ' · ' + d.title) + '</span></div>' +
        '<div class="overdue-meta"><b>' + money(o.it.amount) + '</b><span>' + esc(m.name) + ' · срок ' + fmtDateRu(o.it.due) + ' · просрочка ' + n + ' ' + plural(n, 'день', 'дня', 'дней') + '</span></div></li>';
    }).join('') + '</ul>' : '<p class="panel-foot">Просроченных платежей нет.</p>';
    return '<section class="panel pay-panel" id="owner-payments">' +
      '<div class="panel-head"><h2>Оплаты и рассрочка</h2><span class="panel-sub">' + list.length + ' договора в стадии «Оплата» · на ' + fmtDateRu(D.payments.today) + ' · демо</span></div>' +
      payKpisHtml(t, '') +
      '<div class="pay-owner-grid">' +
        '<div class="pay-chart"><h3>Поступления по неделям</h3><p class="pay-chart-sub">Ожидаемые платежи по графику, BYN · 10 недель</p>' + paymentsChart(list) +
          '<p class="panel-foot">Просроченный платёж ' + money(t.overdueAmount) + ' в график не входит — он в списке просрочек.</p></div>' +
        '<div class="pay-overdue"><h3>Просрочки</h3>' + overdueHtml + '</div>' +
      '</div>' +
      '<div class="pay-panel-foot"><a class="btn ghost btn-sm" href="#/app/payments">Открыть платежи →</a><span class="panel-sub">Графики, фильтры и напоминания — в разделе «Платежи».</span></div>' +
    '</section>';
  }

  function paymentsTableHtml(rows) {
    var html = '<div class="pay-table-wrap"><table class="table pay-table" id="payments-table"><thead><tr><th>Клиент</th><th>Менеджер</th><th>Сумма договора</th><th>Оплачено</th><th>Остаток</th><th>Следующий платёж</th><th>Статус</th><th>Действие</th></tr></thead><tbody>';
    rows.forEach(function (p) {
      var d = p.deal, m = mgr(d.managerId);
      var nextTxt = p.next ? fmtDateRu(p.next.due) + ' · ' + money(p.next.amount) : '—';
      var nextSub = '';
      if (p.next) {
        if (p.next.days < 0) nextSub = 'просрочен на ' + Math.abs(p.next.days) + ' ' + plural(Math.abs(p.next.days), 'день', 'дня', 'дней');
        else if (p.next.days === 0) nextSub = 'сегодня';
        else nextSub = 'через ' + p.next.days + ' ' + plural(p.next.days, 'день', 'дня', 'дней');
      }
      html += '<tr class="pay-row" data-deal="' + d.id + '">' +
        '<td data-label="Клиент"><b>' + esc(d.client) + '</b><span class="pay-sub">' + esc(d.id + ' · ' + d.title) + '</span></td>' +
        '<td data-label="Менеджер">' + esc(m.name) + '</td>' +
        '<td data-label="Сумма договора">' + money(d.amount) + '</td>' +
        '<td data-label="Оплачено"><b>' + money(p.paidTotal) + '</b> <span class="pay-pct">' + pct(p.paidPct) + '</span><span class="pay-bar"><i style="width:' + (p.paidPct * 100).toFixed(1) + '%"></i></span></td>' +
        '<td data-label="Остаток">' + money(p.remain) + '</td>' +
        '<td data-label="Следующий платёж"><b>' + nextTxt + '</b><span class="pay-sub">' + esc(nextSub) + '</span></td>' +
        '<td data-label="Статус">' + payStatusChip(p.status) + '</td>' +
        '<td data-label="Действие"><button type="button" class="btn ghost btn-sm" data-action="remind" data-deal="' + d.id + '">Напомнить</button></td>' +
      '</tr>';
    });
    return html + '</tbody></table></div>';
  }
  function payScheduleHtml(p) {
    var d = p.deal;
    var rows = p.installments.map(function (it) {
      var isNext = p.next && !it.paid && it.due === p.next.due && it.amount === p.next.amount;
      var cls = it.paid ? 'paid' : it.days < 0 ? 'overdue' : isNext ? (it.days === 0 ? 'today next' : 'next') : 'wait';
      var st = it.paid ? 'оплачено' : it.days < 0 ? 'просрочено' : isNext ? (it.days === 0 ? 'следующий · сегодня' : 'следующий') : 'ожидается';
      return '<li class="sched-row ' + cls + '"><span class="sched-date">' + fmtDateRu(it.due) + '</span><span class="sched-amount">' + money(it.amount) + '</span><span class="sched-state">' + st + '</span></li>';
    }).join('');
    return '<article class="panel schedule-card" data-deal="' + d.id + '">' +
      '<div class="sched-head"><h3>' + esc(d.client) + '</h3><span class="sched-type">' + esc(p.planType) + '</span></div>' +
      '<p class="sched-note">' + esc(p.planNote) + '</p>' +
      '<ul class="sched-list">' + rows + '</ul>' +
      '<p class="sched-total"><span>Оплачено ' + money(p.paidTotal) + ' · остаток ' + money(p.remain) + '</span>' + payStatusChip(p.status) + '</p>' +
    '</article>';
  }
  function fillTemplate(str, info, inst) {
    var d = info.deal;
    var days = inst && inst.days < 0 ? Math.abs(inst.days) : 0;
    return String(str).replace(/\{client\}/g, d.client).replace(/\{dealTitle\}/g, d.title).replace(/\{deal\}/g, d.id)
      .replace(/\{date\}/g, inst ? fmtDateRu(inst.due) : '').replace(/\{amount\}/g, inst ? fmt(inst.amount) : '').replace(/\{days\}/g, String(days));
  }
  function remindContext(info) {
    var inst = info.overdue.length ? info.overdue[0] : info.next;
    var tplId = info.status === 'overdue' ? 'overdue' : (inst && inst.due === D.payments.today ? 'onDay' : 'manual');
    var tpl = null;
    D.payments.reminderTemplates.forEach(function (t) { if (t.id === tplId) tpl = t; });
    return { inst: inst, tpl: tpl };
  }
  function reminderDraftHtml(info) {
    var ctx = remindContext(info);
    if (!ctx.tpl || !ctx.inst) return '';
    var m = mgr(info.deal.managerId);
    return '<div class="panel remind-preview" id="remind-preview" role="status">' +
      '<div class="panel-head"><h2>Демо: напоминание не отправлено</h2><span class="panel-sub">' + esc(info.deal.id) + ' · ' + esc(info.deal.client) + '</span></div>' +
      '<p class="remind-warn"><b>Реальная отправка в Telegram и на e-mail не выполняется.</b> Ниже — шаблон, который был бы отправлен, и данные получателя.</p>' +
      '<p class="remind-who"><b>Кому:</b> ' + esc(info.deal.client) + ' · <b>Менеджер:</b> ' + esc(m.name) + ' · <b>Каналы:</b> Telegram + E-mail · <b>Платёж:</b> ' + fmtDateRu(ctx.inst.due) + ' · ' + money(ctx.inst.amount) + '</p>' +
      '<div class="tpl-preview"><p class="tpl-label">Telegram · шаблон «' + esc(ctx.tpl.title) + '»</p><p class="tpl-message">' + esc(fillTemplate(ctx.tpl.telegram, info, ctx.inst)) + '</p>' +
      '<p class="tpl-label">E-mail · тема: ' + esc(fillTemplate(ctx.tpl.emailSubject, info, ctx.inst)) + '</p><p class="tpl-message tpl-mail-body">' + esc(fillTemplate(ctx.tpl.emailText, info, ctx.inst)) + '</p></div>' +
      '<div class="mgr-actions"><button type="button" class="btn ghost btn-sm" data-action="close-remind">Закрыть</button></div>' +
    '</div>';
  }
  function remindersBlockHtml() {
    var R = D.payments.reminderSettings;
    var journal = D.payments.journal.filter(function (j) { return state.role !== 'manager' || j.managerId === currentManagerId(); });
    var html = '<section class="reminders-block" id="reminders">' +
      '<div class="section-head"><p class="eyebrow">Напоминания</p><h2>Шаблоны, настройки и журнал</h2>' +
      '<p class="section-lead">Telegram и e-mail: за 3 дня до платежа, в день платежа и при просрочке. Демо-режим: реальная отправка не подключена, кнопка «Напомнить» только показывает шаблон.</p></div>' +
      '<div class="panel remind-settings"><div class="panel-head"><h2>Настройки напоминаний</h2><span class="panel-sub">демо · включено в примере</span></div>' +
      '<div class="remind-settings-grid"><div><p class="remind-settings-label">Каналы</p><div class="remind-pills">' + R.channels.map(function (c) { return '<span class="pill">' + esc(c.label) + ' · ' + (c.on ? 'вкл' : 'выкл') + '</span>'; }).join('') + '</div></div>' +
      '<div><p class="remind-settings-label">Когда отправлять</p><div class="remind-pills">' + R.rules.map(function (c) { return '<span class="pill">' + esc(c.label) + ' · ' + (c.on ? 'вкл' : 'выкл') + '</span>'; }).join('') + '</div></div></div></div>' +
      '<div class="tpl-grid">' + D.payments.reminderTemplates.map(function (t) {
        return '<article class="panel tpl-card" data-template="' + t.id + '"><div class="tpl-head"><h3>' + esc(t.title) + '</h3><span class="panel-sub">' + esc(t.when) + '</span></div>' +
          '<p class="tpl-ch">Telegram + E-mail</p><p class="tpl-message">' + esc(t.telegram) + '</p><p class="tpl-mail"><b>E-mail · тема:</b> ' + esc(t.emailSubject) + '</p></article>';
      }).join('') + '</div>' +
      '<div class="panel remind-journal"><div class="panel-head"><h2>Журнал напоминаний</h2><span class="panel-sub">вымышленные демо-записи · ничего не отправлялось</span></div>';
    if (!journal.length) {
      html += '<p class="panel-foot">' + (state.role === 'manager' ? 'Журнал пуст: ' + esc(mgr(currentManagerId()).name) + ' — платежей в примерах нет.' : 'Записей журнала пока нет.') + '</p>';
    } else {
      html += '<div class="pay-table-wrap"><table class="table pay-table remind-table" id="remind-journal"><thead><tr><th>Дата</th><th>Канал</th><th>Клиент</th><th>Шаблон</th><th>Статус</th></tr></thead><tbody>' +
        journal.map(function (j) {
          var d = dealById(j.dealId), m = mgr(j.managerId);
          return '<tr><td data-label="Дата">' + esc(j.date + ' ' + j.time) + '</td><td data-label="Канал">' + esc(j.channel) + '</td>' +
            '<td data-label="Клиент"><b>' + esc(d ? d.client : j.dealId) + '</b><span class="pay-sub">' + esc(j.dealId + ' · ' + (m ? m.name : '')) + '</span></td>' +
            '<td data-label="Шаблон">' + esc(j.template) + '</td><td data-label="Статус"><span class="pay-sub">' + esc(j.status) + '</span></td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    html += '</div></section>';
    return html;
  }
  function viewPayments() {
    var isManager = state.role === 'manager';
    var list = paymentInfos().slice().sort(function (a, b) {
      var rank = { overdue: 3, soon: 2, in_schedule: 1, paid: 0 };
      if (rank[b.status] !== rank[a.status]) return rank[b.status] - rank[a.status];
      if (!a.next) return 1; if (!b.next) return -1;
      return a.next.days - b.next.days;
    });
    var totals = paymentTotals(list);
    var filter = state.paymentFilter || 'all';
    var filtered = list.filter(function (p) { return payMatchesFilter(p, filter); });
    var filters = [['all', 'Все'], ['today', 'Сегодня'], ['week', '7 дней'], ['overdue', 'Просрочено']];
    var counts = {};
    filters.forEach(function (f) { counts[f[0]] = list.filter(function (p) { return payMatchesFilter(p, f[0]); }).length; });
    var curMgr = isManager ? mgr(currentManagerId()) : null;
    var title = isManager ? 'Мои платежи: ' + curMgr.name : 'Платежи: ' + list.length + ' ' + plural(list.length, 'договор', 'договора', 'договоров') + ' в стадии «Оплата»';
    var lead = 'Контроль оплат по договорам: сколько получено, сколько осталось и когда следующий платёж. Статус на ' + fmtDateRu(D.payments.today) +
      ': «в графике» — следующий платёж дальше 7 дней; «скоро» — в течение 7 дней; «просрочено» — срок прошёл, оплаты нет. Все данные вымышленные.';
    if (isManager) lead = curMgr.name + ' — в роли менеджера видны только ваши платежи. ' + lead;
    var html = viewHead(isManager ? 'Мои платежи · демо' : 'Платежи · контроль оплат', title, lead);
    html += '<p class="demo-strip">Демо: платежи, графики, шаблоны и журнал напоминаний вымышлены. Реально ничего не отправляется.</p>';
    html += payKpisHtml(totals, isManager ? 'ваши договоры' : list.length + ' ' + plural(list.length, 'договор', 'договора', 'договоров'));
    html += '<div class="pay-toolbar"><div class="pay-filters" role="group" aria-label="Фильтр платежей">' +
      filters.map(function (f) {
        return '<button type="button" class="chip' + (filter === f[0] ? ' accent' : '') + '" data-action="pay-filter" data-filter="' + f[0] + '" aria-pressed="' + (filter === f[0] ? 'true' : 'false') + '">' + f[1] + ' · ' + counts[f[0]] + '</button>';
      }).join('') + '</div><p class="panel-sub">Показано: <b>' + filtered.length + '</b> из ' + list.length + '</p></div>';
    if (!list.length) {
      var emptyName = isManager ? curMgr.name : '';
      html += '<div class="empty"><b>Платежей пока нет</b><p>' + (emptyName ? esc(emptyName) + ' — в демо-сделках этого менеджера нет договоров в стадии «Оплата», поэтому платежей нет. ' : 'В демо-сделках нет договоров в стадии «Оплата», поэтому платежей нет. ') + 'Три примера платежей — у Ирины Мельник и Павла Гриневича.</p><a class="btn ghost btn-sm" href="#/app/deals">Мои сделки</a></div>';
    } else if (!filtered.length) {
      html += '<div class="empty"><b>По этому фильтру платежей нет</b><p>Попробуйте другой период или покажите все платежи.</p><button type="button" class="btn ghost btn-sm" data-action="pay-filter" data-filter="all">Показать все</button></div>';
    } else {
      if (state.reminderDraftDeal) {
        var draftInfo = list.filter(function (p) { return p.deal.id === state.reminderDraftDeal; })[0];
        if (draftInfo) html += reminderDraftHtml(draftInfo);
      }
      html += paymentsTableHtml(filtered);
      html += '<section class="pay-schedules"><div class="panel-head"><h2>Графики платежей</h2><span class="panel-sub">' + filtered.length + ' ' + plural(filtered.length, 'договор', 'договора', 'договоров') + ' · рассрочка и этапы</span></div><div class="sched-grid">' + filtered.map(payScheduleHtml).join('') + '</div></section>';
    }
    html += remindersBlockHtml();
    return html;
  }

  /* ---------- звонки ---------- */
  function callRow(c) {
    var m = mgr(c.managerId);
    return '<a class="call-row" href="#/app/calls/' + c.id + '">' +
      scoreBadge(c.score) +
      '<span class="call-main"><b>' + esc(c.client) + '</b><span>' + esc(c.topic) + '</span></span>' +
      '<span class="call-meta"><span>' + esc(m.name) + '</span><span>' + c.date + ' · ' + c.time + '</span></span>' +
      '<span class="call-dur">' + c.duration + '</span>' +
      '<span class="call-dots">' + stageDots(c) + '</span>' +
      '<span class="call-open" aria-hidden="true">→</span></a>';
  }
  function visibleCalls() {
    var list = D.calls.filter(function (c) { return state.role !== 'manager' || c.managerId === currentManagerId(); });
    if (state.filterManager !== 'all') list = list.filter(function (c) { return c.managerId === state.filterManager; });
    if (state.filterScore === 'high') list = list.filter(function (c) { return c.score >= 80; });
    else if (state.filterScore === 'mid') list = list.filter(function (c) { return c.score >= 65 && c.score < 80; });
    else if (state.filterScore === 'low') list = list.filter(function (c) { return c.score < 65; });
    return list;
  }
  function viewCalls() {
    var total = D.calls.filter(function (c) { return state.role !== 'manager' || c.managerId === currentManagerId(); });
    var list = visibleCalls();
    var curMgr = state.role === 'manager' ? mgr(currentManagerId()) : null;
    var title = state.role === 'manager' ? 'Мои звонки: ' + curMgr.name + ' — ' + total.length + ' ' + callsWord(total.length) : 'Звонки: ' + total.length + ' ' + callsWord(total.length) + ' с разбором';
    var lead = 'Оценка 0–100, этапы разговора, что хорошо и что исправить. Нажмите на звонок, чтобы открыть разбор.';
    lead += state.role === 'manager' ? ' В демо — ' + total.length + ' ваших ' + callsWord(total.length) + ' из ' + curMgr.calls + ' за неделю; в роли менеджера видны только ваши звонки.' : ' В демо — 8 звонков из 116 за неделю.';
    var html = viewHead('Звонки и разбор', title, lead);
    if (state.role === 'manager') html += durationPanelHtml(total, { extra: false, note: 'по вашим ' + total.length + ' разобранным звонкам', foot: 'По вашим разобранным звонкам; недельная статистика команды менеджеру недоступна.' });
    else html += durationPanelHtml(total, { extra: true, note: 'по ' + total.length + ' разобранным звонкам · не смешивать с 116 звонками недели' });
    html += '<div class="filter-row">';
    html += '<label class="filter-field"><span>Менеджер</span><select id="filter-manager"' + (state.role === 'manager' ? ' disabled' : '') + '>' +
      '<option value="all">Все менеджеры</option>' +
      D.managers.map(function (m) { return '<option value="' + m.id + '"' + (state.filterManager === m.id ? ' selected' : '') + '>' + esc(m.name) + '</option>'; }).join('') + '</select></label>';
    html += '<label class="filter-field"><span>Оценка</span><select id="filter-score">' +
      [['all', 'Любая оценка'], ['high', '80 и выше — сильные'], ['mid', '65–79 — средние'], ['low', 'Ниже 65 — слабые']].map(function (o) {
        return '<option value="' + o[0] + '"' + (state.filterScore === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select></label>';
    html += '<p class="filter-count">Показано: <b>' + list.length + '</b> из ' + total.length + '</p></div>';
    if (!list.length) {
      html += '<div class="empty"><b>Ничего не найдено</b><p>Под такой фильтр не попал ни один звонок. Сбросьте оценку или выберите другого менеджера.</p><button type="button" class="btn ghost btn-sm" data-action="reset-filters">Сбросить фильтры</button></div>';
    } else {
      html += '<div class="call-list">' + list.map(callRow).join('') + '</div>';
    }
    html += '<p class="legend"><span class="legend-item"><i class="dot-ok"></i> этап отработан</span><span class="legend-item"><i class="dot-weak"></i> слабо</span><span class="legend-item"><i class="dot-skip"></i> пропущен</span><span class="legend-item"><i class="dot-mid"></i> средний балл</span></p>';
    return html;
  }
  function playerHtml(c) {
    var pos = state.player.id === c.id ? state.player.pos : 0;
    var playing = state.player.id === c.id && state.player.playing;
    return '<div class="player' + (playing ? ' is-playing' : '') + '" data-call="' + c.id + '" data-seconds="' + c.seconds + '">' +
      '<button type="button" class="play-btn" data-action="toggle-play" data-call="' + c.id + '" aria-label="' + (playing ? 'Пауза' : 'Запустить демо-плеер') + '">' +
      '<svg class="ic-play" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>' +
      '<svg class="ic-pause" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z" fill="currentColor"/></svg></button>' +
      '<div class="player-body"><div class="player-top"><span class="player-title">Запись звонка · демо-дорожка</span><span class="player-time">' + mmss(pos) + ' / ' + mmss(c.seconds) + '</span></div>' +
      '<div class="player-track" role="progressbar" aria-label="Прогресс демо-дорожки" aria-valuemin="0" aria-valuemax="' + c.seconds + '" aria-valuenow="' + Math.round(pos) + '"><span class="player-fill" style="transform:scaleX(' + Math.min(1, pos / c.seconds).toFixed(4) + ')"></span></div>' +
      '<p class="player-note">Демо-плеер: звук не воспроизводится, дорожка условная. Подсветка реплик идёт по таймкодам.</p></div></div>';
  }
  function syncPlayerDom() {
    var el = document.querySelector('.player');
    if (!el) return;
    var id = el.getAttribute('data-call');
    var secs = Number(el.getAttribute('data-seconds'));
    var p = state.player;
    var pos = p.id === id ? p.pos : 0;
    var playing = p.id === id && p.playing;
    el.classList.toggle('is-playing', playing);
    var fill = el.querySelector('.player-fill');
    if (fill) fill.style.transform = 'scaleX(' + Math.min(1, pos / secs).toFixed(4) + ')';
    var time = el.querySelector('.player-time');
    if (time) time.textContent = mmss(pos) + ' / ' + mmss(secs);
    var btn = el.querySelector('.play-btn');
    if (btn) btn.setAttribute('aria-label', playing ? 'Пауза' : 'Запустить демо-плеер');
    var track = el.querySelector('.player-track');
    if (track) track.setAttribute('aria-valuenow', String(Math.round(pos)));
    var lines = document.querySelectorAll('.transcript .tline');
    Array.prototype.forEach.call(lines, function (ln, i) {
      var t = Number(ln.getAttribute('data-t'));
      var next = lines[i + 1] ? Number(lines[i + 1].getAttribute('data-t')) : secs + 1;
      var on = (pos >= t && pos < next) || (pos === 0 && i === 0);
      ln.classList.toggle('active', on);
    });
  }
  function stopPlayer(reset) {
    var p = state.player;
    p.playing = false;
    if (playerTimer) { clearInterval(playerTimer); playerTimer = null; }
    if (reset) { p.id = null; p.pos = 0; }
  }
  function togglePlayer(call) {
    var p = state.player;
    if (p.playing && p.id === call.id) {
      p.playing = false;
      if (playerTimer) { clearInterval(playerTimer); playerTimer = null; }
      syncPlayerDom();
      return;
    }
    if (p.id !== call.id) { p.id = call.id; p.pos = 0; }
    if (p.pos >= call.seconds) p.pos = 0;
    p.playing = true;
    if (playerTimer) clearInterval(playerTimer);
    playerTimer = setInterval(function () {
      p.pos += 1;
      if (p.pos >= call.seconds) {
        p.pos = call.seconds; p.playing = false;
        clearInterval(playerTimer); playerTimer = null;
      }
      syncPlayerDom();
    }, 1000);
    syncPlayerDom();
  }
  function viewCall(id) {
    var c = callById(id);
    if (!c) return '<div class="empty"><b>Звонок не найден</b><p>Возможно, ссылка устарела. Вернитесь к списку звонков.</p><a class="btn ghost btn-sm" href="#/app/calls">Все звонки</a></div>';
    if (state.role === 'manager' && c.managerId !== currentManagerId()) return '<div class="empty"><b>Это чужой звонок</b><p>В роли менеджера видны только ваши звонки.</p><a class="btn ghost btn-sm" href="#/app/calls">Мои звонки</a></div>';
    var m = mgr(c.managerId);
    var html = '<a class="back-link" href="#/app/calls">← Все звонки</a>';
    html += '<div class="view-head call-head"><div class="view-head-copy"><p class="eyebrow">Разбор звонка · ' + c.date + ' · ' + c.time + '</p><h1>' + esc(c.client) + '</h1>' +
      '<p class="lead">' + esc(c.topic) + ' · менеджер ' + esc(m.name) + ' · длительность ' + c.duration + '</p></div>' +
      '<div class="call-score-wrap">' + scoreBadge(c.score, true) + '<span class="call-score-cap">из 100</span></div></div>';
    html += playerHtml(c);
    var tl = '';
    D.stages.forEach(function (s, i) {
      var st = c.stageStatus[s.id];
      tl += '<li class="st-' + st + '"><span class="st-dot"></span><span class="st-n">' + (i + 1) + '</span><span class="st-label">' + esc(s.label) + '</span><span class="st-status">' + STAGE_STATUS[st] + '</span></li>';
    });
    var lines = '';
    c.transcript.forEach(function (ln, i) {
      var prevStage = i > 0 ? c.transcript[i - 1].stage : null;
      var first = prevStage !== ln.stage;
      lines += '<div class="tline who-' + ln.who + ' stage-' + ln.stage + (first ? ' stage-first' : '') + '" data-t="' + ln.t + '">' +
        '<div class="tline-meta"><span class="tline-who">' + (ln.who === 'manager' ? 'Менеджер' : 'Клиент') + '</span><span class="tline-time">' + mmss(ln.t) + '</span></div>' +
        '<p class="tline-text">' + esc(ln.text) + '</p>' +
        (first ? '<span class="tline-stage">' + esc(stageLabel(ln.stage)) + '</span>' : '') + '</div>';
    });
    var crit = '';
    D.criteria.forEach(function (cr, i) {
      var v = c.scores[i];
      crit += '<div class="crit"><div class="crit-top"><span>' + esc(cr.label) + '</span><b>' + v + '</b></div><div class="crit-track"><span class="crit-fill ' + (v >= 80 ? 'ok' : v >= 65 ? 'mid' : 'low') + '" style="width:' + v + '%"></span></div></div>';
    });
    html += '<div class="call-layout"><div class="call-col">' +
      '<section class="panel"><div class="panel-head"><h2>Этапы разговора</h2><span class="panel-sub">5 этапов</span></div><ol class="stage-timeline">' + tl + '</ol></section>' +
      '<section class="panel"><div class="panel-head"><h2>Транскрипт</h2><span class="panel-sub">реплики размечены по этапам</span></div><div class="transcript">' + lines + '</div></section>' +
      '</div><aside class="call-col side-col">' +
      '<section class="panel"><div class="panel-head"><h2>Оценка по критериям</h2><span class="panel-sub">0–100</span></div><div class="criteria">' + crit + '</div></section>' +
      '<section class="panel advice advice-good"><h2>Что хорошо</h2><ul>' + c.good.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></section>' +
      '<section class="panel advice advice-fix"><h2>Что исправить</h2><ul>' + c.fix.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></section>' +
      '<section class="panel advice advice-better"><h2>Как надо было сказать</h2><blockquote>' + esc(c.better) + '</blockquote></section>' +
      '<section class="panel advice advice-next"><h2>Следующий шаг</h2><p>' + esc(c.nextStep) + '</p></section>' +
      '</aside></div>';
    return html;
  }

  /* ---------- рейтинг менеджеров ---------- */
  function sparkline(values) {
    var W = 360, H = 130, P = { l: 22, r: 14, t: 22, b: 16 };
    var min = 50, max = 95;
    var step = (W - P.l - P.r) / (values.length - 1);
    var pts = values.map(function (v, i) {
      return { x: P.l + i * step, y: P.t + (max - v) / (max - min) * (H - P.t - P.b), v: v };
    });
    var s = '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Динамика среднего балла за 6 недель: ' + values.join(', ') + '">';
    s += '<line x1="' + P.l + '" y1="' + (H - P.b) + '" x2="' + (W - P.r) + '" y2="' + (H - P.b) + '" stroke="#DFDDD6" stroke-width="1"/>';
    s += '<polyline points="' + pts.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ') + '" fill="none" stroke="#9A3B12" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>';
    pts.forEach(function (p, i) {
      s += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="4" fill="#FFFDF8" stroke="#9A3B12" stroke-width="2"/>';
      s += '<text x="' + p.x.toFixed(1) + '" y="' + (p.y - 10).toFixed(1) + '" text-anchor="middle" font-size="14" fill="#16161A">' + p.v + '</text>';
      s += '<text x="' + p.x.toFixed(1) + '" y="' + (H - 2) + '" text-anchor="middle" font-size="12" fill="#62615A">' + (i === values.length - 1 ? 'сейчас' : '−' + (values.length - 1 - i) + ' нед.') + '</text>';
    });
    s += '</svg>';
    return s;
  }
  function viewRating() {
    var list = D.managers.slice().sort(function (a, b) { return b.score - a.score; });
    var sel = mgr(state.ratingId) || list[0];
    if (!sel) sel = list[0];
    var html = viewHead('Рейтинг менеджеров', 'Четыре менеджера: от 86 до 61 балла',
      'Балл — средняя оценка звонков за неделю. Нажмите на карточку, чтобы увидеть динамику, сильную сторону и план обучения.');
    html += '<div class="mgr-grid">' + list.map(function (m, i) {
      var active = m.id === sel.id;
      return '<button type="button" class="mgr-card' + (active ? ' is-active' : '') + '" data-action="rate-select" data-id="' + m.id + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
        '<span class="mgr-top"><span class="mgr-rank">' + (i + 1) + '</span><span class="mgr-name">' + esc(m.name) + '</span></span>' +
        '<span class="mgr-role">' + esc(m.role) + '</span>' +
        '<span class="mgr-score"><b class="tier-' + scoreTier(m.score) + '">' + m.score + '</b><span>балл из 100</span></span>' +
        '<span class="mgr-stats"><span><b>' + m.calls + '</b>звонков</span><span><b>' + pct(m.deals / m.calls) + '</b>конверсия</span><span><b>' + pct(m.fact / m.plan) + '</b>план</span></span>' +
        '<span class="mgr-weak">' + esc(m.weakShort) + '</span></button>';
    }).join('') + '</div>';
    html += '<section class="panel mgr-detail">' +
      '<div class="mgr-detail-head"><div><p class="eyebrow">Карточка менеджера</p><h2>' + esc(sel.name) + '</h2>' +
      '<p class="muted">' + esc(sel.role) + ' · ' + sel.calls + ' ' + callsWord(sel.calls) + ' · ' + sel.deals + ' ' + dealsWord(sel.deals) + ' на ' + money(sel.fact) + ' · план ' + money(sel.plan) + ' (' + pct(sel.fact / sel.plan) + ')</p></div>' +
      '<div class="mgr-detail-score"><b>' + sel.score + '</b><span>/ 100</span></div></div>' +
      '<div class="mgr-detail-grid"><div><h3>Динамика балла за 6 недель</h3>' + sparkline(sel.dynamics) + '<p class="panel-foot">Средняя оценка звонков по неделям, демо-данные.</p></div>' +
      '<div><h3>План обучения</h3><ol class="action-list">' + sel.training.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol></div></div>' +
      '<p class="mgr-strong"><b>Сильная сторона.</b> ' + esc(sel.strong) + '</p>' +
      '<p class="mgr-weakline"><b>Слабое место.</b> ' + esc(sel.weak) + '</p>' +
      '<div class="mgr-actions"><button type="button" class="btn btn-sm" data-action="open-manager-cabinet" data-id="' + sel.id + '">Открыть кабинет менеджера →</button><button type="button" class="btn ghost btn-sm" data-action="show-manager-calls" data-id="' + sel.id + '">Звонки менеджера →</button><a class="btn ghost btn-sm" href="#/app/training">Обучение</a></div>' +
      '</section>';
    return html;
  }

  /* ---------- обучение ---------- */
  function viewTraining() {
    var p = progress();
    var done = p.lessonsDone.length;
    var strong = strongAnswers();
    var who = state.role === 'manager' ? mgr(currentManagerId()).name : null;
    var html = viewHead('Обучение', 'Уроки по слабым местам и тренажёр возражений',
      'Четыре коротких урока на примерах звонков «ДомСтроя» и тренажёр «Дорого» / «Подумаю». Прогресс хранится в браузере — это демо.' + (who ? ' Личный кабинет: ' + esc(who) + ' — прогресс отдельный для каждого менеджера.' : ''));
    html += '<div class="trainer-progress"><div class="tp-item"><p class="tp-label">Уроки</p><p class="tp-value">' + done + ' из ' + D.lessons.length + '</p><div class="tp-track"><span style="width:' + (done / D.lessons.length * 100) + '%"></span></div></div>' +
      '<div class="tp-item"><p class="tp-label">Тренажёр: сильные ответы</p><p class="tp-value">' + strong + ' из ' + D.trainer.objections.length + '</p><div class="tp-track"><span style="width:' + (strong / D.trainer.objections.length * 100) + '%"></span></div></div></div>';
    html += '<section class="panel"><div class="panel-head"><h2>Уроки и кейсы</h2><span class="panel-sub">' + D.lessons.length + ' урока · 22 минуты · по желанию</span></div><div class="lessons">';
    D.lessons.forEach(function (l) {
      var isDone = p.lessonsDone.indexOf(l.id) !== -1;
      var open = state.openLesson === l.id;
      html += '<details class="lesson" data-lesson="' + l.id + '"' + (open ? ' open' : '') + '><summary><span class="lesson-tag">' + esc(l.tag) + '</span><span class="lesson-title">' + esc(l.title) + '</span><span class="lesson-meta">' + esc(l.duration) + (isDone ? ' · пройден' : '') + '</span></summary>' +
        '<div class="lesson-body"><p class="lesson-summary">' + esc(l.summary) + '</p><ul class="dot-list">' + l.points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' +
        '<p class="lesson-task"><b>Задание.</b> ' + esc(l.task) + '</p>' +
        '<button type="button" class="btn ' + (isDone ? 'ghost' : '') + ' btn-sm" data-action="toggle-lesson" data-id="' + l.id + '">' + (isDone ? 'Пройден · отменить отметку' : 'Отметить пройденным') + '</button></div></details>';
    });
    html += '</div></section>';
    var cur = p.trainer.current;
    var obj = D.trainer.objections.filter(function (o) { return o.id === cur; })[0] || D.trainer.objections[0];
    var answer = p.trainer.answers[obj.id];
    html += '<section class="panel trainer"><div class="panel-head"><h2>Тренажёр возражений</h2><span class="panel-sub">выберите ответ — покажем разбор</span></div>';
    html += '<div class="trainer-tabs" role="group" aria-label="Возражение">' + D.trainer.objections.map(function (o) {
      var a = p.trainer.answers[o.id];
      var solved = false;
      if (a) { var op = o.options.filter(function (x) { return x.id === a; })[0]; solved = op && op.verdict === 'best'; }
      return '<button type="button" class="chip' + (o.id === obj.id ? ' accent' : '') + '" data-action="trainer-objection" data-id="' + o.id + '" aria-pressed="' + (o.id === obj.id ? 'true' : 'false') + '">' + esc(o.label) + (solved ? ' · есть сильный ответ' : '') + '</button>';
    }).join('') + '</div>';
    html += '<p class="trainer-line">' + esc(obj.line) + '</p><div class="trainer-options">';
    obj.options.forEach(function (o) {
      var chosen = answer === o.id;
      html += '<button type="button" class="answer' + (chosen ? ' chosen v-' + o.verdict : '') + '" data-action="trainer-answer" data-id="' + o.id + '"' + (chosen ? ' aria-pressed="true"' : '') + '>' + esc(o.text) + '</button>';
    });
    html += '</div>';
    if (answer) {
      var opt = obj.options.filter(function (x) { return x.id === answer; })[0];
      html += '<div class="verdict v-' + opt.verdict + '" role="status"><p class="verdict-label">' + esc(opt.label) + '</p><p>' + esc(opt.analysis) + '</p>' +
        '<button type="button" class="btn ghost btn-sm" data-action="trainer-reset">Попробовать другой ответ</button></div>';
    } else {
      html += '<p class="panel-foot">Это статичный тренажёр без ИИ: три варианта ответа и заранее подготовленный разбор.</p>';
    }
    html += '</section>';
    return html;
  }

  /* ---------- скрипты ---------- */
  function viewScripts() {
    var checked = checkedCount();
    var html = viewHead('Скрипты', 'Структура звонка из пяти этапов',
      'Цель каждого этапа, примеры фраз и частые ошибки. Справа — чек-лист из ' + D.checklist.length + ' пунктов: отмечайте перед звонком.');
    html += '<div class="scripts-layout"><div class="script-stages">';
    D.scripts.forEach(function (s) {
      html += '<section class="panel script-stage"><div class="script-head"><span class="script-num">' + s.n + '</span><div><h2>' + esc(s.title) + '</h2><p class="script-goal">' + esc(s.goal) + '</p></div></div>' +
        '<p class="script-label">Примеры фраз</p><ul class="phrase-list">' + s.phrases.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' +
        '<p class="script-mistake"><b>Частая ошибка.</b> ' + esc(s.mistakes) + '</p></section>';
    });
    html += '</div><aside class="panel checklist-panel"><div class="panel-head"><h2>Чек-лист звонка</h2><span class="panel-sub" id="check-count">' + checked + ' из ' + D.checklist.length + '</span></div>' +
      '<p class="panel-foot check-note">Отмечайте пункты перед звонком. Отметки хранятся в браузере.</p><div class="checklist">';
    D.checklist.forEach(function (item, i) {
      html += '<label class="check-item"><input type="checkbox" data-checklist="' + i + '"' + (progress().checklist[i] ? ' checked' : '') + '><span>' + esc(item) + '</span></label>';
    });
    html += '</div><button type="button" class="btn ghost btn-sm" data-action="reset-checklist">Сбросить отметки</button></aside></div>';
    return html;
  }

  /* ---------- длительность звонков, каналы, лента сделки (демо) ---------- */
  function mmssFloor(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function durationStats(calls) {
    var secs = calls.map(function (c) { return c.seconds; }).sort(function (a, b) { return a - b; });
    var n = secs.length;
    if (!n) return null;
    var sum = secs.reduce(function (s, v) { return s + v; }, 0);
    var avg = sum / n;
    var median = n % 2 ? secs[(n - 1) / 2] : (secs[n / 2 - 1] + secs[n / 2]) / 2;
    var bins = [
      { label: '< 5 мин', count: secs.filter(function (s) { return s < 300; }).length },
      { label: '5–10 мин', count: secs.filter(function (s) { return s >= 300 && s < 600; }).length },
      { label: '10–15 мин', count: secs.filter(function (s) { return s >= 600 && s <= 900; }).length },
      { label: '> 15 мин', count: secs.filter(function (s) { return s > 900; }).length }
    ];
    var byMgr = [];
    D.managers.forEach(function (m) {
      var own = calls.filter(function (c) { return c.managerId === m.id; });
      if (!own.length) return;
      byMgr.push({ manager: m, count: own.length, avg: own.reduce(function (s, c) { return s + c.seconds; }, 0) / own.length });
    });
    var short = secs.filter(function (s) { return s < D.channels.shortCallSec; }).length;
    return { n: n, avg: avg, median: median, min: secs[0], max: secs[n - 1], bins: bins, byMgr: byMgr, short: short, shortPct: short / n };
  }
  function dealEvents(id) { return D.dealActivity[id] || []; }
  function lastContactOf(id) {
    var last = null;
    dealEvents(id).forEach(function (ev) {
      if (!last || (ev.d + ' ' + ev.t) > (last.d + ' ' + last.t)) last = ev;
    });
    return last;
  }
  function contractDealsCount() { return D.deals.filter(function (d) { return d.stage === 'contract' || d.stage === 'pay'; }).length; }
  function avgTouchesToDeal() {
    var ids = D.deals.filter(function (d) { return d.stage === 'contract' || d.stage === 'pay'; });
    var total = 0;
    ids.forEach(function (d) { total += dealEvents(d.id).length; });
    return (total / ids.length).toFixed(1).replace('.', ',');
  }
  function durationPanelHtml(calls, opts) {
    opts = opts || {};
    var s = durationStats(calls);
    if (!s) return '';
    var maxBin = Math.max.apply(null, s.bins.map(function (b) { return b.count; })) || 1;
    var html = '<section class="panel dur-panel" id="duration-panel">' +
      '<div class="panel-head"><h2>Длительность звонков</h2><span class="panel-sub">' + esc(opts.note || ('по ' + s.n + ' разобранным звонкам')) + '</span></div>' +
      '<div class="dur-kpis">' +
        '<div class="dur-kpi"><span>Средняя</span><b>' + mmssFloor(s.avg) + '</b></div>' +
        '<div class="dur-kpi"><span>Медиана</span><b>' + mmssFloor(s.median) + '</b></div>' +
        '<div class="dur-kpi"><span>Минимум</span><b>' + mmssFloor(s.min) + '</b></div>' +
        '<div class="dur-kpi"><span>Максимум</span><b>' + mmssFloor(s.max) + '</b></div>' +
      '</div>' +
      '<div class="dur-grid">' +
        '<div><p class="dur-label">Распределение по длительности</p><div class="dur-bins">' + s.bins.map(function (b) {
          return '<div class="dur-bin"><span class="dur-bin-label">' + esc(b.label) + '</span><span class="dur-bin-track"><i style="width:' + (b.count / maxBin * 100).toFixed(1) + '%"></i></span><b>' + b.count + '</b></div>';
        }).join('') + '</div></div>' +
        '<div><p class="dur-label">Средняя по менеджерам</p><div class="dur-mgrs">' + s.byMgr.map(function (x) {
          return '<div class="dur-mgr"><span>' + esc(x.manager.name) + '</span><b>' + mmssFloor(x.avg) + '</b></div>';
        }).join('') + '</div></div>' +
      '</div>';
    if (opts.extra) {
      var missed = D.channels.missedCalls, noNext = D.lost.noNextCalls, totalCalls = D.funnel[0].count;
      html += '<div class="dur-extra">' +
        '<span><b>Короткие звонки (&lt; 3 мин):</b> ' + s.short + ' из ' + s.n + ' (' + pct(s.shortPct) + ')</span>' +
        '<span><b>Недозвоны за неделю:</b> ' + missed + ' из ' + totalCalls + ' (' + pct(missed / totalCalls) + ') · демо</span>' +
        '<span><b>Без следующего шага:</b> ' + noNext + ' из ' + totalCalls + ' (' + pct(noNext / totalCalls) + ')</span>' +
        '<span><b>Касаний до договора:</b> ' + avgTouchesToDeal() + ' · по ' + contractDealsCount() + ' сделкам</span>' +
      '</div>';
    }
    html += '<p class="panel-foot">' + esc(opts.foot || 'Считается по разобранным звонкам в демо; это не недельный KPI 116 звонков.') + '</p></section>';
    return html;
  }
  function staleDeals() {
    var today = D.payments.today;
    return D.deals.map(function (d) {
      var last = lastContactOf(d.id);
      return { deal: d, last: last, days: last ? daysBetween(last.d, today) : null };
    }).filter(function (x) { return x.days !== null && x.days > 7; }).sort(function (a, b) { return b.days - a.days; });
  }
  function channelsPanelHtml() {
    var W = D.channels.week;
    var maxCount = Math.max.apply(null, W.map(function (c) { return c.count; }));
    var stale = staleDeals();
    var html = '<section class="panel channels-panel" id="channels-panel">' +
      '<div class="panel-head"><h2>Каналы коммуникации</h2><span class="panel-sub">за неделю ' + esc(D.channels.weekLabel) + ' · демо</span></div>' +
      '<div class="channel-list">' + W.map(function (c) {
        return '<div class="channel-row"><div class="channel-top"><span>' + esc(c.label) + '</span><b>' + c.count + '</b></div><div class="channel-track"><i style="width:' + (c.count / maxCount * 100).toFixed(1) + '%"></i></div><p class="channel-note">' + esc(c.note) + '</p></div>';
      }).join('') + '</div>' +
      '<div class="channels-stale"><h3>Нет контакта &gt; 7 дней <span class="panel-sub">' + stale.length + ' ' + plural(stale.length, 'сделка', 'сделки', 'сделок') + '</span></h3>' +
      (stale.length ? '<ul class="stale-list">' + stale.map(function (x) {
        var m = mgr(x.deal.managerId);
        return '<li><a href="#/app/deals/' + x.deal.id + '"><b>' + esc(x.deal.client) + '</b><span>' + esc(x.deal.id + ' · ' + m.name) + '</span></a><span class="stale-days">' + x.days + ' ' + plural(x.days, 'день', 'дня', 'дней') + ' без контакта</span></li>';
      }).join('') + '</ul>' : '<p class="panel-foot">Таких сделок нет.</p>') +
      '</div>' +
      '<p class="panel-foot">Звонки — 116 за неделю (как в KPI). Сообщения, E-mail, встречи и КП — вымышленные демо-счётчики. Последний контакт считается по ленте событий сделки.</p>' +
    '</section>';
    return html;
  }
  function viewDealCard(id) {
    var d = dealById(id);
    if (!d) return '<div class="empty"><b>Сделка не найдена</b><p>Возможно, ссылка устарела. Вернитесь к списку сделок.</p><a class="btn ghost btn-sm" href="#/app/deals">Все сделки</a></div>';
    if (state.role === 'manager' && d.managerId !== currentManagerId()) return '<div class="empty"><b>Это чужая сделка</b><p>В роли менеджера видны только ваши сделки.</p><a class="btn ghost btn-sm" href="#/app/deals">Мои сделки</a></div>';
    var m = mgr(d.managerId);
    var st = null;
    D.dealStages.forEach(function (x) { if (x.id === d.stage) st = x; });
    var last = lastContactOf(d.id);
    var staleDays = last ? daysBetween(last.d, D.payments.today) : null;
    var events = dealEvents(d.id);
    var pay = null;
    D.payments.deals.forEach(function (pd) { if (pd.dealId === d.id) pay = paymentInfo(pd); });
    var html = '<a class="back-link" href="#/app/deals">← Все сделки</a>';
    html += '<div class="view-head"><div class="view-head-copy"><p class="eyebrow">Карточка сделки · ' + esc(d.id) + ' · этап «' + esc(st ? st.label : d.stage) + '»</p><h1>' + esc(d.client) + '</h1><p class="lead">' + esc(d.title) + ' · менеджер ' + esc(m.name) + '</p></div>' +
      '<div class="call-score-wrap">' + (pay ? payStatusChip(pay.status) : '<span class="risk-chip risk-' + d.risk + '"><i></i>' + RISK[d.risk] + ' риск</span>') + '</div></div>';
    html += '<section class="panel deal-facts"><div class="deal-facts-grid">' +
      '<div><span>Сумма договора</span><b>' + money(d.amount) + '</b></div>' +
      '<div><span>Следующий шаг</span><b>' + esc(d.nextStep) + '</b></div>' +
      '<div><span>Последний контакт</span><b>' + (last ? fmtDateRu(last.d) + ' · ' + esc(last.channel) : '—') + '</b>' + (staleDays !== null && staleDays > 7 ? '<em class="deal-stale">' + staleDays + ' ' + plural(staleDays, 'день', 'дня', 'дней') + ' без контакта</em>' : '') + '</div>' +
      '<div><span>Риск</span><b>' + RISK[d.risk] + ' · ' + esc(d.riskNote) + '</b></div>' +
      (pay ? '<div><span>Оплачено</span><b>' + money(pay.paidTotal) + ' · ' + pct(pay.paidPct) + '</b></div><div><span>Остаток</span><b>' + money(pay.remain) + '</b></div>' : '') +
    '</div>' + (pay ? '<div class="mgr-actions"><a class="btn ghost btn-sm" href="#/app/payments">Открыть платёж →</a></div>' : '') + '</section>';
    html += '<section class="panel"><div class="panel-head"><h2>Лента событий по каналам</h2><span class="panel-sub">' + events.length + ' событий · вымышленные демо-данные</span></div><ol class="deal-feed">';
    events.forEach(function (ev) {
      html += '<li class="feed-item feed-' + ev.type + '"><div class="feed-meta"><span class="feed-channel">' + esc(ev.channel) + '</span><time>' + fmtDateShort(ev.d) + ' · ' + esc(ev.t) + '</time></div><p class="feed-title">' + esc(ev.title) + '</p><p class="feed-text">' + esc(ev.text) + '</p></li>';
    });
    html += '<li class="feed-item feed-task"><div class="feed-meta"><span class="feed-channel">Следующий шаг</span><time>план</time></div><p class="feed-title">' + esc(d.nextStep) + '</p><p class="feed-text">Ответственный: ' + esc(m.name) + '. Риск: ' + RISK[d.risk].toLowerCase() + ' — ' + esc(d.riskNote) + '.</p></li>';
    html += '</ol><p class="panel-foot">Источник — вымышленная демо-лента событий. В пилоте звонки, переписка и встречи подключаются из Битрикс24, телефонии и мессенджеров.</p></section>';
    return html;
  }

  /* ---------- сделки ---------- */
  function viewDeals() {
    var isMgr = state.role === 'manager';
    var list = D.deals.filter(function (d) { return !isMgr || d.managerId === currentManagerId(); });
    var total = list.reduce(function (s, d) { return s + d.amount; }, 0);
    var curMgr = isMgr ? mgr(currentManagerId()) : null;
    var title = isMgr ? 'Мои сделки: ' + curMgr.name + ' — ' + list.length + ' ' + plural(list.length, 'карточка', 'карточки', 'карточек') + ' на ' + money(total) : 'Канбан: от новой заявки до оплаты';
    var lead = (isMgr ? 'Только ваши сделки — ' + curMgr.name + '. ' : 'Пайплайн на ' + META.prepared + ': ') + list.length + ' ' + plural(list.length, 'сделка', 'сделки', 'сделок') + ' на ' + money(total) + '. Пять этапов, у каждой карточки — сумма, менеджер, следующий шаг и риск.';
    var html = viewHead('Сделки · CRM-лайт', title, lead);
    html += '<div class="board-scroll"><div class="board">';
    D.dealStages.forEach(function (st) {
      var cards = list.filter(function (d) { return d.stage === st.id; });
      var sum = cards.reduce(function (s, d) { return s + d.amount; }, 0);
      html += '<div class="board-col"><div class="board-col-head"><h2>' + esc(st.label) + '</h2><span>' + cards.length + ' · ' + fmt(sum) + ' BYN</span></div><div class="board-cards">';
      cards.forEach(function (d) {
        var m = mgr(d.managerId);
        var last = lastContactOf(d.id);
        var stale = last ? daysBetween(last.d, D.payments.today) > 7 : false;
        html += '<a class="deal-card deal-link risk-' + d.risk + '" href="#/app/deals/' + d.id + '"><div class="deal-top"><span class="deal-id">' + d.id + '</span><span class="risk-chip"><i></i>' + RISK[d.risk] + '</span></div>' +
          '<h3>' + esc(d.title) + '</h3><p class="deal-client">' + esc(d.client) + '</p><p class="deal-amount">' + money(d.amount) + '</p>' +
          '<p class="deal-mgr">' + esc(m.name) + '</p>' +
          '<p class="deal-next"><span>Следующий шаг</span>' + esc(d.nextStep) + '</p>' +
          (last ? '<p class="deal-last' + (stale ? ' is-stale' : '') + '">Контакт: ' + fmtDateShort(last.d) + ' · ' + esc(last.channel) + (stale ? ' · ' + daysBetween(last.d, D.payments.today) + ' дн. без связи' : '') + '</p>' : '') +
          '<p class="deal-risk">' + esc(d.riskNote) + '</p><span class="deal-open">Карточка и лента событий →</span></a>';
      });
      if (!cards.length) html += '<div class="board-empty">Нет сделок на этом этапе</div>';
      html += '</div></div>';
    });
    html += '</div></div><p class="legend"><span class="legend-item"><i class="risk-dot low"></i> низкий риск</span><span class="legend-item"><i class="risk-dot mid"></i> средний</span><span class="legend-item"><i class="risk-dot high"></i> высокий</span><span class="legend-item">риск — оценка РОПа, демо</span></p>';
    return html;
  }

  /* ---------- смета ---------- */
  function estimateChoice() {
    var E = D.estimate, e = state.estimate;
    var model = E.models.filter(function (m) { return m.id === e.model; })[0] || E.models[1];
    var foundation = E.foundations.filter(function (f) { return f.id === e.foundation; })[0] || E.foundations[0];
    var opts = E.options.filter(function (o) { return e.options.indexOf(o.id) !== -1; });
    var km = Math.max(0, Math.min(300, Number(e.km) || 0));
    var suburb = e.delivery === 'suburb';
    var delPrice = suburb ? E.delivery.suburbBasePrice + E.delivery.perKmPrice * km : E.delivery.city.price;
    var delCost = suburb ? E.delivery.suburbBaseCost + E.delivery.perKmCost * km : E.delivery.city.cost;
    var price = model.price + foundation.price + opts.reduce(function (s, o) { return s + o.price; }, 0) + delPrice;
    var cost = model.cost + foundation.cost + opts.reduce(function (s, o) { return s + o.cost; }, 0) + delCost;
    return {
      model: model, foundation: foundation, opts: opts, km: km, suburb: suburb,
      delPrice: delPrice, delCost: delCost, price: price, cost: cost,
      profit: price - cost, margin: (price - cost) / price,
      rangeMin: price * (1 - E.range), rangeMax: price * (1 + E.range)
    };
  }
  function scenario(base, kind) {
    var E = D.estimate;
    var price = base.price, cost = base.cost, note = '', active = true;
    if (kind === 'discount') { price = base.price * 0.95; note = 'цена минус 5%'; }
    else if (kind === 'noOptions') {
      price = base.model.price + base.foundation.price + base.delPrice;
      cost = base.model.cost + base.foundation.cost + base.delCost;
      note = 'только модель, фундамент и доставка';
    } else if (kind === 'add') {
      var add = E.options.filter(function (o) { return (o.id === 'terrace' || o.id === 'floor') && state.estimate.options.indexOf(o.id) === -1; });
      price += add.reduce(function (s, o) { return s + o.price; }, 0);
      cost += add.reduce(function (s, o) { return s + o.cost; }, 0);
      active = add.length > 0;
      note = active ? 'плюс ' + add.map(function (o) { return o.name.toLowerCase(); }).join(' и ') : 'уже в смете';
    }
    return { kind: kind, price: price, cost: cost, margin: (price - cost) / price, note: note, active: active };
  }
  function estimateSummaryHtml() {
    var b = estimateChoice();
    var owner = state.role === 'owner';
    var E = D.estimate;
    var discount = scenario(b, 'discount'), noOpt = scenario(b, 'noOptions'), add = scenario(b, 'add');
    var html = '<div class="est-sum-head"><h2>Итог по конфигурации</h2><span class="demo-price-tag">Цены демо</span></div>';
    html += '<dl class="est-lines">' +
      '<div><dt>Модель</dt><dd><span>' + esc(b.model.name) + '</span><b>' + money(b.model.price) + '</b></dd></div>' +
      '<div><dt>Фундамент</dt><dd><span>' + esc(b.foundation.name) + '</span><b>' + money(b.foundation.price) + '</b></dd></div>' +
      '<div><dt>Опции · ' + b.opts.length + ' из ' + E.options.length + '</dt><dd><span>' + (b.opts.length ? b.opts.map(function (o) { return o.name; }).join(', ') : 'не выбраны') + '</span><b>' + money(b.opts.reduce(function (s, o) { return s + o.price; }, 0)) + '</b></dd></div>' +
      '<div><dt>Доставка</dt><dd><span>' + (b.suburb ? 'за городом, ' + b.km + ' км' : 'в черте МКАД') + '</span><b>' + money(b.delPrice) + '</b></dd></div></dl>';
    html += '<div class="est-total"><span>Итого по смете</span><b>' + money(b.price) + '</b></div>';
    html += '<div class="est-range"><span>Вилка для клиента, ±' + Math.round(E.range * 100) + '%</span><b>от ' + fmt(b.rangeMin) + ' до ' + fmt(b.rangeMax) + ' BYN</b><p>Разброс — грунт, подъезд и финальная комплектация. Точная цена — после замера.</p></div>';
    if (owner) {
      html += '<div class="est-margin"><div><span>Демо-маржа</span><b>' + pct1(b.margin) + '</b></div><div><span>Прибыль с конфигурации</span><b>' + money(b.profit) + '</b></div><p>Себестоимость ' + money(b.cost) + '. Видит только собственник.</p></div>';
    } else {
      html += '<div class="est-margin locked"><span class="lock-note">Маржа и прибыль скрыты</span><p>Их видит только собственник. В смете для клиента и менеджера остаются цена и вилка.</p></div>';
    }
    if (owner) {
      html += '<div class="whatif"><h3>Что если</h3>';
      [discount, noOpt, add].forEach(function (s) {
        var delta = (s.margin - b.margin) * 100;
        var names = { discount: 'Дать скидку 5%', noOptions: 'Убрать все опции', add: 'Добавить террасу и тёплый пол' };
        html += '<div class="whatif-row' + (s.active ? '' : ' is-static') + '"><div class="whatif-name"><b>' + names[s.kind] + '</b><span>' + esc(s.note) + '</span></div>' +
          '<div class="whatif-nums"><b>' + money(s.price) + '</b><span>маржа ' + pct1(s.margin) + ' · ' + (Math.abs(delta) < 0.05 ? 'без изменений' : pp(delta)) + '</span></div></div>';
      });
      html += '</div>';
    } else {
      html += '<p class="panel-foot">Сценарии «что если» и маржа доступны только в роли «Собственник».</p>';
    }
    html += '<p class="est-demo-note">Цены демо · вымышленные · не являются офертой.</p>';
    return html;
  }
  function viewEstimate() {
    var e = state.estimate, E = D.estimate;
    var html = viewHead('Смета · конструктор', 'Смета на дом: выберите модель и опции',
      'Модель, фундамент, доставка и девять опций. Итог, вилка и демо-маржа пересчитываются сразу — без отправки и без сервера.');
    html += '<p class="demo-strip">Цены демо · вымышленные · не являются офертой и не отправляются клиенту.</p>';
    html += '<div class="est-layout"><form class="est-controls" id="est-form" novalidate onsubmit="return false">';
    html += '<fieldset class="est-group"><legend>Модель дома <span class="legend-note">4 варианта</span></legend><div class="choice-grid">';
    E.models.forEach(function (m) {
      html += '<label class="choice"><input type="radio" name="model" value="' + m.id + '"' + (e.model === m.id ? ' checked' : '') + '><span class="choice-body"><span class="choice-head"><b>' + esc(m.name) + '</b><span class="choice-price">' + money(m.price) + '</span></span><span class="choice-note">' + esc(m.note) + '</span></span></label>';
    });
    html += '</div></fieldset>';
    html += '<fieldset class="est-group"><legend>Фундамент <span class="legend-note">зависит от участка</span></legend><div class="choice-grid">';
    E.foundations.forEach(function (f) {
      html += '<label class="choice"><input type="radio" name="foundation" value="' + f.id + '"' + (e.foundation === f.id ? ' checked' : '') + '><span class="choice-body"><span class="choice-head"><b>' + esc(f.name) + '</b><span class="choice-price">' + money(f.price) + '</span></span><span class="choice-note">' + esc(f.note) + '</span></span></label>';
    });
    html += '</div></fieldset>';
    html += '<fieldset class="est-group"><legend>Опции <span class="legend-note">9 штук · отметьте нужные</span></legend><div class="choice-grid">';
    E.options.forEach(function (o) {
      var on = e.options.indexOf(o.id) !== -1;
      html += '<label class="choice choice-option"><input type="checkbox" name="option" value="' + o.id + '"' + (on ? ' checked' : '') + '><span class="choice-body"><span class="choice-head"><b>' + esc(o.name) + '</b><span class="choice-price">' + money(o.price) + '</span></span></span></label>';
    });
    html += '</div></fieldset>';
    html += '<fieldset class="est-group"><legend>Доставка</legend><div class="choice-grid">';
    html += '<label class="choice"><input type="radio" name="delivery" value="city"' + (e.delivery === 'city' ? ' checked' : '') + '><span class="choice-body"><span class="choice-head"><b>В черте МКАД</b><span class="choice-price">900 BYN</span></span><span class="choice-note">Фиксированная стоимость</span></span></label>';
    html += '<label class="choice"><input type="radio" name="delivery" value="suburb"' + (e.delivery === 'suburb' ? ' checked' : '') + '><span class="choice-body"><span class="choice-head"><b>За городом</b><span class="choice-price">900 + 2,40 BYN/км</span></span><span class="choice-note">Считаем от МКАД</span></span></label>';
    html += '</div><label class="km-field" for="est-km"><span>Километров от МКАД</span><input type="number" id="est-km" min="0" max="300" step="1" inputmode="numeric" value="' + esc(e.km === '' || e.km === null || e.km === undefined ? '0' : e.km) + '"></label></fieldset>';
    html += '</form><aside class="panel est-summary" id="est-summary" aria-live="polite">' + estimateSummaryHtml() + '</aside></div>';
    return html;
  }
  function refreshEstimate() {
    var box = document.getElementById('est-summary');
    if (box) box.innerHTML = estimateSummaryHtml();
  }

  /* ---------- отчёт ---------- */
  function viewReport() {
    var t = totals(), owner = state.role === 'owner';
    var lost = lostItems(t);
    var html = viewHead('Отчёт собственника', 'Недельная сводка: ' + META.week,
      'Один экран для встречи по итогам недели. Кнопка «Печать» откроет системный диалог — на бумагу попадёт только отчёт.',
      '<button type="button" class="btn" data-action="print-report">Печать отчёта</button>');
    html += '<article class="report-paper" id="report-paper">';
    html += '<header class="report-head"><div><p class="report-brand">Синапс · ИИ-отдел продаж</p><h2>Отчёт по продажам</h2><p>' + esc(META.company) + ' (вымышленная компания) · ' + esc(META.week) + '</p></div><span class="demo-badge">' + esc(META.badge) + '</span></header>';
    html += '<section class="report-kpis">' +
      '<div><span>План</span><b>' + money(t.plan) + '</b></div><div><span>Факт</span><b>' + money(t.fact) + '</b><i>' + pct(t.planPct) + ' плана</i></div>' +
      '<div><span>Оплачено</span><b>' + money(t.paid) + '</b><i>' + pct(t.paid / t.fact) + ' факта</i></div><div><span>Средний чек</span><b>' + money(t.avgCheck) + '</b><i>' + t.deals + ' ' + dealsWord(t.deals) + '</i></div>' +
      (owner ? '<div><span>Маржа</span><b>' + pct1(t.margin) + '</b><i>демо</i></div>' : '') +
      '<div><span>Конверсия</span><b>' + pct(t.conv) + '</b><i>звонок → договор</i></div>' +
      '<div><span>Первый ответ</span><b>' + D.response.avgSec + ' сек</b><i>цель ≤ ' + D.response.targetSec + ' сек</i></div>' +
      '<div><span>Балл звонка</span><b>' + Math.round(t.avgScore) + ' / 100</b><i>' + t.calls + ' ' + callsWord(t.calls) + '</i></div></section>';
    html += '<section class="report-section"><h3>Воронка недели</h3><div class="table-wrap"><table class="report-table"><thead><tr><th>Этап</th><th>Количество</th><th>Конверсия от предыдущего</th></tr></thead><tbody>' +
      D.funnel.map(function (f, i) {
        var prev = i === 0 ? null : D.funnel[i - 1].count;
        return '<tr><td>' + esc(f.stage) + '</td><td>' + f.count + '</td><td>' + (prev ? pct(f.count / prev) : '—') + '</td></tr>';
      }).join('') + '</tbody></table></div></section>';
    html += '<div class="report-two"><section class="report-section"><h3>Топ-3 причин отказа</h3><ul class="report-list">' +
      D.reasons.slice(0, 3).map(function (r) { return '<li><b>' + esc(r.reason) + '</b> — ' + r.count + ' (' + pct(r.count / D.reasonsBase) + '). ' + esc(r.comment) + '.</li>'; }).join('') +
      '</ul><p class="report-note">База: ' + D.reasonsBase + ' отказов после сметы, причина со слов менеджера.</p></section>';
    html += '<section class="report-section"><h3>Где теряем деньги</h3><ul class="report-list">' +
      lost.map(function (it) { return '<li><b>' + esc(it.title) + ' — ≈ ' + money(it.amount) + '.</b> ' + esc(it.text) + '</li>'; }).join('') +
      '</ul><p class="report-note">Оценка упущенного потенциала за неделю: ≈ ' + money(lostTotal(t)) + '. Не прогноз.</p></section></div>';
    html += '<section class="report-section"><h3>Команда</h3><p class="table-hint">Таблица прокручивается вбок →</p><div class="table-wrap"><table class="report-table report-team"><thead><tr><th>Менеджер</th><th>Звонки</th><th>Балл</th><th>Договоры</th><th>Факт, BYN</th><th>План, %</th><th>Слабое место</th></tr></thead><tbody>' +
      D.managers.map(function (m) {
        return '<tr><td><b>' + esc(m.name) + '</b></td><td>' + m.calls + '</td><td>' + m.score + '</td><td>' + m.deals + '</td><td>' + fmt(m.fact) + '</td><td>' + pct(m.fact / m.plan) + '</td><td>' + esc(m.weakShort) + '</td></tr>';
      }).join('') + '</tbody></table></div></section>';
    html += '<section class="report-section"><h3>Главное за неделю</h3><ul class="report-list">' + D.report.summary.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul></section>';
    html += '<section class="report-section"><h3>Что делаем на следующей неделе</h3><ol class="report-list report-actions">' + D.report.actions.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol></section>';
    html += '<section class="report-decision"><h3>Решение собственника</h3><p>' + esc(D.report.decision) + '</p></section>';
    html += '<footer class="report-foot">Демо-данные. Документ не является отчётом реальной компании и не содержит персональных данных.</footer>';
    html += '</article>';
    return html;
  }

  /* ---------- настройки ---------- */
  function viewSettings() {
    var html = viewHead('Настройки · интеграции', 'Четыре подключения, которые здесь не подключены',
      'Прототип показывает, какие источники данных будут использоваться. Плашки и поля — заглушки: они ничего не отправляют и не сохраняют.');
    html += '<div class="integration-grid">';
    D.integrations.forEach(function (it) {
      html += '<section class="panel integration-card" data-integration="' + it.id + '"><div class="int-head"><h2>' + esc(it.title) + '</h2><span class="status-chip">' + esc(it.status) + '</span></div>' +
        '<p class="int-note">' + esc(it.note) + '</p><div class="field"><label for="int-' + it.id + '">' + esc(it.field) + '</label><input id="int-' + it.id + '" type="text" placeholder="' + esc(it.placeholder) + '" autocomplete="off"></div>' +
        '<button type="button" class="btn ghost btn-sm" data-action="save-integration">Сохранить</button><p class="int-msg" data-msg hidden>Демо: настройка не сохранена и никуда не отправлена.</p></section>';
    });
    html += '</div><p class="panel-foot">В рабочем кабинете здесь появятся реальные подключения Битрикс24, телефонии, 1С и сайта-калькулятора. В демо обмена данными нет.</p>';
    return html;
  }

  /* ---------- обработчики ---------- */
  function closeMenu() {
    if (sidebarEl) sidebarEl.classList.remove('open');
    if (backdropEl) backdropEl.classList.remove('on');
    var btn = document.querySelector('.menu-btn');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('menu-open');
  }
  function openMenu() {
    sidebarEl.classList.add('open');
    backdropEl.classList.add('on');
    document.body.classList.add('menu-open');
    var btn = document.querySelector('.menu-btn');
    if (btn) btn.setAttribute('aria-expanded', 'true');
  }
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    toastEl.classList.add('is-on');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); toastEl.hidden = true; }, 3000);
  }

  document.addEventListener('click', function (e) {
    var skip = e.target.closest ? e.target.closest('[data-skip]') : null;
    if (skip) {
      e.preventDefault();
      var target = document.querySelector('#app:not([hidden]) #app-main') || document.getElementById('main');
      if (target) target.focus();
      return;
    }
    var link = e.target.closest ? e.target.closest('a.side-link') : null;
    if (link) closeMenu();
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var action = t.getAttribute('data-action');
    if (action === 'landing-role') {
      state.landingRole = t.getAttribute('data-landing-role'); save(); applyLandingRole(); return;
    }
    if (action === 'open-app') {
      var role = t.getAttribute('data-role') || state.landingRole || 'owner';
      state.role = ROLES[role] ? role : 'owner'; save(); syncRoleButtons();
      if (location.hash === '#/app/dashboard') { handleRoute(); } else location.hash = '#/app/dashboard';
      return;
    }
    if (action === 'set-role') { setRole(t.getAttribute('data-role')); return; }
    if (action === 'open-manager-cabinet') {
      var omid = t.getAttribute('data-id');
      if (!mgr(omid)) return;
      state.role = 'manager'; state.managerId = omid;
      state.paymentFilter = 'all'; state.reminderDraftDeal = null; state.filterManager = 'all'; state.filterScore = 'all';
      save(); syncRoleButtons();
      if (location.hash === '#/app/dashboard') { renderSidebar('dashboard'); renderView('dashboard', null); window.scrollTo(0, 0); }
      else location.hash = '#/app/dashboard';
      return;
    }
    if (action === 'toggle-menu') { if (sidebarEl.classList.contains('open')) closeMenu(); else openMenu(); return; }
    if (action === 'close-menu') { closeMenu(); return; }
    if (action === 'reset-filters') { state.filterManager = 'all'; state.filterScore = 'all'; rerender(); return; }
    if (action === 'pay-filter') { state.paymentFilter = t.getAttribute('data-filter'); rerender(); return; }
    if (action === 'remind') {
      state.reminderDraftDeal = t.getAttribute('data-deal');
      rerender();
      var previewEl = document.getElementById('remind-preview');
      if (previewEl && previewEl.scrollIntoView) previewEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (action === 'close-remind') { state.reminderDraftDeal = null; rerender(); return; }
    if (action === 'toggle-play') { var c = callById(t.getAttribute('data-call')); if (c) togglePlayer(c); return; }
    if (action === 'rate-select') { state.ratingId = t.getAttribute('data-id'); save(); rerender(); return; }
    if (action === 'show-manager-calls') {
      state.filterManager = t.getAttribute('data-id'); state.filterScore = 'all';
      if (location.hash === '#/app/calls') rerender(); else location.hash = '#/app/calls';
      return;
    }
    if (action === 'toggle-lesson') {
      var id = t.getAttribute('data-id');
      var lessonList = progress().lessonsDone;
      var idx = lessonList.indexOf(id);
      if (idx === -1) lessonList.push(id); else lessonList.splice(idx, 1);
      save(); rerender(); return;
    }
    if (action === 'trainer-objection') { progress().trainer.current = t.getAttribute('data-id'); rerender(); return; }
    if (action === 'trainer-answer') { progress().trainer.answers[progress().trainer.current] = t.getAttribute('data-id'); save(); rerender(); return; }
    if (action === 'trainer-reset') { progress().trainer.answers[progress().trainer.current] = null; save(); rerender(); return; }
    if (action === 'reset-checklist') { progress().checklist = {}; save(); rerender(); return; }
    if (action === 'print-report') { window.print(); return; }
    if (action === 'save-integration') {
      var card = t.closest('.integration-card');
      var msg = card ? card.querySelector('[data-msg]') : null;
      if (msg) msg.hidden = false;
      return;
    }
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.id === 'filter-manager') { state.filterManager = t.value; rerender(); return; }
    if (t.id === 'filter-score') { state.filterScore = t.value; rerender(); return; }
    if (t.id === 'view-manager') {
      if (!mgr(t.value)) return;
      state.managerId = t.value; state.paymentFilter = 'all'; state.reminderDraftDeal = null; state.filterManager = 'all'; state.filterScore = 'all'; save();
      syncRoleButtons();
      var vr = parseRoute();
      if (vr.kind === 'app') {
        if (vr.param && (vr.view === 'calls' || vr.view === 'deals')) { vr.param = null; history.replaceState(null, '', '#/app/' + vr.view); }
        renderSidebar(vr.view); renderView(vr.view, vr.param); window.scrollTo(0, 0);
      }
      return;
    }
    if (!t.closest) return;
    if (t.closest('#est-form')) {
      if (t.name === 'model') { state.estimate.model = t.value; save(); refreshEstimate(); }
      else if (t.name === 'foundation') { state.estimate.foundation = t.value; save(); refreshEstimate(); }
      else if (t.name === 'option') {
        var i = state.estimate.options.indexOf(t.value);
        if (t.checked && i === -1) state.estimate.options.push(t.value);
        if (!t.checked && i !== -1) state.estimate.options.splice(i, 1);
        save(); refreshEstimate();
      } else if (t.name === 'delivery') { state.estimate.delivery = t.value; save(); refreshEstimate(); }
      else if (t.id === 'est-km') { state.estimate.km = t.value === '' ? '' : Math.max(0, Math.min(300, Number(t.value) || 0)); save(); refreshEstimate(); }
      return;
    }
    if (t.matches && t.matches('input[data-checklist]')) {
      progress().checklist[t.getAttribute('data-checklist')] = t.checked;
      save();
      var cnt = document.getElementById('check-count');
      if (cnt) cnt.textContent = checkedCount() + ' из ' + D.checklist.length;
      return;
    }
  });

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'est-km') {
      state.estimate.km = t.value === '' ? '' : Math.max(0, Math.min(300, Number(t.value) || 0));
      refreshEstimate();
      return;
    }
  });

  document.addEventListener('toggle', function (e) {
    var d = e.target;
    if (d && d.matches && d.matches('details.lesson')) {
      if (d.open) state.openLesson = d.getAttribute('data-lesson');
      else if (state.openLesson === d.getAttribute('data-lesson')) state.openLesson = null;
    }
  }, true);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (sidebarEl.classList.contains('open')) closeMenu(); }
  });

  /* ---------- обложка: появление секций и слоган ---------- */
  function initLanding() {
    var els = document.querySelectorAll('.reveal');
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) { entry.target.classList.add('in'); io.unobserve(entry.target); }
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
      Array.prototype.forEach.call(els, function (el) { io.observe(el); });
    } else {
      Array.prototype.forEach.call(els, function (el) { el.classList.add('in'); });
    }
    var tag = document.getElementById('tagline');
    if (!tag) return;
    var text = tag.getAttribute('data-text') || tag.textContent || '';
    tag.textContent = '';
    var words = text.split(' ');
    var spans = words.map(function (word, i) {
      var s = document.createElement('span');
      s.className = 'w';
      s.textContent = word;
      tag.appendChild(s);
      if (i < words.length - 1) tag.appendChild(document.createTextNode(' '));
      return s;
    });
    if ('IntersectionObserver' in window) {
      var tio = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          spans.forEach(function (s, i) { setTimeout(function () { s.classList.add('on'); }, i * 70); });
          tio.disconnect();
        });
      }, { threshold: 0.35 });
      tio.observe(tag);
    } else {
      spans.forEach(function (s) { s.classList.add('on'); });
    }
  }

  /* ---------- старт ---------- */
  function init() {
    loadSaved();
    syncRoleButtons();
    applyLandingRole();
    initLanding();
    handleRoute();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
