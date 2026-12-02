/*
 * Flavours (Round 1, option A, 2026-12-02): every product card gets its flavour's colour and a short
 * taste line, so flavours that share a photo still look different. A product added later in the admin
 * app gets a colour from its name and its tagline as the taste line.
 */
import { getTranslatedProductTagline, type Language } from "./products";

export type Flavour = "classic" | "teriyaki" | "sweet" | "hot";

/** Sand, amber, orange, red: they also differ in lightness, so they don't rely on hue alone */
export const FLAVOUR_COLOUR: Record<Flavour, { bg: string; ink: string }> = {
  classic: { bg: "#d8c49a", ink: "#090706" },
  teriyaki: { bg: "#a8662e", ink: "#f5e9d9" },
  sweet: { bg: "#e9822e", ink: "#090706" },
  hot: { bg: "#cd2027", ink: "#f5e9d9" },
};

export function flavourOf(variantId: string): Flavour {
  const id = variantId.toLowerCase();
  if (id.includes("teriyaki")) return "teriyaki";
  if (id.includes("sweet-chilli") || id.endsWith("-sauce")) return "sweet";
  if (id.includes("chilli") || id.includes("shots")) return "hot";
  return "classic";
}

/** One short line on how it tastes (from each product's own description) */
const TASTE: Record<string, { en: string; he: string }> = {
  "biltong-traditional": { en: "Coriander, black pepper and vinegar", he: "כוסברה, פלפל שחור וחומץ" },
  "biltong-teriyaki": { en: "Sweet, savoury, a little sticky", he: "מתוק, מלוח וקצת דביק" },
  "biltong-sweet-chilli": { en: "Sweet heat with a kick", he: "חום מתוק עם עוקץ" },
  "biltong-chilli": { en: "Seriously spicy", he: "חריף בהחלט" },
  "boerewors-classic": { en: "Coriander-spiced, ready for the braai", he: "מתובלת בכוסברה, מוכנה לגריל" },
  "drywors-classic": { en: "Thin, dried, the road-trip snack", he: "דקה ומיובשת, החטיף לדרך" },
  "holy-land-jerky-cowboy": { en: "Soya, salt, pepper, onion and garlic", he: "סויה, מלח, פלפל, בצל ושום" },
  "holy-land-jerky-teriyaki": { en: "Savoury-sweet glaze", he: "זיגוג מלוח-מתוק" },
  "holy-land-jerky-sweet-chilli": { en: "Heat and sweet", he: "חריף ומתוק" },
  "holy-land-jerky-chilli": { en: "A serious burn", he: "חריפות רצינית" },
  "holy-land-jerky-chicken-sweet-chilli": { en: "Lean chicken, sweet heat", he: "עוף רזה, חריף-מתוק" },
  "holy-land-jerky-chicken-teriyaki": { en: "Lean chicken, savoury-sweet", he: "עוף רזה, מלוח-מתוק" },
  "shweetbrew-shots": { en: "Chilli, cinnamon and vanilla", he: "צ'ילי, קינמון ווניל" },
  "chilli-sauce": { en: "Sweet chilli for everything", he: "צ'ילי מתוק לכל דבר" },
};

export function tasteLine(variantId: string, language: Language): string {
  return TASTE[variantId]?.[language] ?? getTranslatedProductTagline(variantId, language);
}
