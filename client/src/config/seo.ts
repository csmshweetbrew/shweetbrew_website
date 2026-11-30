/*
 * What search engines show for each language, and the site's two addresses (English at /,
 * Hebrew at /he). Used by the page at runtime and by seo-build.ts at build time.
 */

export const SITE_URL = "https://shweetbrew.com";
export const PAGE_URL = { en: `${SITE_URL}/`, he: `${SITE_URL}/he` };

export const TITLE = { en: "Shweet Brew: Biltong, Boerewors & Braai Culture in Israel", he: "שוויט ברו: בילטונג, בוארווורס ותרבות הברייי בישראל" };
export const DESCRIPTION = {
  en: "South African biltong, boerewors and drywors, American-style jerky and sauces. Made in Modiin, delivered across Israel.",
  he: "בילטונג, בוארווורס ודרייוורס דרום אפריקאיים, ג'רקי בסגנון אמריקאי ורטבים. מיוצרים במודיעין ונשלחים לכל הארץ.",
};
