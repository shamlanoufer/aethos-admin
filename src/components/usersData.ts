// Mock data module behind the Users directory (Users.tsx) and its UserDetail invite/edit screen, which together
// are its importers: seeded customer rows, the lifecycle/tier vocabulary, label formatters, and the lazy profile
// and audit-log factories. Records are seeded, not fetched and not random - initialUsers() derives every field
// from a row index via seed(), so a reload reproduces the same directory; USER_NOW freezes the clock at Oct 24 2024.
import { Order, fmtUsd, pick, seed } from './ordersData';
import { allOrders } from './refundsData';

// ------------------------------------------------------------------ vocabulary

/** The four account states the directory filters and chips display. */
export type Lifecycle = 'active' | 'pending' | 'inactive' | 'suspended';
/** Membership tier key: the free house account or one of the two premium VIP tiers. */
export type TierKey = 'standard' | 'vip1' | 'vip2';

/** Chip/dot classes and labels per lifecycle state; `short` is the compact table text, `label` the filter text. */
export const LIFECYCLE_META: Record<Lifecycle, { label: string; short: string; chip: string; dot: string }> = {
  active: { label: 'Active', short: 'Active', chip: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  pending: { label: 'Pending Verification', short: 'Pending', chip: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500' },
  inactive: { label: 'Inactive', short: 'Inactive', chip: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  suspended: { label: 'Suspended', short: 'Suspended', chip: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500' },
};

/** Filter/iteration order for the lifecycle states, matching the directory header tabs. */
export const LIFECYCLE_KEYS: Lifecycle[] = ['active', 'pending', 'inactive', 'suspended'];

/** Every premium account counts once against the VIP & Wholesale headline; B2B is a flag inside it. */
export const TIER_META: Record<TierKey, { label: string; program: string; badge: string; chip: string; multiplier: number; perk: string }> = {
  standard: {
    label: 'Standard Member',
    program: 'House Account',
    badge: 'Standard',
    chip: 'bg-slate-100 text-slate-600',
    multiplier: 1,
    perk: 'Standard members earn 1× loyalty points and reach the concierge desk through the published service window.',
  },
  vip1: {
    label: 'VIP Tier 1',
    program: 'Gold Reserve',
    badge: 'VIP TIER 1',
    chip: 'bg-[#094777]/8 text-[#094777]',
    multiplier: 1.5,
    perk: 'VIP Tier 1 members earn 1.5× loyalty points, receive complimentary returns courier pickup, and get early access to seasonal lookbooks.',
  },
  vip2: {
    label: 'VIP Tier 2',
    program: 'Silver Premier',
    badge: 'VIP TIER 2',
    chip: 'bg-[#094777]/8 text-[#094777]',
    multiplier: 2,
    perk: 'VIP Tier 2 grants complimentary express courier shipping on orders over $150, concierge checkout support, and a 48-hour head-start on Seasonal Collection drops.',
  },
};

/** Tier options in ascending privilege order; feeds the role dropdown in UserDetail. */
export const TIER_KEYS: TierKey[] = ['standard', 'vip1', 'vip2'];

/** Locale display options for the profile language/currency selects; the values are display strings, not ISO codes. */
export const LANGUAGES = ['English (US)', 'English (UK)', 'Sinhala (LK)', 'French (FR)', 'Arabic (AE)', 'Korean (KR)', 'German (DE)'];
export const CURRENCIES = ['USD ($)', 'LKR (Rs)', 'GBP (£)', 'EUR (€)', 'AED (د.إ)'];

/** Predefined segment names offered as one-click additions in UserDetail, and sampled by segmentsOf(). */
export const SEGMENT_POOL = [
  'Spring 2025 Luxury',
  'High LTV',
  'Pacific NW Region',
  'Early Tech Adopter',
  'Corporate Gifting',
  'Concierge Support',
  'Repeat Fragrance',
  'Holiday Rush Buyers',
  'EU VAT Registered',
  'Seasonal Drop Waitlist',
];

// ------------------------------------------------------------------ time helpers

// All date formatters below read UTC getters, so the Date.UTC-built seeded stamps render identically in any timezone.
const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');

/** Console clock — shared with the recovery desk so relative labels agree across screens. */
export const USER_NOW = Date.UTC(2024, 9, 24, 15, 3);

/** Full join date, e.g. "May 12, 2023"; also prints the latest-order line in UserDetail. */
export const joinedLabel = (ms: number) => {
  const d = new Date(ms);
  return `${LONG_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
};

/** Compact 12-hour stamp, e.g. "Oct 24, 03:15 PM". */
export const shortStamp = (ms: number) => {
  const d = new Date(ms);
  const h = d.getUTCHours();
  return `${SHORT_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${pad((h % 12) || 12)}:${pad(d.getUTCMinutes())} ${h >= 12 ? 'PM' : 'AM'}`;
};

/** Audit-feed stamp pinned to UTC, e.g. "Oct 24, 15:03 UTC". */
export const utcLabel = (ms: number) => {
  const d = new Date(ms);
  return `${SHORT_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
};

/** Whole days between the console clock and ms (86400000 = ms/day), the basis for Today/Yesterday labels. */
const daysBack = (ms: number) => Math.floor((USER_NOW - ms) / 86400000);

/** "Today"/"Yesterday" with a time for recent events, otherwise fall back to shortStamp. */
export const relativeStamp = (ms: number) => {
  const back = daysBack(ms);
  const d = new Date(ms);
  const time = `${pad((d.getUTCHours() % 12) || 12)}:${pad(d.getUTCMinutes())} ${d.getUTCHours() >= 12 ? 'PM' : 'AM'}`;
  if (back <= 0) return `Today, ${time}`;
  if (back === 1) return `Yesterday, ${time}`;
  return shortStamp(ms);
};

/** Recency sentence from the whole-months-since-last-order figure (null means the account never ordered). */
export const lastOrderLabel = (mons: number | null) =>
  mons === null ? 'No orders placed yet' : mons < 1 ? 'Last order this month' : `Last order ${mons}m ago`;

/** Up to two leading letters for the avatar monogram, skipping words that do not start with a letter. */
export const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter((w) => /[A-Za-z]/.test(w[0] ?? ''))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

const TONES = [
  'bg-[#094777]/10 text-[#094777]',
  'bg-orange-100 text-orange-700',
  'bg-indigo-100 text-indigo-700',
  'bg-rose-100 text-rose-700',
  'bg-emerald-100 text-emerald-700',
];

/** Avatar pastel class, chosen deterministically from the account key. */
export const toneFor = (key: string) => pick(TONES, seed(`${key}-tone`) >> 3);

// ------------------------------------------------------------------ rows

/** One saved courier destination on an account; `mirrors` marks a billing row that copies the shipping address. */
export interface Address {
  id: string;
  kind: 'shipping' | 'billing';
  name: string;
  line1: string;
  city: string;
  region: string;
  postal: string;
  country: string;
  cass: boolean;
  mirrors: boolean;
}

/** The full editable record behind the Basic Profile / Access & Security / Addresses / Segments cards. */
export interface Profile {
  first: string;
  last: string;
  email: string;
  phone: string;
  company: string;
  language: string;
  currency: string;
  notes: string;
  smsOptIn: boolean;
  twoFactor: boolean;
  backupCodes: number;
  rotation: boolean;
  rotationAgo: string;
  token: string;
  tokenScope: string;
  addresses: Address[];
  segments: string[];
}

/** One directory row; the `order*` fields snapshot the account's latest order, `profile`/`events` are filled lazily. */
export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: Lifecycle;
  tier: TierKey;
  b2b: boolean;
  verified: boolean;
  orders: number;
  ltv: number;
  disputes: number;
  loyalty: number;
  joinedTs: number;
  lastOrderMons: number | null;
  geo: string;
  channel: string;
  orderId: string;
  orderNum: string;
  orderTs: number;
  /** Latest-order total as pseudo-USD; ordersData keeps totals in LKR, so it is divided by a fixed 260 before printing. */
  orderValue: number;
  /** Payment rail label surfaced in the audit "Order Placed" row. */
  orderRail: string;
  /** Profile photo as a src. Set only by an administrator at account creation; storefront accounts fall back to CUSTOMER_PHOTOS. */
  avatar?: string;
  profile?: Profile;
  events?: UserEvent[];
}

/**
 * Mirrored portraits for accounts the shopper already gave a photo, keyed by account id. The console never writes
 * these - it only shows what the storefront holds - so an administrator can open a photo but not replace it. Each
 * entry needs the file present in public/assets/customers/ (the path is fetched as-is, so a missing file silently
 * falls back to the monogram). Accounts not listed here render their monogram, which is what an account without a
 * photo should look like. Add a shopper's portrait with one line plus one file.
 */
export const CUSTOMER_PHOTOS: Record<string, string> = {
  'USR-98241': '/assets/customers/usr-98241.png',
};

/** The photo to draw for an account: the administrator's upload wins, then the mirrored storefront portrait. */
export const photoOf = (u: User): string => u.avatar || CUSTOMER_PHOTOS[u.id] || '';

/**
 * Who owns that picture. 'storefront' means the shopper set it on their own account, so the console mirrors it read
 * only; 'admin' means the console staged it while creating the account and may still replace it; 'none' is a monogram.
 */
export const photoOwner = (u: User): 'admin' | 'storefront' | 'none' => (u.avatar ? 'admin' : CUSTOMER_PHOTOS[u.id] ? 'storefront' : 'none');

/** One append-only audit-log row; `icon` picks the glyph and `tone` the chip color in the ledger. */
export interface UserEvent {
  id: string;
  title: string;
  body: string;
  time: string;
  tone: 'navy' | 'slate' | 'emerald' | 'rose' | 'amber';
  icon: 'cart' | 'roles' | 'pin' | 'key' | 'fingerprint' | 'shield' | 'mail' | 'ban';
  auditId?: string;
}

// ------------------------------------------------------------------ head rows (mock verbatim)

/** Authored shape of a directory leader; the extra `address`/`mons`/`order` fields expand into User + Profile below. */
interface Head {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: Lifecycle;
  tier: TierKey;
  b2b: boolean;
  orders: number;
  ltv: number;
  loyalty?: number;
  joined: number;
  mons: number;
  order: string;
  notes: string;
  company: string;
  segments: string[];
  address: [string, string, string, string];
}

/** The seven hand-authored leaders pinned to the top of the directory; the remaining 28,485 rows are generated. */
const HEAD: Head[] = [
  {
    id: 'USR-98241',
    name: 'Julian Vance',
    email: 'julian.vance@example.com',
    phone: '+1 (555) 389-2041',
    status: 'active',
    tier: 'vip2',
    b2b: true,
    orders: 18,
    ltv: 4850,
    loyalty: 1420,
    joined: Date.UTC(2023, 4, 12, 9, 12),
    mons: 12,
    order: '#ORD-9824',
    company: 'Vance & Co Studio',
    notes: 'High-value repeat client, prefers eco-friendly packaging and priority DHL courier. Requested custom wholesale line-sheet preview for Autumn 2025.',
    segments: ['Spring 2025 Luxury', 'High LTV', 'Pacific NW Region', 'Early Tech Adopter'],
    address: ['742 Evergreen Terrace', 'Springfield', 'OR', '97477'],
  },
  {
    id: 'USR-98232',
    name: 'Alice Brown',
    email: 'alice.brown@example.com',
    phone: '+1 (555) 987-6543',
    status: 'inactive',
    tier: 'standard',
    b2b: false,
    orders: 10,
    ltv: 3200,
    joined: Date.UTC(2022, 2, 15, 11, 4),
    mons: 18,
    order: '#ORD-9823',
    company: 'Northwind Interiors',
    notes: 'Dormant since the spring capsule. Re-engagement email bounced twice — confirm the address before the next drop.',
    segments: ['Repeat Fragrance', 'Holiday Rush Buyers'],
    address: ['18 Cedar Court, Apt 4B', 'Brooklyn', 'NY', '11201'],
  },
  {
    id: 'USR-98227',
    name: 'Michael Smith',
    email: 'michael.smith@example.com',
    phone: '+1 (555) 123-4567',
    status: 'active',
    tier: 'vip1',
    b2b: true,
    orders: 25,
    ltv: 6750,
    joined: Date.UTC(2023, 0, 5, 16, 40),
    mons: 4,
    order: '#ORD-9822',
    company: 'TechCorp Labs',
    notes: 'Corporate gifting account · PO approvals routed through finance@techcorp.lk each quarter.',
    segments: ['Corporate Gifting', 'High LTV', 'Early Tech Adopter'],
    address: ['400 Harrison Blvd, Suite 12', 'Seattle', 'WA', '98101'],
  },
  {
    id: 'USR-98219',
    name: 'Katherine Taylor',
    email: 'katherine.taylor@example.com',
    phone: '+1 (555) 111-2222',
    status: 'active',
    tier: 'standard',
    b2b: false,
    orders: 15,
    ltv: 5400,
    joined: Date.UTC(2023, 3, 20, 10, 25),
    mons: 1,
    order: '#ORD-9821',
    company: 'Atelier Taylor',
    notes: 'Requested gift wrap and a handwritten note card on every dispatch.',
    segments: ['Spring 2025 Luxury', 'Seasonal Drop Waitlist'],
    address: ['77 Marlborough Street', 'Boston', 'MA', '02116'],
  },
  {
    id: 'USR-98210',
    name: 'Peter Hall',
    email: 'peter.hall@example.com',
    phone: '+1 (555) 333-4444',
    status: 'inactive',
    tier: 'standard',
    b2b: false,
    orders: 8,
    ltv: 2800,
    joined: Date.UTC(2021, 1, 10, 14, 8),
    mons: 21,
    order: '#ORD-9820',
    company: '',
    notes: 'Moved to a new billing address twice in 2023 · card expired on file.',
    segments: ['Holiday Rush Buyers'],
    address: ['2201 Lakeshore Drive', 'Chicago', 'IL', '60614'],
  },
  {
    id: 'USR-98204',
    name: 'Sophia Ramirez',
    email: 'sophia.ramirez@example.com',
    phone: '+1 (555) 555-6666',
    status: 'active',
    tier: 'vip2',
    b2b: true,
    orders: 30,
    ltv: 7500,
    joined: Date.UTC(2023, 2, 30, 9, 55),
    mons: 2,
    order: '#ORD-9819',
    company: 'Ramirez & Sons',
    notes: 'Top decile lifetime value · concierge desk handles her alterations requests directly.',
    segments: ['High LTV', 'Concierge Support', 'Spring 2025 Luxury'],
    address: ['915 Ocean Avenue, Unit 6', 'Santa Monica', 'CA', '90401'],
  },
  {
    id: 'USR-98198',
    name: 'David Brown',
    email: 'david.brown@example.com',
    phone: '+1 (555) 777-8888',
    status: 'inactive',
    tier: 'standard',
    b2b: false,
    orders: 5,
    ltv: 1600,
    joined: Date.UTC(2021, 0, 15, 13, 2),
    mons: 34,
    order: '#ORD-9818',
    company: '',
    notes: 'One support ticket open about a sizing exchange; resolved, no refund issued.',
    segments: ['Repeat Fragrance'],
    address: ['55 Peachtree Center Ave NE', 'Atlanta', 'GA', '30303'],
  },
];

// ------------------------------------------------------------------ row factory

// Word pools the generator indexes into a per-row seed to name, place and price each account deterministically.
const FIRST = [
  'Marcus', 'Elena', 'David', 'Sophia', 'Arthur', 'Chloe', 'Priya', 'Omar', 'Ingrid', 'Rafael', 'Aisha', 'Lucas', 'Mei', 'Tobias', 'Zara', 'Nadia',
  'Julian', 'Camille', 'Rohan', 'Isla', 'Victor', 'Amara', 'Felix', 'Yuki', 'Harriet', 'Diego', 'Layla', 'Anton', 'Sofia', 'Ezra', 'Mira', 'Gideon',
  'Talia', 'Hugo', 'Noor', 'Emil', 'Rosa', 'Kenji', 'Ada', 'Bruno', 'Cora', 'Devon', 'Esme', 'Farid', 'Greta', 'Hana', 'Ivo', 'Juno',
];
const LAST = [
  'Sterling', 'Rostova', 'Vance', 'Al-Mansoor', 'Pendelton', 'Dupont', 'Park', 'Nair', 'Haddad', 'Larsen', 'Moreno', 'Bello', 'Bianchi', 'Tan',
  'Kruger', 'Iqbal', 'Whitmore', 'Okafor', 'Delacroix', 'Marchetti', 'Navarre', 'Aldridge', 'Kowalski', 'Ferreira', 'Novak', 'Sandoval', 'Haigh',
  'Vermeer', 'Castellanos', 'Ainsworth', 'Boucher', 'Rasmussen', 'Salim', 'Thibodeaux', 'Ueda', 'Vasquez', 'Wren', 'Ximenes', 'Yarborough', 'Zeller',
  'Ashcombe', 'Brannigan', 'Cortez', 'Dunmore', 'Eastwick', 'Fontaine', 'Gallagher', 'Hartley',
];
const DOMAINS = ['example.com', 'luxury.io', 'designworks.co', 'techcorp.lk', 'globaltrade.ae', 'heritage.uk', 'atelier-paris.fr', 'seoul-crafts.kr', 'northwind.co', 'meridian.us', 'brightwater.co', 'kestrel.design'];
const GEOS = ['Oregon, US', 'New York, US', 'Washington, US', 'Massachusetts, US', 'Illinois, US', 'California, US', 'Georgia, US', 'London, UK', 'Dubai, AE', 'Colombo, LK', 'Paris, FR', 'Seoul, KR'];
const CHANNELS = ['Direct Web Storefront Sign-up', 'iOS App', 'Android App', 'Retail POS · One Galle Face', 'Clienteling Associate', 'Referral · Concierge Desk'];
const RAILS = ['Stripe (Apple Pay)', 'Stripe (Visa)', 'Adyen (Mastercard)', 'PayHere (Visa)', 'Koko BNPL', 'Aéthos Wallet'];
const STREETS = ['Evergreen Terrace', 'Marlow Lane', 'Ocean Avenue', 'Chestnut Row', 'Kingsway Mews', 'Battery Place', 'Willow Bend', 'Crescent Drive'];
const CITIES: [string, string][] = [
  ['Springfield', 'OR'], ['Portland', 'OR'], ['Seattle', 'WA'], ['Brooklyn', 'NY'], ['Boston', 'MA'], ['Chicago', 'IL'], ['Austin', 'TX'], ['Denver', 'CO'],
  ['San Diego', 'CA'], ['Atlanta', 'GA'], ['Miami', 'FL'], ['Nashville', 'TN'],
];
const CITY_ZIP: Record<string, string> = {
  Springfield: '97477', Portland: '97205', Seattle: '98101', Brooklyn: '11201', Boston: '02108', Chicago: '60601', Austin: '78701', Denver: '80202',
  'San Diego': '92101', Atlanta: '30303', Miami: '33101', Nashville: '37201',
};

/** Small linear-congruential PRNG stepped `len` times from `n`, emitted as lowercase hex; used only to build tokens. */
const hex = (n: number, len: number) => {
  let out = '';
  let v = n | 1;
  for (let i = 0; i < len; i += 1) {
    v = (Math.imul(v, 1103515245) + 12345) | 0;
    out += '0123456789abcdef'[(v >>> 13) & 15];
  }
  return out;
};

/** Stable per-account client token; regenerating it is a revocable security action. */
export const tokenFor = (key: string) => `aet_live_${hex(seed(`${key}-t1`), 16)}${hex(seed(`${key}-t2`), 16)}`;

/** Test-NET (RFC 5737) order IP derived from a seed, so audit bodies carry a plausible but never-routable address. */
const ipFor = (s: number) => `192.0.2.${1 + (s % 250)}`;

/** Builds one generated account; every field derives from seed(`usr-${i}`), so the same index always yields the same row. */
function makeUser(i: number, order: Order, flags: { status: Lifecycle; tier: TierKey; b2b: boolean; first: boolean }): User {
  const s = seed(`usr-${i}`);
  // Each right-shift (s >> k) draws a different slice of the same seed for a different field.
  const first = pick(FIRST, s >> 2);
  const last = pick(LAST, s >> 7);
  const name = `${first} ${last}`;
  // A slice of unverified sign-ups never converted, which keeps the "no orders placed" filter honest.
  const never = flags.status === 'pending' && s % 3 === 0;
  const orders = flags.first ? 1 : never ? 0 : 2 + (s % 29);
  // Lifetime value is the order count times a seeded unit price, rounded to the nearest 50 USD.
  const ltv = Math.round((orders * (210 + (s % 140))) / 50) * 50;
  const mons = flags.status === 'active' ? 1 + (s % 6) : flags.status === 'pending' ? 2 + (s % 8) : 9 + (s % 30);
  // order.total is in LKR; the /260 below fakes a USD figure that fmtUsd later prints on the audit row.
  return {
    id: `USR-${98197 - i}`,
    name,
    email: `${first.toLowerCase()}.${last.toLowerCase().replace(/[^a-z]/g, '')}@${pick(DOMAINS, s >> 11)}`,
    phone: `+1 (555) ${100 + (s % 899)}-${1000 + ((s >> 4) % 8999)}`,
    status: flags.status,
    tier: flags.first ? 'standard' : flags.tier,
    b2b: flags.first ? false : flags.b2b,
    verified: flags.status !== 'pending',
    orders,
    ltv,
    disputes: orders && s % 17 === 0 ? 1 + (s % 2) : 0,
    loyalty: Math.round((ltv * TIER_META[flags.first ? 'standard' : flags.tier].multiplier) / 10) * 10,
    joinedTs: USER_NOW - (s % 1400) * 86400000 - (s % 86400) * 1000,
    lastOrderMons: orders ? mons : null,
    geo: pick(GEOS, s >> 9),
    channel: pick(CHANNELS, s >> 13),
    orderId: order.id,
    orderNum: order.num,
    orderTs: order.ts,
    orderValue: Math.round(order.total / 260),
    orderRail: pick(RAILS, s >> 6),
  };
}

const REGION_NAME: Record<string, string> = {
  OR: 'Oregon', NY: 'New York', WA: 'Washington', MA: 'Massachusetts', IL: 'Illinois', CA: 'California', GA: 'Georgia', FL: 'Florida', TX: 'Texas', CO: 'Colorado', TN: 'Tennessee',
};

/** Expands a hand-authored Head row into a User, keeping its fields verbatim and binding the order by number. */
function headUser(h: Head, order: Order): User {
  return {
    id: h.id,
    name: h.name,
    email: h.email,
    phone: h.phone,
    status: h.status,
    tier: h.tier,
    b2b: h.b2b,
    verified: true,
    orders: h.orders,
    ltv: h.ltv,
    disputes: 0,
    loyalty: h.loyalty ?? Math.round((h.ltv * TIER_META[h.tier].multiplier) / 10) * 10,
    joinedTs: h.joined,
    lastOrderMons: h.mons,
    geo: `${REGION_NAME[h.address[2]] ?? h.address[2]}, US`,
    channel: 'Direct Web Storefront Sign-up',
    orderId: order.id,
    orderNum: order.num,
    orderTs: order.ts,
    orderValue: Math.round(order.total / 260),
    orderRail: 'Stripe (Apple Pay)',
  };
}

/**
 * Bucket plan that reproduces the mock readouts: 28,492 registered, 24,180 active (84.8%),
 * 1,420 premium accounts (of which 1,230 carry a B2B flag), 4,890 single-order buyers,
 * 142 dormant · suspended, and an All Customers directory of 28,350.
 */
const TOTAL = 28492;
const HEAD_N = HEAD.length;
const GEN = TOTAL - HEAD_N;
const STATUS_PLAN: [Lifecycle, number][] = [
  ['active', 24176],
  ['pending', 4170],
  ['inactive', 101],
  ['suspended', 38],
];
const VIP_TOTAL = 1417;
/** Three of the seven directory leaders already carry a B2B flag, so the generated plan covers the rest. */
const B2B_TOTAL = 1227;
const FIRST_TOTAL = 4890;

/** Distributes `count` evenly across the GEN generated slots, returning the indices that should carry the flag. */
const spread = (count: number) => Array.from({ length: count }, (_, k) => Math.floor((k * GEN) / count));

/**
 * Rebuilds the whole directory: the seven authored leaders followed by GEN generated rows, newest-joined first.
 * Status is laid out in contiguous blocks (STATUS_PLAN), while VIP, B2B and first-buyer flags are spread evenly;
 * the totals are chosen so the counts reproduce the KPI readouts in the bucket-plan comment above.
 */
export function initialUsers(): User[] {
  const orders = allOrders();
  const byNum = new Map(orders.map((o) => [o.num, o]));
  const head = HEAD.map((h) => {
    const u = headUser(h, byNum.get(h.order) ?? orders[0]);
    return { ...u, profile: headProfile(h, u) };
  });

  const vipIdx = new Set(spread(VIP_TOTAL));
  const vipList = [...vipIdx].sort((a, b) => a - b);
  const b2bIdx = new Set(vipList.slice(0, B2B_TOTAL));
  // A single-order buyer cannot also hold a premium tier, so first-time flags only land on standard accounts.
  const standardPool: number[] = [];
  for (let i = 0; i < GEN; i += 1) if (!vipIdx.has(i)) standardPool.push(i);
  const firstIdx = new Set(
    Array.from({ length: FIRST_TOTAL }, (_, k) => standardPool[Math.floor((k * standardPool.length) / FIRST_TOTAL)])
  );

  // Contiguous walk: index i lands inside whichever STATUS_PLAN band it falls in.
  const statusAt = (i: number): Lifecycle => {
    let left = i;
    for (const [status, count] of STATUS_PLAN) {
      if (left < count) return status;
      left -= count;
    }
    return 'active';
  };

  const generated: User[] = [];
  for (let i = 0; i < GEN; i += 1) {
    const isVip = vipIdx.has(i);
    // Bind a real order to each row by hashing the index, so orderNum/orderTs line up with the refundsData catalog.
    generated.push(
      makeUser(i, orders[(seed(`usr-bind-${i}`) >> 3) % orders.length], {
        status: statusAt(i),
        tier: isVip ? (i % 3 === 0 ? 'vip2' : 'vip1') : 'standard',
        b2b: b2bIdx.has(i),
        first: firstIdx.has(i),
      })
    );
  }
  generated.sort((a, b) => b.joinedTs - a.joinedTs);
  return [...head, ...generated];
}

// ------------------------------------------------------------------ segment pills

/** Directory quick-filter tabs; `test` is the predicate Users.tsx runs over every row. */
export const SEGMENT_PILLS: { key: string; label: string; test: (u: User) => boolean }[] = [
  { key: 'all', label: 'All Customers', test: () => true },
  { key: 'vip', label: 'VIP Shoppers', test: (u) => u.tier !== 'standard' },
  { key: 'b2b', label: 'Wholesale / B2B', test: (u) => u.b2b },
  { key: 'first', label: 'First-Time Buyers', test: (u) => u.orders === 1 },
  { key: 'dormant', label: 'Dormant / Inactive', test: (u) => u.status === 'inactive' || u.status === 'suspended' },
];

/** "Joined" date-range filter entries; `days` is the lookback window (0 = all time). */
export const joinedWindows: { key: string; label: string; days: number }[] = [
  { key: 'all', label: 'Joined: All Time', days: 0 },
  { key: '30', label: 'Joined: Last 30 Days', days: 30 },
  { key: '90', label: 'Joined: Last 90 Days', days: 90 },
  { key: '365', label: 'Joined: Last 12 Months', days: 365 },
];

/** Tier dropdown predicate: 'wholesale' tests the B2B flag, any other key matches the tier id directly. */
export const tierFilter = (u: User, key: string) =>
  key === 'all' ? true : key === 'wholesale' ? u.b2b : u.tier === key;

/** Customer Tier dropdown entries, including the synthetic 'wholesale' key that tierFilter resolves. */
export const tierOptions: { key: string; label: string }[] = [
  { key: 'all', label: 'Customer Tier: All Tiers' },
  { key: 'standard', label: 'Customer Tier: Standard' },
  { key: 'vip1', label: 'Customer Tier: VIP Tier 1' },
  { key: 'vip2', label: 'Customer Tier: VIP Tier 2' },
  { key: 'wholesale', label: 'Customer Tier: Wholesale / B2B' },
];

/** Account Status dropdown: 'all' plus one entry per lifecycle key, labeled from LIFECYCLE_META. */
export const statusOptions: { key: string; label: string }[] = [
  { key: 'all', label: 'Account Status: All Statuses' },
  ...LIFECYCLE_KEYS.map((k) => ({ key: k, label: `Account Status: ${LIFECYCLE_META[k].label}` })),
];

// ------------------------------------------------------------------ lazy detail factories

const NOTES = [
  'Prefers courier delivery before the weekend · flagged to the dispatch desk.',
  'Requested invoice in the company name for expense claims.',
  'Two sizing exchanges on record; keep the fit guide link in the follow-up.',
  'Concierge desk handled a gift-wrapping request at the last drop.',
  'Marketing consent verified through the storefront preference centre.',
];

/** Cheap enough to run inside the directory filter, which scans every row on each keystroke. */
export const segmentsOf = (u: User): string[] => {
  const s = seed(`${u.id}-seg`);
  const out = [
    ...(u.tier !== 'standard' ? ['High LTV'] : []),
    ...Array.from({ length: 1 + (s % 3) }, (_, k) => pick(SEGMENT_POOL, (s >> (k * 3)) % SEGMENT_POOL.length)),
  ];
  return out.filter((v, i, arr) => arr.indexOf(v) === i).slice(0, 4);
};

/** Lazily synthesizes a Profile for a generated account; never runs for the seven hand-authored head rows. */
export function defaultProfile(u: User): Profile {
  const s = seed(`${u.id}-p`);
  const [first, last] = [u.name.split(' ')[0], u.name.split(' ').slice(1).join(' ')];
  const city = pick(CITIES, s >> 3);
  const addr: Address = {
    id: `${u.id}-a1`,
    kind: 'shipping',
    name: u.name,
    line1: `${1 + (s % 900)} ${pick(STREETS, s >> 5)}`,
    city: city[0],
    region: city[1],
    postal: CITY_ZIP[city[0]] ?? '90001',
    country: 'United States',
    cass: true,
    mirrors: false,
  };
  return {
    first,
    last,
    email: u.email,
    phone: u.phone,
    company: u.b2b ? `${last} & ${pick(['Co', 'Sons', 'Partners', 'Studio'], s >> 8)}` : '',
    language: pick(LANGUAGES, s >> 2),
    currency: pick(CURRENCIES, s >> 4),
    notes: pick(NOTES, s >> 6),
    smsOptIn: s % 2 === 0,
    twoFactor: u.tier !== 'standard' || s % 3 === 0,
    backupCodes: 1 + (s % 8),
    rotation: false,
    rotationAgo: `Last updated ${1 + (s % 90)} days ago`,
    token: tokenFor(u.id),
    tokenScope: 'Read / Checkout Scope',
    addresses: [addr],
    segments: segmentsOf(u),
  };
}

/** Hand-authored Profile for a Head row: a shipping address plus a billing row that mirrors it. */
export const headProfile = (h: Head, u: User): Profile => ({
  first: u.name.split(' ')[0],
  last: u.name.split(' ').slice(1).join(' '),
  email: u.email,
  phone: u.phone,
  company: h.company,
  language: 'English (US)',
  currency: 'USD ($)',
  notes: h.notes,
  smsOptIn: true,
  twoFactor: true,
  backupCodes: 3,
  rotation: false,
  rotationAgo: 'Last updated 4 days ago',
  token: h.id === 'USR-98241' ? 'aet_live_9482bf7a01c900e234857bdf1104e1' : tokenFor(u.id),
  tokenScope: 'Read / Checkout Scope',
  addresses: [
    { id: `${h.id}-a1`, kind: 'shipping', name: u.name, line1: h.address[0], city: h.address[1], region: h.address[2], postal: h.address[3], country: 'United States', cass: true, mirrors: false },
    { id: `${h.id}-a2`, kind: 'billing', name: u.name, line1: h.address[0], city: h.address[1], region: h.address[2], postal: h.address[3], country: 'United States', cass: false, mirrors: true },
  ],
  segments: h.segments,
});

/** Profile accessor: the stored one when present, otherwise the lazily generated default. */
export const profileFor = (u: User): Profile => u.profile ?? defaultProfile(u);

/** Average order value in USD; 0 for accounts that have never ordered (guards the divide). */
export const aov = (u: User) => (u.orders ? u.ltv / u.orders : 0);
/** Disputes as a percentage of orders; 0 for zero-order accounts. */
export const refundRate = (u: User) => (u.orders ? (u.disputes / u.orders) * 100 : 0);

/** Synthesizes the account's audit trail newest-first, derived from seed so it is stable across renders. */
export function auditFor(u: User, order: Order | null): UserEvent[] {
  const s = seed(`${u.id}-log`);
  const p = profileFor(u);
  // Built newest first (e5 order -> e1 created); entries are conditional, so sparse accounts show fewer rows.
  const out: UserEvent[] = [];
  if (order) {
    out.push({
      id: `${u.id}-e5`,
      title: `Order Placed (${u.orderNum})`,
      body: `Value: ${fmtUsd(u.orderValue)} · Payment: ${u.orderRail} · IP: ${ipFor(s)} (${u.geo})`,
      time: utcLabel(order.ts),
      tone: 'emerald',
      icon: 'cart',
    });
  }
  // Premium accounts carry a role-promotion row; the origin tier shown is the step below the current one.
  if (u.tier !== 'standard') {
    out.push({
      id: `${u.id}-e4`,
      title: 'User Profile Role Updated',
      body: `Role promoted from '${TIER_META[u.tier === 'vip2' ? 'vip1' : 'standard'].label}' to '${TIER_META[u.tier].label}' by Administrator Marcus George · Audit ID #AUD-${99100 + (s % 899)}`,
      time: 'Today, 11:15 UTC',
      tone: 'navy',
      icon: 'roles',
      auditId: `#AUD-${99100 + (s % 899)}`,
    });
  }
  const addr = p.addresses[0];
  if (addr) {
    out.push({
      id: `${u.id}-e3`,
      title: 'Shipping Destination Added',
      body: `Registered residential address: ${addr.line1}, ${addr.city}, ${addr.region} ${addr.postal}`,
      time: 'Yesterday, 19:40 UTC',
      tone: 'slate',
      icon: 'pin',
    });
  }
  if (p.twoFactor) {
    out.push({
      id: `${u.id}-e2`,
      title: 'Password Successfully Changed',
      body: 'Triggered via Self-Service Portal · Challenge 2FA OTP Verified',
      time: utcLabel(u.joinedTs + 240 * 86400000),
      tone: 'slate',
      icon: 'key',
    });
  }
  out.push({
    id: `${u.id}-e1`,
    title: 'Account Created',
    body: `Origin: ${u.channel} · Campaign attribution: '${pick(['Summer Solstice Curations', 'Autumn Capsule Preview', 'Heritage Monogram Drop'], s >> 5)}'`,
    time: utcLabel(u.joinedTs),
    tone: 'slate',
    icon: 'fingerprint',
  });
  // Stored events (suspensions, token revokes, ...) sit above the seeded history.
  return [...(u.events ?? []), ...out];
}

/** Next USR-nnnnn after the highest numeric id in the directory; the id parse is floored at 98000. */
export const nextUserId = (list: User[]) => {
  const top = list.reduce((m, u) => Math.max(m, Number(u.id.replace(/\D/g, '').slice(0, 5)) || 0), 98000);
  return `USR-${top + 1}`;
};

/** Column headers offered by the directory CSV export; the keys are consumed by cellFor(). */
export const EXPORT_COLUMNS: { key: string; label: string }[] = [
  { key: 'id', label: 'User ID' },
  { key: 'name', label: 'Customer' },
  { key: 'email', label: 'Primary Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'tier', label: 'Authorization Tier' },
  { key: 'status', label: 'Lifecycle Status' },
  { key: 'orders', label: 'Orders' },
  { key: 'ltv', label: 'Lifetime Value (USD)' },
  { key: 'joined', label: 'Acquisition Date' },
  { key: 'segments', label: 'Segments' },
];

/** Flattens one User to its export cell for a column key; the default branch emits the joined segment list. */
export const cellFor = (u: User, key: string) => {
  const p = profileFor(u);
  switch (key) {
    case 'id':
      return u.id;
    case 'name':
      return u.name;
    case 'email':
      return u.email;
    case 'phone':
      return u.phone;
    case 'tier':
      // The B2B flag outranks the plain tier label in the export.
      return u.b2b ? 'Wholesale / B2B' : TIER_META[u.tier].label;
    case 'status':
      return LIFECYCLE_META[u.status].label;
    case 'orders':
      return String(u.orders);
    case 'ltv':
      return String(u.ltv);
    case 'joined':
      return joinedLabel(u.joinedTs);
    default:
      return p.segments.join(' · ');
  }
};
