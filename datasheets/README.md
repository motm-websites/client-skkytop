# Datasheets & certificates

Every downloadable PDF (5 datasheets + 8 certificates) is listed once in `data/downloads.json`.
The Downloads page, the datasheet teaser on /products and /insights, the product cards and each
product page's "Download Datasheet" button all read their link from that file.

To publish a file:

1. Put the PDF in this folder, e.g. `datasheets/ace-540-555.pdf`.
2. Set its `pdf` field in `data/downloads.json`, e.g. `"pdf": "/datasheets/ace-540-555.pdf"`.
3. Run `node scripts/build.js`.

While `pdf` is empty, the link shows "Coming soon" and clicking it shows a
"This file will be available soon" message instead of a broken download.
