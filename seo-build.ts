/*
 * SEO pages, written after every build (SEO work, 2026-11-30). The site is one React page that only
 * shows its content once JavaScript runs. Google runs it (slowly); most AI search crawlers don't.
 * So the build adds, from the site's own product, delivery and FAQ files:
 *
 *   dist/public/index.html  English at /: plus the hreflang links and a plain-text copy of the content
 *                           in <noscript> (what a crawler without JavaScript reads; visitors never see it)
 *   dist/public/he.html     the same page in Hebrew at /he: lang/dir, Hebrew title, description,
 *                           canonical and share tags, hreflang, the Hebrew text copy
 *   dist/public/sitemap.xml both addresses, each naming the other
 *   dist/public/llms.txt    a short summary for AI assistants (products, prices, delivery, how to order)
 *
 * Prices and areas come from client/src/config (they match the live database, which the site reads at
 * runtime). If prices change only in the database, rebuild so this copy follows.
 */
import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import { PRODUCTS, getCategoryNameHebrew, getTranslatedProductName, getTranslatedProductDescription, sizeLabel, isAdultProduct } from "./client/src/config/products";
import { deliveryZones, zoneName, zoneCities, zoneDays, PRODUCTION_DAY, CUTOFF_HOUR } from "./client/src/config/deliveryZones";
import { FAQ_ITEMS } from "./client/src/config/faq";
import { DESCRIPTION, PAGE_URL, SITE_URL, TITLE } from "./client/src/config/seo";
import { SITE_CONFIG } from "./client/src/config/site";

type Lang = "en" | "he";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const shekel = (n: number) => `₪${n}`;
const L = (lang: Lang, en: string, he: string) => (lang === "he" ? he : en);

// Sanity: the build step and the site must agree on these (seo-build.ts is the only reader of both)
if (PRODUCTION_DAY !== 3 || CUTOFF_HOUR !== 12) throw new Error("seo-build: the order days changed; update the 'how to order' text");

function catalogue(lang: Lang) {
  return PRODUCTS.map((c) => ({
    name: lang === "he" ? getCategoryNameHebrew(c.name.toUpperCase()) || c.name : c.name,
    items: c.variants
      .filter((v) => v.isAvailable !== false)
      .map((v) => ({
        id: v.id,
        name: getTranslatedProductName(v.id, lang) || v.name,
        description: getTranslatedProductDescription(v.id, lang) || v.description,
        sizes: v.sizes.map((s) => `${sizeLabel(s.size, lang)} ${shekel(s.price)}`).join(", "),
        adult: isAdultProduct(v.id),
      })),
  })).filter((c) => c.items.length);
}

function areas(lang: Lang) {
  return deliveryZones.map((z) => ({
    name: zoneName(z, lang),
    fee: z.price < 0 ? L(lang, "price by arrangement", "מחיר בתיאום") : z.price === 0 ? L(lang, "free", "חינם") : shekel(z.price),
    days: zoneDays(z, lang),
    towns: zoneCities(z, lang).join(", "),
  }));
}

const howToOrder = (lang: Lang) => L(lang,
  "Order on shweetbrew.com: choose your products and your delivery area, then pay with Bit or PayBox, by bank transfer, or in cash in Modiin. Everything is made on Wednesday; orders close on Tuesday at 12:00.",
  "מזמינים באתר shweetbrew.com: בוחרים מוצרים ואזור משלוח, ומשלמים ב-Bit או PayBox, בהעברה בנקאית, או במזומן במודיעין. הכל מוכן ביום רביעי; ההזמנות נסגרות ביום שלישי ב-12:00.");

/** The page's content as plain HTML, for crawlers that don't run JavaScript */
function noscript(lang: Lang): string {
  const c = SITE_CONFIG.contact;
  const out: string[] = [];
  out.push(`<h1>${esc(TITLE[lang])}</h1>`, `<p>${esc(DESCRIPTION[lang])}</p>`);
  out.push(`<p><a href="${lang === "he" ? PAGE_URL.en : PAGE_URL.he}" hreflang="${lang === "he" ? "en" : "he"}">${lang === "he" ? "English" : "עברית"}</a></p>`);
  out.push(`<h2>${L(lang, "Products", "מוצרים")}</h2>`);
  for (const cat of catalogue(lang)) {
    out.push(`<h3>${esc(cat.name)}</h3><ul>`);
    for (const p of cat.items) out.push(`<li><strong>${esc(p.name)}</strong>: ${esc(p.sizes)}${p.adult ? ` (${L(lang, "contains alcohol, 18+ only", "מכיל אלכוהול, מגיל 18 בלבד")})` : ""}. ${esc(p.description)}</li>`);
    out.push(`</ul>`);
  }
  out.push(`<h2>${L(lang, "How to order", "איך מזמינים")}</h2><p>${esc(howToOrder(lang))}</p>`);
  out.push(`<h2>${L(lang, "Delivery areas", "אזורי משלוח")}</h2><ul>`);
  for (const a of areas(lang)) out.push(`<li><strong>${esc(a.name)}</strong> (${esc(a.fee)}; ${esc(a.days)}): ${esc(a.towns)}</li>`);
  out.push(`</ul><h2>${L(lang, "Questions and answers", "שאלות ותשובות")}</h2>`);
  for (const f of FAQ_ITEMS) out.push(`<h3>${esc(f.question[lang])}</h3>${f.answer[lang].split(/\n\s*\n/).map((p) => `<p>${esc(p.trim())}</p>`).join("")}`);
  out.push(`<h2>${L(lang, "Contact", "צור קשר")}</h2><p>WhatsApp / ${L(lang, "phone", "טלפון")}: <a href="tel:${c.phone}">${esc(c.whatsappDisplay)}</a> · ${L(lang, "Email", "מייל")}: <a href="mailto:${c.email}">${esc(c.email)}</a> · <a href="${SITE_CONFIG.social.instagram}">Instagram</a> · <a href="${SITE_CONFIG.social.facebook}">Facebook</a></p>`);
  return `<noscript><div class="seo-text">\n${out.join("\n")}\n</div></noscript>`;
}

const hreflang = `<link rel="alternate" hreflang="en" href="${PAGE_URL.en}" />
    <link rel="alternate" hreflang="he" href="${PAGE_URL.he}" />
    <link rel="alternate" hreflang="x-default" href="${PAGE_URL.en}" />`;

/** Replace exactly one occurrence, or stop the build (so a changed index.html can't slip through half-done) */
function swap(html: string, from: string | RegExp, to: string, what: string): string {
  const n = typeof from === "string" ? html.split(from).length - 1 : (html.match(new RegExp(from.source, from.flags.includes("g") ? from.flags : from.flags + "g")) || []).length;
  if (n !== 1) throw new Error(`seo-build: expected one ${what} in index.html, found ${n}`);
  return html.replace(from, () => to);
}

function englishPage(html: string): string {
  html = swap(html, '<link rel="canonical" href="https://shweetbrew.com/" />', `<link rel="canonical" href="${PAGE_URL.en}" />\n    ${hreflang}`, "canonical link");
  return swap(html, '<div id="root"></div>', `<div id="root"></div>\n    ${noscript("en")}`, "root div");
}

function hebrewPage(englishSource: string): string {
  let html = englishSource;
  const tag = html.match(/<html lang="en"([^>]*)>/);
  if (!tag) throw new Error("seo-build: expected <html lang=\"en\" ...> in index.html");
  html = swap(html, tag[0], `<html lang="he" dir="rtl"${tag[1]}>`, "html tag");
  html = swap(html, /<title>[^<]*<\/title>/, `<title>${esc(TITLE.he)}</title>`, "title");
  html = swap(html, /<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(DESCRIPTION.he)}" />`, "description");
  html = swap(html, '<link rel="canonical" href="https://shweetbrew.com/" />', `<link rel="canonical" href="${PAGE_URL.he}" />\n    ${hreflang}`, "canonical link");
  html = swap(html, '<meta property="og:url" content="https://shweetbrew.com/" />', `<meta property="og:url" content="${PAGE_URL.he}" />`, "og:url");
  html = swap(html, /<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${esc(TITLE.he)}" />`, "og:title");
  html = swap(html, /<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${esc(DESCRIPTION.he)}" />`, "og:description");
  html = swap(html, '<meta property="og:locale" content="en_US" />', '<meta property="og:locale" content="he_IL" />', "og:locale");
  html = swap(html, '<meta property="og:locale:alternate" content="he_IL" />', '<meta property="og:locale:alternate" content="en_US" />', "og:locale:alternate");
  return swap(html, '<div id="root"></div>', `<div id="root"></div>\n    ${noscript("he")}`, "root div");
}

function sitemap(): string {
  const day = new Date().toISOString().slice(0, 10);
  const alt = `\n    <xhtml:link rel="alternate" hreflang="en" href="${PAGE_URL.en}" />\n    <xhtml:link rel="alternate" hreflang="he" href="${PAGE_URL.he}" />\n    <xhtml:link rel="alternate" hreflang="x-default" href="${PAGE_URL.en}" />`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
  <url>
    <loc>${PAGE_URL.en}</loc>
    <lastmod>${day}</lastmod>${alt}
  </url>
  <url>
    <loc>${PAGE_URL.he}</loc>
    <lastmod>${day}</lastmod>${alt}
  </url>
</urlset>
`;
}

function llms(): string {
  const c = SITE_CONFIG.contact;
  const lines = [
    "# Shweet Brew",
    "",
    `> ${DESCRIPTION.en} Website in English (${PAGE_URL.en}) and Hebrew (${PAGE_URL.he}).`,
    "",
    "## How to order",
    "",
    howToOrder("en"),
    "",
    "## Products and prices (NIS)",
    "",
  ];
  for (const cat of catalogue("en")) {
    lines.push(`### ${cat.name}`, "");
    for (const p of cat.items) lines.push(`- ${p.name}: ${p.sizes}${p.adult ? " (contains alcohol, 18+ only)" : ""}. ${p.description}`);
    lines.push("");
  }
  lines.push("## Delivery areas", "");
  for (const a of areas("en")) lines.push(`- ${a.name} (${a.fee}; ${a.days}): ${a.towns}`);
  lines.push("", "## Questions and answers", "");
  for (const f of FAQ_ITEMS) lines.push(`### ${f.question.en}`, "", f.answer.en.trim(), "");
  lines.push("## Contact", "", `- WhatsApp / phone: ${c.whatsappDisplay}`, `- Email: ${c.email}`, `- Instagram: ${SITE_CONFIG.social.instagram}`, `- Facebook: ${SITE_CONFIG.social.facebook}`, `- Website: ${SITE_URL}/`, "");
  return lines.join("\n");
}

export function seoPages(): Plugin {
  let outDir = "";
  return {
    name: "shweetbrew-seo-pages",
    apply: "build",
    configResolved(config) { outDir = config.build.outDir; },
    closeBundle() {
      const file = (f: string) => path.join(outDir, f);
      const source = fs.readFileSync(file("index.html"), "utf8");
      fs.writeFileSync(file("he.html"), hebrewPage(source));
      fs.writeFileSync(file("index.html"), englishPage(source));
      fs.writeFileSync(file("sitemap.xml"), sitemap());
      fs.writeFileSync(file("llms.txt"), llms());
    },
  };
}
