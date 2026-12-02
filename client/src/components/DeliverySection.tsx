/*
 * SHWEETBREW DELIVERY SECTION (Round 1, 2026-12-02): same place on the page, now led by a town
 * checker. Type a town: the matching towns show with their area and fee; choose one to see the
 * next delivery date and save that area for the order (the cart and the Order section start with
 * it). The full price board (one block per area, two columns from 860px, Modiin first in blue) is
 * folded under "All areas and days". Practical details (cutoff, minimum, payment, pickup, rush)
 * follow underneath.
 */

import { useId, useState } from "react";
import { Check, ChevronDown, MapPin } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { translations } from "@/config/languages";
import { deliveryZones, findTowns, formatDeliveryDate, getNextDeliveryDate, isEverySecondMonday, zoneName, zoneCities, zoneDays, type DeliveryZone } from "@/config/deliveryZones";

export default function DeliverySection() {
  const { language } = useLanguage();
  const he = language === "he";
  const L = (en: string, hebrew: string) => (he ? hebrew : en);
  const t = translations.delivery;

  const zones = deliveryZones
    .filter((z) => z.id !== "zone_everywhere_else")
    .map((z) => ({
      id: z.id,
      name: zoneName(z, language),
      towns: zoneCities(z, language).join(", "),
      days: zoneDays(z, language),
      price: z.price,
      hq: z.id === "modiin",
    }));

  const facts = [
    { title: t.cutoffTitle[language], desc: he
        ? "הזמינו עד יום שלישי ב-12:00 כדי להיכנס לסבב המשלוחים הקרוב באזורכם. הזמנות מאוחרות יותר עוברות לשבוע הבא."
        : "Order by Tuesday 12:00 to make your area's next delivery run. Later orders go out the following week." },
    { title: t.minimumOrderTitle[language], desc: t.minimumOrderDesc[language] },
    { title: t.paymentTitle[language], desc: t.paymentDesc[language] },
    { title: t.pickupTitle[language], desc: t.pickupDesc[language] },
    { title: he ? "צריכים את זה מהר?" : "Need it sooner?", desc: he
        ? "אפשר לתאם משלוח דחוף בתוספת תשלום. כתבו לנו ב-WhatsApp."
        : "Rush delivery is possible for an extra fee. Message us on WhatsApp to arrange it." },
  ];

  return (
    <section id="delivery" className="py-16 md:py-20">
      <div className="container"><div className="delivery-inner">
        <h2 className="section-title mb-3">
          {he ? (
            <>משלוחים לכל <span style={{ color: "var(--brand-israeli-blue-light)" }}>הארץ</span></>
          ) : (
            <>We deliver across <span style={{ color: "var(--brand-israeli-blue-light)" }}>Israel</span></>
          )}
        </h2>
        {/* The big "Order by Tuesday 12:00" was removed (Caleb, 2026-12-02): the deadline is in the details below */}
        <p className="max-w-xl text-lg" style={{ color: "var(--brand-cream-dim)" }}>
          {L("Made in Modiin, sent all over the country. Collect free in Modiin.", "מכינים במודיעין, שולחים לכל הארץ. איסוף עצמי חינם במודיעין.")}
        </p>

        <DeliveryChecker />

        {/* The full board, for whoever wants every area */}
        <details className="delivery-all">
          <summary>
            {L("All areas and days", "כל האזורים והימים")}
            <ChevronDown className="w-5 h-5" aria-hidden="true" />
          </summary>
          <ul className="delivery-board" aria-label={he ? "אזורי משלוח" : "Delivery areas"}>
            {zones.map((z) => (
              <li key={z.id} className={`delivery-row ${z.hq ? "is-hq" : ""}`}>
                <div className="min-w-0">
                  <div className="delivery-name">
                    <span className="delivery-zone">{z.name}</span>
                    <span className="delivery-days">{z.days}</span>
                  </div>
                  <div className="delivery-towns">
                    {z.hq ? (he ? "איסוף עצמי או משלוח באותו יום" : "Free pickup or same-day delivery") : z.towns}
                  </div>
                </div>
                <div className="delivery-price" aria-label={he ? "מחיר משלוח" : "Delivery fee"}>
                  {z.price === 0 ? (he ? "חינם" : "Free") : z.price === -1 ? "—" : <><small>₪</small>{z.price}</>}
                </div>
              </li>
            ))}
          </ul>
          <p className="delivery-other">
            {he
              ? "לא רואים את האזור שלכם? כתבו לנו ב-WhatsApp ונמצא פתרון."
              : "Don't see your area? Message us on WhatsApp and we'll work it out."}
          </p>
        </details>

        {/* Practical details */}
        <dl className="delivery-facts">
          {facts.map((f) => (
            <div key={f.title}>
              <dt className="font-bold" style={{ color: "var(--foreground)" }}>{f.title}</dt>
              <dd className="mt-1 text-[0.95rem] leading-relaxed" style={{ color: "var(--brand-cream-dim)" }}>{f.desc}</dd>
            </div>
          ))}
        </dl>
      </div></div>
    </section>
  );
}

/** "Can we deliver to you?": a town in, the area's fee and next delivery out */
function DeliveryChecker() {
  const { language } = useLanguage();
  const he = language === "he";
  const L = (en: string, hebrew: string) => (he ? hebrew : en);
  const { selectedArea, setSelectedArea } = useCart();
  const id = useId();
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<{ zone: DeliveryZone; town: string } | null>(null);

  const matches = chosen ? [] : findTowns(query, language).slice(0, 5);
  const fee = (z: DeliveryZone) => (z.price === 0 ? L("Free", "חינם") : z.price < 0 ? L("By arrangement", "בתיאום") : `₪${z.price}`);
  const pick = (m: { zone: DeliveryZone; town: string }) => { setChosen(m); setQuery(m.town); };
  const saved = chosen && selectedArea === chosen.zone.id;

  return (
    <div className="delivery-check">
      <h3>{L("Can we deliver to you?", "מגיעים אליכם?")}</h3>
      <label htmlFor={`${id}-town`}>{L("Your town", "העיר שלכם")}</label>
      <div className="delivery-check-input">
        <MapPin className="w-5 h-5" aria-hidden="true" />
        {/* No autofill: they type the town themselves (Caleb, 2026-12-02). A name that isn't an address field
            keeps Chrome's address suggestions away, which it can show even with autocomplete="off". */}
        <input
          id={`${id}-town`}
          name="delivery-check-q"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          data-1p-ignore=""
          data-lpignore="true"
          placeholder={L("e.g. Ra'anana", "למשל רעננה")}
          value={query}
          aria-describedby={`${id}-result`}
          onChange={(e) => { setQuery(e.target.value); setChosen(null); }}
          onKeyDown={(e) => { if (e.key === "Enter" && matches[0]) { e.preventDefault(); pick(matches[0]); } }}
        />
      </div>

      <div id={`${id}-result`} aria-live="polite">
        {matches.length > 0 && (
          <ul className="delivery-check-list" aria-label={L("Matching towns", "ערים מתאימות")}>
            {matches.map((m) => (
              <li key={`${m.zone.id}-${m.town}`}>
                <button type="button" onClick={() => pick(m)}>
                  <span className="min-w-0"><strong>{m.town}</strong><span>{zoneName(m.zone, language)}</span></span>
                  <span className="delivery-check-fee">{fee(m.zone)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {!chosen && query.trim().length >= 2 && matches.length === 0 && (
          <p className="delivery-check-none">
            {L("We don't have that town on our list yet. Message us on WhatsApp and we'll work it out.", "העיר הזו עוד לא ברשימה שלנו. כתבו לנו ב-WhatsApp ונמצא פתרון.")}
          </p>
        )}
        {chosen && (
          <div className="delivery-check-result">
            <p className="delivery-check-yes">
              <Check className="w-5 h-5" strokeWidth={3} aria-hidden="true" />
              <span>
                {chosen.zone.id === "modiin"
                  ? L("Yes: free pickup or same-day delivery in Modiin", "כן: איסוף עצמי חינם או משלוח באותו יום במודיעין")
                  : <>{L("Yes", "כן")}: {zoneName(chosen.zone, language)} · {fee(chosen.zone)}</>}
              </span>
            </p>
            {chosen.zone.id !== "modiin" && (
              <p className="delivery-check-date">
                {L("Next delivery: ", "המשלוח הקרוב: ")}
                <strong>{formatDeliveryDate(getNextDeliveryDate(chosen.zone), language)}</strong>
                {isEverySecondMonday(chosen.zone) && <span className="block">{L("Delivery date to be confirmed", "תאריך המשלוח יאושר בהמשך")}</span>}
              </p>
            )}
            {chosen.zone.id !== "modiin" && <p className="delivery-check-days">{L("Delivery days", "ימי משלוח")}: {zoneDays(chosen.zone, language)}</p>}
            <button type="button" className="delivery-check-save" onClick={() => setSelectedArea(chosen.zone.id)} disabled={!!saved}>
              {saved
                ? <><Check className="w-4 h-4" strokeWidth={3} aria-hidden="true" />{L("Saved for your order", "נשמר להזמנה שלכם")}</>
                : L("Use this area for my order", "בחרו את האזור הזה להזמנה")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
