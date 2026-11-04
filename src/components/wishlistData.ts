// Wishlist model behind the Aethos admin console's merchandising views. A wishlist is a flat list of *entries* -
// each one a single act of a shopper saving a SKU - never a stored count: the KPI figures, the per-SKU demand rows
// and the per-shopper saved lists all derive from this one array, so no two views can ever disagree about how many
// saves a product carries. The console reads demand only; nothing here is writable, and the storefront owns the real
// wishlist. productKey matches a SKU that genuinely lives in Products.tsx's own catalog and userId matches a real
// seeded account id in usersData.ts, so every join resolves against data the console actually carries.

// ------------------------------------------------------------------ the entry shape

/** Where a single save ended up: still on the shopper's list, converted into an order, or unsaved again. */
export type WishlistState = 'saved' | 'bought' | 'removed';

/** One wishlist line: a single shopper (`userId`) saving a single catalog SKU (`productKey`) at a point in time. */
export interface WishlistEntry {
  id: string;
  /** usersData.ts account id (e.g. 'USR-98241'); the shopper who saved the item. */
  userId: string;
  /** Products.tsx SKU the save points at (e.g. 'MW-OVC-88'); demand is summed per SKU. */
  productKey: string;
  /** Product title at save time, matching the catalog row's name so the read-only lists read true. */
  productTitle: string;
  /** Retail price (same LKR units as a catalog rawPrice) the shopper saw when they saved it. */
  priceWhenSaved: number;
  /** Frozen timestamp (ms) of the save; labels read UTC so any timezone prints the same date. */
  savedAt: number;
  state: WishlistState;
}

// ------------------------------------------------------------------ frozen clock and stamps

/** Console clock for this module - pinned to the same instant as usersData's USER_NOW so save labels agree across screens. */
export const WISHLIST_NOW = Date.UTC(2024, 9, 24, 15, 3);

const DAY = 86_400_000;

/** Renders a save timestamp as a date, e.g. "Oct 22, 2024"; only ever printed for the shopper's own wishlist. */
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const savedOn = (ts: number) => {
  const d = new Date(ts);
  return `${SHORT_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
};

// ------------------------------------------------------------------ seeded demand

// Authored, not random, so the merchandising call is reproducible. The shape a small marketplace actually shows:
// a handful of shoppers holding several items and several single-item savers. Every userId is one of the seven
// hand-authored directory leaders in usersData.ts, and every productKey is a base SKU carried in Products.tsx.
const ago = (days: number, hours = 0) => WISHLIST_NOW - days * DAY - hours * 3_600_000;

export const WISHLIST_ENTRIES: WishlistEntry[] = [
  // Julian Vance (USR-98241) - VIP Tier 2 browser: an empty SKU, a heavily-saved coat, plus a tote they already bought.
  { id: 'wl-01', userId: 'USR-98241', productKey: 'AET-OD-118', productTitle: 'Thermal Flask Matte 1000ml', priceWhenSaved: 8500, savedAt: ago(3, 2), state: 'saved' },
  { id: 'wl-02', userId: 'USR-98241', productKey: 'MW-OVC-88', productTitle: 'Merino Wool Structured Overcoat', priceWhenSaved: 42000, savedAt: ago(2, 5), state: 'saved' },
  { id: 'wl-03', userId: 'USR-98241', productKey: 'AET-HB-042', productTitle: 'Aura Minimalist Calfskin Tote', priceWhenSaved: 85000, savedAt: ago(20, 1), state: 'bought' },
  // Michael Smith (USR-98227) - VIP Tier 1: the same empty flask, and a whisk still on the list.
  { id: 'wl-04', userId: 'USR-98227', productKey: 'AET-OD-118', productTitle: 'Thermal Flask Matte 1000ml', priceWhenSaved: 8500, savedAt: ago(6, 3), state: 'saved' },
  { id: 'wl-05', userId: 'USR-98227', productKey: 'BW-100', productTitle: 'Bamboo Whisk (Chasen) Artisanal', priceWhenSaved: 4200, savedAt: ago(9, 4), state: 'saved' },
  // Sophia Ramirez (USR-98204) - VIP Tier 2: the coat at its saved price, and a matcha pouch.
  { id: 'wl-06', userId: 'USR-98204', productKey: 'MW-OVC-88', productTitle: 'Merino Wool Structured Overcoat', priceWhenSaved: 42000, savedAt: ago(4, 6), state: 'saved' },
  { id: 'wl-07', userId: 'USR-98204', productKey: 'MP-CER-250', productTitle: 'Ceremonial Uji Matcha 250g', priceWhenSaved: 14200, savedAt: ago(5, 1), state: 'saved' },
  // Katherine Taylor (USR-98219) - Standard: the coat, and a mug set she later unsaved.
  { id: 'wl-08', userId: 'USR-98219', productKey: 'MW-OVC-88', productTitle: 'Merino Wool Structured Overcoat', priceWhenSaved: 43000, savedAt: ago(7, 8), state: 'saved' },
  { id: 'wl-09', userId: 'USR-98219', productKey: 'HM-250-OAT', productTitle: 'Hand-thrown Stoneware Mug Set', priceWhenSaved: 7500, savedAt: ago(14, 2), state: 'removed' },
  // Alice Brown (USR-98232) - dormant: a single matcha save.
  { id: 'wl-10', userId: 'USR-98232', productKey: 'MP-CER-250', productTitle: 'Ceremonial Uji Matcha 250g', priceWhenSaved: 14200, savedAt: ago(11, 3), state: 'saved' },
  // Peter Hall (USR-98210) - dormant: the flask, saved when it was cheaper than it lists now.
  { id: 'wl-11', userId: 'USR-98210', productKey: 'AET-OD-118', productTitle: 'Thermal Flask Matte 1000ml', priceWhenSaved: 8200, savedAt: ago(12, 7), state: 'saved' },
  // David Brown (USR-98198) - inactive: a whisk he bought, so nothing left on his list.
  { id: 'wl-12', userId: 'USR-98198', productKey: 'BW-100', productTitle: 'Bamboo Whisk (Chasen) Artisanal', priceWhenSaved: 4200, savedAt: ago(16, 4), state: 'bought' },
];

// ------------------------------------------------------------------ per-shopper list (UserDetail)

/** The items one shopper has saved and still holds, newest first; bought and removed saves are excluded so the list reads true. */
export const savedItemsForUser = (userId: string): WishlistEntry[] =>
  WISHLIST_ENTRIES.filter((e) => e.userId === userId && e.state === 'saved').sort((a, b) => b.savedAt - a.savedAt);

// ------------------------------------------------------------------ per-SKU demand (Products)

/** The slice of a live catalog row the merchandising view needs to price and stock a save against. */
export interface WishlistCatalogRow {
  sku: string;
  name: string;
  rawPrice: number;
  stockCount: number;
  stockType: 'out' | 'low' | 'in';
}

/** The honest merchandising call for one SKU, decided from the entries and live stock, never stored as a flag. */
export type DemandCall = 'restock' | 'price-drop' | 'demand' | 'converted' | 'dropped';

/** Per-SKU demand row: the entry-derived counts plus the price/stock comparison and the resulting call. */
export interface SkuDemand {
  sku: string;
  name: string;
  /** Every save this SKU has ever carried, whatever state it ended in. */
  timesSaved: number;
  activeSaved: number;
  converted: number;
  dropped: number;
  /** Newest save on the SKU, for the last-save column. */
  lastSavedAt: number;
  /** Median of the prices the savers saw, or null when no save is priced; the "price when saved" figure. */
  savedPrice: number | null;
  currentPrice: number;
  stockCount: number;
  stockType: 'out' | 'low' | 'in';
  /** How far the live price sits above what the savers saw, in price units; only set for a price-drop candidate. */
  priceGap: number;
  call: DemandCall;
}

/** Headline demand figures, all summed from the same per-SKU rows the table renders. */
export interface DemandTotals {
  saves: number;
  activeSaves: number;
  converted: number;
  dropped: number;
  skusWithDemand: number;
  catalogSkus: number;
  restock: number;
  priceDrop: number;
}

export interface DemandResult {
  rows: SkuDemand[];
  totals: DemandTotals;
}

/** Middle of a number list, or null when empty; the median saved price and the heavy-save bar both lean on it. */
const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * The single derivation the merchandising views read: groups the entries per SKU, joins each to its live catalog row,
 * and computes the counts, the "price when saved" figure and the call from that one pass. A SKU is a restock priority
 * when shoppers still hold it but stock has run to zero; a price-drop candidate is one whose savers saw a lower price
 * than it lists now AND whose live saves reach the catalog's own median save depth (floored at 2 so a lone save never
 * triggers a call) - so the bar is read off the data, not hardcoded. Returns null when nothing resolves so the UI
 * renders the honest "no saved demand yet" state rather than an invented row.
 */
export const buildDemand = (catalog: WishlistCatalogRow[]): DemandResult | null => {
  const live = catalog.map((r) => [r.sku, r] as const);
  const bySku = new Map<string, WishlistEntry[]>();
  for (const e of WISHLIST_ENTRIES) {
    const list = bySku.get(e.productKey);
    if (list) list.push(e);
    else bySku.set(e.productKey, [e]);
  }

  // Only SKUs the catalog still carries can be merchandised here; a deleted row has no price or stock to compare,
  // so we drop it from the view instead of showing a figure we no longer hold.
  const resolved = live.filter(([sku]) => bySku.has(sku));
  if (resolved.length === 0) return null;

  // Data-derived "heavily saved" bar: the median live-save depth across the in-demand SKUs, floored at 2.
  const depths = resolved.map(([sku]) => (bySku.get(sku) ?? []).filter((e) => e.state === 'saved').length).filter((n) => n > 0);
  const heavyBar = Math.max(2, Math.ceil(median(depths) ?? 0));

  const rows: SkuDemand[] = resolved
    .map(([sku, cat]) => {
      const es = bySku.get(sku)!;
      const active = es.filter((e) => e.state === 'saved');
      const converted = es.filter((e) => e.state === 'bought').length;
      const dropped = es.filter((e) => e.state === 'removed').length;
      const savedPrice = median(es.map((e) => e.priceWhenSaved));
      const lastSavedAt = Math.max(...es.map((e) => e.savedAt));
      const priceGap = savedPrice !== null ? cat.rawPrice - savedPrice : 0;

      const call: DemandCall =
        cat.stockCount === 0 && active.length > 0
          ? 'restock'
          : active.length >= heavyBar && savedPrice !== null && savedPrice < cat.rawPrice
          ? 'price-drop'
          : active.length > 0
          ? 'demand'
          : converted > 0
          ? 'converted'
          : 'dropped';

      return {
        sku,
        name: cat.name,
        timesSaved: es.length,
        activeSaved: active.length,
        converted,
        dropped,
        lastSavedAt,
        savedPrice,
        currentPrice: cat.rawPrice,
        stockCount: cat.stockCount,
        stockType: cat.stockType,
        priceGap: call === 'price-drop' ? priceGap : 0,
        call,
      };
    })
    // Highest demand leads, then the most recent save, so the priority call is always at the top of the table.
    .sort((a, b) => b.activeSaved - a.activeSaved || b.lastSavedAt - a.lastSavedAt);

  const totals: DemandTotals = {
    saves: WISHLIST_ENTRIES.length,
    activeSaves: WISHLIST_ENTRIES.filter((e) => e.state === 'saved').length,
    converted: WISHLIST_ENTRIES.filter((e) => e.state === 'bought').length,
    dropped: WISHLIST_ENTRIES.filter((e) => e.state === 'removed').length,
    skusWithDemand: rows.length,
    catalogSkus: catalog.length,
    restock: rows.filter((r) => r.call === 'restock').length,
    priceDrop: rows.filter((r) => r.call === 'price-drop').length,
  };

  return { rows, totals };
};

/** Operator-English label for each merchandising call; Products pairs it with a chip colour. */
export const DEMAND_CALL_LABEL: Record<DemandCall, string> = {
  restock: 'Restock priority',
  'price-drop': 'Price-drop candidate',
  demand: 'Live demand',
  converted: 'Converted to order',
  dropped: 'Interest dropped',
};
