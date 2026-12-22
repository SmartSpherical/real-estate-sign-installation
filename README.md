# Northline Sign Posts: website

Real estate sign installation website, in English and 简体中文.
Hosted free on GitHub Pages; there's no build step and nothing to install.

## Updating prices, contact info and text

Everything a customer sees lives in **one file: [`config.js`](config.js)**.

1. Open `config.js` on GitHub and click the ✏️ pencil icon.
2. Change what you need (see below).
3. Click **Commit changes**. The live site updates in about a minute.

| What you want to change | Where in `config.js` |
| --- | --- |
| Phone, WeChat, email, hours, service area | `contact` |
| Business name, tagline | `business` |
| Service prices & descriptions | `services` → `price`, `unit`, `blurb` |
| Package prices | `packages` → `price` |
| Calculator add-ons (zones, extras, volume discount) | `estimator` |
| Headline numbers (signs installed, rating…) | `stats` |
| Reviews, FAQ | `testimonials`, `faq` |

Rules of thumb:

- Text that looks like `{ en: "...", zh: "..." }` has an English and a Chinese version. Update both.
- Prices are plain numbers: `75`, not `"$75"`.
- Keep the quotes and the comma at the end of each line.
- Leave a field as `""` to hide it (e.g. `email: ""` hides the email row).

### Getting quote requests by email

Quote requests are emailed to **garylamrealty@outlook.com** through [FormSubmit](https://formsubmit.co) (free, no account).
The very first request sends a one-time **activation email** to that inbox. Click the link in it, and every request after that arrives as a normal email (reply goes straight to the customer if they gave an email).
To change the address, edit the end of `contact.formEndpoint` in `config.js`.

### After big edits

If a change doesn't show up, browsers may be holding an old copy. In `index.html`, bump the `?v=` number on the lines that load `styles.css`, `config.js`, `i18n.js`, `ld.js`, `app.js` and `film.js`.

### Search engines (SEO)

- The page title, description and social-preview tags are written directly in `index.html` so Google, WeChat and iMessage previews see them without running JavaScript. If you change the business name, phone or service area, update those lines too.
- After editing services, prices, hours or FAQ in `config.js`, run `node tools/build-seo.js` to refresh the structured data (Google rich results) baked into `index.html`. The live page also rebuilds it on load.
- `seo.url` in `config.js` is the site's public address. If you move to your own domain, change it there and in `index.html`, `robots.txt` and `sitemap.xml`.
- `og-image.jpg` is the picture shown when the link is shared.

## Files

- `config.js` – business details, prices, services, FAQ (edit this)
- `i18n.js` – interface wording (buttons, headings) in both languages
- `index.html`, `styles.css` – page structure and design
- `app.js` – renders the page from the config; calculator, form and animations
- `film.js` – plays the hero and process films as you scroll
- `film/` – the finished film frames (landscape and portrait)
- `tools/film/` – the Blender scene the films are rendered from
- `ld.js`, `tools/build-seo.js` – structured data for search engines
- `robots.txt`, `sitemap.xml`, `og-image.jpg` – search & sharing

Tip: add `?lang=zh` or `?lang=en` to the link to open the site in a specific language, e.g. for sharing in WeChat.
