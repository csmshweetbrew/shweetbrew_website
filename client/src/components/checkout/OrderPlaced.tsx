/* "Order placed": the same confirmation wherever the order was placed from (option C, chosen
   2026-11-29): what happens next as three steps (order received → pay → we confirm and deliver),
   with how to pay (PayPanel) under it and a way to switch (PayAnotherWay). */

import { Check } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import type { Order } from "@/lib/orders";
import PayAnotherWay from "./PayAnotherWay";
import PayPanel from "./PayPanel";

type StepState = "done" | "now" | "next";

export default function OrderPlaced({ order, onDone }: { order: Order; onDone: () => void }) {
  const { language } = useLanguage();
  const L = (en: string, hebrew: string) => (language === "he" ? hebrew : en);
  const first = order.name.split(" ")[0];
  const priceKnown = order.deliveryFee !== null;
  const paid = !!order.claimed;
  const total = `₪${order.total}`;

  // Step 2, by how they'll pay (no final total yet while delivery is to be arranged)
  const pay = !priceKnown
    ? { title: L("We'll agree the delivery price", "נתאם את מחיר המשלוח"), text: L("We'll be in touch about the delivery price and the final total.", "ניצור קשר לגבי מחיר המשלוח והסכום הסופי.") }
    : paid
      ? { title: L("Payment sent", "התשלום נשלח"), text: L("Thanks! We'll check it and confirm.", "תודה! נבדוק ונאשר.") }
      : order.payMethod === "bank_transfer"
        ? { title: L(`Pay ${total} by bank transfer`, `תשלום ${total} בהעברה בנקאית`), text: L("We'll send you the bank details.", "נשלח לכם את פרטי הבנק.") }
        : order.payMethod === "cash"
          ? { title: L(`Pay ${total} in cash`, `תשלום ${total} במזומן`), text: L("When you get your order.", "כשמקבלים את ההזמנה.") }
          : { title: L(`Pay ${total} now`, `תשלום ${total} עכשיו`), text: L("With Bit or PayBox, below.", "ב-Bit או PayBox, כאן למטה.") };

  const steps: { state: StepState; title: React.ReactNode; text: React.ReactNode }[] = [
    // <bdi>: a name in the other script keeps the "!" on the right side
    { state: "done", title: L("Order received", "ההזמנה התקבלה"), text: <><strong dir="ltr">{order.reference}</strong> · {L("Thanks", "תודה")} <bdi>{first}</bdi>!</> },
    { state: paid ? "done" : "now", ...pay },
    { state: paid ? "now" : "next", title: L("We confirm and deliver", "אנחנו מאשרים ושולחים"), text: L("We'll email you with the delivery time.", "נשלח לכם מייל עם זמן המשלוח.") },
  ];

  return (
    <div className="cart-placed" role="status">
      <ol className="placed-steps" aria-label={L("What happens next", "מה קורה עכשיו")}>
        {steps.map((s, i) => (
          <li key={i} className={`placed-step is-${s.state}`} aria-current={s.state === "now" ? "step" : undefined}>
            <span className="placed-dot" aria-hidden="true">
              {s.state === "done" ? <Check className="w-4 h-4" strokeWidth={4} /> : i + 1}
            </span>
            <span className="placed-step-body">
              <strong>{s.title}</strong>
              <span>{s.text}</span>
            </span>
          </li>
        ))}
      </ol>
      <PayPanel order={order} />
      {!priceKnown && <p className="cart-placed-total">{L("Total so far", "סה\"כ עד עכשיו")} ₪{order.total}</p>}
      <PayAnotherWay order={order} />
      <button type="button" className="cart-secondary placed-back" onClick={onDone}>
        {L("Back to the shop", "חזרה לחנות")}
      </button>
    </div>
  );
}
