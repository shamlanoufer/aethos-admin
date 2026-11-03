// Mock data module behind the Transactions ledger (Transactions.tsx), its only importer: seeded payment rows, the
// rail/gateway/status vocabulary the pills, filters and chips read, and the fee, FX, trace, webhook and drift helpers
// the detail drawer and the reconcile run compute with. Customers and order totals are borrowed from ordersData.ts.
// Nothing is fetched and nothing is random - every row derives from a digest of its own gateway id around a fixed Oct 2024 'now'.
import { Order, fmtInt, fmtLkr, initialOrders, pick, seed } from './ordersData';

// Re-exported so a screen can pull the money formatters from the ledger module alone.
export { fmtInt, fmtLkr };

/** Whole US dollars with thousands grouping, cents dropped by rounding; expects an already-converted figure. */
export const fmtUsd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

/** LKR -> USD at the same ledger rate the Orders screen reports. */
export const FX = 300;
/** LKR -> USD at the fixed rate above; the result keeps its decimals, so callers apply toFixed(2). */
export const usdOf = (lkr: number) => lkr / FX;

// ------------------------------------------------------------------ vocabulary

/** The six kinds of money movement a ledger row can represent; Tx.kind holds one of these. */
export type TxKind = 'capture' | 'preauth' | 'refund' | 'partial' | 'reversal' | 'dispute';
/** Gateway lifecycle states printed on the row; Tx.status holds one of these and buckets into the pills via StatusMeta.group. */
export type TxStatus = 'succeeded' | 'settled' | 'pending' | 'refunded' | 'reversed' | 'disputed' | 'failed';

/** Display bundle per kind: dir drives the sign and colour ('in' credits, 'out' debits, 'hold' parks funds with the gateway), prefix seeds the gateway id, icon is a name the table maps to a Lucide component. */
export interface KindMeta {
  label: string;
  dir: 'in' | 'out' | 'hold';
  prefix: string;
  tone: string;
  icon: 'down' | 'up' | 'lock' | 'flag';
  blurb: string;
}

/** One entry per kind; the prefix is the gateway id stem (tx_, dp_, re_, ds_) that hashOf() builds on. */
export const ENTRY_META: Record<TxKind, KindMeta> = {
  capture: { label: 'Payment Capture', dir: 'in', prefix: 'tx_', tone: 'text-[#094777]', icon: 'down', blurb: 'Card authorised and captured against the checkout session.' },
  preauth: { label: 'Pre-Authorization', dir: 'hold', prefix: 'dp_', tone: 'text-slate-700', icon: 'lock', blurb: 'Funds held pending fulfilment confirmation; releases automatically.' },
  refund: { label: 'Full Refund', dir: 'out', prefix: 're_', tone: 'text-rose-600', icon: 'up', blurb: 'Complete credit returned to the original payment instrument.' },
  partial: { label: 'Partial Refund', dir: 'out', prefix: 're_', tone: 'text-rose-600', icon: 'up', blurb: 'Partial credit settled against a subset of the ordered lines.' },
  reversal: { label: 'SKU Reversal & Refund', dir: 'out', prefix: 're_', tone: 'text-rose-600', icon: 'up', blurb: 'Inventory reversal written back to the hub pool alongside the credit.' },
  dispute: { label: 'Dispute Filed', dir: 'hold', prefix: 'ds_', tone: 'text-amber-600', icon: 'flag', blurb: 'Issuer chargeback opened; evidence window is running.' },
};

/** Rail card metadata: brand is the badge text (empty for wallets and local rails), details are the authorisation strings a generated row samples. */
export interface RailMeta {
  /** Short mark drawn inside the coloured badge; rails without one show their name in the row instead. */
  brand: string;
  name: string;
  /** Gateway code this rail settles through; see GATEWAYS. */
  gateway: string;
  badge: string;
  details: string[];
}

/** Rail key -> metadata. The keys are what Tx.rail stores and what the payment-rail filter compares against. */
export const RAILS: Record<string, RailMeta> = {
  visa: { brand: 'VISA', name: 'Visa', gateway: 'stripe', badge: 'bg-[#1a1f71] text-white', details: ['3DS Authenticated', 'Network tokenised', 'Recurring off-session'] },
  mc: { brand: 'MC', name: 'Mastercard', gateway: 'stripe', badge: 'bg-[#eb001b] text-white', details: ['3DS Authenticated', 'Auth Hold (7 Days)', 'Corporate card'] },
  amex: { brand: 'AMEX', name: 'American Express', gateway: 'adyen', badge: 'bg-[#2e77bb] text-white', details: ['3DS Authenticated', 'Amex Direct settlement'] },
  apple: { brand: '', name: 'Apple Pay', gateway: 'stripe', badge: 'bg-slate-900 text-white', details: ['Refund direct to card', 'Device-bound token'] },
  google: { brand: '', name: 'Google Pay', gateway: 'adyen', badge: 'bg-slate-100 text-slate-700', details: ['PAN passthrough', '3DS Exempt (low value)'] },
  koko: { brand: '', name: 'Koko BNPL', gateway: 'koko', badge: 'bg-[#f47b20] text-white', details: ['Instalment × 3', 'Merchant discounted'] },
  bank: { brand: '', name: 'Instant Bank Transfer', gateway: 'payhere', badge: 'bg-emerald-600 text-white', details: ['Direct Ledger Credit', 'Verified against NCOD registry'] },
};

/** Processors the ledger settles through; the drawer resolves a row's gateway code to the display name here, and the footer relay toast counts this list. */
export const GATEWAYS = [
  { code: 'stripe', name: 'Stripe Global' },
  { code: 'adyen', name: 'Adyen Omnichannel' },
  { code: 'koko', name: 'Koko BNPL' },
  { code: 'payhere', name: 'PayHere Local' },
];

/** Display bundle per status; group buckets the seven states into the four status pills. */
export interface StatusMeta {
  label: string;
  chip: string;
  dot: string;
  /** Pill bucket this status belongs to; one of the four groups PILL_GROUPS enumerates. */
  group: 'succeeded' | 'refunds' | 'pending' | 'failed';
}

/** Status key -> chip text and pill bucket. Filter rules compare against label text, not the key. */
export const TX_STATUS: Record<TxStatus, StatusMeta> = {
  succeeded: { label: 'Succeeded', chip: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500', group: 'succeeded' },
  settled: { label: 'Settled', chip: 'bg-sky-50 text-sky-700', dot: 'bg-sky-500', group: 'succeeded' },
  pending: { label: 'Pending Clearing', chip: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500', group: 'pending' },
  refunded: { label: 'Refunded', chip: 'bg-rose-50 text-rose-600', dot: 'bg-rose-500', group: 'refunds' },
  reversed: { label: 'Reversed', chip: 'bg-rose-50 text-rose-600', dot: 'bg-rose-500', group: 'refunds' },
  disputed: { label: 'Disputed', chip: 'bg-orange-50 text-orange-700', dot: 'bg-orange-500', group: 'failed' },
  failed: { label: 'Failed', chip: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400', group: 'failed' },
};

/** The five status pills above the table, in render order; a row matches a pill when its StatusMeta.group is in the pill's list. */
export const PILL_GROUPS: { key: string; label: string; groups: StatusMeta['group'][] }[] = [
  { key: 'all', label: 'All', groups: ['succeeded', 'refunds', 'pending', 'failed'] },
  { key: 'succeeded', label: 'Succeeded', groups: ['succeeded'] },
  { key: 'refunds', label: 'Refunds & Reversals', groups: ['refunds'] },
  { key: 'pending', label: 'Pending Clearing', groups: ['pending'] },
  { key: 'failed', label: 'Disputed / Failed', groups: ['failed'] },
];

/** Reconciled headline snapshot; operator actions move these by deltas. */
// gross and net are LKR in the millions (the KPI prints them with a 'M' suffix), csat and fulfilment are
// percentages, relay is webhook latency in ms, and autoSettle only gates copy - nothing auto-settles here.
export const LEDGER_SNAPSHOT = {
  gross: 148.65,
  net: 75.4,
  csat: 92,
  fulfilment: 98,
  relay: 9,
  autoSettle: true,
};

/** Column picker definition in render order. key is the stable id behind visibility state, the cell renderer's branch chain and export column order; label is what the header and the exported CSV print. */
export const COLUMNS: { key: string; label: string }[] = [
  { key: 'txn', label: 'Transaction ID & Hash' },
  { key: 'order', label: 'Order Ref' },
  { key: 'type', label: 'Type / Flow' },
  { key: 'rail', label: 'Payment Rail' },
  { key: 'customer', label: 'Customer' },
  { key: 'status', label: 'Status' },
  { key: 'amount', label: 'Amount' },
  { key: 'settled', label: 'Settlement' },
];

// ------------------------------------------------------------------ row shape

/** One ledger row as the table, drawer and exporters consume it. Money is whole LKR rupees, negative for outbound flows. */
export interface Tx {
  /** Row key; the seeds give it the same string as hash, so an id also identifies the gateway entry. */
  id: string;
  /** Gateway reference shown in the Transaction ID column, e.g. tx_3Pq9m0284xKs00189. */
  hash: string;
  kind: TxKind;
  status: TxStatus;
  /** RAILS key, not the display name. */
  rail: string;
  /** GATEWAYS code; captured from the rail at seed time, so a rail change never rewrites history. */
  gateway: string;
  last4: string;
  /** Authorisation caption, e.g. '3DS Authenticated' or 'Instalment x 3'. */
  detail: string;
  /** Display order ref (#ORD-9824) shown in the row and used by the order filter rule. */
  orderNum: string;
  /** ordersData id handed to the Orders screen when the ref is clicked. */
  orderId: string;
  customer: string;
  email: string;
  initials: string;
  /** Tailwind classes for the avatar circle, inherited from the linked order. */
  tone: string;
  /** Signed amount in whole LKR: captures and holds positive, refunds, partials and reversals negative. */
  amount: number;
  /** Event time in epoch ms (UTC); drives the period filter, the sort of generated rows and every stamp below. */
  ts: number;
  /** Pre-rendered ts in 'Oct 24, 2024 • 02:46:12 PM' form, so the row never reformats at render. */
  date: string;
  /** Settlement caption under the amount ('Settled Oct 24', 'Pending .. batch', 'Not settled ..'). */
  settled: string;
  /** Gateway payout batch id (bd_..); the reconcile run groups exceptions by this string. */
  batch: string;
  /** Free-text flow note ('Web checkout', 'Order cancelled by operator', ..) also sampled by the trace. */
  note: string;
}

// ------------------------------------------------------------------ stamp, id and batch-label composition

// Shared stamp vocabulary: the month abbreviations, the meridian split and zero-padding, read by stampOf(),
// batchOf() and hhmmss() below.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const AMPM = (h: number) => (h >= 12 ? 'PM' : 'AM');
const pad = (n: number) => String(n).padStart(2, '0');

/** Row stamp in 'Oct 24, 2024 • 02:46:12 PM' shape, read off UTC fields, so the mock never shifts with the operator's timezone. */
const stampOf = (ms: number) => {
  const d = new Date(ms);
  const h = d.getUTCHours();
  // 12-hour clock: UTC midnight prints as 12 AM, noon as 12 PM.
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()} • ${pad(h12)}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} ${AMPM(h)}`;
};

// 34-symbol alphabet (digits plus A-Z without I and O); ids read as base-62-ish but never use those two letters.
const B62 = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
// Deterministic encoder over the alphabet above: each character is the running value's remainder, then the value
// is divided back down (+1 so a zero remainder cannot stall the sequence), giving len pseudo-random characters.
const b62 = (n: number, len: number) => {
  let out = '';
  let v = n;
  for (let i = 0; i < len; i += 1) {
    out += B62[v % B62.length];
    v = Math.floor(v / B62.length) + 1;
  }
  return out;
};

/** Mock-shaped gateway id: tx_3Pq9m0284xKs00189 */
// Composition is prefix + 5 letters + 4 digits + 3 letters + 5 digits, with the digit groups also seeded off s,
// so the same seed always yields the same reference (it is the row id, so ids survive a reload).
const hashOf = (kind: TxKind, s: number) => {
  const meta = ENTRY_META[kind];
  return `${meta.prefix}${b62(s, 5)}${String(1000 + (s % 8999))}${b62(s >> 7, 3)}${String(10000 + ((s >> 11) % 89999))}`;
};

// Settlement caption for a row, keyed off status first and kind second: captures/holds read 'Settled',
// credit flows read 'Credited', and the month/day are sliced out of the seed rather than read off ts.
const batchOf = (kind: TxKind, status: TxStatus, s: number) => {
  if (status === 'pending') return `Pending · ${b62(s >> 3, 4)} batch`;
  if (status === 'failed') return 'Not settled · gateway decline';
  if (status === 'disputed') return 'Held by issuer';
  if (kind === 'capture' || kind === 'preauth') return `Settled ${MONTHS[(s >> 2) % 12]} ${10 + (s % 18)}`;
  return `Credited ${MONTHS[(s >> 4) % 12]} ${10 + (s % 18)}`;
};

// ------------------------------------------------------------------ head rows (mock verbatim)

/** Hand-authored row exactly as the reference table prints it; amount and customer are not authored but derived from the linked order. */
interface HeadSeed {
  hash: string;
  date: string;
  orderNum: string;
  kind: TxKind;
  rail: string;
  last4: string;
  detail: string;
  status: TxStatus;
  note: string;
  ms: number;
}

// Newest-session rows, pinned to the top of the ledger in receipt order (a reversal sits under the capture it
// reverses); ms is a real epoch value so the period filter and the sort treat them like generated rows.
const HEAD: HeadSeed[] = [
  { hash: 'tx_3Pq9m0284xKs00189', date: 'Oct 24, 2024 • 02:46:12 PM', orderNum: '#ORD-9824', kind: 'capture', rail: 'visa', last4: '4242', detail: '3DS Authenticated', status: 'succeeded', note: 'Web checkout · rush dispatch', ms: Date.UTC(2024, 9, 24, 14, 46, 12) },
  { hash: 're_7Kx1q9082vNa94012', date: 'Oct 24, 2024 • 03:15:40 PM', orderNum: '#ORD-9824', kind: 'reversal', rail: 'visa', last4: '4242', detail: 'Refund direct to card', status: 'refunded', note: 'Customer requested', ms: Date.UTC(2024, 9, 24, 15, 15, 40) },
  { hash: 'tx_9La2k8712mZa33901', date: 'Oct 24, 2024 • 01:12:44 PM', orderNum: '#ORD-9823', kind: 'capture', rail: 'mc', last4: '1094', detail: '3DS Authenticated', status: 'settled', note: 'Web checkout', ms: Date.UTC(2024, 9, 24, 13, 12, 44) },
  { hash: 'tx_4Nj8p2319sWq66520', date: 'Oct 24, 2024 • 11:31:02 AM', orderNum: '#ORD-9822', kind: 'capture', rail: 'apple', last4: '3001', detail: 'Amex •••• 3001', status: 'settled', note: 'Retail POS tap to pay', ms: Date.UTC(2024, 9, 24, 11, 31, 2) },
  { hash: 'tx_8Vb5c7721tYx44192', date: 'Oct 23, 2024 • 09:16:30 PM', orderNum: '#ORD-9821', kind: 'capture', rail: 'visa', last4: '9812', detail: '3DS Authenticated', status: 'settled', note: 'iOS app checkout', ms: Date.UTC(2024, 9, 23, 21, 16, 30) },
  { hash: 'dp_2Mm4x9901rPq11234', date: 'Oct 23, 2024 • 06:40:18 PM', orderNum: '#ORD-9820', kind: 'preauth', rail: 'mc', last4: '4421', detail: 'Auth Hold (7 Days)', status: 'pending', note: 'Awaiting capture window', ms: Date.UTC(2024, 9, 23, 18, 40, 18) },
  { hash: 're_5Tt3y8810uZx55321', date: 'Oct 23, 2024 • 03:22:15 PM', orderNum: '#ORD-9819', kind: 'refund', rail: 'visa', last4: '7712', detail: 'Direct Ledger Credit', status: 'refunded', note: 'Order cancelled by operator', ms: Date.UTC(2024, 9, 23, 15, 22, 15) },
  { hash: 'tx_1Qp6w4432vBc99812', date: 'Oct 23, 2024 • 12:06:55 PM', orderNum: '#ORD-9818', kind: 'capture', rail: 'visa', last4: '5531', detail: '3DS Authenticated', status: 'settled', note: 'Android app checkout', ms: Date.UTC(2024, 9, 23, 12, 6, 55) },
];

// ------------------------------------------------------------------ generated ledger seed

/** [status, kind, count] plan that reproduces the mock pill totals exactly. */
// 4,210 rows in total (plus the 8 pinned head rows = 4,218), spread over the status/kind pairs the ledger
// actually produces; succeeded rows exist because their batch has not landed yet.
const BUCKETS: [TxStatus, TxKind, number][] = [
  ['succeeded', 'capture', 2400],
  ['settled', 'capture', 1677],
  ['refunded', 'refund', 30],
  ['refunded', 'partial', 22],
  ['reversed', 'reversal', 35],
  ['pending', 'preauth', 20],
  ['pending', 'capture', 13],
  ['disputed', 'dispute', 7],
  ['failed', 'capture', 6],
];

// Flow captions sampled per row; traceFor() reads these for the 'Retail POS terminal' vs 'Storefront checkout' line.
const NOTES = [
  'Web checkout',
  'Web checkout · rush dispatch',
  'iOS app checkout',
  'Android app checkout',
  'Retail POS tap to pay',
  'Clienteling associate terminal',
  'Customer requested',
  'Awaiting capture window',
  'Order cancelled by operator',
  'Issuer flagged for review',
];

/** Row amount in whole signed LKR, derived from the linked order's total: captures/holds credit it, refunds and reversals debit it. */
// A partial credits 15-74% of the order, a reversal 40-99%; both are rounded to whole rupees, and the seed s
// picks the slice so the same row always yields the same figure.
const amountOf = (kind: TxKind, order: Order, s: number) => {
  const base = order.total;
  if (kind === 'capture') return base;
  if (kind === 'preauth') return base;
  if (kind === 'refund') return -base;
  if (kind === 'partial') return -Math.round((base * (15 + (s % 60))) / 100);
  if (kind === 'reversal') return -Math.round((base * (40 + (s % 60))) / 100);
  // The fallthrough (a dispute) debits the order's full total, the same sign the credit flows carry.
  return -base;
};

/** Full ledger for the screen: the 8 pinned head rows followed by the 4,210 generated ones, newest first. */
export function initialTx(): Tx[] {
  // Ledger rows are stamped from order rows, so customers, emails and amounts stay consistent with the Orders screen.
  const orders = initialOrders();
  // Order-ref lookup, so an authored row can borrow its customer from the order it names.
  const byNum = new Map(orders.map((o) => [o.num, o]));
  // Latest order ts stands in for 'now' in this offline mock; nothing here reads the wall clock.
  const newest = orders.reduce((m, o) => Math.max(m, o.ts), 0);

  // Authored rows first: the seed is taken from the pasted hash, so amount, batch and settlement caption
  // reproduce the same values on every reload even though only the reference columns were hand-written.
  const head: Tx[] = HEAD.map((h) => {
    // An authored ref resolves through the lookup above; one that matches no seeded order quietly borrows the
    // first order rather than failing.
    const order = byNum.get(h.orderNum) ?? orders[0];
    const s = seed(h.hash);
    return {
      id: h.hash,
      hash: h.hash,
      kind: h.kind,
      status: h.status,
      rail: h.rail,
      gateway: RAILS[h.rail].gateway,
      last4: h.last4,
      detail: h.detail,
      orderNum: order.num,
      orderId: order.id,
      customer: order.customer,
      email: order.email,
      initials: order.initials,
      tone: order.avatarTone,
      amount: amountOf(h.kind, order, s),
      ts: h.ms,
      date: h.date,
      settled: batchOf(h.kind, h.status, s),
      batch: `bd_${b62(s >> 5, 6)}`,
      note: h.note,
    };
  });

  // Bulk rows: every field is a different slice of one seed, so a row's hash, rail, order, amount and caption
  // are locked together and stable across reloads. index only guarantees unique seeds.
  const generated: Tx[] = [];
  let index = 0;
  BUCKETS.forEach(([status, kind, count]) => {
    for (let i = 0; i < count; i += 1) {
      index += 1;
      const key = `txn-${index}`;
      const s = seed(key);
      const order = orders[s % orders.length];
      const rail = pick(Object.keys(RAILS), s >> 3);
      const hash = hashOf(kind, s);
      // Rows land 1-28 days before the newest order, plus a sub-day offset in seconds, so the default
      // 'Last 30 Days' window covers the whole ledger and the table still reads newest first.
      const ageDays = 1 + (s % 28);
      const ts = newest - ageDays * 86400000 - (s % 86400) * 1000;
      // The generated reference doubles as the row id, so selection and export key off the gateway hash. The
      // masked card tail takes the first four digits of a seed-derived 4-5 digit band, while detail and note
      // sample the rail's authorisation strings and the caption list at further bit shifts of the same value.
      generated.push({
        id: hash,
        hash,
        kind,
        status,
        rail,
        gateway: RAILS[rail].gateway,
        last4: String(1000 + (s % 9000)).slice(0, 4),
        detail: pick(RAILS[rail].details, s >> 6),
        orderNum: order.num,
        orderId: order.id,
        customer: order.customer,
        email: order.email,
        initials: order.initials,
        tone: order.avatarTone,
        amount: amountOf(kind, order, s),
        ts,
        date: stampOf(ts),
        settled: batchOf(kind, status, s),
        batch: `bd_${b62(s >> 5, 6)}`,
        note: pick(NOTES, s >> 9),
      });
    }
  });

  // The current settlement session stays pinned in gateway-receipt order so a
  // reversal reads directly beneath the capture it reverses; history below is newest first.
  return [...head, ...generated.sort((a, b) => b.ts - a.ts)];
}

// ------------------------------------------------------------------ ledger trace (built lazily per row)

/** One step of the drawer's timeline; at is a UTC hh:mm:ss stamp offset from the row's own ts. */
export interface TraceEvent {
  at: string;
  title: string;
  sub: string;
  tone: 'navy' | 'emerald' | 'amber' | 'rose' | 'slate';
}

// Timeline stamps are minutes past the row's own ts, tagged UTC, so the trace reads as a gateway conversation
// that happened seconds after the movement rather than as a session log.
const hhmmss = (ms: number, offsetMin: number) => {
  const d = new Date(ms + offsetMin * 60000);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
};

/** Deterministic gateway conversation for a row, so the detail view never flickers. */
export function traceFor(tx: Tx): TraceEvent[] {
  const s = seed(tx.hash);
  const meta = ENTRY_META[tx.kind];
  // Every entry opens the same three-step authorisation conversation, one minute apart.
  const events: TraceEvent[] = [
    {
      at: hhmmss(tx.ts, 0),
      title: `${meta.label} initiated`,
      sub: `Console operator Marcus George · source ${tx.note.toLowerCase().includes('pos') ? 'Retail POS terminal' : 'Storefront checkout'}`,
      tone: 'navy',
    },
    {
      at: hhmmss(tx.ts, 1),
      title: `Payment intent created on ${tx.gateway.toUpperCase()}`,
      sub: `${RAILS[tx.rail].name} •••• ${tx.last4} · ${tx.detail}`,
      tone: 'slate',
    },
    {
      at: hhmmss(tx.ts, 2),
      title: '3-D Secure challenge resolved',
      sub: `Liability shifted to issuer · ACS latency ${8 + (s % 40)}ms`,
      tone: 'emerald',
    },
  ];

  // Terminal step per status: declines, disputes and uncleared rows stop after a single 4th event, so only
  // rows that reached the gateway's money movement get the capture and ledger-write pair below.
  if (tx.status === 'failed') {
    events.push({
      at: hhmmss(tx.ts, 3),
      title: 'Gateway decline · do_not_honor',
      sub: 'Issuer refused the capture. Retry scheduled on the next authorised window.',
      tone: 'rose',
    });
    return events;
  }
  if (tx.status === 'disputed') {
    events.push({
      at: hhmmss(tx.ts, 3),
      title: 'Chargeback opened by cardholder issuer',
      sub: `Case ${b62(s >> 4, 6)} · evidence due in ${10 + (s % 20)} days`,
      tone: 'amber',
    });
    return events;
  }
  if (tx.status === 'pending') {
    events.push({
      at: hhmmss(tx.ts, 3),
      title: 'Awaiting settlement batch',
      sub: `${tx.settled} · funds held in the gateway balance`,
      tone: 'amber',
    });
    return events;
  }

  // Money step, five minutes in: the cleared magnitude plus the gateway fee, both in whole LKR. The fee
  // repeats feeOf()'s 2.9% + LKR 35 blend inline instead of calling it.
  events.push({
    at: hhmmss(tx.ts, 4),
    title: meta.dir === 'out' ? 'Credit settled to instrument' : 'Funds captured',
    sub: `${fmtLkr(Math.abs(tx.amount))} cleared · gateway fee ${fmtLkr(Math.round(Math.abs(tx.amount) * 0.029 + 35))}`,
    tone: 'emerald',
  });
  // Closing step: names the payout batch the row belongs to, which is what the reconcile run then diffs.
  events.push({
    at: hhmmss(tx.ts, 6),
    title: 'Ledger entry written',
    sub: `Batch ${tx.batch} · reconciled against the ${tx.gateway.toUpperCase()} payout report`,
    tone: 'navy',
  });
  return events;
}

// ------------------------------------------------------------------ webhook relay log

/** One delivery attempt of the gateway's event to the console; at follows the trace stamps (UTC, minutes past ts). */
export interface WebhookAttempt {
  code: string;
  at: string;
  event: string;
  latency: number;
  ok: boolean;
}

/** Three relay deliveries for a row, spaced three minutes apart; the seed has its own '-wh' suffix so this log never mirrors the trace timings. */
export function webhooksFor(tx: Tx): WebhookAttempt[] {
  const s = seed(`${tx.hash}-wh`);
  // Only attempt 2 can fail, and it reads '503 Unavailable' whenever s % 3 is non-zero. ok is derived from the
  // code that gets printed rather than recomputed from s, so the drawer can never colour a '200 OK' line as a
  // failure or a '503' as a success.
  // Event names read as <gateway>.<kind>_<stage>, walking the three stages of a payout: intent, succeeded, payout.
  // Each attempt shifts the seed three bits further, so the three latency readings differ.
  return [0, 1, 2].map((i) => {
    const code = i === 0 ? '200 OK' : i === 1 ? (s % 3 === 0 ? '200 OK' : '503 Unavailable') : '200 OK';
    return {
      code,
      ok: code === '200 OK',
      at: hhmmss(tx.ts, i * 3 + 1),
      event: `${tx.gateway}.${tx.kind}_${i === 0 ? 'intent' : i === 1 ? 'succeeded' : 'payout'}`,
      latency: 6 + ((s >> (i * 3)) % 90),
    };
  });
}

// ------------------------------------------------------------------ money maths and reconciliation drift

/** Rows the reconciliation run can act on. */
// Per exception: expected is the booked magnitude in LKR, reported is what the gateway's payout report shows
// (nothing on a decline, otherwise the same figure short by 1-9 LKR of rounding drift), plus the reason caption.
export function driftFor(tx: Tx) {
  const s = seed(`${tx.hash}-d`);
  // The reason caption is picked by status, so a pending row reads plain rounding drift.
  return {
    expected: Math.abs(tx.amount),
    reported: tx.status === 'failed' ? 0 : Math.abs(tx.amount) - (1 + (s % 9)),
    reason: tx.status === 'failed' ? 'Gateway decline never reached the ledger' : tx.status === 'disputed' ? 'Issuer hold not reflected in the payout report' : 'Rounding drift under 10 LKR',
  };
}

/** Stripe-style blended fee: 2.9% + LKR 35 per successful movement. */
// Returns whole LKR rupees (rounded), charged on the magnitude, so a refund's fee reads positive.
export const feeOf = (amount: number) => Math.round(Math.abs(amount) * 0.029 + 35);

/** Amount after the blended fee, in the same signed LKR unit as the input. */
export const netOf = (amount: number) => {
  const fee = feeOf(amount);
  // Debits shrink towards zero rather than flipping sign, so a credit stays a credit.
  return amount < 0 ? -(Math.abs(amount) - fee) : Math.abs(amount) - fee;
};

/** Settlement batch label: the T+5 payout date ('Oct 29') in the same Month Day form the seed captions use. */
export const batchLabel = (ms: number) => {
  // Five days after the movement - the payout window the mock quotes - read off UTC.
  const d = new Date(ms + 5 * 86400000);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
};
