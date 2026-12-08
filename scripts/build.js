#!/usr/bin/env node
// Build: node scripts/build.js   (run after editing data/*.json or anything in partials/)
//
// 1. Generates /products, /products/<slug> and /downloads from data/products.json.
// 2. Fills generated blocks in partials (products mega menu, footer list, quote <select>).
// 3. Stamps partials/head|header|footer.html into every page (same as the deploy does),
//    plus partials/cta-band.html, the certification marquee and product cards.
// 4. Inlines every icon: <i data-icon="name"></i> becomes the Lucide SVG from assets/icons/name.svg
//    (also refreshes already-inlined <svg data-icon="name">). Run with --icons to list where each is used.
// 5. Stamps every image slot: any <img data-img="slot"> or <link data-img="slot"> gets its
//    src/srcset/width/height (or href) from data/images.json. Change a photo or the logo there.
// 6. Writes the dotted world map (assets/images/world-dots.svg).
// 7. Datasheet/certificate PDFs come from "pdf" in data/products.json (size read from the file; build fails if it is missing).
// 8. Fails on broken internal links, external SVG <use> refs and on banned copy (old company name, removed claims).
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

const { common, products, certificates } = JSON.parse(read('data/products.json'));
const IMG = JSON.parse(read('data/images.json'));
const DL = JSON.parse(read('data/downloads.json'));
const fullName = (p) => `${p.name} ${p.range}`;
const url = (p) => `/products/${p.slug}`;
const isPerc = (p) => /PERC/i.test(p.technology);
const extra = (p, key) => (p.extraSpecs.find(([k]) => k === key) || [])[1];
// Product image: width/height plus a srcset (600 px copy + original) so cards and thumbs stay sharp on retina.
const imgDims = (src, sizes) => {
  if (src !== IMG.product.src) return '';
  const set = IMG.product.srcset ? ` srcset="${IMG.product.srcset.map(([s, w]) => `${s} ${w}w`).join(', ')}" sizes="${sizes || IMG.product.sizes || '220px'}"` : '';
  return `width="${IMG.product.width}" height="${IMG.product.height}"${set}`;
};

// ---------- PDFs: "pdf" in data/products.json is the single source (products and certificates) ----------
const fileOf = (href) => path.join(root, decodeURI(href).replace(/^\//, ''));
const hasPdf = (item) => {
  if (!item.pdf) return false;
  if (!fs.existsSync(fileOf(item.pdf))) throw new Error(`data/products.json: "${item.pdf}" (${item.slug}) does not exist`);
  return true;
};
const pdfSize = (href) => {
  const bytes = fs.statSync(fileOf(href)).size;
  return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
};
const pdfMeta = (href) => `PDF, ${pdfSize(href).replace(' ', ' ')}`; // no line break inside "PDF, 1.6 MB"
const pdfName = (href) => href.split('/').pop();
// open in a new tab; the separate save link carries download="clean-name.pdf"
const openAttrs = (href) => `href="${esc(href)}" target="_blank" rel="noopener"`;
const saveAttrs = (href) => `href="${esc(href)}" download="${esc(pdfName(href))}"`;
const thumbOf = (p) => (DL.datasheets || []).find((d) => d.product === p.slug);

// Icons: emit a placeholder; inlineIcons() swaps it for the real Lucide SVG from assets/icons/.
const icon = (name, cls = '') => `<i data-icon="${name}"${cls ? ` class="${cls}"` : ''}></i>`;
const pill = (p) => `<span class="pill ${isPerc(p) ? 'pill--perc' : 'pill--topcon'}">${esc(p.technology)}</span>`;
const miniSpecs = (p) => [
  ['Cells', p.cells.split(' ')[0]],
  p.efficiency ? ['Max Eff.', p.efficiency.replace('Up to ', '')] : ['Bifacial', extra(p, 'Bifaciality').replace(' ± 5%', '%')],
  ['Weight', p.weight],
];

// ---------- product card: Home slider, /products grid, "other products" slider ----------
const card = (p, i = 0) => `<article class="pcard" data-reveal="${i % 4}">
  <div class="pcard__media"><img src="${esc(p.image)}" alt="${esc(fullName(p))} ${esc(p.technology)} solar module" ${imgDims(p.image, '200px')} loading="lazy"></div>
  <div class="pcard__body">
    ${pill(p)}
    <h3 class="pcard__name"><a href="${url(p)}">${esc(p.name)}</a></h3>
    <p class="pcard__range">${esc(p.range)}</p>
    <dl class="pcard__specs">${miniSpecs(p).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    <a class="btn-link" href="${url(p)}" tabindex="-1" aria-hidden="true">View details</a>
  </div>
</article>`;

// ---------- certification marquee ----------
const CERTS = [
  ['IS 14286', 'BIS'], ['IEC 61215', 'Design qualification'], ['IEC 61730', 'Safety'], ['IEC 62804', 'PID resistance'],
  ['ALMM', 'Govt. listed'], ['ISO 9001', 'Quality'], ['ISO 14001', 'Environment'], ['ISO 45001', 'Health & safety'],
];
const certItems = (hidden) => CERTS.map(([n, s]) => `<span class="marquee__item"${hidden ? ' aria-hidden="true"' : ''}>${esc(n)} <small>${esc(s)}</small></span>`).join('\n    ');
const certStrip = `<div class="marquee" role="region" aria-label="Certifications: ${CERTS.map(([n]) => n).join(', ')}">
  <div class="marquee__track">
    ${certItems(false)}
    ${certItems(true)}
  </div>
</div>`;

// ---------- downloads ----------
// Datasheet card: page-1 thumbnail (or a designed product card if there is no thumbnail), name, size,
// "Open" (new tab) and "Download" (download attribute). Without a PDF it shows "Coming soon".
const sheetCard = (p, i = 0) => {
  const ok = hasPdf(p);
  const t = thumbOf(p);
  const title = `${fullName(p)} datasheet`;
  const visual = t && t.thumbnail
    ? `<img src="${esc(t.thumbnail)}" srcset="${esc(t.thumbnail)} ${t.width}w, ${esc(t.thumbnail.replace(/\.webp$/, '-1200.webp'))} ${t.width * 2}w" sizes="(max-width: 600px) 45vw, 240px" alt="" width="${t.width}" height="${t.height}" loading="lazy">`
    : `<span class="doc-card__cover"><img src="${esc(p.image)}" alt="" ${imgDims(p.image, '120px')} loading="lazy"><strong>${esc(fullName(p))}</strong><span>Datasheet PDF</span></span>`;
  return `<article class="doc-card" data-type="datasheet" data-reveal="${i % 4}">
  ${ok ? `<a class="doc-card__thumb" ${openAttrs(p.pdf)} tabindex="-1" aria-hidden="true">${visual}</a>` : `<span class="doc-card__thumb">${visual}</span>`}
  <div class="doc-card__body">
    <h3 class="doc-card__title">${ok ? `<a ${openAttrs(p.pdf)}>${esc(title)}<span class="sr-only"> (opens in a new tab)</span></a>` : esc(title)}</h3>
    <p class="doc-card__meta">${esc(p.technology)}<span aria-hidden="true"> · </span>${ok ? esc(pdfMeta(p.pdf)) : '<span class="soon-tag">Coming soon</span>'}</p>
    ${ok ? `<div class="doc-card__actions">
      <a class="btn-link" ${openAttrs(p.pdf)} aria-label="Open ${esc(title)} in a new tab">Open</a>
      <a class="doc-card__save" ${saveAttrs(p.pdf)} aria-label="Download ${esc(title)}, ${esc(pdfMeta(p.pdf))}">${icon('download')}Download</a>
    </div>` : ''}
  </div>
</article>`;
};
// Certificate card: linked when its "pdf" exists, otherwise a "Coming soon" button (main.js shows a toast).
const certCard = (c) => (hasPdf(c)
  ? `<div class="dl-card" data-type="certificate" data-reveal>
  <span class="ico">${icon('award')}</span>
  <span><strong><a class="dl-card__link" ${openAttrs(c.pdf)}>${esc(c.name)}<span class="sr-only"> (opens in a new tab)</span></a></strong><span>${esc(c.desc)}<span aria-hidden="true"> · </span>${esc(pdfMeta(c.pdf))}</span></span>
  <a class="dl-card__save" ${saveAttrs(c.pdf)} aria-label="Download ${esc(c.name)} certificate, ${esc(pdfMeta(c.pdf))}">${icon('download')}</a>
</div>`
  : `<button class="dl-card dl-card--soon" type="button" data-type="certificate" data-soon="${esc(c.name)} certificate" data-reveal>
  <span class="ico">${icon('award')}</span>
  <span><strong>${esc(c.name)}</strong><span>${esc(c.desc)}</span><span class="soon-tag">Coming soon</span></span>
</button>`);
const datasheetCards = products.map(sheetCard).join('\n');
const certificateCards = certificates.map(certCard).join('\n');

// ---------- shared page pieces ----------
const breadcrumb = (items, light) => `<nav class="breadcrumb${light ? ' breadcrumb--light' : ''}" aria-label="Breadcrumb"><ol>${items.map(([label, href]) => (href ? `<li><a href="${href}">${esc(label)}</a></li>` : `<li aria-current="page">${esc(label)}</li>`)).join('')}</ol></nav>`;
const pageHero = ({ slot, crumbs, eyebrow, title, text, actions = '' }) => `  <section class="page-hero on-photo" aria-labelledby="pageTitle">
    <div class="page-hero__media media" aria-hidden="true"><img data-img="${slot}" src="" alt="" sizes="100vw" fetchpriority="high"></div>
    <div class="container">
      ${breadcrumb(crumbs)}
      <span class="eyebrow">${esc(eyebrow)}</span>
      <h1 id="pageTitle">${title}</h1>
      <p>${esc(text)}</p>${actions ? `\n      <div class="actions">${actions}</div>` : ''}
    </div>
  </section>`;
const sectionHead = (eyebrow, id, title, text, extraCls = '') => `<div class="section-head${extraCls}" data-reveal>
        <span class="eyebrow">${esc(eyebrow)}</span>
        <h2 id="${id}">${title}</h2>${text ? `\n        <p>${esc(text)}</p>` : ''}
      </div>`;

const shell = ({ title, description, canonical, body }) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
<!-- lpb-head:start - edit partials/head.html, not this block -->
<!-- lpb-head:end -->
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="theme-color" content="#0E2A47">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:type" content="website">
  <!-- DEPLOY STEP: replace the two placeholders below with the absolute live URL -->
  <meta property="og:url" content="https://YOUR_LIVE_DOMAIN${canonical}">
  <meta property="og:image" content="https://YOUR_LIVE_DOMAIN${IMG.heroSlide1.src}">
</head>
<body>
<a href="#main" class="skip-link">Skip to main content</a>
<!-- lpb-header:start - edit partials/header.html, not this block -->
<!-- lpb-header:end -->

<main id="main" tabindex="-1">
${body}

  <!-- cta-band:start (generated by scripts/build.js from partials/cta-band.html) -->
  <!-- cta-band:end -->
</main>

<!-- lpb-footer:start - edit partials/footer.html, not this block -->
<!-- lpb-footer:end -->
</body>
</html>
`;

// ---------- /products ----------
const compareRows = [
  ['Power', (p) => p.range],
  ['Technology', (p) => p.technology],
  ['Cells', (p) => p.cells],
  ['Max efficiency', (p) => p.efficiency || `${extra(p, 'Bifaciality')} bifaciality`],
  ['Dimensions', (p) => p.dimensions],
];
write('products.html', shell({
  title: 'ACE Series Solar Modules | Skkytop Power Limited',
  description: 'Five Skkytop ACE Series modules from 540 Wp Mono PERC to 650 Wp bifacial N-Type TOPCon. Compare specs and download datasheets.',
  canonical: '/products',
  body: `${pageHero({ slot: 'productsHero', crumbs: [['Home', '/'], ['Products']], eyebrow: 'Products', title: 'The <span class="grad">ACE Series</span>', text: 'Five modules from 540 to 650 Wp, in Mono PERC and N-Type TOPCon.' })}

  <section class="section section--soft" aria-labelledby="rangeTitle">
    <div class="container">
      ${sectionHead('The Range', 'rangeTitle', 'One Standard, <span class="grad">Five Modules</span>', 'Every module is EL and flash tested in our own facility.')}
      <div class="product-grid">
${indent(products.map(card).join('\n'), 8)}
      </div>
    </div>
  </section>

  <section class="section" id="compare" aria-labelledby="compareTitle">
    <div class="container">
      ${sectionHead('Compare', 'compareTitle', 'Side by Side', '')}
      <div class="compare-wrap" data-reveal>
        <table class="compare">
          <thead>
            <tr><td></td>${products.map((p) => `<th scope="col"><a href="${url(p)}">${esc(p.name)}</a><small>${esc(p.range)}</small></th>`).join('')}</tr>
          </thead>
          <tbody>
${compareRows.map(([label, fn]) => `            <tr><th scope="row">${esc(label)}</th>${products.map((p) => `<td>${esc(fn(p))}</td>`).join('')}</tr>`).join('\n')}
          </tbody>
        </table>
      </div>
    </div>
  </section>

  <section class="section section--soft" aria-labelledby="sheetsTitle">
    <div class="container">
      <div class="section-head section-head--split" data-reveal>
        <div>
          <span class="eyebrow">Datasheets</span>
          <h2 id="sheetsTitle">Download the Specs</h2>
        </div>
        <a class="btn-link" href="/downloads">View all downloads</a>
      </div>
      <div class="doc-grid">
${indent(datasheetCards, 8)}
      </div>
    </div>
  </section>`,
}));

// ---------- /downloads ----------
write('downloads.html', shell({
  title: 'Downloads: Datasheets and Certificates | Skkytop Power Limited',
  description: 'Download ACE Series module datasheets and Skkytop certificates: IEC, BIS, ALMM and ISO.',
  canonical: '/downloads',
  body: `${pageHero({ slot: 'downloadsHero', crumbs: [['Home', '/'], ['Downloads']], eyebrow: 'Downloads', title: 'Datasheets and <span class="grad">Certificates</span>', text: 'Everything your team needs to specify an ACE module.' })}

  <section class="section" aria-labelledby="dlTitle">
    <span id="datasheets"></span><span id="certificates"></span>
    <div class="container">
      <div class="section-head section-head--split" data-reveal>
        <div>
          <span class="eyebrow">Download Center</span>
          <h2 id="dlTitle">All Documents</h2>
        </div>
        <div class="dl-tabs" role="tablist" aria-label="Filter documents" data-dl-tabs>
          <button type="button" role="tab" data-filter="all" aria-selected="true">All</button>
          <button type="button" role="tab" data-filter="datasheet" aria-selected="false">Datasheets</button>
          <button type="button" role="tab" data-filter="certificate" aria-selected="false">Certificates</button>
        </div>
      </div>
      <div class="dl-group" data-group="datasheet">
        <h3 class="dl-group__title">Module Datasheets</h3>
        <div class="doc-grid">
${indent(datasheetCards, 10)}
        </div>
      </div>
      <div class="dl-group" data-group="certificate">
        <h3 class="dl-group__title">Certificates</h3>
        <div class="dl-grid">
${indent(certificateCards, 10)}
        </div>
      </div>
    </div>
  </section>

  <section class="section section--soft section--tight" aria-labelledby="dlMoreTitle">
    <div class="container split">
      <div data-reveal>
        <span class="eyebrow">On Request</span>
        <h2 id="dlMoreTitle">Need Test Reports?</h2>
        <p class="muted">EL and flash reports, loading plans and delivery schedules for your order.</p>
      </div>
      <div class="actions" data-reveal="1"><button class="btn-primary" type="button" data-quote>Request Documents</button></div>
    </div>
  </section>`,
}));

// ---------- /products/<slug> ----------
const SPEC_ICONS = {
  'Power Range': 'zap', Technology: 'sun', 'Cell Count': 'grid-3x3', 'Max Module Efficiency': 'gauge',
  Dimensions: 'ruler', Weight: 'weight', 'Product Warranty': 'shield-check', 'Performance Warranty': 'clock',
  Bifaciality: 'layers', 'Bifacial Gain': 'layers', 'Temperature Coefficient of Pmax': 'thermometer',
  'Maximum System Voltage': 'zap', 'Light Induced Degradation': 'sun',
  'First-Year Degradation': 'chart-column', 'Annual Degradation (Year 2 onwards)': 'chart-column',
};
const viewer = (p) => `<div class="viewer" data-viewer tabindex="0" role="img" aria-label="${esc(fullName(p))} module in 3D. Drag or use the arrow keys to rotate.">
          <span class="viewer__shadow" aria-hidden="true"></span>
          <div class="viewer__scene">
            <div class="panel3d">
              <div class="panel3d__face panel3d__front"><img src="${esc(p.image)}" alt="" ${imgDims(p.image, '(max-width: 860px) 150px, 210px')} fetchpriority="high" draggable="false"></div>
              <div class="panel3d__face panel3d__back"></div>
              <span class="panel3d__edge panel3d__edge--l"></span><span class="panel3d__edge panel3d__edge--r"></span>
              <span class="panel3d__edge panel3d__edge--t"></span><span class="panel3d__edge panel3d__edge--b"></span>
            </div>
          </div>
          <span class="viewer__hint" aria-hidden="true">${icon('rotate-3d')}Drag to rotate</span>
        </div>`;
for (const p of products) {
  const effLabel = p.efficiency ? ['gauge', 'Max efficiency', p.efficiency.replace('Up to ', '')] : ['layers', 'Bifaciality', extra(p, 'Bifaciality')];
  const quick = [['zap', 'Power', p.range], ['grid-3x3', 'Cells', p.cells], effLabel, ['weight', 'Weight', p.weight]];
  const specs = [
    ['Power Range', p.range], ['Technology', p.technology], ['Cell Count', p.cells],
    ...(p.efficiency ? [['Max Module Efficiency', p.efficiency]] : []), ['Dimensions', p.dimensions], ['Weight', p.weight],
    ...p.extraSpecs,
  ];
  const others = products.filter((o) => o !== p);
  const certs = [...common.productCertifications, 'ALMM', 'BIS', ...common.managementCertifications];
  const [rangeLo, rangeHi] = p.range.replace(' Wp', '').split('–');

  write(`products/${p.slug}.html`, shell({
    title: p.title,
    description: `${p.summary} ${common.productWarranty} and ${common.performanceWarranty}.`,
    canonical: url(p),
    body: `  <section class="phero" aria-labelledby="pageTitle">
    <div class="container phero__grid">
      <div data-reveal>
        ${breadcrumb([['Home', '/'], ['Products', '/products'], [fullName(p)]], true)}
        <span class="pill">${esc(rangeLo)}–${esc(rangeHi)} Wp</span>
        <h1 id="pageTitle">${esc(p.name)} <span class="grad">${esc(p.range)}</span></h1>
        <p class="phero__tech">${esc(p.techLine)}</p>
        <div class="qspecs">
${quick.map(([ic, label, value]) => `          <div class="qspec glass">${icon(ic)}<div><span>${esc(label)}</span><strong>${esc(value)}</strong></div></div>`).join('\n')}
        </div>
        <div class="actions">
          <button class="btn-primary" type="button" data-quote="${p.slug}">Get a Quote</button>
          ${hasPdf(p) ? `<a class="btn-secondary" ${openAttrs(p.pdf)}>Download Datasheet<span class="sr-only"> (opens in a new tab)</span></a>
          <a class="icon-btn" ${saveAttrs(p.pdf)} aria-label="Save the ${esc(fullName(p))} datasheet, ${esc(pdfMeta(p.pdf))}" title="Save PDF">${icon('download')}</a>
          <span class="file-meta">${esc(pdfMeta(p.pdf))}</span>` : '<span class="btn-secondary is-disabled" aria-disabled="true">Datasheet coming soon</span>'}
        </div>
      </div>
      <div data-reveal="2">
        ${viewer(p)}
      </div>
    </div>
  </section>

  <section class="section" aria-labelledby="specsTitle">
    <div class="container">
      ${sectionHead('Key Specs', 'specsTitle', 'At a Glance', 'Full electrical data is in the datasheet.')}
      <div class="specs">
${specs.map(([k, v], i) => `        <div class="spec" data-reveal="${i % 4}"><span class="ico">${icon(SPEC_ICONS[k] || 'badge-check')}</span><div><span>${esc(k)}</span><strong>${esc(v)}</strong></div></div>`).join('\n')}
      </div>
    </div>
  </section>

  <section class="section section--soft" aria-labelledby="featuresTitle">
    <div class="container">
      ${sectionHead('Key Features', 'featuresTitle', `Inside Every <span class="grad">${esc(p.name)}</span>`, '')}
      <div class="grid grid-3">
${p.features.map(([ic, h, t], i) => `        <div class="icard glass" data-reveal="${i % 3}">${icon(ic, 'icon-lg')}<h3>${esc(h)}</h3><p>${esc(t)}</p></div>`).join('\n')}
      </div>
    </div>
  </section>

  <section class="section" aria-labelledby="warrantyTitle">
    <div class="container">
      ${sectionHead('Warranty', 'warrantyTitle', 'Covered for <span class="grad">Three Decades</span>', '')}
      <div class="warranty">
        <div class="warranty__card card" data-reveal>
          <div class="warranty__years grad">12<small>years</small></div>
          <h3>Product warranty</h3>
          <p>Materials and workmanship.</p>
          <div class="warranty__track" role="img" aria-label="12 of 30 years"><div class="warranty__fill" style="--fill:.4"></div></div>
          <div class="warranty__scale"><span>Year 0</span><span>15</span><span>30</span></div>
        </div>
        <div class="warranty__card card" data-reveal="2">
          <div class="warranty__years grad">30<small>years</small></div>
          <h3>Linear performance warranty</h3>
          <p>Guaranteed output for every year.</p>
          <div class="warranty__track" role="img" aria-label="30 of 30 years"><div class="warranty__fill" style="--fill:1"></div></div>
          <div class="warranty__scale"><span>Year 0</span><span>15</span><span>30</span></div>
        </div>
      </div>
    </div>
  </section>

  <section class="section section--soft section--tight" aria-labelledby="certsTitle">
    <div class="container">
      ${sectionHead('Certifications', 'certsTitle', 'Tested and Listed', '')}
      <div class="cert-tags" data-reveal>${certs.map((c) => `<span>${esc(c)}</span>`).join('')}</div>
    </div>
  </section>

  <section class="section" aria-labelledby="othersTitle">
    <div class="container">
      <div class="section-head section-head--split" data-reveal>
        <div>
          <span class="eyebrow">ACE Series</span>
          <h2 id="othersTitle">Other Products</h2>
        </div>
        <div class="slider-nav" data-slider="otherProducts">
          <button class="icon-btn" type="button" data-prev aria-label="Previous products">${icon('arrow-right', 'icon-prev')}</button>
          <button class="icon-btn" type="button" data-next aria-label="Next products">${icon('arrow-right')}</button>
        </div>
      </div>
      <div class="slider-wrap">
        <div class="slider" id="otherProducts">
${indent(others.map(card).join('\n'), 10)}
        </div>
      </div>
    </div>
  </section>`,
  }));
}

// ---------- dotted world map (equirectangular, lon -180..180, lat 78..-56) ----------
const LAND = [
  // Eurasia
  [[-9,37],[-9,43],[-2,43.5],[-1,46],[-4.5,48],[-1,49.5],[2,51],[4,52],[5,53.4],[8.5,54],[8,57],[10.5,57.7],[12,56],[13,55.5],[12.5,54.5],[14,54],[18,54.8],[21,55],[21,57],[24,57.5],[23.5,59.5],[28,60],[23,60.5],[21.5,61],[21.5,63.5],[25,65],[22,66],[18,63],[17,61],[18.5,60],[16.5,57],[14,56],[12.5,56.5],[11,59],[8,58],[5.5,58.5],[5,61],[7,63],[11,64.5],[14,67],[16,69],[20,70],[25,71],[31,70],[37,69],[41,67.5],[44,68.5],[53,68.5],[60,69],[66,70],[69,73],[73,72],[80,73],[87,75],[100,77],[105,78],[113,74],[125,73],[140,72.5],[150,71],[160,70],[170,70],[180,69],[180,65],[172,61],[163,59],[160,54],[156,51],[155,57],[143,59],[137,54],[141,52],[140,48],[135,43],[131,42.5],[129,40],[129,35.5],[127,34.5],[126,37],[125,39.5],[122,40],[121.5,39],[122.5,37.5],[119,37],[119,35],[120.5,32],[122,30],[120,26],[117,23.5],[114,22.3],[110.5,21],[109.5,18.5],[108.5,21.5],[106,20],[106.5,17],[109,14],[109,11.5],[106,9],[105,10.5],[103,10.5],[101,13],[100,13.5],[99.2,9],[100.5,7],[102,6],[103.4,4],[104,1.4],[103,1.5],[101,2.8],[100,4.5],[98.5,8],[98.3,12],[97.5,16.5],[95,16],[94,19],[92.3,21],[91,22.5],[89,21.8],[87,21.5],[86.5,20],[84,18],[82,16],[80,15],[80,10],[78,8],[77,8.2],[76,10],[74.8,13],[73.5,16],[72.8,19],[72.6,21],[70,22.5],[68.5,23.5],[66.5,25],[61.5,25.2],[57.5,25.7],[56.3,27],[54,26.5],[51.5,27.9],[50,30],[48,30],[48.5,28.5],[50,26.5],[51.5,24.5],[54,24],[56,24.9],[56.4,26.4],[57,23.9],[59.8,22.4],[58.5,20.5],[57,18.8],[55,17],[52.2,16],[49,14],[45,13],[43.5,12.7],[42.7,15],[42,17],[40.5,19.5],[39,21.5],[38,24],[36.5,26],[35,28],[34.5,28],[34,27.8],[32.6,29.9],[34.2,31.3],[35,32.8],[35.9,35],[36,36.6],[34,36.2],[32,36.1],[30,36.3],[27.5,37],[26.3,39.2],[26.6,40.3],[29,41],[26,40.8],[24,40.7],[23,39.8],[22.8,37.5],[21.6,37],[21,39.6],[19.5,41.5],[19,42],[16,43.5],[13.7,45.6],[12.3,45.3],[13.6,43.5],[16,41.5],[18.5,40],[16.5,39],[15.6,38],[16,40],[14,41],[12,42],[10.5,43],[9,44.3],[7.5,43.8],[4,43.5],[3,42],[0.8,41],[0,40],[-0.3,38.5],[-2,36.7],[-5,36.2],[-6.3,36.8],[-7.5,37.2],[-9,37]],
  // Africa
  [[-6,35.8],[-2,35],[1,36.5],[10,37.2],[11,35.5],[10,34],[11.5,33],[15,32.3],[19,30.3],[20,32],[23,32.6],[25,31.7],[29,30.9],[32.3,31.3],[34,29.5],[35.5,24],[37.2,21],[38.5,18],[39.5,15.5],[41.5,13.5],[43.3,12],[44.5,10.4],[51,11.8],[51,10],[48.5,5],[46,2],[42,-1],[40,-3.5],[39,-6],[39.5,-8],[40.5,-11],[40.6,-15],[37,-17.5],[35,-20],[35.5,-24],[33,-26],[32.5,-28.7],[30,-31.3],[27,-33.6],[22.5,-34],[20,-34.8],[18.3,-34],[18,-31],[16.5,-28.5],[15,-26.5],[14.4,-22.5],[11.8,-17.3],[12,-13.5],[13.5,-11.5],[12.3,-6],[12,-4.8],[9,-1],[9.8,2.5],[9.5,4],[8.5,4.5],[6,4.3],[4.5,6.3],[1.5,6.2],[-2,4.8],[-4.5,5.2],[-7.5,4.4],[-9.5,5.5],[-11.5,6.9],[-13.3,9],[-15,11],[-16.7,12.5],[-17.2,14.7],[-16.5,16.5],[-16.2,19.5],[-17,21],[-16,23.8],[-14.5,26],[-13,27.6],[-10,29.3],[-9.7,31],[-8.5,33.2],[-6.8,34],[-6,35.8]],
  // North America
  [[-166,68.5],[-163,70.3],[-156,71.3],[-148,70.3],[-141,69.6],[-130,70],[-124,69.4],[-115,68.9],[-106,68.8],[-96,67.5],[-95,71.5],[-89,69],[-85,69.5],[-82,66],[-87,64],[-94,61],[-94,59],[-92.5,57],[-88,56.5],[-82,55],[-82,52],[-79.5,51.5],[-78.5,55],[-77,58],[-78,62.5],[-73,62],[-69,59],[-64.5,60.3],[-61.5,56],[-57.5,54],[-55.7,52],[-60,50],[-66,50],[-64.5,48.5],[-61,47.5],[-61,45.5],[-66,44.5],[-70,43.5],[-70.5,41.8],[-74,40.5],[-75.5,38],[-76.3,35.5],[-78,33.8],[-81,31.5],[-81,29.5],[-80,26.5],[-80.5,25.2],[-82,26.5],[-83,29],[-85.5,29.8],[-89,30.3],[-90,29],[-94,29.6],[-97,27.5],[-97.5,24],[-97.5,21.5],[-96,19],[-94.5,18.2],[-91,18.7],[-90.3,21],[-87,21.5],[-87.5,18.5],[-88.3,16],[-86,16],[-83.4,15],[-83.6,11],[-82,9],[-79.5,9.6],[-77.5,8.5],[-77,7.5],[-78.5,7],[-80,7.5],[-81.5,8],[-83.8,8.5],[-85.7,10],[-86,12],[-87.5,13],[-91.5,14],[-94,16],[-96.5,15.7],[-99,16.6],[-102,18],[-105,19.5],[-105.5,21.5],[-106.5,23.2],[-109.5,26.5],[-112,29],[-114,31],[-114.8,30],[-112.5,27],[-110,23],[-110.3,24.2],[-112.2,26],[-114,28],[-115.5,30.5],[-117,32.5],[-118.5,34],[-120.6,34.6],[-122,37],[-123.8,39.5],[-124.2,42],[-124,46],[-124.6,48.3],[-123,48.5],[-125,50],[-127.5,51],[-130,54.5],[-133,57],[-136,58.5],[-139.5,59.8],[-144,60],[-148,60.5],[-151.5,59.5],[-154,57.5],[-158,56.5],[-162,55],[-164.5,54.5],[-160,58],[-162,60],[-165,61],[-164.5,63],[-161,64.5],[-166,65.5],[-168,65.6],[-166,68.5]],
  [[-80,73.5],[-72,72],[-62,67],[-65,62.5],[-72,63],[-78,64.5],[-85,70],[-80,73.5]],
  [[-120,72],[-105,73],[-96,73],[-100,69],[-110,69],[-118,69.5],[-125,71.5],[-120,72]],
  [[-90,76],[-78,77],[-62,82],[-90,82],[-90,76]],
  // Greenland
  [[-73,78],[-66,81],[-45,82.5],[-25,82],[-18,80],[-20,75],[-22,71],[-25,69],[-32,68],[-38,65.5],[-42,61],[-45,60],[-48,61],[-51,64],[-53.5,67],[-54,70.5],[-58,75.5],[-66,76.5],[-73,78]],
  // South America
  [[-77,8],[-75,10.8],[-72,12],[-71.5,10.5],[-68,10.6],[-64,10.7],[-61,10.7],[-60,8.5],[-57,6],[-54,5.5],[-51.5,4],[-50,1.5],[-48.5,-1],[-44,-2.5],[-40,-3],[-37,-5],[-35,-6],[-35,-9],[-37,-12],[-39,-16],[-40,-20],[-41,-22.5],[-44,-23],[-48,-26],[-48.8,-28.5],[-50.5,-31],[-53,-34],[-55,-35],[-57.5,-35.5],[-57,-37.5],[-62,-39],[-62.5,-41],[-65,-42],[-64.5,-45],[-67.5,-46.5],[-66,-48],[-68.3,-50],[-69,-52],[-68.5,-54.5],[-72,-54],[-74.5,-52],[-75.5,-47],[-74,-44],[-73.5,-41],[-73.5,-37],[-71.5,-32.5],[-71.5,-28],[-70.5,-24],[-70.2,-18.5],[-71.5,-17],[-76,-14],[-77.5,-11.5],[-79.5,-7.5],[-81,-6],[-81,-4.5],[-80,-2],[-80.5,0],[-79.5,1.5],[-78.6,2.5],[-77.5,4],[-77.3,6.5],[-77,8]],
  // Australia, Tasmania, New Zealand
  [[113.5,-22],[114,-26.5],[115,-30],[115,-34],[118,-35],[121.5,-33.9],[124,-33],[126,-32.3],[129,-31.6],[131.5,-31.5],[134,-32.5],[135.6,-34.8],[137.5,-33],[138,-35.5],[140,-37.5],[143.5,-38.8],[146.3,-39],[148,-37.8],[150,-37.4],[150.8,-34.5],[152.5,-32],[153.5,-28.5],[153,-25.5],[150.8,-22.5],[149,-20.5],[146.3,-19],[145.3,-15],[143.8,-14],[142.5,-10.8],[141.6,-13],[141.5,-16.5],[140,-17.7],[137.8,-16],[135.5,-14.8],[136.8,-12.2],[133,-11.3],[130.3,-11.3],[129.5,-14.5],[127,-14],[125,-15],[122.2,-17.4],[121,-19.5],[118,-20.4],[116,-20.8],[114,-21.8],[113.5,-22]],
  [[145,-40.8],[148.3,-41],[147.8,-43.3],[146,-43.5],[145,-40.8]],
  [[172.7,-34.4],[175,-36.5],[178.5,-37.7],[177,-39.3],[175.3,-41.6],[173.8,-39.3],[174.6,-36.8],[172.7,-34.4]],
  [[172.7,-40.5],[174.3,-41.7],[173,-43.8],[171,-45],[169,-46.6],[166.5,-46],[168,-44],[171,-42],[172.7,-40.5]],
  // islands
  [[49.3,-12],[50.5,-15.5],[49.5,-17.5],[47.5,-24.5],[45,-25.5],[43.6,-23],[44,-20],[44.4,-16.5],[47,-15],[49.3,-12]],
  [[-5.7,50],[1.4,51.2],[1.7,52.7],[0,53.5],[-1.6,55.5],[-2,57.5],[-3.5,58.6],[-5,58.6],[-6.2,56.5],[-5,55],[-3,54.5],[-3.3,53.4],[-4.6,52.8],[-5.3,51.7],[-3.5,51.4],[-5.7,50]],
  [[-6,52],[-6,54.5],[-7.5,55.3],[-10,54],[-10.3,51.8],[-8,51.5],[-6,52]],
  [[-22,64],[-14,64.5],[-13.5,65.5],[-16,66.5],[-22,66.4],[-24,65],[-22,64]],
  [[130.9,34],[132.5,35.5],[136,35.7],[138.5,37.5],[140,40],[140,41.4],[141.5,41.4],[142,39],[140.8,36],[140,35],[137,34.5],[135,33.5],[133.5,33.5],[131,33.9],[130.9,34]],
  [[129.6,33.3],[131.5,33.5],[131.4,31.4],[130.2,31.2],[129.6,33.3]],
  [[140,41.5],[141.5,42.6],[143.3,42],[145.6,43.3],[142,45.4],[140.4,43.3],[140,41.5]],
  [[79.8,8.2],[80.3,9.8],[81.9,7.5],[81.2,6.2],[80,6.1],[79.8,8.2]],
  [[120.1,23],[121.5,25.3],[121.9,24.5],[120.8,22],[120.1,23]],
  [[95.3,5.6],[97.5,5.2],[100.4,2.3],[103.8,-1],[106,-3],[106,-5.9],[104.5,-5.9],[102.3,-4],[100.3,-1],[98.6,1.7],[95.3,5.6]],
  [[105.2,-6.8],[106.5,-6],[110.5,-6.9],[112.7,-6.9],[114.5,-7.7],[114.5,-8.7],[110,-8.2],[106.5,-7.4],[105.2,-6.8]],
  [[109,1.5],[109.6,-1],[110.2,-3],[114.5,-4],[116.5,-3.5],[116,-1],[118,1],[117.6,4.2],[119,5.2],[117,7],[115.5,5.3],[113,3.2],[111,1.6],[109,1.5]],
  [[119.5,-5.5],[120.5,-1.5],[121,1],[125,1.5],[121.5,0.5],[123,-1],[122,-4.5],[120.8,-2.8],[120.5,-5.5],[119.5,-5.5]],
  [[131,-1],[134,-0.8],[136,-2.2],[138,-1.6],[141,-2.6],[145.5,-4.8],[147.5,-6.2],[147.5,-8],[150,-10.3],[146,-8.2],[143.5,-9],[142.5,-9.3],[141,-9.2],[139,-8.1],[138,-7],[138.5,-5.5],[135.5,-4.4],[132.5,-4],[132,-2.8],[131,-1]],
  [[120,18.5],[122.2,18.5],[122.5,17],[121.5,15.5],[124,13.8],[123,13],[120.6,14.2],[120,16],[120,18.5]],
  [[122,7],[125.5,9.8],[126.5,7.2],[125.5,5.6],[124,6.3],[122,7]],
  [[-85,21.8],[-82,23.2],[-77.5,22.2],[-74.2,20.2],[-77.5,19.8],[-80,21.6],[-85,21.8]],
  [[-74.5,18.4],[-72.5,19.9],[-68.3,18.6],[-71,18],[-74.5,18.4]],
];
const WATER = [
  [[28,41.2],[28,44],[30,46],[33,46],[36,45.3],[39,47],[38,45],[41.5,41.5],[36,41.5],[31,41.1]], // Black Sea
  [[47,45],[50,47],[53,46.5],[54,42],[53,37],[50,37],[49,40],[47.5,42]], // Caspian Sea
];
const inPoly = (x, y, poly) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]; const [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const STEP = 2.5;
const dots = [];
for (let lat = 78 - STEP / 2; lat > -56; lat -= STEP) {
  for (let lon = -180 + STEP / 2; lon < 180; lon += STEP) {
    if (LAND.some((pl) => inPoly(lon, lat, pl)) && !WATER.some((pl) => inPoly(lon, lat, pl))) {
      dots.push(`M${(lon + 180).toFixed(2)} ${(78 - lat).toFixed(2)}h0`);
    }
  }
}
write('assets/images/world-dots.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 134"><path d="${dots.join('')}" stroke="#C9D3E0" stroke-width="1.35" stroke-linecap="round" fill="none"/></svg>\n`);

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
const top = products[products.length - 1];
const megaProducts = `<ul class="mega__list">
${products.map((p) => `  <li class="mega__item"><a class="mega__row" href="${url(p)}"><span class="mega__thumb"><img src="${esc(p.image)}" alt="" ${imgDims(p.image, '40px')} loading="lazy"></span><span><span class="mega__name">${esc(p.name)}</span><span class="mega__tech">${esc(p.techLine)}</span></span><span class="pill">${esc(p.range)}</span>${icon('arrow-right')}</a>${hasPdf(p) ? `<a class="mega__pdf" ${openAttrs(p.pdf)} aria-label="${esc(fullName(p))} datasheet, ${esc(pdfMeta(p.pdf))}, opens in a new tab" title="Datasheet (${esc(pdfMeta(p.pdf))})">${icon('file-text')}</a>` : ''}</li>`).join('\n')}
</ul>
<div class="mega__feature">
  <span class="pill pill--topcon">Top output</span>
  <h4>${esc(fullName(top))}</h4>
  <p>${esc(top.efficiency)} efficiency.</p>
  ${hasPdf(top) ? `<a class="btn-link" ${openAttrs(top.pdf)}>Datasheet<span class="sr-only"> (opens in a new tab)</span></a>
  <span class="file-meta">${esc(pdfMeta(top.pdf))}</span>` : '<a class="btn-link" href="/downloads#datasheets">Download datasheets</a>'}
  <img src="${esc(top.image)}" alt="" ${imgDims(top.image, '100px')} loading="lazy">
</div>`;
stampFile('partials/header.html', [['mega-products', megaProducts]]);
stampFile('partials/footer.html', [
  ['footer-products', products.map((p) => `<li><a href="${url(p)}">${esc(fullName(p))}</a></li>`).join('\n')],
  ['quote-products', products.map((p) => `<option value="${p.slug}">${esc(fullName(p))}</option>`).join('\n')],
]);

// ---------- image slots ----------
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const setAttr = (tag, attr, val) => {
  const re = new RegExp(`\\s${attr}="[^"]*"`);
  if (val === null) return tag.replace(re, '');
  const a = ` ${attr}="${esc(val)}"`;
  return re.test(tag) ? tag.replace(re, a) : tag.replace(/(\s*\/?>)$/, `${a}$1`);
};
const MIME = { svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', ico: 'image/x-icon' };
const stampImages = (html, file) => html.replace(/<(img|link)\b[^>]*\bdata-img="([^"]+)"[^>]*>/g, (tag, el, key) => {
  const slot = IMG[key];
  if (!slot || key.startsWith('_')) throw new Error(`${file}: unknown image slot "${key}" (add it to data/images.json)`);
  if (el === 'link') return setAttr(setAttr(tag, 'href', slot.src), 'type', MIME[(slot.src.split('.').pop() || '').toLowerCase()] || null);
  let t = setAttr(tag, 'src', slot.src || PIXEL);
  t = setAttr(t, 'width', slot.width ? String(slot.width) : null);
  t = setAttr(t, 'height', slot.height ? String(slot.height) : null);
  t = setAttr(t, 'srcset', slot.srcset ? slot.srcset.map(([s, w]) => `${s} ${w}w`).join(', ') : null);
  if (!slot.srcset) t = setAttr(t, 'sizes', null);
  else if (slot.sizes) t = setAttr(t, 'sizes', slot.sizes);
  return t;
});

// ---------- icons: inline Lucide SVGs from assets/icons/ (no sprite, no external file at runtime) ----------
// Accepts a placeholder <i data-icon="name" class="extra"></i> or a previously inlined
// <svg ... data-icon="name" ...>...</svg> (so partials can be rebuilt), and writes a fresh inline SVG.
const ICON_ATTRS = 'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';
const iconBodies = {};
const iconUsage = {};
const iconBody = (name, file) => {
  if (!iconBodies[name]) {
    const src = path.join(root, 'assets/icons', `${name}.svg`);
    if (!fs.existsSync(src)) throw new Error(`${file}: icon "${name}" not found (add assets/icons/${name}.svg)`);
    const m = fs.readFileSync(src, 'utf8').replace(/<!--[\s\S]*?-->/g, '').match(/<svg\b[^>]*>([\s\S]*?)<\/svg>/);
    if (!m || /<script|\son\w+=/i.test(m[1])) throw new Error(`assets/icons/${name}.svg: not a plain SVG icon`);
    iconBodies[name] = m[1].replace(/\s*\n\s*/g, '').replace(/\s+\/>/g, '/>').trim();
  }
  return iconBodies[name];
};
const inlineIcons = (html, file) => html.replace(
  /<i\b([^>]*?)\sdata-icon="([^"]+)"([^>]*)><\/i>|<svg\b([^>]*?)\sdata-icon="([^"]+)"([^>]*)>[\s\S]*?<\/svg>/g,
  (_, a1, n1, a2, b1, n2, b2) => {
    const name = n1 || n2;
    const cls = (((a1 || b1 || '') + (a2 || b2 || '')).match(/class="([^"]*)"/) || [])[1] || '';
    const classes = ['icon', ...cls.split(/\s+/).filter((c) => c && c !== 'icon')].join(' ');
    (iconUsage[name] = iconUsage[name] || new Set()).add(file.replace(/^products\/.*/, 'products/*.html'));
    return `<svg class="${classes}" data-icon="${name}" ${ICON_ATTRS}>${iconBody(name, file)}</svg>`;
  },
);
for (const f of ['partials/head.html', 'partials/header.html', 'partials/footer.html', 'partials/cta-band.html']) write(f, inlineIcons(stampImages(read(f), f), f));

// ---------- stamp partials and shared blocks into every page ----------
const pages = [
  ...fs.readdirSync(root).filter((f) => f.endsWith('.html')),
  ...fs.readdirSync(path.join(root, 'products')).map((f) => `products/${f}`),
];
const MARK = (type) => [`<!-- lpb-${type}:start - edit partials/${type}.html, not this block -->`, `<!-- lpb-${type}:end -->`];
const partial = (type) => read(`partials/${type}.html`).trim();
const ctaBand = partial('cta-band');
let stamped = 0;
for (const f of pages) {
  let html = read(f);
  if (!/lpb-header:start/.test(html)) continue; // redirect stubs
  for (const type of ['head', 'header', 'footer']) {
    const [start, end] = MARK(type);
    const block = `${start}\n${partial(type)}\n${end}`;
    const re = new RegExp(`<!--\\s*lpb-${type}:start\\b[^>]*-->[\\s\\S]*?<!--\\s*lpb-${type}:end\\b[^>]*-->`);
    if (re.test(html)) html = html.replace(re, () => block);
    else throw new Error(`${f}: missing lpb-${type} markers`);
  }
  if (html.includes('<!-- cta-band:start')) html = stampBetween(html, 'cta-band', ctaBand, f);
  if (html.includes('<!-- cert-strip:start')) html = stampBetween(html, 'cert-strip', certStrip, f);
  // <!-- product-cards:start slugs="a,b,c" --> ... <!-- product-cards:end -->
  html = html.replace(/([ \t]*)<!-- product-cards:start slugs="([^"]+)" -->[\s\S]*?<!-- product-cards:end -->/g, (_, pad, slugs) => {
    const picked = slugs.split(',').map((s) => {
      const p = products.find((x) => x.slug === s.trim());
      if (!p) throw new Error(`${f}: unknown product slug "${s}"`);
      return p;
    });
    return `${pad}<!-- product-cards:start slugs="${slugs}" -->\n${indent(picked.map(card).join('\n'), pad.length)}\n${pad}<!-- product-cards:end -->`;
  });
  html = inlineIcons(stampImages(html, f), f);
  write(f, html);
  stamped++;
}

// ---------- checks: internal links + banned copy ----------
const exists = (href) => {
  const p = decodeURI(href.split(/[?#]/)[0]).replace(/^\//, '').replace(/\/$/, '');
  if (p === '') return true;
  return [p, `${p}.html`, `${p}/index.html`].some((c) => fs.existsSync(path.join(root, c)));
};
const broken = new Set();
for (const f of pages) {
  const html = read(f);
  for (const [, href] of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) if (!exists(href)) broken.add(`${href}  (in ${f})`);
  if (/<use\b[^>]*href="[^"#]+#/.test(html)) broken.add(`external SVG <use> reference (icons must be inlined)  (in ${f})`);
  if (/<i\b[^>]*data-icon=/.test(html)) broken.add(`icon placeholder left un-inlined  (in ${f})`);
  for (const [, list] of html.matchAll(/srcset="([^"]*)"/g)) {
    for (const part of list.split(',')) { const s = part.trim().split(' ')[0]; if (s.startsWith('/') && !exists(s)) broken.add(`${s}  (in ${f})`); }
  }
}
// written with escapes so this file does not match its own search
const BANNED = new RegExp(`${String.fromCharCode(0x2014)}|\\bNA\\x42L\\b|54\\x300 ?Pa|24\\x300 ?Pa|Ris\\x65 Pvt|Mechanic\\x61l load|snow lo\\x61d`, 'i');
const scan = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((d) => {
  const rel = path.posix.join(dir, d.name);
  if (d.isDirectory()) return ['.git', 'node_modules', '.lpb'].includes(d.name) ? [] : scan(rel);
  return /\.(html|js|json|css|md|svg)$/.test(d.name) ? [rel] : [];
});
const bannedHits = scan('.').filter((f) => BANNED.test(read(f))).map((f) => `${f}: ${read(f).match(BANNED)[0]}`);

console.log(`Built products.html, downloads.html + ${products.length} product pages; ${dots.length} map dots; stamped ${stamped} pages; ${Object.keys(iconUsage).length} icons inlined.`);
const unusedIcons = fs.readdirSync(path.join(root, 'assets/icons')).filter((f) => f.endsWith('.svg') && !iconUsage[f.slice(0, -4)]);
if (unusedIcons.length) console.log(`Unused files in assets/icons: ${unusedIcons.join(', ')}`);
if (process.argv.includes('--icons')) {
  console.log('Icon usage:');
  for (const name of Object.keys(iconUsage).sort()) console.log(`  ${name}: ${[...iconUsage[name]].sort().join(', ')}`);
}
if (broken.size) console.error(`Broken internal links:\n  ${[...broken].join('\n  ')}`);
if (bannedHits.length) console.error(`Banned copy found:\n  ${bannedHits.join('\n  ')}`);
if (broken.size || bannedHits.length) process.exit(1);
