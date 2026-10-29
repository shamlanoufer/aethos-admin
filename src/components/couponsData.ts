// Mock data module behind the Coupons list screen (Coupons.tsx) and the CouponCreate.tsx editor it opens.
// The 28 live rules are authored as SPECS and expanded by mk(), which derives its extra fields from a
// seeded hash of each coupon code, so a reload reproduces the same records; nothing is ever fetched.
// Also exports the finance ledger rollup, merchandising pools, label formatters, checkout sandbox maths and validators.
import { pick, seed } from './ordersData';
import { USER_NOW } from './usersData';
import watchImg from '../assets/images/product_smart_watch_1792472406675.jpg';
import toteImg from '../assets/images/prod_tote_bag.png';
import satchelImg from '../assets/images/prod_satchel_bag.png';
import pouchImg from '../assets/images/prod_crossbody_pouch.png';
import weekenderImg from '../assets/images/prod_weekender_bag.png';
import perfumeImg from '../assets/images/product_perfume_bottle_1792472406969.jpg';
import matchaImg from '../assets/images/product_matcha_jar_1792472407247.jpg';
import flaskImg from '../assets/images/product_thermal_flask_1792472407419.jpg';
import coatImg from '../assets/images/product_wool_overcoat_1792472408307.jpg';

// ------------------------------------------------------------------ vocabulary

/** Discount model of a rule; picks which of value/cap/ladder apply and how sandbox() maths runs. */
export type DiscountKind = 'percentage' | 'fixed' | 'shipping';
/** Stored lifecycle state, read directly by the pills, the chips and the status filter. */
export type CouponStatus = 'active' | 'scheduled' | 'expiring' | 'expired' | 'inactive';
/** Catalog reach of a rule: the whole store, a category set, or an explicit SKU list. */
export type ScopeKind = 'storewide' | 'categories' | 'skus';
/** Account eligibility gate checked at checkout. */
export type Eligibility = 'everyone' | 'vip' | 'first' | 'cohort';

/** Console clock shared with every other screen so relative stamps agree. */
export const COUPON_NOW = USER_NOW;

/** Chip and dot classes per stored status; 'expired' and 'inactive' deliberately share one pill label. */
export const STATUS_META: Record<CouponStatus, { label: string; pill: string; chip: string; dot: string }> = {
  active: { label: 'Active', pill: 'Active', chip: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  scheduled: { label: 'Scheduled', pill: 'Scheduled', chip: 'bg-[#094777]/8 text-[#094777]', dot: 'bg-[#094777]' },
  expiring: { label: 'Expiring Soon', pill: 'Expiring Soon', chip: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500' },
  expired: { label: 'Expired', pill: 'Expired / Exhausted', chip: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  inactive: { label: 'Inactive', pill: 'Expired / Exhausted', chip: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500' },
};

/** Display, filter and short wording per discount kind; `filter` feeds the type select and the audit trail. */
export const KIND_META: Record<DiscountKind, { label: string; filter: string; short: string }> = {
  percentage: { label: 'Percentage (%)', filter: 'Percentage discount', short: 'Percentage' },
  fixed: { label: 'Fixed Amount ($)', filter: 'Fixed amount', short: 'Fixed amount' },
  shipping: { label: 'Free Shipping', filter: 'Free shipping credit', short: 'Free shipping' },
};

/** Dropdown key order for the discount-type selects. */
export const KIND_KEYS: DiscountKind[] = ['percentage', 'fixed', 'shipping'];
/** All five stored statuses, in editor dropdown order. */
export const STATUS_KEYS: CouponStatus[] = ['active', 'scheduled', 'expiring', 'expired', 'inactive'];

/** Heading, filter wording and editor note per catalog scope. */
export const SCOPE_META: Record<ScopeKind, { label: string; filter: string; note: string }> = {
  storewide: { label: 'All Catalog Products (Storewide Unified)', filter: 'Storewide', note: 'Applies to every published SKU in the catalog.' },
  categories: { label: 'Specific Categories (Merchandised)', filter: 'Category scoped', note: 'Restricted to the merchandised category set below.' },
  skus: { label: 'Specific Product SKUs', filter: 'SKU scoped', note: 'Restricted to the assigned SKU list.' },
};

/** Label and helper hint per checkout eligibility gate. */
export const ELIG_META: Record<Eligibility, { label: string; hint: string }> = {
  everyone: { label: 'Everyone (All Tiers)', hint: 'No account tier check is performed at checkout.' },
  vip: { label: 'VIP Tiers 1 & 2 Only', hint: 'Concierge tier accounts only · validated against the loyalty ledger.' },
  first: { label: 'First-Time Shoppers', hint: 'Accounts with zero captured orders on file.' },
  cohort: { label: 'Custom Cohort Tag', hint: 'Restricted by the customer group tag recorded below.' },
};

// ------------------------------------------------------------------ published ledger rollups

/**
 * The finance ledger reports these three headline numbers for the trailing 90-day promotional
 * window across every rule that has ever touched a basket, including the archived rules this
 * screen no longer lists. The 28 rows below are the live rule book, so the redemption counter is
 * derived from them (it reconciles to 8,942) while GMV and burn stay ledger figures.
 */
export const LEDGER = {
  gmvUsd: 142850,
  burnUsd: 24190,
  avgRatePct: 16.8,
  allocationUsd: 39000,
  basketLiftPct: 34.8,
};

// ------------------------------------------------------------------ rows

/** One promotion rule as both screens hold it: discount model, window, quota ledger, scope and 30-day stats in one flat record. */
export interface Coupon {
  code: string;
  title: string;
  audience: string;
  description: string;
  kind: DiscountKind;
  /** Rebate magnitude: percentage points for 'percentage', USD for 'fixed', courier credit in USD for 'shipping'. */
  value: number;
  /** Pre-rendered value column text, rebuilt by valueTextFor() whenever kind or value changes. */
  valueText: string;
  /** Maximum deduction in USD; only enforced on percentage rules, 0 means uncapped. */
  cap: number;
  /** Tiered cart percentages shown as the ladder hint; empty unless the rule escalates. */
  ladder: number[];
  /** Minimum basket value in USD; read only while minMode is 'amount'. */
  minSpend: number;
  minMode: 'none' | 'amount' | 'quantity';
  /** Minimum cart quantity in items; read only while minMode is 'quantity'. */
  minQty: number;
  /** Redemption window bounds and creation stamp, all epoch milliseconds UTC. endTs is 0 for perpetual rules. */
  startTs: number;
  endTs: number;
  createdTs: number;
  /** True when the rule has no endTs and runs until it is switched off. */
  perpetual: boolean;
  status: CouponStatus;
  /** Whole days since the last settled redemption; null means the code has never been claimed. */
  usedAgo: number | null;
  /** Claim ceiling in redemptions; 0 means the rule is uncapped. */
  quota: number;
  used: number;
  perCustomer: boolean;
  stacking: boolean;
  ticker: boolean;
  scope: ScopeKind;
  categories: string[];
  skus: string[];
  elig: Eligibility;
  excludeClearance: boolean;
  excludeGiftCards: boolean;
  /** Trailing 30-day attributed GMV in USD and the order count behind it; both 0 outside the leaderboard. */
  gmv30: number;
  orders30: number;
  /** Sequential rule number the screens hand out on create and duplicate. */
  auditNo: number;
}

// Compact authoring shape for SPECS; mk() expands one of these into the full Coupon above.
interface Spec {
  code: string;
  title: string;
  audience: string;
  kind: DiscountKind;
  value: number;
  /** MOV threshold in USD; 0 also flips minMode to 'none'. */
  min: number;
  // Window as [year, month(1-based), day] triples, converted by stamp(); a null `to` makes the rule perpetual.
  from: [number, number, number];
  to: [number, number, number] | null;
  status: CouponStatus;
  used: number;
  quota: number;
  ago: number | null;
  scope?: ScopeKind;
  elig?: Eligibility;
  cap?: number;
  // 30-day leaderboard inputs in USD / order count; omitted rows never surface on the leaderboard.
  g30?: number;
  o30?: number;
  desc?: string;
  // fresh marks a rule as created inside the trailing 30 days, which is what the ACTIVE RULES sub-line counts.
  fresh?: boolean;
  cats?: string[];
  skus?: string[];
  audit?: number;
}

/** One day in milliseconds; every window, runway and recency calculation uses this unit. */
export const DAY = 86400000;
// [year, month(1-based), day] -> epoch ms. endOfDay pads to 23:59:59 so a rule stays live through its last calendar day.
const stamp = (d: [number, number, number], endOfDay: boolean) =>
  Date.UTC(d[0], d[1] - 1, d[2], endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0);

// Shopper-facing one-liner, worded per discount kind and built from the spec's threshold and scope.
const DESC = (sp: Spec) => {
  const where = sp.min ? `orders over $${sp.min}` : 'any basket value';
  const scope = scopeLabelOf(sp);
  if (sp.kind === 'percentage') return `Get ${sp.value}% off ${scope} on ${where} when entering this code at checkout.`;
  if (sp.kind === 'shipping') return `Shipping covered up to $${sp.value.toFixed(2)} on ${scope} for ${where}.`;
  return `Save $${sp.value.toFixed(2)} instantly on ${scope} for ${where}.`;
};

// Phrase used inside the description: first two category names, the campaign SKU set, or the whole catalog.
function scopeLabelOf(sp: Spec) {
  if (sp.scope === 'categories') return `${(sp.cats ?? ['the selected categories']).slice(0, 2).join(' + ')} items`;
  if (sp.scope === 'skus') return 'the campaign SKU set';
  return 'all catalog items';
}

/** Value-column display text for a discount model; percentage keeps '% Off', the USD kinds fix two decimals. */
export const valueTextFor = (kind: DiscountKind, value: number) =>
  kind === 'percentage' ? `${value}% Off` : `$${value.toFixed(2)} ${kind === 'shipping' ? 'Discount' : 'Fixed'}`;

/**
 * The live rule book. Row order is the published rule order, so page one reproduces the seven
 * campaigns the brief prints. Bucket counts are deliberate: 14 active, 4 scheduled, 3 expiring
 * inside 30 days, 4 expired and 3 paused — the last two groups make the 7-row "Expired / Exhausted"
 * pill — and the redemption column sums to the 8,942 headline the ledger reports.
 */
const SPECS: Spec[] = [
  { code: 'VIPWELCOME50', title: 'Tier 2 Concierge Onboarding', audience: 'Restricted to VIP Tier Users', kind: 'fixed', value: 50, min: 200, from: [2024, 1, 12], to: [2025, 5, 12], status: 'active', used: 124, quota: 400, ago: 360, elig: 'vip', g30: 24800, o30: 124 },
  { code: 'REGULARCODE20', title: 'Standard Support Onboarding', audience: 'Available to all users', kind: 'fixed', value: 20, min: 100, from: [2024, 2, 20], to: [2025, 6, 15], status: 'active', used: 132, quota: 600, ago: 180 },
  { code: 'PREMIUMOFFER30', title: 'Premium Tier Onboarding', audience: 'Exclusive for Premium Users', kind: 'fixed', value: 30, min: 150, from: [2024, 3, 14], to: [2025, 7, 5], status: 'active', used: 110, quota: 500, ago: 60, elig: 'vip' },
  { code: 'FREESHIP25', title: 'Free Shipping Promotion', audience: 'Available to all users', kind: 'shipping', value: 25, min: 0, from: [2024, 4, 2], to: [2025, 8, 1], status: 'active', used: 50, quota: 2000, ago: 30 },
  { code: 'HOLIDAYDEAL15', title: 'Holiday Sale Onboarding', audience: 'Seasonal Offer', kind: 'shipping', value: 15, min: 75, from: [2024, 10, 1], to: [2025, 12, 1], status: 'inactive', used: 312, quota: 800, ago: 90 },
  { code: 'BULKBUY10', title: 'Bulk Purchase Discount', audience: 'Available for bulk buyers', kind: 'shipping', value: 10, min: 500, from: [2024, 5, 9], to: [2025, 9, 10], status: 'active', used: 36, quota: 250, ago: 7, elig: 'cohort', scope: 'categories', cats: ['Bags & Leather Goods', 'Travel & Luggage', 'Home Living & Studio'] },
  { code: 'STUDENTOFFER5', title: 'Student Discount Program', audience: 'For verified students', kind: 'fixed', value: 5, min: 0, from: [2024, 6, 3], to: [2025, 10, 20], status: 'active', used: 85, quota: 400, ago: 14, elig: 'cohort' },
  { code: 'SUMMER20', title: 'Mid-Year Flash Sale 2025', audience: 'Available to all users', kind: 'percentage', value: 20, min: 75, from: [2024, 6, 1], to: [2025, 6, 30], status: 'active', used: 842, quota: 1000, ago: 2, cap: 50, audit: 781, g30: 48200, o30: 842, desc: 'Get 20% off all catalog items on orders over $75 when entering this code at checkout.' },
  { code: 'AETHOS10', title: 'Newsletter Welcome', audience: 'New subscriber welcome series', kind: 'percentage', value: 10, min: 0, from: [2024, 2, 1], to: [2025, 4, 30], status: 'active', used: 3420, quota: 10000, ago: 1, cap: 60, elig: 'first', g30: 32450, o30: 3420 },
  { code: 'LUXEBAG100', title: 'Calfskin Tote Drop', audience: 'VIP Tier 2 early access', kind: 'fixed', value: 100, min: 400, from: [2024, 9, 5], to: [2025, 3, 15], status: 'active', used: 48, quota: 250, ago: 21, elig: 'vip', scope: 'skus', skus: ['AET-HB-042', 'AET-HB-042-MNR', 'AET-HB-018'], g30: 16800, o30: 48 },
  { code: 'WELCOME10', title: 'New Account Welcome Kit', audience: 'First-time shopper onboarding', kind: 'percentage', value: 10, min: 50, from: [2024, 1, 8], to: [2025, 5, 5], status: 'active', used: 420, quota: 4000, ago: 1, cap: 60, elig: 'first' },
  { code: 'CONCIERGE15', title: 'Concierge Desk Recovery', audience: 'Agent-issued courtesy credit', kind: 'percentage', value: 15, min: 0, from: [2024, 2, 1], to: null, status: 'active', used: 62, quota: 300, ago: 3, cap: 75, elig: 'cohort', desc: 'A one-off 15% service credit issued by the concierge desk, valid on any basket value.' },
  { code: 'FLASHFRI20', title: 'Friday Flash Hour', audience: 'Weekend flash cohort', kind: 'percentage', value: 20, min: 120, from: [2024, 8, 16], to: [2025, 1, 31], status: 'active', used: 218, quota: 1200, ago: 4, cap: 50, elig: 'cohort', fresh: true },
  { code: 'REDEEM45', title: 'Loyalty Points Conversion', audience: 'Members with an active point balance', kind: 'fixed', value: 45, min: 150, from: [2024, 7, 1], to: [2025, 7, 22], status: 'active', used: 96, quota: 800, ago: 11, elig: 'vip', scope: 'skus', skus: ['AET-WT-002', 'AET-HB-042', 'AET-HB-018', 'EDP-AMB-50'] },
  { code: 'HOMELIVING12', title: 'Home Living Bundle', audience: 'Home & studio category shoppers', kind: 'percentage', value: 12, min: 250, from: [2024, 9, 2], to: [2025, 2, 28], status: 'active', used: 74, quota: 500, ago: 26, cap: 90, scope: 'categories', cats: ['Home Living & Studio', 'Kitchen & Dining', 'Studio & Stationery'], fresh: true },
  { code: 'EASTER18', title: 'Easter Capsule Promo', audience: 'Available to all users', kind: 'percentage', value: 18, min: 80, from: [2024, 3, 12], to: [2024, 11, 8], status: 'expiring', used: 165, quota: 200, ago: 5, cap: 40 },
  { code: 'FREIGHT15', title: 'November Freight Credit', audience: 'Domestic courier lanes only', kind: 'shipping', value: 15, min: 200, from: [2024, 4, 18], to: [2024, 11, 15], status: 'expiring', used: 41, quota: 60, ago: 9 },
  { code: 'WEEKEND25', title: 'Weekend Flash Tier', audience: 'VIP and standard cohorts', kind: 'percentage', value: 25, min: 60, from: [2024, 6, 22], to: [2024, 11, 20], status: 'expiring', used: 322, quota: 350, ago: 1, cap: 65 },
  { code: 'BFCM30', title: 'Black Friday Cyber Monday', audience: 'Available to all users', kind: 'percentage', value: 30, min: 100, from: [2024, 11, 29], to: [2024, 12, 2], status: 'scheduled', used: 0, quota: 5000, ago: null, cap: 150 },
  { code: 'CYBER15', title: 'Cyber Monday Extension', audience: 'Cart abandonment cohort', kind: 'percentage', value: 15, min: 0, from: [2024, 12, 2], to: [2024, 12, 9], status: 'scheduled', used: 0, quota: 2500, ago: null, cap: 45, elig: 'cohort', fresh: true },
  { code: 'HOLIDAYBOGO', title: 'Holiday Gift with Purchase', audience: 'VIP Tier 1 and 2 members', kind: 'fixed', value: 40, min: 300, from: [2024, 12, 10], to: [2025, 1, 5], status: 'scheduled', used: 0, quota: 400, ago: null, elig: 'vip' },
  { code: 'NEWYEAR25', title: 'New Year Launch Offer', audience: 'Available to all users', kind: 'percentage', value: 25, min: 150, from: [2025, 1, 1], to: [2025, 1, 31], status: 'scheduled', used: 0, quota: 1800, ago: null, cap: 100 },
  { code: 'SPRING15', title: 'Spring Capsule Launch', audience: 'Available to all users', kind: 'percentage', value: 15, min: 75, from: [2024, 3, 1], to: [2024, 4, 30], status: 'expired', used: 1151, quota: 1500, ago: 190, cap: 55 },
  { code: 'MOTHERDAY20', title: "Mother's Day Gifting", audience: 'Fragrance & beauty cohort', kind: 'fixed', value: 20, min: 120, from: [2024, 4, 20], to: [2024, 5, 14], status: 'expired', used: 486, quota: 600, ago: 160, scope: 'categories', cats: ['Fragrance & Beauty', 'Watches & Jewelry'] },
  { code: 'TRAVEL50', title: 'Summer Travel Credit', audience: 'Luggage & travel scope', kind: 'fixed', value: 50, min: 400, from: [2024, 6, 1], to: [2024, 8, 31], status: 'expired', used: 233, quota: 250, ago: 60, scope: 'skus', skus: ['AET-HB-005', 'AET-HB-005-XL', 'AET-HB-077'] },
  { code: 'LAUNCH100', title: 'Atelier 100 Founders Drop', audience: 'Verified collectors only', kind: 'fixed', value: 100, min: 600, from: [2024, 1, 10], to: [2024, 2, 29], status: 'expired', used: 100, quota: 100, ago: 240, elig: 'cohort', scope: 'skus', skus: ['AET-HB-042', 'AET-CL-104', 'AET-WT-002'] },
  { code: 'WHOLESALE8', title: 'Wholesale Line Sheet Credit', audience: 'B2B approved accounts', kind: 'fixed', value: 8, min: 500, from: [2024, 4, 9], to: [2025, 3, 31], status: 'inactive', used: 27, quota: 100, ago: 120, elig: 'cohort' },
  { code: 'REFERRAL40', title: 'Concierge Referral Bonus', audience: 'Referred accounts only', kind: 'fixed', value: 40, min: 200, from: [2024, 5, 27], to: [2025, 6, 30], status: 'inactive', used: 388, quota: 400, ago: 45, elig: 'cohort' },
];

// ------------------------------------------------------------------ row factory + draft default

// Expands one authored spec into a live row; anything the spec leaves out is derived from a code-seeded
// hash, so every reload reproduces the same 28 rules without hand-writing thirty columns each.
function mk(sp: Spec, idx: number): Coupon {
  const s = seed(`${sp.code}-meta`);
  const scope: ScopeKind = sp.scope ?? 'storewide';
  // Unpinned category scope pulls three pool names through successive 3-bit windows of the same seed.
  const categories =
    sp.cats ?? (scope === 'categories' ? Array.from({ length: 3 }, (_, k) => pick(CATEGORY_POOL, (s >> (k * 3)) % CATEGORY_POOL.length)) : []);
  // Unpinned SKU scope takes the first 4-8 pool entries, depending on the low bits of the seed.
  const skus = sp.skus ?? (scope === 'skus' ? SKU_POOL.slice(0, 4 + (s % 5)).map((x) => x.sku) : []);
  // Window opens at midnight UTC and closes at 23:59:59 UTC on the authored day.
  const startTs = stamp(sp.from, false);
  // "Created this month" drives the ACTIVE RULES sub-line, so a few rules land inside the 30d window.
  const createdTs = sp.fresh ? COUPON_NOW - (1 + (s % 26)) * DAY : startTs - (2 + (s % 21)) * DAY;
  // Flags below are seed-driven: stacking lands on one row in five, clearance exclusion on two in three.
  // perCustomer only rolls (three in four) on explicitly gated rules, and a quantity guard is drawn just when no MOV exists.
  // auditNo falls back to 900 plus three per authored row, so rule numbers stay unique without a registry.
  return {
    code: sp.code,
    title: sp.title,
    audience: sp.audience,
    description: sp.desc ?? DESC(sp),
    kind: sp.kind,
    value: sp.value,
    valueText: valueTextFor(sp.kind, sp.value),
    cap: sp.cap ?? 0,
    ladder: sp.kind === 'percentage' ? [15, 20, 25] : [],
    minSpend: sp.min,
    minMode: sp.min ? 'amount' : 'none',
    minQty: sp.min ? 0 : 1 + (s % 4),
    startTs,
    endTs: sp.to ? stamp(sp.to, true) : 0,
    createdTs,
    perpetual: sp.to === null,
    status: sp.status,
    usedAgo: sp.ago,
    quota: sp.quota,
    used: sp.used,
    perCustomer: sp.elig !== 'everyone' && sp.elig !== undefined ? s % 4 !== 0 : true,
    stacking: s % 5 === 0,
    ticker: sp.status === 'active' || sp.status === 'scheduled',
    scope,
    categories,
    skus,
    elig: sp.elig ?? 'everyone',
    excludeClearance: s % 3 !== 1,
    excludeGiftCards: s % 7 !== 3,
    gmv30: sp.g30 ?? 0,
    orders30: sp.o30 ?? 0,
    auditNo: sp.audit ?? 900 + idx * 3,
  };
}

/** Fresh copy of the live rule book in published order, so page one always shows the same seven campaigns. */
export function initialCoupons(): Coupon[] {
  return SPECS.map((sp, idx) => mk(sp, idx));
}

/**
 * Blank draft for the create screen. It mirrors the published brief, except the code: SUMMER20 is
 * already a live rule, so the draft starts one digit ahead and the availability check stays green.
 */
export const DRAFT_DEFAULT = (): Coupon => ({
  code: 'SUMMER25',
  title: 'Mid-Year Flash Sale 2025',
  audience: 'Available to all users',
  description: 'Get 20% off all catalog items on orders over $75 when entering this code at checkout.',
  kind: 'percentage',
  value: 20,
  valueText: valueTextFor('percentage', 20),
  cap: 50,
  ladder: [15, 20, 25],
  minSpend: 75,
  minMode: 'amount',
  minQty: 3,
  startTs: Date.UTC(2025, 5, 1, 0, 0, 0),
  endTs: Date.UTC(2025, 5, 30, 23, 59, 59),
  createdTs: COUPON_NOW,
  perpetual: false,
  status: 'active',
  usedAgo: null,
  quota: 1000,
  used: 0,
  perCustomer: true,
  stacking: false,
  ticker: true,
  scope: 'categories',
  categories: ['Electronics & Smart Tech', 'Fashion & Accessories', 'Home Living & Studio'],
  skus: [],
  elig: 'everyone',
  excludeClearance: true,
  excludeGiftCards: true,
  gmv30: 0,
  orders30: 0,
  auditNo: 0,
});

// ------------------------------------------------------------------ merchandising pools

/** The fourteen merchandised categories a category-scoped rule may target; mk() draws unpinned sets from here. */
export const CATEGORY_POOL = [
  'Electronics & Smart Tech',
  'Fashion & Accessories',
  'Home Living & Studio',
  'Bags & Leather Goods',
  'Fragrance & Beauty',
  'Watches & Jewelry',
  'Footwear',
  'Outerwear & Tailoring',
  'Kitchen & Dining',
  'Travel & Luggage',
  'Athleisure & Travel',
  'Gifting & Cards',
  'Studio & Stationery',
  'Seasonal Capsule',
];

/** Catalog SKU offered in the scope pickers and the checkout sandbox; price is whole USD, img is a bundled photo. */
export interface CatalogSku {
  sku: string;
  name: string;
  variant: string;
  category: string;
  price: number;
  img: string;
}

/** Named SKU ids that scoped rules cite, several sharing one photo across their variants. */
export const SKU_POOL: CatalogSku[] = [
  { sku: 'AET-WT-002', name: 'Apex Fit Pro Smartwatch', variant: 'Tan Leather · 42mm Case', category: 'Electronics & Smart Tech', price: 289, img: watchImg },
  { sku: 'AET-WT-002-STL', name: 'Apex Fit Pro Smartwatch', variant: 'Steel Bracelet · 38mm Case', category: 'Electronics & Smart Tech', price: 265, img: watchImg },
  { sku: 'AET-HB-042', name: 'Aura Minimalist Calfskin Tote', variant: 'Terracotta Earth Tone', category: 'Bags & Leather Goods', price: 249, img: toteImg },
  { sku: 'AET-HB-042-MNR', name: 'Aura Minimalist Calfskin Tote', variant: 'Monogrammed · Hand Stitch', category: 'Bags & Leather Goods', price: 289, img: toteImg },
  { sku: 'AET-CL-104', name: 'Merino Wool Trench', variant: 'Oatmeal / Medium', category: 'Outerwear & Tailoring', price: 310, img: coatImg },
  { sku: 'EDP-AMB-50', name: 'Aura Eau de Parfum', variant: 'Amber & Vetiver · 50ml', category: 'Fragrance & Beauty', price: 68, img: perfumeImg },
  { sku: 'TF-1000-BLK', name: 'Thermal Flask 1000ml', variant: 'Matte Graphite', category: 'Kitchen & Dining', price: 25, img: flaskImg },
  { sku: 'MP-CER-250', name: 'Ceremonial Uji Matcha 250g', variant: 'Grade A Tin', category: 'Home Living & Studio', price: 27, img: matchaImg },
  { sku: 'AET-HB-018', name: 'Saffiano Structured Satchel', variant: 'Cognac Tan · Foiled Monogram', category: 'Bags & Leather Goods', price: 215, img: satchelImg },
  { sku: 'AET-HB-018-MNR', name: 'Saffiano Structured Satchel', variant: 'Black · Foiled Monogram', category: 'Bags & Leather Goods', price: 235, img: satchelImg },
  { sku: 'AET-HB-077', name: 'Nappa Crossbody Mini Pouch', variant: 'Black · Grain Leather', category: 'Fashion & Accessories', price: 119, img: pouchImg },
  { sku: 'AET-HB-005', name: 'Artisan Canvas Weekender', variant: 'Sand / Olive · Leather Trim', category: 'Travel & Luggage', price: 179, img: weekenderImg },
  { sku: 'AET-HB-005-XL', name: 'Artisan Canvas Weekender XL', variant: 'Slate · Leather Trim', category: 'Travel & Luggage', price: 205, img: weekenderImg },
  { sku: 'AET-ST-011', name: 'Heritage Notebook Set', variant: 'Linen Wrap · 3 Pack', category: 'Studio & Stationery', price: 38, img: coatImg },
];

// ------------------------------------------------------------------ filters

/** Resolves a rule's SKU ids to catalog records, silently dropping ids the pool does not carry. */
export const skuByCode = (list: string[]) => SKU_POOL.filter((s) => list.includes(s.sku));
/** Product name for a SKU id, falling back to the raw id when the pool does not know it. */
export const skuLabel = (sku: string) => SKU_POOL.find((s) => s.sku === sku)?.name ?? sku;

/** Segment pills above the table; `test` is the predicate the screen both counts and filters with. */
export const COUPON_PILLS: { key: string; label: string; test: (c: Coupon) => boolean; tone?: 'rose' }[] = [
  { key: 'all', label: 'All Coupons', test: () => true },
  { key: 'active', label: 'Active', test: (c) => c.status === 'active' },
  { key: 'scheduled', label: 'Scheduled', test: (c) => c.status === 'scheduled' },
  { key: 'expiring', label: 'Expiring Soon', test: (c) => c.status === 'expiring', tone: 'rose' },
  { key: 'retired', label: 'Expired / Exhausted', test: (c) => c.status === 'expired' || c.status === 'inactive', tone: 'rose' },
];

/** Discount-type select: 'all' plus one entry per kind, keyed by DiscountKind. */
export const discountOptions: { key: string; label: string }[] = [
  { key: 'all', label: 'Discount Type: All' },
  ...KIND_KEYS.map((k) => ({ key: k, label: `Discount Type: ${KIND_META[k].filter}` })),
];

/** Applicability select entries, keyed by ScopeKind. */
export const scopeOptions: { key: string; label: string }[] = [
  { key: 'all', label: 'Applicability: All Scopes' },
  { key: 'storewide', label: 'Applicability: Storewide' },
  { key: 'categories', label: 'Applicability: Category Scoped' },
  { key: 'skus', label: 'Applicability: SKU Scoped' },
];

/** Redemption select entries, keyed by the buckets redemptionState() returns. */
export const redemptionOptions: { key: string; label: string }[] = [
  { key: 'any', label: 'Redemption Status: Any' },
  { key: 'none', label: 'Redemption Status: Not Claimed' },
  { key: 'partial', label: 'Redemption Status: Partially Claimed' },
  { key: 'exhausted', label: 'Redemption Status: Fully Exhausted' },
];

/** Claim bucket for a rule; 'open' is the uncapped-with-claims case that can never exhaust. */
export const redemptionState = (c: Coupon): 'none' | 'partial' | 'exhausted' | 'open' => {
  // A quota of 0 means uncapped, so the ratio test would divide by nothing and the bucket is free-form.
  if (!c.quota) return c.used ? 'open' : 'none';
  if (c.used >= c.quota) return 'exhausted';
  return c.used ? 'partial' : 'none';
};

/** True once a capped rule has consumed every claimed slot; outranks the stored status on the chip. */
export const isExhausted = (c: Coupon) => c.quota > 0 && c.used >= c.quota;

// ------------------------------------------------------------------ labels

// Month names behind the date labels; callers always pass epoch ms read back through the UTC getters.
const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** Two-digit zero padding for the ISO timestamp fields. */
const pad = (n: number) => String(n).padStart(2, '0');

/** Table expiry text ('March 15, 2025') from epoch ms; ts 0 reads 'No expiry'. */
export const expiryLabel = (ts: number) => {
  if (!ts) return 'No expiry';
  const d = new Date(ts);
  return `${LONG_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
};

/** Full UTC timestamp for audit and editor fields; ts 0 reads 'Never'. */
export const isoField = (ts: number) => {
  if (!ts) return 'Never';
  const d = new Date(ts);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
};

/** Short 'March 15' window label with no year, used by the readiness check. */
export const dayMonth = (ts: number) => {
  const d = new Date(ts);
  return `${LONG_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
};

/** Recency phrase from a whole-day gap; null means the code has never been claimed. */
export const usedAgoLabel = (days: number | null) => {
  if (days === null) return 'No redemption yet';
  // Buckets step day -> week -> month -> year, rounding the count into the largest unit that still fits.
  if (days < 1) return 'Last order today';
  if (days < 7) return `Last order ${days}d ago`;
  if (days < 28) return `Last order ${Math.round(days / 7)}w ago`;
  if (days < 365) return `Last order ${Math.round(days / 30)}m ago`;
  return `Last order ${Math.round(days / 365)}y ago`;
};

/** US dollars with exactly two decimals and thousands grouping; the unit the table and modals print in. */
export const usd2 = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** US dollars rounded to whole units for the KPI strip, grouping kept. */
export const usd0 = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

// ------------------------------------------------------------------ rollups

/** KPI-strip counts and ratios for the rules passed in; every percentage field is a rounded whole percent. */
export function couponTotals(list: Coupon[]) {
  const by = (test: (c: Coupon) => boolean) => list.reduce((n, c) => (test(c) ? n + 1 : n), 0);
  const active = by((c) => c.status === 'active');
  // 'retired' folds the expired and the paused-together states into one bucket, exactly like the last pill.
  const retired = by((c) => c.status === 'expired' || c.status === 'inactive');
  // Created this month = stamped inside the trailing 30 days and not dated in the future.
  const created = by((c) => COUPON_NOW - c.createdTs < 30 * DAY && c.createdTs <= COUPON_NOW);
  const used = list.reduce((n, c) => n + c.used, 0);
  // Burn is measured against the fixed seasonal allocation, so it is ledger-wide rather than a slice of these rows.
  const burnPct = Math.round((LEDGER.burnUsd / LEDGER.allocationUsd) * 100);
  // utilization divides by every rule; engagement divides by the not-yet-expired ones and keeps one decimal.
  return {
    total: list.length,
    active,
    scheduled: by((c) => c.status === 'scheduled'),
    expiring: by((c) => c.status === 'expiring'),
    retired,
    created,
    utilization: Math.round((active / Math.max(1, list.length)) * 100),
    used,
    engagement: Math.round((active / Math.max(1, list.filter((c) => c.status !== 'expired').length)) * 1000) / 10,
    burnPct,
  };
}

/** Days until expiry; negative for rules already closed. */
export const daysLeft = (c: Coupon) => (c.perpetual ? Infinity : Math.round((c.endTs - COUPON_NOW) / DAY));

// ------------------------------------------------------------------ leaderboard + presets

/** One leaderboard row; `gmv` is trailing 30-day attributed USD, `short` is the campaign title beside the code. */
export interface CampaignStat {
  code: string;
  short: string;
  gmv: number;
  orders: number;
}

/** Trailing 30-day attributed GMV, ranked. Rows without 30-day volume never surface here. */
export function topCampaigns(list: Coupon[]): CampaignStat[] {
  return list
    .filter((c) => c.gmv30 > 0)
    .map((c) => ({ code: c.code, short: c.title, gmv: c.gmv30, orders: c.orders30 }))
    .sort((a, b) => b.gmv - a.gmv);
}

/** Share of ledger GMV explained by the ranked campaigns, as a rounded whole percent. */
export const topShare = (list: Coupon[]) => {
  const top = topCampaigns(list).reduce((n, c) => n + c.gmv, 0);
  return Math.round((top / LEDGER.gmvUsd) * 100);
};

/** Quick-launch template; `patch` is the partial rule the create screen merges over its blank draft. */
export interface Preset {
  id: string;
  title: string;
  note: string;
  patch: Partial<Coupon>;
}

/** The three templates listed under the table; each ships its own code, discount model and catalog scope. */
export const PRESETS: Preset[] = [
  {
    id: 'freight',
    title: 'Free Shipping Threshold',
    note: 'Order > $120, Domestic only',
    patch: { code: 'DOMESTICSHIP', kind: 'shipping', value: 25, minSpend: 120, minMode: 'amount', scope: 'storewide', categories: [], skus: [], elig: 'everyone', cap: 0, title: 'Domestic Freight Threshold', audience: 'Domestic courier lanes only' },
  },
  {
    id: 'ladder',
    title: 'Tiered Cart Ladder (15/20/25%)',
    note: 'Automatic cart escalations',
    patch: { code: 'CARTLADDER', kind: 'percentage', value: 20, ladder: [15, 20, 25], cap: 75, minSpend: 100, minMode: 'amount', scope: 'storewide', categories: [], skus: [], title: 'Tiered Cart Ladder', audience: 'Automatic escalation by basket value' },
  },
  {
    id: 'bogo',
    title: 'VIP Member BOGO Deal',
    note: 'Restricted by customer group tag',
    patch: { code: 'VIPBOGO', kind: 'fixed', value: 50, cap: 0, minSpend: 200, minMode: 'amount', scope: 'categories', categories: ['Bags & Leather Goods', 'Fashion & Accessories'], skus: [], elig: 'cohort', title: 'VIP Member BOGO Deal', audience: 'Restricted by customer group tag' },
  },
];

// ------------------------------------------------------------------ storefront sandbox

/** One simulated checkout line; price is whole USD taken straight from the catalog pool. */
export interface BasketItem {
  sku: string;
  name: string;
  variant: string;
  price: number;
  category: string;
  img: string;
}

/** Three real catalog SKUs that add up to the $120.00 simulated basket the campaign brief quotes. */
export const SANDBOX_ITEMS: BasketItem[] = SKU_POOL.filter((s) => ['EDP-AMB-50', 'TF-1000-BLK', 'MP-CER-250'].includes(s.sku)).map(
  (s) => ({ sku: s.sku, name: s.name, variant: s.variant, price: s.price, category: s.category, img: s.img })
);

/** How many simulated basket lines the rule's catalog scope would actually touch. */
export const scopeCoverage = (c: Coupon) =>
  SANDBOX_ITEMS.filter((i) =>
    c.scope === 'storewide' ? true : c.scope === 'categories' ? c.categories.includes(i.category) : c.skus.includes(i.sku)
  ).length;

/** USD sum of the three simulated basket lines, the denominator every sandbox percentage divides by. */
export const BASKET_SUBTOTAL = SANDBOX_ITEMS.reduce((n, i) => n + i.price, 0);

/** Courier fee in USD the sandbox charges when a rule does not waive shipping. */
export const ESTIMATED_SHIPPING = 15;
/** Flat sales-tax fraction applied to the discounted subtotal. */
export const TAX_RATE = 0.08;

/** Checkout-preview totals; every money field is USD rounded to cents, ratePct is a one-decimal percent. */
export interface SandboxMath {
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  qualifies: boolean;
  ratePct: number;
}

/** Prices the simulated basket with one rule applied; only the MOV amount gate can fail qualification. */
export function sandbox(c: Coupon): SandboxMath {
  const subtotal = BASKET_SUBTOTAL;
  const qualifies = c.minMode !== 'amount' ? true : subtotal >= c.minSpend;
  let discount = 0;
  if (qualifies) {
    // Discount-kind branching: percent rebates a share of the basket, fixed rebates cash up to the basket value,
    // shipping rebates nothing here and instead zeroes the courier line below.
    if (c.kind === 'percentage') discount = Math.round(subtotal * (c.value / 100) * 100) / 100;
    if (c.kind === 'fixed') discount = Math.min(c.value, subtotal);
    if (c.kind === 'shipping') discount = 0;
  }
  // Cap math applies to percentage rules only, and clamps the rebate after the rate is taken.
  if (c.kind === 'percentage' && c.cap) discount = Math.min(discount, c.cap);
  const shipping = c.kind === 'shipping' && qualifies ? 0 : ESTIMATED_SHIPPING;
  // Tax follows the discounted subtotal, then everything is rounded to whole cents.
  const tax = Math.round((subtotal - discount) * TAX_RATE * 100) / 100;
  const total = Math.round((subtotal - discount + shipping + tax) * 100) / 100;
  return { subtotal, discount, shipping, tax, total, qualifies, ratePct: Math.round((discount / subtotal) * 1000) / 10 };
}

/** Gross margin left on the simulated basket once the promotional cost lands. */
export const MARGIN_BASE = 62.6;
/** Margin points remaining after the sandbox rebate, to one decimal. */
export const netMargin = (c: Coupon) => Math.round((MARGIN_BASE - sandbox(c).ratePct) * 10) / 10;

/** Expected rebate per claim on a $100 average basket, used for the liability headline. */
export const AVG_BASKET = 100;
/** Rebate in USD for one claim: percent rules are capped, shipping rules never exceed the courier fee. */
export const avgDiscount = (c: Coupon) => {
  if (c.kind === 'percentage') return Math.min(c.cap || Infinity, Math.round((AVG_BASKET * c.value) / 100));
  if (c.kind === 'fixed') return c.value;
  return Math.min(c.value, ESTIMATED_SHIPPING);
};
/** Worst-case promotional spend in USD if the whole quota redeems; uncapped rules report 0. */
export const maxLiability = (c: Coupon) => (c.quota ? c.quota * avgDiscount(c) : 0);

/** Thirty daily claim counts on a bell centred near day 14, jittered by a per-code seed so the sparkline is stable. */
export const redemptionCurve = (code: string) =>
  Array.from({ length: 30 }, (_, i) => 6 + Math.round(84 * Math.exp(-Math.pow((i - 13) / 6.4, 2))) + ((seed(`${code}-curve-${i}`) >> 3) % 7));

/** 1-based day number of the busiest day in a redemption curve. */
export const curvePeak = (data: number[]) => data.indexOf(Math.max(...data)) + 1;

// ------------------------------------------------------------------ validation

/** Shape a checkout code must match: 4-20 uppercase letters or digits, no separators. */
export const codePattern = /^[A-Z0-9]{4,20}$/;

/** Next free code: a campaign root, a discount tail (SHIP for courier credit, else the raw value) and a letter suffix. */
export const autoCode = (list: Coupon[], kind: DiscountKind, value: number) => {
  const words = ['FLASH', 'MIDYEAR', 'ATELIER', 'RESERVE', 'SOLSTICE', 'CONCIERGE', 'GARAGE', 'HERITAGE'];
  const tail = kind === 'shipping' ? 'SHIP' : String(value);
  // Roots are tried in order with A-Z appended, so a duplicate always lands on the first unused letter.
  const taken = new Set(list.map((c) => c.code));
  for (let w = 0; w < words.length; w += 1) {
    for (let k = 0; k < 26; k += 1) {
      const code = `${words[w]}${tail}${String.fromCharCode(65 + k)}`;
      if (!taken.has(code)) return code;
    }
  }
  return `AETHOS${tail}Z`;
};

/** One pass/fail line of the readiness meter. */
export interface ReadinessCheck {
  ok: boolean;
  label: string;
}

/** Four-point readiness scan; `pct` is the share of checks that pass, rounded to a whole percent. */
export function readiness(c: Coupon, list: Coupon[]): { pct: number; checks: ReadinessCheck[] } {
  const unique = !list.some((x) => x.code === c.code && x !== c);
  // A percentage rule is only spendable once it carries both a rate and a cap; the other kinds just need a value.
  const kindOk = c.value > 0 && (c.kind !== 'percentage' || c.cap > 0);
  // The MOV guard is only satisfied in the mode the rule actually uses.
  const guardOk = c.minMode === 'none' ? true : c.minMode === 'amount' ? c.minSpend > 0 : c.minQty > 0;
  // Perpetual rules skip the end>start test and instead have to open within 400 days of the console clock.
  const windowOk = c.perpetual ? c.startTs <= COUPON_NOW + 400 * DAY : c.endTs > c.startTs;
  // Labels are the meter rows the create screen prints, worded per discount kind and per guard mode.
  const checks: ReadinessCheck[] = [
    { ok: codePattern.test(c.code) && unique, label: `Code uppercase validated (${c.code || '—'})` },
    { ok: kindOk, label: c.kind === 'percentage' ? `${c.value}% calculation & ${usd2(c.cap)} cap assigned` : c.kind === 'shipping' ? `Shipping credit of ${usd2(c.value)} assigned` : `${usd2(c.value)} fixed rebate assigned` },
    { ok: guardOk, label: c.minMode === 'none' ? 'No minimum basket guard · open to every cart' : c.minMode === 'amount' ? `${usd2(c.minSpend)} min threshold guard active` : `${c.minQty} item minimum guard active` },
    { ok: windowOk, label: c.perpetual ? 'Perpetual window · runs until manually disabled' : `Active ${dayMonth(c.startTs)} to ${dayMonth(c.endTs)} UTC` },
  ];
  return { pct: Math.round((checks.filter((k) => k.ok).length / checks.length) * 100), checks };
}

/** First blocking save error, tested top-to-bottom in field order; null means the draft can be committed. */
export function validateDraft(c: Coupon, list: Coupon[]): string | null {
  if (!codePattern.test(c.code)) return 'Coupon code must be 4-20 characters, uppercase letters and digits only.';
  // Codes are the row key everywhere else, so a collision is refused rather than auto-suffixed.
  if (list.some((x) => x.code === c.code)) return `${c.code} is already claimed by another promotion · pick a different code.`;
  if (!c.title.trim()) return 'Internal campaign name is required.';
  if (c.value <= 0) return 'Discount value must be greater than zero.';
  // Percentage rules alone are unbounded without a cap, so both the 100% ceiling and a cap are mandatory.
  if (c.kind === 'percentage' && (c.value > 100 || c.cap <= 0)) return 'Percentage rules need a rate under 100% and a deduction cap.';
  if (c.minMode === 'amount' && c.minSpend < 0) return 'Minimum spend cannot be negative.';
  // Perpetual rules carry endTs 0, so the window test only runs when the rule is dated.
  if (!c.perpetual && c.endTs <= c.startTs) return 'End date must fall after the start date.';
  if (c.scope === 'categories' && !c.categories.length) return 'Select at least one category, or switch back to storewide.';
  if (c.scope === 'skus' && !c.skus.length) return 'Assign at least one SKU, or switch back to storewide.';
  return null;
}

// ------------------------------------------------------------------ audit ledger

/** One immutable row of a rule's audit trail; `tone` picks the marker colour and `time` is an ISO UTC stamp. */
export interface CouponEvent {
  id: string;
  title: string;
  body: string;
  time: string;
  tone: 'navy' | 'slate' | 'emerald' | 'rose' | 'amber';
}

// Trail timestamp: the console clock shifted back a whole number of days, with hour/minute supplied per event.
const agoStamp = (days: number, hour: number, minute: number) => {
  const d = new Date(COUPON_NOW - days * DAY);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(hour)}:${pad(minute)}:${pad(d.getUTCSeconds())} UTC`;
};

/** Authored trail for one rule: the first two entries always, the rest only when the rule's state warrants them. */
export function auditFor(c: Coupon): CouponEvent[] {
  const s = seed(`${c.code}-audit`);
  // Ids are keyed off the code plus a slot number, so the same rule always renders the same feed.
  const out: CouponEvent[] = [
    {
      id: `${c.code}-a1`,
      title: 'Promotion Created',
      body: `${c.code} registered by Administrator Marcus George · ${KIND_META[c.kind].filter} · ${SCOPE_META[c.scope].filter.toLowerCase()} scope`,
      time: isoField(c.createdTs),
      tone: 'navy',
    },
    {
      id: `${c.code}-a2`,
      title: 'Discount Model Saved',
      body: `Value ${c.valueText}${c.kind === 'percentage' ? ` · capped at ${usd2(c.cap)}` : ''} · threshold ${c.minSpend ? `${usd2(c.minSpend)} MOV` : 'none'}`,
      time: agoStamp(18 + (s % 40), 9, 12 + (s % 40)),
      tone: 'slate',
    },
  ];
  // Ledger sync only exists once claims have landed; its fraud score is the seeded 1.0-3.9% range.
  if (c.used) {
    out.push({
      id: `${c.code}-a3`,
      title: 'Redemption Ledger Synced',
      body: `${c.used.toLocaleString('en-US')} claim${c.used === 1 ? '' : 's'} settled against the promotional GMV ledger · fraud score ${(1 + (s % 30) / 10).toFixed(1)}%`,
      time: agoStamp(3 + (s % 9), 11, 45),
      tone: 'emerald',
    });
  }
  // Only a paused rule gets the rejection entry; naturally expired rules add nothing here.
  if (c.status === 'inactive') {
    out.push({
      id: `${c.code}-a4`,
      title: 'Promotion Paused',
      body: 'Code rejected at checkout by finance directive · basket credits held pending re-approval',
      time: agoStamp(1 + (s % 6), 16, 20),
      tone: 'rose',
    });
  }
  // Scheduled rules announce the exact moment their window opens, straight from startTs.
  if (c.status === 'scheduled') {
    out.push({
      id: `${c.code}-a5`,
      title: 'Scheduled Activation Queued',
      body: `Campaign goes live automatically on ${isoField(c.startTs)}`,
      time: agoStamp(2, 8, 5),
      tone: 'amber',
    });
  }
  // Stacking is seed-driven in mk(), so roughly one rule in five carries this policy entry.
  if (c.stacking) {
    out.push({
      id: `${c.code}-a6`,
      title: 'Stacking Policy Changed',
      body: 'Promotional stacking enabled · code may combine with flash sale vouchers',
      time: agoStamp(6, 13, 30),
      tone: 'amber',
    });
  }
  return out;
}

/** 24-hex-character digest shown as the trail row's fingerprint; derived from the same seed helper as the rest. */
export const auditHash = (key: string) => {
  let out = '';
  // `| 1` forces a non-zero odd state, so every distinct key walks the same generator from a usable seed.
  let v = seed(key) | 1;
  for (let i = 0; i < 24; i += 1) {
    // Classic linear congruential step, then one 4-bit slice of the product picks a hex digit.
    v = (Math.imul(v, 1103515245) + 12345) | 0;
    out += '0123456789abcdef'[(v >>> 13) & 15];
  }
  return out;
};

// ------------------------------------------------------------------ export

/** Column order and header text of the CSV export; `key` selects the value through couponCell(). */
export const COUPON_COLUMNS: { key: string; label: string }[] = [
  { key: 'code', label: 'Coupon Code' },
  { key: 'title', label: 'Campaign' },
  { key: 'audience', label: 'Applicability' },
  { key: 'value', label: 'Discount Value' },
  { key: 'min', label: 'Min Spend (MOV)' },
  { key: 'end', label: 'Expiry' },
  { key: 'status', label: 'Status' },
  { key: 'used', label: 'Redemptions' },
  { key: 'quota', label: 'Usage Quota' },
];

/** CSV text for one column key, mirroring how the table renders it; an unknown key falls through to the quota column. */
export const couponCell = (c: Coupon, key: string) => {
  switch (key) {
    case 'code':
      return c.code;
    case 'title':
      return c.title;
    case 'audience':
      return c.audience;
    case 'value':
      return c.valueText;
    case 'min':
      // Guard prints as a bare number (or an item count), not the table's formatted currency, so spreadsheet columns stay numeric.
      return c.minMode === 'amount' ? String(c.minSpend) : c.minMode === 'quantity' ? `${c.minQty} items` : 'No minimum';
    case 'end':
      return expiryLabel(c.endTs);
    case 'status':
      // A spent quota outranks the stored status here exactly as it does on the row chip.
      return isExhausted(c) ? 'Exhausted' : STATUS_META[c.status].label;
    case 'used':
      return String(c.used);
    default:
      return c.quota ? String(c.quota) : 'No cap';
  }
};
