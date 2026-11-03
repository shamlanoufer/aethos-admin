// Mock data module behind the Refunds list screen (Refunds.tsx) and its RefundIssue wizard.
// It builds a deterministic ~142-claim RMA ledger from the shared Orders dataset (ordersData.ts),
// and exports the reason/status vocabularies, the settlement math, and the id/auth generators both
// screens use (plus allOrders/formatters reused by other data modules). Everything is seeded - no backend.
import { HUBS, Order, fmtInt, fmtLkr, initialOrders, orderTotal, pick, seed } from './ordersData';
import { RAILS } from './transactionsData';

// ------------------------------------------------------------------ cross-module re-exports and formatters

export { fmtInt, fmtLkr };

/** Ledger money always prints with minor units on this screen (LKR 88,360.00). */
export const fmtLkr2 = (n: number) => `LKR ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// ------------------------------------------------------------------ vocabulary

/** Lifecycle states a refund claim can be in. */
export type RefundStatus = 'draft' | 'pending' | 'processing' | 'settled' | 'rejected';
/** Return-reason codes keyed into REASONS; used as claim and per-line reason tags. */
export type ReasonKey = 'defective' | 'preference' | 'transit' | 'wrong' | 'window' | 'cancelled' | 'fit' | 'sla';
/** Where the credit is delivered: original card, device wallet, store credit, or bank transfer. */
export type DestKey = 'card' | 'wallet' | 'credit' | 'bank';

/** Corporate return window in days; claims raised later than this are flagged. */
export const RETURN_WINDOW_DAYS = 30;
/** Refund total in LKR strictly above which a second (Super Admin) approval is required. */
export const DUAL_APPROVAL_LKR = 50000;
/** Pro-rated VAT fraction added to a refund's item subtotal. */
export const VAT_RATE = 0.08;
/** Restocking/handling fee in LKR deducted from non-VIP refunds. */
export const HANDLING_FEE = 1500;
/** Goodwill bonus fraction added when a refund is issued as store credit only. */
export const CREDIT_BONUS = 0.05;
/** Mirrors the 10% basket discount orderTotal() applies in the Orders ledger. */
export const COUPON_RATE = 0.1;

interface ReasonMeta {
  label: string;
  chip: string;
  evidence: string;
  evidenceTone: string;
}

/** Per-reason display metadata: chip label/color, required evidence text and its color tone. */
export const REASONS: Record<ReasonKey, ReasonMeta> = {
  defective: { label: 'Defective / Damaged', chip: 'bg-rose-50 text-rose-600', evidence: 'Evidence Attached (2 photos)', evidenceTone: 'text-rose-600' },
  preference: { label: 'Customer Preference', chip: 'bg-slate-100 text-slate-600', evidence: 'Seal verified intact', evidenceTone: 'text-emerald-600' },
  transit: { label: 'Transit Damage', chip: 'bg-rose-50 text-rose-600', evidence: 'Photos Attached', evidenceTone: 'text-rose-600' },
  wrong: { label: 'Wrong Item Shipped', chip: 'bg-slate-100 text-slate-600', evidence: 'Exchanged at hub', evidenceTone: 'text-slate-500' },
  window: { label: 'Policy Out-of-Window', chip: 'bg-rose-50 text-rose-600', evidence: '>45 Days Elapsed', evidenceTone: 'text-rose-600' },
  cancelled: { label: 'Order Cancelled', chip: 'bg-slate-100 text-slate-600', evidence: 'Pre-dispatch hold', evidenceTone: 'text-slate-500' },
  fit: { label: 'Sizing / Fit', chip: 'bg-slate-100 text-slate-600', evidence: 'Warehouse Recv’d', evidenceTone: 'text-emerald-600' },
  sla: { label: 'Delivery SLA Breach', chip: 'bg-amber-50 text-amber-700', evidence: 'Carrier SLA logged', evidenceTone: 'text-amber-600' },
};

/** Stable ordered list of every ReasonKey, used to populate reason dropdowns. */
export const REASON_KEYS = Object.keys(REASONS) as ReasonKey[];

interface StatusMeta {
  label: string;
  chip: string;
  dot: string;
  group: 'pending' | 'processing' | 'settled' | 'rejected';
}

/** Per-status display metadata; 'group' buckets each status under one of the four list pills. */
export const STATUS: Record<RefundStatus, StatusMeta> = {
  draft: { label: 'Draft', chip: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400', group: 'pending' },
  pending: { label: 'Pending Review', chip: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500', group: 'pending' },
  processing: { label: 'Processing / In Flight', chip: 'bg-sky-50 text-sky-700', dot: 'bg-sky-500', group: 'processing' },
  settled: { label: 'Settled', chip: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500', group: 'settled' },
  rejected: { label: 'Rejected', chip: 'bg-rose-50 text-rose-600', dot: 'bg-rose-500', group: 'rejected' },
};

/** Status pill tabs on the list header; 'groups' lists the status buckets each pill spans. */
export const PILLS: { key: string; label: string; groups: StatusMeta['group'][] }[] = [
  { key: 'all', label: 'All', groups: ['pending', 'processing', 'settled', 'rejected'] },
  { key: 'pending', label: 'Pending Review', groups: ['pending'] },
  { key: 'processing', label: 'Processing / In Flight', groups: ['processing'] },
  { key: 'settled', label: 'Settled / Completed', groups: ['settled'] },
  { key: 'rejected', label: 'Rejected / Cancelled', groups: ['rejected'] },
];

/** Adjacency map: the lifecycle moves one claim may make in a single operator action. It follows the sequence
 *  the Issue wizard walks a claim through - drafted, parked for review when it needs a counter-signature, then in
 *  flight, then settled. A credit already in flight can only settle, because stopping it posts a reversal rather
 *  than a rejection, and settled and rejected are terminal: reopening one raises a new claim. */
export const ALLOWED_TRANSITIONS: Record<RefundStatus, RefundStatus[]> = {
  draft: ['pending', 'processing', 'rejected'],
  pending: ['processing', 'rejected'],
  processing: ['settled'],
  settled: [],
  rejected: [],
};

/** True when from -> to is a single legal step in the transition table. */
export const canTransition = (from: RefundStatus, to: RefundStatus) => ALLOWED_TRANSITIONS[from].includes(to);

/** Restock bin choices; the hub name is the text before the middle-dot separator and a 'Write Off' entry marks a lost SKU. */
export const RESTOCK_OPTIONS = [
  'Colombo Central · QA Hold',
  'Colombo Central · Bin A',
  'Galle Fort Depot · Bin B',
  'Kandy Hillcrest Annex',
  'Negombo Port Freight City',
  'Write Off (Damaged)',
];

/** Reconciled headline snapshot; operator actions move these by deltas. */
export const REFUND_SNAPSHOT = {
  refunded: 4824400,
  restockedSkus: 118,
  writtenOff: 11,
  rate: 92,
  radar: 0.18,
  chargebacks: 0,
  reconciled: 100,
  relay: 9,
};

// ------------------------------------------------------------------ row shape

/** One returned line inside a claim; unit is the LKR sale price per item and qty the units refunded. */
export interface RefundLine {
  name: string;
  variant: string;
  sku: string;
  qty: number;
  unit: number;
  reason: ReasonKey;
  restock: string;
  bin: string;
}

/** A full claim record: all money fields are LKR, ts/orderTs are ms epoch timestamps, risk is a percentage. */
export interface Refund {
  id: string;
  rma: string;
  orderId: string;
  orderNum: string;
  customer: string;
  email: string;
  initials: string;
  tone: string;
  tier: string | null;
  lines: RefundLine[];
  reason: ReasonKey;
  evidence: string;
  evidenceTone: string;
  dest: DestKey;
  rail: string;
  gateway: string;
  last4: string;
  authCode: string;
  subtotal: number;
  tax: number;
  shipping: number;
  handling: number;
  discount: number;
  creditBonus: number;
  total: number;
  status: RefundStatus;
  ts: number;
  date: string;
  hub: string;
  orderTs: number;
  captured: number;
  orderShipping: number;
  risk: number;
  chargebacks: number;
  operator: string;
  note: string;
}

/** Destination rail readout — reuses the gateway vocabulary from Transactions. */
export function destView(r: { dest: DestKey; rail: string; gateway: string; last4: string }) {
  if (r.dest === 'credit') return { label: 'Aéthos Credit', sub: 'Voucher Issued Instant', icon: 'ticket', badge: 'bg-[#094777] text-white' };
  if (r.dest === 'bank') return { label: 'Direct Bank Ledger', sub: 'Commercial Bank LK', icon: 'bank', badge: 'bg-slate-100 text-slate-600' };
  const brand = RAILS[r.rail]?.name ?? 'Card';
  if (r.dest === 'wallet') return { label: brand, sub: `Device Auth •••• ${r.last4}`, icon: 'phone', badge: RAILS[r.rail]?.badge ?? 'bg-slate-900 text-white' };
  return {
    label: r.gateway === 'adyen' ? 'Adyen Rail' : 'Stripe Auth',
    sub: `${brand} •••• ${r.last4}`,
    icon: 'card',
    badge: RAILS[r.rail]?.badge ?? 'bg-slate-900 text-white',
  };
}

// ------------------------------------------------------------------ lifecycle moves

/** Operator-facing reason a claim cannot move to `to` from where it stands; '' when the step is legal. */
export const transitionBlock = (r: { id: string; status: RefundStatus }, to: RefundStatus): string => {
  if (r.status === to) return `${r.id} already holds that state.`;
  if (canTransition(r.status, to)) return '';
  if (r.status === 'settled') return `${r.id} has settled to the ledger · a settled credit note cannot be reopened.`;
  if (r.status === 'rejected') return `${r.id} was rejected · reopening it raises a new claim.`;
  if (r.status === 'processing') return `${r.id} is a credit already in flight · stopping it posts a reversal, not a rejection.`;
  // The only step a drafted or reviewed claim may not take is skipping the payout itself.
  return `${r.id} has to go in flight before it can settle · a claim settles once the gateway clears the payout.`;
};

/** The one forward step a claim can take from where it stands, with the label that action carries; null once the
 *  claim is terminal. The detail dialog reads this so its primary button is always a legal move, never a fixed
 *  'settle' jump. */
export const nextStep = (r: { status: RefundStatus }): { status: RefundStatus; label: string } | null =>
  r.status === 'draft' || r.status === 'pending'
    ? { status: 'processing', label: 'Mark In Flight' }
    : r.status === 'processing'
    ? { status: 'settled', label: 'Approve & Release' }
    : null;

// ------------------------------------------------------------------ money math

/**
 * One calculation shared by the seeded ledger rows and the live wizard, so a
 * refund listed on the ledger always agrees with the same claim opened in the editor.
 */
export function computeMath(
  lines: RefundLine[],
  opts: { shipping: boolean; vip: boolean; deduction: number; creditOnly: boolean; orderShipping: number; couponRate: number }
) {
  const subtotal = lines.reduce((s, l) => s + l.unit * l.qty, 0);
  const tax = Math.round(subtotal * VAT_RATE);
  const shipping = opts.shipping ? opts.orderShipping : 0;
  const handling = opts.vip || lines.length === 0 ? 0 : HANDLING_FEE;
  const discount = Math.round(subtotal * opts.couponRate);
  const base = Math.max(0, subtotal + tax + shipping - handling - discount - opts.deduction);
  const creditBonus = opts.creditOnly ? Math.round(base * CREDIT_BONUS) : 0;
  return { subtotal, tax, shipping, handling, discount, creditBonus, total: base + creditBonus };
}

// ------------------------------------------------------------------ time helpers

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');

let orderCache: Order[] | null = null;
/** The Orders dataset is built once per session and shared by every refund row. */
export const allOrders = (): Order[] => (orderCache ??= initialOrders());

/** Console "today" is the newest captured order, so relative labels stay stable. */
export const BASE_TS = allOrders().reduce((m, o) => Math.max(m, o.ts), 0) + 3 * 3600000;

function labelOf(ms: number) {
  const d = new Date(ms);
  const h = d.getUTCHours();
  const time = `${String((h % 12) || 12).padStart(2, '0')}:${pad(d.getUTCMinutes())} ${h >= 12 ? 'PM' : 'AM'}`;
  const days = Math.floor((BASE_TS - ms) / 86400000);
  if (days <= 0) return `Today, ${time}`;
  if (days === 1) return `Yesterday, ${time}`;
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${time}`;
}

/** Public date-label wrapper: returns the human-readable 'Today/Yesterday, hh:mm AM/PM' string for ms. */
export const relDate = (ms: number) => labelOf(ms);

/** Whole calendar days between two ms timestamps (a minus b), floored at zero. */
export const daysBetween = (a: number, b: number) => Math.max(0, Math.round((a - b) / 86400000));

/** Deterministic VIP tier label ('VIP T1'/'VIP T2') or null, seeded from any key. */
export const tierFor = (key: string): string | null => {
  const s = seed(`${key}-tier`);
  if (s % 11 === 0) return 'VIP T2';
  if (s % 4 === 0) return 'VIP T1';
  return null;
};

const B62 = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const b62 = (n: number, len: number) => {
  let out = '';
  let v = n;
  for (let i = 0; i < len; i += 1) {
    out += B62[v % B62.length];
    v = Math.floor(v / B62.length) + 1;
  }
  return out;
};

/** Gateway authorization code string ('#XXXX_NNNNN') derived from a seed, for display only. */
export const authCodeFor = (s: number) => `#${b62(s, 4).toUpperCase()}_${10000 + (s % 89999)}`;

const binFor = (s: number, i: number) => `Bin ${'ABCD'[s % 4]}-${pad(1 + ((s >> (i * 2)) % 18))}`;

/** Only orders whose payment actually cleared can carry an RMA claim. */
export function capturedOrders(): Order[] {
  return allOrders().filter((o) => o.payment === 'paid' || o.payment === 'refunded');
}

/** Expands an order's lines into RefundLine defaults, seeding per-line reason, restock bin and shelf. */
export function orderLines(order: Order): RefundLine[] {
  const s = seed(order.id);
  return order.lines.map((l, i) => ({
    name: l.name,
    variant: l.variant,
    sku: l.sku,
    qty: l.qty,
    unit: l.unit,
    reason: pick(REASON_KEYS, s >> i),
    restock: pick(RESTOCK_OPTIONS, s >> (i + 3)),
    bin: binFor(s, i),
  }));
}

// ------------------------------------------------------------------ row factory

interface Ctx {
  id: string;
  rma: string;
  status: RefundStatus;
  reason: ReasonKey;
  dest: DestKey;
  keep: number;
  operator: string;
  s: number;
  ts: number;
}

const CARD_RAILS = Object.keys(RAILS).filter((k) => k !== 'koko' && k !== 'bank');
const WALLET_RAILS = ['apple', 'google'];

/**
 * The instrument an order was captured on. Keyed off the order id so the ledger
 * row, the wizard's rail card and the credit note all name the same card.
 */
export function cardContext(orderId: string, dest: DestKey = 'card') {
  const s = seed(`${orderId}-pay`);
  if (dest === 'credit') return { rail: 'visa', gateway: 'aethos', last4: String(1000 + (s % 9000)).slice(0, 4), brand: RAILS.visa.name };
  if (dest === 'bank') return { rail: 'bank', gateway: 'payhere', last4: String(1000 + (s % 9000)).slice(0, 4), brand: 'Commercial Bank LK' };
  const rail = pick(dest === 'wallet' ? WALLET_RAILS : CARD_RAILS, s >> 4);
  return { rail, gateway: RAILS[rail].gateway, last4: String(1000 + (s % 9000)).slice(0, 4), brand: RAILS[rail].name };
}

/** The order's original shipping cost in LKR, recomputed from the Orders pricing helper. */
export const shippingFor = (order: Order) => orderTotal(order.lines, order.carrier, order.coupon).shipping;

// Assembles a full Refund record from an order plus a per-claim context (keep = how many lines return).
function build(order: Order, c: Ctx): Refund {
  // keep clamps to the order's line count (min 1); the first line always inherits the claim's headline reason.
  const lines = orderLines(order)
    .slice(0, Math.max(1, Math.min(c.keep, order.lines.length)))
    .map((l, i) => ({ ...l, reason: i === 0 ? c.reason : l.reason }));
  const tier = c.id === '#REF-2024-8841' ? 'VIP T2' : tierFor(order.id);
  const ctx = cardContext(order.id, c.dest);
  const orderShipping = shippingFor(order);
  const math = computeMath(lines, {
    shipping: c.s % 2 === 0,
    vip: !!tier,
    deduction: c.status === 'settled' && c.s % 5 === 0 ? Math.round(lines[0].unit * 0.1) : 0,
    creditOnly: c.dest === 'credit',
    orderShipping,
    couponRate: order.coupon ? COUPON_RATE : 0,
  });
  return {
    id: c.id,
    rma: c.rma,
    orderId: order.id,
    orderNum: order.num,
    customer: order.customer,
    email: order.email,
    initials: order.initials,
    tone: order.avatarTone,
    tier,
    lines,
    reason: c.reason,
    evidence: REASONS[c.reason].evidence,
    evidenceTone: REASONS[c.reason].evidenceTone,
    dest: c.dest,
    rail: ctx.rail,
    gateway: ctx.gateway,
    last4: ctx.last4,
    authCode: authCodeFor(c.s),
    subtotal: math.subtotal,
    tax: math.tax,
    shipping: math.shipping,
    handling: math.handling,
    discount: math.discount,
    creditBonus: math.creditBonus,
    total: math.total,
    status: c.status,
    ts: c.ts,
    date: labelOf(c.ts),
    hub: pick(HUBS, c.s >> 6),
    orderTs: order.ts,
    captured: order.total,
    orderShipping,
    risk: +(0.02 + (c.s % 240) / 1000).toFixed(2),
    chargebacks: c.s % 17 === 0 ? 1 : 0,
    operator: c.operator,
    note: pick(NOTES, c.s >> 7),
  };
}

// ------------------------------------------------------------------ head rows (mock verbatim)

interface HeadSeed {
  id: string;
  rma: string;
  orderNum: string;
  reason: ReasonKey;
  status: RefundStatus;
  dest: DestKey;
  keep: number;
  operator: string;
}

const HEAD: HeadSeed[] = [
  { id: '#REF-2024-8841', rma: 'RMA-2025-0891-LK', orderNum: '#ORD-9824', reason: 'defective', status: 'pending', dest: 'card', keep: 2, operator: 'Sarah J.' },
  { id: '#REF-2024-8840', rma: 'RMA-2025-0890-LK', orderNum: '#ORD-9823', reason: 'preference', status: 'settled', dest: 'card', keep: 1, operator: 'Marcus George' },
  { id: '#REF-2024-8839', rma: 'RMA-2025-0887-LK', orderNum: '#ORD-9822', reason: 'transit', status: 'settled', dest: 'wallet', keep: 2, operator: 'Nuwan Perera' },
  { id: '#REF-2024-8838', rma: 'RMA-2025-0882-LK', orderNum: '#ORD-9821', reason: 'preference', status: 'settled', dest: 'credit', keep: 1, operator: 'Sarah J.' },
  { id: '#REF-2024-8837', rma: 'RMA-2025-0879-LK', orderNum: '#ORD-9820', reason: 'transit', status: 'processing', dest: 'card', keep: 2, operator: 'Marcus George' },
  { id: '#REF-2024-8836', rma: 'RMA-2025-0875-LK', orderNum: '#ORD-9819', reason: 'wrong', status: 'settled', dest: 'bank', keep: 1, operator: 'Sarah J.' },
  { id: '#REF-2024-8835', rma: 'RMA-2025-0870-LK', orderNum: '#ORD-9818', reason: 'window', status: 'settled', dest: 'card', keep: 1, operator: 'Marcus George' },
];

/** [status, count] plan that reproduces the mock pills: 8 / 5 / 121 / 8 across 142 claims. */
const BUCKETS: [RefundStatus, number][] = [
  ['pending', 7],
  ['processing', 4],
  ['settled', 116],
  ['rejected', 8],
];

const NOTES = [
  'Customer called the concierge line before the RMA window closed.',
  'Hub QC team logged the return against the original pick slip.',
  'Discretionary goodwill credit approved by the store director.',
  'Replacement unit dispatched; credit issued for the delayed leg.',
  'Return label redeemed at the Galle Fort boutique counter.',
];

/** Builds the seeded ledger: the fixed HEAD rows first, then BUCKETS' worth of generated claims newest-first. */
export function initialRefunds(): Refund[] {
  const orders = allOrders();
  // Map orders by their human order number so each head row can be looked up by orderNum.
  const byNum = new Map(orders.map((o) => [o.num, o]));

  const head = HEAD.map((h, i) => {
    const order = byNum.get(h.orderNum) ?? orders[i];
    return build(order, {
      id: h.id,
      rma: h.rma,
      status: h.status,
      reason: h.reason,
      dest: h.dest,
      keep: h.keep,
      operator: h.operator,
      s: seed(h.id),
      ts: order.ts + 3 * 3600000,
    });
  });

  const generated: Refund[] = [];
  let index = 0;
  BUCKETS.forEach(([status, count]) => {
    for (let i = 0; i < count; i += 1) {
      index += 1;
      const s = seed(`rma-${index}`);
      // Recent orders only: every claim has to fall inside the default 30-day window.
      const order = orders[s % 90];
      // Id/RMA numbers step down with index; dest is seed-picked (card doubled to weight it), keep is
      // line count 1..order length, and ts is clamped between the order capture and BASE_TS minus <=28d.
      generated.push(
        build(order, {
          id: `#REF-2024-${8834 - index}`,
          rma: `RMA-2025-${String(699 - index).padStart(4, '0')}-LK`,
          status,
          reason: pick(REASON_KEYS, s >> 2),
          dest: pick(['card', 'card', 'wallet', 'credit', 'bank'] as DestKey[], s >> 5),
          keep: 1 + (s % order.lines.length),
          operator: pick(['Marcus George', 'Sarah J.', 'Nuwan Perera'], s >> 8),
          s,
          ts: Math.max(order.ts + 3 * 3600000, BASE_TS - (1 + (s % 27)) * 86400000 - (s % 86400) * 1000),
        })
      );
    }
  });

  // Head rows stay pinned in mock order; history below reads newest first.
  return [...head, ...generated.sort((a, b) => b.ts - a.ts)];
}

// ------------------------------------------------------------------ detail helpers

/** One node of the claim's RMA activity timeline; tone drives the dot colour in the detail modal. */
export interface RefundEvent {
  at: string;
  title: string;
  sub: string;
  tone: 'navy' | 'emerald' | 'amber' | 'rose' | 'slate';
}

/** Synthesizes the activity timeline; each status branch stops at the node matching that settlement state. */
export function timelineFor(r: Refund): RefundEvent[] {
  // Formats claim ts plus an hour offset as a UTC label, so nodes step forward in fixed hourly gaps.
  const hhmm = (ms: number, add: number) => {
    const d = new Date(ms + add * 3600000);
    return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
  };
  const events: RefundEvent[] = [
    { at: hhmm(r.ts, 0), title: 'RMA claim opened', sub: `${r.operator} · ${r.rma} raised against ${r.orderNum}`, tone: 'navy' },
    { at: hhmm(r.ts, 2), title: 'Return window validated', sub: `${REASONS[r.reason].label} · ${r.evidence}`, tone: 'emerald' },
    { at: hhmm(r.ts, 26), title: 'Items received at hub', sub: `${r.hub} · ${r.lines.length} ${r.lines.length === 1 ? 'SKU' : 'SKUs'} inspected`, tone: 'slate' },
  ];
  if (r.status === 'rejected') {
    events.push({ at: hhmm(r.ts, 30), title: 'Claim rejected', sub: 'Outside the corporate return policy; customer notified.', tone: 'rose' });
    return events;
  }
  if (r.status === 'pending' || r.status === 'draft') {
    events.push({ at: hhmm(r.ts, 30), title: 'Awaiting dual approval', sub: `Credit of ${fmtLkr2(r.total)} queued for Super Admin release.`, tone: 'amber' });
    return events;
  }
  events.push({
    at: hhmm(r.ts, 31),
    title: r.dest === 'credit' ? 'Voucher issued to wallet' : 'Credit released to instrument',
    sub: `${fmtLkr2(r.total)} via ${destView(r).label} · auth ${r.authCode}`,
    tone: 'emerald',
  });
  if (r.status === 'processing') {
    events.push({ at: hhmm(r.ts, 32), title: 'Settlement in flight', sub: 'Payout batch pending the gateway confirmation webhook.', tone: 'amber' });
    return events;
  }
  events.push({ at: hhmm(r.ts, 33), title: 'Ledger settled', sub: `Reconciled against the ${r.gateway.toUpperCase()} payout report`, tone: 'navy' });
  return events;
}

/** Next sequential ids so a newly issued claim never collides with the ledger. */
export function nextRefundId(list: Refund[]) {
  const max = list.reduce((m, r) => Math.max(m, Number(r.id.slice(-4)) || 0), 8841);
  return `#REF-2024-${max + 1}`;
}

/** Next RMA number string ('RMA-2025-NNNN-LK'), one above the highest RMA currently on the ledger. */
export function nextRmaId(list: Refund[]) {
  const max = list.reduce((m, r) => Math.max(m, Number(r.rma.split('-')[2]) || 0), 891);
  return `RMA-2025-${String(max + 1).padStart(4, '0')}-LK`;
}
