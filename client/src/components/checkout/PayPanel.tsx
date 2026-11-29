/*
 * "Pay with Bit or PayBox" on the order-placed screen (option C, 2026-11-29): the
 * number, the amount and the order number, each with a copy icon (the apps can't
 * fill them in, so the customer pastes them); on a phone, Open Bit (the owner's
 * Bit page) and Open PayBox (copies the number first); "How do I pay?" (closed at first);
 * and "I've paid", which tells the owner (they still check). Hidden once they've
 * said they paid: the steps above then say "Payment sent".
 */

import { useState } from "react";
import { Check, ChevronDown, Copy } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { useLanguage } from "@/contexts/LanguageContext";
import type { Order } from "@/lib/orders";
import { claimPayment, copyText, payAppLink, PAY_NUMBER, PAY_NUMBER_DISPLAY, type PayApp } from "@/lib/payMethods";

const APPS: { id: PayApp; name: string }[] = [{ id: "bit", name: "Bit" }, { id: "paybox", name: "PayBox" }];

export default function PayPanel({ order }: { order: Order }) {
  const { language } = useLanguage();
  const he = language === "he";
  const L = (en: string, hebrew: string) => (he ? hebrew : en);
  const { updatePlaced } = useCart();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // Only once the total is final (not while delivery is to be arranged), and until they've paid
  if (order.payMethod !== "bit_paybox" || order.deliveryFee === null || order.claimed) return null;
  // "Open Bit" / "Open PayBox": phones only (payAppLink is null on a computer)
  const links = APPS.map((a) => ({ ...a, href: payAppLink(a.id) })).filter((a) => a.href);
  const total = `₪${order.total}`;
  const ref = order.reference;
  // Kept whole and left-to-right inside a sentence (in Hebrew "SB-1002" broke across two lines)
  const keep = (s: string) => <span dir="ltr" className="whitespace-nowrap">{s}</span>;
  const T = keep(total), R = keep(ref), N = keep(PAY_NUMBER_DISPLAY);

  const claim = async () => {
    if (busy || !order.id) return;
    setBusy(true);
    setFailed(false);
    const ok = await claimPayment(order.id);
    setBusy(false);
    if (ok) updatePlaced({ claimed: true });
    else setFailed(true);
  };

  return (
    <section className="pay-panel" aria-labelledby="pay-panel-title">
      <div className="pay-head">
        <h3 id="pay-panel-title">{he ? <>תשלום <span className="whitespace-nowrap">ב-Bit או PayBox</span></> : "Pay with Bit or PayBox"}</h3>
        <span className="pay-amount">{total}</span>
      </div>
      <p className="pay-hint">{L("Copy each detail into the app. The apps can't fill them in for you.", "העתיקו כל פרט לאפליקציה. האפליקציות לא ממלאות אותם לבד.")}</p>
      <dl className="pay-rows">
        <CopyRow label={L("Pay to", "לתשלום אל")} what={L("the number", "המספר")} shown={PAY_NUMBER_DISPLAY} value={PAY_NUMBER} />
        <CopyRow label={L("Amount", "סכום")} what={L("the amount", "הסכום")} shown={total} value={String(order.total)} />
        <CopyRow label={L("Note: your order number", "הערה: מספר ההזמנה")} what={L("the order number", "מספר ההזמנה")} shown={ref} value={ref} />
      </dl>
      {links.length > 0 && (
        <div className="pay-open-row">
          {links.map((a) => (
            <a key={a.id} className="cart-primary pay-open" href={a.href!} onClick={() => { void copyText(PAY_NUMBER); }} aria-label={L(`Copy the number and open ${a.name}`, `העתקת המספר ופתיחת ${a.name}`)}>
              {L(`Open ${a.name}`, `פתיחת ${a.name}`)}
            </a>
          ))}
        </div>
      )}
      {/* Closed at first (Caleb, 2026-11-29): the rows above are enough for most people */}
      <details className="pay-how">
        <summary>
          {L("How do I pay?", "איך משלמים?")}
          <ChevronDown className="w-4 h-4" aria-hidden="true" />
        </summary>
        <ol>
          <li>{links.length > 0
            ? L("Tap Open Bit or Open PayBox above.", "לחצו על פתיחת Bit או פתיחת PayBox למעלה.")
            : L("Open Bit or PayBox on your phone.", "פתחו את Bit או PayBox בטלפון.")}</li>
          <li>{he ? <>שלחו {T} ל-{N}.</> : <>Send {T} to {N}.</>}</li>
          <li>{he ? <>כתבו {R} בהערה, כדי שנדע לאיזו הזמנה התשלום שייך.</> : <>Write {R} in the note, so we know which order it's for.</>}</li>
          <li>{he ? <>חזרו לכאן ולחצו על <strong>שילמתי</strong>.</> : <>Come back here and tap <strong>I've paid</strong>.</>}</li>
        </ol>
      </details>
      {/* Only when the database can record it (migration 0018) */}
      {order.payTracked && (
        <button type="button" className="cart-secondary pay-done" onClick={claim} disabled={busy} aria-busy={busy}>
          {busy ? L("One moment…", "רק רגע…") : L("I've paid", "שילמתי")}
        </button>
      )}
      {failed && <p className="cart-err" role="alert">{L("That didn't go through. Try again in a moment.", "זה לא עבר. נסו שוב בעוד רגע.")}</p>}
    </section>
  );
}

function CopyRow({ label, what, shown, value }: { label: string; what: string; shown: string; value: string }) {
  const { language } = useLanguage();
  const he = language === "he";
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!(await copyText(value))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };
  return (
    <div className="pay-row">
      <dt>{label}</dt>
      <dd dir="ltr">{shown}</dd>
      <dd className="pay-row-copy">
        <button type="button" className={`pay-copy ${copied ? "is-copied" : ""}`} onClick={copy} aria-label={he ? `העתקת ${what}: ${shown}` : `Copy ${what}: ${shown}`}>
          {copied ? <Check className="w-[18px] h-[18px]" strokeWidth={3} aria-hidden="true" /> : <Copy className="w-[18px] h-[18px]" strokeWidth={2} aria-hidden="true" />}
        </button>
        <span className="sr-only" aria-live="polite">{copied ? (he ? "הועתק" : "Copied") : ""}</span>
      </dd>
    </div>
  );
}
