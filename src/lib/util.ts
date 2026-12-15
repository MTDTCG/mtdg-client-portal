import "server-only";
import crypto from "node:crypto";
import { cookies, headers } from "next/headers";

const isProd = process.env.NODE_ENV === "production";

export const cfg = {
  appUrl: (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, ""),
  legalName: process.env.BUSINESS_LEGAL_NAME || "Canon Collective LLC",
  dba: process.env.BUSINESS_DBA || "Mind the DTC Gap",
  signerName: process.env.BUSINESS_SIGNER_NAME || "Jamie Wardlow",
  signerTitle: process.env.BUSINESS_SIGNER_TITLE || "Founder",
  address: process.env.BUSINESS_ADDRESS || "San Marcos, CA",
  state: process.env.BUSINESS_STATE || "California",
  county: process.env.BUSINESS_COUNTY || "San Diego",
  notifyEmail: process.env.NOTIFY_EMAIL || "",
  cardFeePct: Math.max(0, Math.min(3, Number(process.env.CARD_FEE_PERCENT || 0))),
  stripeOn: !!process.env.STRIPE_SECRET_KEY,
  /** Simulated payments: only when Stripe is off, and never on the live site unless explicitly allowed. */
  demoPayments: !process.env.STRIPE_SECRET_KEY && (!isProd || process.env.ALLOW_DEMO_PAYMENTS === "true"),
};

export const token = (n = 24) => crypto.randomBytes(n).toString("base64url");
export const sha256 = (b: string | Uint8Array) => crypto.createHash("sha256").update(b).digest("hex");

export const usd = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
export const toCents = (v: FormDataEntryValue | null) =>
  Math.round(parseFloat(String(v ?? "0").replace(/[$,\s]/g, "") || "0") * 100);

export const todayISO = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());
export const addDays = (iso: string, n: number) => {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const addMonths = (iso: string, n: number) => {
  const d = new Date(iso + "T12:00:00Z");
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
};
export const isoDate = (v: any) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
export const fmtDate = (v: any) =>
  v
    ? // timestamps (anything with a time of day) show the Pacific calendar day; plain dates show as-is
      v instanceof Date && (v.getUTCHours() || v.getUTCMinutes() || v.getUTCSeconds() || v.getUTCMilliseconds())
      ? v.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Los_Angeles" })
      : typeof v === "string" && v.length > 10 && /T|\s\d/.test(v.slice(10))
      ? new Date(v).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Los_Angeles" })
      : new Date(isoDate(v) + "T12:00:00Z").toLocaleDateString("en-US", {
          month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
        })
    : "";
export const fmtTime = (v: any) =>
  v
    ? new Date(v).toLocaleString("en-US", {
        month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
        timeZone: "America/Los_Angeles", timeZoneName: "short",
      })
    : "";

/* ---------- admin session ---------- */
const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  if (isProd) throw new Error("SESSION_SECRET is missing or shorter than 16 characters. Set it in your environment variables.");
  return "dev-secret-change-me";
};
const sessionValue = () => crypto.createHmac("sha256", secret()).update("admin-v1").digest("hex");

export async function isAdmin() {
  const c = (await cookies()).get("mtdg_admin")?.value || "";
  const want = sessionValue();
  return c.length === want.length && crypto.timingSafeEqual(Buffer.from(c), Buffer.from(want));
}
export async function setAdminCookie() {
  (await cookies()).set("mtdg_admin", sessionValue(), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30,
  });
}
export const checkPassword = (p: string) => {
  const set = process.env.ADMIN_PASSWORD;
  // On the live site, refuse to log anyone in until a real password (12+ characters) is set.
  if (isProd && (!set || set.length < 12)) return false;
  const want = set || "demo";
  return crypto.timingSafeEqual(Buffer.from(sha256(p)), Buffer.from(sha256(want)));
};

export async function reqMeta() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") || "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  return { ip, ua: h.get("user-agent") || "unknown" };
}

export const statusLabel: Record<string, string> = {
  draft: "Draft", sent: "Sent", viewed: "Viewed", signed: "Signed", void: "Void",
  scheduled: "Scheduled", open: "Open", processing: "Processing", paid: "Paid", failed: "Failed",
};
/** Whole-dollar display when there are no cents ($19,500 instead of $19,500.00). */
export const usd0 = (cents: number) =>
  cents % 100 === 0
    ? (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })
    : usd(cents);
