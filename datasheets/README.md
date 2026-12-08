# Datasheets

One PDF per product. The path is set once, in `"pdf"` on each product in `data/products.json`, and `node scripts/build.js` uses it for the product page button, the /products datasheet teaser, the /downloads cards and the Products mega menu (file size is read from the file at build time).

| File | Product |
|------|---------|
| `skkytop-ace-540-555-datasheet.pdf` | ACE 540–555 Wp (Mono PERC) |
| `skkytop-ace-580-600-datasheet.pdf` | ACE 580–600 Wp (Mono PERC) |
| `skkytop-ace-pro-580-605-datasheet.pdf` | ACE Pro 580–605 Wp (N-Type TOPCon) |
| `skkytop-ace-max-610-625-datasheet.pdf` | ACE MAX 610–625 Wp (N-Type TOPCon) |
| `skkytop-ace-max-615-650-datasheet.pdf` | ACE MAX 615–650 Wp (N-Type TOPCon) |

To replace a datasheet, overwrite the file with the same name, then re-render its page-1 thumbnail in `assets/images/datasheets/<slug>-page1.webp` (600 px wide) and `<slug>-page1-1200.webp`, and run the build. Use lowercase names without spaces. The build fails if a `"pdf"` path does not exist.
