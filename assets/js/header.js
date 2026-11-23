/* Site header (always visible): scrolled / pill state, scroll progress bar,
   mobile menu, Products dropdown, current-page link. Styles: "2b. Header" in main.css. */
(function () {
  'use strict';
  var header = document.getElementById('siteHeader');
  if (!header) return;
  var toggle = header.querySelector('.sh-toggle');
  var root = document.documentElement;

  // stagger index for the load / mobile-open animations
  header.querySelectorAll('.sh-menu > li').forEach(function (li, i) { li.style.setProperty('--i', i); });

  /* ---------- scroll: scrolled state + progress (one rAF per frame) ---------- */
  var ticking = false;
  function update() {
    ticking = false;
    var y = window.scrollY;
    var max = root.scrollHeight - window.innerHeight;
    header.classList.toggle('is-scrolled', y > 20);
    header.style.setProperty('--progress', max > 0 ? Math.min(y / max, 1) : 0);
  }
  function onScroll() {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  update();

  /* ---------- mobile menu ---------- */
  function setMenu(open) {
    header.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.querySelector('.sr-only').textContent = open ? 'Close menu' : 'Open menu';
    root.style.overflow = open ? 'hidden' : '';
  }
  toggle.addEventListener('click', function () { setMenu(!header.classList.contains('is-open')); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && header.classList.contains('is-open')) { setMenu(false); toggle.focus(); }
  });
  header.querySelectorAll('.sh-nav a').forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
  // "Get a Quote" opens the modal (main.js); close the menu behind it
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-quote]') && header.classList.contains('is-open')) setMenu(false);
  });

  /* ---------- Products dropdown (click/tap; hover and focus are CSS) ---------- */
  header.querySelectorAll('.sh-sub-toggle').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var li = btn.closest('.sh-has-sub');
      var open = !li.classList.contains('is-open');
      li.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', String(open));
    });
  });

  /* ---------- mark the current page ---------- */
  var path = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
  header.querySelectorAll('.sh-menu a[href]').forEach(function (a) {
    var href = a.getAttribute('href').replace(/\/$/, '') || '/';
    if (href === path) a.setAttribute('aria-current', 'page');
  });
})();
