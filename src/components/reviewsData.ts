// Mock data module behind the Reviews & Complaint Resolution Studio screen (Reviews.tsx is its
// only importer). The moderation queue, ticket board and every picker seed from hand-written
// records plus deterministic seeded-random generation, so reloads look identical. No backend.
import { fmtInt, fmtLkr, pick, seed } from './ordersData';
import { ACTOR } from './operator';

// Re-exported so the screen formats counts and money without touching ordersData itself.
export { fmtInt, fmtLkr };

/** Shared clock for every growth screen. */
export const REVIEWS_NOW = Date.UTC(2024, 9, 24, 15, 3);

/** The signed-in admin named in ticket toasts and manual system events. */
export const OPERATOR = ACTOR;

// ------------------------------------------------------------------ moderation

/** Review lifecycle buckets; only 'approved' rows are published to the storefront. */
export type ModerationKey = 'pending' | 'flagged' | 'rejected' | 'approved';

/** Label, chip and dot styling for each moderation bucket. */
export const MOD_META: Record<ModerationKey, { label: string; chip: string; dot: string }> = {
  pending: { label: 'Pending Approval', chip: 'bg-[#FFF0EF] text-[#B42318]', dot: 'bg-[#B42318]' },
  flagged: { label: 'Flagged by AI Filter', chip: 'bg-[#FFF0EF] text-[#BA1A1A]', dot: 'bg-[#BA1A1A]' },
  rejected: { label: 'Rejected', chip: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  approved: { label: 'Approved', chip: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
};

/** The moderation queue is everything not yet published. */
export const IN_QUEUE: ModerationKey[] = ['pending', 'flagged', 'rejected'];

/** AI-detected tone buckets attached to every review. */
export type SentimentKey = 'negative' | 'neutral' | 'positive';

/** Chip classes and display label per sentiment bucket. */
export const SENTIMENT_META: Record<SentimentKey, { chip: string; label: string }> = {
  negative: { chip: 'bg-[#FFF0EF] text-[#BA1A1A]', label: 'Negative Sentiment' },
  neutral: { chip: 'bg-[#F5F5F4] text-slate-600', label: 'Neutral Sentiment' },
  positive: { chip: 'bg-emerald-50 text-emerald-700', label: 'Positive Sentiment' },
};

/** Stars are sampled red on the mock regardless of score, so tone is not per-rating. */
export const starTone = (n: number) => (n <= 2 ? 'text-[#BA1A1A]' : n <= 3 ? 'text-amber-500' : 'text-emerald-600');

// ------------------------------------------------------------------ reviews

/** Customer evidence shot; the thumbnail is a crop of the referenced catalog SKU's photo. */
export interface ReviewPhoto {
  caption: string;
  /** Catalog SKU whose studio photograph is cropped for the evidence thumbnail. */
  sku: string;
  file: string;
}

/** One storefront review as the screen consumes it; ts is epoch ms and tsLabel its pre-rendered text. */
export interface ReviewRow {
  id: string;
  name: string;
  email: string;
  location: string;
  tierBadge: string;
  verified: boolean;
  ts: number;
  tsLabel: string;
  stars: number;
  product: string;
  sku: string;
  orderRef: string;
  title: string;
  body: string;
  status: ModerationKey;
  sentiment: SentimentKey;
  sentimentNote: string;
  flaggedWords: string[];
  photos: ReviewPhoto[];
  reply: string;
  template: string;
  publish: boolean;
}

// Identity helper so each row literal below is type-checked against ReviewRow without repeating the annotation.
const R = (r: ReviewRow): ReviewRow => r;

/** Response template names shown in the merchant reply selector. */
export const CANNED_TEMPLATES = [
  'Transit Damage Apology & Rapid Replace',
  'Late Delivery Apology & Courier Escalation',
  'Quality Assurance Follow-up',
  'Goodwill Credit & Retention Offer',
  'Request for Additional Photos',
];

/** Draft copy loaded into the merchant response box when a canned template is picked. */
export const TEMPLATE_DRAFTS: Record<string, string> = {
  'Transit Damage Apology & Rapid Replace':
    'Dear {name}, we deeply regret this transit mishap. Aéthos ceramics are handcrafted and inspected rigorously; we have escalated this to our concierge desk to dispatch an immediate replacement {product} today via priority courier.',
  'Late Delivery Apology & Courier Escalation':
    'Dear {name}, we are sorry your order missed its promised window. The courier partner has been escalated on the regional review board and your parcel is now the first stop on tomorrow\u2019s route.',
  'Quality Assurance Follow-up':
    'Dear {name}, thank you for the kind words. Our workshop team would love a photograph of the piece in your setting, and a care card is on its way with your next order.',
  'Goodwill Credit & Retention Offer':
    'Dear {name}, we have credited your account for the inconvenience. The concierge desk remains available on WhatsApp for as long as you need us.',
  'Request for Additional Photos':
    'Dear {name}, could you share a close-up of the affected area and the outer carton label? That lets our fulfilment dock raise the claim with the carrier the same day.',
};

/** Fills a template's {name}/{product} tokens; first name only, product stripped of its parenthetical qualifier. */
export const templateDraft = (template: string, r: { name: string; product: string }) =>
  (TEMPLATE_DRAFTS[template] ?? '').replace('{name}', r.name.split(' ')[0]).replace('{product}', r.product.replace(/\s*\(.*?\)\s*/g, ''));

// ------------------------------------------------------------------ seeded records

/** The three hand-written reviews that always lead the queue: one flagged, two pending. */
export function initialReviews(): ReviewRow[] {
  return [
    R({
      id: 'REV-8841',
      name: 'Rashmi De Silva',
      email: 'rashmi.d@zen.lk',
      location: 'Colombo 07, Sri Lanka',
      tierBadge: 'Obsidian Member',
      verified: true,
      ts: Date.UTC(2024, 9, 24, 9, 14),
      tsLabel: 'Oct 24, 2024 at 09:14 AM',
      stars: 2,
      product: 'The Everyday Matcha Ritual',
      sku: 'PKG-2026-MATCHA',
      orderRef: 'ORD-9842',
      title: '"Chawan bowl cracked during transit"',
      body:
        'The ceremonial tea was amazing, but the handmade stoneware chawan had a hairline fracture when unboxed. Expected better protective foam packaging for LKR 25,000.',
      status: 'flagged',
      sentiment: 'negative',
      sentimentNote: 'Negative Sentiment • Damage Mentioned',
      flaggedWords: ['cracked', 'fracture', 'damaged'],
      photos: [
        { caption: 'Crack detail', sku: 'BWL-CHW-D1', file: 'chawan_crack_01.jpg' },
        { caption: 'Outer Box', sku: 'MAT-UJJI-30G', file: 'package_box.jpg' },
      ],
      reply:
        'Dear Rashmi, we deeply regret this transit mishap. Aéthos ceramics are handcrafted and inspected rigorously; we have escalated this to our concierge desk to dispatch an immediate replacement chawan today via priority courier.',
      template: CANNED_TEMPLATES[0],
      publish: true,
    }),
    R({
      id: 'REV-8838',
      name: 'Dilan Wickremasinghe',
      email: 'dilan.wick@kandy.org',
      location: 'Kandy, Sri Lanka',
      tierBadge: 'Gold Member',
      verified: true,
      ts: Date.UTC(2024, 9, 23, 16, 40),
      tsLabel: 'Yesterday at 16:40',
      stars: 5,
      product: 'Artisanal Chawan Ceramic Tea Bowl (Basalt Glaze)',
      sku: 'PKG-2026-CHAWAN',
      orderRef: 'ORD-9810',
      title: '"Unbelievable craftsmanship"',
      body: 'The Basalt glaze is stunning in person. Weights perfectly in the palms. Daily morning ritual elevated.',
      status: 'pending',
      sentiment: 'positive',
      sentimentNote: 'Positive Sentiment',
      flaggedWords: [],
      photos: [],
      reply: '',
      template: CANNED_TEMPLATES[2],
      publish: true,
    }),
    R({
      id: 'REV-8831',
      name: 'Elena Rostova',
      email: 'elena.r@atelier.co',
      location: 'Negombo, Sri Lanka',
      tierBadge: 'Silver Member',
      verified: true,
      ts: Date.UTC(2024, 9, 22, 11, 5),
      tsLabel: 'Oct 22, 2024',
      stars: 4,
      product: 'Curved Bamboo Chashaku Scoop',
      sku: 'PKG-2026-SCOOP',
      orderRef: 'ORD-9799',
      title: '"Delicate and authentic"',
      body: 'Takes a while to get used to the exact measure, but beautiful craft. Fast delivery in Colombo.',
      status: 'pending',
      sentiment: 'neutral',
      sentimentNote: 'Neutral Sentiment',
      flaggedWords: [],
      photos: [],
      reply: '',
      template: CANNED_TEMPLATES[2],
      publish: false,
    }),
  ];
}

// ------------------------------------------------------------------ generator word banks

// queueReviews indexes these pools with bit-shifts of one seed hash per row, so picks never drift.
const FIRST = [
  'Nadia',
  'Oliver',
  'Priya',
  'Sameera',
  'Tharindu',
  'Yuki',
  'Ashley',
  'Michael',
  'John',
  'Lily',
  'Benjamin',
  'Chloe',
  'Freddie',
  'Kavinda',
  'Amanda',
];
const LAST = ['Farooq', 'Grant', 'Kumar', 'Bandara', 'Perera', 'Tanaka', 'Rivera', 'Brown', 'Taylor', 'Chen', 'Smith', 'Wilson', 'Diaz', 'Alwis', 'Jay'];
const PRODUCTS = [
  { product: 'The Everyday Matcha Ritual', sku: 'PKG-2026-MATCHA' },
  { product: 'Artisanal Chawan Ceramic Tea Bowl (Basalt Glaze)', sku: 'PKG-2026-CHAWAN' },
  { product: 'Curved Bamboo Chashaku Scoop', sku: 'PKG-2026-SCOOP' },
  { product: 'Nitrogen Sealed Canister (60g)', sku: 'PKG-2026-TIN' },
  { product: 'Handcrafted Bamboo Whisk (100-Prong)', sku: 'PKG-2026-WHISK' },
];
const HEADS = [
  'Exactly as photographed',
  'Whisk lost a prong after two uses',
  'Tin seal did not click shut',
  'Beautiful gift presentation',
  'Courier left it in the rain',
  'Ritual worth the price',
  'Glaze differs from the listing',
  'Arrived a day early',
  'Stoneware feels premium',
  'Scoop snapped at the joint',
  'Would gift this again',
  'Packaging could be sturdier',
  'Tea stayed fresh for weeks',
  'Missing the care card',
  'Colour is deeper in person',
];
const BODIES = [
  'Second order from Aéthos and the quality control is consistent. The weight and finish feel considered rather than decorative.',
  'The piece arrived intact but the joinery gave way within a fortnight of daily use. Attaching photos for the workshop to review.',
  'Not a complaint, only a note: the seal is fine once you press firmly, but the listing implies it clicks on its own.',
  'Gifted this to my sister and she wrote the next morning to say it had become part of her morning routine already.',
  'Delivery driver left the parcel by the gate with no cover and it had been raining. The outer carton was sodden through.',
  'Measured, whisked, drank. Everything about it is calm. Worth the money for the ritual alone.',
  'The glaze reads flatter than the studio photography suggests. Still a lovely object, just not what I expected.',
  'Ordered on a Tuesday, drinking from it Thursday morning. No notes on the product itself.',
  'Heavy in the hand in the good way. You can feel where the thrower stopped.',
  'Broke while I was scraping the tin. Not a criticism of the bamboo, more of how thin the neck is.',
];
const WORDS = [['broken'], ['defective', 'poor'], ['misleading'], ['damaged', 'refund'], [], [], ['slow'], [], ['snapped'], [], [], ['worse']];

// Status plan for the generated rows: 9 pending, 4 flagged and 2 rejected across 15 slots.
const QUEUE_STATUS: ModerationKey[] = [
  'pending',
  'flagged',
  'pending',
  'rejected',
  'pending',
  'flagged',
  'pending',
  'pending',
  'rejected',
  'flagged',
  'pending',
  'pending',
  'flagged',
  'pending',
  'pending',
];

/** The queue depth shown by the KPI tile; the first three rows above are the mock's own samples. */
export function queueReviews(): ReviewRow[] {
  const out: ReviewRow[] = [];
  for (let i = 0; i < QUEUE_STATUS.length; i += 1) {
    const status = QUEUE_STATUS[i];
    // One deterministic hash per queue slot drives every pick in the generated row below.
    const s = seed(`rev-q-${i}`);
    const p = pick(PRODUCTS, s >> 2);
    // Flagged rows read 1-2 stars, rejected 2-3, the rest 3-5.
    const stars = status === 'flagged' ? pick([2, 1], s >> 5) : status === 'rejected' ? pick([3, 2], s >> 5) : pick([5, 4, 4, 3], s >> 5);
    // Ids count down from REV-8820 and timestamps step 9h apart back from the shared clock.
    out.push(
      R({
        id: `REV-88${String(20 - i).padStart(2, '0')}`,
        name: `${pick(FIRST, s)} ${pick(LAST, s >> 3)}`,
        email: `${pick(FIRST, s).toLowerCase()}.${pick(LAST, s >> 3).toLowerCase()}@mail.lk`,
        location: pick(['Colombo 05, Sri Lanka', 'Galle Fort, Sri Lanka', 'Kurunegala, Sri Lanka', 'Jaffna, Sri Lanka', 'Matara, Sri Lanka'], s >> 7),
        tierBadge: pick(['Gold Member', 'Silver Member', 'Bronze Member', 'Obsidian Member'], s >> 9),
        verified: s % 5 !== 0,
        ts: REVIEWS_NOW - (i * 9 + 56) * 3600_000,
        tsLabel: pick(['Oct 21, 2024', 'Oct 20, 2024', 'Yesterday at 09:25', 'Oct 19, 2024'], s >> 11),
        stars,
        product: p.product,
        sku: p.sku,
        orderRef: `ORD-${9700 + ((s >> 4) % 90)}`,
        title: `"${pick(HEADS, s >> 6)}"`,
        body: pick(BODIES, s >> 8),
        status,
        sentiment: stars <= 2 ? 'negative' : stars === 3 ? 'neutral' : 'positive',
        sentimentNote:
          status === 'flagged' ? 'Negative Sentiment • Damage Mentioned' : stars === 3 ? 'Neutral Sentiment' : stars <= 2 ? 'Negative Sentiment' : 'Positive Sentiment',
        flaggedWords: status === 'flagged' ? WORDS[s % WORDS.length] : [],
        photos: [],
        reply: '',
        template: CANNED_TEMPLATES[s % CANNED_TEMPLATES.length],
        publish: false,
      }),
    );
  }
  return out;
}

/** 14 queue items (8 pending, 4 flagged, 2 rejected) plus 4 published reviews. */
export function publishedReviews(): ReviewRow[] {
  // Clones four generated rows under fresh REV-87xx ids so the approved tab has published content.
  return [12, 13, 14, 10].map((i) => {
    const r = queueReviews()[i];
    return {
      ...r,
      id: `REV-87${String(40 - i).padStart(2, '0')}`,
      status: 'approved' as ModerationKey,
      sentiment: 'positive' as SentimentKey,
      sentimentNote: 'Positive Sentiment',
      flaggedWords: [],
    };
  });
}

/** The screen's starting corpus: 3 hand-written rows, 11 generated queue rows and 4 published clones. */
export const ALL_REVIEWS = () => [...initialReviews(), ...queueReviews().slice(0, 11), ...publishedReviews()];

// ------------------------------------------------------------------ pills, search and sorts

/** True when the query is a substring of any searchable text field of the review. */
export const matchesReview = (r: ReviewRow, q: string) => {
  const t = q.trim().toLowerCase();
  if (!t) return true;
  return [r.id, r.name, r.email, r.product, r.sku, r.title, r.body, r.orderRef].join(' ').toLowerCase().includes(t);
};

/** Moderation tabs; 'all' keeps every row that is still unpublished (IN_QUEUE). */
export const MOD_PILLS: { key: string; label: string; test: (r: ReviewRow) => boolean; tone?: 'rose' }[] = [
  { key: 'all', label: 'All', test: (r) => IN_QUEUE.includes(r.status) },
  { key: 'pending', label: 'Pending Approval', test: (r) => r.status === 'pending' },
  { key: 'flagged', label: 'Flagged by AI Filter', test: (r) => r.status === 'flagged', tone: 'rose' },
  { key: 'rejected', label: 'Rejected', test: (r) => r.status === 'rejected' },
  { key: 'approved', label: 'Approved', test: (r) => r.status === 'approved' },
];

// Sort dropdown options; ts is epoch ms, so the time comparators subtract directly.
export const REVIEW_SORTS: { key: string; label: string; cmp: (a: ReviewRow, b: ReviewRow) => number }[] = [
  { key: 'newest', label: 'Newest First', cmp: (a, b) => b.ts - a.ts },
  { key: 'oldest', label: 'Oldest First', cmp: (a, b) => a.ts - b.ts },
  { key: 'stars-asc', label: 'Rating: Low to High', cmp: (a, b) => a.stars - b.stars },
  { key: 'stars-desc', label: 'Rating: High to Low', cmp: (a, b) => b.stars - a.stars },
];

// ------------------------------------------------------------------ KPI tiles

// Static headline figures for the KPI tiles; the queue and escalation tiles recompute from live rows instead.
export const REVIEWS_KPI = {
  avgRating: 4.78,
  totalReviews: 3420,
  momUplift: '+0.12 MoM uplift',
  pending: 14,
  flaggedWords: 8,
  avgApproval: '42 mins avg approval',
  activeEscalations: 9,
  highPriority: 3,
  resolutionTime: '3.2 hrs (Target < 4h)',
  csat: '94.6%',
  csatDelta: '+2.4% vs target',
  csatTarget: 'Target: 92.0%',
};

/** Rating distribution bar: shares of 1–5 star reviews in the storefront corpus. */
export const RATING_SPLIT = [68, 22, 6, 3, 1];

// ------------------------------------------------------------------ escalations

/** Grievance urgency levels. */
export type PriorityKey = 'low' | 'medium' | 'high' | 'critical';

/** Presentation per priority; hours is its SLA response window in hours. */
export const PRIORITY_META: Record<PriorityKey, { label: string; chip: string; dot: string; sla: string; hours: number }> = {
  low: { label: 'Low', chip: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400', sla: 'SLA: 24h', hours: 24 },
  medium: { label: 'Medium', chip: 'bg-[#FFF7E6] text-[#B54708]', dot: 'bg-amber-500', sla: 'SLA: 8h', hours: 8 },
  high: { label: 'High', chip: 'bg-[#EFF1F4] text-[#465261]', dot: 'bg-[#094777]', sla: 'SLA: 4h', hours: 4 },
  critical: { label: 'Critical', chip: 'bg-[#FFDAD6] text-[#BA1A1A]', dot: 'bg-[#BA1A1A]', sla: 'SLA: 2h', hours: 2 },
};

export const PRIORITY_KEYS: PriorityKey[] = ['low', 'medium', 'high', 'critical'];

/** Workflow state of a complaint ticket on the board. */
export type TicketState = 'investigation' | 'awaiting' | 'resolved' | 'open';

export const STATE_META: Record<TicketState, { label: string; chip: string }> = {
  investigation: { label: 'In Investigation', chip: 'bg-[#EFF1F4] text-[#465261]' },
  awaiting: { label: 'Awaiting Customer', chip: 'bg-[#F5F5F4] text-slate-600' },
  resolved: { label: 'Resolved', chip: 'bg-emerald-50 text-emerald-700' },
  open: { label: 'Open', chip: 'bg-[#FFF7E6] text-[#B54708]' },
};

/** Author kind for a ticket timeline entry. */
export type EventKind = 'system' | 'customer' | 'internal' | 'outbound';

export const EVENT_KIND_LABEL: Record<EventKind, string> = {
  system: 'Sentiment Sentinel',
  customer: 'via Storefront Review',
  internal: 'Internal Note',
  outbound: 'Outbound Email & SMS',
};

/** One timeline entry on a ticket; at is a pre-formatted label, not an epoch value. */
export interface TicketEvent {
  kind: EventKind;
  who: string;
  initials: string;
  at: string;
  text: string;
  attachments?: string[];
}

/** A complaint escalation row; orderValue and ltv are LKR amounts, events run oldest to newest. */
export interface Ticket {
  id: string;
  linked: string;
  priority: PriorityKey;
  title: string;
  customer: string;
  tier: string;
  state: TicketState;
  slaLabel: string;
  slaTone: 'breach' | 'ontime' | 'closed';
  assignee: string;
  assigneeInitials: string;
  orderRef: string;
  orderValue: number;
  product: string;
  ltv: number;
  orders: number;
  risk: string;
  carrierTrack: string;
  events: TicketEvent[];
}

// ------------------------------------------------------------------ seeded tickets

/** The three authored tickets: the damaged-chawan escalation plus a short shipment and a late delivery. */
export function initialTickets(): Ticket[] {
  return [
    {
      id: 'CMP-4091',
      linked: 'Linked to REV-8841',
      priority: 'critical',
      title: 'Damaged Stoneware Chawan in Transit — Order #ORD-9842',
      customer: 'Rashmi De Silva',
      tier: 'Obsidian Tier',
      state: 'investigation',
      slaLabel: '1h 18m SLA remaining',
      slaTone: 'breach',
      assignee: 'Sarah J.',
      assigneeInitials: 'SJ',
      orderRef: 'ORD-9842',
      orderValue: 28800,
      product: 'The Everyday Matcha Ritual',
      ltv: 142500,
      orders: 4,
      risk: 'Low Risk • VIP Obsidian',
      carrierTrack: '#TRK-881920 (Colombo Exp)',
      events: [
        {
          kind: 'system',
          who: 'Sentiment Sentinel',
          initials: '',
          at: 'Today 09:15 AM',
          text: 'Today 09:15 AM — Sentiment Sentinel detected 2★ review with transit damage keywords; auto-created CMP-4091',
        },
        {
          kind: 'customer',
          who: 'Rashmi De Silva (via Storefront Review)',
          initials: 'RD',
          at: '09:16 AM',
          text: '"The ceremonial tea was amazing, but the handmade stoneware chawan had a hairline fracture when unboxed. Expected better protective foam packaging for LKR 25,000."',
          attachments: ['chawan_crack_01.jpg', 'package_box.jpg'],
        },
        {
          kind: 'internal',
          who: 'Internal Warehouse Check (Sarah J. - Senior Concierge)',
          initials: 'SJ',
          at: '09:40 AM',
          text: 'Checked warehouse dispatch logs. Box was packed by Station 3 on Oct 23. Kandy pottery batch #KW-90 may have thinner walls at rim. Alerted inventory supervisor. Approving zero-cost replacement without return friction.',
        },
        {
          kind: 'outbound',
          who: 'Aéthos Concierge (Outbound Email & SMS)',
          initials: '',
          at: '10:05 AM',
          text: 'Dear Rashmi, we sincerely apologize for this distressing experience. Our artisanal chawans are delicate and should arrive pristine. We have dispatched a brand new chawan via priority courier.',
        },
      ],
    },
    {
      id: 'CMP-4088',
      linked: 'Order #ORD-9810',
      priority: 'medium',
      title: 'Missing 100g Reserve Double Tin in Bundle',
      customer: 'Kavinda Perera',
      tier: 'Gold Tier',
      state: 'awaiting',
      slaLabel: 'On Track (SLA 4h)',
      slaTone: 'ontime',
      assignee: 'Marcus G.',
      assigneeInitials: 'MG',
      orderRef: 'ORD-9810',
      orderValue: 21400,
      product: 'Winter Solstice Ceremony',
      ltv: 68900,
      orders: 3,
      risk: 'Low Risk • Gold',
      carrierTrack: '#TRK-880744 (Kurunegala)',
      events: [
        { kind: 'system', who: 'Sentiment Sentinel', initials: '', at: 'Yesterday 14:02', text: 'Yesterday 14:02 — Order ticket raised from a 3★ review; contents short by one line item.' },
        { kind: 'customer', who: 'Kavinda Perera (via Inbound Call)', initials: 'KP', at: '14:20', text: '"The whisk and the bowl were there but the 100g reserve tin was missing from the carton."' },
        { kind: 'internal', who: 'Station Pick Audit (Marcus G.)', initials: 'MG', at: '15:11', text: 'Pick scan shows two of three lines confirmed. Requesting a photo of the carton inserts before dispatching the missing tin.' },
      ],
    },
    {
      id: 'CMP-4075',
      linked: 'Order #ORD-9799',
      priority: 'low',
      title: 'Delayed 24H Courier Delivery to Galle Fort',
      customer: 'Amanda Alwis',
      tier: 'Silver Tier',
      state: 'resolved',
      slaLabel: 'Closed 2h ago',
      slaTone: 'closed',
      assignee: 'Logistics Ops',
      assigneeInitials: 'LO',
      orderRef: 'ORD-9799',
      orderValue: 11200,
      product: 'Whisk Care & Maintenance Box',
      ltv: 34200,
      orders: 2,
      risk: 'Low Risk • Silver',
      carrierTrack: '#TRK-879310 (Galle)',
      events: [
        { kind: 'system', who: 'Sentiment Sentinel', initials: '', at: 'Oct 22 08:40', text: 'Oct 22 08:40 — Courier SLA breach detected on tracking feed; ticket opened automatically.' },
        { kind: 'outbound', who: 'Aéthos Concierge (Outbound Email & SMS)', initials: '', at: '09:05', text: 'Apologies for the delay — your parcel cleared the Galle depot and is out for delivery today before 2 PM.' },
        { kind: 'internal', who: 'Closed by Logistics Ops', initials: 'LO', at: 'Oct 22 16:30', text: 'Delivered and confirmed with the customer. Courier partner flagged for the regional review.' },
      ],
    },
  ];
}

const TICKET_TITLES = [
  'Glaze Speckling Reported Outside Spec',
  'Return Waybill Not Received After Pickup',
  'Whisk Bristles Shedding Into Tea',
  'Voucher Not Applied at Checkout',
  'Wrong Address Label Printed by Dock',
  'Perfume Atomiser Leaked in Transit',
];
const TICKET_CUSTOMERS = ['Sameera Bandara', 'Tharindu Perera', 'Yuki Tanaka', 'Chloe Wilson', 'Freddie Diaz', 'Oliver Grant'];
const TICKET_PLAN: { state: TicketState; priority: PriorityKey }[] = [
  { state: 'investigation', priority: 'critical' },
  { state: 'awaiting', priority: 'high' },
  { state: 'investigation', priority: 'medium' },
  { state: 'open', priority: 'critical' },
  { state: 'awaiting', priority: 'low' },
  { state: 'open', priority: 'medium' },
];

/** Six more grievances so the board holds nine, three critical and three under investigation. */
export function moreTickets(): Ticket[] {
  return TICKET_PLAN.map((plan, i) => {
    const s = seed(`cmp-${i}`);
    const name = TICKET_CUSTOMERS[i];
    const hours = PRIORITY_META[plan.priority].hours;
    // Remaining SLA time is drawn from the priority's own hour budget so labels stay credible.
    const left = 1 + (s % Math.max(1, hours - 1));
    // Ids walk down from CMP-4068 in steps of 3, clear of the authored 407x-409x block.
    return {
      id: `CMP-40${String(68 - i * 3).padStart(2, '0')}`,
      linked: `Order #ORD-${9690 + ((s >> 3) % 60)}`,
      priority: plan.priority,
      title: TICKET_TITLES[i],
      customer: name,
      tier: pick(['Gold Tier', 'Silver Tier', 'Bronze Tier', 'Obsidian Tier'], s >> 7),
      state: plan.state,
      slaLabel: `${left}h ${s % 60}m SLA remaining`,
      slaTone: 'ontime' as const,
      assignee: pick(['Sarah J.', 'Marcus G.', 'Logistics Ops', 'Ishara N.'], s >> 9),
      assigneeInitials: pick(['SJ', 'MG', 'LO', 'IN'], s >> 9),
      orderRef: `ORD-${9690 + ((s >> 3) % 60)}`,
      orderValue: 9000 + (s % 40) * 1200,
      product: pick(PRODUCTS, s >> 11).product,
      ltv: 18000 + (s % 30) * 4300,
      orders: 1 + (s % 7),
      risk: pick(['Low Risk', 'Medium Risk • Repeat Contact', 'Low Risk • VIP Obsidian'], s >> 13),
      carrierTrack: `#TRK-${870000 + (s % 9000)} (Regional)`,
      events: [
        { kind: 'system', who: 'Sentiment Sentinel', initials: '', at: 'Auto-created', text: `${TICKET_TITLES[i]} — raised from the storefront review queue and routed to the concierge desk.` },
        { kind: 'customer', who: `${name} (via Storefront Review)`, initials: name.split(' ').map((w) => w[0]).join(''), at: 'Inbound', text: pick(BODIES, s >> 2) },
        { kind: 'internal', who: `Concierge Note (${pick(['Sarah J.', 'Marcus G.', 'Ishara N.'], s >> 4)})`, initials: 'CN', at: 'Triage', text: 'Reviewed evidence, confirmed against the dispatch log and queued the resolution trigger.' },
      ],
    };
  });
}

/** The full board: 3 authored plus 6 generated grievances. */
export const ALL_TICKETS = () => [...initialTickets(), ...moreTickets()];

export const TICKET_PILLS: { key: string; label: string; test: (t: Ticket) => boolean }[] = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'critical', label: 'Critical', test: (t) => t.priority === 'critical' },
  { key: 'investigation', label: 'Under Investigation', test: (t) => t.state === 'investigation' },
];

/** Board sorts; the SLA tab floats breach rows first, then falls back to the newer ticket id. */
export const TICKET_SORTS: { key: string; label: string; cmp: (a: Ticket, b: Ticket) => number }[] = [
  {
    key: 'sla',
    label: 'SLA Urgency',
    cmp: (a, b) => (a.slaTone === 'breach' ? 0 : 1) - (b.slaTone === 'breach' ? 0 : 1) || b.id.localeCompare(a.id),
  },
  { key: 'newest', label: 'Newest Ticket', cmp: (a, b) => b.id.localeCompare(a.id) },
  { key: 'customer', label: 'Customer Name', cmp: (a, b) => a.customer.localeCompare(b.customer) },
];

/** Text match over a ticket's id, customer, order ref and title. */
export const matchesTicket = (t: Ticket, q: string) => {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return [t.id, t.customer, t.orderRef, t.title].join(' ').toLowerCase().includes(s);
};

/** SLA badge text colour: red on breach, green on track, grey once closed. */
export const slaToneClass = (tone: Ticket['slaTone']) =>
  tone === 'breach' ? 'text-[#BA1A1A]' : tone === 'ontime' ? 'text-emerald-600' : 'text-slate-400';

// ------------------------------------------------------------------ ticket composer

/** Composer tab labels; the selected index switches the draft, placeholder and send toast. */
export const COMPOSER_TABS = ['Reply to Customer (Email & WhatsApp)', 'Add Internal Team Note'] as const;

/** Quick-action buttons: icon is a screen-mapped glyph key and toast is the confirmation copy. */
export const RESOLUTION_TRIGGERS = [
  { key: 'replace', label: 'Dispatch Replacement Chawan (Zero Cost)', icon: 'truck', toast: 'Replacement chawan queued for zero-cost priority dispatch.' },
  { key: 'credit', label: 'Issue LKR 2,500 Goodwill Credit', icon: 'gift', toast: 'LKR 2,500 goodwill credit issued to the customer wallet.' },
  { key: 'waybill', label: 'Send Return Waybill', icon: 'message', toast: 'Return waybill sent to the customer by email and SMS.' },
] as const;

// Canned composer bodies; REPLIES.customer also seeds the ticket draft when the screen mounts.
export const REPLIES = {
  customer:
    'Yes absolutely Rashmi, our express courier will dispatch the replacement to Colombo 07 this afternoon with tracking ID #TRK-883011. You do not need to return the broken chawan. Thank you for your gracious patience!',
  internal: 'Noting for the workshop: batch #KW-90 rims are running thin. Pausing Station 3 foam spec and moving chawans to double-wall inserts from tomorrow.',
};

// ------------------------------------------------------------------ ticket intake form

/** Channel buttons on the intake form; icon keys are resolved to lucide components by the screen. */
export const INTAKE_CHANNELS = [
  { key: 'review', label: 'Storefront Review', icon: 'image' },
  { key: 'whatsapp', label: 'WhatsApp', icon: 'chat' },
  { key: 'call', label: 'Inbound Call', icon: 'phone' },
  { key: 'email', label: 'Direct Email', icon: 'mail' },
  { key: 'instagram', label: 'Instagram DM', icon: 'share' },
  { key: 'store', label: 'Flagship Store', icon: 'store' },
] as const;

/** Category options; note is surfaced as the field hint for the selected category. */
export const ISSUE_CATEGORIES = [
  { key: 'transit', label: 'Transit & Packaging Damage', note: 'Triggers automated notification to Colombo Fulfillment Dock.' },
  { key: 'defect', label: 'Product Defect & Quality', note: 'Routes to the Kandy workshop QA review board.' },
  { key: 'missing', label: 'Missing or Short Shipment', note: 'Opens a pick-scan audit against the dispatch station.' },
  { key: 'delivery', label: 'Courier & Delivery Delay', note: 'Escalates to the carrier account manager on the same day.' },
  { key: 'billing', label: 'Billing, Voucher or Refund', note: 'Copies the transactions desk on the finance thread.' },
  { key: 'other', label: 'General Enquiry', note: 'No automated downstream notification.' },
] as const;

export const ASSIGNEES = [
  'Sarah J. (Senior Concierge & QA Lead)',
  'Marcus G. (Growth Operations)',
  'Ishara N. (Fulfilment Desk)',
  'Logistics Ops (Carrier Team)',
  'Nadeesha P. (Storefront Experience)',
];

export const RESOLUTION_PATHS = [
  'Expedited Replacement + Courier Pickup',
  'Full Refund to Original Method',
  'Goodwill Credit Only',
  'Workshop Re-inspection',
  'No Action — Information Clarified',
];

/** Placeholder id shown while the ticket form holds an unsaved draft. */
export const DRAFT_TICKET_ID = 'CMP-4092';

/** Starting values for the intake form when it opens without a seed review. */
export const DEFAULT_TICKET = {
  customer: 'Rashmi De Silva',
  orderRef: '#ORD-9842 • The Everyday Matcha Ritual • LKR 29,300  Yesterday',
  unlinked: false,
  linkReview: true,
  channel: 'review' as (typeof INTAKE_CHANNELS)[number]['key'],
  category: 'transit' as (typeof ISSUE_CATEGORIES)[number]['key'],
  priority: 'critical' as PriorityKey,
  assignee: ASSIGNEES[0],
  pathway: RESOLUTION_PATHS[0],
  title: 'Hairline fracture on artisanal chawan bowl unboxed in Colombo 07',
  description:
    'Customer reported upon unpacking Order #ORD-9842 that the handmade artisanal chawan bowl was cracked down the side despite the bubble cushion intact. Inner seal of ceremonial matcha powder uncompromised. Customer requested a replacement ahead of a scheduled tea ceremony this Saturday.',
  files: ['chawan_crack_01.jpg', 'package_box.jpg'],
};

/** The members the ticket form's customer lookup can resolve; ltv is LKR. */
export const CUSTOMER_DIRECTORY = [
  { name: 'Rashmi De Silva', email: 'rashmi.d@zen.lk', city: 'Colombo 07', ltv: 142500, tier: 'Obsidian Tier' },
  { name: 'Dilan Wickremasinghe', email: 'dilan.wick@kandy.org', city: 'Kandy', ltv: 84000, tier: 'Gold Tier' },
  { name: 'Kavinda Perera', email: 'kavinda.p@mail.lk', city: 'Nugegoda', ltv: 68900, tier: 'Gold Tier' },
  { name: 'Elena Rostova', email: 'elena.r@atelier.co', city: 'Negombo', ltv: 41200, tier: 'Silver Tier' },
  { name: 'Amanda Alwis', email: 'amanda.alwis@web.lk', city: 'Galle Fort', ltv: 34200, tier: 'Silver Tier' },
];

// Pre-formatted order lines for the ticket form's association select.
export const ORDER_REFERENCES = [
  '#ORD-9842 • The Everyday Matcha Ritual • LKR 29,300  Yesterday',
  '#ORD-9810 • Winter Solstice Ceremony • LKR 21,400  Oct 23',
  '#ORD-9799 • Whisk Care & Maintenance Box • LKR 11,200  Oct 22',
  '#ORD-9764 • Artisanal Chawan Ceramic Tea Bowl • LKR 13,900  Oct 19',
];

// ------------------------------------------------------------------ export

/** Audit CSV column pack for reviews; cell() flattens one row to a string or number. */
export const REVIEW_COLUMNS: { key: string; label: string; cell: (r: ReviewRow) => string | number }[] = [
  { key: 'id', label: 'Review ID', cell: (r) => r.id },
  { key: 'customer', label: 'Customer', cell: (r) => r.name },
  { key: 'sku', label: 'SKU', cell: (r) => r.sku },
  { key: 'product', label: 'Product', cell: (r) => r.product },
  { key: 'rating', label: 'Rating', cell: (r) => r.stars },
  { key: 'status', label: 'Moderation', cell: (r) => MOD_META[r.status].label },
  { key: 'sentiment', label: 'Sentiment', cell: (r) => r.sentimentNote },
  { key: 'flags', label: 'Flagged Words', cell: (r) => r.flaggedWords.join(' | ') },
  { key: 'order', label: 'Order', cell: (r) => r.orderRef },
  { key: 'date', label: 'Submitted', cell: (r) => r.tsLabel },
];

/** Audit CSV column pack for the complaint board. */
export const TICKET_COLUMNS: { key: string; label: string; cell: (t: Ticket) => string | number }[] = [
  { key: 'id', label: 'Ticket', cell: (t) => `#${t.id}` },
  { key: 'priority', label: 'Priority', cell: (t) => PRIORITY_META[t.priority].label },
  { key: 'state', label: 'State', cell: (t) => STATE_META[t.state].label },
  { key: 'sla', label: 'SLA', cell: (t) => t.slaLabel },
  { key: 'title', label: 'Summary', cell: (t) => t.title },
  { key: 'customer', label: 'Customer', cell: (t) => t.customer },
  { key: 'assignee', label: 'Assignee', cell: (t) => t.assignee },
  { key: 'order', label: 'Order', cell: (t) => t.orderRef },
  { key: 'value', label: 'Order Value', cell: (t) => t.orderValue },
];

// RFC-4180 quoting: wrap every value in double quotes and double any embedded quote.
const csvCell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;

/** Serialises rows through cols into one CSV document: header line first, LF-separated lines. */
export const auditCsv = <T extends object>(rows: T[], cols: { label: string; cell: (r: T) => string | number }[]) =>
  [cols.map((c) => c.label).join(','), ...rows.map((r) => cols.map((c) => csvCell(c.cell(r))).join(','))].join('\n');
