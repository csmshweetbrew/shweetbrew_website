// ===========================================================================
// order-push · Supabase Edge Function
//
// Phone notifications for the admins (the admin app's "Notifications on this
// phone"). A Database Webhook on `orders` (INSERT and UPDATE, header
// x-webhook-secret) calls it, and it sends a notification to every admin
// device in push_subscriptions (migration 0025):
//   * a new website order:     "New order SB-1023 · ₪300"
//   * a customer's "I've paid": "SB-1023 says they paid · ₪300"
// Every other change is ignored. The emails stay in order-emails, untouched.
//
// The admin app also calls it:
//   GET  ?key           → the public key the app needs to switch notifications on
//   POST {"test": true} → a test notification to the caller's own devices
//                         (with their login; only admins)
//
// Standard Web Push (RFC 8291 encryption, RFC 8292 VAPID), done with the
// browser crypto every Edge Function has: one file, no imports, so it can be
// pasted into the dashboard (Edge Functions → Deploy a new function → Via
// editor). Switch "Enforce JWT verification" off: the webhook proves itself
// with the secret, the app with its login.
//
// Secrets (Edge Functions → Secrets):
//   ORDER_WEBHOOK_SECRET   the same one order-emails uses
//   VAPID_PUBLIC_KEY       made by the admin app's `node local/vapid-keys.mjs`
//   VAPID_PRIVATE_KEY      the same; secret, typed by Caleb
//   VAPID_SUBJECT          optional, default https://shweetbrew.com
// Supabase provides SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (SERVICE_KEY
// overrides the latter if the legacy keys are switched off).
// ===========================================================================

export type Env = Record<string, string | undefined>;
type Fetch = typeof fetch;

type Order = {
  id: string;
  reference: string;
  source: string;
  status?: string;
  total: number | string;
  zone_id: string | null;
  zone_name: string | null;
  payment_method?: string | null;
  payment_claimed_at?: string | null;
};
type Sub = { id: string; endpoint: string; p256dh: string; auth: string; language: "en" | "he" };
export type Note = { title: string; body: string; url: string; tag: string };

// ---------------------------------------------------------------------------
// Bytes
// ---------------------------------------------------------------------------
const te = new TextEncoder();
export const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const fromB64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const concat = (...parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out; };

async function hmac(key: Uint8Array, data: Uint8Array) {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data));
}
/** HKDF (RFC 5869) for one block of output, which is all Web Push needs */
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number) {
  const prk = await hmac(salt, ikm);
  return (await hmac(prk, concat(info, new Uint8Array([1])))).slice(0, length);
}
/** A P-256 key from its raw public point (65 bytes) and, for a private key, its 32-byte d */
function ecJwk(publicRaw: Uint8Array, d?: Uint8Array): JsonWebKey {
  return { kty: "EC", crv: "P-256", x: b64u(publicRaw.slice(1, 33)), y: b64u(publicRaw.slice(33, 65)), ...(d ? { d: b64u(d) } : {}), ext: true };
}

// ---------------------------------------------------------------------------
// RFC 8291: encrypt one message for one device (aes128gcm, one record)
// `fixed` is only for the RFC's own test vector.
// ---------------------------------------------------------------------------
export async function encrypt(plain: Uint8Array, uaPublic: Uint8Array, authSecret: Uint8Array,
  fixed?: { salt: Uint8Array; asPublic: Uint8Array; asPrivate: Uint8Array }) {
  let asKeys: CryptoKeyPair;
  if (fixed) {
    asKeys = {
      privateKey: await crypto.subtle.importKey("jwk", ecJwk(fixed.asPublic, fixed.asPrivate), { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]),
      publicKey: await crypto.subtle.importKey("raw", fixed.asPublic, { name: "ECDH", namedCurve: "P-256" }, true, []),
    };
  } else {
    asKeys = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  }
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", asKeys.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, asKeys.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(te.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, concat(plain, new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]); // record size 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, sealed);
}

// ---------------------------------------------------------------------------
// RFC 8292: the VAPID header that proves the message is from us
// ---------------------------------------------------------------------------
async function vapidHeader(endpoint: string, env: Env) {
  const pub = fromB64u(env.VAPID_PUBLIC_KEY!), priv = fromB64u(env.VAPID_PRIVATE_KEY!);
  const key = await crypto.subtle.importKey("jwk", ecJwk(pub, priv), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const head = b64u(te.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(te.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT || "https://shweetbrew.com" })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, te.encode(`${head}.${body}`)));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${env.VAPID_PUBLIC_KEY}`;
}

/** Send one notification. "gone" = the device switched them off or was reset: forget it. */
async function push(sub: Sub, note: Note, env: Env, f: Fetch): Promise<"sent" | "gone" | string> {
  const body = await encrypt(te.encode(JSON.stringify(note)), fromB64u(sub.p256dh), fromB64u(sub.auth));
  const r = await f(sub.endpoint, {
    method: "POST",
    headers: { Authorization: await vapidHeader(sub.endpoint, env), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "high" },
    body,
  });
  if (r.status === 404 || r.status === 410) return "gone";
  return r.ok ? "sent" : `${r.status} ${(await r.text()).slice(0, 200)}`;
}

// ---------------------------------------------------------------------------
// What the notifications say
// ---------------------------------------------------------------------------
const ZONE_HE: Record<string, string> = {
  modiin: "מודיעין", zone_1_tel_aviv: "אזור תל אביב", zone_2_hasharon: "אזור השרון", zone_3_shfela: "שפלה",
  zone_4_jerusalem: "אזור ירושלים", zone_5_north: "צפון", zone_6_south: "דרום", zone_7_kiryat_gat: "קריית גת", zone_everywhere_else: "מקום אחר",
};
const shekel = (n: number | string) => { const v = Number(n); return "₪" + (Number.isInteger(v) ? v : v.toFixed(2)); };
const how = (m: string | null | undefined, he: boolean) => ({ bit_paybox: "Bit / PayBox", bit: "Bit", paybox: "PayBox", bank_transfer: he ? "העברה בנקאית" : "bank transfer", cash: he ? "מזומן" : "cash" } as Record<string, string>)[m || ""] || "";

/** No customer names: notifications show on locked screens */
export function newOrderNote(o: Order, he: boolean): Note {
  const zone = (he && o.zone_id && ZONE_HE[o.zone_id]) || o.zone_name || "";
  return {
    title: he ? `הזמנה חדשה ${o.reference}` : `New order ${o.reference}`,
    body: [shekel(o.total), zone, how(o.payment_method, he)].filter(Boolean).join(" · "),
    url: `/#/order/${o.id}`,
    tag: `order-${o.id}`,
  };
}
export function claimedNote(o: Order, he: boolean): Note {
  return {
    title: he ? `${o.reference}: דיווחו ששילמו` : `${o.reference} says they paid`,
    body: he ? `${shekel(o.total)} · ${how(o.payment_method, true)}. בדקו ואז סמנו כשולם.` : `${shekel(o.total)} · ${how(o.payment_method, false)}. Check it, then mark it paid.`,
    url: `/#/order/${o.id}`,
    tag: `paid-${o.id}`,
  };
}

// ---------------------------------------------------------------------------
// Request handler (exported so the local stand-in can run it under Node)
// ---------------------------------------------------------------------------
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function db(env: Env, f: Fetch) {
  const base = env.SUPABASE_URL!.replace(/\/$/, "");
  const key = env.SERVICE_KEY || env.SUPABASE_SERVICE_ROLE_KEY || "";
  const headers: Record<string, string> = { apikey: key, Accept: "application/json", "Content-Type": "application/json" };
  if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`;
  return {
    base,
    subs: async (userId?: string): Promise<Sub[]> => {
      const r = await f(`${base}/rest/v1/push_subscriptions?select=id,endpoint,p256dh,auth,language${userId ? `&user_id=eq.${encodeURIComponent(userId)}` : ""}`, { headers });
      if (!r.ok) throw new Error(`push_subscriptions: ${r.status} ${await r.text()}`);
      return r.json();
    },
    forget: (id: string) => f(`${base}/rest/v1/push_subscriptions?id=eq.${id}`, { method: "DELETE", headers }),
    sentNow: (ids: string[]) => ids.length ? f(`${base}/rest/v1/push_subscriptions?id=in.(${ids.join(",")})`, { method: "PATCH", headers, body: JSON.stringify({ last_sent_at: new Date().toISOString() }) }) : null,
  };
}

async function sendAll(subs: Sub[], make: (he: boolean) => Note, env: Env, f: Fetch) {
  const store = db(env, f);
  const results = await Promise.all(subs.map(async (s) => {
    try {
      const r = await push(s, make(s.language === "he"), env, f);
      if (r === "gone") await store.forget(s.id);
      return [s.id, r] as const;
    } catch (e) { return [s.id, `error ${String(e)}`] as const; }
  }));
  await store.sentNow(results.filter(([, r]) => r === "sent").map(([id]) => id));
  const sent = results.filter(([, r]) => r === "sent").length;
  const failed = results.filter(([, r]) => r !== "sent" && r !== "gone");
  for (const [id, r] of failed) console.error("push", id, r);
  return { sent, gone: results.filter(([, r]) => r === "gone").length, failed: failed.length };
}

export async function handleRequest(req: Request, env: Env, f: Fetch = fetch): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const url = new URL(req.url);
  if (req.method === "GET" && url.searchParams.has("key")) {
    return env.VAPID_PUBLIC_KEY ? json(200, { key: env.VAPID_PUBLIC_KEY }) : json(500, { error: "missing secret VAPID_PUBLIC_KEY" });
  }
  if (req.method !== "POST") return json(405, { error: "POST only" });
  for (const k of ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "SUPABASE_URL"]) if (!env[k]) return json(500, { error: `missing secret ${k}` });

  // The admin app: a test notification to the caller's own devices
  const secret = env.ORDER_WEBHOOK_SECRET || "";
  const fromWebhook = !!secret && timingSafeEqual(req.headers.get("x-webhook-secret") || "", secret);
  if (!fromWebhook) {
    const token = (req.headers.get("authorization") || "").replace(/^Bearer /i, "");
    const apikey = req.headers.get("apikey") || "";
    if (!token) return json(401, { error: "bad or missing x-webhook-secret" });
    const base = env.SUPABASE_URL!.replace(/\/$/, "");
    const who = await f(`${base}/auth/v1/user`, { headers: { Authorization: `Bearer ${token}`, apikey } });
    const admin = await f(`${base}/rest/v1/rpc/is_admin`, { method: "POST", headers: { Authorization: `Bearer ${token}`, apikey, "Content-Type": "application/json" }, body: "{}" });
    if (!who.ok || !admin.ok || (await admin.json()) !== true) return json(403, { error: "admins only" });
    const user = await who.json() as { id: string };
    const subs = await db(env, f).subs(user.id);
    if (!subs.length) return json(200, { sent: 0, note: "no devices" });
    return json(200, await sendAll(subs, (he) => ({ title: he ? "ההתראות עובדות" : "Notifications work", body: he ? "כך תיראה הזמנה חדשה." : "This is how a new order will look.", url: "/#/today", tag: "test" }), env, f));
  }

  // The webhook
  let payload: { type?: string; table?: string; record?: Order; old_record?: Order | null };
  try { payload = await req.json(); } catch { return json(400, { error: "body is not JSON" }); }
  const o = payload.record, old = payload.old_record;
  if (payload.table !== "orders" || !o?.id) return json(200, { skipped: "not an order" });
  let make: ((he: boolean) => Note) | null = null;
  if (payload.type === "INSERT" && o.source === "website") make = (he) => newOrderNote(o, he);
  if (payload.type === "UPDATE" && old && o.payment_claimed_at && !old.payment_claimed_at) make = (he) => claimedNote(o, he);
  if (!make) return json(200, { skipped: "nothing to tell" });
  try {
    const subs = await db(env, f).subs();
    if (!subs.length) return json(200, { reference: o.reference, sent: 0, note: "no devices" });
    const result = await sendAll(subs, make, env, f);
    console.log(o.reference, JSON.stringify(result));
    return json(200, { reference: o.reference, ...result });
  } catch (e) {
    console.error(o.reference, String(e));
    return json(502, { error: String(e) });
  }
}

// Deno (Supabase) entry point; skipped when imported by the Node stand-in.
type DenoLike = { serve: (h: (r: Request) => Response | Promise<Response>) => void; env: { toObject(): Env } };
const deno = (globalThis as { Deno?: DenoLike }).Deno;
if (deno) deno.serve((req) => handleRequest(req, deno.env.toObject()));
