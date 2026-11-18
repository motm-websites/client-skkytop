#!/usr/bin/env node
// Build: node scripts/build.js
// 1. Generates /products and /products/<slug> pages from data/products.json (the single product source).
// 2. Stamps the home-page product preview between <!-- products-preview:start/end --> markers.
// 3. Stamps partials/header.html and partials/footer.html into every page (same as the deploy does).
// 4. Fails if any internal link points to a page or file that does not exist.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const write = (p, s) => {
  fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true });
  fs.writeFileSync(path.join(root, p), s);
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const { common, products } = JSON.parse(read('data/products.json'));
const fullName = (p) => `${p.name} ${p.range}`;
const url = (p) => `/products/${p.slug}`;
const datasheet = (p) => `/datasheets/${p.slug}.pdf`;
const efficiency = (p) => p.efficiency || 'See datasheet';

// ---------- shared page shell ----------
const MARK = {
  header: ['<!-- lpb-header:start — edit partials/header.html, not this block -->', '<!-- lpb-header:end -->'],
  footer: ['<!-- lpb-footer:start — edit partials/footer.html, not this block -->', '<!-- lpb-footer:end -->'],
};
const shell = ({ title, description, canonical, image, body }) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="theme-color" content="#0a3fa8">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:type" content="website">
  <!-- DEPLOY STEP: replace the two placeholders below with the absolute live URL -->
  <meta property="og:url" content="https://YOUR_LIVE_DOMAIN${canonical}">
  <meta property="og:image" content="https://YOUR_LIVE_DOMAIN${image}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/assets/product-page.css">
</head>
<body>
${MARK.header[0]}
${MARK.header[1]}

  <a href="#main" class="skip-link">Skip to main content</a>
  <div class="env-bg" aria-hidden="true"></div>

  <main id="main" tabindex="-1">
${body}
  </main>

  <script>
    (function () {
      var els = document.querySelectorAll('.reveal');
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!('IntersectionObserver' in window) || reduce) { els.forEach(function (el) { el.classList.add('in'); }); return; }
      var obs = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); obs.unobserve(e.target); } });
      }, { threshold: 0.12 });
      els.forEach(function (el) { obs.observe(el); });
    })();
  </script>

${MARK.footer[0]}
${MARK.footer[1]}
</body>
</html>
`;

// ---------- product card (used on /products and the home page) ----------
const card = (p, i, indent = '      ') => `${indent}<article class="product-card reveal reveal-delay-${(i % 3) + 1}">
${indent}  <div class="product-card-img">
${indent}    <img src="${p.image}" alt="${esc(fullName(p))} ${esc(p.technology)} solar module" loading="lazy">
${indent}  </div>
${indent}  <div class="product-card-body">
${indent}    <span class="product-tag">${esc(p.technology)}</span>
${indent}    <h3><a href="${url(p)}">${esc(fullName(p))}</a></h3>
${indent}    <p>${esc(p.cells)} · ${esc(efficiency(p))} efficiency · ${esc(p.dimensions)} · ${esc(p.weight)}</p>
${indent}    <div class="product-card-actions">
${indent}      <a href="${url(p)}" class="btn btn-primary" style="font-size:0.85rem;padding:0.6rem 1.1rem;">View Details</a>
${indent}      <a href="${datasheet(p)}" class="btn btn-secondary" style="font-size:0.85rem;padding:0.6rem 1.1rem;">Datasheet</a>
${indent}    </div>
${indent}  </div>
${indent}</article>`;
const grid = (indent) => products.map((p, i) => card(p, i, indent)).join('\n');

// ---------- /products ----------
const listing = shell({
  title: 'ACE Series Solar Modules | Skkytop Rise Pvt. Ltd.',
  description: 'All five Skkytop ACE Series modules, from the 540 Wp Mono PERC ACE to the 650 Wp bifacial N-Type TOPCon ACE MAX. 12-year product and 30-year linear performance warranty.',
  canonical: '/products',
  image: '/assets/ace-max.jpg',
  body: `    <section class="page-hero" id="products-hero" aria-label="ACE Series products" style="min-height:52svh;">
      <div class="page-hero-bg" aria-hidden="true" style="background-image:url('/assets/hero-bg.jpg');"></div>
      <div class="page-hero-scrim" aria-hidden="true"></div>
      <div class="page-hero-content">
        <div class="page-hero-inner">
          <p class="page-hero-kicker">ACE Series · Made in India</p>
          <h1>ACE Series <span class="accent-word">Solar Modules</span></h1>
          <p class="hero-body">Five modules from 540 Wp to 650 Wp. Every one is EL tested pre and post lamination, flash tested before dispatch, and covered by a 12-year product and 30-year linear performance warranty.</p>
        </div>
      </div>
    </section>

    <section class="specs-section" id="products-list" aria-label="All products">
      <div class="specs-inner">
        <div class="products-grid">
${grid('          ')}
        </div>
      </div>
    </section>`,
});
write('products.html', listing);

// ---------- /products/<slug> ----------
const pill = (t) => `<span class="product-tag" style="margin:0 0.4rem 0.5rem 0;">${esc(t)}</span>`;
for (const p of products) {
  const rows = [
    ['Power Range', p.range],
    ['Technology', p.technology],
    ['Cell Count', p.cells],
    ['Max Module Efficiency', efficiency(p)],
    ['Dimensions', p.dimensions],
    ['Weight', p.weight],
    ['Product Warranty', common.productWarranty],
    ['Performance Warranty', common.performanceWarranty],
    ...p.extraSpecs,
  ];
  const page = shell({
    title: p.title,
    description: `${p.summary} ${common.productWarranty} and ${common.performanceWarranty}. Download the datasheet.`,
    canonical: url(p),
    image: p.heroImage,
    body: `    <section class="page-hero" id="product-hero" aria-label="${esc(fullName(p))}">
      <div class="page-hero-bg" aria-hidden="true" style="background-image:url('${p.heroImage}');"></div>
      <div class="page-hero-scrim" aria-hidden="true"></div>
      <div class="page-hero-content">
        <div class="page-hero-inner">
          <p class="page-hero-kicker">${esc(p.technology)} · Made in India</p>
          <h1>${esc(p.name)} <span class="accent-word">${esc(p.range)}</span></h1>
          <div class="hero-stats-row" role="list">
            <div class="hero-stat" role="listitem"><span class="hero-stat-num">${esc(p.range)}</span><span class="hero-stat-label">Power Range</span></div>
            <div class="hero-stat-divider" aria-hidden="true"></div>
            <div class="hero-stat" role="listitem"><span class="hero-stat-num">${esc(p.efficiency ? p.efficiency.replace('Up to ', '') : p.cells.replace(' cells', ''))}</span><span class="hero-stat-label">${p.efficiency ? 'Max Efficiency' : 'Cells'}</span></div>
            <div class="hero-stat-divider" aria-hidden="true"></div>
            <div class="hero-stat" role="listitem"><span class="hero-stat-num">30 Yr</span><span class="hero-stat-label">Linear Warranty</span></div>
          </div>
          <p class="hero-body">${esc(p.summary)}</p>
          <div class="page-hero-actions">
            <a href="${datasheet(p)}" class="btn btn-primary-white" download>Download Datasheet</a>
            <a href="/contact#contact-form-section" class="btn btn-ghost-white">Request a Quote</a>
          </div>
        </div>
      </div>
    </section>

    <section class="specs-section" id="product-specs" aria-labelledby="specs-heading">
      <div class="specs-inner">
        <div class="section-header reveal">
          <span class="section-kicker">Key Specifications</span>
          <h2 class="section-heading" id="specs-heading">${esc(fullName(p))} at a Glance</h2>
        </div>
        <div class="specs-layout">
          <div class="specs-image-col reveal reveal-delay-1">
            <img src="${p.image}" alt="${esc(fullName(p))} ${esc(p.technology)} solar module" width="1200" height="900" loading="lazy">
          </div>
          <div class="specs-table-col reveal reveal-delay-2">
            <table class="specs-table">
              <thead><tr><th scope="col">Parameter</th><th scope="col">Value</th></tr></thead>
              <tbody>
${rows.map(([k, v]) => `                <tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('\n')}
              </tbody>
            </table>
            <p style="margin-top:1.25rem;"><a href="${datasheet(p)}" class="btn btn-primary" download>Download Datasheet (PDF)</a></p>
          </div>
        </div>
      </div>
    </section>

    <section class="warranty-section" id="product-features" aria-labelledby="features-heading">
      <div class="warranty-inner">
        <div class="section-header reveal">
          <span class="section-kicker">Key Features</span>
          <h2 class="section-heading" id="features-heading">What You Get With ${esc(p.name)}</h2>
        </div>
        <div class="warranty-cards reveal">
${p.features.map((f) => `          <div class="warranty-card"><h3>${esc(f)}</h3></div>`).join('\n')}
        </div>
        <div class="section-header reveal" style="margin-top:3rem;">
          <span class="section-kicker">Certifications</span>
          <h3 style="margin:0.75rem 0;">Product</h3>
          <div>${common.productCertifications.map(pill).join('')}</div>
          <h3 style="margin:0.75rem 0;">Management</h3>
          <div>${common.managementCertifications.map(pill).join('')}</div>
          <h3 style="margin:0.75rem 0;">Compliance</h3>
          <div>${common.compliance.map(pill).join('')}</div>
        </div>
      </div>
    </section>

    <section class="cta-band" id="product-cta" aria-labelledby="cta-heading">
      <div class="cta-band-bg" aria-hidden="true"></div>
      <div class="cta-band-scrim" aria-hidden="true"></div>
      <div class="cta-band-inner reveal">
        <span class="section-kicker">Ready to Ship</span>
        <h2 id="cta-heading">Specify ${esc(fullName(p))} for Your Project</h2>
        <p class="cta-band-body">Every module is flash tested against rated power and EL tested pre and post lamination at our facility near western-India seaports, then shipped at 720 modules per 40 ft container.</p>
        <p class="cta-band-body">${esc(p.ctaBody)}</p>
        <div class="cta-band-actions">
          <a href="${datasheet(p)}" class="btn btn-primary-white" download>Download Datasheet</a>
          <a href="/contact#contact-form-section" class="btn btn-ghost-white">Request a Quote</a>
        </div>
      </div>
    </section>`,
  });
  write(`products/${p.slug}.html`, page);
}

// ---------- home-page preview ----------
const stampBetween = (html, name, content, file) => {
  const re = new RegExp(`(<!-- ${name}:start[^>]*-->)[\\s\\S]*?(\\s*<!-- ${name}:end -->)`);
  if (!re.test(html)) throw new Error(`${file}: missing <!-- ${name}:start/end --> markers`);
  return html.replace(re, (_, a, b) => `${a}\n${content}${b}`);
};
write('index.html', stampBetween(read('index.html'), 'products-preview', grid('      '), 'index.html'));

// ---------- partials (mirrors .lpb/preview.js stamping) ----------
const pages = [
  ...fs.readdirSync(root).filter((f) => f.endsWith('.html')),
  ...fs.readdirSync(path.join(root, 'products')).map((f) => `products/${f}`),
];
for (const type of ['header', 'footer']) {
  const partial = read(`partials/${type}.html`).trim();
  for (const f of pages) {
    const re = new RegExp(`<!--\\s*lpb-${type}:start\\b[^>]*-->[\\s\\S]*?<!--\\s*lpb-${type}:end\\b[^>]*-->`);
    const html = read(f);
    if (!re.test(html)) continue; // e.g. the products-ace-max.html redirect stub
    write(f, html.replace(re, () => `${MARK[type][0]}\n${partial}\n${MARK[type][1]}`));
  }
}

// ---------- internal link check ----------
const exists = (href) => {
  const p = decodeURI(href.split(/[?#]/)[0]).replace(/^\//, '').replace(/\/$/, '');
  if (p === '') return true;
  if (p.startsWith('datasheets/') && p.endsWith('.pdf')) return fs.existsSync(path.join(root, 'datasheets')); // PDFs added later
  return [p, `${p}.html`, `${p}/index.html`].some((c) => fs.existsSync(path.join(root, c)));
};
const broken = new Set();
for (const f of pages) {
  for (const [, href] of read(f).matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
    if (!exists(href)) broken.add(`${href}  (in ${f})`);
  }
}
console.log(`Built products.html + ${products.length} product pages; stamped ${pages.length} pages.`);
if (broken.size) {
  console.error(`Broken internal links:\n  ${[...broken].join('\n  ')}`);
  process.exit(1);
}
