// Notifications & Inquiries mock data: the single source behind the GROWTH > Notifications & Inquiries screen.
// Notifications.tsx reads every export here; there is no backend, so the queue and the dispatch log are seeded
// once into local state and every write (resolve, escalate, retry, reply) is mocked in the component.
// Rows 1-4 of the inquiry queue and 1-5 of the dispatch log are hand-written to match the supplied mock exactly;
// the remainder are generated through the shared seed()/pick() hash from ordersData so the same records appear
// on every render and every page.
import { seed, pick } from './ordersData';

// ------------------------------------------------------------------ frozen clock and relative time

/** Console clock for this screen. Frozen so SLA countdowns and "14m ago" captions never drift between renders. */
export const NOTIF_NOW = Date.UTC(2026, 9, 29, 11, 20);

/** Minutes as the mock writes them: "14m ago", "3h ago", "2d ago" past a day. */
export const rel = (minutes: number): string => {
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.round(minutes / 60)}h ago`;
  return `${Math.round(minutes / 1440)}d ago`;
};

/** SLA budget as written on the inquiry cards: "22m left", "1h 45m left", or the breached form. */
export const slaLeft = (minutes: number | null): string | null => {
  if (minutes === null) return null;
  if (minutes < 0) return `${rel(-minutes).replace(' ago', '')} overdue`;
  if (minutes < 60) return `${minutes}m left`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m left`;
};

// ------------------------------------------------------------------ customer tiers

/** Loyalty tier shown as the chip beside an inquirer's name. Obsidian is the Aéthos top rank. */
export type TierKey = 'obsidian' | 'platinum' | 'gold' | 'silver';

/** Tier metadata: `chip` colours the label pill, `dot` the monogram disc behind the avatar initials. */
export const TIERS: Record<TierKey, { label: string; chip: string; dot: string }> = {
  obsidian: { label: 'OBSIDIAN VIP', chip: 'bg-slate-900 text-white', dot: 'bg-slate-900' },
  platinum: { label: 'PLATINUM', chip: 'bg-slate-200 text-slate-700', dot: 'bg-slate-500' },
  gold: { label: 'GOLD TIER', chip: 'bg-amber-100 text-amber-800', dot: 'bg-[#f49320]' },
  silver: { label: 'SILVER', chip: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
};

// ------------------------------------------------------------------ inquiry taxonomy

/** What the inbound email is about. Drives the "All Types" filter and the type chip on each card. */
export type InquiryTypeKey = 'defect' | 'wholesale' | 'stock' | 'fulfilment' | 'billing' | 'return';

export const INQUIRY_TYPES: { key: InquiryTypeKey; label: string; chip: string }[] = [
  { key: 'defect', label: 'Order Defect', chip: 'bg-orange-100 text-orange-700' },
  { key: 'wholesale', label: 'Wholesale / B2B', chip: 'bg-emerald-100 text-emerald-800' },
  { key: 'stock', label: 'Stock Query', chip: 'bg-slate-100 text-slate-700' },
  { key: 'fulfilment', label: 'Fulfilment Request', chip: 'bg-slate-100 text-slate-700' },
  { key: 'billing', label: 'Billing Query', chip: 'bg-sky-100 text-sky-800' },
  { key: 'return', label: 'Return Request', chip: 'bg-rose-100 text-rose-700' },
];

/** Type lookup for a chip; falls back to the first entry so a stale key can never crash a card. */
export const typeOf = (key: InquiryTypeKey) => INQUIRY_TYPES.find((t) => t.key === key) ?? INQUIRY_TYPES[0];

/** Triage state. `dot` is the leading bullet on the card's status line; rose marks what needs a human now. */
export type InquiryStateKey = 'new' | 'escalated' | 'pending' | 'progress' | 'answered' | 'resolved';

export const INQUIRY_STATES: { key: InquiryStateKey; label: string; dot: string; chip: string }[] = [
  { key: 'new', label: 'NEW', dot: 'bg-[#f49320]', chip: 'bg-orange-100 text-orange-700' },
  { key: 'escalated', label: 'ESCALATED', dot: 'bg-rose-600', chip: 'bg-rose-100 text-rose-700' },
  { key: 'pending', label: 'PENDING CUSTOMER REPLY', dot: 'bg-[#094777]', chip: 'bg-[#094777]/10 text-[#094777]' },
  { key: 'progress', label: 'IN PROGRESS', dot: 'bg-[#094777]', chip: 'bg-[#094777]/10 text-[#094777]' },
  { key: 'answered', label: 'ANSWERED', dot: 'bg-emerald-600', chip: 'bg-emerald-100 text-emerald-800' },
  { key: 'resolved', label: 'RESOLVED', dot: 'bg-emerald-600', chip: 'bg-emerald-100 text-emerald-800' },
];

export const stateOf = (key: InquiryStateKey) => INQUIRY_STATES.find((s) => s.key === key) ?? INQUIRY_STATES[0];

// ------------------------------------------------------------------ ticket thread

/** One entry in a ticket's conversation. `internal` notes are amber-tinted and never sent to the customer. */
export interface ThreadEntry {
  id: string;
  author: string;
  /** Where the message came from, shown in the bubble caption: "via Email", "via Console". */
  via: string;
  at: string;
  body: string;
  internal: boolean;
}

/** A customer inquiry as the queue renders it: identity, references, SLA budget and its thread. */
export interface Inquiry {
  id: string;
  /** Human ticket reference, e.g. #INQ-4819. */
  ref: string;
  name: string;
  email: string;
  tier: TierKey;
  subject: string;
  /** The one-line quote the collapsed card shows beneath the subject. */
  opening: string;
  type: InquiryTypeKey;
  state: InquiryStateKey;
  /** Minutes since the inbound email arrived, measured against NOTIF_NOW. */
  ageMin: number;
  /** Minutes of SLA budget left, or null when the ticket is outside the clock (answered / resolved). */
  slaMin: number | null;
  orderId?: string;
  /** Order value in USD, as printed on the mock's ORDER ID box. */
  orderTotal?: string;
  sku?: string;
  tracking?: string;
  city: string;
  lifetimeSpend: string;
  /** VIP ladder position, rendered as the LTV Rank chip. */
  ltvRank?: number;
  assignee?: string;
  thread: ThreadEntry[];
}

/** The four tickets drawn in the mock, transcribed exactly, plus eight generated ones behind them. */
export const initialInquiries = (): Inquiry[] => [
  {
    id: 'inq-4819',
    ref: '#INQ-4819',
    name: 'Sofia Rossi',
    email: 's.rossi@client.it',
    tier: 'obsidian',
    subject: 'Defective seal on Chawan shipment & damaged packaging',
    opening: '"Upon unboxing the Kyoto Master Chawan #ORD-9842, the wax seal had melted onto the glaze…"',
    type: 'defect',
    state: 'escalated',
    ageMin: 14,
    slaMin: 22,
    orderId: '#ORD-9842',
    orderTotal: '$142.50',
    sku: 'CHW-KYO-01',
    tracking: 'DHL Exp #94820149',
    city: 'Milan, Italy',
    lifetimeSpend: '$14,290.00',
    ltvRank: 14,
    assignee: 'Marcus G.',
    thread: [
      {
        id: 't1',
        author: 'Sofia Rossi',
        via: 'via Email',
        at: 'Today at 10:48 AM',
        body:
          'Hello Aéthos concierge, I received order #ORD-9842 this morning. The outer timber box wax seal has melted and run onto the glazed chawan mouth. I cannot gift this piece in this condition. Please arrange a prioritized replacement batch.',
        internal: false,
      },
      {
        id: 't2',
        author: 'Marcus G.',
        via: 'Internal Note',
        at: '11:02 AM',
        body:
          'Notified Kyoto warehouse. Heat-sensitive wax sealant issue noted during customs transit. Replacement SKU CHW-KYO-01 reserved in London vault.',
        internal: true,
      },
    ],
  },
  {
    id: 'inq-4818',
    ref: '#INQ-4818',
    name: 'Alistair Kensington',
    email: 'purchasing@kensingtongroup.co.uk',
    tier: 'gold',
    subject: 'Inquiry: Bulk order pricing for Ceremonial Uji Matcha (250g tins)',
    opening: '"We are looking to supply 8 boutique wellness hubs in the London area…"',
    type: 'wholesale',
    state: 'new',
    ageMin: 32,
    slaMin: 105,
    sku: 'MP-CER-250',
    city: 'London, United Kingdom',
    lifetimeSpend: '$3,140.00',
    thread: [
      {
        id: 't1',
        author: 'Alistair Kensington',
        via: 'via Email',
        at: 'Today at 10:22 AM',
        body:
          'We are looking to supply 8 boutique wellness hubs in the London area with the ceremonial grade matcha. Could you share wholesale pricing at 24, 48 and 96 tins, plus the cold-chain lead time into UK storage?',
        internal: false,
      },
    ],
  },
  {
    id: 'inq-4815',
    ref: '#INQ-4815',
    name: 'Junpei Lin',
    email: 'j.lin@artisanship.org',
    tier: 'platinum',
    subject: 'Stock availability request for Hand-Turned Whisk Stand (Celadon)',
    opening: '"I signed up for back-in-stock alerts 2 weeks ago. Has the celadon run cleared kiln yet?"',
    type: 'stock',
    state: 'pending',
    ageMin: 188,
    slaMin: null,
    sku: 'ACC-WST-CEL',
    city: 'Osaka, Japan',
    lifetimeSpend: '$6,880.00',
    thread: [
      {
        id: 't1',
        author: 'Junpei Lin',
        via: 'via Email',
        at: 'Today at 8:12 AM',
        body:
          'I signed up for back-in-stock alerts 2 weeks ago. Has the celadon run cleared the kiln yet? I would like two stands before the tea season opens.',
        internal: false,
      },
      {
        id: 't2',
        author: 'Nadia F.',
        via: 'via Console',
        at: '9:40 AM',
        body:
          'The celadon batch cleared kiln on the 24th and is in final glaze inspection. I have held two units under your account - confirm and I will release them to fulfilment.',
        internal: false,
      },
    ],
  },
  {
    id: 'inq-4811',
    ref: '#INQ-4811',
    name: 'Elena Moreau',
    email: 'elena.moreau@paris-design.fr',
    tier: 'silver',
    subject: 'Custom gift wrapping and calligraphy note for Order #ORD-9839',
    opening: '"Kindly ensure the invoice is excluded from the package and the note is written in French."',
    type: 'fulfilment',
    state: 'progress',
    ageMin: 302,
    slaMin: null,
    orderId: '#ORD-9839',
    orderTotal: '$268.00',
    city: 'Lyon, France',
    lifetimeSpend: '$1,205.00',
    assignee: 'Marcus G.',
    thread: [
      {
        id: 't1',
        author: 'Elena Moreau',
        via: 'via Email',
        at: 'Today at 6:18 AM',
        body:
          'Kindly ensure the invoice is excluded from the package and the calligraphy note is written in French. The wording is: "À ma mère, avec tout mon amour."',
        internal: false,
      },
      {
        id: 't2',
        author: 'Marcus G.',
        via: 'Internal Note',
        at: '7:05 AM',
        body: 'Wrapping station briefed. Invoice suppressed on the packing slip; calligraphy card queued for the Kyoto scribe.',
        internal: true,
      },
    ],
  },
  // ---- generated tail: same shapes, deterministic content, so filters and pagination have real mass.
  // The states are assigned by index rather than hashed, because the mock's badges are exact:
  // "Email Inquiries 12" open tickets and "New / Unread (4)" in the queue filter.
  ...Array.from({ length: 12 }, (_, i) => {
    const n = seed(`inq-${i}`);
    const type = pick(INQUIRY_TYPES, n + i);
    const state = pick(
      ['new', 'new', 'new', 'answered', 'resolved', 'resolved', 'progress', 'pending', 'answered', 'resolved', 'progress', 'resolved'] as InquiryStateKey[],
      i,
    );
    const name = pick(
      ['Amara Osei', 'Tomas Bregalli', 'Yuki Tanaka', 'Priya Raghavan', 'Noor Haddad', 'Clara Vandenberg', 'Rohan Meegalle', 'Ines Duarte', 'Mateo Rivas', 'Hana Sato', 'Idris Bello', 'Lena Kowalski'],
      i,
    );
    const age = 30 + (n % 900);
    return {
      id: `inq-gen-${i}`,
      ref: `#INQ-${4800 - i}`,
      name,
      email: `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@${pick(['client.it', 'studio.co', 'design.fr', 'wellness.jp'], n)}`,
      tier: pick(['obsidian', 'platinum', 'gold', 'silver'] as TierKey[], n + i),
      subject: pick(
        [
          'Delivery window change for a perishable order',
          'Requesting a wholesale sample kit before committing',
          'Glaze variation on the second piece received',
          'Corporate gifting enquiry for forty boxes',
          'VAT receipt correction for a business purchase',
          'Return label never arrived for the ceramic set',
          'Ask a specialist: matching whisk for a first harvest tin',
          'Cold-chain guarantee on a summer shipment',
          'Invoice address update before dispatch',
          'Requesting a kiln-date for the celadon pre-order',
          'Fragile handling note for a two-piece order',
          'Sampling fee waived for a trade account?',
        ],
        i,
      ),
      opening: '"Could your team confirm the options available here before I place the order…"',
      type: type.key,
      state,
      ageMin: age,
      // Only open tickets sit on the SLA clock; answered and resolved ones fall off it.
      slaMin: state === 'answered' || state === 'resolved' ? null : 40 + (n % 320),
      orderId: i % 2 === 0 ? `#ORD-${9700 + n % 120}` : undefined,
      orderTotal: i % 2 === 0 ? `$${(60 + (n % 400)).toFixed(2)}` : undefined,
      sku: pick(['MP-CER-250', 'CHW-KYO-01', 'ACC-WST-CEL', 'BW-100', 'EDP-AMB-50'], n),
      city: pick(['Accra, Ghana', 'Bologna, Italy', 'Kyoto, Japan', 'Chennai, India', 'Amman, Jordan', 'Bruges, Belgium', 'Colombo, Sri Lanka', 'Porto, Portugal', 'Madrid, Spain', 'Nagoya, Japan', 'Kano, Nigeria', 'Krakow, Poland'], i),
      lifetimeSpend: `$${(400 + (n % 14000)).toLocaleString('en-US')}.00`,
      ltvRank: i % 3 === 0 ? 20 + (n % 60) : undefined,
      assignee: i % 3 === 0 ? 'Nadia F.' : undefined,
      thread: [
        {
          id: 't1',
          author: name,
          via: 'via Email',
          at: `${rel(age).replace(' ago', '')}`,
          body: `Regarding ${type.label.toLowerCase()}: our team would like to understand the options before we commit. Please advise on lead time and any minimum quantities that apply to this line.`,
          internal: false,
        },
      ],
    } satisfies Inquiry;
  }),
];

// ------------------------------------------------------------------ dispatch log

/** Transport a system alert went out over. `label` is the caption under the event name in the table. */
export type ChannelKey = 'webhook' | 'smtp' | 'sms' | 'broadcast';

export const CHANNELS: Record<ChannelKey, { label: string; chip: string }> = {
  webhook: { label: 'Webhook', chip: 'bg-violet-100 text-violet-700' },
  smtp: { label: 'Email SMTP', chip: 'bg-sky-100 text-sky-700' },
  sms: { label: 'SMS Gateway', chip: 'bg-emerald-100 text-emerald-700' },
  broadcast: { label: 'Email Broadcast', chip: 'bg-amber-100 text-amber-800' },
};

/** Delivery outcome. `dot` colours the status chip; rose and amber are the ones the Failure Alerts tab collects. */
export type DeliveryKey = 'delivered' | 'retrying' | 'failed' | 'queued';

export const DELIVERY_STATES: { key: DeliveryKey; label: (l: DispatchLog) => string; chip: string; dot: string }[] = [
  { key: 'delivered', label: (l) => (l.batch ? 'Delivered (100%)' : 'Delivered'), chip: 'bg-emerald-100 text-emerald-800', dot: 'bg-emerald-600' },
  { key: 'retrying', label: (l) => `Retrying (${l.retries}/${l.maxRetries})`, chip: 'bg-orange-100 text-orange-700', dot: 'bg-[#f49320]' },
  { key: 'failed', label: () => 'Failed (Bounce)', chip: 'bg-rose-600 text-white', dot: 'bg-rose-600' },
  { key: 'queued', label: () => 'Queued', chip: 'bg-slate-200 text-slate-700', dot: 'bg-slate-500' },
];

export const deliveryOf = (key: DeliveryKey) => DELIVERY_STATES.find((s) => s.key === key) ?? DELIVERY_STATES[0];

/** The success line a gateway prints when it accepts a transmission - used when a retry finally clears. */
export const ackLine = (channel: ChannelKey): string =>
  channel === 'webhook' ? 'HTTP 200 OK (Ack)' : channel === 'sms' ? 'Carrier 20000: Message queued' : 'SMTP 250 2.0.0 OK Sent';

/** One hop in a transmission's retry timeline. */
export interface Attempt {
  at: string;
  outcome: string;
  ok: boolean;
}

/** A single gateway transmission as the log table renders it. */
export interface DispatchLog {
  id: string;
  event: string;
  channel: ChannelKey;
  /** Route caption under the channel, e.g. "Ops Hub Priority" or "Postmark Gateway". */
  route: string;
  recipient: string;
  /** Muted second line under the recipient: an endpoint, a segment, or a city. */
  destination: string;
  state: DeliveryKey;
  retries: number;
  maxRetries: number;
  /** Caption under the retry count: latency, "Auto-retry in 8m 42s", or "Queue Halted". */
  slaNote: string;
  /** Green/amber/red diagnostic pill text - the gateway's own response line. */
  diagnostic: string;
  /** Secondary diagnostic caption, e.g. the MX host that answered. */
  diagnosticNote?: string;
  /** True for the batch broadcast row, whose status reads "Delivered (100%)". */
  batch?: boolean;
  /** Hard bounce (5xx): the receiver permanently rejects this address, so no retry can ever deliver it. */
  permanent?: boolean;
  /** True while an operator-forced re-queue is waiting for the gateway's verdict on the next socket beat. */
  pending?: boolean;
  /** Message-id shown in the detail modal and copied by the copy button. */
  msgId: string;
  gateway: string;
  subject: string;
  payload: string;
  attempts: Attempt[];
}

/** Whether an operator may re-queue a row: delivered needs nothing, retrying already has an attempt in flight. */
export const reSendable = (l: DispatchLog): boolean => l.state === 'failed' || l.state === 'queued';

/** The five transmissions drawn in the mock, transcribed exactly. */
const MOCK_LOGS: DispatchLog[] = [
  {
    id: 'log-1',
    event: 'Low Stock Critical Alert',
    channel: 'webhook',
    route: 'Ops Hub Priority',
    recipient: 'sys-inventory-webhooks@aethos.com',
    destination: 'Endpoint: /v1/wh/inventory-replenish',
    state: 'delivered',
    retries: 0,
    maxRetries: 3,
    slaNote: 'Latency: 84ms',
    diagnostic: 'HTTP 200 OK (Ack)',
    msgId: 'wh-2f91a4c0',
    gateway: 'Ops Hub · eu-west-1',
    subject: 'Inventory replenishment trigger',
    payload: '{"sku":"MP-CER-250","available":3,"reorder_point":12,"node":"colombo-central","severity":"critical"}',
    attempts: [{ at: '11:14:02', outcome: 'HTTP 200 OK in 84ms', ok: true }],
  },
  {
    id: 'log-2',
    event: 'Failed Payment Retry Alert',
    channel: 'smtp',
    route: 'Transactional',
    recipient: 'd.vanderbilt@estate-arch.nl',
    destination: 'Bounced Address Record',
    state: 'failed',
    retries: 3,
    maxRetries: 3,
    slaNote: 'Queue Halted',
    diagnostic: 'SMTP 550 5.1.1: User unknown in relay recipient table',
    diagnosticNote: 'MX Host: mail.estate-arch.nl',
    permanent: true,
    msgId: 'pm-88b2e1f4',
    gateway: 'Postmark · relay 2',
    subject: 'Your payment could not be completed',
    payload: '{"order":"#ORD-9806","attempt":3,"amount_usd":214.00,"reason":"card_declined"}',
    attempts: [
      { at: '09:02', outcome: 'SMTP 451 temporary failure', ok: false },
      { at: '09:07', outcome: 'SMTP 451 temporary failure', ok: false },
      { at: '09:12', outcome: 'SMTP 550 5.1.1 user unknown · hard bounce', ok: false },
    ],
  },
  {
    id: 'log-3',
    event: 'Shipment Dispatch SMS',
    channel: 'sms',
    route: 'Twilio Route 2',
    recipient: '+1 (212) 555-0198',
    destination: 'Destination: United States',
    state: 'retrying',
    retries: 2,
    maxRetries: 3,
    slaNote: 'Auto-retry in 8m 42s',
    diagnostic: 'Carrier error 30005: Handset unreachable at delivery time',
    msgId: 'tw-6c40d2',
    gateway: 'Twilio · route 2',
    subject: 'Your Aéthos order is on the van today',
    payload: '{"order":"#ORD-9821","carrier":"DHL Express","eta":"13:40 CET"}',
    attempts: [
      { at: '10:31', outcome: 'Carrier error 30005 · handset unreachable', ok: false },
      { at: '10:36', outcome: 'Carrier error 30005 · handset unreachable', ok: false },
    ],
  },
  {
    id: 'log-4',
    event: 'Restock Customer Notification',
    channel: 'broadcast',
    route: 'Batch #49',
    recipient: '128 Subscribed Waitlist Customers',
    destination: 'VIP Segment • Public alerts',
    state: 'delivered',
    retries: 0,
    maxRetries: 3,
    slaNote: 'Batch dispatched: 1.4s',
    diagnostic: 'SMTP 250 2.0.0 OK Sent',
    batch: true,
    msgId: 'bc-49-001',
    gateway: 'Postmark · bulk pool',
    subject: 'The celadon whisk stand is back in stock',
    payload: '{"segment":"waitlist-celadon","recipients":128,"delivered":128,"template":"restock-v3"}',
    attempts: [{ at: '10:00', outcome: '128 of 128 accepted in 1.4s', ok: true }],
  },
  {
    id: 'log-5',
    event: 'Order Refund Receipt',
    channel: 'smtp',
    route: 'Postmark Gateway',
    recipient: 't.weber@geneva-capital.ch',
    destination: 'Zurich, Switzerland',
    state: 'delivered',
    retries: 0,
    maxRetries: 3,
    slaNote: 'Latency: 210ms',
    diagnostic: 'SMTP 250 2.0.0 Queued mail',
    msgId: 'pm-31a7c9',
    gateway: 'Postmark · relay 1',
    subject: 'Refund issued for order #ORD-9788',
    payload: '{"order":"#ORD-9788","refund_usd":96.40,"method":"original_card","days":3}',
    attempts: [{ at: '09:44', outcome: 'SMTP 250 accepted in 210ms', ok: true }],
  },
];

/** Event names the generated rows draw from, so the "Event: All Types" filter has real variety. */
const EVENT_POOL = [
  'Back-In-Stock Confirmation',
  'Cart Abandonment Nudge',
  'Chargeback Window Warning',
  'Courier Handoff Scan',
  'Coupon Expiry Reminder',
  'Loyalty Tier Upgrade',
  'Order Out For Delivery',
  'Pre-Sale Allocation Notice',
  'Price Drop Alert',
  'Review Invitation',
  'Warehouse Receiving PO',
];

/**
 * Route captions per channel. Drawn from the channel's own pool so a row can never claim to be an SMTP
 * delivery routed through a Twilio circuit - the gateway and the route line have to tell the same story.
 */
const ROUTE_POOL: Record<ChannelKey, string[]> = {
  smtp: ['Transactional', 'Postmark Gateway'],
  sms: ['Twilio Route 1', 'Twilio Route 2'],
  webhook: ['Ops Hub Priority', 'Ops Hub Reconcile'],
  broadcast: ['Batch #48', 'Bulk pool'],
};

/**
 * The full log for the current window. The mock's footer counts 4,820 transmissions over 24h; this table
 * carries the 29 most recent so paging, filtering and the retry queue all have real rows to work on.
 */
export const initialLogs = (): DispatchLog[] => [
  ...MOCK_LOGS,
  ...Array.from({ length: 24 }, (_, i) => {
    const n = seed(`log-${i}`);
    // Exactly two generated failures plus the hand-written bounce = the "Failure Alerts 3" badge.
    const forcedFail = i === 4 || i === 13;
    const state: DeliveryKey = forcedFail
      ? 'failed'
      : pick<DeliveryKey>(['delivered', 'delivered', 'delivered', 'retrying', 'queued', 'delivered'], n + i);
    // One generated failure is a 5xx hard bounce and the other a 4xx receiver reset, so the retry queue can
    // show both verdicts: a halted address that fails again, and a transient error that clears on redelivery.
    const permanent = forcedFail && i === 4;
    const failLine = permanent
      ? pick(['SMTP 550 5.7.1: Relay access denied', 'SMTP 552 5.2.2: Mailbox full'], n)
      : 'SMTP 421 4.3.0: Connection reset by receiver';
    const channel = pick<ChannelKey>(['smtp', 'sms', 'webhook', 'broadcast'], n);
    const route = pick(ROUTE_POOL[channel], n);
    const event = pick(EVENT_POOL, n + i);
    const retries = state === 'failed' ? 3 : state === 'retrying' ? 1 + (n % 2) : 0;
    return {
      id: `log-gen-${i}`,
      event,
      channel,
      route,
      recipient:
        channel === 'sms'
          ? `+${1 + (n % 40)} (${200 + (n % 700)}) 555-0${100 + (n % 899)}`
          : channel === 'webhook'
          ? `sys-${event.toLowerCase().split(' ')[0]}-hooks@aethos.com`
          : channel === 'broadcast'
          ? `${40 + (n % 300)} Subscribed Customers`
          : `${pick(['a.moretti', 'k.larsson', 'j.okafor', 'm.haas', 's.perera', 'l.fournier'], n)}@${pick(['studio.it', 'nord.se', 'lagos.ng', 'group.de', 'retail.lk', 'maison.fr'], n)}`,
      destination:
        channel === 'sms'
          ? `Destination: ${pick(['United States', 'United Kingdom', 'Germany', 'Sri Lanka'], n)}`
          : channel === 'webhook'
          ? `Endpoint: /v1/wh/${event.toLowerCase().split(' ')[0]}-sync`
          : channel === 'broadcast'
          ? 'VIP Segment • Public alerts'
          : `${pick(['Milan', 'Stockholm', 'Lagos', 'Berlin', 'Colombo', 'Lyon'], n)}, ${pick(['Italy', 'Sweden', 'Nigeria', 'Germany', 'Sri Lanka', 'France'], n)}`,
      state,
      retries,
      maxRetries: 3,
      permanent: forcedFail ? permanent : undefined,
      slaNote:
        state === 'failed'
          ? 'Queue Halted'
          : state === 'retrying'
          ? `Auto-retry in ${1 + (n % 12)}m ${n % 60}s`
          : state === 'queued'
          ? 'Held for quiet hours'
          : `Latency: ${40 + (n % 400)}ms`,
      diagnostic:
        state === 'failed'
          ? failLine
          : state === 'retrying'
          ? 'SMTP 451 4.3.0: Temporary server failure'
          : state === 'queued'
          ? 'Deferred until 08:00 CET'
          : channel === 'webhook'
          ? 'HTTP 200 OK (Ack)'
          : 'SMTP 250 2.0.0 OK Sent',
      diagnosticNote: state === 'failed' ? `MX Host: mail.${pick(['studio.it', 'lagos.ng', 'group.de'], n)}` : undefined,
      batch: channel === 'broadcast',
      msgId: `${channel.slice(0, 2)}-${n % 999999}`,
      gateway:
        channel === 'sms'
          ? `Twilio · ${route.endsWith('2') ? 'route 2' : 'route 1'}`
          : channel === 'webhook'
          ? 'Ops Hub · eu-west-1'
          : channel === 'broadcast'
          ? 'Postmark · bulk pool'
          : `Postmark · relay ${route === 'Transactional' ? 2 : 1}`,
      subject: event,
      payload: `{"event":"${event}","channel":"${channel}","segment":"${pick(['vip', 'waitlist', 'all', 'wholesale'], n)}"}`,
      attempts:
        state === 'delivered'
          ? [{ at: '09:00', outcome: 'Accepted by gateway', ok: true }]
          : Array.from({ length: retries + 1 }, (_, a) => ({
              at: `${8 + a}:${10 + a * 7}`,
              outcome: a === retries && state === 'failed' ? (permanent ? 'Hard bounce · queue halted' : 'Receiver reset · attempt budget spent') : 'Temporary failure · backing off',
              ok: false,
            })),
    } satisfies DispatchLog;
  }),
];

// ------------------------------------------------------------------ product + courier references

/** Fallback catalogue facts for SKUs that do not exist in inventoryData, keyed by SKU code. */
export const SKU_REF: Record<string, { name: string; variant: string; node: string; available: number; reorderPoint: number }> = {
  'CHW-KYO-01': { name: 'Kyoto Master Chawan (Glazed Stoneware)', variant: 'Ash glaze · 340ml', node: 'London Vault', available: 12, reorderPoint: 6 },
  'ACC-WST-CEL': { name: 'Hand-Turned Whisk Stand (Celadon)', variant: 'Celadon · beech base', node: 'Colombo Central', available: 0, reorderPoint: 8 },
  'EDP-AMB-50': { name: 'Ambrette Eau de Parfum 50ml', variant: 'Extrait · atomiser', node: 'Colombo Central', available: 41, reorderPoint: 15 },
  'BW-100': { name: 'Bamboo Whisk (Chasen) Artisanal', variant: '100-prong · hand-cut', node: 'Kyoto Atelier', available: 7, reorderPoint: 10 },
};

/** A courier scan line for the tracking modal. */
export const TRACKING_EVENTS: { at: string; place: string; status: string; done: boolean }[] = [
  { at: '28 Oct 14:22', place: 'Milan, IT — Parcel delivered', status: 'Signed for by: reception', done: true },
  { at: '28 Oct 07:10', place: 'Milan, IT — Out for delivery', status: 'Loaded onto delivery van', done: true },
  { at: '27 Oct 21:45', place: 'Milan, IT — Arrived at destination hub', status: 'Customs cleared', done: true },
  { at: '26 Oct 09:30', place: 'Leipzig, DE — In transit', status: 'Departed sorting centre', done: true },
  { at: '24 Oct 11:05', place: 'Osaka, JP — Shipment picked up', status: 'Accepted by DHL Express', done: true },
  { at: '23 Oct 16:40', place: 'Kyoto, JP — Label created', status: 'Awaiting collection', done: false },
];

// ------------------------------------------------------------------ screen telemetry

/** The four masthead tiles, kept as data so the KPI row and the tabs quote the same numbers. */
export const NOTIF_KPIS = {
  dispatched: { value: '4,820', trend: '+6.2%', sub: 'Across 4 delivery channels' },
  failures: { value: '18', sub: 'SMTP hard bounces & webhook drops' },
  retries: { value: '1.2', unit: 'attempts avg', sub: 'Exponential backoff active (300s/900s)' },
  inventory: { value: '29', tag: 'alerts sent', sub: 'Ceramics & Perfumery thresholds hit' },
};

/** Auto-refresh choices offered by the stream control; 'off' pauses the socket listener. */
export const STREAM_INTERVALS = [
  { key: '5', label: '5s', ms: 5000 },
  { key: '10', label: '10s', ms: 10000 },
  { key: '30', label: '30s', ms: 30000 },
  { key: 'off', label: 'Off', ms: 0 },
];

/** Staff an escalated ticket can be handed to, mirroring the console's own operator names. */
export const ASSIGNEES = ['Marcus G.', 'Nadia F.', 'Ishara P.', 'Unassigned'];
