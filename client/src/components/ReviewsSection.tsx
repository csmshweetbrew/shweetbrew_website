/*
 * SHWEETBREW REVIEWS SECTION (Round 1, 2026-12-02: right after the products, and bolder)
 * Top: the Google rating large (5.0, stars, "25 Google reviews") with "Read all on Google" and
 * "Leave a review", and one featured quote in big Playfair italic. Below: every review in a
 * scrollable row (swipe, drag, scroll or the arrows) that drifts slowly and pauses when touched.
 * Reviews, rating and count live in config/reviews.ts, word for word from Google Maps.
 */

import { useRef, useEffect } from "react";
import { Star, ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { translations } from "@/config/languages";
import { FlagIsrael } from "@/components/Flags";
import { FEATURED, GOOGLE_RATING, GOOGLE_REVIEWS_LINK, GOOGLE_WRITE_REVIEW_LINK, PRODUCT_HE, REVIEWS as reviews, type Review } from "@/config/reviews";
import { scrollToTarget } from "@/lib/smoothScroll";

function StarRating({ rating, big = false }: { rating: number; big?: boolean }) {
  return (
    <div className="flex gap-0.5" role="img" aria-label={`${rating} / 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          aria-hidden="true"
          className={big ? "w-6 h-6" : "w-4 h-4"}
          style={{
            color: i <= rating ? "oklch(0.75 0.15 75)" : "oklch(0.30 0.005 60)",
            fill: i <= rating ? "oklch(0.75 0.15 75)" : "none",
          }}
        />
      ))}
    </div>
  );
}

function ReviewCard({ review, copy }: { review: Review; copy: boolean }) {
  const { language } = useLanguage();
  const he = language === "he";
  return (
    <a
      aria-hidden={copy || undefined}
      tabIndex={copy ? -1 : undefined}
      href={GOOGLE_REVIEWS_LINK}
      draggable={false}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={he ? `הביקורת של ${review.name} ב-Google Maps (נפתח בלשונית חדשה)` : `${review.name}'s review on Google Maps (opens in a new tab)`}
      className="review-card flex-shrink-0 w-72 sm:w-80 md:w-96 p-4 sm:p-6 rounded-lg border mx-2 sm:mx-3 flex flex-col cursor-pointer"
      style={{
        backgroundColor: "var(--card)",
        borderColor: "oklch(1 0 0 / 0.10)",
        direction: "ltr",
      }}
    >
      <StarRating rating={review.rating} />
      <p
        className="review-text font-quote mt-3 mb-4 text-sm leading-relaxed"
        style={{
          color: "oklch(0.85 0.020 75)",
          fontFamily: "'Playfair Display', serif",
          fontStyle: "italic",
        }}
      >
        "{review.text}"
      </p>
      <div className="flex items-center justify-between mb-4">
        <div
          className="font-body font-bold text-sm inline-flex items-center gap-2"
          style={{ color: "oklch(0.94 0.025 75)" }}
        >
          <FlagIsrael className="w-5 h-3.5 rounded-[1px]" /> {review.name}
        </div>
        {review.product && (
          <span
            className="font-body text-xs px-2 py-1 rounded"
            style={{
              backgroundColor: "oklch(0.13 0.005 60)",
              color: "var(--brand-fire-bright)",
            }}
          >
            {he ? PRODUCT_HE[review.product] ?? review.product : review.product}
          </span>
        )}
      </div>
      <span className="review-card-link" dir={he ? "rtl" : "ltr"}>
        {he ? "לקריאה ב-Google Maps" : "Read on Google Maps"}
        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
      </span>
    </a>
  );
}

export default function ReviewsSection() {
  const { language } = useLanguage();
  const trackRef = useRef<HTMLDivElement>(null);

  const handleScrollToProducts = () => {
    // Smooth scroll to products section
    const productsSection = document.getElementById("products");
    if (productsSection) {
      scrollToTarget(productsSection);
    }
  };

  // Native horizontal scrolling (swipe, trackpad, wheel+shift, drag, arrows) with a slow
  // auto-drift that stops while the visitor is interacting and resumes a few seconds later.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let pos = track.scrollLeft;
    let pausedUntil = 0;
    let hovering = false;
    let raf = 0;
    const speed = 0.4; // px per frame

    const holdOff = (ms = 4000) => { pausedUntil = performance.now() + ms; };

    // Cache the loop width (reading scrollWidth every frame forces layout work)
    let half = track.scrollWidth / 2;
    const ro = new ResizeObserver(() => { half = track.scrollWidth / 2; });
    ro.observe(track);

    // Only animate while the row is on screen; no frames are spent while it's scrolled away
    let onScreen = false;

    const tick = (t: number) => {
      raf = 0;
      if (!onScreen) return;
      if (!reduced && !hovering && t > pausedUntil && document.visibilityState === "visible") {
        pos += speed;
        if (pos >= half) pos -= half; // seamless loop over the duplicated list
        track.scrollLeft = pos;
      } else {
        pos = track.scrollLeft;
        if (pos >= half) { pos -= half; track.scrollLeft = pos; }
      }
      raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen && !raf) { pos = track.scrollLeft; raf = requestAnimationFrame(tick); }
    });
    io.observe(track);

    // Mouse drag to scroll (touch already scrolls natively). The pointer is only captured once
    // the mouse has actually moved, so a plain click still reaches the review link.
    let dragX = 0, dragStart = 0, pressed = false, dragging = false, moved = false, pointerId = -1;
    const down = (e: PointerEvent) => {
      holdOff();
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      pressed = true; dragging = false; moved = false; dragX = e.clientX; dragStart = track.scrollLeft; pointerId = e.pointerId;
    };
    const move = (e: PointerEvent) => {
      if (!pressed) return;
      const dx = e.clientX - dragX;
      if (!dragging && Math.abs(dx) > 5) {
        dragging = true; moved = true;
        track.setPointerCapture(pointerId);
        track.classList.add("is-dragging");
      }
      if (!dragging) return;
      track.scrollLeft = dragStart - dx;
      holdOff();
    };
    const up = () => {
      pressed = false;
      if (dragging && track.hasPointerCapture(pointerId)) track.releasePointerCapture(pointerId);
      dragging = false;
      track.classList.remove("is-dragging");
    };
    const clickGuard = (e: MouseEvent) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } };
    const wheel = () => holdOff();
    const enter = () => { hovering = true; };
    const leave = () => { hovering = false; holdOff(1500); };

    track.addEventListener("pointerdown", down);
    track.addEventListener("pointermove", move);
    track.addEventListener("pointerup", up);
    track.addEventListener("pointercancel", up);
    track.addEventListener("click", clickGuard, true);
    track.addEventListener("wheel", wheel, { passive: true });
    track.addEventListener("touchstart", wheel, { passive: true });
    track.addEventListener("focusin", enter);
    track.addEventListener("focusout", leave);
    track.addEventListener("mouseenter", enter);
    track.addEventListener("mouseleave", leave);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      track.removeEventListener("pointerdown", down);
      track.removeEventListener("pointermove", move);
      track.removeEventListener("pointerup", up);
      track.removeEventListener("pointercancel", up);
      track.removeEventListener("click", clickGuard, true);
      track.removeEventListener("wheel", wheel);
      track.removeEventListener("touchstart", wheel);
      track.removeEventListener("focusin", enter);
      track.removeEventListener("focusout", leave);
      track.removeEventListener("mouseenter", enter);
      track.removeEventListener("mouseleave", leave);
    };
  }, []);

  const scrollByCard = (dir: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    const card = track.firstElementChild as HTMLElement | null;
    const step = card ? card.getBoundingClientRect().width + 16 : 320;
    track.scrollBy({ left: dir * step, behavior: "smooth" });
  };

  return (
    <section
      id="reviews"
      className="py-20 md:py-28 overflow-hidden"
    >
      <div className="container mb-12">
        <div className="flex flex-col md:flex-row md:items-end gap-4 md:gap-8">
          <h2 className="section-title">
            {translations.reviews.title[language]}{" "}
            <span style={{ color: "var(--accent)" }}>{translations.reviews.haveSpoken[language]}</span>
          </h2>
        </div>

        {/* The rating, large, with the way to Google */}
        <div className="reviews-score">
          <span className="reviews-score-num">{GOOGLE_RATING.score}</span>
          <div className="reviews-score-side">
            <StarRating rating={5} big />
            <a href={GOOGLE_REVIEWS_LINK} target="_blank" rel="noopener noreferrer">
              {language === "en" ? `${GOOGLE_RATING.count} Google reviews` : `${GOOGLE_RATING.count} ביקורות בגוגל`}
            </a>
          </div>
          <div className="reviews-score-actions">
            <a className="reviews-btn" href={GOOGLE_REVIEWS_LINK} target="_blank" rel="noopener noreferrer">
              {language === "en" ? "Read all on Google" : "לכל הביקורות בגוגל"}
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
            </a>
            <a className="reviews-btn is-leave" href={GOOGLE_WRITE_REVIEW_LINK} target="_blank" rel="noopener noreferrer">
              {language === "en" ? "Leave a review" : "כתבו ביקורת"}
            </a>
          </div>
        </div>

        {/* One quote, big */}
        <figure className="reviews-featured">
          <blockquote lang="en" dir="ltr">“{FEATURED.quote}”</blockquote>
          <figcaption>
            <FlagIsrael className="w-5 h-3.5 rounded-[1px]" /> {reviews.find((r) => r.id === FEATURED.id)?.name}
            <span>· {language === "en" ? "Google review" : "ביקורת בגוגל"}</span>
          </figcaption>
        </figure>
      </div>

      {/* Scrollable row */}
      <div className="relative" style={{ direction: "ltr" }}>
        <button type="button" className="reviews-arrow left-2 md:left-6" onClick={() => scrollByCard(-1)} aria-label={language === "en" ? "Previous reviews" : "ביקורות קודמות"}>
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button type="button" className="reviews-arrow right-2 md:right-6" onClick={() => scrollByCard(1)} aria-label={language === "en" ? "More reviews" : "עוד ביקורות"}>
          <ChevronRight className="w-5 h-5" />
        </button>

        <div
          ref={trackRef}
          className="reviews-track flex px-2 sm:px-4 md:px-8"
          style={{ direction: "ltr" }}
          tabIndex={0}
          role="region"
          aria-label={language === "en" ? "Customer reviews, scroll sideways" : "ביקורות לקוחות, גללו הצידה"}
        >
          {/* Duplicate for seamless loop */}
          {[...reviews, ...reviews].map((review, i) => (
            <ReviewCard key={`${review.id}-${i}`} review={review} copy={i >= reviews.length} />
          ))}
        </div>
      </div>

      {/* CTA */}
      <div className="container mt-12 text-center">
        <button
          onClick={handleScrollToProducts}
          className="inline-flex items-center gap-2 px-6 py-3 rounded font-body font-bold text-sm transition-all hover:scale-105 border cursor-pointer"
          style={{
            color: "oklch(0.94 0.025 75)",
            borderColor: "oklch(1 0 0 / 0.2)",
            backgroundColor: "var(--card)",
          }}
        >
          {translations.reviews.beNext[language]}
        </button>
      </div>
    </section>
  );
}
