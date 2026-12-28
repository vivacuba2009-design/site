/* Синапс · «Проектный контур» — демо-логика. Только статика и клиентские расчёты. */
(function () {
  'use strict';

  var D = window.DEMO_DATA;
  var META = D.meta;
  var LS_KEY = 'synaps-pm-demo-v1';
  var ROLES = { owner: 'Собственник', pm: 'Руководитель проекта', manager: 'Менеджер' };
  var STAGE_LABEL = {};
  D.stages.forEach(function (s) { STAGE_LABEL[s.id] = s.label; });
  var RISK = { low: 'Низкий', mid: 'Средний', high: 'Высокий' };
  var TASK_STATUS = { todo: 'К выполнению', doing: 'В работе', done: 'Готово' };
  var TASK_PRIORITY = { high: 'Высокий', mid: 'Средний', low: 'Низкий' };
  var DOC_STATUS = { signed: 'Подписан', review: 'На согласовании', draft: 'Черновик', overdue: 'Просрочен' };
  var TENDER_STATUS = { preparing: 'Готовим заявку', submitted: 'Подана', won: 'Выигран', lost: 'Проигран' };
  var PARTY_TYPE = { client: 'Клиент', supplier: 'Поставщик', contractor: 'Подрядчик' };
  var CAL_TYPE = { milestone: 'Веха', task: 'Задача', payment: 'Платёж', meeting: 'Встреча' };
  var MONTHS = { '2026-12': 'Декабрь 2026', '2027-01': 'Январь 2027' };
  var WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

  var state = {
    role: 'owner',
    landingRole: 'owner',
    projectStage: 'all',
    projectSearch: '',
    projectPm: 'all',
    taskFilter: 'all',
    taskProject: 'all',
    taskAssignee: 'all',
    invoiceFilter: 'all',
    invoiceProject: 'all',
    docFilter: 'all',
    docProject: 'all',
    tenderFilter: 'all',
    partyFilter: 'all',
    calendarMonth: '2026-12',
    calendarType: 'all',
    calendarDay: null
  };

  var coverEl = document.getElementById('cover');
  var appEl = document.getElementById('app');
  var mainEl = document.getElementById('app-main');
  var sidebarEl = document.getElementById('sidebar');
  var backdropEl = document.getElementById('backdrop');
  var toastEl = document.getElementById('toast');
  var toastTimer = null;

  /* ---------- утилиты ---------- */
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  function money(n) { return fmt(n) + ' BYN'; }
  function pct(x) { return (Math.max(0, Number(x) || 0) * 100).toFixed(1).replace('.', ',') + '%'; }
  function plural(n, one, few, many) {
    var n10 = n % 10, n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return few;
    return many;
  }
  function dayWord(n) { return plural(n, 'день', 'дня', 'дней'); }
  function projWord(n) { return plural(n, 'проект', 'проекта', 'проектов'); }
  function taskWord(n) { return plural(n, 'задача', 'задачи', 'задач'); }
  function dateWord(n) { return plural(n, 'счёт', 'счёта', 'счетов'); }
  function isoDay(s) { var p = s.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function daysBetween(a, b) { return Math.round((isoDay(b) - isoDay(a)) / 86400000); }
  function isoAddDays(iso, days) {
    var d = new Date(isoDay(iso) + days * 86400000);
    return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
  }
  function fmtDate(iso) { var p = iso.split('-'); return p[2] + '.' + p[1] + '.' + p[0]; }
  function fmtDateShort(iso) { var p = iso.split('-'); return p[2] + '.' + p[1]; }
  function daysTo(iso) { return daysBetween(META.today, iso); }
  function project(id) { for (var i = 0; i < D.projects.length; i++) if (D.projects[i].id === id) return D.projects[i]; return null; }
  function client(id) { for (var i = 0; i < D.counterparties.length; i++) if (D.counterparties[i].id === id) return D.counterparties[i]; return null; }
  function person(id) { for (var i = 0; i < D.team.length; i++) if (D.team[i].id === id) return D.team[i]; return null; }
  function stageLabel(id) { return STAGE_LABEL[id] || id; }
  function personIdByName(name) { for (var i = 0; i < D.team.length; i++) if (D.team[i].name === name) return D.team[i].id; return null; }
  function pmId() { return personIdByName(D.roles.pm.name); }
  function managerId() { return personIdByName(D.roles.manager.name); }
  function canSeeMoney() { return state.role === 'owner' || state.role === 'pm'; }
  function canSeeMargin() { return state.role === 'owner'; }
  function viewHead(eyebrow, title, lead, actions) {
    return '<div class="view-head"><div class="view-head-copy"><p class="eyebrow">' + esc(eyebrow) + '</p><h1>' + title + '</h1>' +
      (lead ? '<p class="lead">' + lead + '</p>' : '') + '</div>' + (actions ? '<div class="view-actions">' + actions + '</div>' : '') + '</div>';
  }
  function kpiCard(k) {
    return '<div class="kpi pm-kpi' + (k.accent ? ' kpi-accent' : '') + '"><p class="kpi-label">' + esc(k.label) + '</p><p class="kpi-value">' + k.value + '</p><p class="kpi-note">' + k.note + '</p></div>';
  }
  function chip(label, cls) { return '<span class="pm-chip ' + (cls || '') + '">' + esc(label) + '</span>'; }
  function riskChip(risk) { return chip(RISK[risk] + ' риск', risk === 'high' ? 'bad' : risk === 'mid' ? 'warn' : 'ok'); }
  function btnChip(active, action, dataAttr, label) {
    return '<button type="button" class="chip' + (active ? ' accent' : '') + '" data-action="' + action + '" ' + dataAttr + ' aria-pressed="' + (active ? 'true' : 'false') + '">' + label + '</button>';
  }

  /* ---------- роли и доступ ---------- */
  function scopeProjectIds() { return scopedProjects().map(function (p) { return p.id; }); }
  function scopedProjects() {
    if (state.role === 'pm') { var pm = pmId(); return D.projects.filter(function (p) { return p.pmId === pm; }); }
    if (state.role === 'manager') { var mid = managerId(); return D.projects.filter(function (p) { return p.team.indexOf(mid) !== -1; }); }
    return D.projects.slice();
  }
  function projectAllowed(p, role) {
    if (!p) return false;
    if (role === 'pm') return p.pmId === pmId();
    if (role === 'manager') return p.team.indexOf(managerId()) !== -1;
    return true;
  }
  function scopedTasks() {
    var ids = scopeProjectIds();
    var mid = managerId();
    return D.tasks.filter(function (t) {
      if (ids.indexOf(t.projectId) === -1) return false;
      if (state.role === 'manager' && t.assigneeId !== mid) return false;
      return true;
    });
  }
  function scopedInvoices() {
    if (!canSeeMoney()) return [];
    var ids = scopeProjectIds();
    return D.invoices.filter(function (i) { return ids.indexOf(i.projectId) !== -1; });
  }
  function scopedMilestones() {
    var ids = scopeProjectIds();
    return D.milestones.filter(function (m) { return ids.indexOf(m.projectId) !== -1; });
  }
  function scopedMeetings() {
    var ids = scopeProjectIds();
    return D.meetings.filter(function (m) { return ids.indexOf(m.projectId) !== -1; });
  }
  function scopedDocs() {
    var ids = scopeProjectIds();
    return D.documents.filter(function (d) { return ids.indexOf(d.projectId) !== -1; });
  }
  function scopedTenders() {
    if (state.role === 'manager') return [];
    if (state.role === 'pm') { var pm = pmId(); return D.tenders.filter(function (t) { return t.pmId === pm; }); }
    return D.tenders.slice();
  }

  /* ---------- расчёты ---------- */
  function taskFlag(t, f) {
    var d = daysTo(t.due);
    if (f === 'all') return true;
    if (f === 'overdue') return t.status !== 'done' && d < 0;
    if (f === 'today') return t.status !== 'done' && d === 0;
    if (f === 'week') return t.status !== 'done' && d > 0 && d <= 7;
    if (f === 'done') return t.status === 'done';
    return true;
  }
  function taskStats(list) {
    return {
      all: list.length,
      overdue: list.filter(function (t) { return taskFlag(t, 'overdue'); }).length,
      today: list.filter(function (t) { return taskFlag(t, 'today'); }).length,
      week: list.filter(function (t) { return taskFlag(t, 'week'); }).length,
      done: list.filter(function (t) { return taskFlag(t, 'done'); }).length
    };
  }
  function overdueTasks(list) {
    return list.filter(function (t) { return taskFlag(t, 'overdue'); }).slice().sort(function (a, b) { return a.due < b.due ? -1 : 1; });
  }
  function invStatus(inv) {
    if (inv.paidOn) return 'paid';
    return daysTo(inv.due) < 0 ? 'overdue' : 'waiting';
  }
  function invoiceStats(list) {
    var s = { paid: 0, open: 0, overdue: 0, waiting: 0, soon: 0, paidCount: 0, openCount: 0, overdueCount: 0, waitingCount: 0, soonCount: 0 };
    var horizon = isoAddDays(META.today, 30);
    list.forEach(function (inv) {
      var st = invStatus(inv);
      if (st === 'paid') { s.paid += inv.amount; s.paidCount += 1; }
      else {
        s.open += inv.amount; s.openCount += 1; s.waiting += inv.amount; s.waitingCount += 1;
        if (st === 'overdue') { s.overdue += inv.amount; s.overdueCount += 1; }
        if (inv.due >= META.today && inv.due <= horizon) { s.soon += inv.amount; s.soonCount += 1; }
      }
    });
    return s;
  }
  function portfolioTotals(list) {
    var t = { contract: 0, spent: 0, received: 0, progress: 0 };
    list.forEach(function (p) { t.contract += p.contract; t.spent += p.spent; t.received += p.received; t.progress += p.progress; });
    t.progress = list.length ? t.progress / list.length : 0;
    t.spentPct = t.contract ? t.spent / t.contract : 0;
    t.receivedPct = t.contract ? t.received / t.contract : 0;
    t.margin = t.contract ? (t.contract - t.spent) / t.contract : 0;
    return t;
  }
  function upcomingMilestones(list, limit) {
    var arr = list.filter(function (m) { return !m.done && m.date >= META.today; }).slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return limit ? arr.slice(0, limit) : arr;
  }
  function riskColor(risk) { return risk === 'high' ? 'bad' : risk === 'mid' ? 'warn' : 'ok'; }

  /* ---------- сохранение роли/выбора на клиенте ---------- */
  function save() {
    try { localStorage.setItem(LS_KEY, JSON.stringify({ role: state.role, landingRole: state.landingRole })); } catch (e) {}
  }
  function loadSaved() {
    try {
      var raw = localStorage.getItem(LS_KEY); if (!raw) return;
      var s = JSON.parse(raw);
      if (s.role && ROLES[s.role]) state.role = s.role;
      if (s.landingRole && D.landing.roles[s.landingRole]) state.landingRole = s.landingRole;
    } catch (e) {}
  }

  /* ---------- навигация ---------- */
  var NAV = [
    { group: 'Портфель', items: [
      { id: 'dashboard', label: 'Дашборд', roles: ['owner', 'pm', 'manager'] },
      { id: 'projects', label: 'Проекты', roles: ['owner', 'pm', 'manager'] },
      { id: 'tasks', label: 'Задачи', roles: ['owner', 'pm', 'manager'] },
      { id: 'calendar', label: 'Календарь', roles: ['owner', 'pm', 'manager'] },
      { id: 'finance', label: 'Финансы', roles: ['owner', 'pm'] }
    ] },
    { group: 'Контур', items: [
      { id: 'tenders', label: 'Тендеры', roles: ['owner', 'pm'] },
      { id: 'documents', label: 'Документы', roles: ['owner', 'pm', 'manager'] },
      { id: 'counterparties', label: 'Контрагенты', roles: ['owner', 'pm'] },
      { id: 'report', label: 'Отчёт', roles: ['owner', 'pm'] }
    ] }
  ];
  var VIEWS = {
    dashboard: viewDashboard, projects: viewProjects, tasks: viewTasks, calendar: viewCalendar,
    finance: viewFinance, tenders: viewTenders, documents: viewDocuments,
    counterparties: viewCounterparties, report: viewReport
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
  function routeAllowed(view, param, role) {
    var nav = findNav(view);
    if (!nav || nav.roles.indexOf(role) === -1) return { ok: false, nav: nav, reason: 'role' };
    if (view === 'projects' && param) {
      var p = project(param);
      if (!p || !projectAllowed(p, role)) return { ok: false, nav: nav, reason: 'project' };
    }
    return { ok: true, nav: nav };
  }
  function handleRoute() {
    var r = parseRoute();
    if (r.kind === 'app') {
      var chk = routeAllowed(r.view, r.param, state.role);
      if (!chk.ok) {
        if (chk.reason === 'project') {
          toast('Этот проект недоступен для роли «' + ROLES[state.role] + '». Открыли список.');
          history.replaceState(null, '', '#/app/projects'); showApp('projects', null); return;
        }
        toast('Роль «' + ROLES[state.role] + '» не видит раздел «' + (chk.nav ? chk.nav.label : r.view) + '». Открыли дашборд.');
        history.replaceState(null, '', '#/app/dashboard'); showApp('dashboard', null); return;
      }
      showApp(r.view, r.param);
    } else showCover(r.anchor);
  }
  window.addEventListener('hashchange', handleRoute);
  function showCover(anchor) {
    appEl.hidden = true; coverEl.hidden = false;
    document.body.classList.remove('mode-app');
    closeMenu();
    if (anchor) {
      var el = document.getElementById(anchor);
      if (el) {
        Array.prototype.forEach.call(el.querySelectorAll('.reveal'), function (r) { r.classList.add('in'); });
        requestAnimationFrame(function () { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
        return;
      }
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
        if (state.role !== 'owner' && it.id === 'projects') label = 'Мои проекты';
        if (state.role !== 'owner' && it.id === 'tasks') label = 'Мои задачи';
        html += '<a class="side-link' + (active ? ' is-active' : '') + '" href="#/app/' + it.id + '"' + (active ? ' aria-current="page"' : '') + '>' + esc(label) + '</a>';
      });
    });
    html += '</nav>';
    var roleLine = ROLES[state.role] + (state.role === 'owner' ? '' : ' · ' + D.roles[state.role].name);
    html += '<div class="side-role"><p class="side-role-name">Роль: ' + esc(roleLine) + '</p><p class="side-role-note">' + esc(D.roles[state.role].note) + '</p></div>';
    html += '<a class="side-back" href="#/cover">← На обложку</a>';
    sidebarEl.innerHTML = html;
  }
  function renderView(view, param) {
    view = view || 'dashboard';
    var html;
    if (view === 'projects' && param) html = viewProject(param);
    else html = VIEWS[view](param);
    mainEl.innerHTML = html;
    mainEl.setAttribute('data-view', view);
  }
  function rerender() {
    var r = parseRoute(); if (r.kind !== 'app') return;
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
    var note = document.getElementById('role-note'); if (note) note.textContent = role.note;
    var bullets = document.getElementById('role-bullets'); if (bullets) bullets.innerHTML = role.bullets.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('');
    var openBtn = document.querySelector('.hero [data-action="open-app"]'); if (openBtn) openBtn.setAttribute('data-role', state.landingRole);
  }
  function setRole(role) {
    if (!ROLES[role] || role === state.role) return;
    state.role = role;
    state.calendarDay = null;
    save(); syncRoleButtons();
    var r = parseRoute(); if (r.kind !== 'app') return;
    var chk = routeAllowed(r.view, r.param, role);
    if (!chk.ok) {
      if (chk.reason === 'project') {
        toast('Роль «' + ROLES[role] + '» не видит этот проект. Открыли список.');
        history.replaceState(null, '', '#/app/projects'); renderSidebar('projects'); renderView('projects', null); window.scrollTo(0, 0); return;
      }
      toast('Роль «' + ROLES[role] + '» не видит раздел «' + (chk.nav ? chk.nav.label : r.view) + '». Открыли дашборд.');
      history.replaceState(null, '', '#/app/dashboard'); renderSidebar('dashboard'); renderView('dashboard', null); window.scrollTo(0, 0); return;
    }
    renderSidebar(r.view); renderView(r.view, r.param);
  }
  function closeMenu() {
    if (sidebarEl) sidebarEl.classList.remove('open');
    if (backdropEl) backdropEl.classList.remove('on');
    var btn = document.querySelector('.menu-btn'); if (btn) btn.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('menu-open');
  }
  function openMenu() {
    sidebarEl.classList.add('open'); backdropEl.classList.add('on'); document.body.classList.add('menu-open');
    var btn = document.querySelector('.menu-btn'); if (btn) btn.setAttribute('aria-expanded', 'true');
  }
  function toast(msg) {
    toastEl.textContent = msg; toastEl.hidden = false; toastEl.classList.add('is-on');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); toastEl.hidden = true; }, 3000);
  }

  /* ---------- общие элементы ---------- */
  function milestoneDays(iso) {
    var d = daysTo(iso);
    if (d < 0) return 'просрочено на ' + Math.abs(d) + ' ' + dayWord(Math.abs(d));
    if (d === 0) return 'сегодня';
    if (d === 1) return 'завтра';
    return 'через ' + d + ' ' + dayWord(d);
  }
  function milestoneList(list, limit) {
    var arr = upcomingMilestones(list, limit);
    if (!arr.length) return '<p class="panel-foot">Ближайших вех нет.</p>';
    return '<ul class="pm-milestones">' + arr.map(function (m) {
      var p = project(m.projectId);
      return '<li class="pm-milestone"><span class="pm-date">' + fmtDateShort(m.date) + '</span><span><a class="pm-link" href="#/app/projects/' + m.projectId + '"><span class="pm-ms-title">' + esc(m.title) + '</span></a><span class="pm-ms-proj">' + esc(p ? p.id + ' · ' + p.name : m.projectId) + ' · ' + milestoneDays(m.date) + '</span></span>' + chip('Веха', 'accent') + '</li>';
    }).join('') + '</ul>';
  }
  function riskList(list) {
    var arr = list.filter(function (p) { return p.risk !== 'low'; }).slice().sort(function (a, b) {
      var rank = { high: 2, mid: 1, low: 0 };
      return rank[b.risk] - rank[a.risk] || (a.end < b.end ? -1 : 1);
    });
    if (!arr.length) return '<p class="panel-foot">Проектов под риском нет.</p>';
    return '<ul class="pm-list pm-risk-list">' + arr.map(function (p) {
      return '<li class="' + (p.risk === 'mid' ? 'risk-mid' : '') + '"><a href="#/app/projects/' + p.id + '">' + esc(p.id + ' · ' + p.name) + '</a>' + riskChip(p.risk) + '<span class="pm-risk-note">' + esc(p.riskNote) + '</span></li>';
    }).join('') + '</ul>';
  }
  function overdueTaskList(list, limit) {
    var arr = overdueTasks(list);
    if (limit) arr = arr.slice(0, limit);
    if (!arr.length) return '<p class="panel-foot">Просроченных задач нет.</p>';
    return '<ul class="pm-list">' + arr.map(function (t) {
      var p = project(t.projectId), a = person(t.assigneeId);
      var d = Math.abs(daysTo(t.due));
      return '<li><b>' + esc(t.title) + '</b><span class="pm-list-meta">' + esc(p ? p.id + ' · ' + p.name : t.projectId) + ' · ' + esc(a ? a.name : '') + ' · срок ' + fmtDateShort(t.due) + ' · просрочено ' + d + ' ' + dayWord(d) + '</span></li>';
    }).join('') + '</ul>';
  }
  function progressBars(list) {
    return '<div class="pm-bars">' + list.map(function (p) {
      return '<div class="pm-bar-row"><span class="pm-bar-label">' + esc(p.id + ' · ' + p.name) + '</span><span class="pm-bar-track"><i style="width:' + p.progress + '%"></i></span><span class="pm-bar-value">' + p.progress + '%</span></div>';
    }).join('') + '</div>';
  }
  function portfolioChart(list) {
    if (!list.length) return '';
    var W = 680, H = 300, top = 30, bottom = 42, padL = 54, padR = 12;
    var plotW = W - padL - padR, plotH = H - top - bottom;
    var maxV = 0; list.forEach(function (p) { if (p.contract > maxV) maxV = p.contract; });
    var step = 500000, maxTick = Math.max(step, Math.ceil(maxV / step) * step);
    var ticks = Math.round(maxTick / step);
    var slot = plotW / list.length, barW = 13, gap = 5, groupW = barW * 3 + gap * 2;
    var parts = [];
    parts.push('<svg class="svg-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Портфель по проектам: договор, освоено, получено">');
    for (var k = 0; k <= ticks; k++) {
      var val = step * k, y = top + plotH - (plotH * k / ticks);
      parts.push('<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="#DFDDD6" stroke-width="1"/>');
      parts.push('<text x="' + (padL - 6) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" font-size="11" fill="#62615A">' + fmt(val / 1000) + '</text>');
    }
    parts.push('<text x="' + padL + '" y="16" font-size="11" fill="#62615A">тыс. BYN</text>');
    list.forEach(function (p, i) {
      var gx = padL + i * slot + (slot - groupW) / 2;
      var bars = [[p.contract, '#C9C7BF'], [p.spent, '#9A3B12'], [p.received, '#3F6B4A']];
      bars.forEach(function (b, j) {
        var h = (b[0] / maxTick) * plotH, x = gx + j * (barW + gap), y = top + plotH - h;
        parts.push('<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW + '" height="' + Math.max(h, 0.5).toFixed(1) + '" fill="' + b[1] + '"><title>' + esc(p.id + ' · ' + b[0] + ' BYN') + '</title></rect>');
      });
      parts.push('<text x="' + (padL + i * slot + slot / 2).toFixed(1) + '" y="' + (H - 16) + '" text-anchor="middle" font-size="12" fill="#16161A">' + p.id + '</text>');
    });
    parts.push('</svg>');
    return parts.join('');
  }

  /* ---------- дашборд ---------- */
  function viewDashboard() {
    var list = scopedProjects(), tasks = scopedTasks(), ms = scopedMilestones();
    var ts = taskStats(tasks), pt = portfolioTotals(list), msUp = upcomingMilestones(ms);
    var next30 = msUp.filter(function (m) { return m.date <= isoAddDays(META.today, 30); });
    var fin = canSeeMoney() ? invoiceStats(scopedInvoices()) : null;
    var role = state.role;
    var title, lead;
    if (role === 'owner') {
      title = 'Портфель: ' + list.length + ' ' + projWord(list.length) + ' · ' + tasks.length + ' ' + taskWord(tasks.length) + ', просрочено ' + ts.overdue;
      lead = 'ПромВектор, ' + META.week + '. Шесть проектов, деньги, риски и сроки на одном экране. Все цифры — вымышленные демо-данные.';
    } else if (role === 'pm') {
      title = 'Мои проекты: ' + list.length + ' · ' + tasks.length + ' ' + taskWord(tasks.length) + ', просрочено ' + ts.overdue;
      lead = 'ПромВектор, ' + META.week + '. Личный контур Анны Ковалёвой: только её проекты, задачи, вехи и счета. Маржа компании скрыта.';
    } else {
      title = 'Мои задачи: ' + tasks.length + ' · сегодня ' + ts.today + ', просрочено ' + ts.overdue;
      lead = 'ПромВектор, ' + META.week + '. Личный контур Павла Тарасюка: только его задачи и проекты с его участием. Без финансов и отчёта.';
    }
    var html = viewHead('Дашборд · ' + (role === 'owner' ? 'портфель' : role === 'pm' ? 'мои проекты' : 'мои задачи'), esc(title), esc(lead));
    var kpis = [];
    if (canSeeMoney()) {
      kpis.push({ label: 'Проектов в работе', value: String(list.length), note: list.length === D.projects.length ? 'весь портфель «ПромВектор»' : 'только ваши проекты' });
      kpis.push({ label: 'Портфель', value: money(pt.contract), note: projWord(list.length) + ' · договоры', accent: true });
      kpis.push({ label: 'Освоено', value: money(pt.spent), note: pct(pt.spentPct) + ' портфеля' });
      kpis.push({ label: 'Получено', value: money(pt.received), note: pct(pt.receivedPct) + ' портфеля' });
      kpis.push({ label: 'Дебиторка', value: money(fin.open), note: 'просрочено ' + money(fin.overdue) + ' · ' + fin.overdueCount + ' ' + dateWord(fin.overdueCount) });
      if (canSeeMargin()) kpis.push({ label: 'Маржа портфеля', value: pct(pt.margin), note: 'демо-оценка · только собственник' });
    }
    kpis.push({ label: canSeeMoney() ? 'Задач в контуре' : 'Моих задач', value: String(ts.all), note: 'просрочено ' + ts.overdue + ' · сегодня ' + ts.today });
    kpis.push({ label: 'Вехи в 30 дней', value: String(next30.length), note: 'ближайшая — ' + (msUp.length ? fmtDateShort(msUp[0].date) : 'нет') });
    if (!canSeeMoney()) {
      kpis.push({ label: 'Моих проектов', value: String(list.length), note: 'с моим участием в команде' });
      kpis.push({ label: 'Средняя готовность', value: pct(pt.progress / 100), note: 'по вашим проектам' });
    }
    html += '<div class="pm-kpis">' + kpis.map(kpiCard).join('') + '</div>';
    if (canSeeMoney()) {
      html += '<div class="dash-grid"><section class="panel"><div class="panel-head"><h2>Портфель по проектам</h2><span class="panel-sub">тыс. BYN · договор · освоено · получено</span></div>' + portfolioChart(list) +
        '<div class="pm-legend"><span><i class="leg-contract"></i>договор</span><span><i></i>освоено</span><span><i class="leg-received"></i>получено</span></div></section>' +
        '<section class="panel"><div class="panel-head"><h2>Ближайшие вехи</h2><span class="panel-sub">' + msUp.length + ' впереди</span></div>' + milestoneList(ms, 6) + '</section></div>';
    } else {
      html += '<div class="dash-grid"><section class="panel"><div class="panel-head"><h2>Готовность моих проектов</h2><span class="panel-sub">' + list.length + ' проекта</span></div>' + progressBars(list) + '<p class="panel-foot">Финансы скрыты для роли «Менеджер». Видны только проекты, в которых вы участвуете.</p></section>' +
        '<section class="panel"><div class="panel-head"><h2>Ближайшие вехи</h2><span class="panel-sub">' + msUp.length + ' впереди</span></div>' + milestoneList(ms, 6) + '</section></div>';
    }
    html += '<div class="dash-grid"><section class="panel"><div class="panel-head"><h2>Задачи: сроки</h2><span class="panel-sub">на ' + fmtDate(META.today) + '</span></div>' +
      '<div class="pm-inline-stats"><div><span>Всего</span><b>' + ts.all + '</b></div><div><span>Просрочено</span><b>' + ts.overdue + '</b></div><div><span>Сегодня</span><b>' + ts.today + '</b></div><div><span>7 дней</span><b>' + ts.week + '</b></div></div>' +
      overdueTaskList(tasks, 4) + '<div class="mgr-actions"><a class="btn ghost btn-sm" href="#/app/tasks">Открыть задачи →</a></div></section>' +
      '<section class="panel"><div class="panel-head"><h2>Проекты под риском</h2><span class="panel-sub">риск — оценка РОПа, демо</span></div>' + riskList(list) + '</section></div>';
    var actions = D.report.actions.filter(function (a) { return scopeProjectIds().indexOf(a.projectId) !== -1; });
    if (canSeeMoney() && actions.length) {
      html += '<section class="panel"><div class="panel-head"><h2>Что требует решения</h2><span class="panel-sub">фокус на ' + fmtDate(META.today) + '</span></div><ul class="pm-list">' +
        actions.map(function (a) { return '<li>' + esc(a.text) + '</li>'; }).join('') + '</ul></section>';
    }
    return html;
  }

  /* ---------- проекты ---------- */
  function projectCard(p) {
    var cl = client(p.clientId), pm = person(p.pmId);
    var dEnd = daysTo(p.end);
    var endText = dEnd >= 0 ? 'до ' + fmtDateShort(p.end) + ' · ' + dEnd + ' ' + dayWord(dEnd) : 'срок ' + fmtDateShort(p.end) + ' · просрочен';
    var moneyLine = canSeeMoney() ? 'бюджет ' + fmt(p.contract) + ' BYN' : 'финансы скрыты';
    return '<a class="project-card" href="#/app/projects/' + p.id + '"><div class="project-top"><span class="project-id">' + p.id + '</span>' + riskChip(p.risk) + '</div>' +
      '<h3>' + esc(p.name) + '</h3><p class="project-client">' + esc(cl ? cl.name : p.clientId) + '</p>' +
      '<p class="project-pm">' + esc((pm ? pm.name : '') + ' · ' + stageLabel(p.stage)) + '</p>' +
      '<div class="project-progress"><div class="pp-top"><span>Готовность</span><b>' + p.progress + '%</b></div><div class="pm-progress-track"><i style="width:' + p.progress + '%"></i></div></div>' +
      '<div class="project-foot"><span>' + esc(endText) + ' · ' + moneyLine + '</span><span class="pm-open">открыть →</span></div></a>';
  }
  function viewProjects() {
    var all = scopedProjects();
    var q = (state.projectSearch || '').trim().toLowerCase();
    var base = all.filter(function (p) {
      if (state.projectPm !== 'all' && p.pmId !== state.projectPm) return false;
      if (q) { var cl = client(p.clientId); var s = (p.id + ' ' + p.name + ' ' + (cl ? cl.name : '')).toLowerCase(); if (s.indexOf(q) === -1) return false; }
      return true;
    });
    var counts = { all: base.length };
    D.stages.forEach(function (st) { counts[st.id] = base.filter(function (p) { return p.stage === st.id; }).length; });
    var list = base.filter(function (p) { return state.projectStage === 'all' || p.stage === state.projectStage; });
    var isOwner = state.role === 'owner';
    var title = isOwner ? 'Проекты: ' + all.length + ' ' + projWord(all.length) + ' в портфеле' : 'Мои проекты: ' + all.length + ' из ' + D.projects.length;
    var lead = 'Стадия, готовность, руководитель, срок и ' + (canSeeMoney() ? 'деньги' : 'команда') + '. Нажмите на карточку — откроется задача проекта, вехи, документы и счета. Данные вымышленные.';
    var html = viewHead('Портфель · проекты', esc(title), lead);
    html += '<div class="pm-toolbar"><div class="pm-filters" role="group" aria-label="Фильтр по стадии">' + btnChip(state.projectStage === 'all', 'pm-project-stage', 'data-stage="all"', 'Все · ' + counts.all);
    D.stages.forEach(function (st) { html += btnChip(state.projectStage === st.id, 'pm-project-stage', 'data-stage="' + st.id + '"', st.label + ' · ' + (counts[st.id] || 0)); });
    html += '</div><div class="pm-filters"><input type="search" class="pm-search" id="pm-project-search" placeholder="Поиск по проекту или клиенту" aria-label="Поиск по проектам" value="' + esc(state.projectSearch) + '">';
    if (isOwner) {
      var pms = D.team.filter(function (t) { return t.kind === 'pm'; });
      html += '<label class="pm-field">Руководитель <select class="pm-select" id="pm-project-pm"><option value="all">Все руководители</option>' + pms.map(function (m) { return '<option value="' + m.id + '"' + (state.projectPm === m.id ? ' selected' : '') + '>' + esc(m.name) + '</option>'; }).join('') + '</select></label>';
    }
    html += '<span class="pm-count">Показано: <b>' + list.length + '</b> из ' + base.length + '</span></div></div>';
    if (!list.length) {
      html += '<div class="empty"><b>По этому фильтру проектов нет</b><p>Измените стадию, руководителя или поисковый запрос.</p><button type="button" class="btn ghost btn-sm" data-action="pm-project-reset">Сбросить фильтры</button></div>';
    } else {
      html += '<div class="project-grid">' + list.map(projectCard).join('') + '</div>';
      html += '<p class="pm-foot-note">Показаны ' + list.length + ' из ' + base.length + ' проектов после фильтров. Всего в вашем контуре: ' + all.length + '. Демо-данные на ' + fmtDate(META.today) + '.</p>';
    }
    return html;
  }
  function viewProject(id) {
    var p = project(id);
    if (!p) return '<div class="empty"><b>Проект не найден</b><p>Проверьте ссылку или вернитесь к списку.</p><a class="btn ghost btn-sm" href="#/app/projects">Все проекты</a></div>';
    if (!projectAllowed(p, state.role)) return '<div class="empty"><b>Этот проект недоступен</b><p>Роль «' + esc(ROLES[state.role]) + '» видит только свой контур проектов.</p><a class="btn ghost btn-sm" href="#/app/projects">Мои проекты</a></div>';
    var cl = client(p.clientId), pm = person(p.pmId), team = p.team.map(function (id) { var t = person(id); return t ? t.name : id; }).join(', ');
    var projTasks = scopedTasks().filter(function (t) { return t.projectId === p.id; });
    var projMs = D.milestones.filter(function (m) { return m.projectId === p.id; });
    var next = upcomingMilestones(projMs, 1)[0];
    var projDocs = scopedDocs().filter(function (d) { return d.projectId === p.id; });
    var projInv = canSeeMoney() ? scopedInvoices().filter(function (i) { return i.projectId === p.id; }) : [];
    var projActions = D.report.actions.filter(function (a) { return a.projectId === p.id; });
    var html = '<a class="pm-back" href="#/app/projects">← Все проекты</a>';
    html += viewHead('Карточка проекта · ' + p.id + ' · ' + stageLabel(p.stage), esc(p.name), esc((cl ? cl.name : p.clientId) + ' · ' + p.summary), riskChip(p.risk));
    html += '<section class="panel"><div class="project-facts">' +
      '<div class="pf"><span>Клиент</span><b>' + esc(cl ? cl.name : p.clientId) + '</b><small>' + esc(cl ? cl.city + ' · ' + cl.contact : '') + '</small></div>' +
      '<div class="pf"><span>Руководитель проекта</span><b>' + esc(pm ? pm.name : p.pmId) + '</b><small>команда: ' + esc(team) + '</small></div>' +
      '<div class="pf"><span>Период</span><b>' + fmtDate(p.start) + ' — ' + fmtDate(p.end) + '</b><small>' + (daysTo(p.end) >= 0 ? 'до завершения ' + daysTo(p.end) + ' ' + dayWord(daysTo(p.end)) : 'срок прошёл на ' + Math.abs(daysTo(p.end)) + ' ' + dayWord(Math.abs(daysTo(p.end)))) + '</small></div>' +
      '<div class="pf"><span>Готовность</span><b>' + p.progress + '%</b><div class="pm-progress-track" style="margin-top:3px"><i style="width:' + p.progress + '%"></i></div></div>' +
      '<div class="pf"><span>Стадия</span><b>' + esc(stageLabel(p.stage)) + '</b><small>' + esc(p.id) + '</small></div>' +
      '<div class="pf"><span>Следующая веха</span><b>' + (next ? esc(next.title) : '—') + '</b><small>' + (next ? fmtDate(next.date) + ' · ' + milestoneDays(next.date) : 'нет запланированных') + '</small></div>' +
      '<div class="pf"><span>Риск</span><b>' + riskChip(p.risk) + '</b><small>' + esc(p.riskNote) + '</small></div>' +
      '<div class="pf"><span>Задачи</span><b>' + projTasks.length + ' ' + taskWord(projTasks.length) + '</b><small>просрочено ' + taskStats(projTasks).overdue + ' · выполнено ' + taskStats(projTasks).done + '</small></div>' +
    '</div></section>';
    if (canSeeMoney()) {
      html += '<section class="panel" style="margin-bottom:16px"><div class="panel-head"><h2>Деньги проекта</h2><span class="panel-sub">демо-суммы · не бухгалтерская отчётность</span></div><div class="pm-pay-cards">' +
        '<div><span>Бюджет</span><b>' + money(p.contract) + '</b><i>сумма договора</i></div>' +
        '<div><span>Освоено</span><b>' + money(p.spent) + '</b><i>' + pct(p.spent / p.contract) + ' бюджета</i></div>' +
        '<div><span>Получено</span><b>' + money(p.received) + '</b><i>' + pct(p.received / p.contract) + ' бюджета</i></div>' +
        '<div><span>Осталось получить</span><b>' + money(p.contract - p.received) + '</b><i>по договору</i></div></div>' +
        '<p class="pm-foot-note">' + (canSeeMargin() ? 'Маржа проекта (демо): ' + pct((p.contract - p.spent) / p.contract) + ' = (бюджет − освоено) / бюджет.' : 'Маржа скрыта для роли «Руководитель проекта».') + '</p></section>';
    } else {
      html += '<p class="pm-demo-strip">Финансы проекта скрыты для роли «Менеджер». Вам доступны задачи, вехи и документы ваших проектов.</p>';
    }
    html += '<div class="pm-panel-grid"><section class="panel"><div class="panel-head"><h2>Вехи проекта</h2><span class="panel-sub">' + projMs.length + ' · выполнено ' + projMs.filter(function (m) { return m.done; }).length + '</span></div>' +
      '<ul class="pm-milestones">' + projMs.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).map(function (m) {
        return '<li class="pm-milestone' + (m.done ? ' is-done' : '') + '"><span class="pm-date">' + fmtDateShort(m.date) + '</span><span><span class="pm-ms-title">' + esc(m.title) + '</span><span class="pm-ms-proj">' + (m.done ? 'выполнено' : milestoneDays(m.date)) + '</span></span>' + (m.done ? chip('Готово', 'ok') : chip('Веха', 'accent')) + '</li>';
      }).join('') + '</ul></section>' +
      '<section class="panel"><div class="panel-head"><h2>Что требует внимания</h2><span class="panel-sub">демо-фокус</span></div><p class="weak-lead">' + esc(p.riskNote) + '</p><ul class="pm-list" style="margin-top:12px">' +
      (projActions.length ? projActions.map(function (a) { return '<li>' + esc(a.text) + '</li>'; }).join('') : '<li>Критичных решений по проекту нет. Двигаемся по графику.</li>') +
      '</ul><div class="mgr-actions"><a class="btn ghost btn-sm" href="#/app/tasks">Задачи →</a>' + (canSeeMoney() ? '<a class="btn ghost btn-sm" href="#/app/finance">Финансы →</a>' : '') + '</div></section></div>';
    html += '<section class="panel" style="margin-bottom:16px"><div class="panel-head"><h2>Задачи проекта</h2><span class="panel-sub">' + projTasks.length + ' ' + taskWord(projTasks.length) + ' · просрочено ' + taskStats(projTasks).overdue + '</span></div>' +
      (projTasks.length ? '<div class="pm-task-list">' + projTasks.slice().sort(taskSort).map(taskRow).join('') + '</div>' : '<p class="panel-foot">Задач по проекту нет.</p>') + '</section>';
    html += '<div class="pm-panel-grid"><section class="panel"><div class="panel-head"><h2>Документы</h2><span class="panel-sub">' + projDocs.length + ' шт.</span></div>' + docsTable(projDocs, 'pm-project-docs') + '</section>' +
      (canSeeMoney() ? '<section class="panel"><div class="panel-head"><h2>Счета проекта</h2><span class="panel-sub">' + projInv.length + ' · демо</span></div>' + invoiceTable(projInv, 'pm-project-invoices') + '</section>' : '<section class="panel"><div class="panel-head"><h2>Документы и доступ</h2><span class="panel-sub">роль «Менеджер»</span></div><p class="panel-foot">Счета и финансовая аналитика скрыты. Документы проекта доступны в списке выше; задачи и вехи — на этой странице.</p></section>') + '</div>';
    return html;
  }
  function taskSort(a, b) {
    var rank = { todo: 0, doing: 1, done: 2 };
    if (a.status === 'done' && b.status !== 'done') return 1;
    if (b.status === 'done' && a.status !== 'done') return -1;
    return a.due < b.due ? -1 : a.due > b.due ? 1 : 0;
  }

  /* ---------- задачи ---------- */
  function taskRow(t) {
    var p = project(t.projectId), a = person(t.assigneeId);
    var d = daysTo(t.due);
    var overdue = t.status !== 'done' && d < 0;
    var today = t.status !== 'done' && d === 0;
    var parent = t.parentId ? D.tasks.filter(function (x) { return x.id === t.parentId; })[0] : null;
    var statusCls = t.status === 'done' ? 'ok' : overdue ? 'bad' : t.status === 'doing' ? 'accent' : 'muted';
    var dueTxt = t.status === 'done' ? fmtDateShort(t.due) : (d < 0 ? fmtDateShort(t.due) + ' · просрочено ' + Math.abs(d) + ' ' + dayWord(Math.abs(d)) : d === 0 ? '27.12 · сегодня' : fmtDateShort(t.due) + ' · ' + (d === 1 ? 'завтра' : 'через ' + d + ' ' + dayWord(d)));
    return '<div class="pm-task' + (t.status === 'done' ? ' is-done' : '') + (overdue ? ' is-overdue' : '') + (t.status === 'doing' ? ' is-doing' : '') + '">' +
      '<span class="pm-task-mark" aria-hidden="true"></span>' +
      '<div class="pm-task-main"><b class="pm-task-title">' + esc(t.title) + '</b><span class="pm-task-meta"><a href="#/app/projects/' + t.projectId + '">' + esc(p ? p.id + ' · ' + p.name : t.projectId) + '</a>' + (t.parentId ? ' · ↳ подзадача' + (parent ? ' к «' + esc(parent.title) + '»' : '') : '') + ' · ' + esc(TASK_PRIORITY[t.priority]) + ' приоритет</span></div>' +
      '<span class="pm-task-assignee">' + esc(a ? a.name : t.assigneeId) + '</span>' +
      '<span class="pm-task-due' + (overdue ? ' is-overdue' : '') + (today ? ' is-today' : '') + '">' + dueTxt + '</span>' +
      '<span class="pm-task-status">' + chip(TASK_STATUS[t.status], statusCls) + '</span></div>';
  }
  function viewTasks() {
    var all = scopedTasks();
    var projects = scopedProjects();
    var base = all.filter(function (t) {
      if (state.taskProject !== 'all' && t.projectId !== state.taskProject) return false;
      if (state.taskAssignee !== 'all' && t.assigneeId !== state.taskAssignee) return false;
      return true;
    });
    var counts = taskStats(base);
    var list = base.filter(function (t) { return taskFlag(t, state.taskFilter); });
    var title, lead;
    if (state.role === 'owner') { title = 'Задачи: ' + all.length + ' в портфеле'; lead = 'Все задачи портфеля: сроки, подзадачи, приоритеты и ответственные. Нажмите на проект в строке задачи, чтобы открыть карточку.'; }
    else if (state.role === 'pm') { title = 'Задачи моих проектов: ' + all.length; lead = 'Задачи только ваших проектов. Просрочено ' + taskStats(all).overdue + ', сегодня ' + taskStats(all).today + '.'; }
    else { title = 'Мои задачи: ' + all.length; lead = 'Только задачи, назначенные на Павла Тарасюка. Чужие задачи и финансы недоступны.'; }
    var html = viewHead('Планирование · задачи', esc(title), esc(lead));
    html += '<div class="pm-toolbar"><div class="pm-filters" role="group" aria-label="Фильтр задач по сроку">' +
      btnChip(state.taskFilter === 'all', 'pm-task-filter', 'data-filter="all"', 'Все · ' + counts.all) +
      btnChip(state.taskFilter === 'overdue', 'pm-task-filter', 'data-filter="overdue"', 'Просрочено · ' + counts.overdue) +
      btnChip(state.taskFilter === 'today', 'pm-task-filter', 'data-filter="today"', 'Сегодня · ' + counts.today) +
      btnChip(state.taskFilter === 'week', 'pm-task-filter', 'data-filter="week"', '7 дней · ' + counts.week) +
      btnChip(state.taskFilter === 'done', 'pm-task-filter', 'data-filter="done"', 'Готово · ' + counts.done) + '</div>' +
      '<div class="pm-filters"><label class="pm-field">Проект <select class="pm-select" id="pm-task-project"><option value="all">Все проекты</option>' + projects.map(function (p) { return '<option value="' + p.id + '"' + (state.taskProject === p.id ? ' selected' : '') + '>' + esc(p.id + ' · ' + p.name) + '</option>'; }).join('') + '</select></label>';
    if (state.role === 'manager') {
      html += '<span class="pm-field">Ответственный: <b>' + esc(D.roles.manager.name) + '</b></span>';
    } else {
      var assignees = [];
      all.forEach(function (t) { if (assignees.indexOf(t.assigneeId) === -1) assignees.push(t.assigneeId); });
      html += '<label class="pm-field">Ответственный <select class="pm-select" id="pm-task-assignee"><option value="all">Все ответственные</option>' + assignees.map(function (id) { var x = person(id); return '<option value="' + id + '"' + (state.taskAssignee === id ? ' selected' : '') + '>' + esc(x ? x.name : id) + '</option>'; }).join('') + '</select></label>';
    }
    html += '<span class="pm-count">Показано: <b>' + list.length + '</b> из ' + base.length + '</span></div></div>';
    if (!list.length) {
      html += '<div class="empty"><b>Задач по этому фильтру нет</b><p>Попробуйте другой срок, проект или ответственного.</p><button type="button" class="btn ghost btn-sm" data-action="pm-task-reset">Показать все задачи</button></div>';
    } else {
      html += '<section class="panel"><div class="panel-head"><h2>' + (state.role === 'owner' ? 'Все задачи' : state.role === 'pm' ? 'Задачи моих проектов' : 'Мои задачи') + '</h2><span class="panel-sub">срок на ' + fmtDate(META.today) + ' · «7 дней» = 28.12–03.01</span></div><div class="pm-task-list">' + list.slice().sort(taskSort).map(taskRow).join('') + '</div>' +
        '<p class="panel-foot">«Просрочено» — срок раньше 27.12 и статус не «Готово»; «7 дней» — с 28.12 по 03.01. Подзадачи помечены ↳.</p></section>';
    }
    return html;
  }

  /* ---------- календарь ---------- */
  function calendarEvents() {
    var ids = scopeProjectIds(), out = [];
    D.milestones.forEach(function (m) { if (ids.indexOf(m.projectId) !== -1) out.push({ date: m.date, type: 'milestone', time: '', title: m.title, projectId: m.projectId, done: m.done }); });
    scopedTasks().forEach(function (t) { out.push({ date: t.due, type: 'task', time: '', title: t.title, projectId: t.projectId, done: t.status === 'done' }); });
    if (canSeeMoney()) scopedInvoices().forEach(function (i) { out.push({ date: i.due, type: 'payment', time: '', title: 'Счёт ' + i.id + ' · ' + money(i.amount), projectId: i.projectId, done: !!i.paidOn }); });
    scopedMeetings().forEach(function (m) { out.push({ date: m.date, type: 'meeting', time: m.time, title: m.title, projectId: m.projectId, done: false }); });
    return out;
  }
  function typeWord(type, n) {
    if (type === 'milestone') return plural(n, 'веха', 'вехи', 'вех');
    if (type === 'task') return plural(n, 'задача', 'задачи', 'задач');
    if (type === 'payment') return plural(n, 'платёж', 'платежа', 'платежей');
    return plural(n, 'встреча', 'встречи', 'встреч');
  }
  function viewCalendar() {
    var all = calendarEvents();
    var month = state.calendarMonth;
    var monthAll = all.filter(function (e) { return e.date.slice(0, 7) === month; });
    var typeCounts = { all: monthAll.length, milestone: 0, task: 0, payment: 0, meeting: 0 };
    monthAll.forEach(function (e) { typeCounts[e.type] += 1; });
    var types = canSeeMoney() ? ['all', 'milestone', 'task', 'payment', 'meeting'] : ['all', 'milestone', 'task', 'meeting'];
    var monthFiltered = monthAll.filter(function (e) { return state.calendarType === 'all' || e.type === state.calendarType; });
    if (!state.calendarDay || state.calendarDay.slice(0, 7) !== month) {
      state.calendarDay = (monthAll[0] ? monthAll[0].date : month + '-01');
    }
    var selected = state.calendarDay;
    var dayEvents = all.filter(function (e) { return e.date === selected && (state.calendarType === 'all' || e.type === state.calendarType); });
    var y = +month.slice(0, 4), m = +month.slice(5, 7);
    var startOffset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
    var daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    var total = Math.ceil((startOffset + daysInMonth) / 7) * 7;
    var gridStart = isoAddDays(month + '-01', -startOffset);
    var html = viewHead('Календарь · ' + MONTHS[month], 'Сроки, вехи, встречи и платежи', 'Один календарь на ваш контур. Точка — событие; нажмите на день, чтобы увидеть детали. Демо-даты на ' + fmtDate(META.today) + '.');
    html += '<div class="pm-toolbar"><div class="pm-filters" role="group" aria-label="Месяц">' +
      Object.keys(MONTHS).map(function (mm) { return btnChip(month === mm, 'pm-cal-month', 'data-month="' + mm + '"', MONTHS[mm]); }).join('') +
      '</div><div class="pm-filters" role="group" aria-label="Тип события">' +
      types.map(function (t) { return btnChip(state.calendarType === t, 'pm-cal-type', 'data-type="' + t + '"', (t === 'all' ? 'Все' : CAL_TYPE[t]) + ' · ' + (typeCounts[t] || 0)); }).join('') +
      '</div></div>';
    html += '<div class="pm-cal-layout"><section class="panel"><div class="panel-head"><h2>' + MONTHS[month] + '</h2><span class="panel-sub">' + monthFiltered.length + ' ' + plural(monthFiltered.length, 'событие', 'события', 'событий') + ' по фильтру</span></div><div class="pm-cal">' +
      '<div class="pm-cal-head">' + WEEKDAYS.map(function (w) { return '<span>' + w + '</span>'; }).join('') + '</div><div class="pm-cal-grid">';
    for (var i = 0; i < total; i++) {
      var date = isoAddDays(gridStart, i);
      var outside = date.slice(0, 7) !== month;
      var evs = monthFiltered.filter(function (e) { return e.date === date; });
      var isSel = date === selected;
      var cls = 'pm-cal-day' + (outside ? ' is-outside' : '') + (isSel ? ' is-selected' : '') + (date === META.today ? ' is-today' : '');
      var num = +date.slice(8, 10);
      if (outside) {
        html += '<span class="' + cls + '" aria-hidden="true"><span class="pm-cal-num">' + num + '</span></span>';
      } else {
        var dots = '';
        var maxDots = evs.length > 2 ? 2 : evs.length;
        for (var j = 0; j < maxDots; j++) dots += '<i class="t-' + evs[j].type + '"></i>';
        if (evs.length > 2) dots += '<span class="pm-cal-more">+' + (evs.length - 2) + '</span>';
        html += '<button type="button" class="' + cls + '" data-action="pm-cal-day" data-day="' + date + '" aria-pressed="' + (isSel ? 'true' : 'false') + '" aria-label="' + fmtDate(date) + ' · ' + evs.length + ' ' + plural(evs.length, 'событие', 'события', 'событий') + '"><span class="pm-cal-num">' + num + '</span><span class="pm-cal-dots">' + dots + '</span></button>';
      }
    }
    html += '</div></div><p class="panel-foot"><span style="display:inline-block;width:6px;height:6px;border-radius:999px;background:var(--ink-2);margin-right:4px"></span>веха&nbsp;&nbsp; <span style="display:inline-block;width:6px;height:6px;border-radius:999px;background:var(--accent);margin-right:4px"></span>задача&nbsp;&nbsp; ' + (canSeeMoney() ? '<span style="display:inline-block;width:6px;height:6px;border-radius:999px;background:var(--warn);margin-right:4px"></span>платёж&nbsp;&nbsp; ' : '') + '<span style="display:inline-block;width:6px;height:6px;border-radius:999px;background:var(--ok);margin-right:4px"></span>встреча</p></section>';
    html += '<section class="panel"><div class="panel-head"><h2>' + fmtDate(selected) + '</h2><span class="panel-sub">' + dayEvents.length + ' ' + plural(dayEvents.length, 'событие', 'события', 'событий') + '</span></div>' +
      (dayEvents.length ? '<div class="pm-day-events">' + dayEvents.map(function (e) {
        var p = project(e.projectId);
        return '<div class="pm-day-event">' + chip(CAL_TYPE[e.type], e.type === 'milestone' ? 'accent' : e.type === 'payment' ? 'warn' : e.type === 'meeting' ? 'ok' : 'muted') + '<a href="#/app/projects/' + e.projectId + '"><b>' + esc(e.title) + '</b></a><span>' + esc((e.time ? e.time + ' · ' : '') + (p ? p.id + ' · ' + p.name : e.projectId)) + '</span></div>';
      }).join('') + '</div>' : '<p class="panel-foot">На этот день событий по выбранному фильтру нет. Нажмите на другой день или смените тип.</p>') + '</section></div>';
    return html;
  }

  /* ---------- финансовые таблицы ---------- */
  function invoiceTable(rows, id) {
    if (!rows.length) return '<p class="panel-foot">Счетов нет.</p>';
    var sorted = rows.slice().sort(function (a, b) {
      var rank = { overdue: 0, waiting: 1, paid: 2 };
      var sa = invStatus(a), sb = invStatus(b);
      if (rank[sa] !== rank[sb]) return rank[sa] - rank[sb];
      return a.due < b.due ? -1 : a.due > b.due ? 1 : 0;
    });
    return '<div class="pm-table-wrap"><table class="pm-table" id="' + (id || '') + '"><thead><tr><th>Счёт</th><th>Проект</th><th>Клиент</th><th>Сумма</th><th>Срок</th><th>Статус</th><th>Оплата</th></tr></thead><tbody>' +
      sorted.map(function (inv) {
        var p = project(inv.projectId), cl = p ? client(p.clientId) : null, st = invStatus(inv);
        var chipCls = st === 'paid' ? 'ok' : st === 'overdue' ? 'bad' : st === 'waiting' && daysTo(inv.due) <= 7 ? 'warn' : 'muted';
        var label = st === 'paid' ? 'Оплачен' : st === 'overdue' ? 'Просрочен' : 'Ожидает';
        var dueNote = st === 'paid' ? '' : st === 'overdue' ? 'просрочен на ' + Math.abs(daysTo(inv.due)) + ' ' + dayWord(Math.abs(daysTo(inv.due))) : daysTo(inv.due) === 0 ? 'сегодня' : 'через ' + daysTo(inv.due) + ' ' + dayWord(daysTo(inv.due));
        return '<tr data-invoice="' + inv.id + '"><td data-label="Счёт"><b>' + inv.id + '</b><span class="pm-sub">выставлен ' + fmtDateShort(inv.issued) + '</span></td>' +
          '<td data-label="Проект"><a class="pm-link" href="#/app/projects/' + inv.projectId + '">' + esc(p ? p.id + ' · ' + p.name : inv.projectId) + '</a></td>' +
          '<td data-label="Клиент">' + esc(cl ? cl.name : '') + '</td><td data-label="Сумма" class="pm-num"><b>' + money(inv.amount) + '</b></td>' +
          '<td data-label="Срок" class="pm-num">' + fmtDate(inv.due) + (dueNote ? '<span class="pm-sub">' + dueNote + '</span>' : '') + '</td>' +
          '<td data-label="Статус">' + chip(label, chipCls) + '</td><td data-label="Оплата">' + (inv.paidOn ? fmtDate(inv.paidOn) : '—') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  function docsTable(rows, id) {
    if (!rows.length) return '<p class="panel-foot">Документов нет.</p>';
    var sorted = rows.slice().sort(function (a, b) { return a.date > b.date ? -1 : 1; });
    return '<div class="pm-table-wrap"><table class="pm-table" id="' + (id || '') + '"><thead><tr><th>Документ</th><th>Тип</th><th>Проект</th><th>Статус</th><th>Дата</th></tr></thead><tbody>' +
      sorted.map(function (d) {
        var p = project(d.projectId);
        var cls = d.status === 'signed' ? 'ok' : d.status === 'overdue' ? 'bad' : d.status === 'review' ? 'warn' : 'muted';
        return '<tr data-doc="' + d.id + '"><td data-label="Документ"><b>' + esc(d.title) + '</b><span class="pm-sub">' + d.id + ' · ' + d.type + ' · ' + d.version + '</span></td>' +
          '<td data-label="Тип">' + esc(d.type) + '</td><td data-label="Проект"><a class="pm-link" href="#/app/projects/' + d.projectId + '">' + esc(p ? p.id + ' · ' + p.name : d.projectId) + '</a></td>' +
          '<td data-label="Статус">' + chip(DOC_STATUS[d.status], cls) + '</td><td data-label="Дата" class="pm-num">' + fmtDate(d.date) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  function viewFinance() {
    var all = scopedInvoices();
    var base = all.filter(function (i) { return state.invoiceProject === 'all' || i.projectId === state.invoiceProject; });
    var counts = { all: base.length, overdue: 0, waiting: 0, paid: 0 };
    base.forEach(function (i) { counts[invStatus(i)] += 1; });
    var list = base.filter(function (i) { return state.invoiceFilter === 'all' || invStatus(i) === state.invoiceFilter; });
    var fin = invoiceStats(all), pt = portfolioTotals(scopedProjects());
    var title = 'Финансы: счета, дебиторка и освоение';
    var lead = 'Счета по вашему контуру проектов, сроки оплаты и освоение бюджета. Суммы — вымышленные демо-данные, не бухгалтерская отчётность.';
    var html = viewHead('Деньги · контроль оплат', title, lead);
    html += '<p class="pm-demo-strip">Демо: счета, оплаты и бюджеты вымышлены. Никаких платежей страница не проводит и никуда не отправляет.</p>';
    html += '<div class="pm-pay-cards"><div><span>Получено</span><b>' + money(fin.paid) + '</b><i>' + fin.paidCount + ' ' + dateWord(fin.paidCount) + ' оплачено</i></div>' +
      '<div><span>Дебиторка</span><b>' + money(fin.open) + '</b><i>' + fin.openCount + ' открытых ' + dateWord(fin.openCount) + '</i></div>' +
      '<div><span>Просрочено</span><b>' + money(fin.overdue) + '</b><i>' + fin.overdueCount + ' ' + dateWord(fin.overdueCount) + ' · ' + (fin.overdueCount ? 'INV-049' : 'нет') + '</i></div>' +
      '<div><span>Ближайшие 30 дней</span><b>' + money(fin.soon) + '</b><i>' + fin.soonCount + ' ' + plural(fin.soonCount, 'платёж', 'платежа', 'платежей') + ' до ' + fmtDateShort(isoAddDays(META.today, 30)) + '</i></div></div>';
    html += '<p class="pm-foot-note">' + (canSeeMargin() ? 'Маржа портфеля (демо): ' + pct(pt.margin) + ' = (договоры − освоено) / договоры.' : 'Маржа скрыта для роли «Руководитель проекта». Освоение бюджета — ' + pct(pt.spentPct) + '.') + '</p>';
    html += '<div class="pm-toolbar"><div class="pm-filters" role="group" aria-label="Фильтр счетов">' +
      btnChip(state.invoiceFilter === 'all', 'pm-invoice-filter', 'data-filter="all"', 'Все · ' + counts.all) +
      btnChip(state.invoiceFilter === 'overdue', 'pm-invoice-filter', 'data-filter="overdue"', 'Просрочено · ' + counts.overdue) +
      btnChip(state.invoiceFilter === 'waiting', 'pm-invoice-filter', 'data-filter="waiting"', 'Ожидает · ' + counts.waiting) +
      btnChip(state.invoiceFilter === 'paid', 'pm-invoice-filter', 'data-filter="paid"', 'Оплачено · ' + counts.paid) + '</div>' +
      '<div class="pm-filters"><label class="pm-field">Проект <select class="pm-select" id="pm-invoice-project"><option value="all">Все проекты</option>' + scopedProjects().map(function (p) { return '<option value="' + p.id + '"' + (state.invoiceProject === p.id ? ' selected' : '') + '>' + esc(p.id + ' · ' + p.name) + '</option>'; }).join('') + '</select></label><span class="pm-count">Показано: <b>' + list.length + '</b> из ' + base.length + '</span></div></div>';
    html += list.length ? invoiceTable(list, 'pm-invoices-table') : '<div class="empty"><b>Счетов по этому фильтру нет</b><p>Попробуйте другой статус или проект.</p><button type="button" class="btn ghost btn-sm" data-action="pm-invoice-reset">Показать все счета</button></div>';
    html += '<div class="pm-panel-grid" style="margin-top:16px"><section class="panel"><div class="panel-head"><h2>Освоение бюджета</h2><span class="panel-sub">освоено / договор</span></div>' + progressBars(scopedProjects()) + '</section>' +
      '<section class="panel"><div class="panel-head"><h2>Дебиторка по клиентам</h2><span class="panel-sub">открытые счета</span></div>' + debtorList(all) + '</section></div>';
    return html;
  }
  function debtorList(invoices) {
    var map = {};
    invoices.filter(function (i) { return !i.paidOn; }).forEach(function (i) {
      var p = project(i.projectId); if (!p) return;
      var cl = client(p.clientId); var k = cl ? cl.id : p.clientId;
      if (!map[k]) map[k] = { name: cl ? cl.name : k, open: 0, overdue: 0 };
      map[k].open += i.amount; if (invStatus(i) === 'overdue') map[k].overdue += i.amount;
    });
    var arr = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.open - a.open; });
    if (!arr.length) return '<p class="panel-foot">Открытой дебиторки нет.</p>';
    return '<div class="pm-bars">' + arr.map(function (x) {
      return '<div class="pm-bar-row"><span class="pm-bar-label">' + esc(x.name) + '</span><span class="pm-bar-track"><i style="width:' + Math.min(100, x.open / arr[0].open * 100).toFixed(1) + '%"></i></span><span class="pm-bar-value">' + money(x.open) + (x.overdue ? ' · просрочено ' + money(x.overdue) : '') + '</span></div>';
    }).join('') + '</div>';
  }

  /* ---------- тендеры ---------- */
  function viewTenders() {
    var all = scopedTenders();
    var counts = { all: all.length, preparing: 0, submitted: 0, won: 0, lost: 0 };
    all.forEach(function (t) { counts[t.status] += 1; });
    var list = all.filter(function (t) { return state.tenderFilter === 'all' || t.status === state.tenderFilter; });
    var active = all.filter(function (t) { return t.status === 'preparing' || t.status === 'submitted'; });
    var activeSum = active.reduce(function (s, t) { return s + t.amount; }, 0);
    var weighted = active.reduce(function (s, t) { return s + t.amount * t.probability; }, 0);
    var nearest = active.slice().sort(function (a, b) { return a.deadline < b.deadline ? -1 : 1; })[0];
    var title = state.role === 'owner' ? 'Тендеры: ' + all.length + ' · активных ' + active.length : 'Мои тендеры: ' + all.length;
    var html = viewHead('Развитие · тендеры', esc(title), 'Тендеры в вашем контуре: срок подачи, оценка суммы, вероятность и ответственный руководитель проекта. Вероятность — вымышленная демо-оценка.');
    html += '<div class="pm-pay-cards"><div><span>Активные</span><b>' + active.length + '</b><i>готовим или подана</i></div><div><span>Сумма активных</span><b>' + money(activeSum) + '</b><i>без выигранных и проигранных</i></div><div><span>Взвешенная воронка</span><b>' + money(weighted) + '</b><i>сумма × вероятность</i></div><div><span>Ближайший дедлайн</span><b>' + (nearest ? fmtDateShort(nearest.deadline) : '—') + '</b><i>' + (nearest ? nearest.id + ' · ' + esc(nearest.title) : 'активных нет') + '</i></div></div>';
    html += '<div class="pm-toolbar"><div class="pm-filters" role="group" aria-label="Фильтр тендеров">' + btnChip(state.tenderFilter === 'all', 'pm-tender-filter', 'data-filter="all"', 'Все · ' + counts.all) +
      Object.keys(TENDER_STATUS).map(function (st) { return btnChip(state.tenderFilter === st, 'pm-tender-filter', 'data-filter="' + st + '"', TENDER_STATUS[st] + ' · ' + counts[st]); }).join('') + '</div><span class="pm-count">Показано: <b>' + list.length + '</b> из ' + all.length + '</span></div>';
    if (!list.length) {
      html += '<div class="empty"><b>Тендеров по этому фильтру нет</b><p>Смените статус или покажите все.</p><button type="button" class="btn ghost btn-sm" data-action="pm-tender-reset">Показать все</button></div>';
    } else {
      html += '<div class="pm-tender-grid">' + list.map(function (t) {
        var cl = client(t.clientId), pm = person(t.pmId);
        var cls = t.status === 'won' ? 'ok' : t.status === 'lost' ? 'muted' : t.status === 'submitted' ? 'accent' : 'warn';
        var dl = daysTo(t.deadline);
        return '<article class="pm-tender" data-tender="' + t.id + '"><div class="pm-tender-top"><span class="project-id">' + t.id + '</span>' + chip(TENDER_STATUS[t.status], cls) + '</div><h2>' + esc(t.title) + '</h2>' +
          '<p class="project-client">' + esc(cl ? cl.name : t.clientId) + '</p><div class="pm-tender-meta"><span>Сумма: <b>' + money(t.amount) + '</b></span><span>Дедлайн: <b>' + fmtDate(t.deadline) + '</b> · ' + (dl < 0 ? 'прошёл' : dl + ' ' + dayWord(dl)) + '</span><span>Ответственный: <b>' + esc(pm ? pm.name : t.pmId) + '</b></span></div>' +
          '<div class="pm-prob"><div class="pm-prob-top"><span>Вероятность (демо-оценка)</span><span>' + Math.round(t.probability * 100) + '%</span></div><div class="pm-progress-track"><i style="width:' + Math.round(t.probability * 100) + '%"></i></div></div>' +
          (t.status === 'preparing' || t.status === 'submitted' ? '<p class="pm-foot-note">Взвешенная оценка: ' + money(t.amount * t.probability) + '</p>' : '') + '</article>';
      }).join('') + '</div>';
    }
    return html;
  }

  /* ---------- документы ---------- */
  function viewDocuments() {
    var all = scopedDocs();
    var base = all.filter(function (d) { return state.docProject === 'all' || d.projectId === state.docProject; });
    var counts = { all: base.length, signed: 0, review: 0, draft: 0, overdue: 0 };
    base.forEach(function (d) { counts[d.status] += 1; });
    var list = base.filter(function (d) { return state.docFilter === 'all' || d.status === state.docFilter; });
    var html = viewHead('Документы · обязательства', 'Документы: ' + all.length + ' в вашем контуре', 'Договоры, сметы, акты, схемы и ТУ по вашим проектам. Документы — только демо-метаданные: файлы не прикреплены и не скачиваются.');
    html += '<p class="pm-demo-strip">Демо: названия и статусы документов вымышлены. Ничего не загружается и не отправляется.</p>';
    html += '<div class="pm-toolbar"><div class="pm-filters" role="group" aria-label="Фильтр документов">' + btnChip(state.docFilter === 'all', 'pm-doc-filter', 'data-filter="all"', 'Все · ' + counts.all) +
      Object.keys(DOC_STATUS).map(function (st) { return btnChip(state.docFilter === st, 'pm-doc-filter', 'data-filter="' + st + '"', DOC_STATUS[st] + ' · ' + counts[st]); }).join('') + '</div>' +
      '<div class="pm-filters"><label class="pm-field">Проект <select class="pm-select" id="pm-doc-project"><option value="all">Все проекты</option>' + scopedProjects().map(function (p) { return '<option value="' + p.id + '"' + (state.docProject === p.id ? ' selected' : '') + '>' + esc(p.id + ' · ' + p.name) + '</option>'; }).join('') + '</select></label><span class="pm-count">Показано: <b>' + list.length + '</b> из ' + base.length + '</span></div></div>';
    html += list.length ? docsTable(list, 'pm-docs-table') : '<div class="empty"><b>Документов по этому фильтру нет</b><p>Смените статус или проект.</p><button type="button" class="btn ghost btn-sm" data-action="pm-doc-reset">Показать все</button></div>';
    return html;
  }

  /* ---------- контрагенты ---------- */
  function partyStats(c) {
    var ps = scopedProjects().filter(function (p) { return p.clientId === c.id; });
    var inv = scopedInvoices().filter(function (i) { return !i.paidOn && ps.some(function (p) { return p.id === i.projectId; }); });
    var open = inv.reduce(function (s, i) { return s + i.amount; }, 0);
    var overdue = inv.filter(function (i) { return invStatus(i) === 'overdue'; }).reduce(function (s, i) { return s + i.amount; }, 0);
    return { projects: ps, contract: ps.reduce(function (s, p) { return s + p.contract; }, 0), open: open, overdue: overdue };
  }
  function viewCounterparties() {
    var ids = scopeProjectIds();
    var visible = D.counterparties.filter(function (c) { return state.role === 'owner' || D.projects.some(function (p) { return p.clientId === c.id && ids.indexOf(p.id) !== -1; }); });
    var counts = { all: visible.length, client: 0, supplier: 0, contractor: 0 };
    visible.forEach(function (c) { counts[c.type] += 1; });
    var list = visible.filter(function (c) { return state.partyFilter === 'all' || c.type === state.partyFilter; });
    var html = viewHead('Справочник · контрагенты', 'Контрагенты: ' + visible.length + ' в вашем контуре', 'Клиенты, поставщики и подрядчики. Суммы договоров и дебиторка считаются из демо-проектов и счетов.');
    html += '<div class="pm-toolbar"><div class="pm-filters" role="group" aria-label="Фильтр контрагентов">' + btnChip(state.partyFilter === 'all', 'pm-party-filter', 'data-filter="all"', 'Все · ' + counts.all) +
      Object.keys(PARTY_TYPE).map(function (t) { return btnChip(state.partyFilter === t, 'pm-party-filter', 'data-filter="' + t + '"', PARTY_TYPE[t] + ' · ' + counts[t]); }).join('') + '</div><span class="pm-count">Показано: <b>' + list.length + '</b> из ' + visible.length + '</span></div>';
    if (!list.length) {
      html += '<div class="empty"><b>Контрагентов этого типа в вашем контуре нет</b><p>У руководителя проекта в демо только клиенты его проектов.</p><button type="button" class="btn ghost btn-sm" data-action="pm-party-reset">Показать всех</button></div>';
    } else {
      html += '<div class="pm-party-grid">' + list.map(function (c) {
        var st = partyStats(c);
        return '<article class="pm-party" data-party="' + c.id + '"><div class="party-head"><h2>' + esc(c.name) + '</h2>' + chip(PARTY_TYPE[c.type], c.type === 'client' ? 'accent' : 'muted') + '</div>' +
          '<p>' + esc(c.contact + ' · ' + c.position) + ' · ' + esc(c.city) + '</p>' +
          '<div class="party-meta"><span>Проектов: <b>' + st.projects.length + '</b></span><span>Договоры: <b>' + money(st.contract) + '</b></span><span>Дебиторка: <b>' + money(st.open) + '</b></span>' + (st.overdue ? '<span>Просрочено: <b>' + money(st.overdue) + '</b></span>' : '') + '</div>' +
          (st.projects.length ? '<p class="pm-sub">Проекты: ' + st.projects.map(function (p) { return '<a class="pm-link" href="#/app/projects/' + p.id + '">' + p.id + '</a>'; }).join(', ') + '</p>' : '<p class="pm-sub">В демо-проектах не задействован — контрагент справочника.</p>') + '</article>';
      }).join('') + '</div>';
    }
    return html;
  }

  /* ---------- отчёт ---------- */
  function viewReport() {
    var list = scopedProjects(), tasks = scopedTasks(), ms = scopedMilestones(), inv = scopedInvoices();
    var ts = taskStats(tasks), pt = portfolioTotals(list), fin = invoiceStats(inv);
    var up = upcomingMilestones(ms), next30 = up.filter(function (m) { return m.date <= isoAddDays(META.today, 30); });
    var overdue = overdueTasks(tasks);
    var actions = D.report.actions.filter(function (a) { return scopeProjectIds().indexOf(a.projectId) !== -1; });
    var roleLine = ROLES[state.role] + (state.role === 'owner' ? ' · ' + D.roles.owner.name : ' · ' + D.roles[state.role].name);
    var html = viewHead('Отчёт · портфель', 'Отчёт по портфелю на ' + fmtDate(META.today), 'Срез для ' + esc(roleLine) + '. Демо-данные, подготовлено в «Проектном хабе». Можно распечатать.');
    html += '<div class="pm-report-actions"><button type="button" class="btn btn-sm" data-action="pm-print">Печать отчёта</button></div>';
    html += '<article class="report-paper pm-report" id="pm-report"><div class="report-head"><div><p class="eyebrow">Синапс · Проектный контур</p><h2>Портфель «ПромВектор»</h2><p>Отчёт на ' + fmtDate(META.today) + ' · ' + esc(roleLine) + '</p></div><div><span class="demo-badge">ДЕМО · данные вымышленные</span></div></div>';
    html += '<div class="report-kpis"><div><span>Портфель</span><b>' + money(pt.contract) + '</b><i>' + list.length + ' ' + projWord(list.length) + '</i></div><div><span>Освоено</span><b>' + money(pt.spent) + '</b><i>' + pct(pt.spentPct) + ' портфеля</i></div><div><span>Получено</span><b>' + money(pt.received) + '</b><i>' + pct(pt.receivedPct) + ' портфеля</i></div><div><span>Дебиторка</span><b>' + money(fin.open) + '</b><i>просрочено ' + money(fin.overdue) + '</i></div></div>';
    html += '<div class="report-section"><h3>Коротко</h3><ul class="report-list">' +
      '<li><b>Проекты:</b> ' + list.length + ' ' + projWord(list.length) + '; в стадии «Реализация» — ' + list.filter(function (p) { return p.stage === 'realization'; }).length + ', «Проектирование» — ' + list.filter(function (p) { return p.stage === 'design'; }).length + ', «Приёмка» — ' + list.filter(function (p) { return p.stage === 'acceptance'; }).length + '. Под риском — ' + list.filter(function (p) { return p.risk !== 'low'; }).length + '.</li>' +
      '<li><b>Задачи:</b> ' + ts.all + ', просрочено ' + ts.overdue + ', сегодня ' + ts.today + ', готово ' + ts.done + '. Подзадач в демо: 4.</li>' +
      '<li><b>Вехи:</b> ' + next30.length + ' в ближайшие 30 дней; ближайшая — ' + (up.length ? esc(up[0].title) + ' (' + fmtDate(up[0].date) + ')' : 'нет') + '.</li>' +
      '<li><b>Деньги:</b> открыто ' + fin.openCount + ' ' + dateWord(fin.openCount) + ' на ' + money(fin.open) + ', просрочено ' + money(fin.overdue) + '.' + (canSeeMargin() ? ' Маржа портфеля (демо) — ' + pct(pt.margin) + '.' : ' Маржа скрыта для роли «Руководитель проекта».') + '</li></ul></div>';
    html += '<div class="report-section"><h3>Проекты</h3><div class="table-wrap"><table class="report-table"><thead><tr><th>Проект</th><th>Стадия</th><th>Готовность</th><th>Договор</th><th>Освоено</th><th>Получено</th><th>Риск</th></tr></thead><tbody>' +
      list.map(function (p) {
        var rcls = riskColor(p.risk);
        return '<tr><td><b>' + esc(p.id + ' · ' + p.name) + '</b><br><span class="pm-sub">' + esc((client(p.clientId) || {}).name || '') + ' · ' + esc((person(p.pmId) || {}).name || '') + '</span></td><td>' + esc(stageLabel(p.stage)) + '</td><td>' + p.progress + '%</td><td class="pm-num">' + money(p.contract) + '</td><td class="pm-num">' + money(p.spent) + '</td><td class="pm-num">' + money(p.received) + '</td><td>' + chip(RISK[p.risk], rcls) + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
    html += '<div class="report-section report-two"><div><h3>Просроченные задачи</h3>' + (overdue.length ? '<ul class="report-list">' + overdue.map(function (t) { var p = project(t.projectId), a = person(t.assigneeId); return '<li><b>' + esc(t.title) + '</b> — ' + esc(p ? p.id : '') + ', ' + esc(a ? a.name : '') + ', срок ' + fmtDate(t.due) + ' (просрочено ' + Math.abs(daysTo(t.due)) + ' ' + dayWord(Math.abs(daysTo(t.due))) + ').</li>'; }).join('') + '</ul>' : '<p class="report-note">Просроченных задач нет.</p>') + '</div>' +
      '<div><h3>Ближайшие вехи</h3>' + (up.length ? '<ul class="report-list">' + up.slice(0, 5).map(function (m) { return '<li><b>' + fmtDateShort(m.date) + ' · ' + esc(m.title) + '</b> — ' + esc(project(m.projectId) ? project(m.projectId).id : '') + ', ' + milestoneDays(m.date) + '.</li>'; }).join('') + '</ul>' : '<p class="report-note">Вех впереди нет.</p>') + '</div></div>';
    html += '<div class="report-section"><h3>Что требует решения</h3>' + (actions.length ? '<ul class="report-list">' + actions.map(function (a) { return '<li>' + esc(a.text) + '</li>'; }).join('') + '</ul>' : '<p class="report-note">Решений, требующих внимания, нет.</p>') + '</div>';
    html += '<div class="report-section report-decision"><h3>Решение собственника</h3><p>Утвердить фокус на просроченной поставке по P-03 и приёмке P-05 до 30.12; поручить РОПу проверить ответ по ТУ на P-04 до 31.12. Суммы и сроки — вымышленные демо-данные.</p></div>';
    html += '<p class="report-foot">Демо-отчёт. Компания «ПромВектор», люди, суммы, счета и события вымышлены; совпадения случайны. Дата среза — ' + fmtDate(META.today) + '. Источник — демо-набор «Проектный контур».</p></article>';
    return html;
  }

  /* ---------- обработчики ---------- */
  function resetScrollTop() { window.scrollTo(0, 0); }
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
    if (action === 'landing-role') { state.landingRole = t.getAttribute('data-landing-role'); save(); applyLandingRole(); return; }
    if (action === 'open-app') {
      var role = t.getAttribute('data-role') || state.landingRole || 'owner';
      state.role = ROLES[role] ? role : 'owner'; save(); syncRoleButtons();
      if (location.hash === '#/app/dashboard') handleRoute(); else location.hash = '#/app/dashboard';
      return;
    }
    if (action === 'set-role') { setRole(t.getAttribute('data-role')); return; }
    if (action === 'toggle-menu') { if (sidebarEl.classList.contains('open')) closeMenu(); else openMenu(); return; }
    if (action === 'close-menu') { closeMenu(); return; }
    if (action === 'pm-project-stage') { state.projectStage = t.getAttribute('data-stage'); rerender(); return; }
    if (action === 'pm-project-reset') { state.projectStage = 'all'; state.projectSearch = ''; state.projectPm = 'all'; rerender(); return; }
    if (action === 'pm-task-filter') { state.taskFilter = t.getAttribute('data-filter'); rerender(); return; }
    if (action === 'pm-task-reset') { state.taskFilter = 'all'; state.taskProject = 'all'; state.taskAssignee = 'all'; rerender(); return; }
    if (action === 'pm-invoice-filter') { state.invoiceFilter = t.getAttribute('data-filter'); rerender(); return; }
    if (action === 'pm-invoice-reset') { state.invoiceFilter = 'all'; state.invoiceProject = 'all'; rerender(); return; }
    if (action === 'pm-doc-filter') { state.docFilter = t.getAttribute('data-filter'); rerender(); return; }
    if (action === 'pm-doc-reset') { state.docFilter = 'all'; state.docProject = 'all'; rerender(); return; }
    if (action === 'pm-tender-filter') { state.tenderFilter = t.getAttribute('data-filter'); rerender(); return; }
    if (action === 'pm-tender-reset') { state.tenderFilter = 'all'; rerender(); return; }
    if (action === 'pm-party-filter') { state.partyFilter = t.getAttribute('data-filter'); rerender(); return; }
    if (action === 'pm-party-reset') { state.partyFilter = 'all'; rerender(); return; }
    if (action === 'pm-cal-month') { state.calendarMonth = t.getAttribute('data-month'); state.calendarDay = null; state.calendarType = 'all'; rerender(); return; }
    if (action === 'pm-cal-type') { state.calendarType = t.getAttribute('data-type'); rerender(); return; }
    if (action === 'pm-cal-day') { state.calendarDay = t.getAttribute('data-day'); rerender(); return; }
    if (action === 'pm-print') { window.print(); return; }
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.id === 'pm-project-pm') { state.projectPm = t.value; rerender(); return; }
    if (t.id === 'pm-task-project') { state.taskProject = t.value; rerender(); return; }
    if (t.id === 'pm-task-assignee') { state.taskAssignee = t.value; rerender(); return; }
    if (t.id === 'pm-invoice-project') { state.invoiceProject = t.value; rerender(); return; }
    if (t.id === 'pm-doc-project') { state.docProject = t.value; rerender(); return; }
  });
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'pm-project-search') {
      state.projectSearch = t.value;
      rerender();
      var el = document.getElementById('pm-project-search');
      if (el) { el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch (err) {} }
    }
  });

  /* ---------- появление секций обложки и слоган ---------- */
  function initLanding() {
    var els = document.querySelectorAll('.reveal');
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) { entry.target.classList.add('in'); io.unobserve(entry.target); }
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.1 });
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
    applyLandingRole();
    syncRoleButtons();
    initLanding();
    handleRoute();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
