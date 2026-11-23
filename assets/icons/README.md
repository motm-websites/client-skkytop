# Icons

Line icons from [Lucide](https://lucide.dev) (ISC licence, free for commercial use), downloaded as static SVGs from `lucide-static` v0.469.0 (`solar-panel.svg` from v1.77.0). `brand-x.svg` is drawn in the same style because Lucide has no X logo. The Instagram, LinkedIn, YouTube and Facebook files are Lucide's own outline brand icons.

Nothing loads these files at runtime. `scripts/build.js` reads them and inlines the SVG markup wherever the HTML has a placeholder:

    <i data-icon="arrow-right"></i>                 -> inline <svg class="icon" ...>
    <i data-icon="zap" class="icon-lg"></i>          -> inline <svg class="icon icon-lg" ...>

After a build the placeholder becomes `<svg class="icon" data-icon="arrow-right" ...>`, and the next build refreshes it, so partials can be re-built safely. To add an icon, drop its Lucide SVG in this folder and use its file name in `data-icon`.
