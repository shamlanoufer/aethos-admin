// Mock data + domain model behind the Orders & Fulfillment screen (Orders.tsx). There is no
// backend: every order is generated here from fixed seeds so the UI stays stable across renders.
// Exposes the order/payment status types, the finite-state transition table, carrier and status
// metadata, formatting helpers, and initialOrders() which seeds ~3,842 deterministic order rows.
import smartWatch from '../assets/images/product_smart_watch_1792472406675.jpg';
import toteBag from '../assets/images/prod_tote_bag.png';
import woolCoat from '../assets/images/product_wool_overcoat_1792472408307.jpg';
import perfume from '../assets/images/product_perfume_bottle_1792472406969.jpg';
import matcha from '../assets/images/product_matcha_jar_1792472407247.jpg';
import flask from '../assets/images/product_thermal_flask_1792472407419.jpg';
import satchel from '../assets/images/prod_satchel_bag.png';
import pouch from '../assets/images/prod_crossbody_pouch.png';
import weekender from '../assets/images/prod_weekender_bag.png';

// ------------------------------------------------------------------ domain types and status metadata

/** Lifecycle status of an order; drives the finite-state transition table below. */
export type OrderStatus =
  | 'draft'
  | 'pending'
  | 'unfulfilled'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'on-hold'
  | 'cancelled'
  | 'refunded';

/** Payment capture state, tracked independently of fulfillment status. */
export type PaymentStatus = 'paid' | 'pending' | 'refunded' | 'failed';

/** Display label + Tailwind chip/dot classes for each fulfillment status. */
export const STATUS_META: Record<OrderStatus, { label: string; chip: string; dot: string }> = {
  draft: { label: 'Draft', chip: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  pending: { label: 'Pending', chip: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500' },
  unfulfilled: { label: 'Unfulfilled', chip: 'bg-orange-50 text-orange-700', dot: 'bg-orange-500' },
  processing: { label: 'Processing', chip: 'bg-[#094777]/8 text-[#094777]', dot: 'bg-[#094777]' },
  shipped: { label: 'Shipped', chip: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  delivered: { label: 'Delivered', chip: 'bg-teal-50 text-teal-700', dot: 'bg-teal-500' },
  'on-hold': { label: 'On Hold', chip: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500' },
  cancelled: { label: 'Cancelled', chip: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  refunded: { label: 'Refunded', chip: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500' },
};

/** Display label + Tailwind chip/dot classes for each payment status. */
export const PAYMENT_META: Record<PaymentStatus, { label: string; chip: string; dot: string }> = {
  paid: { label: 'Paid', chip: 'text-emerald-700', dot: 'bg-emerald-500' },
  pending: { label: 'Pending', chip: 'text-slate-500', dot: 'bg-slate-400' },
  refunded: { label: 'Refunded', chip: 'text-rose-600', dot: 'bg-rose-500' },
  failed: { label: 'Failed', chip: 'text-rose-600', dot: 'bg-rose-500' },
};

// ---------------------------------------------------------------- state machine

/** What an operator must supply before a transition may be committed. */
export type TransitionReq = 'none' | 'carrier' | 'note' | 'restock';

/** Every fulfillment status in lifecycle order; used by the 'All' filter pill. */
export const FSM_STATES: OrderStatus[] = [
  'draft',
  'pending',
  'unfulfilled',
  'processing',
  'shipped',
  'delivered',
  'on-hold',
  'cancelled',
  'refunded',
];

/** Adjacency map: the legal target states reachable in one step from each status. */
export const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  draft: ['pending', 'unfulfilled', 'cancelled'],
  pending: ['unfulfilled', 'processing', 'on-hold', 'cancelled'],
  unfulfilled: ['processing', 'on-hold', 'cancelled'],
  processing: ['shipped', 'on-hold', 'cancelled'],
  shipped: ['delivered', 'refunded'],
  delivered: ['refunded'],
  'on-hold': ['processing', 'cancelled'],
  cancelled: ['refunded'],
  refunded: [],
};

/** True when from -> to is a single legal step in the transition table. */
export const canTransition = (from: OrderStatus, to: OrderStatus) => ALLOWED_TRANSITIONS[from].includes(to);

/** What the operator must supply before the transition may be committed. */
export const TARGET_META: Record<OrderStatus, { blurb: string; badge: string; badgeTone: string; req: TransitionReq }> = {
  draft: { blurb: 'Reopens the checkout draft for editing', badge: 'Allowed', badgeTone: 'slate', req: 'none' },
  pending: { blurb: 'Awaits payment capture verification', badge: 'Allowed', badgeTone: 'slate', req: 'none' },
  unfulfilled: { blurb: 'Payment cleared; stock not yet allocated', badge: 'Allowed', badgeTone: 'slate', req: 'none' },
  processing: { blurb: 'Releases the pick list to the fulfilment floor', badge: 'Allowed', badgeTone: 'slate', req: 'none' },
  shipped: { blurb: 'Demands carrier code & dispatch tracking number', badge: 'Allowed', badgeTone: 'slate', req: 'carrier' },
  delivered: { blurb: 'Confirms proof-of-delivery at the destination hub', badge: 'Final', badgeTone: 'slate', req: 'note' },
  'on-hold': { blurb: 'Requires mandatory operator justification note', badge: 'Allowed', badgeTone: 'slate', req: 'note' },
  cancelled: { blurb: 'Triggers automated SKU restock & refund sequence', badge: 'Restock', badgeTone: 'rose', req: 'restock' },
  refunded: { blurb: 'Settles the credit note against the captured auth', badge: 'Settle', badgeTone: 'rose', req: 'note' },
};

/** Mirrors the mock's short "disallowed jumps" readout per source state. */
export const DISALLOWED_HINTS: Record<OrderStatus, string[]> = {
  draft: ['Shipped', 'Delivered', 'Refunded'],
  pending: ['Shipped', 'Delivered', 'Refunded'],
  unfulfilled: ['Shipped', 'Delivered', 'Refunded'],
  processing: ['Delivered', 'Pending', 'Draft'],
  shipped: ['Processing', 'Unfulfilled', 'Draft'],
  delivered: ['Processing', 'Shipped', 'Draft'],
  'on-hold': ['Shipped', 'Delivered', 'Draft'],
  cancelled: ['Processing', 'Shipped', 'Draft'],
  refunded: ['Processing', 'Shipped', 'Draft'],
};

/** Shipping carriers. rate is the flat LKR shipping charge folded into every order total. */
export const CARRIERS = [
  { code: 'DHL', name: 'DHL Express (Global Priority)', prefix: 'DHL', rate: 2450 },
  { code: 'FDX', name: 'FedEx International Priority', prefix: 'FDX', rate: 3180 },
  { code: 'UPS', name: 'UPS Worldwide Saver', prefix: '1Z', rate: 2890 },
  { code: 'ARX', name: 'Aramex Premium OCS', prefix: 'ARX', rate: 1760 },
  { code: 'BLD', name: 'Blue Dart JetXpress', prefix: 'BDT', rate: 980 },
];

// ---------------------------------------------------------------- rows

/** A single product line; unit is the LKR price before quantity. */
export interface OrderLine {
  name: string;
  variant: string;
  sku: string;
  qty: number;
  unit: number;
  img: string;
}

/** A staff-only internal note attached to an order (never shown to the customer). */
export interface OrderNote {
  id: string;
  author: string;
  role: string;
  initials: string;
  time: string;
  body: string;
}

/** One immutable ledger event rendered in the OrderDetail audit trail; tone picks its dot colour. */
export interface AuditEvent {
  id: string;
  title: string;
  actor: string;
  time: string;
  tone: 'navy' | 'slate' | 'emerald' | 'rose';
}

/** Full order record consumed by Orders.tsx. Money fields (total, line.unit) are in LKR; ts is a UTC millisecond stamp. */
export interface Order {
  id: string;
  num: string;
  customer: string;
  email: string;
  initials: string;
  avatarTone: string;
  date: string;
  ts: number;
  coupon: boolean;
  status: OrderStatus;
  payment: PaymentStatus;
  items: number;
  total: number;
  rush: boolean;
  channel: string;
  placed: string;
  carrier: string;
  tracking: string;
  hub: string;
  lines: OrderLine[];
  notes: OrderNote[];
  audit: AuditEvent[];
}

// ------------------------------------------------------------------ catalog and generation inputs

// Fixed product pool; generated orders draw SKUs/quantities from here via seed(), so unit prices are LKR.
const CATALOG: Omit<OrderLine, 'qty'>[] = [
  { name: 'Apex Fit Pro Smartwatch', variant: 'Tan Leather · 42mm Case · Rose Gold Accent', sku: 'AET-WT-002', unit: 28900, img: smartWatch },
  { name: 'Aura Minimalist Calfskin Tote', variant: 'Terracotta Earth Tone · Handcrafted stitch', sku: 'AET-HB-042', unit: 73000, img: toteBag },
  { name: 'Merino Wool Trench', variant: 'Oatmeal / Medium · Water repellent finish', sku: 'AET-CL-104', unit: 96500, img: woolCoat },
  { name: 'Aura Eau de Parfum', variant: 'Amber & Vetiver · 50ml Atomiser', sku: 'EDP-AMB-50', unit: 18900, img: perfume },
  { name: 'Ceremonial Uji Matcha 250g', variant: 'Grade A Tin · First Harvest', sku: 'MP-CER-250', unit: 6400, img: matcha },
  { name: 'Thermal Flask 1000ml', variant: 'Matte Graphite · Vacuum sealed', sku: 'TF-1000-BLK', unit: 9250, img: flask },
  { name: 'Saffiano Structured Satchel', variant: 'Cognac Tan · Foiled monogram', sku: 'AET-HB-018', unit: 64000, img: satchel },
  { name: 'Nappa Crossbody Mini Pouch', variant: 'Black · Grain leather', sku: 'AET-HB-077', unit: 41000, img: pouch },
  { name: 'Artisan Canvas Weekender', variant: 'Sand / Olive · Leather trim', sku: 'AET-HB-005', unit: 58000, img: weekender },
];

/** Fulfilment hubs an order can be allocated from. */
export const HUBS = ['Colombo Central', 'Galle Fort Depot', 'Kandy Hillcrest Annex', 'Negombo Port Freight City'];

// Seed pools for synthesised customer names, email domains and avatar colour classes.
const FIRST = ['Marcus', 'Elena', 'David', 'Sophia', 'Arthur', 'Chloe', 'Jin-Woo', 'Priya', 'Omar', 'Ingrid', 'Rafael', 'Aisha', 'Lucas', 'Mei', 'Tobias', 'Zara'];
const LAST = ['Sterling', 'Rostova', 'Vance', 'Al-Mansoor', 'Pendelton', 'Dupont', 'Park', 'Nair', 'Haddad', 'Larsen', 'Moreno', 'Bello', 'Bianchi', 'Tan', 'Kruger', 'Iqbal'];
const DOMAINS = ['luxury.io', 'designworks.co', 'techcorp.lk', 'globaltrade.ae', 'heritage.uk', 'atelier-paris.fr', 'seoul-crafts.kr', 'northwind.co'];
const AVATAR_TONES = [
  'bg-[#094777]/10 text-[#094777]',
  'bg-orange-100 text-orange-700',
  'bg-indigo-100 text-indigo-700',
  'bg-rose-100 text-rose-700',
  'bg-emerald-100 text-emerald-700',
];

// ------------------------------------------------------------------ formatting and seeding helpers

/** Integer with en-US thousands separators and no currency symbol. */
export const fmtInt = (n: number) => n.toLocaleString('en-US');
/** Money in LKR, rounded and prefixed with 'LKR '. */
export const fmtLkr = (n: number) => `LKR ${Math.round(n).toLocaleString('en-US')}`;
/** Money in USD, rounded and prefixed with '$'. */
export const fmtUsd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

/** Deterministic 32-bit hash so generated rows stay stable across renders. */
export const seed = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
};

/** Stable element of arr chosen by n (n % length), used to pick deterministically from seed values. */
export const pick = <T,>(arr: T[], n: number) => arr[n % arr.length];

/** LKR totals for a line list: subtotal, carrier shipping, 8% VAT, coupon discount and final total. */
export const orderTotal = (lines: OrderLine[], carrierCode: string, coupon: boolean) => {
  const subtotal = lines.reduce((sum, l) => sum + l.unit * l.qty, 0);
  const shipping = (CARRIERS.find((c) => c.code === carrierCode) ?? CARRIERS[0]).rate;
  // VAT is a flat 8%; the SUMMER20 coupon discounts 10% of the subtotal.
  const tax = Math.round(subtotal * 0.08);
  const discount = coupon ? Math.round(subtotal * 0.1) : 0;
  return { subtotal, shipping, tax, discount, total: subtotal + shipping + tax - discount };
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Lays orders out newest-first: each index steps ~7 hours back from a fixed anchor, with a small
// per-index jitter, so seeded timestamps never drift between renders.
const stampFor = (index: number) => {
  const base = Date.UTC(2024, 9, 24, 14, 45);
  const ms = base - index * 3_600_000 * 7 - (index % 11) * 540_000;
  const d = new Date(ms);
  const h12 = d.getUTCHours() % 12 || 12;
  const ampm = d.getUTCHours() >= 12 ? 'PM' : 'AM';
  return {
    ms,
    label: `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${d.getUTCFullYear()}, ${String(h12).padStart(2, '0')}:${String(
      d.getUTCMinutes()
    ).padStart(2, '0')} ${ampm}`,
  };
};

/** 'Mon D, HH:MM UTC' label for a millisecond timestamp (used across audit trails and the placed stamp). */
export const utcStamp = (ms: number) => {
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
};

// Draws SKUs + quantities from the seed so the same order key always yields identical lines.
// `count` is the total item quantity, spread across up to CATALOG.length products.
const linesFor = (orderKey: string, count: number): OrderLine[] => {
  const s = seed(orderKey);
  const out: OrderLine[] = [];
  let left = Math.max(1, count);
  let i = 0;
  while (left > 0 && i < CATALOG.length) {
    const qty = Math.min(left, 1 + ((s >> (i % 8)) % 2));
    out.push({ ...CATALOG[(s + i * 3) % CATALOG.length], qty });
    left -= qty;
    i += 1;
  }
  if (out.length === 0) out.push({ ...CATALOG[0], qty: Math.max(1, count) });
  return out;
};

// Returns 1-3 canned internal notes, chosen deterministically by the seed's modulo.
const notesFor = (orderKey: string, customer: string): OrderNote[] => {
  const s = seed(orderKey);
  const pool: OrderNote[] = [
    {
      id: `${orderKey}-n1`,
      author: 'Marcus George',
      role: 'Lead Admin',
      initials: 'MG',
      time: 'Today at 14:45 UTC',
      body: `Verified stock availability at ${pick(HUBS, s)}. Order prioritized for express packaging.`,
    },
    {
      id: `${orderKey}-n2`,
      author: 'Sarah J.',
      role: 'Super Admin',
      initials: 'SJ',
      time: 'Today at 15:10 UTC',
      body: `${customer} phoned regarding gift wrap request; packaging slip tagged with red ribbon and personalized note card.`,
    },
    {
      id: `${orderKey}-n3`,
      author: 'Nuwan Perera',
      role: 'Fulfilment Supervisor',
      initials: 'NP',
      time: 'Today at 16:02 UTC',
      body: 'Bin pull completed and QC photo evidence uploaded to the consignment folder.',
    },
  ];
  return s % 3 === 0 ? pool.slice(0, 2) : s % 3 === 1 ? pool.slice(0, 3) : pool.slice(0, 1);
};

// Builds the immutable ledger trail: pre-fulfilment states keep only 'Order Placed', processing/on-hold
// add the promotion + reservation events, and shipped-or-later prepend the tracking-attached event.
const auditFor = (o: Omit<Order, 'audit' | 'notes' | 'lines'>): AuditEvent[] => {
  const s = seed(o.id);
  const placed = [
    {
      id: `${o.id}-a4`,
      title: 'Order Placed & Payment Captured',
      actor: `Customer (${o.customer} via ${fmtUsd(Math.round(o.total / 260))} · Auth #tx_${98000 + (s % 900)})`,
      time: o.placed,
      tone: 'emerald' as const,
    },
  ];
  const reserved = {
    id: `${o.id}-a3`,
    title: 'Inventory Reserved',
    actor: `System Gateway · ${o.items} SKUs allocated from ${o.hub} stock matrix`,
    time: utcStamp(s % 2 ? Date.UTC(2025, 4, 22, 14, 33) : Date.UTC(2025, 4, 21, 10, 12)),
    tone: 'slate' as const,
  };
  const promoted = {
    id: `${o.id}-a2`,
    title: 'Status Changed: Pending → Processing',
    actor: 'Marcus George (Admin Operator via Console)',
    time: utcStamp(s % 2 ? Date.UTC(2025, 4, 22, 14, 40) : Date.UTC(2025, 4, 21, 11, 26)),
    tone: 'slate' as const,
  };
  const tracking = {
    id: `${o.id}-a1`,
    title: `Tracking Number Attached (${o.tracking})`,
    actor: 'Fulfillment Bot #04 · Automated webhook integration',
    time: utcStamp(s % 2 ? Date.UTC(2025, 4, 22, 15, 12) : Date.UTC(2025, 4, 21, 16, 48)),
    tone: 'navy' as const,
  };
  if (o.status === 'unfulfilled' || o.status === 'pending' || o.status === 'draft') return placed;
  if (o.status === 'processing' || o.status === 'on-hold') return [promoted, reserved, ...placed];
  return [tracking, promoted, reserved, ...placed];
};

// ------------------------------------------------------------------ seeded order rows

// Seven hand-written orders shown first, each with fixed status/carrier/tracking; total, ts and lines are filled in below.
const HEAD: Omit<Order, 'audit' | 'notes' | 'lines' | 'ts' | 'coupon'>[] = [
  { id: 'o-9824', num: '#ORD-9824', customer: 'Marcus Sterling', email: 'marcus.s@luxury.io', initials: 'MS', avatarTone: AVATAR_TONES[0], date: 'Oct 24, 2024, 02:45 PM', status: 'processing', payment: 'paid', items: 3, total: 0, rush: true, channel: 'Web App v2.4', placed: 'May 22, 14:32 UTC', carrier: 'DHL', tracking: 'DHL-9842-8192-US', hub: 'Colombo Central' },
  { id: 'o-9823', num: '#ORD-9823', customer: 'Elena Rostova', email: 'elena.rostova@designworks.co', initials: 'ER', avatarTone: AVATAR_TONES[1], date: 'Oct 24, 2024, 01:12 PM', status: 'unfulfilled', payment: 'paid', items: 1, total: 0, rush: false, channel: 'Web App v2.4', placed: 'May 22, 11:05 UTC', carrier: 'UPS', tracking: '1Z99AA1012345678', hub: 'Colombo Central' },
  { id: 'o-9822', num: '#ORD-9822', customer: 'David K. Vance', email: 'david.vance@techcorp.lk', initials: 'DV', avatarTone: AVATAR_TONES[2], date: 'Oct 24, 2024, 11:30 AM', status: 'shipped', payment: 'paid', items: 4, total: 0, rush: false, channel: 'Retail POS · Lotus', placed: 'May 21, 09:18 UTC', carrier: 'FDX', tracking: 'FDX-7741-2280-LK', hub: 'Galle Fort Depot' },
  { id: 'o-9821', num: '#ORD-9821', customer: 'Sophia Al-Mansoor', email: 'sophia.m@globaltrade.ae', initials: 'SA', avatarTone: AVATAR_TONES[3], date: 'Oct 23, 2024, 09:15 PM', status: 'delivered', payment: 'paid', items: 2, total: 0, rush: false, channel: 'iOS App', placed: 'May 20, 18:44 UTC', carrier: 'ARX', tracking: 'ARX-3320-9917-AE', hub: 'Colombo Central' },
  { id: 'o-9820', num: '#ORD-9820', customer: 'Arthur Pendelton', email: 'arthur.p@heritage.uk', initials: 'AP', avatarTone: AVATAR_TONES[1], date: 'Oct 23, 2024, 06:40 PM', status: 'on-hold', payment: 'pending', items: 2, total: 0, rush: true, channel: 'Web App v2.4', placed: 'May 20, 13:27 UTC', carrier: 'DHL', tracking: 'DHL-5518-4407-UK', hub: 'Kandy Hillcrest Annex' },
  { id: 'o-9819', num: '#ORD-9819', customer: 'Chloe Dupont', email: 'c.dupont@atelier-paris.fr', initials: 'CD', avatarTone: AVATAR_TONES[3], date: 'Oct 23, 2024, 03:20 PM', status: 'cancelled', payment: 'refunded', items: 1, total: 0, rush: false, channel: 'Web App v2.4', placed: 'May 19, 20:11 UTC', carrier: 'BLD', tracking: 'BDT-1102-7788-FR', hub: 'Colombo Central' },
  { id: 'o-9818', num: '#ORD-9818', customer: 'Jin-Woo Park', email: 'park.jw@seoul-crafts.kr', initials: 'JP', avatarTone: AVATAR_TONES[0], date: 'Oct 23, 2024, 12:05 PM', status: 'shipped', payment: 'paid', items: 5, total: 0, rush: false, channel: 'Android App', placed: 'May 19, 07:52 UTC', carrier: 'UPS', tracking: '1Z88YV2094017733', hub: 'Negombo Port Freight City' },
];

// Explicit line items for specific orders; every other order generates its lines from CATALOG instead.
const HEAD_LINES: Record<string, OrderLine[]> = {
  'o-9824': [
    { ...CATALOG[0], qty: 1 },
    { ...CATALOG[1], qty: 1 },
    { ...CATALOG[2], qty: 1 },
  ],
};

/** Bucket plan that reproduces the mock pill counts: 142 / 86 / 3,210 / 18 / 386 across 3,842 orders. */
const BUCKETS: [OrderStatus, number][] = [
  ['unfulfilled', 141],
  ['processing', 85],
  ['shipped', 2898],
  ['delivered', 309],
  ['on-hold', 17],
  ['cancelled', 85],
  ['refunded', 300],
];

// Derives a plausible payment status from the fulfillment status when generating rows.
const paymentFor = (status: OrderStatus): PaymentStatus => {
  if (status === 'refunded' || status === 'cancelled') return 'refunded';
  if (status === 'on-hold' || status === 'pending' || status === 'draft') return 'pending';
  return 'paid';
};

/** Seeds the full order list: the fixed HEAD rows first, then deterministically generated rows that fill BUCKETS to ~3,842 orders. */
export function initialOrders(): Order[] {
  // Hand-written rows: total + ts are derived from their lines, notes/audit are generated from the id seed.
  const head = HEAD.map((o, i) => {
    const lines = HEAD_LINES[o.id] ?? linesFor(o.id, o.items);
    const coupon = o.id === 'o-9824';
    const { total } = orderTotal(lines, o.carrier, coupon);
    const full = { ...o, total, ts: stampFor(i).ms, coupon };
    return { ...full, lines, notes: notesFor(o.id, o.customer), audit: auditFor(full) };
  });

  // Then expand BUCKETS: `index` is the running position, driving both the seed and the descending #ORD- numbering.
  const generated: Order[] = [];
  let index = HEAD.length;
  BUCKETS.forEach(([status, count]) => {
    for (let i = 0; i < count; i += 1) {
      const key = `gen-${index}`;
      const s = seed(key);
      const items = 1 + (s % 5);
      const lines = linesFor(key, items);
      const carrier = pick(CARRIERS, s).code;
      const coupon = s % 4 === 0;
      const { total } = orderTotal(lines, carrier, coupon);
      const first = pick(FIRST, s >> 2);
      const last = pick(LAST, s >> 5);
      const stamp = stampFor(index);
      const row = {
        id: key,
        num: `#ORD-${9817 - index}`,
        customer: `${first} ${last}`,
        email: `${first.toLowerCase()}.${last.toLowerCase().replace(/[^a-z]/g, '')}@${pick(DOMAINS, s)}`,
        initials: `${first[0]}${last[0]}`,
        avatarTone: pick(AVATAR_TONES, s >> 7),
        date: stamp.label,
        ts: stamp.ms,
        coupon,
        status,
        payment: paymentFor(status),
        items: lines.reduce((sum, l) => sum + l.qty, 0),
        total,
        rush: s % 23 === 0,
        channel: pick(['Web App v2.4', 'iOS App', 'Android App', 'Retail POS · One Galle Face', 'Clienteling Associate'], s >> 3),
        placed: utcStamp(stamp.ms),
        carrier,
        tracking: `${(CARRIERS.find((c) => c.code === carrier) ?? CARRIERS[0]).prefix}-${1000 + (s % 8999)}-${2000 + (s % 7999)}-LK`,
        hub: pick(HUBS, s >> 9),
        lines,
        notes: notesFor(key, `${first} ${last}`),
        audit: [],
      };
      generated.push({ ...row, audit: auditFor(row) });
      index += 1;
    }
  });

  return [...head, ...generated];
}

// ------------------------------------------------------------------ dashboard snapshot and delivery constants

/** Headline "today" snapshot — mutated by the deltas the operator signs. */
export const TODAY_SNAPSHOT = { orders: 348, awaiting: 24, rush: 4, pendingPayment: 24, gross: 1842500, captureRate: '98.2%' };

/** Statuses counted as "awaiting fulfillment"; transitions across this set move the awaiting KPI. */
export const AWAITING: OrderStatus[] = ['unfulfilled', 'processing', 'on-hold'];

/** Quick-filter pills above the table; each maps one label to a set of statuses (some are merged). */
export const PILL_GROUPS: { key: string; label: string; statuses: OrderStatus[] }[] = [
  { key: 'all', label: 'All', statuses: FSM_STATES },
  { key: 'unfulfilled', label: 'Unfulfilled', statuses: ['unfulfilled'] },
  { key: 'processing', label: 'Processing', statuses: ['processing'] },
  { key: 'shipped', label: 'Shipped', statuses: ['shipped', 'delivered'] },
  { key: 'on-hold', label: 'On Hold', statuses: ['on-hold'] },
  { key: 'refunded', label: 'Refunded', statuses: ['refunded', 'cancelled'] },
];

/** Four-stage delivery progress track shown on the OrderDetail right rail. */
export const DELIVERY_STEPS = ['Placed', 'Processing', 'In Transit', 'Delivered'] as const;

/** Index into DELIVERY_STEPS (0-3) for a status; refunded counts as fully delivered. */
export const stepIndexFor = (status: OrderStatus) => {
  if (status === 'delivered' || status === 'refunded') return 3;
  if (status === 'shipped') return 2;
  if (status === 'processing' || status === 'on-hold') return 1;
  return 0;
};

/** Origin / hub / destination legs rendered under the route map. */
export const ROUTE = [
  { leg: 'Origin', place: 'Colombo Central' },
  { leg: 'Hub', place: 'Cincinnati (CVG)' },
  { leg: 'Final', place: 'Oregon' },
];

/** 8-hex-character short digest of a string, derived from seed(); a stable pseudo-fingerprint. */
export const digest = (s: string) => seed(s).toString(16).slice(0, 8).padStart(8, '0');
