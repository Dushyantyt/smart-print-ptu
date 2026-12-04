# SmartPrint – PTU Student Printing Portal

Frontend prototype built with React, Vite, Tailwind CSS, Lucide icons and PDF.js.

**It does not upload files, take payments or print.** PDFs are read only in the browser. Prices are demonstration values.

## Install and run

Requires Node.js 22.13 or newer (`node -v`). The first install needs internet access.

```bash
unzip smartprint.zip
cd smartprint
npm install
npm run dev        # open the address shown, usually http://localhost:5173
```

```bash
npm test           # unit tests: validation, page ranges, pricing
npm run build      # production files in dist/
npm run preview    # serve the production build locally
```

After the first `npm install`, commit the generated `package-lock.json`.

## Add the official PTU logo

The header shows a dashed **placeholder**, not the university logo.

1. Get the official logo from the university (https://ptu.ac.in or its administration) and confirm you may use it.
2. Save it as `public/ptu-logo.png` (a transparent PNG or SVG, at least 150 px tall).
3. In `src/config/site.js`, set `logoSrc: '/ptu-logo.png'`.

The header keeps the logo's proportions. Use the file unaltered. `public/favicon.svg` is SmartPrint's own printer icon.

## Customise

| What | Where |
| --- | --- |
| Prices, copy limit, file size limit | `src/config/pricing.js` (also update the "10 MB" wording in `DropZone.jsx`, `HowItWorks.jsx` and `utils/file.js`) |
| Contact details, name, logo | `src/config/site.js` |
| Colours and font | `@theme` in `src/index.css` (colours are PTU-inspired, not official brand values) |
| Privacy Policy and Terms (drafts) | `src/pages/` |

Pricing assumption: the rate is per printed page (one side). Double-sided uses fewer sheets at the same per-page rate, and each copy starts on a new sheet.

## Folder structure

```
smartprint/
├── index.html
├── package.json
├── vite.config.js
├── .env.example
├── public/            favicon and logo placeholder
├── tests/             unit tests
└── src/
    ├── main.jsx, App.jsx, index.css
    ├── config/        site details and prices
    ├── utils/         file validation, page ranges, order calculation
    ├── services/      pdf.js (page count), api.js (future Flask API)
    ├── hooks/         usePdfUpload, useHashRoute
    ├── pages/         Home, Privacy, Terms
    └── components/
        ├── layout/    Header, Footer, Logo
        ├── ui/        Card, ChoiceGroup, SectionHeading
        ├── upload/    UploadCard, DropZone, UploadProgress, FileDetails
        ├── print/     PrintPreferences, OrderSummary
        └── sections/  Hero, HowItWorks, Pricing, Contact
```

## Connecting Flask later

`src/services/api.js` defines `uploadDocument()` and `createOrder()` with a proposed contract. Nothing calls them yet.

1. Copy `.env.example` to `.env.local`, set `VITE_API_BASE_URL`, and restart `npm run dev`.
2. Enable CORS in Flask for the frontend's address.
3. Call `uploadDocument(doc.file)` and then `createOrder(documentId, preferences)` from the order button in `OrderSummary.jsx`.
4. The progress bar currently measures local file reading. For real upload progress, use `XMLHttpRequest.upload.onprogress`.
5. Update the "not sent to any server" wording, the footer, How It Works and the legal pages.

The server must not trust the browser: re-check type and size, count pages, calculate the price, scan and delete files on a schedule, require login, and confirm payment with the payment provider before printing.
