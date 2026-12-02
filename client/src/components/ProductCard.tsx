/*
 * SHWEETBREW PRODUCT CARD (Round 1, option A, 2026-12-02)
 * The photo leads, with the flavour's colour on a label and a strip under it; then the name, the
 * range, a short taste line, the heat and the starting price. A tap anywhere on the card opens the
 * product panel (ProductInfoModal): sizes and "Add to bag" first, then ingredients and nutrition.
 */

import { memo, useState } from "react";
import { useCart } from "@/contexts/CartContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { getTranslatedProductName, getCategoryNameHebrew, type ProductVariant, isAdultProduct, sizeLabel } from "@/config/products";
import { FLAVOUR_COLOUR, flavourOf, tasteLine } from "@/config/flavours";
import { translations } from "@/config/languages";
import ProductInfoModal from "./ProductInfoModal";
import { productSrcSet, PRODUCT_CARD_SIZES } from "@/lib/images";
import { Flame } from "lucide-react";

interface ProductCardProps {
  variant: ProductVariant;
  categoryName: string;
  index?: number;
}

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* A small red dot arcs from the "Add to bag" button to the floating cart button, which then bumps. */
export function flyToCart(from: HTMLElement) {
  const target = document.querySelector<HTMLElement>("[data-cart-target]");
  if (!target) return;
  const bump = () => {
    target.classList.remove("cart-bump");
    void target.offsetWidth;
    target.classList.add("cart-bump");
  };
  if (prefersReducedMotion()) return bump();

  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const dot = document.createElement("div");
  dot.className = "cart-fly-dot";
  const x0 = a.left + a.width / 2 - 7, y0 = a.top + a.height / 2 - 7;
  const x1 = b.left + b.width / 2 - 7, y1 = b.top + b.height / 2 - 7;
  // A real curve in small steps (one corner in the middle looked like a bounce), eased along the way
  const cx = (x0 + x1) / 2, cy = Math.max(8, Math.min(y0, y1) - 130);
  const path: Keyframe[] = [];
  for (let i = 0; i <= 24; i++) {
    const f = i / 24, t = f < 0.5 ? 2 * f * f : 1 - 2 * (1 - f) * (1 - f);
    const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1;
    const y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1;
    path.push({ transform: `translate3d(${x}px, ${y}px, 0) scale(${1 + Math.sin(t * Math.PI) * 0.3 - t * 0.5})`, opacity: f > 0.92 ? (1 - f) / 0.08 : 1 });
  }
  // It starts where it starts and stays where it ends: Safari shows its resting place for a frame before and after
  dot.style.transform = path[0].transform as string;
  document.body.appendChild(dot);
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    dot.remove();
    bump();
  };
  const anim = dot.animate(path, { duration: 700, easing: "linear", fill: "both" });
  anim.onfinish = finish;
  window.setTimeout(finish, 900); // a paused tab or a missed event: never leave it on the screen
}

const ProductCardComponent = ({ variant, categoryName, index = 0 }: ProductCardProps) => {
  const { addItem } = useCart();
  const { language } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const t = translations.products;
  const isRtl = language === "he";
  const isAvailable = variant.isAvailable !== false;
  const name = getTranslatedProductName(variant.id, language);
  const cheapest = variant.sizes[0];
  const colour = FLAVOUR_COLOUR[flavourOf(variant.id)];

  const handleAdd = (size: string, price: number, el: HTMLElement) => {
    addItem({
      id: `${categoryName}-${variant.name}-${size}`,
      categoryName,
      productName: variant.name,
      size,
      price,
      quantity: 1,
      image: variant.image,
    });
    window.dispatchEvent(new CustomEvent("cartAdded", { detail: { product: variant.name, size, price } }));
    flyToCart(el);
  };

  const heatLevel = variant.spiceLevel <= 1 ? 0 : Math.min(variant.spiceLevel - 1, 3);

  return (
    <>
      <article className="product-card" style={{ ["--i" as string]: index, ["--flavour" as string]: colour.bg }}>
        <div className="product-shot">
          <img
            src={variant.image}
            srcSet={productSrcSet(variant.image)}
            sizes={PRODUCT_CARD_SIZES}
            width={720}
            height={900}
            alt={`${categoryName} – ${name}`}
            loading="lazy"
            decoding="async"
            className={isAvailable ? "" : "is-unavailable"}
          />
          {isAdultProduct(variant.id) && <span className={`product-adult ${isRtl ? "right-2.5" : "left-2.5"}`}><bdi dir="ltr">18+</bdi></span>}
          <span className="product-flavour" style={{ backgroundColor: colour.bg, color: colour.ink }} aria-hidden="true">{name}</span>
          {!isAvailable && (
            <span className="product-unavailable" title={variant.unavailableReason}>
              {t.notAvailable[language]}
            </span>
          )}
        </div>
        <span className="product-flavour-bar" aria-hidden="true" />

        <div className="product-text">
          <h3 className="product-name">
            {/* The whole card is this button (its ::after covers the card) */}
            <button type="button" className="product-open" onClick={() => setIsOpen(true)} aria-haspopup="dialog">
              {name}
            </button>
          </h3>
          {/* What kind of product this is, so "Traditional" reads as "Traditional · Biltong" */}
          <p className="product-category">{language === "he" ? getCategoryNameHebrew(categoryName.toUpperCase()) : categoryName}</p>
          <p className="product-taste">{tasteLine(variant.id, language)}</p>
          <div className="product-meta">
            {heatLevel === 0 ? (
              <span className="product-mild">{t.spiceMild[language]}</span>
            ) : (
              <span className="flex" role="img" aria-label={`${t.spiceLevel[language]} ${heatLevel}/3`}>
                {Array.from({ length: heatLevel }).map((_, i) => (
                  <Flame key={i} className="w-3.5 h-3.5" fill="currentColor" strokeWidth={0} style={{ color: "var(--accent)" }} aria-hidden="true" />
                ))}
              </span>
            )}
            <span>
              {t.priceFrom[language]} <span className="product-price">₪{cheapest.price}</span>
              <span className="product-unit"> / {sizeLabel(cheapest.size, language)}</span>
            </span>
          </div>
        </div>
      </article>

      <ProductInfoModal
        variant={variant}
        categoryName={categoryName}
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onAdd={isAvailable ? handleAdd : undefined}
      />
    </>
  );
};

export default memo(ProductCardComponent);
