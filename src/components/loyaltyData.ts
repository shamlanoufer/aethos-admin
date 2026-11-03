// Mock data module behind the Loyalty screen (Loyalty.tsx), its only importer, reached from the Dashboard's
// 'Loyalty' nav. Seeds the four member tiers, the accrual/redemption config, a 15-row member ledger sample and
// the audit-CSV / calculation-logic copy. Nothing is fetched and nothing is random - the same records render on
// every reload; the only live maths are the points<->LKR and order->points helpers below.
import { fmtInt, fmtLkr } from './ordersData';
import { ACTOR } from './operator';

// fmtInt / fmtLkr are re-exported so the screen pulls all its formatters from this one module.
export { fmtInt, fmtLkr };

/** Shared clock for every growth screen. */
export const LOYALTY_NOW = Date.UTC(2024, 9, 24, 15, 3);

// ------------------------------------------------------------------ point value

/** Redemption is quoted as "100 Points Equals LKR 10.00", so one point is a tenth of a rupee. */
export const PTS_PER_LKR = 10;
/** Converts a point balance to a LKR money string at PTS_PER_LKR points per rupee. */
export const ptsToLkr = (n: number) => fmtLkr(n / PTS_PER_LKR);

// ------------------------------------------------------------------ tiers

/** The four loyalty tier identifiers, listed lowest to highest standing. */
export type TierKey = 'bronze' | 'silver' | 'gold' | 'obsidian';

/** One tier card's definition: qualifying-spend band in LKR, accrual multiplier and its palette/copy. */
export interface TierDef {
  key: TierKey;
  name: string;
  badge: string;
  members: number;
  min: number;
  max: number | null;
  rate: number;
  /** Card surface colour sampled from the design. */
  bg: string;
  /** Body copy sits on every card surface, so the muted tone is per-tier. */
  soft: string;
  strong: string;
  chip: string;
  dot: string;
  perks: string[];
  /** Shown after the qualifying-spend range on the entry tier only. */
  entryNote?: string;
}

/** Tier keys in ascending order; TIER_PILLS reverses this list to put the top tier first. */
export const TIER_KEYS: TierKey[] = ['bronze', 'silver', 'gold', 'obsidian'];

/** The four seeded tier cards. `members` is a headcount; the four values sum to TOTAL_MEMBERS. */
export const TIERS: TierDef[] = [
  {
    key: 'bronze',
    name: 'Bronze Member',
    badge: 'Default',
    members: 17420,
    min: 0,
    max: 9999,
    rate: 1,
    bg: '#DAAA5E',
    soft: 'rgba(47,33,8,0.62)',
    strong: '#2F2108',
    chip: 'bg-[#F6E8CE] text-[#8A5A1C]',
    dot: 'bg-[#DAAA5E]',
    perks: ['Standard Accrual (1 pt / 100 LKR)', 'Digital Member Card', 'Standard Support'],
    entryNote: '(Entry / Base)',
  },
  {
    key: 'silver',
    name: 'Silver Tier',
    badge: 'Silver',
    members: 6850,
    min: 10000,
    max: 49999,
    rate: 1.25,
    bg: '#D3D3D3',
    soft: 'rgba(38,44,54,0.60)',
    strong: '#262C36',
    chip: 'bg-[#EDEEF0] text-[#475467]',
    dot: 'bg-[#98A2B3]',
    perks: ['Free Shipping on Orders > 5', '+5% Birthday Bonus', 'Early Access Sales'],
  },
  {
    key: 'gold',
    name: 'Gold Tier',
    badge: 'Gold',
    members: 2940,
    min: 50000,
    max: 149999,
    rate: 1.5,
    bg: '#D4AF37',
    soft: 'rgba(56,42,4,0.62)',
    strong: '#382A04',
    chip: 'bg-[#FBF0C8] text-[#8A6100]',
    dot: 'bg-[#F79009]',
    perks: ['Concierge Assistance', '+10% Birthday Gift', 'Private Seasonal Tastings'],
  },
  {
    key: 'obsidian',
    name: 'Obsidian VIP',
    badge: 'VIP',
    members: 1280,
    min: 150000,
    max: null,
    rate: 2,
    bg: '#094777',
    soft: 'rgba(255,255,255,0.72)',
    strong: '#FFFFFF',
    chip: 'bg-[#094777] text-white',
    dot: 'bg-[#094777]',
    perks: ['Dedicated Account Exec', 'Zero-Fee Courier', 'Vault Allocations'],
  },
];

/** Look up a tier by key, falling back to Bronze (the first entry) for an unknown key. */
export const tierOf = (key: TierKey) => TIERS.find((t) => t.key === key) ?? TIERS[0];

/** Headcount across all tiers (member rows, not points), summed from TIERS. */
export const TOTAL_MEMBERS = TIERS.reduce((n, t) => n + t.members, 0);

/** Points sitting on member balances across the whole base. */
export const OUTSTANDING_POINTS = 4_820_000;

/** "LKR 10,000 – 49,999" / "LKR 150,000+ (No upper limit)" */
export const spendRange = (t: TierDef) => (t.max === null ? `${fmtLkr(t.min)}+ (No upper limit)` : `${fmtLkr(t.min)} – ${fmtInt(t.max)}`);

/** 1 → "1.0", 1.25 → "1.25" so whole multipliers still read as rates. */
export const rateLabel = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

/** A tier's share of the member base, as a 0-100 percentage (not a 0-1 fraction). */
export const tierPct = (t: TierDef) => (t.members / TOTAL_MEMBERS) * 100;

// ------------------------------------------------------------------ accrual config

/** Global earning/redemption settings. earnPer/floor/redeemValue are LKR, redeemPts is a point count, burnCap a whole-percent figure. */
export interface LoyaltyConfig {
  earnPer: number;
  floor: number;
  redeemPts: number;
  redeemValue: number;
  expiry: string;
  burnCap: number;
}

/** Pristine config the screen seeds both cfg and savedCfg from; the dirty flag diffs the working copy against it. */
export const DEFAULT_CONFIG: LoyaltyConfig = {
  earnPer: 100,
  floor: 500,
  redeemPts: 100,
  redeemValue: 10,
  expiry: 'Rolling 12 Months from Earn Date',
  burnCap: 40,
};

/** Expiry models offered in the config dropdown; the chosen string is stored verbatim as LoyaltyConfig.expiry. */
export const EXPIRY_OPTIONS = [
  'Rolling 12 Months from Earn Date',
  'Rolling 24 Months from Earn Date',
  'Rolling 6 Months from Earn Date',
  'Fixed Annual Wipe (31 December)',
  'Never Expires',
];

/** "0.10 LKR / pt (10%)" — rupees per point, and the redemption block as a percentage. */
export const cashBack = (c: LoyaltyConfig) => {
  const perPoint = c.redeemPts ? c.redeemValue / c.redeemPts : 0;
  return { perPoint, text: `${perPoint.toFixed(2)} LKR / pt (${Math.round((c.redeemValue / (c.redeemPts || 1)) * 100)}%)` };
};

// ------------------------------------------------------------------ ledger

/** One member ledger row. pts/lifetimePts are points, spend is trailing-365-day LKR, eventDelta a signed points change. */
export interface MemberRow {
  id: string;
  name: string;
  email: string;
  tier: TierKey;
  pts: number;
  lifetimePts: number;
  spend: number;
  event: string;
  eventDelta: number;
  eventTime: string;
  verified: boolean;
}

// Builds a member row, defaulting every seed to a 'Referral Grant' last event and a verified badge.
const M = (
  id: string,
  name: string,
  email: string,
  tier: TierKey,
  pts: number,
  lifetimePts: number,
  spend: number,
  eventDelta: number,
  eventTime: string
): MemberRow => ({
  id,
  name,
  email,
  tier,
  pts,
  lifetimePts,
  spend,
  event: 'Referral Grant',
  eventDelta,
  eventTime,
  verified: true,
});

/** The visible sample of the 28,490-member base; the ledger pages over these rows. */
export function initialMembers(): MemberRow[] {
  return [
    M('MEM-9104', 'Dilan Wickremasinghe', 'dilan.wick@kandy.org', 'gold', 8400, 16200, 84000, 500, 'Yesterday 16:40'),
    M('MEM-9105', 'Ashley Rivera', 'ashley.rivera@horizon.com', 'silver', 5200, 12500, 52000, 300, 'Today 10:15'),
    M('MEM-9106', 'Michael Brown', 'michael.brown@tech.com', 'obsidian', 12000, 20000, 120000, 700, 'Yesterday 14:30'),
    M('MEM-9108', 'John Taylor', 'john.taylor@connect.com', 'gold', 7500, 15000, 75000, 400, 'Yesterday 13:15'),
    M('MEM-9109', 'Lily Chen', 'lily.chen@design.com', 'silver', 6300, 13500, 63000, 350, 'Today 11:40'),
    M('MEM-9110', 'Benjamin Smith', 'benjamin.smith@info.com', 'obsidian', 15000, 25000, 150000, 800, 'Yesterday 17:05'),
    M('MEM-9111', 'Chloe Wilson', 'chloe.wilson@enterprise.com', 'gold', 10200, 19000, 102000, 600, 'Today 08:20'),
    M('MEM-9112', 'Freddie Diaz', 'freddie.diaz@network.com', 'gold', 8900, 16500, 89000, 500, 'Yesterday 15:45'),
    M('MEM-8841', 'Rashmi De Silva', 'rashmi.desilva@aethos.lk', 'obsidian', 14250, 27400, 168000, 900, 'Yesterday 09:10'),
    M('MEM-9114', 'Nadia Farooq', 'nadia.farooq@colombo.pk', 'silver', 4100, 9800, 41000, 250, 'Today 12:05'),
    M('MEM-9115', 'Oliver Grant', 'oliver.grant@studio.io', 'bronze', 1250, 3400, 12000, 100, 'Yesterday 19:20'),
    M('MEM-9116', 'Priya Kumar', 'priya.kumar@tearoom.lk', 'gold', 9600, 18200, 96000, 550, 'Today 07:55'),
    M('MEM-9118', 'Sameera Bandara', 'sameera.b@mail.lk', 'bronze', 640, 2100, 8400, 80, 'Yesterday 21:30'),
    M('MEM-9120', 'Tharindu Perera', 'tharindu.p@web.lk', 'silver', 5900, 11400, 47000, 320, 'Today 09:40'),
    M('MEM-9122', 'Yuki Tanaka', 'yuki.tanaka@matcha.jp', 'obsidian', 18700, 31200, 204000, 950, 'Yesterday 11:10'),
  ];
}

// ------------------------------------------------------------------ ledger controls

/** Ledger sort presets; each cmp orders two member rows so the named column ascends or descends as labelled. */
export const SORTS: { key: string; label: string; cmp: (a: MemberRow, b: MemberRow) => number }[] = [
  { key: 'pts-desc', label: 'Points: High to Low', cmp: (a, b) => b.pts - a.pts },
  { key: 'pts-asc', label: 'Points: Low to High', cmp: (a, b) => a.pts - b.pts },
  { key: 'lifetime', label: 'Lifetime Earned: High to Low', cmp: (a, b) => b.lifetimePts - a.lifetimePts },
  { key: 'spend', label: 'Lifetime Spend: High to Low', cmp: (a, b) => b.spend - a.spend },
  { key: 'name', label: 'Member Name: A to Z', cmp: (a, b) => a.name.localeCompare(b.name) },
];

/** Tier filter chips: 'all' plus each tier's first word, highest tier first (TIER_KEYS reversed). */
export const TIER_PILLS: { key: string; label: string }[] = [
  { key: 'all', label: 'All Members' },
  ...[...TIER_KEYS].reverse().map((k) => ({ key: k, label: tierOf(k).name.split(' ')[0] })),
];

/** True when a member's name, email or id contains the trimmed query; a leading '#' on the id search is stripped. */
export const matchesQuery = (m: MemberRow, q: string) => {
  const t = q.trim().toLowerCase();
  if (!t) return true;
  return m.name.toLowerCase().includes(t) || m.email.toLowerCase().includes(t) || m.id.toLowerCase().includes(t.replace('#', ''));
};

// ------------------------------------------------------------------ adjustment desk

/** Whether an admin adjustment adds (credit) or removes (debit) points from a balance. */
export type AdjustKind = 'credit' | 'debit';
/** How the amount is entered: a raw point count (direct) or derived from a settled order's LKR value (order). */
export type AdjustMethod = 'direct' | 'order';

/** Reason categories an operator picks when crediting or debiting a balance. */
export const REASONS = [
  'Customer Concierge Goodwill',
  'Transit Damage Claim',
  'Loyalty Program Migration',
  'Manual Order Correction',
  'Retention Offer',
  'Referral Credit',
  'Fraud Reversal',
  'Event / Promotion Grant',
];

/** Preset quick-adjust steps in points; the modal negates these same values for its debit row. */
export const QUICK_CREDITS = [100, 250, 500, 1000];
/** Debit counterpart of QUICK_CREDITS; currently imported by nothing - the adjust modal negates QUICK_CREDITS instead. */
export const QUICK_DEBITS = [100, 250, 500, 1000];

/** A debit can never drive a balance below zero. */
export const clampAdjust = (kind: AdjustKind, amount: number, balance: number) =>
  kind === 'debit' ? Math.max(0, Math.min(amount, balance)) : Math.max(0, amount);

/** "By Order Value" converts a settled order into points at the tier multiplier. */
export const pointsFromOrder = (orderValue: number, cfg: LoyaltyConfig, tier: TierKey) =>
  cfg.earnPer <= 0 ? 0 : Math.round((orderValue / cfg.earnPer) * tierOf(tier).rate);

/** Operator identity stamped on the adjustment modal's confirm footer. */
export const OPERATOR = ACTOR;

// ------------------------------------------------------------------ audit export

/** CSV header row; aligned 1:1 with the cell order emitted by auditCsv below. */
export const AUDIT_COLUMNS = ['Member ID', 'Member', 'Email', 'Tier', 'Available Points', 'Point Value', 'Lifetime Points', 'Lifetime Spend', 'Last Event', 'Event Time'];

/** Serialises member rows to CSV text: numbers print raw, every other cell is quoted with inner quotes doubled. */
export const auditCsv = (rows: MemberRow[]) =>
  [
    AUDIT_COLUMNS.join(','),
    ...rows.map((m) =>
      [m.id, m.name, m.email, tierOf(m.tier).name, m.pts, ptsToLkr(m.pts), m.lifetimePts, m.spend, `${m.event} (+${m.eventDelta})`, m.eventTime]
        .map((c) => (typeof c === 'number' ? String(c) : `"${String(c).replace(/"/g, '""')}"`))
        .join(',')
    ),
  ].join('\n');

// ------------------------------------------------------------------ calculation logic

/** Ordered explanation slides rendered in the calculation-logic modal. */
export const CALC_STEPS: { title: string; body: string }[] = [
  {
    title: '1 · Accrual',
    body: 'Every settled order whose subtotal clears the order floor awards one base point per LKR 100 spent. Orders below the floor accrue nothing.',
  },
  {
    title: '2 · Tier multiplier',
    body: 'The base award is multiplied by the tier held at the moment of settlement, so a Gold member at 1.5x earns 1.5 points per LKR 100.',
  },
  {
    title: '3 · Redemption',
    body: 'At checkout points convert at 100 points per LKR 10.00, giving an effective cash-back ratio of 0.10 LKR per point.',
  },
  {
    title: '4 · Burn ceiling',
    body: 'A single cart may redeem up to the configured cap of the order value. The 10% minimum prevents a zero-dollar gross sale; 100% is a full burn.',
  },
  {
    title: '5 · Expiry',
    body: 'Balances follow the rolling expiry model selected above. Points earned today lapse at the end of the same month one year later.',
  },
];

/** Worked-example string for a fixed LKR 12,000 Gold-tier order, with the passed config's numbers substituted. */
export const WORKED_EXAMPLE = (cfg: LoyaltyConfig) =>
  `LKR 12,000 order · Gold tier · floor ${fmtLkr(cfg.floor)} · ${fmtInt(cfg.earnPer)} LKR per point · ${cfg.burnCap}% burn cap\n` +
  `→ 12,000 / ${fmtInt(cfg.earnPer)} = 120 base points · x 1.5 tier = 180 points credited\n` +
  `→ 180 points = ${ptsToLkr(180)} of value · maximum redeemable against this cart = ${fmtLkr(12000 * (cfg.burnCap / 100))}`;
