#!/usr/bin/env node
// Build: node scripts/build.js   (run after editing data/products.json or anything in partials/)
//
// 1. Generates /products and /products/<slug> from data/products.json (the single product source).
// 2. Fills generated blocks in partials (nav dropdown, footer list, quote-modal <select>).
// 3. Stamps into every page: partials/head|header|footer.html (same as the deploy does),
//    partials/cta-band.html, the certification strip, and the Home product cards.
// 4. Fails if any internal link or asset points to a file that does not exist.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const write = (p, s) => {
  fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true });
  fs.writeFileSync(path.join(root, p), s);
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const indent = (s, n) => s.split('\n').map((l) => (l ? ' '.repeat(n) + l : l)).join('\n');

const { common, products } = JSON.parse(read('data/products.json'));
const downloads = JSON.parse(read('data/downloads.json')); // single source for every PDF link
const PANEL = '/assets/Panel.webp'; // default module render; a product's "image" overrides it
const img = (p) => p.image || PANEL;
// "2278 × 1134 × 30 mm" -> [2278, 1134, 30] (length, width, thickness) for the 3D viewer
const dims = (p) => {
  const n = (p.dimensions.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  if (n.length !== 3) throw new Error(`data/products.json: ${p.slug} dimensions must be "L × W × T mm"`);
  return n;
};
const fullName = (p) => `${p.name} ${p.range}`;
const url = (p) => `/products/${p.slug}`;
const datasheetItem = (p) => {
  const d = downloads.find((x) => x.product === p.slug);
  if (!d) throw new Error(`data/downloads.json: no datasheet with "product": "${p.slug}"`);
  return d;
};
// empty pdf -> href="#" + data-pdf="", which main.js turns into a "coming soon" toast
const pdfAttrs = (d) => (d.pdf ? `href="${esc(d.pdf)}" download` : 'href="#" data-pdf=""');
const maxWp = (p) => p.range.split('–').pop().replace(' Wp', '');
const isPerc = (p) => /PERC/i.test(p.technology);
const extra = (p, key) => (p.extraSpecs.find(([k]) => k === key) || [])[1];

// icons reference the sprite inlined into every page by the header partial (see icon-sprite below)
const icon = (name, cls = 'icon') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const pill = (p) => `<span class="pill ${isPerc(p) ? 'pill--perc' : 'pill--topcon'}">${esc(p.technology)}</span>`;
// third badge: efficiency, or bifaciality where no efficiency figure is published (ACE Pro)
const effBadge = (p) => (p.efficiency
  ? { icon: 'gauge', label: 'Max efficiency', value: p.efficiency.replace('Up to ', '') }
  : { icon: 'layers', label: 'Bifaciality', value: extra(p, 'Bifaciality') });

// ---------- product card: Home, /products, "other products" slider ----------
const card = (p, i = 0) => {
  const e = effBadge(p);
  return `<article class="product-card card" data-reveal="${i % 4}">
  <div class="product-card__media">
    ${pill(p)}
    <img src="${esc(img(p))}" alt="${esc(fullName(p))} ${esc(p.technology)} solar module" width="870" height="1730" loading="lazy">
  </div>
  <div class="product-card__body">
    <h3 class="product-card__name"><a href="${url(p)}">${esc(p.name)}</a><span class="product-card__range">${esc(p.range)}</span></h3>
    <ul class="product-badges" aria-label="Key specifications">
      <li>${icon('cells')}${esc(p.cells.replace(' cells', ''))}</li>
      <li>${icon('bolt')}${esc(maxWp(p))} Wp max</li>
      <li>${icon(e.icon)}${esc(e.value)} ${e.icon === 'gauge' ? 'eff.' : 'bifacial'}</li>
    </ul>
    <div class="product-card__actions">
      <a class="btn-link" href="${url(p)}">View Details<span class="sr-only">: ${esc(fullName(p))}</span></a>
      <a class="icon-btn" ${pdfAttrs(datasheetItem(p))} aria-label="Download ${esc(fullName(p))} datasheet (PDF)">${icon('download')}</a>
    </div>
  </div>
</article>`;
};

// ---------- certification marquee ----------
const CERTS = [
  ['IEC 61215', 'Design qualification'], ['IEC 61730', 'Electrical safety'], ['IEC 62804', 'PID resistance'],
  ['IEC 61701', 'Salt mist'], ['IEC 62716', 'Ammonia'], ['IEC 61853', 'Energy rating'],
  ['IS 14286 / BIS', 'Indian standard'], ['ALMM', 'Govt. listed'], ['ISO 9001:2015', 'Quality'],
  ['ISO 14001:2015', 'Environment'], ['ISO 45001:2018', 'Health & safety'], ['NABL', 'Accredited lab'],
];
const certItems = (hidden) => CERTS.map(([n, s]) => `<span class="logo-strip__item"${hidden ? ' aria-hidden="true"' : ''}>${esc(n)} <small>${esc(s)}</small></span>`).join('\n    ');
const certStrip = `<div class="logo-strip" role="region" aria-label="Certifications: ${CERTS.map(([n]) => n).join(', ')}">
  <div class="logo-strip__track">
    ${certItems(false)}
    ${certItems(true)}
  </div>
</div>`;

// ---------- shell for generated pages ----------
const shell = ({ title, description, canonical, image, body }) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
<!-- lpb-head:start — edit partials/head.html, not this block -->
<!-- lpb-head:end -->
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="theme-color" content="#071F5C">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:type" content="website">
  <!-- DEPLOY STEP: replace the two placeholders below with the absolute live URL -->
  <meta property="og:url" content="https://YOUR_LIVE_DOMAIN${canonical}">
  <meta property="og:image" content="https://YOUR_LIVE_DOMAIN${image}">
</head>
<body class="ds">
<a href="#main" class="skip-link">Skip to main content</a>
<!-- lpb-header:start — edit partials/header.html, not this block -->
<!-- lpb-header:end -->

<main id="main" tabindex="-1">
${body}

  <!-- cta-band:start (generated by scripts/build.js from partials/cta-band.html) -->
  <!-- cta-band:end -->
</main>

<!-- lpb-footer:start — edit partials/footer.html, not this block -->
<!-- lpb-footer:end -->
</body>
</html>
`;
const breadcrumb = (items) => `<nav class="breadcrumb" aria-label="Breadcrumb"><ol>${items.map(([label, href]) => (href ? `<li><a href="${href}">${esc(label)}</a></li>` : `<li aria-current="page">${esc(label)}</li>`)).join('')}</ol></nav>`;

// ---------- download card (/downloads, /products, /insights) ----------
const downloadCard = (d, i = 0) => `<article class="dl-card card" data-type="${esc(d.type)}" data-reveal="${i % 4}">
  <div class="dl-card__thumb" aria-hidden="true">
    ${d.thumbnail ? `<img src="${esc(d.thumbnail)}" alt="" loading="lazy">` : ''}
    <span class="dl-card__pdf">${icon('file')}</span>
    <span class="dl-card__name">${esc(d.title)}</span>
  </div>
  <div class="dl-card__body">
    <h3 class="dl-card__title">${esc(d.title)}</h3>
    <p class="dl-card__meta">${esc(d.type)} · PDF</p>
    <div class="dl-card__actions">
      <a class="btn-secondary" ${pdfAttrs(d)}>${icon('download')}Download<span class="sr-only">: ${esc(d.title)}</span></a>
      ${d.pdf ? '' : '<span class="dl-card__soon">Coming soon</span>'}
    </div>
  </div>
</article>`;
const datasheets = downloads.filter((d) => d.type === 'Datasheet');
const downloadList = `<div class="dl-grid">
${indent(datasheets.map(downloadCard).join('\n'), 2)}
</div>
<div class="section-actions"><a class="btn-link" href="/downloads">View all downloads</a></div>`;

// ---------- /products ----------
const compareRows = [
  ['Power range', (p) => p.range],
  ['Technology', (p) => p.technology],
  ['Cells', (p) => p.cells],
  ['Max efficiency', (p) => p.efficiency || 'See datasheet'],
  ['Weight', (p) => p.weight],
];
write('products.html', shell({
  title: 'ACE Series Solar Modules | Skkytop Rise Pvt. Ltd.',
  description: 'All five Skkytop ACE Series modules, from the 540 Wp Mono PERC ACE to the 650 Wp bifacial N-Type TOPCon ACE MAX. Compare specs and download datasheets.',
  canonical: '/products',
  image: '/assets/ace-max-hero-bg.jpg',
  body: `  <section class="page-hero dark" aria-labelledby="pageTitle">
    <div class="page-hero__media" aria-hidden="true"><img src="/assets/ace-max-hero-bg.jpg" alt=""></div>
    <div class="container">
      ${breadcrumb([['Home', '/'], ['Products']])}
      <span class="eyebrow">ACE Series</span>
      <h1 id="pageTitle">Solar Modules for Every Project</h1>
      <p class="page-hero__intro">Five modules from 540 Wp to 650 Wp, all EL and flash tested and covered by a 12-year product and 30-year linear performance warranty.</p>
      <div class="hero-actions">
        <a class="btn-primary" href="#downloads">Download Datasheets</a>
        <button class="btn-secondary" type="button" data-quote>Get a Quote</button>
      </div>
    </div>
  </section>

  <section class="section section--soft" aria-labelledby="rangeTitle">
    <div class="container">
      <div class="section-head" data-reveal>
        <span class="eyebrow">The Range</span>
        <h2 id="rangeTitle">Mono PERC and N-Type TOPCon, One Standard</h2>
        <p>Choose by power class and cell technology. Every module is built and tested in our own facility.</p>
      </div>
      <div class="product-grid product-grid--lg">
${indent(products.map(card).join('\n'), 8)}
      </div>
    </div>
  </section>

  <section class="section" aria-labelledby="compareTitle">
    <div class="container">
      <div class="section-head" data-reveal>
        <span class="eyebrow">Compare</span>
        <h2 id="compareTitle">The ACE Series Side by Side</h2>
      </div>
      <div class="compare-wrap" data-reveal>
        <table class="compare">
          <thead>
            <tr><td></td>${products.map((p) => `<th scope="col"><a href="${url(p)}">${esc(p.name)}<small>${esc(p.range)}</small></a></th>`).join('')}</tr>
          </thead>
          <tbody>
${compareRows.map(([label, fn]) => `            <tr><th scope="row">${esc(label)}</th>${products.map((p) => `<td>${esc(fn(p))}</td>`).join('')}</tr>`).join('\n')}
          </tbody>
        </table>
      </div>
    </div>
  </section>

  <section class="section section--soft" id="downloads" aria-labelledby="downloadsTitle">
    <div class="container">
      <div class="section-head" data-reveal>
        <span class="eyebrow">Download Center</span>
        <h2 id="downloadsTitle">Product Datasheets</h2>
        <p>Electrical parameters, mechanical data and certifications for each module, as PDF.</p>
      </div>
${indent(downloadList, 6)}
    </div>
  </section>`,
}));

// ---------- /downloads ----------
const TABS = [['all', 'All'], ['Datasheet', 'Datasheets'], ['Certificate', 'Certificates']];
write('downloads.html', shell({
  title: 'Downloads: Datasheets & Certificates | Skkytop Rise Pvt. Ltd.',
  description: 'Download technical datasheets and certifications (BIS, IEC, ALMM, ISO) for the Skkytop ACE Series solar modules.',
  canonical: '/downloads',
  image: '/assets/mfg-flash-testing.jpg',
  body: `  <section class="page-hero dark" aria-labelledby="pageTitle">
    <div class="page-hero__media" aria-hidden="true"><img src="/assets/mfg-flash-testing.jpg" alt=""></div>
    <div class="container">
      ${breadcrumb([['Home', '/'], ['Downloads']])}
      <span class="eyebrow">Download Center</span>
      <h1 id="pageTitle">Datasheets &amp; Certificates</h1>
      <p class="page-hero__intro">Technical datasheets and certifications for the Skkytop ACE Series.</p>
    </div>
  </section>

  <nav class="tabbar" aria-label="Filter downloads">
    <div class="container">
      <ul>
${TABS.map(([v, label], i) => `        <li><button type="button" data-filter="${v}" aria-pressed="${i === 0}">${label}</button></li>`).join('\n')}
      </ul>
    </div>
  </nav>

  <section class="section section--soft" aria-label="Files">
    <div class="container">
      <div class="dl-grid" id="downloadGrid">
${indent(downloads.map(downloadCard).join('\n'), 8)}
      </div>
    </div>
  </section>`,
}));

// ---------- /products/<slug> ----------
const SPEC_ICONS = {
  'Power Range': 'bolt', Technology: 'sun', 'Cell Count': 'cells', 'Max Module Efficiency': 'gauge',
  Dimensions: 'ruler', Weight: 'weight', 'Product Warranty': 'shield', 'Performance Warranty': 'clock',
  Bifaciality: 'layers', 'Bifacial Gain': 'layers', 'Temperature Coefficient of Pmax': 'thermo',
  'Maximum System Voltage': 'bolt', 'Light Induced Degradation': 'sun',
  'First-Year Degradation': 'chart', 'Annual Degradation (Year 2 onwards)': 'chart',
};
for (const p of products) {
  const e = effBadge(p);
  const specs = [
    ['Power Range', p.range], ['Technology', p.technology], ['Cell Count', p.cells],
    ['Max Module Efficiency', p.efficiency || 'See datasheet'], ['Dimensions', p.dimensions], ['Weight', p.weight],
    ['Product Warranty', common.productWarranty], ['Performance Warranty', common.performanceWarranty],
    ...p.extraSpecs,
  ];
  const quick = [['bolt', 'Power range', p.range], ['cells', 'Cells', p.cells], [e.icon, e.label, e.value], ['weight', 'Weight', p.weight]];
  const others = products.filter((o) => o !== p);

  write(`products/${p.slug}.html`, shell({
    title: p.title,
    description: `${p.summary} ${common.productWarranty} and ${common.performanceWarranty}. Download the datasheet.`,
    canonical: url(p),
    image: img(p),
    body: `  <section class="product-hero dark" aria-labelledby="pageTitle">
    <div class="container product-hero__grid">
      <div>
        ${breadcrumb([['Home', '/'], ['Products', '/products'], [fullName(p)]])}
        ${pill(p)}
        <h1 id="pageTitle">${esc(p.name)}<span class="product-hero__range grad-text">${esc(p.range)}</span></h1>
        <p class="product-hero__tagline">${esc(p.summary)}</p>
        <div class="quick-specs">
${quick.map(([ic, label, value]) => `          <div class="quick-spec">${icon(ic)}<div><span>${esc(label)}</span><strong>${esc(value)}</strong></div></div>`).join('\n')}
        </div>
        <div class="hero-actions">
          <button class="btn-primary" type="button" data-quote="${p.slug}">Get a Quote</button>
          <a class="btn-secondary" ${pdfAttrs(datasheetItem(p))}>Download Datasheet</a>
        </div>
      </div>
      <div class="product-hero__media" data-panel3d="${dims(p).join(',')}" data-image="${esc(img(p))}">
        <img class="p3d-poster" src="${esc(img(p))}" alt="${esc(fullName(p))} ${esc(p.technology)} solar module" width="870" height="1730" fetchpriority="high">
        <p class="p3d-hint" aria-hidden="true">${icon('rotate')}Drag to rotate 360°</p>
      </div>
    </div>
  </section>

  <section class="section" aria-labelledby="specsTitle">
    <div class="container">
      <div class="section-head" data-reveal>
        <span class="eyebrow">Key Specifications</span>
        <h2 id="specsTitle">${esc(fullName(p))} at a Glance</h2>
        <p>Full electrical and mechanical parameters are in the datasheet.</p>
      </div>
      <div class="spec-grid">
${specs.map(([k, v], i) => `        <div class="spec-card card" data-reveal="${i % 4}">${icon(SPEC_ICONS[k] || 'check')}<div><span>${esc(k)}</span><strong>${esc(v)}</strong></div></div>`).join('\n')}
      </div>
    </div>
  </section>

  <section class="section section--soft" aria-labelledby="featuresTitle">
    <div class="container">
      <div class="section-head" data-reveal>
        <span class="eyebrow">Key Features</span>
        <h2 id="featuresTitle">Built Into Every ${esc(p.name)} Module</h2>
      </div>
      <div class="feature-icon-grid feature-icon-grid--3">
${p.features.map((f, i) => `        <div class="feature card" data-reveal="${i % 3}"><span class="feature__icon">${icon('check')}</span><h3>${esc(f)}</h3></div>`).join('\n')}
      </div>
    </div>
  </section>

  <section class="section" aria-labelledby="warrantyTitle">
    <div class="container">
      <div class="section-head" data-reveal>
        <span class="eyebrow">Warranty</span>
        <h2 id="warrantyTitle">Covered for Three Decades</h2>
        <p>Backed by a warranty claim rate below 0.07% across the ACE range.</p>
      </div>
      <div class="warranty">
        <div class="warranty__card card" data-reveal>
          <div class="warranty__years grad-text">12<small>years</small></div>
          <h3>Product warranty</h3>
          <p class="muted">Covers materials and workmanship of the module.</p>
          <div class="warranty__track" role="img" aria-label="12 of 30 years"><div class="warranty__fill warranty__fill--12"></div></div>
          <div class="warranty__scale"><span>Year 0</span><span>15</span><span>30</span></div>
        </div>
        <div class="warranty__card card" data-reveal="2">
          <div class="warranty__years grad-text">30<small>years</small></div>
          <h3>Linear performance warranty</h3>
          <p class="muted">Guaranteed output defined for every year of operation.</p>
          <div class="warranty__track" role="img" aria-label="30 of 30 years"><div class="warranty__fill warranty__fill--sky"></div></div>
          <div class="warranty__scale"><span>Year 0</span><span>15</span><span>30</span></div>
        </div>
      </div>
    </div>
  </section>

  <section class="section section--soft" aria-labelledby="certsTitle">
    <div class="container">
      <div class="section-head" data-reveal>
        <span class="eyebrow">Certifications</span>
        <h2 id="certsTitle">Tested and Listed</h2>
      </div>
    </div>
    <!-- cert-strip:start (generated by scripts/build.js) -->
    <!-- cert-strip:end -->
  </section>

  <section class="section" aria-labelledby="othersTitle">
    <div class="container">
      <div class="section-head section-head--split" data-reveal>
        <div>
          <span class="eyebrow">ACE Series</span>
          <h2 id="othersTitle">Other Products in the ACE Series</h2>
        </div>
        <div class="slider-nav" data-slider="otherProducts">
          <button class="icon-btn" type="button" data-prev aria-label="Previous products">${icon('arrow', 'icon icon-prev')}</button>
          <button class="icon-btn" type="button" data-next aria-label="Next products">${icon('arrow')}</button>
        </div>
      </div>
      <div class="slider" id="otherProducts">
${indent(others.map(card).join('\n'), 8)}
      </div>
    </div>
  </section>
  <script type="module" src="/assets/js/panel-3d.js"></script>`,
  }));
}

// ---------- generated blocks inside partials ----------
const stampBetween = (html, name, content, file) => {
  const re = new RegExp(`([ \\t]*)(<!-- ${name}:start[^>]*-->)[\\s\\S]*?(<!-- ${name}:end -->)`);
  const m = html.match(re);
  if (!m) throw new Error(`${file}: missing <!-- ${name}:start/end --> markers`);
  const pad = m[1];
  return html.replace(re, () => `${pad}${m[2]}\n${indent(content, pad.length)}\n${pad}${m[3]}`);
};
const stampFile = (file, blocks) => {
  let html = read(file);
  for (const [name, content] of blocks) html = stampBetween(html, name, content, file);
  write(file, html);
};
const linkList = products.map((p) => `<li><a href="${url(p)}">${esc(fullName(p))}</a></li>`).join('\n');
const navList = products.map((p) => `<li><a href="${url(p)}"><img src="${esc(img(p))}" alt="" width="26" height="52" loading="lazy"><span><strong>${esc(p.name)}</strong><small>${esc(p.range)}</small></span></a></li>`).join('\n');
// Inline sprite: an external /assets/icons.svg#id <use> fails from file://, sub-folder hosting
// and servers that send the wrong SVG content type. Inlined, every <use href="#i-…"> resolves.
const sprite = read('assets/icons.svg')
  .replace(/<!--[\s\S]*?-->\s*/g, '')
  .replace('<svg xmlns="http://www.w3.org/2000/svg">', '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden">')
  .trim();
if (!sprite.includes('aria-hidden')) throw new Error('assets/icons.svg: unexpected root <svg> tag');
stampFile('partials/header.html', [['icon-sprite', sprite], ['nav-products', navList]]);
stampFile('partials/footer.html', [
  ['footer-products', linkList],
  ['quote-products', products.map((p) => `<option value="${p.slug}">${esc(fullName(p))}</option>`).join('\n')],
]);
stampFile('index.html', [['products-preview', products.map(card).join('\n')]]);

// ---------- stamp partials and shared blocks into every page ----------
const pages = [
  ...fs.readdirSync(root).filter((f) => f.endsWith('.html')),
  ...fs.readdirSync(path.join(root, 'products')).map((f) => `products/${f}`),
];
const MARK = (type) => [`<!-- lpb-${type}:start — edit partials/${type}.html, not this block -->`, `<!-- lpb-${type}:end -->`];
const partial = (type) => read(`partials/${type}.html`).trim();
const ctaBand = partial('cta-band');
let stamped = 0;
for (const f of pages) {
  let html = read(f);
  if (!/lpb-header:start/.test(html)) continue; // e.g. the products-ace-max.html redirect stub
  for (const type of ['head', 'header', 'footer']) {
    const [start, end] = MARK(type);
    const block = `${start}\n${partial(type)}\n${end}`;
    const re = new RegExp(`<!--\\s*lpb-${type}:start\\b[^>]*-->[\\s\\S]*?<!--\\s*lpb-${type}:end\\b[^>]*-->`);
    if (re.test(html)) html = html.replace(re, () => block);
    else if (type === 'head') html = html.replace(/<meta\b[^>]*charset[^>]*>/i, (m) => `${m}\n${block}`); // deploy inserts here too
    else throw new Error(`${f}: missing lpb-${type} markers`);
  }
  if (html.includes('<!-- cta-band:start')) html = stampBetween(html, 'cta-band', ctaBand, f);
  if (html.includes('<!-- cert-strip:start')) html = stampBetween(html, 'cert-strip', certStrip, f);
  if (html.includes('<!-- download-list:start')) html = stampBetween(html, 'download-list', downloadList, f);
  // <!-- product-cards:start slugs="a,b,c" --> ... <!-- product-cards:end --> (any number per page)
  html = html.replace(/([ \t]*)<!-- product-cards:start slugs="([^"]+)" -->[\s\S]*?<!-- product-cards:end -->/g, (_, pad, slugs) => {
    const picked = slugs.split(',').map((s) => {
      const p = products.find((x) => x.slug === s.trim());
      if (!p) throw new Error(`${f}: unknown product slug "${s}"`);
      return p;
    });
    return `${pad}<!-- product-cards:start slugs="${slugs}" -->\n${indent(picked.map(card).join('\n'), pad.length)}\n${pad}<!-- product-cards:end -->`;
  });
  write(f, html);
  stamped++;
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
console.log(`Built products.html, downloads.html + ${products.length} product pages; stamped ${stamped} pages.`);
if (broken.size) {
  console.error(`Broken internal links:\n  ${[...broken].join('\n  ')}`);
  process.exit(1);
}
