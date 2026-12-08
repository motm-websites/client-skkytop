/* Skkytop site script. Loaded on every page from partials/footer.html.
   Loader, header + dropdowns, quote popup, contact form, scroll reveal, sliders,
   home hero carousel, technology hotspots, product 3D viewer, downloads filter. */
(function () {
  'use strict';
  var LEAD_ENDPOINT = 'https://studio.forgegrowth.agency/api/leads';
  var PROJECT = 'skkytop';
  var root = document.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var desktopMq = window.matchMedia('(min-width: 1101px) and (hover: hover)');
  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  /* ---------- broken images fall back to the CSS gradient behind them ---------- */
  $$('img').forEach(function (img) {
    var hide = function () { img.style.visibility = 'hidden'; };
    if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) hide();
    else img.addEventListener('error', hide);
  });

  /* ---------- page loader ---------- */
  (function () {
    var loader = document.getElementById('siteLoader');
    var done = false;
    var minMs = reduceMotion ? 300 : (root.classList.contains('loader-short') ? 500 : 1400);
    function finish() {
      if (done) return;
      done = true;
      root.classList.remove('is-loading');
      if (loader) {
        loader.classList.add('is-done');
        setTimeout(function () { loader.style.display = 'none'; }, 700);
      }
    }
    function whenReady() { setTimeout(finish, Math.max(0, minMs - performance.now())); }
    if (document.readyState === 'complete') whenReady();
    else window.addEventListener('load', whenReady);
    setTimeout(finish, Math.max(0, 2500 - performance.now())); // never longer than 2.5 s
  })();

  /* ---------- header: shrink, scroll progress, menus ---------- */
  var header = document.getElementById('siteHeader');
  if (header) {
    var ticking = false;
    var onScroll = function () {
      ticking = false;
      var y = window.scrollY;
      header.classList.toggle('is-scrolled', y > 24);
      var max = document.documentElement.scrollHeight - window.innerHeight;
      header.style.setProperty('--progress', max > 0 ? Math.min(1, y / max).toFixed(4) : 0);
    };
    onScroll();
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });

    // mobile menu
    var toggle = $('.sh-toggle', header);
    var setMenu = function (open) {
      header.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      $('.sr-only', toggle).textContent = open ? 'Close menu' : 'Open menu';
      root.classList.toggle('is-locked', open);
      if (!open) closePanels();
    };
    toggle.addEventListener('click', function () { setMenu(!header.classList.contains('is-open')); });
    $$('.sh-nav a', header).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });

    // dropdown panels: hover on desktop, click everywhere
    var items = $$('[data-panel]', header);
    var closeTimer;
    function setPanel(li, open) {
      li.classList.toggle('is-open', open);
      $('.sh-link', li).setAttribute('aria-expanded', String(open));
    }
    function closePanels(except) { items.forEach(function (li) { if (li !== except) setPanel(li, false); }); }
    items.forEach(function (li) {
      var btn = $('.sh-link', li);
      btn.addEventListener('click', function () {
        var open = !li.classList.contains('is-open');
        closePanels(li);
        setPanel(li, open);
      });
      li.addEventListener('mouseenter', function () {
        if (!desktopMq.matches) return;
        clearTimeout(closeTimer);
        closePanels(li);
        setPanel(li, true);
      });
      li.addEventListener('mouseleave', function () {
        if (!desktopMq.matches) return;
        closeTimer = setTimeout(function () { setPanel(li, false); }, 160);
      });
      li.addEventListener('focusout', function (e) {
        if (desktopMq.matches && !li.contains(e.relatedTarget)) setPanel(li, false);
      });
    });
    document.addEventListener('click', function (e) { if (desktopMq.matches && !header.contains(e.target)) closePanels(); });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var open = items.filter(function (li) { return li.classList.contains('is-open'); })[0];
      if (open && desktopMq.matches) { setPanel(open, false); $('.sh-link', open).focus(); }
      else if (header.classList.contains('is-open')) { setMenu(false); toggle.focus(); }
    });

    // mark the current page
    var path = location.pathname.replace(/\.html$/, '').replace(/\/index$/, '').replace(/\/$/, '') || '/';
    $$('.sh-menu > .sh-item > a.sh-link', header).forEach(function (a) {
      if ((a.getAttribute('href').replace(/\/$/, '') || '/') === path) a.setAttribute('aria-current', 'page');
    });
    items.forEach(function (li) {
      var id = $('.sh-link', li).getAttribute('aria-controls');
      if ((id === 'panelCompany' && /^\/(company|about|manufacturing)/.test(path)) || (id === 'panelProducts' && /^\/products/.test(path))) {
        $('.sh-link', li).setAttribute('aria-current', 'page');
      }
    });
  }

  /* ---------- quote popup + contact form (the only two forms) ---------- */
  function submitLead(form, status, payload, onDone) {
    var btn = $('[type="submit"]', form);
    var label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Sending…';
    fetch(LEAD_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) { return { ok: res.ok, data: data }; });
      })
      .then(function (r) {
        if (!r.ok) throw new Error((r.data && r.data.error) || 'Request failed');
        status.className = 'form-status is-ok';
        status.textContent = 'Thank you. Our team will reply shortly.';
        if (onDone) onDone();
      })
      .catch(function () {
        status.className = 'form-status is-error';
        status.textContent = 'Could not send. Please email rahul@skkytop.com directly.';
      })
      .finally(function () { btn.disabled = false; btn.textContent = label; });
  }

  var modal = document.getElementById('quoteModal');
  if (modal && typeof modal.showModal === 'function') {
    var form = $('form', modal);
    var status = $('.form-status', modal);
    var productSelect = form.elements.product;
    document.addEventListener('click', function (e) {
      var trigger = e.target.closest('[data-quote]');
      if (!trigger) return;
      e.preventDefault();
      if (header && header.classList.contains('is-open')) $('.sh-toggle', header).click();
      var slug = trigger.getAttribute('data-quote');
      productSelect.value = slug && productSelect.querySelector('option[value="' + slug + '"]') ? slug : '';
      status.textContent = '';
      status.className = 'form-status';
      modal.showModal();
    });
    $('.qm-close', modal).addEventListener('click', function () { modal.close(); });
    modal.addEventListener('click', function (e) { if (e.target === modal) modal.close(); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = form.elements;
      submitLead(form, status, {
        projectId: PROJECT,
        name: f.name.value.trim(),
        email: f.email.value.trim(),
        phone: f.phone.value.trim(),
        company: f.company.value.trim(),
        message: [
          f.message.value.trim(),
          'Product of interest: ' + productSelect.options[productSelect.selectedIndex].text,
          f.quantity.value.trim() ? 'Quantity / project size: ' + f.quantity.value.trim() : '',
          f.location.value.trim() ? 'Delivery location: ' + f.location.value.trim() : '',
          'Source: Get a Quote popup (' + location.pathname + ')'
        ].filter(Boolean).join('\n')
      }, function () {
        form.reset();
        setTimeout(function () { if (modal.open) modal.close(); }, 2500);
      });
    });
  }

  var contactForm = document.getElementById('contactForm');
  if (contactForm) {
    contactForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = contactForm.elements;
      submitLead(contactForm, $('.form-status', contactForm), {
        projectId: PROJECT,
        name: f.name.value.trim(),
        email: f.email.value.trim(),
        phone: f.phone.value.trim(),
        company: f.company.value.trim(),
        message: [
          f.message.value.trim(),
          f.country.value.trim() ? 'Country: ' + f.country.value.trim() : '',
          'Source: Contact form'
        ].filter(Boolean).join('\n')
      }, function () { contactForm.reset(); });
    });
  }

  /* ---------- in-page tab bar: highlight the section in view ---------- */
  var tabLinks = $$('.tabbar a[href^="#"]');
  if (tabLinks.length && 'IntersectionObserver' in window) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        tabLinks.forEach(function (a) {
          var on = a.getAttribute('href') === '#' + entry.target.id;
          a.setAttribute('aria-current', String(on));
          if (on && a.parentNode.parentNode.scrollTo) a.parentNode.parentNode.scrollTo({ left: a.offsetLeft - 16, behavior: 'smooth' });
        });
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    tabLinks.forEach(function (a) {
      var target = document.querySelector(a.getAttribute('href'));
      if (target) spy.observe(target);
    });
  }

  /* ---------- scroll reveal ---------- */
  var revealEls = $$('[data-reveal]');
  if (!('IntersectionObserver' in window) || reduceMotion) {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach(function (el) { io.observe(el); });
  }

  $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });

  /* ---------- horizontal sliders: arrows, mouse drag, progress ---------- */
  $$('.slider').forEach(function (track) {
    var nav = document.querySelector('[data-slider="' + track.id + '"]');
    var prev = nav && $('[data-prev]', nav);
    var next = nav && $('[data-next]', nav);
    var bar = track.parentNode.querySelector('.slider-progress i');
    function update() {
      var max = track.scrollWidth - track.clientWidth;
      if (prev) prev.disabled = track.scrollLeft <= 2;
      if (next) next.disabled = track.scrollLeft >= max - 2;
      if (bar) {
        var ratio = track.clientWidth / track.scrollWidth;
        bar.style.width = (ratio * 100) + '%';
        bar.style.transform = 'translateX(' + (max > 0 ? (track.scrollLeft / max) * ((1 - ratio) / ratio) * 100 : 0) + '%)';
      }
    }
    function step(dir) {
      var card = track.children[0];
      var w = card ? card.getBoundingClientRect().width + 24 : track.clientWidth * .8;
      track.scrollBy({ left: dir * w, behavior: reduceMotion ? 'auto' : 'smooth' });
    }
    if (prev) prev.addEventListener('click', function () { step(-1); });
    if (next) next.addEventListener('click', function () { step(1); });
    track.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();

    var startX = 0, startLeft = 0, down = false, moved = false;
    track.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      down = true; moved = false; startX = e.clientX; startLeft = track.scrollLeft;
    });
    window.addEventListener('pointermove', function (e) {
      if (!down) return;
      var dx = e.clientX - startX;
      if (!moved && Math.abs(dx) > 6) { moved = true; track.classList.add('is-dragging'); }
      if (moved) track.scrollLeft = startLeft - dx;
    });
    window.addEventListener('pointerup', function () {
      if (!down) return;
      down = false;
      if (moved) {
        track.classList.remove('is-dragging');
        var card = track.children[0];
        var w = card ? card.getBoundingClientRect().width + 24 : 1;
        track.scrollTo({ left: Math.round(track.scrollLeft / w) * w, behavior: 'smooth' });
      }
    });
    track.addEventListener('click', function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    track.addEventListener('dragstart', function (e) { e.preventDefault(); });
  });

  /* ---------- home hero carousel ---------- */
  var hero = $('[data-hero]');
  if (hero) {
    var slides = $$('.hero__slide', hero);
    var texts = $$('.hero__text', hero);
    var dots = $$('.hero__dot', hero);
    var MS = 6000;
    var current = 0, timer;
    hero.style.setProperty('--hero-ms', MS + 'ms');
    function show(n) {
      current = (n + slides.length) % slides.length;
      slides.forEach(function (s, i) { s.classList.toggle('is-active', i === current); });
      texts.forEach(function (t, i) { t.classList.toggle('is-active', i === current); t.setAttribute('aria-hidden', String(i !== current)); });
      dots.forEach(function (d, i) {
        d.classList.remove('is-active');
        d.classList.toggle('is-done', i < current);
        d.setAttribute('aria-current', String(i === current));
      });
      void hero.offsetWidth; // restart the progress fill
      dots[current].classList.add('is-active');
      clearTimeout(timer);
      timer = setTimeout(function () { show(current + 1); }, MS);
    }
    dots.forEach(function (d, i) { d.addEventListener('click', function () { show(i); }); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { clearTimeout(timer); hero.classList.add('is-paused'); }
      else { hero.classList.remove('is-paused'); show(current); }
    });
    show(0);
  }

  /* ---------- technology hotspots (home) ---------- */
  var tech = $('[data-tech]');
  if (tech) {
    var techItems = $$('.tech__item', tech);
    var spots = $$('.hotspot', tech);
    var list = $('.tech__list', tech);
    var active = 0, auto = null, interacted = false;
    function setTech(i, fromAuto) {
      active = i;
      techItems.forEach(function (el, k) { el.classList.toggle('is-active', k === i); el.setAttribute('aria-pressed', String(k === i)); });
      spots.forEach(function (el, k) { el.classList.toggle('is-active', k === i); el.setAttribute('aria-pressed', String(k === i)); });
      if (fromAuto && list.scrollWidth > list.clientWidth + 4) list.scrollTo({ left: techItems[i].offsetLeft - list.offsetLeft, behavior: 'smooth' });
    }
    function stopAuto() { interacted = true; clearInterval(auto); }
    function bind(el, i) {
      el.addEventListener('click', function () { stopAuto(); setTech(i); });
      el.addEventListener('mouseenter', function () { if (desktopMq.matches) { stopAuto(); setTech(i); } });
      el.addEventListener('focus', function () { stopAuto(); setTech(i); });
    }
    techItems.forEach(bind);
    spots.forEach(bind);
    list.addEventListener('touchstart', stopAuto, { passive: true });
    setTech(0);
    if (!reduceMotion && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          clearInterval(auto);
          if (entry.isIntersecting && !interacted) auto = setInterval(function () { setTech((active + 1) % techItems.length, true); }, 4000);
        });
      }, { threshold: 0.35 }).observe(tech);
    }
  }

  /* ---------- product 3D viewer (CSS 3D, drag to rotate) ---------- */
  $$('[data-viewer]').forEach(function (viewer) {
    var scene = $('.viewer__scene', viewer);
    var panel = $('.panel3d', viewer);
    var ry = -24, rx = 4, dragging = false, lastX = 0, lastY = 0, lastTouch = 0, inView = true;
    function size() {
      panel.style.setProperty('--w', scene.offsetWidth + 'px');
      panel.style.setProperty('--h', scene.offsetHeight + 'px');
    }
    size();
    if ('ResizeObserver' in window) new ResizeObserver(size).observe(scene);
    function render() {
      panel.style.setProperty('--ry', ry.toFixed(2) + 'deg');
      panel.style.setProperty('--rx', rx.toFixed(2) + 'deg');
      var a = ((ry % 360) + 360) % 360;
      panel.style.setProperty('--sheen', (((a + 180) % 360) / 360 * 240 - 120).toFixed(1) + '%');
    }
    viewer.addEventListener('pointerdown', function (e) {
      dragging = true; lastX = e.clientX; lastY = e.clientY;
      viewer.classList.add('is-dragging');
      viewer.setPointerCapture(e.pointerId);
    });
    viewer.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      ry += (e.clientX - lastX) * 0.45;
      rx = Math.max(-18, Math.min(18, rx - (e.clientY - lastY) * 0.2));
      lastX = e.clientX; lastY = e.clientY; lastTouch = performance.now();
      render();
    });
    var end = function () { dragging = false; viewer.classList.remove('is-dragging'); lastTouch = performance.now(); };
    viewer.addEventListener('pointerup', end);
    viewer.addEventListener('pointercancel', end);
    viewer.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault(); ry += e.key === 'ArrowLeft' ? -15 : 15; lastTouch = performance.now(); render();
      }
    });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { inView = en[0].isIntersecting; }).observe(viewer);
    render();
    if (reduceMotion) return;
    (function loop() {
      if (inView && !dragging && performance.now() - lastTouch > 2500) {
        ry += 0.12;
        rx += (4 - rx) * 0.02;
        render();
      }
      requestAnimationFrame(loop);
    })();
  });

  /* ---------- "Coming soon" documents (certificates without a PDF yet): small toast ---------- */
  var toastEl, toastTimer;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); }, 4000);
  }
  document.addEventListener('click', function (e) {
    var soon = e.target.closest('[data-soon]');
    if (soon) toast(soon.getAttribute('data-soon') + ': coming soon. Use Request Documents below and we will email it to you.');
  });

  /* ---------- downloads filter ---------- */
  var dlTabs = $('[data-dl-tabs]');
  if (dlTabs) {
    var buttons = $$('button', dlTabs);
    var groups = $$('[data-group]');
    function filter(f) {
      buttons.forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-filter') === f)); });
      groups.forEach(function (g) { g.hidden = f !== 'all' && g.getAttribute('data-group') !== f; });
    }
    buttons.forEach(function (b) { b.addEventListener('click', function () { filter(b.getAttribute('data-filter')); }); });
    var fromHash = { '#datasheets': 'datasheet', '#certificates': 'certificate' }[location.hash];
    filter(fromHash || 'all');
  }
})();
