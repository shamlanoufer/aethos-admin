// Mock data behind the Curated Packages screens: imported by Packages.tsx (the list), PackageEditor.tsx (the
// editor rails) and PackageCard.tsx (the storefront card); PkgThumb borrows its Focus type and Reviews borrows
// the catalogItem lookup. Prices are authored in LKR and every money figure derives from these rows, so the
// economics, readiness and list rails never disagree; initialPackages() seeds from the row index, not randomness.
import matchaImg from '../assets/images/product_matcha_jar_1792472407247.jpg';
import flaskImg from '../assets/images/product_thermal_flask_1792472407419.jpg';
import watchImg from '../assets/images/product_smart_watch_1792472406675.jpg';
import perfumeImg from '../assets/images/product_perfume_bottle_1792472406969.jpg';
import coatImg from '../assets/images/product_wool_overcoat_1792472408307.jpg';
import toteImg from '../assets/images/prod_tote_bag.png';
import satchelImg from '../assets/images/prod_satchel_bag.png';
import pouchImg from '../assets/images/prod_crossbody_pouch.png';
import weekenderImg from '../assets/images/prod_weekender_bag.png';

// ------------------------------------------------------------------ currency formatters

/**
 * Deterministic data behind the Curated Packages screens. Prices are authored in LKR because the
 * storefront sells in LKR; every money figure the editor prints is derived from these rows rather
 * than hard-coded, so the economics rail, the readiness rail and the list table can never disagree.
 */

/** Rounds to whole rupees and prefixes "LKR "; the canonical currency string printed across the screens. */
export const LKR = (n: number) => `LKR ${Math.round(n).toLocaleString('en-US')}`;
/** Signed delta like "+LKR 1,200"; negatives render with a unicode minus, not an ASCII hyphen. */
export const lkrDelta = (n: number) => `${n < 0 ? '−' : '+'}${LKR(Math.abs(n))}`;

// ------------------------------------------------------------------ product catalog pool and thumbnails

/** Which part of a shared studio photograph a thumbnail crops into. */
export type Focus = 'wide' | 'tin' | 'bowl' | 'whisk' | 'scoop' | 'pour';

/** One merchandised SKU the pickers browse; msrp and cogs are LKR, stock is whole units. */
export interface CatalogItem {
  sku: string;
  name: string;
  meta: string;
  msrp: number;
  cogs: number;
  stock: number;
  img: string;
  focus: Focus;
}

/** The merchandised product pool the core-item and add-on pickers browse. */
export const PKG_CATALOG: CatalogItem[] = [
  { sku: 'MAT-UJJI-30G', name: 'Ceremonial Uji Matcha (30g)', meta: 'Pure Tea', msrp: 6500, cogs: 3200, stock: 120, img: matchaImg, focus: 'tin' },
  { sku: 'WHK-BAM-100', name: 'Handcrafted Bamboo Whisk (100-Prong)', meta: 'Whisk & Stand', msrp: 5800, cogs: 2100, stock: 64, img: matchaImg, focus: 'whisk' },
  { sku: 'BWL-CHW-D1', name: 'Handmade Stoneware Chawan (Tea Bowl)', meta: 'Ceramic Vessel', msrp: 9500, cogs: 4600, stock: 18, img: matchaImg, focus: 'bowl' },
  { sku: 'SCP-BAM-01', name: 'Curved Bamboo Chashaku Scoop', meta: 'Measurement', msrp: 1800, cogs: 600, stock: 240, img: matchaImg, focus: 'scoop' },
  { sku: 'CNST-N2O-60G', name: 'Nitrogen Sealed Canister (60g)', meta: 'Storage', msrp: 4200, cogs: 1500, stock: 96, img: matchaImg, focus: 'tin' },
  { sku: 'MUG-DWL-180', name: 'Double-Walled Stoneware Tasting Mug', meta: 'Drinkware', msrp: 4500, cogs: 1700, stock: 42, img: matchaImg, focus: 'bowl' },
  { sku: 'CRF-CB-500', name: 'Cold Brew Glass Carafe (500ml)', meta: 'Brewing', msrp: 5000, cogs: 2200, stock: 30, img: flaskImg, focus: 'pour' },
  { sku: 'SVP-MESH-80', name: 'Stainless Fine Mesh Matcha Sieve', meta: 'Sifting', msrp: 2200, cogs: 780, stock: 150, img: matchaImg, focus: 'scoop' },
  { sku: 'TRV-STL-1000', name: 'Aura Hydro Vacuum Flask (1L)', meta: 'Insulated Travel', msrp: 7200, cogs: 3100, stock: 88, img: flaskImg, focus: 'wide' },
  { sku: 'EDP-AMB-50', name: 'Aura Eau de Parfum', meta: 'Amber & Vetiver · 50ml', msrp: 19600, cogs: 8400, stock: 46, img: perfumeImg, focus: 'wide' },
  { sku: 'AET-WT-002', name: 'Apex Fit Pro Smartwatch', meta: 'Tan Leather · 42mm', msrp: 83200, cogs: 33300, stock: 22, img: watchImg, focus: 'wide' },
  { sku: 'AET-HB-042', name: 'Aura Minimalist Calfskin Tote', meta: 'Terracotta Earth Tone', msrp: 71700, cogs: 28700, stock: 34, img: toteImg, focus: 'wide' },
  { sku: 'AET-HB-018', name: 'Saffiano Structured Satchel', meta: 'Cognac Tan', msrp: 61900, cogs: 24800, stock: 19, img: satchelImg, focus: 'wide' },
  { sku: 'AET-HB-077', name: 'Nappa Crossbody Mini Pouch', meta: 'Black · Grain Leather', msrp: 34300, cogs: 13700, stock: 58, img: pouchImg, focus: 'wide' },
  { sku: 'AET-HB-005', name: 'Artisan Canvas Weekender', meta: 'Sand / Olive Trim', msrp: 51600, cogs: 20600, stock: 27, img: weekenderImg, focus: 'wide' },
  { sku: 'AET-CL-104', name: 'Merino Wool Trench', meta: 'Oatmeal / Medium', msrp: 89300, cogs: 35700, stock: 12, img: coatImg, focus: 'wide' },
  { sku: 'AET-ST-011', name: 'Heritage Notebook Set', meta: 'Linen Wrap · 3 Pack', msrp: 11000, cogs: 4600, stock: 130, img: coatImg, focus: 'pour' },
  { sku: 'KIT-PRW-4P', name: 'Picnic Waxed Cotton Four-Piece', meta: 'Outdoor Service', msrp: 16400, cogs: 7900, stock: 41, img: weekenderImg, focus: 'pour' },
];

/** Resolves a SKU to its catalog row; an unmapped SKU yields a zero-priced placeholder so rails never throw. */
export const catalogItem = (sku: string): CatalogItem =>
  PKG_CATALOG.find((c) => c.sku === sku) ?? { sku, name: sku, meta: 'Unmapped SKU', msrp: 0, cogs: 0, stock: 0, img: matchaImg, focus: 'wide' };

/** The paulownia presentation box every bundle is priced with. */
export const BOX_FEE = 5000;
/** What the studio pays for that box; folded into cogsTotal only when a bundle has core items. */
export const BOX_COGS = 1200;

// ------------------------------------------------------------------ package and customization record shapes

/** Publication state of a capsule; drives PKG_STATUS_META styling and the filter pills. */
export type PackageStatus = 'live' | 'draft' | 'scheduled' | 'archived';
/** How a customization group renders in the dialog: a radio list, a colour swatch, or a size picker. */
export type GroupKind = 'radio' | 'swatch' | 'picker';

/** One selectable option inside a group; delta is its LKR surcharge over the bundle (0 means included). */
export interface Choice {
  id: string;
  label: string;
  desc: string;
  delta: number;
  stock: number;
  hex?: string;
  img?: string;
  focus?: Focus;
}

/** A customization question in the dialog: a set of choices bound to one core SKU (targetSku). */
export interface CustomGroup {
  id: string;
  name: string;
  /** Short merchandiser-facing label printed on the group card. */
  target: string;
  /** The core SKU the dialog personalizes; a core item with a group pointing at it is "Customizer Linked". */
  targetSku: string;
  kind: GroupKind;
  choices: Choice[];
  defaultId?: string;
}

/** A companion SKU offered at bundle price, plus whether it can itself be customized. */
export interface AddOn {
  sku: string;
  customizable: boolean;
}

/** One keepsake-box photograph; focus picks the crop region of the shared studio image. */
export interface GalleryAsset {
  id: string;
  img: string;
  focus: Focus;
  tag?: string;
}

/** A full bundle record: composition and pricing inputs plus its 30-day performance snapshots. */
export interface CuratedPackage {
  id: string;
  sku: string;
  name: string;
  category: string;
  story: string;
  ratingOn: boolean;
  rating: number;
  reviews: number;
  buyers: string;
  base: number;
  core: string[];
  groups: CustomGroup[];
  customizerOn: boolean;
  addOns: AddOn[];
  maxAddOns: number;
  bundlePct: number;
  gallery: GalleryAsset[];
  status: PackageStatus;
  featured: boolean;
  capacity: number;
  sold: number;
  /** The checkout nags the shopper when the keepsake box holds more companions than this. */
  warnAt: number;
  bottleneckSku: string;
  createdAgo: number;
  gmv30: number;
  orders30: number;
  attach: number;
}

// ------------------------------------------------------------------ categories, statuses, pills and columns

/** Merchandising category tree; the leaf after " > " is the short category shown in the list. */
export const PKG_CATEGORIES = [
  'Food & Living > Tea & Ceremony Rituals',
  'Food & Living > Coffee & Brewing',
  'Fragrance & Beauty > Signature Scents',
  'Bags & Leather Goods > Everyday Carry',
  'Travel & Luggage > Weekend Escapes',
  'Electronics & Smart Tech > Desk & Wearables',
  'Outerwear & Tailoring > Cold Weather',
  'Studio & Stationery > Writing Rituals',
];

/** Per-status label, pill text and Tailwind classes reused by chips, the table and the bulk dialog. */
export const PKG_STATUS_META: Record<PackageStatus, { label: string; pill: string; chip: string; dot: string }> = {
  live: { label: 'Active & Live', pill: 'Live', chip: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  draft: { label: 'Draft', pill: 'Draft', chip: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  scheduled: { label: 'Scheduled', pill: 'Scheduled', chip: 'bg-[#094777]/8 text-[#094777]', dot: 'bg-[#094777]' },
  archived: { label: 'Archived', pill: 'Archived', chip: 'bg-rose-50 text-rose-700', dot: 'bg-rose-400' },
};

/** Status filter tabs; each key pairs a label with the predicate that selects its rows. */
export const PKG_PILLS: { key: string; label: string; test: (p: CuratedPackage) => boolean }[] = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'live', label: 'Active & Live', test: (p) => p.status === 'live' },
  { key: 'draft', label: 'Drafts', test: (p) => p.status === 'draft' },
  { key: 'scheduled', label: 'Scheduled', test: (p) => p.status === 'scheduled' },
  { key: 'archived', label: 'Archived', test: (p) => p.status === 'archived' },
];

/** Table column titles; "Package & SKU" stays pinned while the rest are toggleable. */
export const PKG_COLUMNS = [
  'Package & SKU',
  'Base Pricing & Delta',
  'Core Components',
  'Customizer Rules',
  'Inventory & Bottleneck',
  'Bundle Performance',
  'Status',
];

// ------------------------------------------------------------------ derived economics

/** Catalog names carry parenthetical specs; the rails print the short merchandising name. */
export const shortName = (n: string) => n.replace(/\s*\(.*?\)\s*/g, '').trim();
// keep the trailing k words of a short name so add-on labels stay compact
const tailWords = (n: string, k: number) => shortName(n).split(' ').slice(-k).join(' ');

/** Zeros are phrased with decimals so an empty bundle still reads as money. */
export const money = (n: number) => (n ? LKR(n) : 'LKR 0.00');

/** Sum of the core items' standalone shelf (MSRP) prices, in LKR. */
export const msrpTotal = (p: CuratedPackage) => p.core.reduce((n, sku) => n + catalogItem(sku).msrp, 0);
/** What buying each core item plus the presentation box would cost separately, in LKR. */
export const benchmarkTotal = (p: CuratedPackage) => msrpTotal(p) + BOX_FEE;
/** LKR the bundle shaves off that benchmark total; the headline saving advertised to shoppers. */
export const bundleSavings = (p: CuratedPackage) => benchmarkTotal(p) - p.base;
/** The advertised percentage is quoted against the sum of the core items, not the boxed benchmark. */
export const savingsPct = (p: CuratedPackage) => (msrpTotal(p) ? Math.round((bundleSavings(p) / msrpTotal(p)) * 100) : 0);
/** Bundled cost of goods in LKR: core cogs summed, plus the box cost only when the bundle has items. */
export const cogsTotal = (p: CuratedPackage) => p.core.reduce((n, sku) => n + catalogItem(sku).cogs, 0) + (p.core.length ? BOX_COGS : 0);

/** Bundle price of an add-on: the privilege discount, floored to a tidy LKR 50. */
export const addOnPrice = (p: CuratedPackage, sku: string) => {
  const retail = catalogItem(sku).msrp;
  // Take the bundle percent off the shelf price, then floor to a tidy 50 LKR step.
  return Math.floor((retail * (1 - p.bundlePct / 100)) / 50) * 50;
};

/**
 * The basket the margin rail models: the base bundle, the priciest glaze surcharge the shopper can
 * hit, and the featured companion (add-ons are merchandised in the order the dialog shows them).
 */
export interface Simulation {
  upgradeDelta: number;
  upgradeLabel: string;
  addOnSku: string;
  addOnDelta: number;
  addOnLabel: string;
  total: number;
  cogs: number;
  profit: number;
  margin: number;
  healthy: boolean;
}

// Extracts the distinguishing noun from a group name for the "Simulated <X> Upgrade" label.
const upgradeWord = (name: string) => {
  const parts = shortName(name)
    .split(' & ')
    .map((s) => s.trim())
    .filter(Boolean);
  // Prefer the segment after " & "; otherwise fall back to the last name segment.
  const seg = parts.length > 1 ? parts[1] : parts[parts.length - 1] ?? '';
  const words = seg.split(' ');
  return words.length > 1 ? words[words.length - 1] : seg;
};

/** Models one shopper basket (base + largest selectable surcharge + first add-on); money fields are LKR, margin a percent. */
export function simulate(p: CuratedPackage): Simulation {
  let upgradeDelta = 0;
  let upgradeLabel = '';
  if (p.customizerOn) {
    // Model the upgrade off a colour swatch when present, else off any group.
    const swatches = p.groups.filter((g) => g.kind === 'swatch');
    const pool = swatches.length ? swatches : p.groups;
    pool.forEach((g) => {
      // The single largest surcharge selectable within this group.
      const top = g.choices.reduce((m, c) => Math.max(m, c.delta), 0);
      if (top > upgradeDelta) {
        upgradeDelta = top;
        upgradeLabel = `Simulated ${upgradeWord(g.name)} Upgrade`;
      }
    });
  }
  // The first companion, priced at its bundle privilege (add-ons show in dialog order).
  const addOnSku = p.addOns[0]?.sku ?? '';
  const addOnDelta = addOnSku ? addOnPrice(p, addOnSku) : 0;
  // Basket in LKR = base bundle + modelled upgrade + add-on price.
  const total = p.base + upgradeDelta + addOnDelta;
  const cogs = cogsTotal(p) + (addOnSku ? catalogItem(addOnSku).cogs : 0);
  const profit = total - cogs;
  // Margin as a percent to one decimal; the return treats >= 50 as healthy.
  const margin = total ? Math.round((profit / total) * 1000) / 10 : 0;
  return {
    upgradeDelta,
    upgradeLabel,
    addOnSku,
    addOnDelta,
    addOnLabel: addOnSku ? `Simulated ${tailWords(catalogItem(addOnSku).name, 2)} Add-On` : '',
    total,
    cogs,
    profit,
    margin,
    healthy: margin >= 50,
  };
}

/** Checkout total (LKR) the shopper's simulated basket would amount to. */
export const simCheckout = (p: CuratedPackage) => simulate(p).total;
/** Gross profit (LKR) of the simulated basket: revenue minus cost of goods. */
export const grossProfit = (p: CuratedPackage) => simulate(p).profit;
/** Simulated margin as a percentage with one decimal place. */
export const marginPct = (p: CuratedPackage) => simulate(p).margin;
/** Profit against the standalone shelf value, so the list shows the margin that survives the advertised saving. */
export const shelfMargin = (p: CuratedPackage) => (benchmarkTotal(p) ? Math.round(((p.base - cogsTotal(p)) / benchmarkTotal(p)) * 1000) / 10 : 0);
/** Buckets a margin percent into Healthy (>= 50), Watch (>= 40), else At Risk. */
export const marginHealth = (m: number) => (m >= 50 ? 'Healthy' : m >= 40 ? 'Watch' : 'At Risk');

/** Sellable bundles left in the limited run, floored at zero. */
export const bundlesLeft = (p: CuratedPackage) => Math.max(0, p.capacity - p.sold);
/** Percent of the run already sold; 0 when no run size was authored. */
export const capacityPct = (p: CuratedPackage) => (p.capacity ? Math.round((p.sold / p.capacity) * 100) : 0);
/** The catalog row whose stock most tightly caps how many of this bundle can ship. */
export const bottleneck = (p: CuratedPackage) => catalogItem(p.bottleneckSku);

/** A capsule without a limited run size has no sell-out state yet. */
export const stockState = (p: CuratedPackage) => (p.capacity === 0 ? 'unset' : bundlesLeft(p) === 0 ? 'out' : bundlesLeft(p) <= 25 ? 'low' : 'healthy');

// ------------------------------------------------------------------ readiness & validation

/** One readiness gate: whether it passes, its label, and the value text shown beside it. */
export interface ReadinessCheck {
  ok: boolean;
  label: string;
  value: string;
}

/** Evaluates the editor's publish gates and reports both the percent passed and each gate's value text. */
export function readiness(p: CuratedPackage): { pct: number; checks: ReadinessCheck[] } {
  const checks: ReadinessCheck[] = [
    {
      ok: !!p.name.trim() && !!p.category && !!p.story.trim(),
      label: 'Basic Info & Story',
      value: !p.name.trim() ? 'Name missing' : !p.category ? 'Category missing' : !p.story.trim() ? 'Story missing' : 'Complete',
    },
    { ok: p.gallery.length > 0, label: 'Keepsake Gallery (Min. 1)', value: `${p.gallery.length} Asset${p.gallery.length === 1 ? '' : 's'}` },
    { ok: p.core.length >= 2, label: 'Core Items (Min. 2 SKUs)', value: `${p.core.length} Linked` },
    { ok: !p.customizerOn || p.groups.length > 0, label: 'Customization Groups', value: p.customizerOn ? `${p.groups.length} Group${p.groups.length === 1 ? '' : 's'}` : 'Disabled' },
    { ok: p.addOns.length > 0, label: 'Companion Add-Ons', value: p.addOns.length ? `Cap Set: ${p.maxAddOns}` : 'None' },
  ];
  // Readiness percent is gates passed over gates total.
  const passed = checks.filter((c) => c.ok).length;
  return { pct: Math.round((passed / checks.length) * 100), checks };
}

/** Publish blockers, checked in order: returns the first failing message, or null when publish-ready. */
export function validatePackage(p: CuratedPackage): string | null {
  if (!p.name.trim()) return 'A package display name is required before publishing.';
  if (p.name.trim().length > 60) return 'Package display name is capped at 60 characters.';
  if (!p.category) return 'Pick the primary merchandising category the package files under.';
  if (p.base <= 0) return 'Base package retail price must be greater than zero.';
  if (p.core.length < 2) return 'Packages require at least 2 core products before they can publish.';
  if (p.gallery.length === 0) return 'Upload at least one keepsake box photograph.';
  if (p.customizerOn && p.groups.length === 0) return 'The customization engine is on but no selection group is configured.';
  if (p.customizerOn && p.groups.some((g) => g.choices.length < 2)) return 'Every customization group needs at least two choices.';
  if (p.bundlePct < 0 || p.bundlePct > 60) return 'Bundle privilege discount must sit between 0% and 60%.';
  if (p.maxAddOns < 1) return 'Shoppers need at least one add-on slot when companions are assigned.';
  if (p.base > benchmarkTotal(p)) return `The bundle price of ${LKR(p.base)} is above the ${LKR(benchmarkTotal(p))} standalone value · no saving to advertise.`;
  return null;
}

// ------------------------------------------------------------------ authored flagship

// The flagship's three customizer groups (radio, swatch and picker), hand-authored.
const MATCHA_GROUPS: CustomGroup[] = [
  {
    id: 'g1',
    name: 'Curvature & Node Style',
    target: 'Curved Bamboo Scoop',
    targetSku: 'SCP-BAM-01',
    kind: 'radio',
    defaultId: 'c1',
    choices: [
      { id: 'c1', label: 'Single Bend Golden Bamboo', desc: 'Standard 100-prong everyday curvature', delta: 0, stock: 140 },
      { id: 'c2', label: 'Twin-Node Master Carving', desc: 'Dual joint knuckle with reinforced tactile grip', delta: 350, stock: 65 },
      { id: 'c3', label: 'Kurotake Smoked Black Bamboo', desc: 'Aged thatch-smoked bamboo with rich patina', delta: 800, stock: 24 },
    ],
  },
  {
    id: 'g2',
    name: 'Finish & Glaze',
    target: 'Stoneware Chawan',
    targetSku: 'BWL-CHW-D1',
    kind: 'swatch',
    defaultId: 'c1',
    choices: [
      { id: 'c1', label: 'Celadon Mist', desc: 'Included (+LKR 0)', delta: 0, stock: 42, hex: '#A4B3A2', img: matchaImg, focus: 'bowl' },
      { id: 'c2', label: 'Sakura Blush', desc: 'Included (+LKR 0)', delta: 0, stock: 30, hex: '#F5DDD4', img: matchaImg, focus: 'bowl' },
      { id: 'c3', label: 'Deep Basalt', desc: '+LKR 500 Glaze Surcharge', delta: 500, stock: 18, hex: '#2B2E33', img: matchaImg, focus: 'bowl' },
      { id: 'c4', label: 'Shino Glaze', desc: 'Included (+LKR 0)', delta: 0, stock: 15, hex: '#DCCBBE', img: matchaImg, focus: 'bowl' },
    ],
  },
  {
    id: 'g3',
    name: 'Matcha Canister Volume Size',
    target: 'Ceremonial Uji Matcha',
    targetSku: 'MAT-UJJI-30G',
    kind: 'picker',
    defaultId: 'c1',
    choices: [
      { id: 'c1', label: '30g Daily Ritual Canister', desc: 'Fresh nitrogen sealed tin', delta: 0, stock: 120 },
      { id: 'c2', label: '60g Reserve Double Tin', desc: 'Two 30g canisters inside', delta: 1800, stock: 54 },
      { id: 'c3', label: '100g Master Collector Vault', desc: 'Limited harvest sealed wood caddy', delta: 3500, stock: 9 },
    ],
  },
];

// The flagship keepsake gallery: the wide hero shot plus four focus crops of the same studio photo.
const MATCHA_GALLERY: GalleryAsset[] = [
  { id: 'a1', img: matchaImg, focus: 'wide', tag: 'Primary' },
  { id: 'a2', img: matchaImg, focus: 'tin' },
  { id: 'a3', img: matchaImg, focus: 'whisk' },
  { id: 'a4', img: matchaImg, focus: 'bowl' },
  { id: 'a5', img: matchaImg, focus: 'scoop' },
];

/** The hand-authored tea capsule: shown first in the list and referenced by the editor's economics rails. */
export const FLAGSHIP: CuratedPackage = {
  id: 'PKG-MAT-01',
  sku: 'PKG-MAT-01',
  name: 'The Everyday Matcha Ritual',
  category: PKG_CATEGORIES[0],
  story:
    "A calming tea ritual curated to help you pause, savor, and recharge. Hand-assembled in Sri Lanka with authentic ceremonial Japanese tools and artisanal basalt stoneware.",
  ratingOn: true,
  rating: 4.9,
  reviews: 128,
  buyers: '1,250+ bought this item',
  base: 25000,
  core: ['MAT-UJJI-30G', 'WHK-BAM-100', 'BWL-CHW-D1', 'SCP-BAM-01'],
  groups: MATCHA_GROUPS,
  customizerOn: true,
  addOns: [
    { sku: 'MUG-DWL-180', customizable: true },
    { sku: 'CRF-CB-500', customizable: false },
    { sku: 'SVP-MESH-80', customizable: false },
  ],
  maxAddOns: 2,
  bundlePct: 15,
  gallery: MATCHA_GALLERY,
  status: 'live',
  featured: true,
  capacity: 120,
  sold: 102,
  warnAt: 2,
  bottleneckSku: 'BWL-CHW-D1',
  createdAgo: 214,
  gmv30: 1180000,
  orders30: 46,
  attach: 68.2,
};

// ------------------------------------------------------------------ sibling catalogue

// Compact authoring row for a sibling capsule; build() expands it into a full CuratedPackage.
interface PSpec {
  sku: string;
  name: string;
  cat: number;
  base: number;
  core: string[];
  status: PackageStatus;
  capacity: number;
  sold: number;
  bottleneck: string;
  ago: number;
  gmv30: number;
  orders30: number;
  attach: number;
  rating?: number;
  reviews?: number;
  featured?: boolean;
  groups?: number;
  customizerOff?: boolean;
  addOns?: string[];
  story?: string;
}

// Reusable customizer groups seeded into siblings; presetGroups re-ids these per package.
const GROUP_LIB: CustomGroup[] = [
  {
    id: 'g1',
    name: 'Finish & Colourway',
    target: 'Primary Vessel',
    targetSku: '',
    kind: 'swatch',
    defaultId: 'c1',
    choices: [
      { id: 'c1', label: 'Terracotta Earth Tone', desc: 'Included (+LKR 0)', delta: 0, stock: 38, hex: '#C0705A' },
      { id: 'c2', label: 'Oatmeal Neutral', desc: 'Included (+LKR 0)', delta: 0, stock: 44, hex: '#E4D9C6' },
      { id: 'c3', label: 'Ink Basalt', desc: '+LKR 400 Surcharge', delta: 400, stock: 16, hex: '#2B2E33' },
    ],
  },
  {
    id: 'g2',
    name: 'Capacity Size',
    target: 'Main Component',
    targetSku: '',
    kind: 'picker',
    defaultId: 'c1',
    choices: [
      { id: 'c1', label: 'Standard Cut', desc: 'Studio default specification', delta: 0, stock: 60 },
      { id: 'c2', label: 'Extended Reserve', desc: 'Larger format, boxed separately', delta: 2400, stock: 21 },
    ],
  },
  {
    id: 'g3',
    name: 'Monogram & Engraving',
    target: 'Leather Trim',
    targetSku: '',
    kind: 'radio',
    defaultId: 'c1',
    choices: [
      { id: 'c1', label: 'Left Blind Foil', desc: 'Subtle tonal emboss', delta: 0, stock: 90 },
      { id: 'c2', label: 'Gold Foil Initials', desc: 'Hand-pressed 18k foil', delta: 1200, stock: 40 },
      { id: 'c3', label: 'Concierge Omit', desc: 'Leave the piece unmarked', delta: 0, stock: 999 },
    ],
  },
];

// The authored sibling catalog: one compact row per capsule, expanded by build().
const SPECS: PSpec[] = [
  { sku: 'PKG-COF-02', name: 'The Slow Pour Coffee Set', cat: 1, base: 17600, core: ['CRF-CB-500', 'MUG-DWL-180', 'SVP-MESH-80', 'CNST-N2O-60G'], status: 'live', capacity: 90, sold: 61, bottleneck: 'CRF-CB-500', ago: 168, gmv30: 862000, orders30: 31, attach: 61.4, rating: 4.7, reviews: 96, groups: 3, addOns: ['TRV-STL-1000', 'MAT-UJJI-30G'] },
  { sku: 'PKG-TEA-03', name: 'Ceremony Reserve Collection', cat: 0, base: 25400, core: ['MAT-UJJI-30G', 'BWL-CHW-D1', 'WHK-BAM-100', 'CNST-N2O-60G'], status: 'live', capacity: 60, sold: 44, bottleneck: 'BWL-CHW-D1', ago: 141, gmv30: 738000, orders30: 18, attach: 72.8, rating: 4.9, reviews: 64, featured: true, groups: 3, addOns: ['MUG-DWL-180', 'SVP-MESH-80'] },
  { sku: 'PKG-FRG-04', name: 'Signature Scent Wardrobe', cat: 2, base: 30300, core: ['EDP-AMB-50', 'AET-ST-011'], status: 'live', capacity: 120, sold: 58, bottleneck: 'EDP-AMB-50', ago: 122, gmv30: 419000, orders30: 17, attach: 44.1, rating: 4.6, reviews: 51, groups: 2, addOns: ['AET-HB-077'] },
  { sku: 'PKG-CAR-05', name: 'Everyday Carry Edit', cat: 3, base: 74500, core: ['AET-HB-042', 'AET-ST-011'], status: 'live', capacity: 40, sold: 26, bottleneck: 'AET-HB-042', ago: 116, gmv30: 1290000, orders30: 17, attach: 52.6, rating: 4.8, reviews: 39, groups: 3, addOns: ['AET-HB-077', 'EDP-AMB-50'] },
  { sku: 'PKG-WKD-06', name: 'The Weekend Escape Bundle', cat: 4, base: 54900, core: ['AET-HB-005', 'TRV-STL-1000'], status: 'live', capacity: 55, sold: 33, bottleneck: 'AET-HB-005', ago: 104, gmv30: 906000, orders30: 16, attach: 49.3, rating: 4.5, reviews: 44, groups: 2, addOns: ['KIT-PRW-4P', 'CRF-CB-500'] },
  { sku: 'PKG-TEC-07', name: 'Desk & Wearable Sync Kit', cat: 5, base: 84300, core: ['AET-WT-002', 'AET-ST-011'], status: 'live', capacity: 35, sold: 13, bottleneck: 'AET-WT-002', ago: 96, gmv30: 1180000, orders30: 13, attach: 38.9, rating: 4.7, reviews: 28, groups: 2, addOns: ['TRV-STL-1000'] },
  { sku: 'PKG-OUT-08', name: 'Cold Weather Layering Ritual', cat: 6, base: 125000, core: ['AET-CL-104', 'AET-HB-018'], status: 'live', capacity: 28, sold: 19, bottleneck: 'AET-CL-104', ago: 88, gmv30: 1420000, orders30: 15, attach: 57.2, rating: 4.8, reviews: 33, featured: true, groups: 3, addOns: ['AET-HB-077'] },
  { sku: 'PKG-STU-09', name: 'The Writing Desk Revival', cat: 7, base: 15000, core: ['AET-ST-011', 'SCP-BAM-01'], status: 'live', capacity: 150, sold: 88, bottleneck: 'AET-ST-011', ago: 79, gmv30: 268000, orders30: 18, attach: 41.6, rating: 4.4, reviews: 72, groups: 2, addOns: ['EDP-AMB-50', 'MUG-DWL-180'] },
  { sku: 'PKG-PRW-10', name: 'Meadow Picnic Service Four', cat: 4, base: 22400, core: ['KIT-PRW-4P', 'CRF-CB-500'], status: 'live', capacity: 70, sold: 41, bottleneck: 'KIT-PRW-4P', ago: 71, gmv30: 344000, orders30: 16, attach: 63.1, rating: 4.6, reviews: 37, groups: 2, addOns: ['TRV-STL-1000', 'SVP-MESH-80'] },
  { sku: 'PKG-TEA-11', name: 'Whisk Care & Maintenance Box', cat: 0, base: 11200, core: ['WHK-BAM-100', 'SVP-MESH-80'], status: 'live', capacity: 200, sold: 141, bottleneck: 'SVP-MESH-80', ago: 66, gmv30: 186000, orders30: 21, attach: 29.4, rating: 4.3, reviews: 88, groups: 1, addOns: ['MAT-UJJI-30G'] },
  { sku: 'PKG-GFT-12', name: 'Housewarming Ceremony Gift', cat: 0, base: 21200, core: ['BWL-CHW-D1', 'MUG-DWL-180', 'MAT-UJJI-30G'], status: 'live', capacity: 80, sold: 57, bottleneck: 'BWL-CHW-D1', ago: 58, gmv30: 612000, orders30: 19, attach: 66.7, rating: 4.9, reviews: 46, groups: 3, addOns: ['CNST-N2O-60G', 'SVP-MESH-80'] },
  { sku: 'PKG-COF-13', name: 'Office Brewing Starter', cat: 1, base: 12300, core: ['CRF-CB-500', 'MUG-DWL-180'], status: 'live', capacity: 110, sold: 72, bottleneck: 'MUG-DWL-180', ago: 52, gmv30: 398000, orders30: 21, attach: 47.8, rating: 4.5, reviews: 61, groups: 2, addOns: ['TRV-STL-1000'] },
  { sku: 'PKG-LEA-14', name: 'Satchel & Journal Commuter', cat: 3, base: 66200, core: ['AET-HB-018', 'AET-ST-011'], status: 'live', capacity: 45, sold: 24, bottleneck: 'AET-HB-018', ago: 47, gmv30: 742000, orders30: 11, attach: 51.2, rating: 4.7, reviews: 22, groups: 3, addOns: ['AET-WT-002'] },
  { sku: 'PKG-FRG-15', name: 'Evening Ritual Layering Set', cat: 2, base: 24400, core: ['EDP-AMB-50', 'MUG-DWL-180'], status: 'live', capacity: 65, sold: 39, bottleneck: 'EDP-AMB-50', ago: 41, gmv30: 486000, orders30: 16, attach: 44.9, rating: 4.6, reviews: 31, groups: 2, addOns: ['AET-HB-077', 'AET-ST-011'] },
  { sku: 'PKG-TEA-16', name: 'Collector Vault Tasting Flight', cat: 0, base: 25400, core: ['MAT-UJJI-30G', 'CNST-N2O-60G', 'BWL-CHW-D1', 'WHK-BAM-100'], status: 'live', capacity: 25, sold: 7, bottleneck: 'MAT-UJJI-30G', ago: 36, gmv30: 372000, orders30: 7, attach: 78.4, rating: 5, reviews: 14, featured: true, groups: 3, addOns: ['SVP-MESH-80'] },
  { sku: 'PKG-WKD-17', name: 'Long Haul Travel Kit', cat: 4, base: 77300, core: ['AET-HB-005', 'AET-HB-077'], status: 'live', capacity: 50, sold: 31, bottleneck: 'AET-HB-077', ago: 31, gmv30: 596000, orders30: 10, attach: 42.7, rating: 4.4, reviews: 19, groups: 2, addOns: ['TRV-STL-1000', 'CRF-CB-500'] },
  { sku: 'PKG-STU-18', name: 'Studio Gifting Duo', cat: 7, base: 15100, core: ['AET-ST-011', 'SCP-BAM-01'], status: 'live', capacity: 180, sold: 96, bottleneck: 'SCP-BAM-01', ago: 44, gmv30: 214000, orders30: 16, attach: 33.5, rating: 4.2, reviews: 54, groups: 1, addOns: ['MUG-DWL-180'] },
  { sku: 'PKG-CAR-19', name: 'Tote & Tin Market Carry', cat: 3, base: 69600, core: ['AET-HB-042', 'CNST-N2O-60G'], status: 'live', capacity: 38, sold: 22, bottleneck: 'AET-HB-042', ago: 51, gmv30: 634000, orders30: 8, attach: 55.1, rating: 4.8, reviews: 17, groups: 3, addOns: ['KIT-PRW-4P'] },
  { sku: 'PKG-TEC-20', name: 'Wrist & Desk Power Set', cat: 5, base: 81100, core: ['AET-WT-002', 'TRV-STL-1000'], status: 'live', capacity: 30, sold: 18, bottleneck: 'AET-WT-002', ago: 58, gmv30: 712000, orders30: 8, attach: 39.8, rating: 4.5, reviews: 12, groups: 2, addOns: ['AET-ST-011'] },
  { sku: 'PKG-OUT-21', name: 'Tailored Layer Reserve', cat: 6, base: 125000, core: ['AET-CL-104', 'AET-HB-018'], status: 'live', capacity: 20, sold: 11, bottleneck: 'AET-CL-104', ago: 65, gmv30: 986000, orders30: 9, attach: 61.9, rating: 4.9, reviews: 21, groups: 3, addOns: ['EDP-AMB-50'] },
  { sku: 'PKG-COF-22', name: 'Cafe Style Cold Brew Kit', cat: 1, base: 14000, core: ['CRF-CB-500', 'SVP-MESH-80', 'MUG-DWL-180'], status: 'live', capacity: 95, sold: 63, bottleneck: 'CRF-CB-500', ago: 72, gmv30: 428000, orders30: 18, attach: 58.3, rating: 4.6, reviews: 40, groups: 2, addOns: ['TRV-STL-1000', 'CNST-N2O-60G'] },
  { sku: 'PKG-TEA-23', name: 'Basalt Glaze Tasting Pair', cat: 0, base: 13900, core: ['BWL-CHW-D1', 'SCP-BAM-01'], status: 'live', capacity: 75, sold: 52, bottleneck: 'BWL-CHW-D1', ago: 8, gmv30: 296000, orders30: 17, attach: 64.2, rating: 4.7, reviews: 35, groups: 2, addOns: ['MAT-UJJI-30G'] },
  { sku: 'PKG-GFT-24', name: 'New Home Tea Welcome', cat: 0, base: 18100, core: ['MAT-UJJI-30G', 'MUG-DWL-180', 'WHK-BAM-100'], status: 'live', capacity: 100, sold: 74, bottleneck: 'WHK-BAM-100', ago: 4, gmv30: 512000, orders30: 19, attach: 69.7, rating: 4.8, reviews: 29, groups: 3, addOns: ['CNST-N2O-60G', 'SVP-MESH-80'] },
  { sku: 'PKG-TEA-25', name: 'Winter Solstice Ceremony', cat: 0, base: 21400, core: ['MAT-UJJI-30G', 'BWL-CHW-D1', 'CNST-N2O-60G'], status: 'scheduled', capacity: 60, sold: 0, bottleneck: 'BWL-CHW-D1', ago: 2, gmv30: 0, orders30: 0, attach: 0, rating: 0, reviews: 0, groups: 3, addOns: ['WHK-BAM-100'] },
  { sku: 'PKG-COF-26', name: 'Single Origin Tasting Trio', cat: 1, base: 12200, core: ['CRF-CB-500', 'CNST-N2O-60G'], status: 'draft', capacity: 40, sold: 0, bottleneck: 'CRF-CB-500', ago: 33, gmv30: 0, orders30: 0, attach: 0, rating: 0, reviews: 0, groups: 1, addOns: [] },
  { sku: 'PKG-FRG-27', name: 'Atelier Sample Discovery', cat: 2, base: 21600, core: ['EDP-AMB-50'], status: 'draft', capacity: 0, sold: 0, bottleneck: 'EDP-AMB-50', ago: 37, gmv30: 0, orders30: 0, attach: 0, rating: 0, reviews: 0, groups: 0, addOns: [] },
  { sku: 'PKG-LEA-28', name: 'Monogram Preview Capsule', cat: 3, base: 74500, core: ['AET-HB-042', 'AET-ST-011'], status: 'draft', capacity: 15, sold: 0, bottleneck: 'AET-HB-042', ago: 41, gmv30: 0, orders30: 0, attach: 0, rating: 0, reviews: 0, groups: 2, addOns: [] },
  { sku: 'PKG-PRW-29', name: 'Harvest Picnic Prototype', cat: 4, base: 22200, core: ['KIT-PRW-4P', 'CRF-CB-500'], status: 'draft', capacity: 25, sold: 0, bottleneck: 'KIT-PRW-4P', ago: 46, gmv30: 0, orders30: 0, attach: 0, rating: 0, reviews: 0, groups: 1, addOns: [] },
  { sku: 'PKG-TEC-30', name: 'Wearable Test Harness', cat: 5, base: 76700, core: ['AET-WT-002'], status: 'draft', capacity: 0, sold: 0, bottleneck: 'AET-WT-002', ago: 54, gmv30: 0, orders30: 0, attach: 0, rating: 0, reviews: 0, groups: 0, addOns: [] },
  { sku: 'PKG-HOL-31', name: 'Vesak Gifting Edition', cat: 0, base: 13100, core: ['MAT-UJJI-30G', 'MUG-DWL-180'], status: 'archived', capacity: 80, sold: 80, bottleneck: 'MUG-DWL-180', ago: 268, gmv30: 0, orders30: 0, attach: 71.2, rating: 4.8, reviews: 58, groups: 2, addOns: ['SVP-MESH-80'] },
  { sku: 'PKG-CAR-32', name: 'Retired Pouch Companion', cat: 3, base: 42300, core: ['AET-HB-077', 'AET-ST-011'], status: 'archived', capacity: 40, sold: 40, bottleneck: 'AET-HB-077', ago: 322, gmv30: 0, orders30: 0, attach: 36.4, rating: 4.3, reviews: 26, groups: 1, addOns: ['EDP-AMB-50'] },
];

// Default story line for siblings that do not carry their own narrative.
const STORY = (name: string, cat: string) =>
  `${name} — a ${cat.toLowerCase()} capsule assembled in Colombo from the Aéthos studio range, boxed for gifting and shipped island-wide in insured packaging.`;

// Expands a PSpec plus its index into a CuratedPackage; every field derives from the spec or its index,
// so initialPackages() reproduces the same catalog on reload (gallery presence keys off i % 2, not randomness).
function build(sp: PSpec, i: number): CuratedPackage {
  // Customizer groups are seeded from the SKU; customizerOff siblings (and presets) get none.
  const groups = sp.customizerOff ? [] : presetGroups(sp.sku, sp.groups ?? 0, sp.core);
  return {
    id: sp.sku,
    sku: sp.sku,
    name: sp.name,
    category: PKG_CATEGORIES[sp.cat],
    story: sp.story ?? STORY(sp.name, PKG_CATEGORIES[sp.cat].split(' > ')[0]),
    ratingOn: (sp.rating ?? 0) > 0,
    rating: sp.rating ?? 0,
    reviews: sp.reviews ?? 0,
    buyers: sp.orders30 ? `${(sp.orders30 * 24).toLocaleString('en-US')}+ bought this item` : 'No purchases yet',
    base: sp.base,
    core: sp.core,
    groups,
    customizerOn: groups.length > 0,
    addOns: (sp.addOns ?? []).map((sku) => ({ sku, customizable: sku === 'MUG-DWL-180' })),
    maxAddOns: 2,
    bundlePct: 15,
    gallery: sp.status === 'draft' && i % 2 === 0 ? [] : [{ id: `${sp.sku}-a1`, img: catalogItem(sp.core[0]).img, focus: 'wide', tag: 'Primary' }],
    status: sp.status,
    featured: !!sp.featured,
    capacity: sp.capacity,
    sold: sp.sold,
    warnAt: 2,
    bottleneckSku: sp.bottleneck,
    createdAgo: sp.ago,
    gmv30: sp.gmv30,
    orders30: sp.orders30,
    attach: sp.attach,
  };
}

/** A fresh copy of the catalog for the screen's initial state: the flagship followed by every SPECS row. */
export const initialPackages = (): CuratedPackage[] => [FLAGSHIP, ...SPECS.map(build)];

/** Empty draft the Create New Package button opens; matches the New.png zero state. */
export const DRAFT_PACKAGE = (): CuratedPackage => ({
  id: `PKG-NEW-${Date.now()}`,
  sku: 'PKG-NEW-01',
  name: '',
  category: '',
  story: '',
  ratingOn: false,
  rating: 4.5,
  reviews: 128,
  buyers: '1,256+ bought this item',
  base: 0,
  core: [],
  groups: [],
  customizerOn: true,
  addOns: [],
  maxAddOns: 2,
  bundlePct: 15,
  gallery: [],
  status: 'draft',
  featured: false,
  capacity: 0,
  sold: 0,
  warnAt: 2,
  bottleneckSku: '',
  createdAgo: 0,
  gmv30: 0,
  orders30: 0,
  attach: 0,
});

/** The "Import from Preset Collection" presets. */
export const PKG_PRESETS: { key: string; label: string; hint: string; core: string[]; groups: number; addOns: string[] }[] = [
  { key: 'tea', label: 'Tea & Ceremony', hint: '4 core vessels · 3 customizer groups', core: ['MAT-UJJI-30G', 'WHK-BAM-100', 'BWL-CHW-D1', 'SCP-BAM-01'], groups: 3, addOns: ['MUG-DWL-180', 'CRF-CB-500', 'SVP-MESH-80'] },
  { key: 'brew', label: 'Coffee & Brewing', hint: '4 core items · 2 customizer groups', core: ['CRF-CB-500', 'MUG-DWL-180', 'SVP-MESH-80', 'CNST-N2O-60G'], groups: 2, addOns: ['TRV-STL-1000'] },
  { key: 'carry', label: 'Everyday Carry', hint: '2 core items · 3 customizer groups', core: ['AET-HB-042', 'AET-ST-011'], groups: 3, addOns: ['AET-HB-077', 'EDP-AMB-50'] },
  { key: 'travel', label: 'Weekend Escape', hint: '2 core items · 2 customizer groups', core: ['AET-HB-005', 'TRV-STL-1000'], groups: 2, addOns: ['KIT-PRW-4P'] },
];

/** Customizer groups seeded from the library, used by preset import and the list builder. */
export function presetGroups(seed: string, count: number, core: string[]): CustomGroup[] {
  return GROUP_LIB.slice(0, count).map((g, gi) => {
    // Bind group gi to a core SKU by wrapping the core list (guards an empty core).
    const sku = core[gi % (core.length || 1)] ?? '';
    return {
      ...g,
      id: `${seed}-g${gi + 1}`,
      choices: g.choices.map((c, ci) => ({ ...c, id: `c${ci + 1}` })),
      targetSku: sku,
      target: sku ? shortName(catalogItem(sku).name) : g.target,
    };
  });
}

/** A freshly created selection group, wired to the core item the merchandiser picked. */
export function blankGroup(seed: string, targetSku: string, kind: GroupKind): CustomGroup {
  return {
    id: `${seed}-g${Date.now().toString(36)}`,
    name: 'New Selection Group',
    target: targetSku ? shortName(catalogItem(targetSku).name) : 'Unassigned',
    targetSku,
    kind,
    defaultId: 'c1',
    choices: [
      { id: 'c1', label: 'Standard Specification', desc: 'Included (+LKR 0)', delta: 0, stock: 50, hex: kind === 'swatch' ? '#A4B3A2' : undefined },
      { id: 'c2', label: 'Studio Upgrade', desc: '+LKR 500 Upgrade', delta: 500, stock: 25, hex: kind === 'swatch' ? '#2B2E33' : undefined },
    ],
  };
}

// ------------------------------------------------------------------ rollups

/** Issues the next free SKU in the series so a saved capsule never collides with an existing one. */
export function nextPackageSku(list: CuratedPackage[], category: string) {
  // Take the leaf word of the category segment (falling back to "New").
  const leaf = (category.split(' > ')[1] ?? category.split(' > ')[0] ?? 'New').split(' ')[0];
  // Keep only letters, uppercase, and cap at three chars for the SKU segment.
  const seg = (leaf.replace(/[^A-Za-z]/g, '') || 'NEW').slice(0, 3).toUpperCase();
  // Highest trailing number already issued across every SKU in the series.
  const used = list.reduce((m, p) => Math.max(m, Number(/(\d+)$/.exec(p.sku)?.[1] ?? 0)), 0);
  // Issue the next slot, zero-padded to two digits.
  return `PKG-${seg}-${String(used + 1).padStart(2, '0')}`;
}

/** Island-wide storefront revenue for the trailing 30 days, used only to quote the package share. */
export const STORE_GMV_30D = 86_000_000;

/** KPI rollups for the list header: live count, 30-day GMV and store share, plus averages across live capsules. */
export function pkgTotals(list: CuratedPackage[]) {
  // Attach and margin are averaged over the storefront-live set only.
  const live = list.filter((p) => p.status === 'live');
  const gmv = list.reduce((n, p) => n + p.gmv30, 0);
  const marginSum = live.reduce((n, p) => n + shelfMargin(p), 0);
  const attachSum = live.reduce((n, p) => n + p.attach, 0);
  // gmvShare is the percent of the island-wide 30-day GMV, rounded to one decimal.
  return {
    live: live.length,
    createdMonth: list.filter((p) => p.createdAgo <= 30).length,
    gmv,
    gmvShare: Math.round((gmv / STORE_GMV_30D) * 1000) / 10,
    attach: live.length ? Math.round((attachSum / live.length) * 10) / 10 : 0,
    margin: live.length ? Math.round((marginSum / live.length) * 10) / 10 : 0,
    value: list.reduce((n, p) => n + p.base, 0),
  };
}

/** "LKR 4.85M" style headline money for the KPI cards. */
export const lkrCompact = (n: number) =>
  n >= 1e7 ? `LKR ${(n / 1e7).toFixed(2)} Cr` : n >= 1e6 ? `LKR ${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `LKR ${(n / 1e3).toFixed(0)}K` : LKR(n);

/** Humanises a day count as "Created today", "Nd ago", "Nmo ago" or "Ny ago". */
export const createdLabel = (days: number) => {
  if (days <= 0) return 'Created today';
  if (days < 30) return `Created ${days}d ago`;
  if (days < 365) return `Created ${Math.round(days / 30)}mo ago`;
  return `Created ${Math.floor(days / 365)}y ago`;
};

/** The first selector a shopper meets on the PDP, named after the group's distinguishing words. */
export const customizerLabel = (p: CuratedPackage) => {
  if (!p.customizerOn || !p.groups.length) return 'No Customizer';
  // Lead with a colour swatch when present, else fall back to the first group.
  const g = p.groups.find((x) => x.kind === 'swatch') ?? p.groups[0];
  // Take the last two words after the " & " split as the selector's distinguishing name.
  const words = (g.name.split(' & ').pop() ?? g.name).split(' ').slice(-2).join(' ');
  return `${words} Variant Selector`;
};
