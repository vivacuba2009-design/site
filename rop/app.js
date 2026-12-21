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
    manager: 'Видит только свои звонки и сделки. Без рейтинга, отчёта и настроек.'
  };
  var RISK = { low: 'Низкий', mid: 'Средний', high: 'Высокий' };
  var STAGE_STATUS = { ok: 'отработан', weak: 'слабо', skip: 'пропущен' };
  var MGR_ROLE = 'm4'; /* роль «Менеджер» = Денис Крук (демо) */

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
    player: { id: null, pos: 0, playing: false }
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
      var chosen = state.trainer.answers[o.id];
      if (chosen) { var opt = o.options.filter(function (x) { return x.id === chosen; })[0]; if (opt && opt.verdict === 'best') count += 1; }
    });
    return count;
  }
  function checkedCount() { return Object.keys(state.checklist).filter(function (k) { return state.checklist[k]; }).length; }

  /* ---------- сохранение (только localStorage браузера) ---------- */
  function save() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({
        role: state.role, landingRole: state.landingRole, lessonsDone: state.lessonsDone,
        checklist: state.checklist, trainer: state.trainer, estimate: state.estimate, ratingId: state.ratingId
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
      { id: 'report', label: 'Отчёт', roles: ['owner', 'rop'] },
      { id: 'settings', label: 'Настройки', roles: ['owner', 'rop'] }
    ] }
  ];
  var VIEWS = {
    dashboard: viewDashboard, calls: viewCalls, rating: viewRating, training: viewTraining,
    scripts: viewScripts, deals: viewDeals, estimate: viewEstimate, report: viewReport, settings: viewSettings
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
        if (!c || (state.role === 'manager' && c.managerId !== MGR_ROLE)) { history.replaceState(null, '', '#/app/calls'); showApp('calls', null); return; }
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
        html += '<a class="side-link' + (active ? ' is-active' : '') + '" href="#/app/' + it.id + '"' + (active ? ' aria-current="page"' : '') + '>' + esc(label) + '</a>';
      });
    });
    html += '</nav>';
    html += '<div class="side-role"><p class="side-role-name">Роль: ' + esc(ROLES[state.role]) + '</p><p class="side-role-note">' + esc(ROLE_NOTE[state.role]) + '</p></div>';
    html += '<a class="side-back" href="#/cover">← На обложку</a>';
    sidebarEl.innerHTML = html;
  }
  function renderView(view, param) {
    view = view || 'dashboard';
    var html = '';
    if (view === 'calls' && param) html = viewCall(param);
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
    state.role = role; save();
    syncRoleButtons();
    var r = parseRoute();
    if (r.kind !== 'app') return;
    var nav = findNav(r.view);
    var allowed = nav && nav.roles.indexOf(role) !== -1;
    if (allowed && r.view === 'calls' && r.param) {
      var c = callById(r.param);
      if (!c || (role === 'manager' && c.managerId !== MGR_ROLE)) allowed = false;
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
    var m = mgr(MGR_ROLE);
    var myCalls = D.calls.filter(function (c) { return c.managerId === MGR_ROLE; });
    var myDeals = D.deals.filter(function (d) { return d.managerId === MGR_ROLE; });
    var html = viewHead('Личный дашборд · ' + m.name, 'План на неделю выполнен на ' + pct(m.fact / m.plan) + '. Начните с квалификации',
      'Вы видите только свои звонки и сделки. Балл, план обучения и следующий шаг — ниже. Роль «Менеджер» в демо — это Денис Крук.');
    var kpis = [
      { label: 'Личный план недели', value: money(m.plan), note: META.week },
      { label: 'Факт', value: money(m.fact), note: pct(m.fact / m.plan) + ' плана · ' + m.deals + ' ' + dealsWord(m.deals), accent: true },
      { label: 'Звонков в разборе', value: String(m.calls), note: pct(m.calls / t.calls) + ' всех звонков команды' },
      { label: 'Средний балл звонка', value: m.score + ' / 100', note: 'место в рейтинге: 4 из 4' },
      { label: 'Конверсия в договор', value: pct(m.deals / m.calls), note: m.deals + ' ' + dealsWord(m.deals) + ' из ' + m.calls + ' ' + callsWord(m.calls) },
      { label: 'Сильных ответов в тренажёре', value: strongAnswers() + ' из 2', note: 'обучение · прогресс в браузере' }
    ];
    html += '<div class="kpi-grid kpi-grid-3">' + kpis.map(kpiCard).join('') + '</div>';
    html += '<div class="dash-grid"><section class="panel"><div class="panel-head"><h2>Слабое место недели</h2><span class="panel-sub">по разбору звонков</span></div>' +
      '<p class="weak-lead">' + esc(m.weak) + '</p><p class="panel-foot">Квалификация пропущена в ' + m.qualSkipped + ' из ' + m.calls + ' звонков. Урок «Пять этапов звонка» — обязательный, дальше парные звонки с Ириной.</p>' +
      '<div class="mgr-actions"><a class="btn btn-sm" href="#/app/training">Открыть обучение</a><a class="btn ghost btn-sm" href="#/app/calls/' + myCalls[1].id + '">Послушать свой звонок</a></div></section>' +
      '<section class="panel"><div class="panel-head"><h2>Мой план обучения</h2><span class="panel-sub">составлен РОПом</span></div><ol class="action-list">' + m.training.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol></section></div>';
    html += '<div class="dash-grid"><section class="panel"><div class="panel-head"><h2>Мои звонки</h2><span class="panel-sub">' + myCalls.length + ' ' + callsWord(myCalls.length) + ' за неделю</span></div><div class="call-list call-list-compact">' +
      myCalls.map(function (c) { return callRow(c); }).join('') + '</div></section>' +
      '<section class="panel"><div class="panel-head"><h2>Мои сделки</h2><span class="panel-sub">' + myDeals.length + ' карточки · ' + money(myDeals.reduce(function (s, d) { return s + d.amount; }, 0)) + '</span></div><div class="mini-deals">' +
      myDeals.map(function (d) { return '<div class="mini-deal"><div><b>' + esc(d.title) + '</b><span>' + esc(d.client) + ' · ' + esc(d.nextStep) + '</span></div><span class="risk-chip risk-' + d.risk + '"><i></i>' + RISK[d.risk] + ' риск</span></div>'; }).join('') +
      '</div><div class="mgr-actions"><a class="btn ghost btn-sm" href="#/app/deals">Открыть мои сделки</a></div></section></div>';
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
    var list = D.calls.filter(function (c) { return state.role !== 'manager' || c.managerId === MGR_ROLE; });
    if (state.filterManager !== 'all') list = list.filter(function (c) { return c.managerId === state.filterManager; });
    if (state.filterScore === 'high') list = list.filter(function (c) { return c.score >= 80; });
    else if (state.filterScore === 'mid') list = list.filter(function (c) { return c.score >= 65 && c.score < 80; });
    else if (state.filterScore === 'low') list = list.filter(function (c) { return c.score < 65; });
    return list;
  }
  function viewCalls() {
    var total = D.calls.filter(function (c) { return state.role !== 'manager' || c.managerId === MGR_ROLE; });
    var list = visibleCalls();
    var title = state.role === 'manager' ? 'Мои звонки: ' + total.length + ' ' + callsWord(total.length) : 'Звонки: ' + total.length + ' ' + callsWord(total.length) + ' с разбором';
    var lead = 'Оценка 0–100, этапы разговора, что хорошо и что исправить. Нажмите на звонок, чтобы открыть разбор.';
    lead += state.role === 'manager' ? ' В демо — 2 ваших звонка из 22 за неделю; в роли менеджера видны только ваши звонки.' : ' В демо — 8 звонков из 116 за неделю.';
    var html = viewHead('Звонки и разбор', title, lead);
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
    if (state.role === 'manager' && c.managerId !== MGR_ROLE) return '<div class="empty"><b>Это чужой звонок</b><p>В роли менеджера видны только ваши звонки.</p><a class="btn ghost btn-sm" href="#/app/calls">Мои звонки</a></div>';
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
      '<div class="mgr-actions"><button type="button" class="btn ghost btn-sm" data-action="show-manager-calls" data-id="' + sel.id + '">Открыть звонки менеджера →</button><a class="btn ghost btn-sm" href="#/app/training">Обучение</a></div>' +
      '</section>';
    return html;
  }

  /* ---------- обучение ---------- */
  function viewTraining() {
    var done = state.lessonsDone.length;
    var strong = strongAnswers();
    var html = viewHead('Обучение', 'Уроки по слабым местам и тренажёр возражений',
      'Четыре коротких урока на примерах звонков «ДомСтроя» и тренажёр «Дорого» / «Подумаю». Прогресс хранится в браузере — это демо.');
    html += '<div class="trainer-progress"><div class="tp-item"><p class="tp-label">Уроки</p><p class="tp-value">' + done + ' из ' + D.lessons.length + '</p><div class="tp-track"><span style="width:' + (done / D.lessons.length * 100) + '%"></span></div></div>' +
      '<div class="tp-item"><p class="tp-label">Тренажёр: сильные ответы</p><p class="tp-value">' + strong + ' из ' + D.trainer.objections.length + '</p><div class="tp-track"><span style="width:' + (strong / D.trainer.objections.length * 100) + '%"></span></div></div></div>';
    html += '<section class="panel"><div class="panel-head"><h2>Уроки и кейсы</h2><span class="panel-sub">' + D.lessons.length + ' урока · 22 минуты · по желанию</span></div><div class="lessons">';
    D.lessons.forEach(function (l) {
      var isDone = state.lessonsDone.indexOf(l.id) !== -1;
      var open = state.openLesson === l.id;
      html += '<details class="lesson" data-lesson="' + l.id + '"' + (open ? ' open' : '') + '><summary><span class="lesson-tag">' + esc(l.tag) + '</span><span class="lesson-title">' + esc(l.title) + '</span><span class="lesson-meta">' + esc(l.duration) + (isDone ? ' · пройден' : '') + '</span></summary>' +
        '<div class="lesson-body"><p class="lesson-summary">' + esc(l.summary) + '</p><ul class="dot-list">' + l.points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' +
        '<p class="lesson-task"><b>Задание.</b> ' + esc(l.task) + '</p>' +
        '<button type="button" class="btn ' + (isDone ? 'ghost' : '') + ' btn-sm" data-action="toggle-lesson" data-id="' + l.id + '">' + (isDone ? 'Пройден · отменить отметку' : 'Отметить пройденным') + '</button></div></details>';
    });
    html += '</div></section>';
    var cur = state.trainer.current;
    var obj = D.trainer.objections.filter(function (o) { return o.id === cur; })[0] || D.trainer.objections[0];
    var answer = state.trainer.answers[obj.id];
    html += '<section class="panel trainer"><div class="panel-head"><h2>Тренажёр возражений</h2><span class="panel-sub">выберите ответ — покажем разбор</span></div>';
    html += '<div class="trainer-tabs" role="group" aria-label="Возражение">' + D.trainer.objections.map(function (o) {
      var a = state.trainer.answers[o.id];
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
      html += '<label class="check-item"><input type="checkbox" data-checklist="' + i + '"' + (state.checklist[i] ? ' checked' : '') + '><span>' + esc(item) + '</span></label>';
    });
    html += '</div><button type="button" class="btn ghost btn-sm" data-action="reset-checklist">Сбросить отметки</button></aside></div>';
    return html;
  }

  /* ---------- сделки ---------- */
  function viewDeals() {
    var isMgr = state.role === 'manager';
    var list = D.deals.filter(function (d) { return !isMgr || d.managerId === MGR_ROLE; });
    var total = list.reduce(function (s, d) { return s + d.amount; }, 0);
    var title = isMgr ? 'Мои сделки: ' + list.length + ' карточки на ' + money(total) : 'Канбан: от новой заявки до оплаты';
    var lead = (isMgr ? 'Только ваши сделки. ' : 'Пайплайн на ' + META.prepared + ': ') + list.length + ' ' + plural(list.length, 'сделка', 'сделки', 'сделок') + ' на ' + money(total) + '. Пять этапов, у каждой карточки — сумма, менеджер, следующий шаг и риск.';
    var html = viewHead('Сделки · CRM-лайт', title, lead);
    html += '<div class="board-scroll"><div class="board">';
    D.dealStages.forEach(function (st) {
      var cards = list.filter(function (d) { return d.stage === st.id; });
      var sum = cards.reduce(function (s, d) { return s + d.amount; }, 0);
      html += '<div class="board-col"><div class="board-col-head"><h2>' + esc(st.label) + '</h2><span>' + cards.length + ' · ' + fmt(sum) + ' BYN</span></div><div class="board-cards">';
      cards.forEach(function (d) {
        var m = mgr(d.managerId);
        html += '<article class="deal-card risk-' + d.risk + '"><div class="deal-top"><span class="deal-id">' + d.id + '</span><span class="risk-chip"><i></i>' + RISK[d.risk] + '</span></div>' +
          '<h3>' + esc(d.title) + '</h3><p class="deal-client">' + esc(d.client) + '</p><p class="deal-amount">' + money(d.amount) + '</p>' +
          '<p class="deal-mgr">' + esc(m.name) + '</p>' +
          '<p class="deal-next"><span>Следующий шаг</span>' + esc(d.nextStep) + '</p>' +
          '<p class="deal-risk">' + esc(d.riskNote) + '</p></article>';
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
    if (action === 'toggle-menu') { if (sidebarEl.classList.contains('open')) closeMenu(); else openMenu(); return; }
    if (action === 'close-menu') { closeMenu(); return; }
    if (action === 'reset-filters') { state.filterManager = 'all'; state.filterScore = 'all'; rerender(); return; }
    if (action === 'toggle-play') { var c = callById(t.getAttribute('data-call')); if (c) togglePlayer(c); return; }
    if (action === 'rate-select') { state.ratingId = t.getAttribute('data-id'); save(); rerender(); return; }
    if (action === 'show-manager-calls') {
      state.filterManager = t.getAttribute('data-id'); state.filterScore = 'all';
      if (location.hash === '#/app/calls') rerender(); else location.hash = '#/app/calls';
      return;
    }
    if (action === 'toggle-lesson') {
      var id = t.getAttribute('data-id');
      var idx = state.lessonsDone.indexOf(id);
      if (idx === -1) state.lessonsDone.push(id); else state.lessonsDone.splice(idx, 1);
      save(); rerender(); return;
    }
    if (action === 'trainer-objection') { state.trainer.current = t.getAttribute('data-id'); rerender(); return; }
    if (action === 'trainer-answer') { state.trainer.answers[state.trainer.current] = t.getAttribute('data-id'); save(); rerender(); return; }
    if (action === 'trainer-reset') { state.trainer.answers[state.trainer.current] = null; save(); rerender(); return; }
    if (action === 'reset-checklist') { state.checklist = {}; save(); rerender(); return; }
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
      state.checklist[t.getAttribute('data-checklist')] = t.checked;
      save();
      var cnt = document.getElementById('check-count');
      if (cnt) cnt.textContent = checkedCount() + ' из ' + D.checklist.length;
      return;
    }
    if (t.id === 'lead-file') {
      var nameEl = document.getElementById('lead-file-name');
      if (nameEl) nameEl.textContent = t.files && t.files[0] ? 'Выбран файл: ' + t.files[0].name + ' (не загружается)' : '';
    }
  });

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'est-km') {
      state.estimate.km = t.value === '' ? '' : Math.max(0, Math.min(300, Number(t.value) || 0));
      refreshEstimate();
      return;
    }
    if (t.closest && t.closest('#lead-form')) {
      var field = t.closest('.field');
      if (field) {
        field.classList.remove('has-error');
        var err = field.querySelector('.field-err');
        if (err) err.textContent = '';
      }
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

  document.addEventListener('submit', function (e) {
    if (e.target && e.target.id === 'lead-form') { e.preventDefault(); handleLeadSubmit(e.target); }
  });

  /* ---------- форма «Разобрать мой звонок» (демо) ---------- */
  function setFieldError(field, errEl, msg) {
    if (!field) return;
    field.classList.toggle('has-error', !!msg);
    if (errEl) errEl.textContent = msg || '';
  }
  function handleLeadSubmit(form) {
    var nameEl = document.getElementById('lead-name');
    var contactEl = document.getElementById('lead-contact');
    var linkEl = document.getElementById('lead-link');
    var fileEl = document.getElementById('lead-file');
    var name = (nameEl.value || '').trim();
    var contact = (contactEl.value || '').trim();
    var link = (linkEl.value || '').trim();
    var fileName = fileEl.files && fileEl.files[0] ? fileEl.files[0].name : '';
    var errors = {};
    if (name.length < 2) errors.name = 'Укажите имя — хотя бы две буквы.';
    var contactOk = /^[+\d][\d\s()\-]{6,}$/.test(contact) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) || /^@?[a-zA-Z0-9_]{4,}$/.test(contact);
    if (!contactOk) errors.contact = 'Укажите телефон, e-mail или @username в Telegram.';
    if (link && !/^https?:\/\/\S+$/i.test(link)) errors.link = 'Ссылка должна начинаться с http:// или https://';
    setFieldError(nameEl.closest('.field'), document.getElementById('lead-name-err'), errors.name);
    setFieldError(contactEl.closest('.field'), document.getElementById('lead-contact-err'), errors.contact);
    setFieldError(linkEl.closest('.field'), document.getElementById('lead-link-err'), errors.link);
    var result = document.getElementById('lead-result');
    if (Object.keys(errors).length) {
      if (result) { result.hidden = true; result.innerHTML = ''; }
      var first = errors.name ? nameEl : errors.contact ? contactEl : linkEl;
      if (first && first.focus) first.focus();
      return;
    }
    var lines = ['Имя: ' + name, 'Контакт: ' + contact, 'Ссылка на запись: ' + (link || 'не указана'), 'Файл: ' + (fileName || 'не указан')];
    var subject = 'Заявка с демо-страницы «ИИ-отдел продаж»';
    var mailto = 'mailto:' + META.mail + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(lines.join('\n') + '\n\nЭто демо-страница synaps.bond.');
    result.innerHTML = '<div class="lead-result-inner"><p class="eyebrow">Черновик готов</p><h3>Демо: заявка не отправлена</h3>' +
      '<p>Поля проверены, но ничего не ушло и не сохранилось. Чтобы отправить по-настоящему, напишите в Telegram или откройте письмо — его отправите вы сами.</p>' +
      '<ul class="lead-summary">' + lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' +
      '<div class="lead-result-actions"><a class="btn" href="' + esc(META.tg) + '" target="_blank" rel="noopener">Написать в Telegram</a>' +
      '<a class="btn ghost" href="' + esc(mailto) + '">Открыть письмо с заявкой</a></div>' +
      '<p class="lead-result-note">Telegram откроется в новой вкладке. Письмо откроется в вашем почтовом клиенте и само не отправится. Данные из формы никуда не передаются.</p></div>';
    result.hidden = false;
    if (result.scrollIntoView) result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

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
