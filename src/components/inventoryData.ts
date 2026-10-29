// Mock data module behind the Inventory screen (Inventory.tsx), which is its only importer: seeded SKU rows,
// fulfillment nodes, the audit-ledger seed, the urgent reorder triggers, plus the status rules and formatters.
// Nothing is fetched and nothing is random - initialSkus() derives every field from the row index, so a reload
// reproduces the same records. Dashboard's home widgets (stockAlerts / allInventory) carry separate inline mocks.
// Bundled product photos let table rows draw a thumbnail without a CDN.
import tote from '../assets/images/prod_tote_bag.png';
import satchel from '../assets/images/prod_satchel_bag.png';
import pouch from '../assets/images/prod_crossbody_pouch.png';
import weekender from '../assets/images/prod_weekender_bag.png';
import matcha from '../assets/images/product_matcha_jar_1792472407247.jpg';
import flask from '../assets/images/product_thermal_flask_1792472407419.jpg';
import overcoat from '../assets/images/product_wool_overcoat_1792472408307.jpg';
import perfume from '../assets/images/product_perfume_bottle_1792472406969.jpg';
import watch from '../assets/images/product_smart_watch_1792472406675.jpg';
import bagsHero from '../assets/images/cat_bags_hero.png';

// ------------------------------------------------------------------ types and record shapes

/** The four stock states a row can show; statusOf() decides which one applies. */
export type SkuStatus = 'in-stock' | 'low' | 'out' | 'damaged';

/** One SKU line at one fulfillment node. All counts are units; unitCost is LKR per unit. */
export interface Sku {
  id: string;
  name: string;
  sku: string;
  variant: string;
  /** Product photo; rows without one fall back to the monogram initials. */
  image?: string;
  monogram?: string;
  /** FulfillmentNode id this row's stock sits in. */
  node: string;
  bin: string;
  /** Barcode printed in the optional UPC column. */
  upc: string;
  onHand: number;
  /** Sellable units - status, the availability bar and every write-off guard measure this, not onHand. */
  available: number;
  /** Units committed to open orders but still on the shelf. */
  allocated: number;
  damaged: number;
  /** Safety margin in units; at or below it the row reads 'low'. */
  reorderPoint: number;
  unitCost: number;
  /** Watchlist flag driving the critical KPI and the 'critical only' filter. */
  critical?: boolean;
}

/** A physical hub card: aggregate units split three ways, plus bin load against capacity. */
export interface FulfillmentNode {
  id: string;
  /** Name shown as the card heading. */
  card: string;
  /** Tier chip beside the heading. */
  tag: string;
  tone: 'emerald' | 'slate';
  /** Long form used by the adjustment and transfer dropdowns. */
  select: string;
  /** Short form used by filters, ledger text and toasts. */
  short: string;
  available: number;
  reserved: number;
  /** Units shipped in from elsewhere that are not landed yet. */
  transit: number;
  /** Bin utilization percentage behind the card's progress bar. */
  util: number;
  capacity: number;
  /** Signing node named in the adjustment toast. */
  ledgerNode: string;
}

/** One immutable row of the audit feed; delta arrives pre-formatted with its own sign and unit word. */
export interface LedgerEntry {
  id: string;
  /** Event type, which also picks the row icon. */
  kind: 'scrap' | 'restock' | 'alloc' | 'return' | 'transfer' | 'dispatch';
  title: string;
  sub: string;
  delta: string;
  /** Chip color of the delta pill. */
  tone: 'rose' | 'emerald' | 'slate' | 'amber';
  time: string;
  /** Short digest shown under the timestamp. */
  hash: string;
}

/** A fast-moving SKU that fell under its safety margin, offered as a one-click draft purchase order. */
export interface ReorderTrigger {
  id: string;
  /** Sku id this trigger watches, used only as a cross-reference. */
  skuId: string;
  name: string;
  sku: string;
  node: string;
  /** Units left at the hub, not the sellable figure the table reads. */
  unitsLeft: number;
  /** Safety margin in units. */
  min: number;
  /** Projected runout window as display text. */
  runout: string;
  /** Units the drafted PO would order. */
  poQty: number;
}

// ------------------------------------------------------------------ fulfillment nodes (hub cards)

/** The two hubs that seed the cards; Sku.node holds these ids and the short names key the transfer and PO handlers. */
export const NODES: FulfillmentNode[] = [
  {
    id: 'colombo',
    card: 'Colombo Central Flagship',
    tag: 'Primary (LK-01)',
    tone: 'emerald',
    select: 'Colombo Central Flagship Hub (LK-01)',
    short: 'Colombo Central',
    available: 41200,
    reserved: 1840,
    transit: 420,
    util: 82,
    capacity: 52000,
    ledgerNode: 'colombo-sha256-verified',
  },
  {
    id: 'galle',
    card: 'Galle Fort Depot & Boutique',
    tag: 'Depot (LK-02)',
    tone: 'slate',
    select: 'Galle Fort Depot & Boutique (LK-02)',
    short: 'Galle Fort Depot',
    available: 6850,
    reserved: 240,
    transit: 80,
    util: 61,
    capacity: 11500,
    ledgerNode: 'galle-sha256-verified',
  },
];

// ------------------------------------------------------------------ adjustment classes and reason codes

/** The four radio cards of the adjustment panel; `sub` is the caption printed under each label. */
export const ADJUSTMENT_CLASSES = [
  { id: 'scrap', label: 'Damaged Scrap', sub: 'Scrap write-off' },
  { id: 'return', label: 'Return to Stock', sub: 'QC Passed restock' },
  { id: 'theft', label: 'Theft / Variance', sub: 'Unreconciled loss' },
  { id: 'cycle', label: 'Cycle Count', sub: 'Physical audit sync' },
] as const;

/** Union of the ids above, derived so the radio list and the type cannot drift apart. */
export type AdjustmentClass = (typeof ADJUSTMENT_CLASSES)[number]['id'];

/** Classes that refuse to sign without a damage reason code; returns and cycle counts skip the check. */
export const REQUIRES_REASON: AdjustmentClass[] = ['scrap', 'theft'];

/** Damage Reason Code dropdown; the screen preselects index 0. */
export const DAMAGE_REASONS = [
  'Transit Courier Scuff & Moisture (Carrier Fault)',
  'Warehouse Handling Puncture (Bin A-14)',
  'Customer Return — Seal Breached',
  'Temperature Excursion — Cold Vault',
  'Water Ingress — Monsoon Storage',
];

/** How each class lands in the audit feed: row title, delta-chip tone and the sign printed before the quantity. */
export const CLASS_LEDGER: Record<AdjustmentClass, { title: string; tone: LedgerEntry['tone']; sign: '-' | '+' }> = {
  scrap: { title: 'Damaged Goods Scrap Disposition', tone: 'rose', sign: '-' },
  return: { title: 'QC Return Restocked To Stock', tone: 'emerald', sign: '+' },
  theft: { title: 'Unreconciled Shrinkage Write-Off', tone: 'rose', sign: '-' },
  cycle: { title: 'Cycle Count Physical Audit Sync', tone: 'amber', sign: '+' },
};

// ------------------------------------------------------------------ urgent reorder triggers and KPI seed

/** Cards above the table; each maps to a head-block SKU and lends its id as the drafted-PO key. */
export const REORDER_TRIGGERS: ReorderTrigger[] = [
  {
    id: 'rt-1',
    skuId: 'sku-matcha',
    name: 'Ceremonial Uji Matcha 250g',
    sku: 'SKU: MP-CER-250',
    node: 'Colombo Central',
    unitsLeft: 3,
    min: 10,
    runout: '~18 hrs',
    poQty: 120,
  },
  {
    id: 'rt-2',
    skuId: 'sku-whisk',
    name: 'Bamboo Whisk (Chasen) Artisanal',
    sku: 'SKU: BW-100',
    node: 'Galle Fort Depot',
    unitsLeft: 7,
    min: 15,
    runout: '~2.5 days',
    poQty: 100,
  },
  {
    id: 'rt-3',
    skuId: 'sku-mug',
    name: 'Hand-thrown Stoneware Mug Set',
    sku: 'SKU: HM-250-OAT',
    node: 'Colombo Central',
    unitsLeft: 8,
    min: 20,
    runout: '~3 days',
    poQty: 150,
  },
];

/** Seed for the KPI strip: units on hand, stock valuation, month-to-date write-offs and the hub count in the note. */
export const HEADLINE_TOTALS = { units: 14820, valuation: 1842500, damagedMtd: 2410, nodeCount: 4 };

// ------------------------------------------------------------------ SKU seed sources

/** Ten catalog bases the generated rows cycle through; cost is LKR per unit and image/monogram pick the thumbnail. */
const BASES = [
  { name: 'Aura Minimalist Calfskin Tote', prefix: 'AET-HB-042', image: tote, cost: 12500 },
  { name: 'Saffiano Leather Structured Satchel', prefix: 'AET-HB-018', image: satchel, cost: 16800 },
  { name: 'Nappa Crossbody Mini Pouch', prefix: 'AET-HB-077', image: pouch, cost: 5400 },
  { name: 'Artisan Canvas Weekender Bag', prefix: 'AET-HB-005', image: weekender, cost: 9800 },
  { name: 'Ceremonial Uji Matcha 250g', prefix: 'MP-CER-250', image: matcha, cost: 3200 },
  { name: 'Thermal Flask Matte 1000ml', prefix: 'AET-OD-118', image: flask, cost: 4600 },
  { name: 'Merino Wool Structured Overcoat', prefix: 'MW-OVC-88', monogram: 'MW', cost: 42000 },
  { name: 'Oud Iris Eau de Parfum', prefix: 'AET-BF-210', image: perfume, cost: 11200 },
  { name: 'Apex Fit Pro Smartwatch', prefix: 'AET-WT-001', image: watch, cost: 24500 },
  { name: 'Heritage Leather Dopp Kit', prefix: 'AET-HB-130', image: bagsHero, cost: 7600 },
];

// Applied by row index rather than per base, so a generated row's variant label need not match its product name.
const VARIANTS = [
  'Cognac Tan',
  'Grade A Tin',
  '100-prong',
  'Size 40 / Charcoal',
  'Heavy Cast',
  'Matte Black',
  'Amber Reserve',
  'Sport Edition',
  'Woven Raffia',
  'Brushed Steel',
  'Ceramic Glaze',
  'Olive Twill',
];

// Bin-label generators, indexed by row like the pools above; each takes the loop index so shelf numbers spread out.
const BINS = [
  (i: number) => `Bin ${String.fromCharCode(65 + (i % 8))}-${1 + (i % 18)} • Bay ${String(1 + (i % 6)).padStart(2, '0')}`,
  () => 'Cold Vault • Shelf 04',
  (i: number) => `Rack ${String(1 + (i % 9)).padStart(2, '0')} • Shelf ${'ABC'[i % 3]}`,
  (i: number) => `Apparel Rack ${String(2 + (i % 12)).padStart(2, '0')}`,
  (i: number) => `Bin H-${String(1 + (i % 12)).padStart(2, '0')}`,
];

// Safety margins cycled across the generated rows; 'low' means available sits at or under the value picked here.
const REORDER_POINTS = [5, 8, 10, 12, 15, 20];

// ------------------------------------------------------------------ status rules

/** Status precedence: a damaged hold outranks the availability maths. */
export const statusOf = (s: Sku): SkuStatus => {
  if (s.damaged > 0) return 'damaged';
  if (s.available === 0) return 'out';
  // Threshold is inclusive: a row sitting exactly on its reorder point still reads 'low'.
  if (s.available <= s.reorderPoint) return 'low';
  return 'in-stock';
};

/** Chip text and Tailwind classes per status; the label callback prints the count behind the state. */
export const STATUS_META: Record<SkuStatus, { label: (s: Sku) => string; chip: string; dot: string; bar: string }> = {
  'in-stock': {
    label: () => 'In Stock',
    chip: 'bg-emerald-50 text-emerald-700 border-emerald-100',
    dot: 'bg-emerald-500',
    bar: 'bg-emerald-500',
  },
  low: {
    label: (s) => `Low Stock (${s.available})`,
    chip: 'bg-amber-50 text-amber-700 border-amber-100',
    dot: 'bg-amber-500',
    bar: 'bg-amber-500',
  },
  out: {
    label: () => 'Out of Stock',
    chip: 'bg-rose-50 text-rose-700 border-rose-100',
    dot: 'bg-rose-500',
    bar: 'bg-rose-500',
  },
  damaged: {
    label: (s) => `Damaged Hold (${s.damaged})`,
    chip: 'bg-orange-50 text-orange-700 border-orange-100',
    dot: 'bg-orange-500',
    bar: 'bg-orange-500',
  },
};

// ------------------------------------------------------------------ SKU seed

/** Starting table rows: six hand-authored SKUs followed by 1414 generated ones (1420 in total). */
export const initialSkus = (): Sku[] => {
  // Authored rows carry the ids the screen defaults to: sku-tote for the adjustment panel, the other three for the triggers.
  const head: Sku[] = [
    {
      id: 'sku-tote',
      name: 'Aura Minimalist Calfskin Tote',
      sku: 'AET-HB-042-CGN-M',
      variant: 'Cognac Tan',
      image: tote,
      node: 'colombo',
      bin: 'Bin A-14 • Bay 02',
      upc: '8901234567895',
      onHand: 32,
      available: 28,
      allocated: 4,
      damaged: 0,
      reorderPoint: 10,
      unitCost: 12500,
    },
    {
      id: 'sku-matcha',
      name: 'Ceremonial Uji Matcha 250g',
      sku: 'MP-CER-250',
      variant: 'Grade A Tin',
      image: matcha,
      node: 'colombo',
      bin: 'Cold Vault • Shelf 04',
      upc: '8909876543210',
      onHand: 3,
      available: 2,
      allocated: 1,
      damaged: 0,
      reorderPoint: 10,
      unitCost: 3200,
      critical: true,
    },
    {
      id: 'sku-whisk',
      name: 'Bamboo Whisk (Chasen) Artisanal',
      sku: 'BW-100',
      variant: '100-prong',
      monogram: 'BW',
      node: 'galle',
      bin: 'Rack 01 • Shelf C',
      upc: '8905544332211',
      onHand: 7,
      available: 7,
      allocated: 0,
      damaged: 0,
      reorderPoint: 15,
      unitCost: 2400,
      critical: true,
    },
    {
      id: 'sku-overcoat',
      name: 'Merino Wool Structured Overcoat',
      sku: 'MW-OVC-88',
      variant: 'Size 40 / Charcoal',
      monogram: 'MW',
      node: 'colombo',
      bin: 'Apparel Rack 08',
      upc: '8906677889900',
      onHand: 18,
      available: 16,
      allocated: 2,
      damaged: 0,
      reorderPoint: 8,
      unitCost: 42000,
    },
    {
      id: 'sku-burner',
      name: 'Solstice Brass Incense Burner',
      sku: 'SB-INC-01',
      variant: 'Heavy Cast',
      monogram: 'SB',
      node: 'colombo',
      bin: 'Bin H-02',
      upc: '8901122334455',
      onHand: 0,
      available: 0,
      allocated: 0,
      damaged: 0,
      reorderPoint: 12,
      unitCost: 5600,
      critical: true,
    },
    {
      id: 'sku-mug',
      name: 'Hand-thrown Stoneware Mug Set',
      sku: 'HM-250-OAT',
      variant: 'Oat Glaze',
      monogram: 'HM',
      node: 'colombo',
      bin: 'Bin C-07 • Bay 03',
      upc: '8903344556677',
      onHand: 8,
      available: 8,
      allocated: 0,
      damaged: 0,
      reorderPoint: 20,
      unitCost: 3800,
      critical: true,
    },
  ];

  // Bucket plan so the master-data pills land on the reconciled counts:
  // 6 depleted, 14 low buffer, 8 damaged hold, remainder in stock.
  const rest: Sku[] = [];
  for (let i = 0; i < 1414; i++) {
    // Index arithmetic rather than RNG: the same loop position always yields the same SKU.
    const base = BASES[i % BASES.length];
    // Bucket comes straight off the loop position, and it drives available, damaged and the watchlist flag below.
    const bucket: SkuStatus = i < 5 ? 'out' : i < 16 ? 'low' : i < 24 ? 'damaged' : 'in-stock';
    const reorderPoint = REORDER_POINTS[i % REORDER_POINTS.length];
    const allocated = i % 5;
    const damaged = bucket === 'damaged' ? 2 + (i % 5) : 0;
    let available = 0;
    // In-stock clears the margin by at least 4 units, low lands at or under it, depleted stays at zero.
    if (bucket === 'in-stock') available = Math.max(reorderPoint + 4, 12 + ((i * 7) % 48));
    if (bucket === 'low') available = 1 + (i % reorderPoint);
    // Code = base prefix + zero-padded sequence + one letter from a 7-char pool; barcode = '89' + a 10-digit value on a 7919 stride.
    rest.push({
      id: `sku-g-${i}`,
      name: base.name,
      sku: `${base.prefix}-${String(200 + i).padStart(4, '0')}-${'ACMTBSW'[i % 7]}`,
      variant: VARIANTS[i % VARIANTS.length],
      image: base.image,
      monogram: base.monogram,
      node: i % 3 === 0 ? 'galle' : 'colombo',
      bin: BINS[i % BINS.length](i),
      upc: `89${String(1000000000 + i * 7919).slice(0, 11)}`,
      onHand: available + allocated + damaged,
      available,
      allocated,
      damaged,
      reorderPoint,
      unitCost: base.cost,
      critical: (bucket === 'out' && i < 2) || (bucket === 'low' && i < 7),
    });
  }
  // Generated rows join the critical watchlist only at the front of the depleted and low buckets (index < 2 and < 7).
  return [...head, ...rest];
};

// ------------------------------------------------------------------ audit ledger seed

/** Four authored movements so the feed is never empty on first paint; the screen prepends newer rows above these. */
export const initialLedger = (): LedgerEntry[] => [
  {
    id: 'led-1',
    kind: 'scrap',
    title: 'Damaged Goods Scrap Disposition',
    sub: 'Reason: Courier Transit Scuff • Actor: Sarah J. (Super Admin) • Node: Colombo Central Hub',
    delta: '-2 Units',
    tone: 'rose',
    time: 'Today, 15:42 UTC',
    hash: 'inv_99824_dmg',
  },
  {
    id: 'led-2',
    kind: 'restock',
    title: 'Inbound Purchase Order Restock',
    sub: 'PO #PO-4091 • SKU: MP-CER-250 • Cold vault replenishment • Actor: System EDI Ingest • Dock Colombo Central',
    delta: '+150 Units',
    tone: 'emerald',
    time: 'Today, 11:20 UTC',
    hash: 'po_4091_sync',
  },
  {
    id: 'led-3',
    kind: 'alloc',
    title: 'Order Fulfillment Allocation',
    sub: 'Auto-decremented for courier dispatch • Actor: Checkout Bot #04 • Bin A-14',
    delta: '-1 Unit',
    tone: 'slate',
    time: 'Oct 20, 02:45 PM',
    hash: 'ord_9824_dsp',
  },
  {
    id: 'led-4',
    kind: 'return',
    title: 'SKU Reversal & Return Restock',
    sub: 'Pristine condition return restocked to Bin A-14 • Actor: Marcus George',
    delta: '+1 Unit',
    tone: 'emerald',
    time: 'Oct 20, 03:15 PM',
    hash: 'ret_1092_rec',
  },
];

// Authored rows carry literal 'Oct 20' stamps; movements written during a session come from utcNow() instead.

// ------------------------------------------------------------------ formatters

/** Units with US thousands grouping and no currency symbol. */
export const fmtInt = (n: number) => n.toLocaleString('en-US');

/** Whole US dollars, cents dropped by rounding - the unit the valuation KPI prints in. */
export const fmtUsd = (n: number) => '$' + Math.round(n).toLocaleString('en-US');

/** Whole Sri Lankan rupees, cents dropped by rounding - the unit unitCost and the COGS debit are kept in. */
export const fmtLkr = (n: number) => 'LKR ' + Math.round(n).toLocaleString('en-US');

// ------------------------------------------------------------------ id, time and hash helpers

/** Deterministic short digest so repeated identical writes produce the same ledger hash. */
export const digest = (input: string) => {
  // FNV-1a over 32 bits: offset basis, then the 16777619 prime per character with the product forced unsigned.
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
};

/** Stamp for movements written during the session; always reads 'Today' and is taken in UTC, not local time. */
export const utcNow = () => {
  const d = new Date();
  return `Today, ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
};

/** Next PO-nnnn after the highest number among existing drafts, floored at PO-4092 so it follows the seeded PO #4091. */
export const nextPoNumber = (existing: string[]) => {
  // Strip every non-digit before parsing so callers can pass ids or free-form labels, and drop anything unparseable.
  const used = existing.map((id) => Number(id.replace(/\D/g, ''))).filter((n) => !Number.isNaN(n));
  return `PO-${Math.max(4091, ...used) + 1}`;
};
