/* Skkytop site script: header, mobile menu, quote modal, scroll reveal, count-up, sliders.
   Loaded on every page from partials/footer.html. Kept in its own scope because
   older pages declare globals such as PROJECT_ID. */
(function () {
  'use strict';
  var LEAD_ENDPOINT = 'https://studio.b2botix.ai/api/leads';
  var PROJECT = 'skkytop';
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- header: scrolled state, mobile menu, submenu ---------- */
  var header = document.getElementById('siteHeader');
  if (header) {
    var onScroll = function () { header.classList.toggle('is-scrolled', window.scrollY > 24); };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    var toggle = header.querySelector('.sh-toggle');
    var setMenu = function (open) {
      header.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.querySelector('.sr-only').textContent = open ? 'Close menu' : 'Open menu';
      document.documentElement.style.overflow = open ? 'hidden' : '';
    };
    toggle.addEventListener('click', function () { setMenu(!header.classList.contains('is-open')); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && header.classList.contains('is-open')) { setMenu(false); toggle.focus(); }
    });
    header.querySelectorAll('.sh-nav a').forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });

    header.querySelectorAll('.sh-sub-toggle').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var li = btn.closest('.sh-has-sub');
        var open = !li.classList.contains('is-open');
        li.classList.toggle('is-open', open);
        btn.setAttribute('aria-expanded', String(open));
      });
    });

    // mark the current page in the menu
    var path = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
    header.querySelectorAll('.sh-menu a[href]').forEach(function (a) {
      var href = a.getAttribute('href').replace(/\/$/, '') || '/';
      if (href === path) a.setAttribute('aria-current', 'page');
    });
  }

  /* ---------- Get a Quote modal ---------- */
  var modal = document.getElementById('quoteModal');
  if (modal && typeof modal.showModal === 'function') {
    var form = modal.querySelector('form');
    var status = modal.querySelector('.form-status');
    var productSelect = form.elements.product;

    document.addEventListener('click', function (e) {
      var trigger = e.target.closest('[data-quote]');
      if (!trigger) return;
      e.preventDefault();
      if (header) header.classList.remove('is-open');
      document.documentElement.style.overflow = '';
      var slug = trigger.getAttribute('data-quote');
      if (slug && productSelect.querySelector('option[value="' + slug + '"]')) productSelect.value = slug;
      status.textContent = '';
      status.className = 'form-status';
      modal.showModal();
    });
    modal.querySelector('.qm-close').addEventListener('click', function () { modal.close(); });
    modal.addEventListener('click', function (e) { if (e.target === modal) modal.close(); }); // backdrop

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = form.elements;
      var productLabel = productSelect.options[productSelect.selectedIndex].text;
      var payload = {
        projectId: PROJECT,
        name: f.name.value.trim(),
        email: f.email.value.trim(),
        phone: f.phone.value.trim(),
        company: f.company.value.trim(),
        message: [
          f.message.value.trim(),
          'Product of interest: ' + productLabel,
          f.quantity.value.trim() ? 'Quantity / project size: ' + f.quantity.value.trim() : '',
          f.location.value.trim() ? 'Delivery location: ' + f.location.value.trim() : '',
          'Source: Get a Quote popup (' + location.pathname + ')'
        ].filter(Boolean).join('\n')
      };
      submitLead(form, status, payload, function () {
        form.reset();
        setTimeout(function () { if (modal.open) modal.close(); }, 2500);
      });
    });
  }

  // Shared by the quote modal and the contact form (contact.html).
  function submitLead(form, status, payload, onDone) {
    var btn = form.querySelector('[type="submit"]');
    var label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Sending…';
    fetch(LEAD_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) { return { ok: res.ok, data: data }; });
      })
      .then(function (r) {
        if (!r.ok) throw new Error((r.data && r.data.error) || 'Request failed');
        status.className = 'form-status is-ok';
        status.textContent = 'Thank you. Our team will reply with datasheets and a quote shortly.';
        if (onDone) onDone();
      })
      .catch(function () {
        status.className = 'form-status is-error';
        status.textContent = 'Could not send. Please email rahul@skkytop.com directly.';
      })
      .finally(function () { btn.disabled = false; btn.textContent = label; });
  }
  /* ---------- contact form (contact.html only) ---------- */
  var contactForm = document.getElementById('contactForm');
  if (contactForm) {
    contactForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = contactForm.elements;
      submitLead(contactForm, contactForm.querySelector('.form-status'), {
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
  var tabLinks = document.querySelectorAll('.tabbar a[href^="#"]');
  if (tabLinks.length && 'IntersectionObserver' in window) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        tabLinks.forEach(function (a) {
          a.setAttribute('aria-current', String(a.getAttribute('href') === '#' + entry.target.id));
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    tabLinks.forEach(function (a) {
      var target = document.querySelector(a.getAttribute('href'));
      if (target) spy.observe(target);
    });
  }

  /* ---------- scroll reveal + count-up ---------- */
  function countUp(el) {
    var target = parseFloat(el.getAttribute('data-count'));
    var decimals = parseInt(el.getAttribute('data-decimals') || '0', 10);
    var prefix = el.getAttribute('data-prefix') || '';
    var suffix = el.getAttribute('data-suffix') || '';
    var start = null;
    var dur = 1600;
    function frame(t) {
      if (start === null) start = t;
      var p = Math.min((t - start) / dur, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = prefix + (target * eased).toFixed(decimals) + suffix;
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  var revealEls = document.querySelectorAll('[data-reveal]');
  var counters = document.querySelectorAll('[data-count]');
  if (!('IntersectionObserver' in window) || reduceMotion) {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        if (el.hasAttribute('data-count')) countUp(el);
        else el.classList.add('is-visible');
        io.unobserve(el);
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach(function (el) { io.observe(el); });
    counters.forEach(function (el) { io.observe(el); });
  }

  document.querySelectorAll('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });

  /* ---------- slider arrows ---------- */
  document.querySelectorAll('[data-slider]').forEach(function (nav) {
    var track = document.getElementById(nav.getAttribute('data-slider'));
    if (!track) return;
    nav.querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () {
        var dir = b.hasAttribute('data-next') ? 1 : -1;
        track.scrollBy({ left: dir * track.clientWidth * 0.8, behavior: reduceMotion ? 'auto' : 'smooth' });
      });
    });
  });
})();
