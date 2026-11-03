// Mock data module behind the Aethos admin console Shipping & Fulfillment screen (Shipping.tsx).
// Shipping.tsx is its only importer; it seeds the whole screen: carriers, zones, rules, queue, webhooks.
// Seeded records derive from ordersData's deterministic seed()/pick(), so every reload shows the same data.
import { fmtInt, fmtLkr, pick, seed } from './ordersData';
import { ACTOR } from './operator';

// Re-export the formatters so the screen gets currency/integer units from one module.
export { fmtInt, fmtLkr };

/** Shared clock for every operations screen. */
// 15:03 UTC matches the event stamps Shipping.tsx prepends when it posts new webhook log rows.
export const SHIPPING_NOW = Date.UTC(2024, 9, 24, 15, 3);

/** Acting admin identity shown in modal footers and the carrier enable/disable confirmation. */
export const OPERATOR = ACTOR;

/** Fulfilment hubs already used by the Orders screen, reused so carriers point at real nodes. */
export const HUBS = ['Colombo Central', 'Galle Fort Depot', 'Kandy Hillcrest Annex', 'Negombo Port Freight City'];

// ------------------------------------------------------------------ carriers

/** Live handshake health of a carrier's API; keys API_META below. */
export type ApiStatus = 'connected' | 'degraded' | 'disconnected';

/** Label + Tailwind chip/dot classes per API status, rendered through MetaChip on the screen. */
export const API_META: Record<ApiStatus, { label: string; chip: string; dot: string }> = {
  connected: { label: 'Connected', chip: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  degraded: { label: 'Degraded', chip: 'bg-[#FFF7E6] text-[#B54708]', dot: 'bg-amber-500' },
  disconnected: { label: 'Disconnected', chip: 'bg-[#FFF0EF] text-[#BA1A1A]', dot: 'bg-[#BA1A1A]' },
};

/** Service coverage tier a carrier is contracted for; shown beside the carrier name. */
export type CarrierScope = 'Domestic' | 'Regional' | 'International';

/** One integrated courier account: checkout tariff (all money fields are LKR), SLA stats, webhook scope. */
export interface Carrier {
  key: string;
  name: string;
  scope: CarrierScope;
  api: ApiStatus;
  keyMask: string;
  services: string[];
  hub: string;
  slaDays: number;
  onTime: number;
  baseRate: number;
  perKg: number;
  /** Fuel and handling surcharge applied on top of the zone rate, as a percentage. */
  fuelPct: number;
  cod: boolean;
  /** Events the carrier posts to the storefront webhook. */
  events: string[];
  /** Minutes since the last successful handshake. */
  lastPing: number;
  enabled: boolean;
  shipments30: number;
}

export const CARRIERS: Carrier[] = [
  {
    key: 'fedex',
    name: 'FedEx Express',
    scope: 'International',
    api: 'connected',
    keyMask: 'fx_live_••••••••4471',
    services: ['International Priority', 'International Economy', 'Customs Brokered'],
    hub: 'Negombo Port Freight City',
    slaDays: 4,
    onTime: 97.1,
    baseRate: 4200,
    perKg: 1180,
    fuelPct: 12,
    cod: false,
    events: ['label.created', 'in_transit', 'customs.cleared', 'delivered'],
    lastPing: 3,
    enabled: true,
    shipments30: 184,
  },
  {
    key: 'dhl',
    name: 'DHL Express',
    scope: 'International',
    api: 'degraded',
    keyMask: 'dhl_live_••••••••8820',
    services: ['Express Worldwide', 'Express Envelope', 'Duties Paid'],
    hub: 'Negombo Port Freight City',
    slaDays: 5,
    onTime: 94.8,
    baseRate: 3900,
    perKg: 1040,
    fuelPct: 14,
    cod: false,
    events: ['label.created', 'in_transit', 'exception', 'delivered'],
    lastPing: 41,
    enabled: true,
    shipments30: 121,
  },
  {
    key: 'koombiya',
    name: 'Koombiya Logistics',
    scope: 'Domestic',
    api: 'connected',
    keyMask: 'kmb_live_••••••••1093',
    services: ['Next Day Island-wide', 'Same Day Colombo', 'Cash on Delivery'],
    hub: 'Colombo Central',
    slaDays: 1,
    onTime: 98.4,
    baseRate: 350,
    perKg: 95,
    fuelPct: 4,
    cod: true,
    events: ['label.created', 'out_for_delivery', 'cod.collected', 'delivered'],
    lastPing: 1,
    enabled: true,
    shipments30: 1420,
  },
  {
    key: 'aramex',
    name: 'Aramex LK',
    scope: 'Regional',
    api: 'connected',
    keyMask: 'arx_live_••••••••6634',
    services: ['Standard Domestic', 'Delivery Everywhere', 'Cash on Delivery'],
    hub: 'Galle Fort Depot',
    slaDays: 2,
    onTime: 95.2,
    baseRate: 420,
    perKg: 110,
    fuelPct: 6,
    cod: true,
    events: ['label.created', 'in_transit', 'out_for_delivery', 'delivered'],
    lastPing: 7,
    enabled: true,
    shipments30: 688,
  },
  {
    key: 'dialatruck',
    name: 'Dial-a-Truck Freight',
    scope: 'Domestic',
    api: 'disconnected',
    keyMask: 'dat_live_••••••••2210',
    services: ['Bulk Pallet', 'White Glove Room-of-Choice'],
    hub: 'Kandy Hillcrest Annex',
    slaDays: 3,
    onTime: 91.6,
    baseRate: 2600,
    perKg: 62,
    fuelPct: 9,
    cod: true,
    events: ['label.created', 'dispatch.scheduled', 'delivered'],
    lastPing: 186,
    enabled: false,
    shipments30: 42,
  },
];

/** Keys in array order, for select options and pick() pools. */
export const CARRIER_KEYS = CARRIERS.map((c) => c.key);

/** Look up a carrier by key; falls back to FedEx (index 0) so callers never get undefined. */
export const carrierOf = (key: string): Carrier => CARRIERS.find((c) => c.key === key) ?? CARRIERS[0];

/** Format a minutes-ago count as "N min ago" or, past an hour, rounded "N hrs ago". */
export const pingLabel = (min: number) => (min < 60 ? `${min} min ago` : `${Math.round(min / 60)} hrs ago`);

// ------------------------------------------------------------------ dispatch zones

/** Dispatch geography: the tariff every parcel in these districts is quoted against (LKR). */
export interface Zone {
  key: string;
  name: string;
  districts: string;
  base: number;
  perKg: number;
  etaHours: number;
  carriers: string[];
  cod: boolean;
  note: string;
}

export const ZONES: Zone[] = [
  {
    key: 'colombo',
    name: 'Colombo Metro',
    districts: 'Colombo 01–15, Dehiwala, Mount Lavinia',
    base: 350,
    perKg: 60,
    etaHours: 24,
    carriers: ['koombiya', 'aramex'],
    cod: true,
    note: 'Same-day cut-off at 13:00 for parcels labelled before dawn.',
  },
  {
    key: 'western',
    name: 'Western Outer',
    districts: 'Gampaha, Kalutara, Negombo, Ja-Ela',
    base: 420,
    perKg: 78,
    etaHours: 36,
    carriers: ['koombiya', 'aramex'],
    cod: true,
    note: 'Negombo port pickups share the freight van with export handover.',
  },
  {
    key: 'highlands',
    name: 'Central Highlands',
    districts: 'Kandy, Matale, Nuwara Eliya, Badulla',
    base: 520,
    perKg: 96,
    etaHours: 48,
    carriers: ['aramex', 'dialatruck'],
    cod: true,
    note: 'Tea-country roads close in heavy rain; exceptions auto-retry next morning.',
  },
  {
    key: 'southern',
    name: 'Southern Coast',
    districts: 'Galle, Matara, Hambantota, Tangalle',
    base: 480,
    perKg: 88,
    etaHours: 48,
    carriers: ['aramex', 'koombiya'],
    cod: true,
    note: 'Galle Fort depot holds buffer stock through the seasonal peak.',
  },
  {
    key: 'north-east',
    name: 'North & East',
    districts: 'Jaffna, Trincomalee, Batticaloa, Ampara',
    base: 640,
    perKg: 124,
    etaHours: 72,
    carriers: ['aramex'],
    cod: false,
    note: 'Cash on delivery unavailable beyond Vavuniya on the current contract.',
  },
  {
    key: 'export',
    name: 'International Export',
    districts: 'All destinations outside Sri Lanka',
    base: 3900,
    perKg: 1040,
    etaHours: 96,
    carriers: ['fedex', 'dhl'],
    cod: false,
    note: 'Customs declaration is mandatory; manifests are filed at the freight hub.',
  },
];

/** Look up a zone by key; falls back to Colombo Metro (index 0). */
export const zoneOf = (key: string): Zone => ZONES.find((z) => z.key === key) ?? ZONES[0];

// ------------------------------------------------------------------ rate engine

/** Courier dimensional divisor; 1 cm³ of air is billed as 1/5000 kg. */
export const VOLUMETRIC_DIVISOR = 5000;

/** Billable weight in kg: the greater of actual kg and volumetric kg (l×w×h cm / divisor), rounded to 2 decimals. */
export const chargeableKg = (kg: number, l: number, w: number, h: number) =>
  Math.max(kg, Math.round(((l * w * h) / VOLUMETRIC_DIVISOR) * 100) / 100);

/** One itemised charge on a quote; amount is LKR, note is an optional plain-language gloss. */
export interface QuoteLine {
  label: string;
  amount: number;
  note?: string;
}

/** Result of quote(): itemised lines including surcharges, the LKR total, and which weight applied. */
export interface Quote {
  lines: QuoteLine[];
  total: number;
  chargeable: number;
  volumetric: boolean;
}

/** Checkout rate engine: zone base + weight handling + carrier premium, then fuel/COD/insurance riders. All amounts LKR. */
export function quote(zoneKey: string, carrierKey: string, kg: number, dims: { l: number; w: number; h: number }, cod: boolean, declared: number): Quote {
  const z = zoneOf(zoneKey);
  const c = carrierOf(carrierKey);
  const vol = Math.round(((dims.l * dims.w * dims.h) / VOLUMETRIC_DIVISOR) * 100) / 100;
  const chargeable = Math.max(kg, vol);
  // Lines: zone base, then weight handling, then the carrier premium (excess of its base over the zone, floored at zero).
  const lines: QuoteLine[] = [
    { label: `Zone base — ${z.name}`, amount: z.base },
    { label: `Weight handling`, amount: Math.round(chargeable * z.perKg), note: `${chargeable} kg × ${fmtLkr(z.perKg)}/kg` },
    { label: 'Carrier service premium', amount: Math.max(0, Math.round(c.baseRate - z.base)), note: c.name },
  ];
  const sub = lines.reduce((n, l) => n + l.amount, 0);
  // Fuel surcharge is a percentage of the whole subtotal, not of any single line.
  lines.push({ label: `Fuel & handling ${c.fuelPct}%`, amount: Math.round((sub * c.fuelPct) / 100) });
  if (cod) lines.push({ label: 'Cash collection fee', amount: 150, note: 'Charged only on COD parcels' });
  // Insurance is a flat 0.4% of declared value, applied only when a value was declared.
  if (declared > 0) lines.push({ label: 'Insurance 0.4%', amount: Math.round(declared * 0.004), note: fmtLkr(declared) });
  return { lines, total: lines.reduce((n, l) => n + l.amount, 0), chargeable, volumetric: vol > kg };
}

// ------------------------------------------------------------------ dispatch rules

/** Service tier a dispatch rule asks the carrier to honour; keys PRIORITY_META. */
export type RulePriority = 'economy' | 'standard' | 'express';

/** Label + Tailwind chip/dot classes per priority tier, rendered through MetaChip. */
export const PRIORITY_META: Record<RulePriority, { label: string; chip: string; dot: string }> = {
  economy: { label: 'Economy', chip: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  standard: { label: 'Standard', chip: 'bg-[#E1EAF6] text-[#094777]', dot: 'bg-[#094777]' },
  express: { label: 'Express', chip: 'bg-[#FFF7E6] text-[#B54708]', dot: 'bg-amber-500' },
};

/** A routing rule; the screen evaluates them top-down over the zone tariff, first active match wins. Weight band is in kg. */
export interface DispatchRule {
  id: string;
  name: string;
  zone: string;
  carriers: string[];
  priority: RulePriority;
  slaHours: number;
  codAllowed: boolean;
  minWeight: number;
  maxWeight: number;
  active: boolean;
  note: string;
  hit30: number;
}

/** Fresh copy of the seeded rules — a factory, not a constant, so component edits never mutate module data. */
export function initialRules(): DispatchRule[] {
  return [
    {
      id: 'RULE-11',
      name: 'Colombo same-day ritual kits',
      zone: 'colombo',
      carriers: ['koombiya'],
      priority: 'express',
      slaHours: 6,
      codAllowed: true,
      minWeight: 0,
      maxWeight: 5,
      active: true,
      note: 'Matches the 13:00 cut-off; anything later falls through to next-day.',
      hit30: 412,
    },
    {
      id: 'RULE-08',
      name: 'Highlands stoneware freight',
      zone: 'highlands',
      carriers: ['dialatruck', 'aramex'],
      priority: 'standard',
      slaHours: 48,
      codAllowed: true,
      minWeight: 5,
      maxWeight: 60,
      active: true,
      note: 'Palletised so ceramic chawans travel upright; doubles the foam spec.',
      hit30: 96,
    },
    {
      id: 'RULE-05',
      name: 'Export ceremony collections',
      zone: 'export',
      carriers: ['fedex', 'dhl'],
      priority: 'express',
      slaHours: 96,
      codAllowed: false,
      minWeight: 0,
      maxWeight: 30,
      active: true,
      note: 'Files the customs manifest at handover so parcels clear pre-arrival.',
      hit30: 58,
    },
    {
      id: 'RULE-03',
      name: 'North & east economy sweep',
      zone: 'north-east',
      carriers: ['aramex'],
      priority: 'economy',
      slaHours: 72,
      codAllowed: false,
      minWeight: 0,
      maxWeight: 20,
      active: false,
      note: 'Paused while the Jaffna line-haul partner renegotiates capacity.',
      hit30: 0,
    },
  ];
}

// ------------------------------------------------------------------ dispatch queue

/** Parcel lifecycle stage; the canonical order is defined by SHIP_KEYS below. */
export type ShipState = 'pending' | 'labelled' | 'in-transit' | 'out-for-delivery' | 'delivered' | 'exception';

/** Label + Tailwind chip/dot classes per delivery state, rendered through MetaChip. */
export const SHIP_META: Record<ShipState, { label: string; chip: string; dot: string }> = {
  pending: { label: 'Awaiting Label', chip: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  labelled: { label: 'Label Created', chip: 'bg-[#E1EAF6] text-[#094777]', dot: 'bg-[#094777]' },
  'in-transit': { label: 'In Transit', chip: 'bg-[#EFF1F4] text-[#465261]', dot: 'bg-[#465261]' },
  'out-for-delivery': { label: 'Out for Delivery', chip: 'bg-[#FFF7E6] text-[#B54708]', dot: 'bg-amber-500' },
  delivered: { label: 'Delivered', chip: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  exception: { label: 'Exception', chip: 'bg-[#FFF0EF] text-[#BA1A1A]', dot: 'bg-[#BA1A1A]' },
};

/** Pipeline order — the screen advances a parcel by stepping forward through this array by index. */
export const SHIP_KEYS: ShipState[] = ['pending', 'labelled', 'in-transit', 'out-for-delivery', 'delivered', 'exception'];

/** Queue filter pills: each pill key maps to the set of states it should show. */
export const SHIP_PILLS: { key: string; label: string; states: ShipState[] }[] = [
  { key: 'all', label: 'All', states: SHIP_KEYS },
  { key: 'ready', label: 'Ready to Print', states: ['pending'] },
  { key: 'active', label: 'In Flight', states: ['labelled', 'in-transit', 'out-for-delivery'] },
  { key: 'exception', label: 'Exceptions', states: ['exception'] },
  { key: 'delivered', label: 'Delivered', states: ['delivered'] },
];

/** One parcel in the queue: kg is actual weight, dims are centimetres, monetary fields (codAmount, declared) are LKR. */
export interface DispatchRow {
  orderRef: string;
  customer: string;
  city: string;
  zone: string;
  carrier: string;
  hub: string;
  kg: number;
  dims: { l: number; w: number; h: number };
  waybill: string;
  state: ShipState;
  codAmount: number;
  declared: number;
  etaHours: number;
  manifest: boolean;
  printed: boolean;
}

// Seed pools behind initialDispatch — NAMES also fixes the queue length (one row per name).
const NAMES = [
  'Rashmi De Silva',
  'Dilan Wickremasinghe',
  'Kavinda Perera',
  'Elena Rostova',
  'Amanda Alwis',
  'Nadia Farooq',
  'Oliver Grant',
  'Priya Kumar',
  'Sameera Bandara',
  'Tharindu Perera',
  'Yuki Tanaka',
  'Chloe Wilson',
  'Freddie Diaz',
  'Benjamin Smith',
  'Lily Chen',
  'Michael Brown',
];
// Each city carries its zone key so a seeded row stays internally consistent (city -> zone -> carriers).
const CITIES: { city: string; zone: string }[] = [
  { city: 'Colombo 07', zone: 'colombo' },
  { city: 'Dehiwala', zone: 'colombo' },
  { city: 'Negombo', zone: 'western' },
  { city: 'Kalutara', zone: 'western' },
  { city: 'Kandy', zone: 'highlands' },
  { city: 'Nuwara Eliya', zone: 'highlands' },
  { city: 'Galle Fort', zone: 'southern' },
  { city: 'Matara', zone: 'southern' },
  { city: 'Jaffna', zone: 'north-east' },
  { city: 'Trincomalee', zone: 'north-east' },
  { city: 'Tokyo, JP', zone: 'export' },
  { city: 'Dubai, AE', zone: 'export' },
];
// Repeated entries intentionally weight the distribution toward in-flight states.
const STATES: ShipState[] = ['pending', 'labelled', 'in-transit', 'out-for-delivery', 'delivered', 'exception', 'in-transit', 'delivered', 'pending', 'labelled'];

/** Deterministic 16-row queue builder — called by Shipping.tsx's useState, so edits never touch module data. */
export function initialDispatch(): DispatchRow[] {
  return NAMES.map((name, i) => {
    // One seed per row index; bit-shifted copies (s>>3, s>>5, s>>2) feed later picks so fields vary independently.
    const s = seed(`ship-${i}`);
    const place = pick(CITIES, s);
    const zone = zoneOf(place.zone);
    const carrier = carrierOf(pick(zone.carriers, s >> 3));
    const kg = Math.round((0.6 + (s % 90) / 10) * 10) / 10;
    const state = pick(STATES, s >> 5);
    // COD is only offered when the carrier supports it and the seed lands on every third row.
    const cod = carrier.cod && s % 3 === 0;
    // Row fields: pending parcels keep an em-dash waybill placeholder (issued ones are carrier prefix + derived number) and every 4th non-pending row stays unprinted to feed the "Ready to Print" pill.
    return {
      orderRef: `ORD-${9842 - i * 7}`,
      customer: name,
      city: place.city,
      zone: place.zone,
      carrier: carrier.key,
      hub: carrier.hub,
      kg,
      dims: { l: 24 + (s % 18), w: 18 + (s % 12), h: 10 + (s % 9) },
      waybill: state === 'pending' ? '—' : `${carrier.key.slice(0, 3).toUpperCase()}-${881000 + ((s >> 2) % 9000)}`,
      state,
      codAmount: cod ? 9000 + (s % 20) * 1200 : 0,
      declared: 8000 + (s % 30) * 2400,
      etaHours: zone.etaHours,
      manifest: place.zone === 'export',
      printed: state !== 'pending' && s % 4 !== 0,
    };
  });
}

/** Search predicate: case-insensitive substring match across order, customer, city, waybill and carrier name. */
export const matchesDispatch = (r: DispatchRow, q: string) => {
  const t = q.trim().toLowerCase();
  if (!t) return true;
  return [r.orderRef, r.customer, r.city, r.waybill, carrierOf(r.carrier).name].join(' ').toLowerCase().includes(t);
};

// ------------------------------------------------------------------ webhooks

/** Canonical storefront endpoint that receives carrier events. */
export const WEBHOOK_URL = 'https://api.aethos.lk/v1/hooks/carrier-events';

/** Outcome of a single webhook delivery attempt; keys HOOK_META. */
export type HookResult = 'ok' | 'retry' | 'failed';

/** Label + Tailwind chip/dot classes per delivery result, rendered through MetaChip. */
export const HOOK_META: Record<HookResult, { label: string; chip: string; dot: string }> = {
  ok: { label: '200 OK', chip: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  retry: { label: 'Retry queued', chip: 'bg-[#FFF7E6] text-[#B54708]', dot: 'bg-amber-500' },
  failed: { label: 'Failed', chip: 'bg-[#FFF0EF] text-[#BA1A1A]', dot: 'bg-[#BA1A1A]' },
};

/** One delivery-log row: at is HH:mm store time, latencyMs the response time, attempts how many tries so far. */
export interface WebhookEvent {
  at: string;
  event: string;
  orderRef: string;
  carrier: string;
  result: HookResult;
  latencyMs: number;
  attempts: number;
}

/** Deterministic 12-entry delivery log; the RESULTS script fixes the ok/retry/failed shape. */
export function initialHooks(): WebhookEvent[] {
  const EVENTS = ['label.created', 'in_transit', 'out_for_delivery', 'cod.collected', 'customs.cleared', 'delivered', 'exception'];
  // Mostly-ok list with a couple of retries and one hard failure to exercise every result chip.
  const RESULTS: HookResult[] = ['ok', 'ok', 'ok', 'retry', 'ok', 'failed', 'ok', 'ok', 'ok', 'retry', 'ok', 'ok'];
  return RESULTS.map((result, i) => {
    const s = seed(`hook-${i}`);
    // Rows run newest-first: hour walks back from 15 (the shared clock) every two rows, minutes from the seed; attempts encode severity (ok=1, retry=2, failed=3).
    return {
      at: `${String(15 - Math.floor(i / 2)).padStart(2, '0')}:${String((s % 60)).padStart(2, '0')}`,
      event: pick(EVENTS, s),
      orderRef: `ORD-${9842 - ((s >> 3) % 110)}`,
      carrier: pick(CARRIER_KEYS, s >> 6),
      result,
      latencyMs: 90 + (s % 640),
      attempts: result === 'ok' ? 1 : result === 'retry' ? 2 : 3,
    };
  });
}

/** Build the signed request body for the payload preview; id and tracking_number hash the orderRef and created stamps the shared clock, so a replay renders identically. */
export const HOOK_PAYLOAD = (orderRef: string, event: string, carrier: string) =>
  JSON.stringify(
    {
      id: `evt_${seed(`${orderRef}${event}`).toString(16).slice(0, 10)}`,
      type: `shipment.${event}`,
      created: new Date(SHIPPING_NOW).toISOString(),
      data: {
        order_ref: orderRef,
        carrier: carrierOf(carrier).name,
        tracking_number: `TRK-${900000 + (seed(orderRef) % 99999)}`,
        status: event,
        hub: carrierOf(carrier).hub,
        currency: 'LKR',
      },
      api_version: '2024-10-01',
    },
    null,
    2
  );

// ------------------------------------------------------------------ customs manifest

/** One customs declaration line; value is declared LKR, weight is chargeable kg. */
export interface ManifestLine {
  orderRef: string;
  hsCode: string;
  description: string;
  origin: string;
  qty: number;
  value: number;
  weight: number;
}

// Catalogue defaults used to pre-fill each export line's HS code and description.
export const HS_CODES = [
  { code: '6911.10', desc: 'Ceramic tableware — chawan bowl' },
  { code: '0902.10', desc: 'Green tea in immediate packing ≤3kg — matcha' },
  { code: '4419.90', desc: 'Wooden kitchenware — chashaku & whisk' },
  { code: '7323.99', desc: 'Steel household articles — canister' },
  { code: '4202.22', desc: 'Handbags with outer surface of sheeting' },
];

/** Declaration builder: export-zone parcels only; HS code/qty seed from orderRef, weight recomputed as chargeable kg. */
export function manifestLines(rows: DispatchRow[]): ManifestLine[] {
  return rows
    .filter((r) => r.zone === 'export')
    .map((r) => {
      const hs = pick(HS_CODES, seed(r.orderRef));
      return {
        orderRef: r.orderRef,
        hsCode: hs.code,
        description: hs.desc,
        origin: 'Sri Lanka',
        qty: 1 + (seed(r.orderRef) % 3),
        value: r.declared,
        weight: chargeableKg(r.kg, r.dims.l, r.dims.w, r.dims.h),
      };
    });
}

// ------------------------------------------------------------------ export

/** CSV column spec for the dispatch-queue export; cell() flattens each row to a string/number. */
export const DISPATCH_COLUMNS: { key: string; label: string; cell: (r: DispatchRow) => string | number }[] = [
  { key: 'order', label: 'Order', cell: (r) => r.orderRef },
  { key: 'customer', label: 'Customer', cell: (r) => r.customer },
  { key: 'city', label: 'Destination', cell: (r) => r.city },
  { key: 'zone', label: 'Zone', cell: (r) => zoneOf(r.zone).name },
  { key: 'carrier', label: 'Carrier', cell: (r) => carrierOf(r.carrier).name },
  { key: 'hub', label: 'Hub', cell: (r) => r.hub },
  { key: 'kg', label: 'Chargeable Kg', cell: (r) => chargeableKg(r.kg, r.dims.l, r.dims.w, r.dims.h) },
  { key: 'waybill', label: 'Waybill', cell: (r) => r.waybill },
  { key: 'state', label: 'Status', cell: (r) => SHIP_META[r.state].label },
  { key: 'cod', label: 'COD', cell: (r) => r.codAmount },
  { key: 'eta', label: 'ETA Hours', cell: (r) => r.etaHours },
];

/** CSV column spec for the carrier block of the rate-card export. */
export const CARRIER_COLUMNS: { key: string; label: string; cell: (c: Carrier) => string | number }[] = [
  { key: 'name', label: 'Carrier', cell: (c) => c.name },
  { key: 'scope', label: 'Scope', cell: (c) => c.scope },
  { key: 'api', label: 'API', cell: (c) => API_META[c.api].label },
  { key: 'hub', label: 'Hub', cell: (c) => c.hub },
  { key: 'sla', label: 'SLA Days', cell: (c) => c.slaDays },
  { key: 'ontime', label: 'On Time %', cell: (c) => c.onTime },
  { key: 'base', label: 'Base Rate', cell: (c) => c.baseRate },
  { key: 'perkg', label: 'Per Kg', cell: (c) => c.perKg },
  { key: 'fuel', label: 'Fuel %', cell: (c) => c.fuelPct },
  { key: 'shipments', label: 'Shipments 30d', cell: (c) => c.shipments30 },
  { key: 'enabled', label: 'Enabled', cell: (c) => (c.enabled ? 'yes' : 'no') },
];

/** CSV column spec for the customs-manifest export. */
export const MANIFEST_COLUMNS: { key: string; label: string; cell: (m: ManifestLine) => string | number }[] = [
  { key: 'order', label: 'Order', cell: (m) => m.orderRef },
  { key: 'hs', label: 'HS Code', cell: (m) => m.hsCode },
  { key: 'desc', label: 'Description', cell: (m) => m.description },
  { key: 'origin', label: 'Origin', cell: (m) => m.origin },
  { key: 'qty', label: 'Qty', cell: (m) => m.qty },
  { key: 'value', label: 'Declared Value', cell: (m) => m.value },
  { key: 'weight', label: 'Gross Kg', cell: (m) => m.weight },
];

// RFC 4180 escaping: wrap every value in quotes and double any embedded quotes.
const csvCell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;

/** Generic CSV writer: a plain header row from the column labels, then one escaped row per record. */
export const auditCsv = <T extends object>(rows: T[], cols: { label: string; cell: (r: T) => string | number }[]) =>
  [cols.map((c) => c.label).join(','), ...rows.map((r) => cols.map((c) => csvCell(c.cell(r))).join(','))].join('\n');

/** Static KPI-card copy (pre-formatted LKR/percent strings) blended with live carrier/queue counts on the screen. */
export const SHIPPING_KPI = {
  activeCarriers: 4,
  carrierNote: 'of 5 integrated',
  onTime: '96.4%',
  onTimeDelta: '+1.8% vs target',
  avgCost: 'LKR 486',
  avgCostNote: 'blended domestic',
  openAlerts: 7,
  alertNote: '2 customs, 5 address',
  labelsToday: 214,
  labelsNote: 'printed since 06:00',
};
