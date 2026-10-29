// Mock data module behind the abandoned-cart report (AbandonedCarts.tsx) and the recovery-campaign
// wizard (RecoveryCampaign.tsx), its only importers. Sessions are generated from the shared orders
// ledger (refundsData.allOrders) with id-seeded hashing, so every reload reproduces the same carts.
// Money fields are whole LKR and every timestamp is epoch ms against the module's own clock.
import { HUBS, Order, pick, seed } from './ordersData';
import { RAILS } from './transactionsData';
import { allOrders, fmtInt, fmtLkr2 } from './refundsData';

// Both screens take the money formatters from this module alone, so refundsData's are re-exported.
export { fmtInt, fmtLkr2 };

// ------------------------------------------------------------------ vocabulary

/** Recovery-lifecycle bucket a cart sits under; drives the report pills. */
export type Bucket = 'high' | 'email' | 'discount' | 'recovered';
/** Latest lifecycle event, shown as the row's status chip (see SIGNAL_META). */
export type Signal = 'high' | 'sent' | 'opened' | 'promo' | 'expired' | 'recovered';
/** Deepest checkout step reached before the session dropped. */
export type Stage = 'shipping' | 'payment' | 'cart';

/** Suppression window in days; a session touched inside it is skipped when fatigue is on. */
export const FATIGUE_DAYS = 7;

/** Chip label and Tailwind colors per recovery signal. */
export const SIGNAL_META: Record<Signal, { label: string; chip: string; dot: string }> = {
  high: { label: 'High Intent', chip: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500' },
  sent: { label: 'Email Sent', chip: 'bg-sky-50 text-sky-700', dot: 'bg-sky-500' },
  opened: { label: 'Email Opened', chip: 'bg-teal-50 text-teal-700', dot: 'bg-teal-500' },
  promo: { label: 'Promo Sent', chip: 'bg-violet-50 text-violet-700', dot: 'bg-violet-500' },
  expired: { label: 'Expired', chip: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  recovered: { label: 'Recovered', chip: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
};

/** Every signal key, in status-dropdown order. */
export const SIGNAL_KEYS = Object.keys(SIGNAL_META) as Signal[];

/** The report's tab strip: 'all' plus one pill per bucket. */
export const PILLS: { key: 'all' | Bucket; label: string }[] = [
  { key: 'all', label: 'All Carts' },
  { key: 'high', label: 'High Priority' },
  { key: 'email', label: 'Recovery Email Sent' },
  { key: 'discount', label: 'Discount Offered' },
  { key: 'recovered', label: 'Recovered' },
];

/** Per-stage copy: card title, blurb, tag chip, and the funnel note used as a row's fallback blurb. */
export const STAGE_META: Record<Stage, { title: string; blurb: string; tag: string; tagChip: string; funnel: string }> = {
  shipping: {
    title: 'Shipping Entered',
    blurb: 'High intent; postal code and address provided.',
    tag: 'High Conversion',
    tagChip: 'bg-emerald-50 text-emerald-700',
    funnel: 'Checkout stage: Shipping Address Entered',
  },
  payment: {
    title: 'Payment Screen Reached',
    blurb: 'Card entry reached or payment method chosen.',
    tag: 'Urgent Followup',
    tagChip: 'bg-sky-50 text-sky-700',
    funnel: 'Checkout stage: Payment Dropoff',
  },
  cart: {
    title: 'Initial Cart Only',
    blurb: 'Items added but checkout process uninitiated.',
    tag: 'Cold Lead',
    tagChip: 'bg-slate-100 text-slate-600',
    funnel: 'Checkout stage: Cart Contents Only',
  },
};

/** Stage keys in wizard display order. */
export const STAGE_KEYS: Stage[] = ['shipping', 'payment', 'cart'];

/** Payment intent captured before the session dropped — brand readout only. */
const RAIL_LABELS: Record<string, { label: string; badge: string }> = {
  visa: { label: 'Visa Gateway', badge: RAILS.visa.badge },
  mc: { label: 'Mastercard', badge: RAILS.mc.badge },
  amex: { label: 'Amex Direct', badge: RAILS.amex.badge },
  apple: { label: 'Apple Pay Intent', badge: RAILS.apple.badge },
  google: { label: 'Google Pay Intent', badge: RAILS.google.badge },
  koko: { label: 'Koko BNPL Intent', badge: RAILS.koko.badge },
  bank: { label: 'Bank Transfer Rail', badge: RAILS.bank.badge },
  paypal: { label: 'PayPal Checkout', badge: 'bg-[#003087] text-white' },
};

/** Payment-rail keys for the intent filter. */
export const RAIL_KEYS = Object.keys(RAIL_LABELS);
/** Brand badge classes for a rail key; unknown keys fall back to the slate default. */
export const railBadge = (k: string) => RAIL_LABELS[k]?.badge ?? 'bg-slate-900 text-white';

// A cart inherits its collection from the SKU's middle token (WT, HB, CL, ...).
const CATEGORY_BY_SKU: Record<string, string> = {
  WT: 'Timepieces',
  HB: 'Leather Goods',
  CL: 'Apparel & Outerwear',
  EDP: 'Fragrance & Wellness',
  MP: 'Home & Ceramics',
  TF: 'Home & Ceramics',
};

/** Catalog collections the wizard offers as an audience restriction. */
export const COLLECTIONS = ['Apparel & Outerwear', 'Leather Goods', 'Timepieces', 'Fragrance & Wellness', 'Home & Ceramics'];

// Unrecognised or malformed SKUs fall back to Leather Goods so the collection filter never misses a row.
const categoryOf = (sku: string) => CATEGORY_BY_SKU[sku.split('-')[1] ?? ''] ?? 'Leather Goods';

const COUPONS = ['WELCOME10', 'AUTUMN15', 'CONCIERGE10', 'SHIPFREE'];

// Money fields (abandoned, atRisk, avgCart) are LKR; latency and relay are ms.
/** Reconciled headline snapshot; operator actions move these by deltas. */
export const CART_SNAPSHOT = {
  abandoned: 4824400,
  rate: 21.8,
  rateDelta: 4.1,
  savedThisWeek: 34,
  atRisk: 3450000,
  avgCart: 76200,
  engineActive: true,
  latency: 11,
  relay: 8,
};

// ------------------------------------------------------------------ row shape

/** One held product line copied off the session's order draft; unit is LKR per item. */
export interface CartLine {
  name: string;
  variant: string;
  sku: string;
  qty: number;
  unit: number;
  img: string;
}

/** One abandoned checkout session as the report renders it; value is LKR, ts/touchTs are epoch ms. */
export interface Cart {
  id: string;
  session: string;
  orderId: string | null;
  orderNum: string | null;
  customer: string;
  email: string;
  initials: string;
  tone: string;
  tier: string | null;
  lines: CartLine[];
  items: number;
  stage: Stage;
  rail: string;
  railLabel: string;
  /** Discounted basket total in LKR. */
  value: number;
  coupon: string | null;
  bucket: Bucket;
  signal: Signal;
  /** When abandonment was detected, epoch ms on the CART_NOW clock. */
  ts: number;
  /** Last recovery touch in epoch ms; null when the session was never chased. */
  touchTs: number | null;
  /** Relative age and absolute stamp strings behind the "Last Updated" column. */
  ago: string;
  stamp: string;
  updatedSub: string;
  /** Telemetry blurb shown under the item names in a row. */
  note: string;
  emails: number;
  sms: number;
  collection: string;
  hub: string;
  device: string;
  geo: string;
  /** True when the session matches the default campaign spec (DEFAULT_SPEC). */
  cohort: boolean;
}

// ------------------------------------------------------------------ time helpers

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');

/** Console clock for this screen — the mock's own "now" (Oct 24, 03:03 PM). */
export const CART_NOW = Date.UTC(2024, 9, 24, 15, 3);

const timeOf = (ms: number) => {
  const d = new Date(ms);
  const h = d.getUTCHours();
  return `${pad((h % 12) || 12)}:${pad(d.getUTCMinutes())} ${h >= 12 ? 'PM' : 'AM'}`;
};

/** "Oct 24, 03:03 PM" readout of an epoch-ms stamp, rendered in UTC. */
export const stampOf = (ms: number) => {
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${timeOf(ms)}`;
};

// Whole UTC calendar days between an epoch-ms stamp and the console clock.
const daysBack = (ms: number) => Math.floor(CART_NOW / 86400000) - Math.floor(ms / 86400000);

/** Age from CART_NOW: minutes/hours for today, "Yesterday, <time>", then the full stamp. */
export const agoOf = (ms: number) => {
  const back = daysBack(ms);
  const mins = Math.max(1, Math.floor((CART_NOW - ms) / 60000));
  if (back <= 0) return mins < 60 ? `${mins} min${mins === 1 ? '' : 's'} ago` : `${Math.floor(mins / 60)} hr${mins < 120 ? '' : 's'} ago`;
  if (back === 1) return `Yesterday, ${timeOf(ms)}`;
  return stampOf(ms);
};

/** True when the session's last touch still sits inside the FATIGUE_DAYS suppression window. */
export const touchedRecently = (c: Cart) => c.touchTs !== null && CART_NOW - c.touchTs < FATIGUE_DAYS * 86400000;

// ------------------------------------------------------------------ row factory

/** LKR sum of an order draft's lines (unit price x qty); every cart value starts here. */
const basketOf = (o: Order) => o.lines.reduce((s, l) => s + l.unit * l.qty, 0);

const DEVICES = [
  'iOS Safari 17 · iPhone 15 Pro',
  'Chrome 129 · MacBook Pro 14',
  'Safari 17 · iPad Air',
  'Edge 128 · Windows 11',
  'Samsung Internet · Galaxy S24',
];
const GEOS = ['Colombo, LK', 'Dubai, AE', 'London, UK', 'Paris, FR', 'Seoul, KR', 'Milan, IT', 'Singapore, SG'];

/** Sparse seed handed to row(); anything omitted there is derived from the cart id's hash. */
interface Draft {
  id: string;
  session: string;
  order: Order;
  bucket: Bucket;
  signal: Signal;
  stage: Stage;
  rail: string;
  railLabel?: string;
  minsAgo: number;
  touchMins?: number;
  note?: string;
  coupon?: string | null;
  tier?: string | null;
  emails?: number;
  sms?: number;
  orderId?: string | null;
  orderNum?: string | null;
}

function row(d: Draft): Cart {
  // minsAgo / touchMins count minutes back from the console clock; both become epoch ms here.
  const ts = CART_NOW - d.minsAgo * 60000;
  const touchTs = d.touchMins === undefined ? null : CART_NOW - d.touchMins * 60000;
  // One FNV hash of the cart id drives tier/hub/device/geo picks, so a row replays identically.
  const s = seed(d.id);
  // Coupon-bearing carts quote 10% off the basket (margin safeguard), rounded to whole LKR.
  const value = d.coupon ? Math.round(basketOf(d.order) * 0.9) : basketOf(d.order);
  const lines = d.order.lines.map((l) => ({ name: l.name, variant: l.variant, sku: l.sku, qty: l.qty, unit: l.unit, img: l.img }));
  // An explicit note wins; otherwise the signal picks the canned telemetry line for the row blurb.
  const note =
    d.note ??
    (d.signal === 'promo'
      ? d.coupon
        ? `Coupon applied: ${d.coupon}`
        : '10% voucher issued · awaiting redemption'
      : d.signal === 'sent'
      ? 'Reminder 1 dispatched · no click yet'
      : d.signal === 'opened'
      ? 'Opened Reminder 1 · returned to cart'
      : d.signal === 'expired'
      ? 'Cart timeout: 48h exceeded'
      : d.signal === 'recovered'
      ? 'Recovered via automated SMS flow'
      : STAGE_META[d.stage].funnel);
  // Derived fields: VIP tier and hub/device/geo come off shifted bits of s; email/SMS counts follow the bucket.
  return {
    id: d.id,
    session: d.session,
    orderId: d.orderId ?? null,
    orderNum: d.orderNum ?? null,
    customer: d.order.customer,
    email: d.order.email,
    initials: d.order.initials,
    tone: d.order.avatarTone,
    tier: d.tier === undefined ? (s % 9 === 0 ? 'VIP T2' : s % 3 === 0 ? 'VIP T1' : null) : d.tier,
    lines,
    items: lines.reduce((n, l) => n + l.qty, 0),
    stage: d.stage,
    rail: d.rail,
    railLabel: d.railLabel ?? RAIL_LABELS[d.rail]?.label ?? 'Card Intent',
    value,
    coupon: d.coupon ?? null,
    bucket: d.bucket,
    signal: d.signal,
    ts,
    touchTs,
    ago: agoOf(ts),
    stamp: stampOf(ts),
    updatedSub: d.bucket === 'recovered' ? 'Order Completed' : stampOf(ts),
    note,
    emails: d.emails ?? (d.bucket === 'email' ? 1 : d.bucket === 'discount' ? 2 : d.bucket === 'recovered' ? 2 : 0),
    sms: d.sms ?? (d.bucket === 'recovered' ? 2 : d.bucket === 'discount' ? 1 : 0),
    collection: categoryOf(lines[0].sku),
    hub: pick(HUBS, s >> 3),
    device: pick(DEVICES, s >> 5),
    geo: pick(GEOS, s >> 7),
    cohort: false,
  };
}

// ------------------------------------------------------------------ head rows (mock verbatim)

// The seven hand-typed showcase sessions, pinned above the generated list and keyed to real order numbers.
const HEAD: (Omit<Draft, 'order'> & { orderNum: string })[] = [
  { id: '#CRT-2024-9182', session: 'sess_9281a', orderNum: '#ORD-9824', bucket: 'high', signal: 'high', stage: 'shipping', rail: 'visa', railLabel: 'Direct Rail Card', minsAgo: 18, tier: 'VIP T2' },
  { id: '#CRT-2024-9181', session: 'sess_7741f', orderNum: '#ORD-9823', bucket: 'email', signal: 'sent', stage: 'payment', rail: 'apple', minsAgo: 93, touchMins: 63 },
  { id: '#CRT-2024-9179', session: 'sess_3319z', orderNum: '#ORD-9822', bucket: 'high', signal: 'high', stage: 'shipping', rail: 'bank', note: 'Checkout stage: Shipping Selected', minsAgo: 223 },
  { id: '#CRT-2024-9175', session: 'sess_1092k', orderNum: '#ORD-9821', bucket: 'discount', signal: 'promo', stage: 'payment', rail: 'visa', minsAgo: 348, touchMins: 300, coupon: 'WELCOME10' },
  { id: '#CRT-2024-9168', session: 'sess_5548p', orderNum: '#ORD-9820', bucket: 'email', signal: 'opened', stage: 'payment', rail: 'paypal', note: 'Opened Reminder 1 • 2 hrs ago', minsAgo: 1223, touchMins: 1103, emails: 1 },
  { id: '#CRT-2024-9160', session: 'sess_0019v', orderNum: '#ORD-9819', bucket: 'high', signal: 'expired', stage: 'cart', rail: 'mc', minsAgo: 1423 },
  { id: '#CRT-2024-9154', session: 'sess_4410r', orderNum: '#ORD-9818', bucket: 'recovered', signal: 'recovered', stage: 'payment', rail: 'visa', railLabel: 'Captured via Stripe', minsAgo: 3058, touchMins: 3040 },
];

/** [bucket, count, in-cohort] plan that reproduces the mock pills: 42 / 64 / 24 / 18 across 148 carts. */
const PLAN: [Bucket, number, number][] = [
  ['high', 36, 36],
  ['high', 3, 0],
  ['email', 5, 5],
  ['discount', 5, 5],
  ['email', 57, 0],
  ['discount', 18, 0],
  ['recovered', 17, 0],
];

// ------------------------------------------------------------------ cart list assembly

/** The full report list: the seven hand-typed head rows on top, then PLAN-generated sessions newest-first. */
export function initialCarts(): Cart[] {
  const orders = allOrders();
  const byNum = new Map(orders.map((o) => [o.num, o]));
  // High-intent cohort carts carry a mid-to-large basket, never a rounding error.
  const big = orders.filter((o) => basketOf(o) >= 45000 && basketOf(o) <= 165000);
  // Recovered carts must trace back to an order that actually paid.
  const paid = orders.filter((o) => o.payment === 'paid' || o.payment === 'refunded');

  // Attach each head row to its named order; only a 'recovered' cart exposes the converted order id.
  const head = HEAD.map((h, i) => ({ ...h, order: byNum.get(h.orderNum!) ?? orders[i] })).map((h) => ({
    ...row(h),
    orderId: h.bucket === 'recovered' ? h.order.id : null,
    orderNum: h.bucket === 'recovered' ? h.order.num : null,
  }));

  const generated: Cart[] = [];
  let k = 0;
  let bigIdx = 0;
  PLAN.forEach(([bucket, count, inCohort]) => {
    for (let i = 0; i < count; i += 1) {
      k += 1;
      // Position-seeded hash: the same slot of the same bucket always yields the same session.
      const s = seed(`crt-${bucket}-${k}`);
      const cohort = i < inCohort;
      // Recovered carts reuse a paid order, cohort carts walk the big-basket pool, filler draws any order.
      const order =
        bucket === 'recovered' ? paid[(s >> 3) % paid.length] : cohort ? big[bigIdx++ % big.length] : orders[(s >> 2) % orders.length];
      const stage: Stage = cohort ? (s % 2 ? 'payment' : 'shipping') : bucket === 'high' ? 'cart' : pick(STAGE_KEYS, s >> 4);
      // Bucket picks the story; seeded mods sprinkle 'expired' into high carts and 'opened' into emailed ones.
      const signal: Signal =
        bucket === 'high' ? (s % 11 === 0 ? 'expired' : 'high') : bucket === 'email' ? (s % 5 === 0 ? 'opened' : 'sent') : bucket === 'discount' ? 'promo' : 'recovered';
      // Ages in minutes: two days back plus a fixed stride per row and a small seeded jitter.
      const minsAgo = 2 * 1440 + k * 317 + (s % 240);
      // Cohort members were chased more than a week ago (fatigue window has lapsed);
      // everyone else sits inside the 7-day suppression window and is filtered out.
      const touchMins =
        bucket === 'high' ? undefined : signal === 'recovered' ? Math.max(1, minsAgo - 900) : cohort ? Math.max(1, minsAgo - 90) : Math.max(1, minsAgo - 240 - (s % 1200)) % (FATIGUE_DAYS * 1440);
      // Ids count down from #CRT-2024-9153; the session id is the row seed rendered base-36 to five chars.
      generated.push(
        row({
          id: `#CRT-2024-${9153 - k}`,
          session: `sess_${(s % 99999).toString(36).padStart(5, '0')}`,
          order,
          bucket,
          signal,
          stage,
          rail: pick(RAIL_KEYS, s >> 6),
          minsAgo,
          touchMins,
          coupon: s % 4 === 0 ? pick(COUPONS, s >> 9) : null,
          orderId: bucket === 'recovered' ? order.id : null,
          orderNum: bucket === 'recovered' ? order.num : null,
        })
      );
    }
  });

  // Head rows pin the top of the report; generated sessions slot in below, newest drop first.
  const list = [...head, ...generated.sort((a, b) => b.ts - a.ts)];
  // The default campaign spec targets exactly these 48 sessions.
  list.forEach((c) => {
    c.cohort = qualifies(c, DEFAULT_SPEC);
  });
  return list;
}

// ------------------------------------------------------------------ campaign spec

/** One scheduled touch in the recovery sequence; timing is freeform copy shown on the step card. */
export interface Step {
  title: string;
  channels: 'email' | 'both';
  timing: string;
  blurb: string;
  tone: 'navy' | 'amber' | 'rose' | 'slate';
}

/** Everything the wizard edits; money fields (minValue, fixed, minSpend) are LKR. */
export interface CampaignSpec {
  name: string;
  automated: boolean;
  steps: Step[];
  minValue: number;
  tier: 'all' | 'vip' | 'standard';
  stages: Record<Stage, boolean>;
  collection: string;
  fatigue: boolean;
  channels: { email: boolean; sms: boolean; whatsapp: boolean };
  template: string;
  subject: string;
  preheader: string;
  incentive: 'none' | 'percent' | 'fixed' | 'express';
  percent: number;
  fixed: number;
  codeMode: 'token' | 'static' | 'none';
  expiry: string;
  minSpend: number;
}

/** Master email layouts the wizard's template dropdown offers, default first. */
export const TEMPLATES = [
  'Elegant Luxury Cart Reminder (Default Aéthos v3 - High Contrast)',
  'Minimal Editorial Reserve (Aéthos v2 - Serif)',
  'Concierge Personal Note (Stylist Signed)',
];

/** Voucher expiry choices the wizard offers; every window counts from dispatch. */
export const EXPIRIES = ['Expires 12 hours post-dispatch', 'Expires 24 hours post-dispatch', 'Expires 48 hours post-dispatch', 'Expires 7 days post-dispatch'];

/** Pre-filled wizard spec; initialCarts() flags exactly the sessions this spec qualifies against. */
export const DEFAULT_SPEC: CampaignSpec = {
  name: 'High-Intent Autumn Recovery - 48hr Urgency',
  automated: true,
  steps: [
    { title: 'Step 1: Initial Touch', channels: 'both', timing: '2 hours post-abandonment', blurb: 'Gentle reminder & bag reservation notice.', tone: 'navy' },
    { title: 'Step 2: Incentive', channels: 'email', timing: '24 hours post-abandonment', blurb: 'Inject dynamic 10% discount promo code.', tone: 'amber' },
    { title: 'Step 3: Final Call', channels: 'both', timing: '48 hours post-abandonment', blurb: 'Expiry urgency & inventory release countdown.', tone: 'rose' },
  ],
  minValue: 25000,
  tier: 'all',
  stages: { shipping: true, payment: true, cart: false },
  collection: 'all',
  fatigue: true,
  channels: { email: true, sms: true, whatsapp: false },
  template: TEMPLATES[0],
  subject: 'You left something timeless behind, {{first_name}} — your bag is reserved',
  preheader: 'Complete your order within 24 hours to secure reserved inventory.',
  incentive: 'percent',
  percent: 10,
  fixed: 2500,
  codeMode: 'token',
  expiry: EXPIRIES[2],
  minSpend: 20000,
};

// ------------------------------------------------------------------ audience filter and impact model

/** True when a cart joins the campaign: unrecovered, above the LKR floor, at a targeted stage, matching tier/collection, and outside the fatigue window. */
export function qualifies(c: Cart, spec: CampaignSpec) {
  if (c.bucket === 'recovered') return false;
  if (c.value < spec.minValue) return false;
  if (!spec.stages[c.stage]) return false;
  if (spec.tier === 'vip' && !c.tier) return false;
  if (spec.tier === 'standard' && c.tier) return false;
  if (spec.collection !== 'all' && c.collection !== spec.collection) return false;
  if (spec.fatigue && touchedRecently(c)) return false;
  return true;
}

// Baseline recovered fraction per incentive kind, before channel and cadence nudges.
const INCENTIVE_RATE: Record<CampaignSpec['incentive'], number> = { none: 0.12, percent: 0.215, fixed: 0.19, express: 0.2 };

/** Heuristic projected recovery as a decimal fraction, clamped to 3%-42%. */
export function recoveryRate(spec: CampaignSpec) {
  let r = INCENTIVE_RATE[spec.incentive];
  if (spec.channels.email && spec.channels.sms) r += 0.03;
  if (spec.channels.whatsapp) r += 0.015;
  if (!spec.automated) r -= 0.02;
  // A sequence thinner than three touches gives up 2 points per missing step.
  r -= Math.max(0, 3 - spec.steps.length) * 0.02;
  return Math.max(0.03, Math.min(0.42, +r.toFixed(3)));
}

/** What a spec would do to a cart list; pipeline and saved are LKR, rate is a decimal fraction. */
export interface Impact {
  rows: Cart[];
  reach: number;
  pipeline: number;
  rate: number;
  orders: number;
  saved: number;
}

/** Runs the audience filter over the carts and prices the projection shown in the wizard rail. */
export function measure(carts: Cart[], spec: CampaignSpec): Impact {
  const rows = carts.filter((c) => qualifies(c, spec));
  const pipeline = rows.reduce((s, c) => s + c.value, 0);
  const rate = recoveryRate(spec);
  // Saved revenue is pipeline x rate rounded to whole hundreds of LKR.
  return {
    rows,
    reach: rows.length,
    pipeline,
    rate,
    orders: Math.round(rows.length * rate),
    saved: Math.round((pipeline * rate) / 100) * 100,
  };
}

/** CMP-2024-AUT for "High-Intent Autumn Recovery …" — the season word carries the code. */
export function campaignId(name: string) {
  const words = name.trim().split(/\s+/).filter((w) => w.length > 2);
  const stem = (words[1] ?? words[0] ?? 'auto').replace(/[^a-z]/gi, '');
  return `CMP-2024-${(stem.slice(0, 3) || 'AUT').toUpperCase()}`;
}

/** Incentive chip text; a fixed voucher prints in LKR without cents. */
export const incentiveLabel = (spec: CampaignSpec) =>
  spec.incentive === 'percent'
    ? `${spec.percent}% off`
    : spec.incentive === 'fixed'
    ? fmtLkr2(spec.fixed).replace('.00', '')
    : spec.incentive === 'express'
    ? 'Free Express'
    : 'No discount';

/** Code the copy injects: shared static, per-session token (always bakes the percent field), or null. */
export const codeFor = (spec: CampaignSpec) =>
  spec.codeMode === 'none' ? null : spec.codeMode === 'static' ? 'AETHOS-GUEST' : `RECOVER-${spec.percent}-AUT`;

// ------------------------------------------------------------------ detail helpers

/** One row of the detail modal's timeline; at is pre-formatted UTC text. */
export interface FunnelEvent {
  at: string;
  title: string;
  sub: string;
  tone: 'navy' | 'emerald' | 'amber' | 'rose' | 'slate';
}

/** Synthesizes the session trace: fixed minute offsets before the drop, touch- and recovery-driven rows after it. */
export function funnelFor(c: Cart): FunnelEvent[] {
  const hhmm = (ms: number) => `${MONTHS[new Date(ms).getUTCMonth()]} ${new Date(ms).getUTCDate()}, ${pad(new Date(ms).getUTCHours())}:${pad(new Date(ms).getUTCMinutes())} UTC`;
  const out: FunnelEvent[] = [
    { at: hhmm(c.ts - 46 * 60000), title: 'Session opened', sub: `${c.device} · ${c.geo} · entry via paid social`, tone: 'slate' },
    { at: hhmm(c.ts - 31 * 60000), title: 'Bag assembled', sub: `${c.items} ${c.items === 1 ? 'unit' : 'units'} · ${fmtLkr2(c.value)} held against ${c.hub}`, tone: 'navy' },
  ];
  if (c.coupon) out.push({ at: hhmm(c.ts - 27 * 60000), title: 'Coupon validated', sub: `${c.coupon} applied at basket · 10% margin safeguard logged`, tone: 'amber' });
  if (c.stage !== 'cart') out.push({ at: hhmm(c.ts - 19 * 60000), title: 'Shipping details entered', sub: `Address captured for ${c.geo.split(',')[0]} · rates quoted`, tone: 'navy' });
  if (c.stage === 'payment') out.push({ at: hhmm(c.ts - 11 * 60000), title: 'Payment screen reached', sub: `${c.railLabel} · 3DS challenge abandoned`, tone: 'amber' });
  out.push({ at: hhmm(c.ts), title: 'Abandonment detected', sub: `${STAGE_META[c.stage].title} · idle threshold breached`, tone: 'rose' });
  if (c.touchTs !== null) {
    out.push({ at: hhmm(c.touchTs), title: 'Reminder 1 dispatched', sub: `SendGrid Enterprise · ${c.emails} email${c.emails === 1 ? '' : 's'}${c.sms ? ` + ${c.sms} SMS` : ''}`, tone: 'navy' });
    if (c.signal === 'opened') out.push({ at: hhmm(c.touchTs + 52 * 60000), title: 'Email opened', sub: 'Recipient returned to the reserved bag for 41 seconds', tone: 'emerald' });
    if (c.signal === 'promo') out.push({ at: hhmm(c.touchTs + 90 * 60000), title: 'Voucher issued', sub: `${c.coupon ?? 'RECOVER-10'} reserved against the session · 48h expiry`, tone: 'amber' });
  }
  if (c.bucket === 'recovered') {
    out.push({ at: hhmm(c.ts + 3600000), title: 'Checkout resumed', sub: `${c.orderNum} created from session ${c.session}`, tone: 'emerald' });
    out.push({ at: hhmm(c.ts + 3620000), title: 'Payment captured', sub: `${fmtLkr2(c.value)} authorised via ${c.railLabel}`, tone: 'emerald' });
  }
  return out;
}

/** Resume deep link the recovery copy points at. */
export const resumeLink = (c: Cart) => `https://aethos.store/checkout/resume?s=${c.session}`;

/** Value-band filter options; every threshold is LKR. */
export const cartValueBands: { key: string; label: string; test: (c: Cart) => boolean }[] = [
  { key: 'all', label: 'Cart Value (All)', test: () => true },
  { key: 'micro', label: 'Under LKR 25,000', test: (c) => c.value < 25000 },
  { key: 'mid', label: 'LKR 25,000 – 75,000', test: (c) => c.value >= 25000 && c.value < 75000 },
  { key: 'high', label: 'LKR 75,000 – 150,000', test: (c) => c.value >= 75000 && c.value < 150000 },
  { key: 'elite', label: 'Over LKR 150,000', test: (c) => c.value >= 150000 },
];

/** Recency filter options; hours count back from CART_NOW against the later of ts and touchTs, 0 = no limit. */
export const cartPeriods: { key: string; label: string; hours: number }[] = [
  { key: 'all', label: 'Last Updated', hours: 0 },
  { key: '24h', label: 'Updated in 24 hours', hours: 24 },
  { key: '7d', label: 'Updated in 7 days', hours: 168 },
  { key: '30d', label: 'Updated in 30 days', hours: 720 },
];
