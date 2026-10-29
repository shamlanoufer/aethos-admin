// Roles & Permissions mock data: the staff roster behind the SYSTEM > Roles & Permissions screen.
// Roles.tsx (list + edit modal) and RoleCreate.tsx (invite page) both read this module; there is no
// backend, so the roster is seeded once into local state and every write is mocked.
// Row 0-4 are hand-written to match the supplied mock exactly; rows 5-67 are generated through the
// shared seed()/pick() hash from ordersData, so the same 68 people appear on every render.
import { seed, pick } from './ordersData';

// ------------------------------------------------------------------ clearance tiers

/** Clearance tier key. Three of them exist because the ROLE ALLOCATION tile reports "3 Tiers". */
export type TierKey = 'administrator' | 'operations' | 'associate';

/**
 * One clearance tier. `bar` colours its slice of the allocation tile, `recommended` is the privilege
 * set "Select Recommended Defaults" applies on the invite page, and `ceiling` is the widest set an
 * operator of this tier may hold - the edit modal greys out anything above it.
 */
export interface Tier {
  key: TierKey;
  name: string;
  short: string;
  bar: string;
  chip: string;
  dot: string;
  recommended: string[];
  ceiling: string[];
}

export const TIERS: Tier[] = [
  {
    key: 'administrator',
    name: 'System Administrator',
    short: 'Admin',
    bar: 'bg-[#094777]',
    chip: 'bg-[#094777]/10 text-[#094777]',
    dot: 'bg-[#094777]',
    recommended: ['fleet', 'pricing', 'ledger', 'staff', 'reviews', 'api'],
    ceiling: ['fleet', 'pricing', 'ledger', 'staff', 'reviews', 'api'],
  },
  {
    key: 'operations',
    name: 'Operations Manager',
    short: 'Operations',
    bar: 'bg-emerald-700',
    chip: 'bg-emerald-100 text-emerald-800',
    dot: 'bg-emerald-700',
    recommended: ['fleet', 'pricing', 'ledger', 'staff'],
    ceiling: ['fleet', 'pricing', 'ledger', 'staff', 'reviews'],
  },
  {
    key: 'associate',
    name: 'Store Associate',
    short: 'Associate',
    bar: 'bg-[#f49320]',
    chip: 'bg-orange-100 text-orange-700',
    dot: 'bg-[#f49320]',
    recommended: ['reviews'],
    ceiling: ['pricing', 'reviews'],
  },
];

/** Tier lookup used by the table, the modal and the allocation tile. */
export const tierOf = (key: TierKey): Tier => TIERS.find((t) => t.key === key) ?? TIERS[TIERS.length - 1];

// ------------------------------------------------------------------ job roles

/** Job titles shown in the ROLE TIER column and offered by the Role filter. */
export const JOB_ROLES = [
  'Store Manager',
  'Sales Associate',
  'Inventory Specialist',
  'Visual Merchandiser',
  'Customer Service Rep',
  'Regional Trainer',
  'Loss Prevention Officer',
  'E-commerce Coordinator',
];

// ------------------------------------------------------------------ privileges

/** One ACCESS CONTROL PRIVILEGES entry; `hint` is the caption under the label on the invite page. */
export interface Permission {
  key: string;
  label: string;
  hint: string;
}

export const PERMISSIONS: Permission[] = [
  { key: 'fleet', label: 'Manage Store Locations & Fleet', hint: 'Warehouse routing & POS' },
  { key: 'pricing', label: 'Inventory & Price Override', hint: 'Bulk re-pricing & SKU transfer' },
  { key: 'ledger', label: 'Financial Reports & Ledger Export', hint: 'Export tax & transaction files' },
  { key: 'staff', label: 'Staff Assignment & Role Allocation', hint: 'Invite subordinate operators' },
  { key: 'reviews', label: 'Customer Reviews Moderation', hint: 'Escalates & direct censorship' },
  { key: 'api', label: 'System API Keys & Webhooks', hint: 'Secret rotation & endpoints' },
];

/** "All Granted" in the modal header once every privilege is ticked. */
export const ALL_GRANTED_LABEL = 'All Granted';

// ------------------------------------------------------------------ stores and scopes

/** The 14 global retail locations named by the fleet-staff tile. */
export const STORES = [
  'One Galle Face · Colombo',
  'Yorkdale · Toronto',
  'King of Prussia · Philadelphia',
  'American Avenue · Washington',
  'North Park Mall · Austin',
  'Prufer Court · Santa Clara',
  'Cherry Point · Greenville',
  'Southpoint · Las Vegas',
  'Bay Street · Toronto',
  'Bridgeport · Chicago',
  'The Falls · Indianapolis',
  'Coastal Carolina · Myrtle Beach',
  'South Shore · Honolulu',
  'Fashion Valley · San Diego',
];

/** Roster bucket for staff who have no location yet; the tile counts these as "Unassigned roster". */
export const UNASSIGNED = 'Unassigned / Depot';

/** Every choice the store picker offers: the 14 fleet locations plus the depot bucket. */
export const STORE_OPTIONS = [...STORES, UNASSIGNED];

/** Loose telephony check for the forms: 7+ digits, allowing +, spaces, dashes and brackets. */
export const phoneOk = (v: string) => (v.match(/\d/g) ?? []).length >= 7 && /^[+\d][\d\s().-]*$/.test(v.trim());

/**
 * A STORE / SCOPE ASSIGNMENT choice. `badge` and `nodes` become the two chips under the select,
 * so an HQ master grant reads "Global HQ Scope" + "4 Sub-Nodes".
 */
export interface Scope {
  key: string;
  label: string;
  badge: string;
  nodes: number;
}

export const SCOPES: Scope[] = [
  { key: 'hq', label: 'All Global Locations (HQ Master)', badge: 'Global HQ Scope', nodes: 4 },
  { key: 'region-na', label: 'North America Region', badge: 'Regional Scope', nodes: 6 },
  { key: 'region-apac', label: 'APAC & Middle East Region', badge: 'Regional Scope', nodes: 5 },
  { key: 'region-emea', label: 'EMEA Region', badge: 'Regional Scope', nodes: 3 },
  ...STORES.map((s, i) => ({ key: `store-${i}`, label: s, badge: 'Single Store', nodes: 1 })),
];

export const scopeOf = (key: string): Scope => SCOPES.find((s) => s.key === key) ?? SCOPES[0];

// ------------------------------------------------------------------ status

/** Roster status. Only three exist so the Status filter reads All / Active / Inactive / Onboarding. */
export type StaffStatus = 'active' | 'inactive' | 'onboarding';

/** Chip, dot and label copy per status, shaped like LIFECYCLE_META in usersData. */
export const STATUS_META: Record<StaffStatus, { label: string; chip: string; dot: string }> = {
  active: { label: 'Active', chip: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  inactive: { label: 'Inactive', chip: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  onboarding: { label: 'Onboarding', chip: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500' },
};

export const STATUS_KEYS: StaffStatus[] = ['active', 'inactive', 'onboarding'];

// ------------------------------------------------------------------ shift coverage rollup

// Scheduling is not modelled per row, so the coverage tile reads these fixed ledger figures.
export const SHIFTS_TOTAL = 490;
export const SHIFTS_FULFILLED = 482;
export const SHIFT_TARGET_PCT = 96;

/** Coverage percentage to one decimal (98.4); rounded, since 482/490 truncates to 98.3 and the fleet ledger reports 98.4. */
export const coveragePct = () => (Math.round((SHIFTS_FULFILLED / SHIFTS_TOTAL) * 1000) / 10).toFixed(1);

/** Percentage points the fulfilled coverage sits above the roster target (+2.4). */
export const coverageDelta = () => (Number(coveragePct()) - SHIFT_TARGET_PCT).toFixed(1);

// ------------------------------------------------------------------ staff record

/** One employee on the roster. `permissions` holds Permission keys, `tier` a clearance tier. */
export interface Staff {
  id: string;
  name: string;
  email: string;
  username: string;
  role: string;
  tier: TierKey;
  store: string;
  phone: string;
  badge: string;
  status: StaffStatus;
  verified: boolean;
  permissions: string[];
  mfa: boolean;
  lastActive: number;
  /** Profile photo as a path or a base64 data URL; '' renders the navy initials monogram instead. */
  avatar: string;
}

// Console clock, shared with the other data modules so relative labels agree across screens.
export const ROLES_NOW = Date.UTC(2024, 9, 24, 15, 3);

const DAY = 86400000;

const FIRST = ['Priya', 'Daniel', 'Marcus', 'Elena', 'Tomas', 'Aisha', 'Noah', 'Sofia', 'Liam', 'Hana', 'Victor', 'Isla', 'Omar', 'Nadia', 'Felix', 'Rina', 'Carl', 'Yara', 'Jonas', 'Meera'];
const LAST = ['Alvarez', 'Whitfield', 'Nakamura', 'Okonkwo', 'Barros', 'Lindqvist', 'Devi', 'Castellanos', 'Renner', 'Iqbal', 'Moreau', 'Salim', 'Vance', 'Kowalski', 'Reyes', 'Bhatt', 'Norberg', 'Duarte', 'Keller', 'Amari'];
const AREA = ['212', '415', '312', '646', '206', '305', '718', '512'];

/** Monogram for the avatar circle: up to two leading letters. */
export const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter((w) => /[A-Za-z]/.test(w[0] ?? ''))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

/** Email pattern the mock uses: full first name, dot, surname initial at aethos.retail (carlos.m@aethos.retail). */
const emailOf = (name: string) => {
  const [f, l] = name.split(' ');
  return `${f.toLowerCase()}.${l[0].toLowerCase()}@aethos.retail`;
};

/** Username pattern: first name dot last name, both lowercased. */
const userOf = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, '.');

const phoneOf = (n: number) => `+1 (${pick(AREA, n)}) 555-${String(180 + (n % 180)).padStart(4, '0')}`;

/** Privilege set granted by a tier: its recommended list, widened a little per person for variety. */
const permsFor = (tier: Tier, i: number) => {
  const allowed = tier.ceiling;
  const base = tier.recommended.filter((k) => allowed.includes(k));
  const extra = allowed.filter((k) => !base.includes(k) && seed(`perm-${k}-${i}`) % 3 === 0);
  return [...base, ...extra];
};

// Rows 0-4 are pinned to the mock so the first screen page always reads identically.
const HEAD: { name: string; role: string; phone: string; status: StaffStatus; tier: TierKey }[] = [
  { name: 'Carlos Mendez', role: 'Store Manager', phone: '+1 (212) 555-0193', status: 'active', tier: 'administrator' },
  { name: 'Jessica Smith', role: 'Sales Associate', phone: '+1 (212) 555-0194', status: 'active', tier: 'associate' },
  { name: 'Kevin Turner', role: 'Inventory Specialist', phone: '+1 (212) 555-0195', status: 'inactive', tier: 'operations' },
  { name: 'Alice Martinez', role: 'Visual Merchandiser', phone: '+1 (212) 555-0196', status: 'active', tier: 'associate' },
  { name: 'Robert Brown', role: 'Customer Service Rep', phone: '+1 (212) 555-0197', status: 'active', tier: 'associate' },
];

/** Roster length: 68 people, which is what the fleet tile, the status filter and the pager all report. */
export const ROSTER_SIZE = 68;

/**
 * Build the seeded directory. The three unassigned seats are placed at indexes 6, 21 and 40 so they
 * are spread across pages rather than clustering on page one.
 */
export function initialStaff(): Staff[] {
  const unassignedAt = new Set([6, 21, 40]);
  return Array.from({ length: ROSTER_SIZE }, (_, i) => {
    const head = HEAD[i];
    const name = head ? head.name : `${pick(FIRST, seed(`f-${i}`))} ${pick(LAST, seed(`l-${i}`))}`;
    // Managers and trainers sit in the admin band, floor staff in the associate band, the rest in operations.
    const role = head ? head.role : pick(JOB_ROLES, seed(`role-${i}`));
    // Pinned rows carry their own tier; generated ones fall back to the job title band, then a hash.
    const tier: TierKey =
      head ? head.tier : /Manager|Trainer|Prevention/.test(role) ? 'operations' : /Associate|Rep|Merchandiser/.test(role) ? 'associate' : pick(TIERS, seed(`t-${i}`)).key;
    const tierMeta = tierOf(tier);
    const status = head ? head.status : i % 17 === 5 ? 'onboarding' : i % 11 === 9 ? 'inactive' : 'active';
    return {
      id: `STF-${1200 + i}`,
      name,
      email: emailOf(name),
      username: userOf(name),
      role,
      tier,
      store: unassignedAt.has(i) ? UNASSIGNED : pick(STORES, seed(`store-${i}`)),
      phone: head ? head.phone : phoneOf(seed(`ph-${i}`)),
      badge: `ETH-${8820 + i}`,
      status,
      // Every seeded account except the onboarding band has finished email verification.
      verified: status !== 'onboarding',
      permissions: permsFor(tierMeta, i),
      mfa: seed(`mfa-${i}`) % 4 !== 0,
      lastActive: ROLES_NOW - (seed(`la-${i}`) % 21) * DAY,
      // Seeded rows ship without a photo so the table shows the navy monogram until one is uploaded.
      avatar: '',
    };
  });
}

/** Next free staff id, used when the invite page commits a new row. */
export const nextStaffId = (list: Staff[]) => `STF-${1200 + list.length}`;

/** Next badge number, kept in the mock's #ETH-88xx sequence. */
export const nextBadge = (list: Staff[]) => `ETH-${8820 + list.length}`;

/** Headcount per tier, for the ROLE ALLOCATION bars. */
export const tierCounts = (list: Staff[]) =>
  TIERS.map((t) => ({ tier: t, n: list.filter((s) => s.tier === t.key).length }));

/** Headcount per status, feeding the Status filter labels. */
export const statusCounts = (list: Staff[]) =>
  STATUS_KEYS.reduce(
    (acc, k) => ({ ...acc, [k]: list.filter((s) => s.status === k).length }),
    {} as Record<StaffStatus, number>
  );

/** Stores actually in use plus the unassigned bucket, so the Store filter never offers an empty list. */
export const storesInUse = (list: Staff[]) => Array.from(new Set(list.map((s) => s.store))).sort();

/** "24 Sep 2024, 15:03" style stamp used by the row menu's last-active line. */
export const staffStamp = (ms: number) => {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getUTCDate())} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]} ${d.getUTCFullYear()}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
};
