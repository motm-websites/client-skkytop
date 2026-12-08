# Certificates

Certificate cards on /downloads come from `certificates` in `data/products.json`. To publish one, put the PDF here with a clean lowercase name (for example `skkytop-iec-61215-certificate.pdf`), set its `"pdf"` to `/certificates/<file>.pdf`, and run `node scripts/build.js`. The card then opens the PDF in a new tab, offers a download and shows the file size. Until `"pdf"` is set, the card shows "Coming soon".

| Slug | Certificate |
|------|-------------|
| `iec-61215` | IEC 61215 |
| `iec-61730` | IEC 61730 |
| `iec-62804` | IEC 62804 |
| `is-14286-bis` | IS 14286 / BIS |
| `almm` | ALMM listing |
| `iso-9001` | ISO 9001:2015 |
| `iso-14001` | ISO 14001:2015 |
| `iso-45001` | ISO 45001:2018 |
