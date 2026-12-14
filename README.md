# Cute Star Abaya & Shela

Cute Star Abaya & Shela is an independent boutique in Mohamed Bin Zayed City, Abu Dhabi. Visitors can browse abayas and shelas, learn about custom sizing and tailoring, and contact the boutique to arrange a fitting.

## Pages

| Page | File |
| --- | --- |
| Home | [index.html](index.html) |
| Collection | [collection.html](collection.html) |
| Abayas | [collection/abayas.html](collection/abayas.html) |
| Shelas | [collection/shelas.html](collection/shelas.html) |
| Custom sizing & tailoring | [collection/custom-sizing.html](collection/custom-sizing.html) |
| Fitting | [fitting.html](fitting.html) |
| Style inspiration | [style-inspiration.html](style-inspiration.html) |
| About | [about.html](about.html) |
| FAQ & enquiries | [faq.html](faq.html) |
| Contact | [contact.html](contact.html) |

## Before sharing

- **The owner has not yet confirmed WhatsApp on 056 814 1075.** Confirm the number with the owner. On a phone, test the [call link](tel:+971568141075) and [WhatsApp link](https://wa.me/971568141075) and check the prefilled enquiry on each page.
- Ask the owner to check the [Maps search](https://www.google.com/maps/search/?api=1&query=Cute%20Star%20Abaya%20%26%20Shela%20Al%20Maydour%20St%20Mohamed%20Bin%20Zayed%20City%20Abu%20Dhabi), the supermarket entrance described on [Contact](contact.html) and the [Instagram profile](https://www.instagram.com/cutestar_abaya/).
- Confirm the collection descriptions, fitting steps, photographs, pick-up and delivery information, and closing rating. Visitors ask the boutique directly about opening times.
- Review the [sharing image](images/whatsapp-preview.jpg) on a phone. Repeat the mobile audits after deployment.

## Deploy on Vercel

Import the GitHub repository into Vercel. Choose **Other** as the framework preset and use the repository root. Leave the install and build commands empty and set the output directory to `.`.

[vercel.json](vercel.json) sets the static output, security headers and caching rules. [.vercelignore](.vercelignore) excludes documentation, maintenance scripts, QA and local reports.

The configured origin is `https://cute-star-abaya.vercel.app`. The home canonical ends in `/`. Other pages keep their `.html` paths. [404.html](404.html) loads assets from the site root so it also works on nested URLs. It carries `noindex` and is excluded from [sitemap.xml](sitemap.xml).

### Change the site origin

From the repository root, pass the new origin without a path, query, credentials or fragment.

```sh
node scripts/set-site-url.mjs https://example.com
```

The script reads the current canonical URL from [index.html](index.html). It updates all ten pages, including the three in `collection/`, plus the 404, [robots.txt](robots.txt), sitemap and this README. Repeating the command with the same origin leaves the files untouched. Redeploy after a change.

## Mobile loading

- Each page preloads its hero at high priority with the same WebP candidates and sizes used by the picture. Home switches to the wide photograph at 768 pixels.
- Each photograph has explicit dimensions, alt text and responsive sizes. Below the hero, photographs load lazily and decode asynchronously.
- [site.css](site.css) contains the palette, typography and layout. Both local WOFF2 faces preload with `font-display: swap`. [site.js](site.js) runs after the browser parses the page.
- Give replacement photographs, fonts and the favicon new filenames. Vercel caches these assets for a year. Browsers revalidate HTML, CSS and JavaScript on each visit.

## Local verification

Run these commands from the repository root with Node.js, Chrome, Hallmark and Python 3. The local `qa/node_modules` link supplies `playwright-core`, `puppeteer-core`, `lighthouse` and `chrome-launcher`. For a fresh clone, install those packages under `qa/` or link an existing installation. [qa/server.mjs](qa/server.mjs) selects Chrome and accepts a `CHROME_PATH` override.

```sh
node qa/sloplint.mjs
node qa/check.mjs
node qa/hero-contrast.mjs
node qa/hero-brightness.mjs
python3 qa/contrast.py
node qa/shots.mjs
node qa/lh.mjs
```

The browser checks start and stop their own local servers. They cover the ten pages and the 404 at 360, 390 and 430 pixels. The photo tests cover seven widths from 360 to 1920 pixels. The opening views at 390 × 844 are saved in `qa/reports/shots/`.

Lighthouse measures one page at a time and saves local results in `lighthouse/` with a table in `lighthouse-summary.md`. After deployment, run `node qa/lh.mjs --live` to test the configured origin. Live scores and their table go to `lighthouse/live/`.
