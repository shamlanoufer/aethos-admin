// Mock data module behind the Collections list screen (Collections.tsx) and its create/edit children
// (CollectionCreate.tsx, CollectionEdit.tsx); ProductPicker.tsx and Banners.tsx borrow CATALOG and the money
// formatter. Every campaign, SKU row and placement is seeded here relative to module-load time - nothing is
// fetched and there is no backend - so a reload reproduces the same set with fresh relative windows.
import midsummer from '../assets/images/col_midsummer_horizon.png';
import cyberMonday from '../assets/images/col_cyber_monday.png';
import fallLuxury from '../assets/images/col_fall_luxury.png';
import navratri from '../assets/images/col_navratri.png';
import winterSolstice from '../assets/images/col_winter_solstice.png';
import holidayPreview from '../assets/images/col_holiday_preview.png';
import summerClearance from '../assets/images/col_summer_clearance.png';
import springLuxe from '../assets/images/col_spring_luxe.png';
import lunarNewYear from '../assets/images/col_lunar_new_year.png';
import blackFriday from '../assets/images/col_black_friday.png';
import perfume from '../assets/images/product_perfume_bottle_1792472406969.jpg';
import smartWatch from '../assets/images/product_smart_watch_1792472406675.jpg';
import matcha from '../assets/images/product_matcha_jar_1792472407247.jpg';
import flask from '../assets/images/product_thermal_flask_1792472407419.jpg';
import overcoat from '../assets/images/product_wool_overcoat_1792472408307.jpg';
import tote from '../assets/images/prod_tote_bag.png';
import satchel from '../assets/images/prod_satchel_bag.png';
import crossbody from '../assets/images/prod_crossbody_pouch.png';
import weekender from '../assets/images/prod_weekender_bag.png';
import bagsHero from '../assets/images/cat_bags_hero.png';

// ------------------------------------------------------------------ types and record shapes

/** The four lifecycle states a collection card can show; the list screen's status filter matches on them. */
export type CollectionStatus = 'active' | 'scheduled' | 'paused' | 'expired';

/** One SKU line of a collection's merchandising matrix; price/compareAt are the '$'-scaled catalog units the
 *  editors render, a different scale from Collection.revenue (whole LKR). */
export interface MerchProduct {
  /** React key and removal target; CATALOG rows are 'cat-<n>', generated clones append '-m<index>'. */
  id: string;
  name: string;
  /** Catalog code; the assignment picker and the smart-rule re-run dedupe on this, never on id. */
  sku: string;
  image: string;
  /** Taxon label; also the option source for the category filter in CollectionEdit.tsx. */
  category: string;
  price: number;
  /** Strike-through anchor the editors derive the campaign discount percentage from. */
  compareAt: number;
  /** Units on hand; 0 reads as out of stock in the SKU note and the inventory tone. */
  inventory: number;
  /** Hero slot chosen in the editor's merch-role select; only seeded rows arrive as anything but Standard. */
  role: 'Primary Hero' | 'Secondary Hero' | 'Standard';
}

/** One storefront position a campaign injects into; name is what the list's slot filter compares against. */
export interface Placement {
  name: string;
  /** Descriptor line under the position name, e.g. the priority slot number. */
  sub: string;
}

/** A full campaign record: identity, schedule, creative copy, analytics snapshot and its SKU matrix. */
export interface Collection {
  /** Client id used for routing and list keys; the create flow mints a base36 timestamp suffix. */
  id: string;
  /** Human-readable campaign code (COL-xxxx-TAG) shown on the card and in the editor header. */
  campaignId: string;
  title: string;
  /** URL path segment rendered as /collection/<slug> on the storefront. */
  slug: string;
  /** Must be an exact SLOT_TYPES string, since slotTone looks the chip classes up by it. */
  slotType: string;
  /** Corner chip text over the thumbnail (pairs with badgeTone). */
  badge: string;
  /** Tailwind classes for the badge chip, stored as a literal string per record. */
  badgeTone: string;
  status: CollectionStatus;
  /** Desktop hero creative; an empty string makes both screens fall back to a 'no creative' placeholder. */
  image: string;
  /** Optional crops; the editor's asset tiles fall back to image when they are absent. */
  mobileImage?: string;
  gridImage?: string;
  /** Window bounds as epoch milliseconds; the card and diagnostics treat start as the go-live instant. */
  start: number;
  end: number;
  /** Status sentence the card prints verbatim; the list also greps it for 'Awaiting' to label schedules. */
  headline: string;
  skuCount: number;
  /** Trailing label paired with skuCount on the card, e.g. 'Products Assigned (0 OOS)'. */
  skuNote: string;
  /** Whole LKR, formatted through fmtMoney; 0 renders as an em dash on the card. */
  revenue: number;
  /** Conversion percentage, one decimal on screen. */
  conv: number;
  /** Kicker ribbon over the hero creative. */
  eyebrow: string;
  /** Promo headline ribbon, e.g. 'UP TO 60% OFF'. */
  promoBadge: string;
  synopsis: string;
  /** Accent hex the create wizard's storefront simulation paints onto its chips. */
  tint: string;
  placements: Placement[];
  products: MerchProduct[];
  impressions: number;
}

// ------------------------------------------------------------------ clock anchor and day math

/** One day in milliseconds; every seeded window below is a whole multiple of it, offset from `now`. */
export const DAY = 86_400_000;
// Module-load timestamp the schedule seeds are anchored to, so campaigns stay relative across reloads.
const now = Date.now();

// ------------------------------------------------------------------ slug and formatting helpers

/** Canonical slug: lowercases, spells '&' as 'and', collapses runs of other characters into single hyphens,
 *  then trims leading/trailing hyphens (so '&' alone cannot leave an empty slug). */
export const slugify = (s: string) =>
  s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** Money as whole LKR with en-US thousands separators; never used for MerchProduct prices. */
export const fmtMoney = (n: number) => 'LKR ' + n.toLocaleString('en-US');

/** Compact window label 'Oct 05 - Oct 18, 2026' from two epoch ms; months are short names, day zero-padded,
 *  and only the end year is printed. */
export const fmtRange = (start: number, end: number) => {
  const s = new Date(start);
  const e = new Date(end);
  const sm = s.toLocaleDateString('en-US', { month: 'short' });
  const em = e.toLocaleDateString('en-US', { month: 'short' });
  return `${sm} ${String(s.getDate()).padStart(2, '0')} – ${em} ${String(e.getDate()).padStart(2, '0')}, ${e.getFullYear()}`;
};

/** Day/month/year stamp 'Oct 05, 2026' from epoch ms; the card uses it for the running-since line. */
export const fmtStamp = (t: number) =>
  new Date(t).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });

/** Same stamp with a trailing 'HH:MM UTC', read from UTC getters so the text matches the wall clock the
 *  storefront scheduler quotes; the minutes come from UTC even though combine() stores local time. */
export const fmtUtc = (t: number) => {
  const d = new Date(t);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${fmtStamp(t)}, ${hh}:${mm} UTC`;
};

/** Whole days left until `end`, rounded up and floored at 0, so an expired campaign reports 0 rather than -3. */
export const daysLeft = (end: number) => Math.max(0, Math.ceil((end - Date.now()) / DAY));

/** Remaining time split into four countdown parts against the wall clock; every part clamps to 0 after expiry. */
export const remainingParts = (end: number) => {
  const ms = Math.max(0, end - Date.now());
  return {
    days: Math.floor(ms / DAY),
    hours: Math.floor((ms % DAY) / 3_600_000),
    mins: Math.floor((ms % 3_600_000) / 60_000),
    secs: Math.floor((ms % 60_000) / 1000),
  };
};

/** Percentage of the campaign window already burned, 0-100 rounded; an inverted window reports 100. */
export const elapsedPct = (start: number, end: number) => {
  const total = end - start;
  // A zero or inverted window has no span to measure, so it reports as fully burned rather than dividing by it.
  if (total <= 0) return 100;
  return Math.min(100, Math.max(0, Math.round(((Date.now() - start) / total) * 100)));
};

// ------------------------------------------------------------------ catalog seed for the assignment picker

// Photos rotated across the twelve catalog rows so each one gets a distinct thumbnail.
const CATALOG_IMAGES = [smartWatch, tote, satchel, crossbody, weekender, matcha, flask, overcoat, perfume, bagsHero];

/** The twelve catalog SKUs ProductPicker.tsx searches and assigns; id is 'cat-<1-based index>', and the
 *  price / compareAt / inventory arrays at the foot of this literal line up with the rows above by that index. */
export const CATALOG: MerchProduct[] = [
  { name: 'Apex Fit Pro Smartwatch', sku: 'AET-WT-001', category: 'Electronics & Wearables' },
  { name: 'Aura Minimalist Calfskin Tote', sku: 'AET-HB-042', category: 'Fashion & Apparel' },
  { name: 'Saffiano Leather Structured Satchel', sku: 'AET-HB-018', category: 'Fashion & Apparel' },
  { name: 'Nappa Crossbody Mini Pouch', sku: 'AET-HB-077', category: 'Fashion & Apparel' },
  { name: 'Artisan Canvas Weekender Bag', sku: 'AET-HB-005', category: 'Fashion & Apparel' },
  { name: 'Ceremonial Uji Matcha 250g', sku: 'MP-CER-250', category: 'Groceries & Pantry' },
  { name: 'Thermal Flask Matte 1000ml', sku: 'AET-OD-118', category: 'Home & Living' },
  { name: 'Merino Wool Structured Overcoat', sku: 'MW-OVC-88', category: 'Fashion & Apparel' },
  { name: 'Oud Iris Eau de Parfum', sku: 'AET-BF-210', category: 'Beauty & Fragrance' },
  { name: 'Heritage Leather Dopp Kit', sku: 'AET-HB-130', category: 'Fashion & Apparel' },
  { name: 'Hand-thrown Stoneware Mug Set', sku: 'HM-250-OAT', category: 'Home & Living' },
  { name: 'Bamboo Whisk (Chasen) Artisanal', sku: 'BW-100', category: 'Home & Living' },
].map((p, i) => ({
  ...p,
  id: `cat-${i + 1}`,
  image: CATALOG_IMAGES[i % CATALOG_IMAGES.length],
  price: [100, 125, 148, 48, 92, 14.2, 8.5, 45, 68, 54, 7.5, 4.2][i],
  compareAt: [200, 180, 240, 96, 140, 21, 16, 90, 110, 88, 12, 8][i],
  inventory: [142, 340, 86, 15, 18, 420, 0, 38, 64, 121, 8, 7][i],
  role: 'Standard' as const,
}));

/** Deterministic filler rows: walks CATALOG from `seed` and appends '-m<index>' to the base id so a campaign
 *  can carry far more SKUs than the twelve hand-written ones without duplicating a React key. */
const genProducts = (count: number, seed: number): MerchProduct[] =>
  Array.from({ length: count }, (_, i) => {
    // Modulo walk of the catalog; the 'Edition' suffix only appears once i wraps past the twelve base rows,
    // which is also what makes the per-iteration SKU suffix necessary for uniqueness.
    const base = CATALOG[(i + seed) % CATALOG.length];
    return {
      ...base,
      id: `${base.id}-m${i}`,
      name: i >= CATALOG.length ? `${base.name} (Edition ${Math.floor(i / CATALOG.length) + 1})` : base.name,
      sku: `${base.sku}-${String(i + 1).padStart(3, '0')}`,
    };
  });

// The one hand-written matrix: four named rows (two Apex smartwatch variants, a tote, a weekender) plus 44
// generated ones, which is where Midsummer's 48-SKU count comes from.
const midsummerProducts: MerchProduct[] = [
  { id: 'mm-1', name: 'Apex Fit Pro Smartwatch (Tan Leather)', sku: 'AET-WT-001', image: smartWatch, category: 'Electronics & Wearables', price: 100, compareAt: 200, inventory: 142, role: 'Primary Hero' },
  { id: 'mm-2', name: 'Apex Fit Pro Sport Edition', sku: 'AET-WT-002', image: smartWatch, category: 'Electronics & Wearables', price: 100, compareAt: 200, inventory: 89, role: 'Standard' },
  { id: 'mm-3', name: 'Aura Minimalist Calfskin Tote', sku: 'AET-HB-042', image: tote, category: 'Fashion & Apparel', price: 125, compareAt: 180, inventory: 340, role: 'Standard' },
  { id: 'mm-4', name: 'Artisan Canvas Weekender Bag', sku: 'AET-HB-005', image: weekender, category: 'Fashion & Apparel', price: 92, compareAt: 140, inventory: 18, role: 'Standard' },
  ...genProducts(44, 3),
];

// ------------------------------------------------------------------ placement presets and slot taxonomy

/** The three display positions seeded campaigns share; each record slices this array to vary its placement
 *  scope, so the list's 'Slot: All Locations' filter and the editor's position count read straight off it. */
const heroPlacements: Placement[] = [
  { name: 'Homepage Hero Carousel', sub: 'Priority Slot #1 (Primary Impression)' },
  { name: 'Explore Our Collections Grid', sub: 'Featured 2×2 Showcase Widget' },
  { name: 'Explore Trending Collection Shelf', sub: 'Category Landing Pages' },
];

/** The five merchandising templates: they feed the list's campaign-type filter, key the slotTone chip classes,
 *  and index 0 is the template a generated archive row or a blank collection starts on. */
export const SLOT_TYPES = [
  'Takeover Flash Grid',
  'Split Takeover Editorial',
  'Curated Rail Carousel',
  'High Velocity Banner Rail',
  'Standard Grid Curation',
];

/** Chip classes behind each card's slot-type pill; keyed by the exact SLOT_TYPES string, so a slot type that
 *  is not in here leaves the pill unstyled on the list screen. */
export const slotTone: Record<string, string> = {
  'Takeover Flash Grid': 'bg-violet-50 text-violet-700 border-violet-200',
  'Split Takeover Editorial': 'bg-blue-50 text-blue-700 border-blue-200',
  'Curated Rail Carousel': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'High Velocity Banner Rail': 'bg-sky-50 text-sky-700 border-sky-200',
  'Standard Grid Curation': 'bg-slate-100 text-slate-600 border-slate-200',
};

// ------------------------------------------------------------------ seeded campaigns (live tab seed)

// Twelve records for the 'Active & Scheduled' tab: windows are offsets from `now`, so a reload keeps every card
// in the same relative state, and scheduled rows carry zero revenue/conversions/impressions because the list
// prints an em dash for those. 'col-midsummer' is the only record filling the optional mobile and grid crops.
export const initialCollections: Collection[] = [
  {
    id: 'col-cyber', campaignId: 'COL-8824-CYBER', title: 'Cyber Monday Flash 2026', slug: 'cyber-monday-2024',
    slotType: 'Takeover Flash Grid', badge: 'Top Decile', badgeTone: 'bg-blue-600 text-white',
    status: 'active', image: cyberMonday, start: now - 35 * DAY, end: now + 3 * DAY,
    headline: 'Campaign live · Countdown timer active · All SKUs indexed and serving in grid slots',
    skuCount: 142, skuNote: 'Products Assigned (0 OOS)', revenue: 538200, conv: 7.8,
    eyebrow: 'CYBER MONDAY', promoBadge: 'UP TO 60% OFF', synopsis: 'Highest-velocity deal grid of the quarter.',
    tint: '#094777', placements: heroPlacements, products: genProducts(142, 0), impressions: 812000,
  },
  {
    id: 'col-fall', campaignId: 'COL-9102-VAL', title: 'Fall Luxury Curation 2026', slug: 'valentine-luxury-2025',
    slotType: 'Split Takeover Editorial', badge: 'High Basket', badgeTone: 'bg-rose-600 text-white',
    status: 'active', image: fallLuxury, start: now - 20 * DAY, end: now + 14 * DAY,
    headline: 'Campaign live · Merchandising rank updating in real-time from engagement data',
    skuCount: 58, skuNote: 'Curated Items (2 OOS)', revenue: 224800, conv: 6.2,
    eyebrow: 'FALL LUXURY', promoBadge: 'MEMBERS PRICE', synopsis: 'Considered autumn layers and gold-tone accessories.',
    tint: '#7c3aed', placements: heroPlacements.slice(0, 2), products: genProducts(58, 2), impressions: 402000,
  },
  {
    id: 'col-navratri', campaignId: 'COL-7740-DIW', title: 'Navratri Festive Specials 2026', slug: 'diwali-festive-2024',
    slotType: 'Curated Rail Carousel', badge: 'Seasonal Hero', badgeTone: 'bg-amber-500 text-white',
    status: 'active', image: navratri, start: now - 10 * DAY, end: now + 21 * DAY,
    headline: 'Campaign live · Festive banners serving across all regional storefronts',
    skuCount: 76, skuNote: 'Products Assigned (5 Limited Editions)', revenue: 312600, conv: 5.6,
    eyebrow: 'FESTIVE EDIT', promoBadge: 'GIFT READY', synopsis: 'Festive gifting rails with curated bundle pricing.',
    tint: '#ea580c', placements: heroPlacements, products: genProducts(76, 4), impressions: 511000,
  },
  {
    id: 'col-winter', campaignId: 'COL-6552-SUM', title: 'Winter Solstice Flash 2026', slug: 'summer-flash-2024',
    slotType: 'High Velocity Banner Rail', badge: 'Flash Sale', badgeTone: 'bg-red-600 text-white',
    status: 'scheduled', image: winterSolstice, start: now + 7 * DAY, end: now + 14 * DAY,
    headline: 'Awaiting activation on Oct 20, 00:00 UTC · All SKUs pre-staged in buffer queue',
    skuCount: 24, skuNote: 'Flash Items (Pre-assigned)', revenue: 0, conv: 0,
    eyebrow: 'WINTER SOLSTICE', promoBadge: '48H ONLY', synopsis: 'Short-window flash rail staged for solstice launch.',
    tint: '#0f766e', placements: heroPlacements.slice(0, 1), products: genProducts(24, 6), impressions: 0,
  },
  {
    id: 'col-holiday', campaignId: 'COL-5211-SPR', title: 'Holiday Preview 2026', slug: 'spring-blossom-2024',
    slotType: 'Standard Grid Curation', badge: 'Standard Grid', badgeTone: 'bg-teal-600 text-white',
    status: 'scheduled', image: holidayPreview, start: now + 11 * DAY, end: now + 25 * DAY,
    headline: 'Pre-flight checks pending · 42 products queued for category slot assignment',
    skuCount: 42, skuNote: 'Products Assigned (0 OOS)', revenue: 0, conv: 0,
    eyebrow: 'HOLIDAY PREVIEW', promoBadge: 'EARLY ACCESS', synopsis: 'Soft-launch preview rail for the holiday catalog.',
    tint: '#094777', placements: heroPlacements.slice(0, 2), products: genProducts(42, 8), impressions: 0,
  },
  {
    id: 'col-midsummer', campaignId: 'COL-SUMMER-2025', title: 'Midsummer Horizon & Performance Accessories', slug: 'summer-sale',
    slotType: 'Split Takeover Editorial', badge: 'Primary Header', badgeTone: 'bg-slate-700 text-white',
    status: 'active', image: midsummer, mobileImage: smartWatch, gridImage: satchel,
    start: now - 64 * DAY, end: now + 14 * DAY + 8 * 3_600_000,
    headline: 'Campaign live · 3 active display positions · Auto-archive armed on expiry',
    skuCount: 48, skuNote: 'Products Assigned (0 OOS)', revenue: 184500, conv: 4.8,
    eyebrow: 'HOT DEALS. COOL STYLES.', promoBadge: '50% OFF APEX & TOTES',
    synopsis: 'Resort-ready performance accessories anchored by the Apex smartwatch line.',
    tint: '#094777', placements: heroPlacements, products: midsummerProducts, impressions: 420000,
  },
  {
    id: 'col-apex', campaignId: 'COL-3310-APX', title: 'Apex Performance Footwear Drop', slug: 'apex-footwear-drop',
    slotType: 'High Velocity Banner Rail', badge: 'New Arrival', badgeTone: 'bg-emerald-600 text-white',
    status: 'active', image: blackFriday, start: now - 5 * DAY, end: now + 9 * DAY,
    headline: 'Campaign live · Drop inventory syncing hourly from warehouse feed',
    skuCount: 36, skuNote: 'Products Assigned (1 OOS)', revenue: 96400, conv: 3.9,
    eyebrow: 'APEX DROP', promoBadge: 'NEW SEASON', synopsis: 'Performance footwear launch rail.',
    tint: '#0f766e', placements: heroPlacements.slice(0, 2), products: genProducts(36, 1), impressions: 188000,
  },
  {
    id: 'col-heritage', campaignId: 'COL-2287-HGT', title: 'Heritage Gold Jewelry Vault', slug: 'heritage-gold-vault',
    slotType: 'Curated Rail Carousel', badge: 'High Margin', badgeTone: 'bg-amber-600 text-white',
    status: 'active', image: fallLuxury, start: now - 42 * DAY, end: now + 40 * DAY,
    headline: 'Campaign live · Vault pieces rotating by appointment availability',
    skuCount: 18, skuNote: 'Curated Items (0 OOS)', revenue: 268900, conv: 5.1,
    eyebrow: 'THE GOLD VAULT', promoBadge: 'CERTIFIED', synopsis: 'Heritage gold jewelry with certification badges.',
    tint: '#7c3aed', placements: heroPlacements.slice(1, 3), products: genProducts(18, 5), impressions: 141000,
  },
  {
    id: 'col-monsoon', campaignId: 'COL-9941-MON', title: 'Monsoon Grooming Edit', slug: 'monsoon-grooming-edit',
    slotType: 'Standard Grid Curation', badge: 'Restock', badgeTone: 'bg-sky-600 text-white',
    status: 'scheduled', image: springLuxe, start: now + 18 * DAY, end: now + 34 * DAY,
    headline: 'Scheduled launch pending · Vendor confirmations outstanding for 4 SKUs',
    skuCount: 22, skuNote: 'Products Assigned (Pre-assigned)', revenue: 0, conv: 0,
    eyebrow: 'MONSOON EDIT', promoBadge: 'RESTOCKED', synopsis: 'Humidity-proof grooming essentials.',
    tint: '#0f766e', placements: heroPlacements.slice(0, 1), products: genProducts(22, 7), impressions: 0,
  },
  {
    id: 'col-decor', campaignId: 'COL-6620-HDE', title: 'Festive Home Decor Showcase', slug: 'festive-home-decor',
    slotType: 'Split Takeover Editorial', badge: 'Seasonal Hero', badgeTone: 'bg-amber-500 text-white',
    status: 'active', image: holidayPreview, start: now - 15 * DAY, end: now + 6 * DAY,
    headline: 'Campaign live · Editorial split serving on desktop and tablet rails',
    skuCount: 64, skuNote: 'Products Assigned (3 OOS)', revenue: 142700, conv: 4.4,
    eyebrow: 'FESTIVE HOME', promoBadge: 'STYLE SAVE', synopsis: 'Statement decor for festive entertaining.',
    tint: '#ea580c', placements: heroPlacements, products: genProducts(64, 9), impressions: 233000,
  },
  {
    id: 'col-coffee', campaignId: 'COL-4471-COF', title: 'Artisan Coffee Roasters Week', slug: 'artisan-coffee-week',
    slotType: 'Curated Rail Carousel', badge: 'Tasting Notes', badgeTone: 'bg-orange-700 text-white',
    status: 'scheduled', image: matcha, start: now + 26 * DAY, end: now + 33 * DAY,
    headline: 'Awaiting activation · Roast schedule locked with three partner roasters',
    skuCount: 28, skuNote: 'Products Assigned (Pre-assigned)', revenue: 0, conv: 0,
    eyebrow: 'ROASTERS WEEK', promoBadge: 'FRESH DROP', synopsis: 'Single-origin tasting flight curation.',
    tint: '#78350f', placements: heroPlacements.slice(1, 2), products: genProducts(28, 2), impressions: 0,
  },
  {
    id: 'col-eyewear', campaignId: 'COL-8830-EYW', title: 'Luxury Eyewear Trunk Show', slug: 'luxury-eyewear-trunk',
    slotType: 'Takeover Flash Grid', badge: 'Invite Only', badgeTone: 'bg-slate-800 text-white',
    status: 'active', image: midsummer, start: now - 3 * DAY, end: now + 4 * DAY,
    headline: 'Campaign live · Invite-gated pricing applied at cart',
    skuCount: 12, skuNote: 'Curated Items (0 OOS)', revenue: 88300, conv: 6.9,
    eyebrow: 'TRUNK SHOW', promoBadge: 'INVITE ONLY', synopsis: 'Hand-finished frames from atelier partners.',
    tint: '#7c3aed', placements: heroPlacements.slice(0, 2), products: genProducts(12, 4), impressions: 97000,
  },
  {
    id: 'col-knit', campaignId: 'COL-1102-KNT', title: 'Winter Knitwear Pre-Drop', slug: 'winter-knitwear-predrop',
    slotType: 'High Velocity Banner Rail', badge: 'Waitlist', badgeTone: 'bg-indigo-600 text-white',
    status: 'scheduled', image: overcoat, start: now + 40 * DAY, end: now + 52 * DAY,
    headline: 'Pre-drop telemetry collecting · Waitlist signups open on PDP',
    skuCount: 31, skuNote: 'Products Assigned (Pre-assigned)', revenue: 0, conv: 0,
    eyebrow: 'KNIT PRE-DROP', promoBadge: 'WAITLIST', synopsis: 'Cashmere and merino knits ahead of season.',
    tint: '#094777', placements: heroPlacements.slice(0, 1), products: genProducts(31, 6), impressions: 0,
  },
  {
    id: 'col-campus', campaignId: 'COL-7729-CMP', title: 'Campus Essentials Bundle', slug: 'campus-essentials',
    slotType: 'Standard Grid Curation', badge: 'Bundle', badgeTone: 'bg-teal-600 text-white',
    status: 'paused', image: bagsHero, start: now - 30 * DAY, end: now + 2 * DAY,
    headline: 'Campaign paused · Slots frozen pending budget reapproval from finance',
    skuCount: 40, skuNote: 'Products Assigned (6 OOS)', revenue: 57200, conv: 2.7,
    eyebrow: 'CAMPUS EDIT', promoBadge: 'BUNDLE SAVE', synopsis: 'Back-to-campus bundles across four categories.',
    tint: '#0f766e', placements: heroPlacements.slice(1, 3), products: genProducts(40, 1), impressions: 122000,
  },
];

// ------------------------------------------------------------------ archive seed (history tab)

// Expired records for the 'Collection History & Expired' tab. The five hand-written rows pin their windows to
// literal ISO dates (they must stay in the past regardless of when the module loads), and the appended spread
// synthesises twelve more by walking backwards from `now` 40 days at a time, with skuCount/revenue/impressions
// all derived from the row index so the archive grows deterministically.
export const archivedCollections: Collection[] = [
  {
    id: 'arc-summer', campaignId: 'COL-4410-SUM', title: 'Summer Clearance 2025', slug: 'summer-clearance-2025',
    slotType: 'Takeover Flash Grid', badge: 'Ended', badgeTone: 'bg-emerald-600 text-white',
    status: 'expired', image: summerClearance, start: Date.parse('2025-06-01T00:00:00Z'), end: Date.parse('2025-06-30T23:59:00Z'),
    headline: 'Campaign ended · All slots deallocated · Products returned to standard catalog',
    skuCount: 89, skuNote: 'Products Returned (12 Discontinued)', revenue: 412300, conv: 4.1,
    eyebrow: 'CLEARANCE', promoBadge: 'FINAL MARKDOWN', synopsis: 'End-of-season clearance event.',
    tint: '#094777', placements: heroPlacements, products: genProducts(89, 0), impressions: 640000,
  },
  {
    id: 'arc-spring', campaignId: 'COL-3287-SPL', title: 'Spring Luxe Edit 2025', slug: 'spring-luxe-edit-2025',
    slotType: 'Split Takeover Editorial', badge: 'Ended', badgeTone: 'bg-emerald-600 text-white',
    status: 'expired', image: springLuxe, start: Date.parse('2025-03-01T00:00:00Z'), end: Date.parse('2025-03-31T23:59:00Z'),
    headline: 'Campaign ended · Final merchandising snapshot archived · Revenue finalized',
    skuCount: 34, skuNote: 'Curated Items (8 Archived)', revenue: 187500, conv: 3.9,
    eyebrow: 'SPRING LUXE', promoBadge: 'ATELIER PICKS', synopsis: 'Spring editorial takeover.',
    tint: '#7c3aed', placements: heroPlacements.slice(0, 2), products: genProducts(34, 3), impressions: 310000,
  },
  {
    id: 'arc-lunar', campaignId: 'COL-2198-LNY', title: 'Lunar New Year Deals 2025', slug: 'lunar-new-year-2025',
    slotType: 'Curated Rail Carousel', badge: 'Ended', badgeTone: 'bg-emerald-600 text-white',
    status: 'expired', image: lunarNewYear, start: Date.parse('2025-01-15T00:00:00Z'), end: Date.parse('2025-02-15T23:59:00Z'),
    headline: 'Campaign ended · Festive banners removed from all regional storefronts',
    skuCount: 62, skuNote: 'Products Assigned (15 Delisted)', revenue: 278900, conv: 5.2,
    eyebrow: 'LUNAR NEW YEAR', promoBadge: 'RED ENVELOPE', synopsis: 'Festive gifting carousel.',
    tint: '#ea580c', placements: heroPlacements, products: genProducts(62, 5), impressions: 455000,
  },
  {
    id: 'arc-blackfriday', campaignId: 'COL-1055-BF', title: 'Black Friday Blitz 2024', slug: 'black-friday-blitz-2024',
    slotType: 'High Velocity Banner Rail', badge: 'Expired', badgeTone: 'bg-red-600 text-white',
    status: 'expired', image: blackFriday, start: Date.parse('2024-11-22T00:00:00Z'), end: Date.parse('2024-11-29T23:59:00Z'),
    headline: 'Campaign ended · Flash deals expired · All discount codes deactivated',
    skuCount: 156, skuNote: 'Flash Items (All Expired)', revenue: 921400, conv: 9.3,
    eyebrow: 'BLACK FRIDAY', promoBadge: 'DOORBUSTER', synopsis: 'Highest revenue event in catalog history.',
    tint: '#094777', placements: heroPlacements, products: genProducts(156, 2), impressions: 1240000,
  },
  {
    id: 'arc-valentine', campaignId: 'COL-0899-VAL', title: "Valentine's Day Drop 2024", slug: 'valentines-drop-2024',
    slotType: 'Standard Grid Curation', badge: 'Ended', badgeTone: 'bg-emerald-600 text-white',
    status: 'expired', image: perfume, start: Date.parse('2024-02-01T00:00:00Z'), end: Date.parse('2024-02-14T23:59:00Z'),
    headline: 'Campaign ended · 28 products returned to standard pricing · Archive complete',
    skuCount: 28, skuNote: 'Products Assigned (5 Removed)', revenue: 145200, conv: 2.8,
    eyebrow: 'VALENTINE', promoBadge: 'GIFT WRAPPED', synopsis: 'Fragrance and gifting grid.',
    tint: '#be123c', placements: heroPlacements.slice(0, 1), products: genProducts(28, 7), impressions: 208000,
  },
  ...[
    ['Autumn Equinox Drop 2024', 'autumn-equinox-2024', cyberMonday],
    ['Festive Rail Finale 2024', 'festive-rail-finale', fallLuxury],
    ['Campus Kickback 2024', 'campus-kickback', bagsHero],
    ['Monsoon Refresh 2024', 'monsoon-refresh', springLuxe],
    ['Heritage Week 2023', 'heritage-week-2023', navratri],
    ['Solstice Clear 2023', 'solstice-clear', winterSolstice],
    ['Gilded Holiday Edit 2023', 'gilded-holiday', holidayPreview],
    ['Coastal Capsule 2023', 'coastal-capsule', midsummer],
    ['Bakery Week 2023', 'bakery-week', matcha],
    ['Vessel & Clay 2022', 'vessel-clay', flask],
    ['Noir Fragrance Month 2022', 'noir-fragrance', perfume],
    ['Trail Gear Blowout 2022', 'trail-gear', blackFriday],
  ].map(([title, slug, img], i) => ({
    id: `arc-gen-${i}`,
    campaignId: `COL-${9000 - i * 37}-GEN`,
    title: title as string,
    slug: slug as string,
    slotType: SLOT_TYPES[i % SLOT_TYPES.length],
    badge: 'Ended',
    badgeTone: 'bg-emerald-600 text-white',
    status: 'expired' as CollectionStatus,
    image: img as string,
    start: now - (700 + i * 40) * DAY,
    end: now - (660 + i * 40) * DAY,
    headline: 'Campaign ended · Snapshot preserved for re-release',
    skuCount: 14 + i * 5,
    skuNote: 'Products Returned',
    revenue: 42000 + i * 9600,
    conv: 2 + (i % 5) * 0.6,
    eyebrow: 'ARCHIVE',
    promoBadge: 'ENDED',
    synopsis: '',
    tint: '#094777',
    placements: heroPlacements.slice(0, 1),
    products: genProducts(14 + i * 5, i),
    impressions: 60000 + i * 12000,
  })),
];

// ------------------------------------------------------------------ helpers for the create flow

/** Fresh draft record: slate 'Draft' badge, scheduled status, a seven-day window from now, an empty product
 *  matrix and zeroed analytics. Both wizards assemble their record inline instead, so no screen imports this. */
export const blankCollection = (): Collection => ({
  id: '', campaignId: '', title: '', slug: '', slotType: SLOT_TYPES[0], badge: 'Draft',
  badgeTone: 'bg-slate-500 text-white', status: 'scheduled', image: midsummer,
  start: Date.now(), end: Date.now() + 7 * DAY,
  headline: 'Draft · Not yet published', skuCount: 0, skuNote: 'Products Assigned (0 OOS)',
  revenue: 0, conv: 0, eyebrow: '', promoBadge: '', synopsis: '', tint: '#094777',
  placements: heroPlacements.slice(0, 1), products: [], impressions: 0,
});

/** Pseudo-unique campaign code 'COL-<n>-NEW': 1000 plus seven per existing row, jittered by up to 89, so a
 *  duplicate or a publish reads as a fresh code without any server-side sequence. */
export const nextCampaignId = (list: Collection[]) => {
  const n = 1000 + list.length * 7 + Math.floor(Math.random() * 90);
  return `COL-${n}-NEW`;
};
