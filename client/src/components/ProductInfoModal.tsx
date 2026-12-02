/*
 * The product panel (Round 1, option A, 2026-12-02): opened by a tap anywhere on a product card.
 * Thumbnail + name + description on top, then the sizes and "Add to bag", then ingredients,
 * allergens and nutrition folded under one line. A sheet from the bottom on phones, a centred
 * popup on computers. Closes on X, backdrop click or Escape.
 */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { lockPageScroll } from "@/lib/smoothScroll";
import { productThumb } from "@/lib/images";
import { Check, ChevronDown, X } from "lucide-react";
import { FLAVOUR_COLOUR, flavourOf } from "@/config/flavours";
import { GOOGLE_REVIEWS_LINK, panelQuote } from "@/config/reviews";
import { getWhatsAppLink } from "@/config/site";
import { useLanguage } from "@/contexts/LanguageContext";
import { translations } from "@/config/languages";
import { adultText, getTranslatedProductDescription, getCategoryNameHebrew, getTranslatedIngredients, getTranslatedAllergens, getTranslatedProductName, type ProductVariant, sizeLabel } from "@/config/products";

type ProductInfoModalProps = {
  variant: ProductVariant;
  categoryName: string;
  isOpen: boolean;
  onClose: () => void;
  /** Adds one pack to the bag; left out for a product that isn't available */
  onAdd?: (size: string, price: number, el: HTMLElement) => void;
};

export default function ProductInfoModal({ variant, categoryName, isOpen, onClose, onAdd }: ProductInfoModalProps) {
  const { language } = useLanguage();
  const t = translations.products;
  const L = (en: string, he: string) => (language === "he" ? he : en);
  const firstInStock = Math.max(0, variant.sizes.findIndex((s) => s.stock !== 0));
  const [picked, setPicked] = useState(firstInStock);
  const [added, setAdded] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);

  // Each opening starts on the first size in stock, nothing added yet
  useEffect(() => {
    if (!isOpen) return;
    setPicked(firstInStock);
    setAdded(false);
    return () => window.clearTimeout(closeTimer.current);
  }, [isOpen, firstInStock]);

  useEffect(() => {
    lockPageScroll(isOpen);
    return () => lockPageScroll(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const name = getTranslatedProductName(variant.id, language);
  const stats = [
    { label: t.protein[language], value: variant.nutrition?.protein || "50g" },
    { label: t.fat[language], value: variant.nutrition?.fat || "8g" },
    { label: t.carbs[language], value: variant.nutrition?.carbs || "2g" },
    { label: t.calories[language], value: variant.nutrition?.calories || "300" },
  ];
  const ingredients = getTranslatedIngredients(variant.id, language);
  const allergens = getTranslatedAllergens(variant.id, language);
  const adult = adultText(variant.id, language);
  const labelStyle = { color: "var(--brand-fire-bright)", letterSpacing: "0.08em" };
  const colour = FLAVOUR_COLOUR[flavourOf(variant.id)];
  const quote = panelQuote(categoryName); // one real line from a Google review about this range
  const size = variant.sizes[picked];
  const add = (el: HTMLElement) => {
    if (!onAdd || !size || size.stock === 0 || added) return;
    onAdd(size.size, size.price, el);
    setAdded(true);
    closeTimer.current = window.setTimeout(onClose, 900); // a moment to read "Added", then back to the shop
  };

  // Portal to <body> so the popup sits above every card (cards create their own stacking contexts)
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 info-modal-backdrop"
      style={{ backgroundColor: "oklch(0 0 0 / 0.7)" }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={name}
        data-lenis-prevent className="info-modal relative w-full max-w-[36.5rem] max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-lg p-5 sm:p-7 space-y-5"
        style={{
          backgroundColor: "var(--background)",
          border: "1px solid color-mix(in oklab, var(--accent) 60%, transparent)",
          boxShadow: "0 30px 80px oklch(0 0 0 / 0.6)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t.close[language]}
          className="absolute top-4 end-4 w-10 h-10 grid place-items-center rounded-full transition-colors hover:bg-white/10"
          style={{ color: "var(--foreground)" }}
        >
          <X className="w-6 h-6" />
        </button>

        {/* Header: thumbnail + name + description */}
        <div className="flex gap-4 pe-10">
          <img
            src={productThumb(variant.image)}
            alt=""
            className="w-[6.5rem] h-[6.5rem] sm:w-[7.75rem] sm:h-[7.75rem] rounded object-cover shrink-0"
          />
          <div className="min-w-0">
            <p className="text-[0.9rem] font-bold uppercase flex items-center gap-2" style={labelStyle}>
              <span aria-hidden="true" className="inline-block w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: colour.bg }} />
              {language === "en" ? categoryName : getCategoryNameHebrew(categoryName)}
            </p>
            <h2
              className="leading-none mb-1.5"
              style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: "2.25rem", letterSpacing: "0.04em", color: "var(--foreground)" }}
            >
              {name}
            </h2>
            <p className="text-[1rem] leading-snug" style={{ color: "var(--brand-cream-dim)" }}>
              {getTranslatedProductDescription(variant.id, language)}
            </p>
          </div>
        </div>

        {/* Sizes and Add to bag */}
        {onAdd && (
          <div className="info-buy">
            <fieldset className="info-sizes">
              <legend>{t.pickSize[language]}</legend>
              <div>
                {variant.sizes.map((s, i) => {
                  const soldOut = s.stock === 0;
                  return (
                    <button
                      key={s.size}
                      type="button"
                      className="info-size"
                      aria-pressed={i === picked}
                      disabled={soldOut}
                      onClick={() => { setPicked(i); setAdded(false); }}
                    >
                      <strong>{sizeLabel(s.size, language)}</strong>
                      <span>{soldOut ? L("Sold out", "אזל") : `₪${s.price}`}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <button type="button" className={`info-add ${added ? "is-added" : ""}`} onClick={(e) => add(e.currentTarget)} disabled={!size || size.stock === 0}>
              {added ? (
                <><Check className="w-5 h-5" strokeWidth={3} aria-hidden="true" />{L("Added. Shweet choice.", "נוסף. בחירה מתוקה.")}</>
              ) : (
                L(`Add ${sizeLabel(size?.size ?? "", language)} to bag · ₪${size?.price ?? ""}`, `הוספת ${sizeLabel(size?.size ?? "", language)} לסל · ₪${size?.price ?? ""}`)
              )}
            </button>
            <span className="sr-only" aria-live="polite">{added ? L("Added to your bag", "נוסף לסל") : ""}</span>
          </div>
        )}

        {quote && (
          <figure className="info-quote">
            <blockquote dir="auto">“{quote.quote}”</blockquote>
            <figcaption>
              <span className="info-quote-stars" role="img" aria-label={L("5 out of 5 stars", "5 מתוך 5 כוכבים")}>★★★★★</span>
              {quote.name} · <a href={GOOGLE_REVIEWS_LINK} target="_blank" rel="noopener noreferrer">{L("Google review", "ביקורת בגוגל")}</a>
            </figcaption>
          </figure>
        )}

        {adult && <p className="font-bold text-[1rem]" style={{ color: "var(--foreground)" }}>{adult}</p>}

        {/* Everything else, folded (closed when the panel opens) */}
        <details className="info-more">
          <summary>
            {L("Ingredients, allergens and nutrition", "רכיבים, אלרגנים וערכים תזונתיים")}
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
          </summary>
        <div className="space-y-5 pt-2">
        {/* Nutrition: one row of four */}
        <div>
          <p className="text-[0.9rem] font-bold uppercase mb-2" style={labelStyle}>
            {t.nutrition[language]} · {sizeLabel(/ml$/i.test(variant.sizes[0]?.size ?? "") ? "100ml" : "100g", language)}
          </p>
          <div className="grid grid-cols-4 rounded overflow-hidden" style={{ backgroundColor: "var(--card)" }}>
            {stats.map((s, i) => (
              <div
                key={i}
                className="py-3 px-1 text-center"
                style={{ borderInlineStart: i ? "1px solid oklch(1 0 0 / 0.08)" : undefined }}
              >
                <p className="text-[1.3rem] font-bold tabular-nums" style={{ color: "var(--foreground)" }}>{s.value}</p>
                <p className="text-[0.88rem]" style={{ color: "var(--muted-foreground)" }}>{s.label}</p>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[0.88rem] leading-snug" style={{ color: "var(--muted-foreground)" }}>
            {t.macroDisclaimer[language]}
          </p>
        </div>

        {/* Ingredients + allergens */}
        <div className="space-y-2.5 text-[1.1rem] leading-snug">
          {ingredients && (
            <p style={{ color: "var(--brand-cream-dim)" }}>
              <span className="text-[0.9rem] font-bold uppercase me-2" style={labelStyle}>{t.ingredients[language]}</span>
              {ingredients}
            </p>
          )}
          {allergens && (
            <p style={{ color: "var(--brand-cream-dim)" }}>
              <span className="text-[0.9rem] font-bold uppercase me-2" style={labelStyle}>{t.allergens[language]}</span>
              {allergens}
            </p>
          )}
          <p style={{ color: "var(--brand-cream-dim)" }}>
            {t.allergyAsk[language]}{" "}
            <a className="info-ask" href={getWhatsAppLink()} target="_blank" rel="noopener noreferrer">{t.allergyAskLink[language]}</a>
          </p>
        </div>
        </div>
        </details>
      </div>
    </div>,
    document.body
  );
}
