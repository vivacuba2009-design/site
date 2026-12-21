/* Synaps — меню сайта: три выпадающие ветки (details) + мобильная панель. */
(function () {
  'use strict';
  var nav = document.querySelector('.nav');
  if (!nav) return;
  var toggle = nav.querySelector('.nav-toggle');
  var drops = Array.prototype.slice.call(nav.querySelectorAll('.nav-drop'));

  function closeDrops(except) {
    drops.forEach(function (d) { if (d !== except) d.open = false; });
  }
  function closeMenu() {
    nav.classList.remove('is-open');
    document.body.classList.remove('nav-open');
    if (toggle) {
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Открыть меню');
    }
    closeDrops(null);
  }

  if (toggle) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      document.body.classList.toggle('nav-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
      if (!open) closeDrops(null);
    });
  }

  drops.forEach(function (d) {
    d.addEventListener('toggle', function () {
      if (d.open) closeDrops(d);
    });
  });

  document.addEventListener('click', function (e) {
    if (!nav.contains(e.target)) closeDrops(null);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (nav.classList.contains('is-open')) closeMenu();
    else closeDrops(null);
  });

  nav.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a') : null;
    if (a && nav.classList.contains('is-open')) closeMenu();
  });
})();
