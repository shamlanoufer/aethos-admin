// Settings & Integrations mock data: the configuration layer behind the SYSTEM > Settings screen.
// One module feeds eight group panels. There is no backend, so every value is seeded once into local state in
// Settings.tsx and every write is confirmed through the shell's toast.
// The System Settings, Feature Flags, Stores, SMTP, Payment, Audit, Security and Backups panels are transcriptions
// of the supplied mocks; where a mock contradicts itself (a "Disabled" caption under an ON switch, a footer that
// counts one row more than the table draws) the state wins and the caption follows it.

// ------------------------------------------------------------------ frozen clock

/**
 * The screen's "now", taken from the mock and expressed in UTC: the event log ends at 19:42 and the date-format
 * preview reads 2026-10-13 20:06, both in the store's Colombo wall time, so the instant is 20:06 +05:30.
 */
export const SETTINGS_NOW = Date.UTC(2026, 9, 13, 14, 36);

/** Display form for a frozen-clock offset, e.g. "Today, 04:00 UTC". */
export const stampOf = (ms: number): string => {
  const d = new Date(ms);
  const day = d.getUTCDate();
  const today = new Date(SETTINGS_NOW).getUTCDate();
  const hhmm = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  if (day === today) return `Today, ${hhmm} UTC`;
  if (day === today - 1) return `Yesterday, ${hhmm} UTC`;
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')} ${hhmm} UTC`;
};

// ------------------------------------------------------------------ configuration groups

/** Rail destination keys. Every group ships a real panel in this build. */
export type GroupKey = 'system' | 'flags' | 'stores' | 'smtp' | 'gateways' | 'audit' | 'security' | 'backups';

/** One entry of the CONFIGURATION GROUP rail. `icon` is a key into the icon map in Settings.tsx. */
export interface SettingsGroup {
  key: GroupKey;
  label: string;
  icon: string;
  blurb: string;
}

export const SETTINGS_GROUPS: SettingsGroup[] = [
  { key: 'system', label: 'System Settings', icon: 'sliders', blurb: 'Audit posture, localisation defaults and the automatic snapshot policy.' },
  { key: 'flags', label: 'Module Feature Flags', icon: 'file', blurb: 'Per-module switches that gate catalog routes, API hooks and navigation.' },
  { key: 'stores', label: 'Stores & Warehouses', icon: 'building', blurb: 'Legal entity, operating defaults and the physical fulfilment nodes.' },
  { key: 'smtp', label: 'SMTP & Notifications', icon: 'mail', blurb: 'Outbound mail relay, SMS pipeline and webhook dispatch.' },
  { key: 'gateways', label: 'Payment Gateways', icon: 'card', blurb: 'Processor credentials, webhook secrets and settlement routes.' },
  { key: 'audit', label: 'System Audit Logs', icon: 'history', blurb: 'The complete cryptographic record of operator and daemon actions.' },
  { key: 'security', label: 'Security & Access Control', icon: 'shield', blurb: 'MFA enforcement, edge allowlist, credential rotation and lockout.' },
  { key: 'backups', label: 'Backups & Recovery', icon: 'database', blurb: 'Snapshot schedule, retention, vault replication and point-in-time restore.' },
];

export const groupOf = (key: GroupKey): SettingsGroup => SETTINGS_GROUPS.find((g) => g.key === key) ?? SETTINGS_GROUPS[0];

// ------------------------------------------------------------------ audit & compliance log

/** Severity bucket behind the event log's filter. */
export type Severity = 'critical' | 'warning' | 'info';

/** Outcome chip drawn in the STATUS column. */
export type AuditStatus = 'verified' | 'completed' | 'rejected' | 'pending';

/** What a record is about; drives the audit panel's category filter. */
export type AuditCategory = 'security' | 'configuration' | 'payments' | 'data' | 'fulfilment' | 'delivery';

/** Clearance the operator held at the time of the write, rendered as the chip beside the name. */
export type OperatorRole = 'SUPER ADMIN' | 'SECOPS' | 'OPS' | 'FINANCE' | 'BOT';

/**
 * One record of the cryptographic log.
 * `ms` is the real instant and the only source of ordering; the two display stamps are derived from it so the
 * System panel (store timezone) and the audit panel (UTC) can never disagree about when something happened.
 */
export interface AuditEvent {
  id: string;
  ms: number;
  /** Store-timezone display form, e.g. "2026-10-13 19:42:10". */
  at: string;
  /** Public record number, e.g. "#AUD-90428". */
  ref: string;
  /** Hash-chain block the record was sealed into; the ledger's tamper-evidence column. */
  blk: string;
  operator: string;
  role: OperatorRole;
  origin: string;
  /** City the origin address resolves to. */
  location: string;
  action: string;
  category: AuditCategory;
  /** Long-form scope under the action, e.g. "Gateway: Stripe Connect". */
  scope: string;
  /** Masked value trailing the scope, e.g. "pk_live_89a...44". */
  scopeValue?: string;
  status: AuditStatus;
  severity: Severity;
  /** Caption the vault dialog shows under the action identifier. */
  detail: string;
}

export const AUDIT_STATUS: Record<AuditStatus, { label: string; chip: string; dot: string }> = {
  verified: { label: 'Verified', chip: 'bg-emerald-100 text-emerald-700', dot: 'bg-emerald-600' },
  completed: { label: 'Completed', chip: 'bg-emerald-100 text-emerald-700', dot: 'bg-emerald-600' },
  rejected: { label: 'Rejected', chip: 'bg-rose-100 text-rose-700', dot: 'bg-rose-600' },
  pending: { label: 'Pending', chip: 'bg-slate-200 text-slate-700', dot: 'bg-slate-500' },
}

export const AUDIT_CATEGORIES: { key: AuditCategory | 'all'; label: string }[] = [
  { key: 'all', label: 'All Categories' },
  { key: 'security', label: 'Security & Identity' },
  { key: 'configuration', label: 'Configuration' },
  { key: 'payments', label: 'Payments' },
  { key: 'data', label: 'Data & Vault' },
  { key: 'fulfilment', label: 'Fulfilment' },
  { key: 'delivery', label: 'Outbound Delivery' },
];

/**
 * The newest records, transcribed from the audit mock, followed by the history behind them.
 * Written as tuples so the twenty-odd fields stay readable; `mkEvent` expands them and derives both display
 * stamps from the same instant rather than trusting two hand-typed strings.
 */
const LEDGER_TUPLES: LedgerTuple[] = [
  // ref, store-tz time, operator, role, origin, location, action, category, scope, scopeValue, status, severity, detail
  ['90428', '2026-10-13 16:12:18', 'Marcus George', 'SUPER ADMIN', '192.168.1.42', 'Colombo, LK', 'PAYMENT_GATEWAY_CREDENTIAL_UPDATE', 'payments', 'Gateway: Stripe Connect', 'pk_live_89a...44', 'verified', 'warning', 'Publishable key pair rotated · the previous secret holds a 120s grace window before revocation.'],
  ['90427', '2026-10-13 14:44:02', 'Sarah Jenkins', 'SECOPS', '104.28.19.112', 'London, UK', 'FEATURE_FLAG_TOGGLED', 'configuration', 'Module: abandoned_cart_ai_agent', undefined, 'verified', 'warning', 'Recovery agent switched off after the discount ceiling incident.'],
  ['90426', '2026-10-13 14:01:49', 'Unknown Bearer', 'SECOPS', '185.220.101.5', 'Tor Exit Node', 'SUPER_ADMIN_MFA_CHALLENGE_REJECTED', 'security', 'Identity: marcus.george@aethos.internal', undefined, 'rejected', 'critical', 'Second-factor challenge rejected three times · session terminated and the source address quarantined.'],
  ['90425', '2026-10-13 09:30:11', 'System Auto-Daemon', 'BOT', '127.0.0.1', 'Internal K8s Pod (Vault-Agent)', 'SMTP_SECRET_AUTOMATIC_ROTATION', 'delivery', 'Cluster: SendGrid Enterprise Pool #SG-PROD-01', undefined, 'completed', 'info', 'Rotated on the 90-day policy without an operator touching the credential.'],
  ['90424', '2026-10-12 22:15:30', 'Marcus George', 'SUPER ADMIN', '192.168.1.42', 'Colombo, LK', 'STORE_NODE_CAPACITY_MUTATION', 'fulfilment', 'Fulfillment Node: Galleria Colombo #LK-02', undefined, 'verified', 'warning', 'Daily dispatch ceiling raised · the router re-read the node’s capacity table.'],
  ['90423', '2026-10-12 19:04:12', 'Marcus George', 'SUPER ADMIN', '192.168.1.42', 'Colombo, LK', 'ENCRYPTED_VAULT_BACKUP_EXPORT', 'data', 'Target: Dual-sign cold backup .aes-tar.gz', undefined, 'verified', 'warning', 'Cold export requires a second super-admin signature before the archive leaves the vault.'],
  ['90422', '2026-10-12 14:22:01', 'Marcus George', 'SUPER ADMIN', '192.168.1.42', 'Colombo, LK', 'SUPER_ADMIN_LOGIN_MFA_SUCCESS', 'security', 'Channel: Console Portal Session (Chrome macOS)', undefined, 'verified', 'info', 'Hardware key assertion accepted · concurrent session limit respected at 2 devices.'],
  ['90421', '2026-10-12 09:41:33', 'System Auto-Daemon', 'BOT', '127.0.0.1', 'Internal K8s Pod (Vault-Agent)', 'AUTO_BACKUP_SNAPSHOT', 'data', 'Vault: 3 regions · parity 100%', undefined, 'completed', 'info', 'Scheduled cold snapshot written and the manifest signed with the vault key.'],
  ['90420', '2026-10-12 04:18:57', 'Amara Silva', 'FINANCE', '192.168.1.61', 'Colombo, LK', 'REFUND_ISSUED', 'payments', 'Order: #ORD-9788 · LKR 28,920', undefined, 'verified', 'info', 'Full refund returned to the original card inside the acquirer’s same-day window.'],
  ['90419', '2026-10-11 20:07:44', 'Nuwan Perera', 'OPS', '192.168.1.77', 'Galle, LK', 'PRICE_OVERRIDE_BULK', 'configuration', 'SKUs: 62 ceramic tableware', undefined, 'verified', 'warning', 'Bulk re-pricing applied inside the operator’s override ceiling.'],
  ['90418', '2026-10-11 15:33:20', 'System Auto-Daemon', 'BOT', '127.0.0.1', 'Internal K8s Pod (Relay-Agent)', 'WEBHOOK_REDELIVERY', 'delivery', 'Queue: inventory · 148 deferred', undefined, 'completed', 'info', 'Deferred inventory webhooks redelivered after the Ops Hub circuit closed.'],
  ['90417', '2026-10-11 09:12:05', 'Sarah Jenkins', 'SECOPS', '104.28.19.112', 'London, UK', 'IP_ALLOWLIST_BLOCK_APPLIED', 'security', 'ASN: 45187 · credential stuffing source', undefined, 'verified', 'warning', 'Edge firewall block pushed to all three ingress nodes.'],
  ['90416', '2026-10-10 21:48:31', 'Unknown', 'SECOPS', '45.148.10.9', 'Rotterdam, NL', 'SIGNIN_BLOCKED', 'security', 'Attempt: merchant sign-in · 27 tries', undefined, 'rejected', 'critical', 'Credential stuffing attempt blocked by the lockout threshold and the bot challenge.'],
  ['90415', '2026-10-10 17:26:12', 'Marcus George', 'SUPER ADMIN', '192.168.1.42', 'Colombo, LK', 'STAFF_ROLE_GRANTED', 'security', 'Clearance: Operations Manager · 1 associate', undefined, 'verified', 'info', 'Clearance issued to one associate at the Galleria boutique.'],
  ['90414', '2026-10-10 11:03:58', 'System Auto-Daemon', 'BOT', '127.0.0.1', 'Internal K8s Pod (Session-Agent)', 'SESSION_POLICY_SYNC', 'configuration', 'Nodes: 2 admin · 1 acknowledged late', undefined, 'pending', 'warning', 'Idle-session window pushed; one node acknowledged after the grace period.'],
  ['90413', '2026-10-09 22:41:16', 'System Auto-Daemon', 'BOT', '127.0.0.1', 'Internal K8s Pod (Vault-Agent)', 'VAULT_REPLICATION_LAG', 'data', 'Region: singapore-1 · 11 min behind', undefined, 'pending', 'warning', 'Cold tier trailing the primary; under review by the recovery rota.'],
  ['90412', '2026-10-09 16:55:02', 'Amara Silva', 'FINANCE', '192.168.1.61', 'Colombo, LK', 'SETTLEMENT_ROUTE_VERIFY', 'payments', 'Account: Commercial Bank ****4819', undefined, 'verified', 'info', 'LKR settlement route re-confirmed against the Central Bank register.'],
  ['90411', '2026-10-09 08:30:47', 'Marcus George', 'SUPER ADMIN', '192.168.1.42', 'Colombo, LK', 'SMTP_CREDENTIAL_UPDATE', 'delivery', 'Relay: Postmark transactional', undefined, 'verified', 'warning', 'Transactional relay password rotated · delivery queue drained without loss.'],
];

/** Positional form of the tuples above; expanded by `mkEvent`. */
type LedgerTuple = [string, string, string, OperatorRole, string, string, string, AuditCategory, string, string | undefined, AuditStatus, Severity, string];

/**
 * Colombo is +05:30 with no DST, so the store-timezone string minus 330 minutes is the UTC instant.
 * Deriving `ms` this way keeps the seeded literals and the derived UTC stamp in agreement by construction.
 */
const mkEvent = (t: LedgerTuple, i: number): AuditEvent => {
  const [ref, at, operator, role, origin, location, action, category, scope, scopeValue, status, severity, detail] = t;
  const [d, h] = at.split(' ');
  const [y, mo, da] = d.split('-').map(Number);
  const [hh, mi, ss] = h.split(':').map(Number);
  return {
    id: `ev-${ref}`,
    ms: Date.UTC(y, mo - 1, da, hh, mi, ss) - 330 * 60_000,
    at,
    ref: `#AUD-${ref}`,
    blk: `blk:${98193 + Number(ref.slice(-3)) % 40}-${'abcdef'[i % 6]}`,
    operator,
    role,
    origin,
    location,
    action,
    category,
    scope,
    scopeValue,
    status,
    severity,
    detail,
  };
};

export const LEDGER_SEED: AuditEvent[] = LEDGER_TUPLES.map(mkEvent);

/** Rows the System Settings panel and the vault dialog window over. */
export const SECURITY_EVENTS: AuditEvent[] = LEDGER_SEED;

/** The four tiles above the event log, transcribed from the mock. */
export const AUDIT_STATS = [
  { label: 'Total logged (30d)', value: '14,892', note: '+4.2%', tone: 'emerald' as const },
  { label: 'Security exceptions', value: '3', note: 'Requires Review', tone: 'rose' as const },
  { label: 'Credential rotations', value: '12', note: 'Vault Synced', tone: 'navy' as const },
  { label: 'Active sessions', value: '2', note: 'Active Admins', tone: 'slate' as const },
];

/** Total the footer quotes; the visible table is a window onto this many records. */
export const AUDIT_RECORD_TOTAL = 14892;

/** Records per ledger page; 14,892 / 8 is the 1,862 pages the mock's pager shows. */
export const AUDIT_PAGE_SIZE = 8;

/**
 * The vault is far larger than anything held in memory, so older records are produced on demand from their
 * index. A small integer hash keeps every page stable across re-renders, which matters because the ledger's
 * hash-chain block column has to agree with itself each time a page is revisited.
 */
const pick = <T,>(pool: T[], n: number): T => pool[Math.abs(n) % pool.length];

const SYNTH_OPERATORS: [string, OperatorRole, string, string][] = [
  ['Marcus George', 'SUPER ADMIN', '192.168.1.42', 'Colombo, LK'],
  ['Sarah Jenkins', 'SECOPS', '104.28.19.112', 'London, UK'],
  ['Amara Silva', 'FINANCE', '192.168.1.61', 'Colombo, LK'],
  ['Nuwan Perera', 'OPS', '192.168.1.77', 'Galle, LK'],
  ['System Auto-Daemon', 'BOT', '127.0.0.1', 'Internal K8s Pod (Vault-Agent)'],
];

const SYNTH_ACTIONS: [string, AuditCategory, string, Severity, AuditStatus][] = [
  ['STOCK_TRANSFER_ACCEPTED', 'fulfilment', 'Movement: inter-hub consignment', 'info', 'completed'],
  ['ORDER_DISPATCH_HELD', 'fulfilment', 'Reason: address verification pending', 'warning', 'completed'],
  ['COUPON_REDEEMED', 'payments', 'Campaign: Diwali ceramic release', 'info', 'verified'],
  ['ADMIN_PASSWORD_CHANGED', 'security', 'Channel: Console Portal Session', 'warning', 'verified'],
  ['SESSION_TERMINATED_IDLE', 'security', 'Rule: standard staff idle window', 'info', 'completed'],
  ['CATALOG_PUBLISH', 'configuration', 'Surface: storefront collections grid', 'info', 'verified'],
  ['BOUNCE_SUPPRESSED', 'delivery', 'Reason: hard bounce on relay', 'warning', 'completed'],
  ['LEDGER_RECONCILE_RUN', 'payments', 'Scope: settlement batch, daily close', 'info', 'verified'],
];

/** Deterministic record for a ledger index beyond the seeded window, walking backwards in time. */
export const synthEvent = (i: number): AuditEvent => {
  const [operator, role, origin, location] = pick(SYNTH_OPERATORS, i * 7 + 3);
  const [action, category, scope, severity, status] = pick(SYNTH_ACTIONS, i * 5 + 1);
  // ~26 minutes per record: 14,892 of them span roughly the 30 days the tiles quote.
  const ms = SETTINGS_NOW - (i + 1) * 26 * 60_000 - (i % 13) * 41_000;
  return {
    id: `ev-s-${i}`,
    ms,
    at: eventStamp(ms, 'Asia/Colombo'),
    ref: `#AUD-${90420 - i}`,
    blk: `blk:${97100 + ((i * 37) % 900)}-${'abcdef'[i % 6]}`,
    operator,
    role,
    origin,
    location,
    action,
    category,
    scope,
    status,
    severity,
    detail: `${scope} · sealed into ${'abcdef'[i % 6]} chain segment and acknowledged by the vault.`,
  };
};

/** Filter set the audit panel exposes. */
export interface LedgerFilter {
  category: AuditCategory | 'all';
  severity: Severity | 'all';
  operator: string;
  q: string;
}

const matchesFilter = (e: AuditEvent, f: LedgerFilter): boolean =>
  (f.category === 'all' || e.category === f.category) &&
  (f.severity === 'all' || e.severity === f.severity) &&
  (f.operator === 'all' || e.operator === f.operator) &&
  (!f.q || [e.action, e.operator, e.origin, e.scope, e.ref, e.detail].some((x) => x.toLowerCase().includes(f.q.toLowerCase())));

/**
 * Which pool entries a generated record draws from are pure functions of its index, so a filter can decide
 * eligibility without building the record. That is what lets one scan cover the whole retained vault on every
 * poll instead of only what is on screen.
 */
const synthPasses = (i: number, f: LedgerFilter): boolean => {
  const action = pick(SYNTH_ACTIONS, i * 5 + 1);
  return (
    (f.category === 'all' || action[1] === f.category) &&
    (f.severity === 'all' || action[3] === f.severity) &&
    (f.operator === 'all' || pick(SYNTH_OPERATORS, i * 7 + 3)[0] === f.operator)
  );
};

/**
 * Walk the whole vault for one page of matches without materialising 14,892 records: the generator is cheap and
 * deterministic, so a filter really does scan every retained record rather than only what is on screen.
 */
export const matchLedger = (live: AuditEvent[], f: LedgerFilter, page: number, size: number) => {
  const rows: AuditEvent[] = [];
  // The seeded window is already inside the vault's retained count, so only this session's writes are extra records.
  const total = AUDIT_RECORD_TOTAL + Math.max(0, live.length - SECURITY_EVENTS.length);
  const wantFrom = (page - 1) * size;
  let matched = 0;
  const take = (e: AuditEvent) => {
    matched++;
    if (matched > wantFrom && rows.length < size) rows.push(e);
  };
  live.forEach((e) => {
    if (matchesFilter(e, f)) take(e);
  });
  LEDGER_SEED.forEach((e) => {
    if (matchesFilter(e, f)) take(e);
  });
  for (let k = 0; k < total - live.length - LEDGER_SEED.length; k++) {
    if (!synthPasses(k, f)) continue;
    // A record only pays for an object when it falls inside the page being asked for; every other match is counted.
    if (matched < wantFrom || matched >= wantFrom + size) {
      matched++;
      continue;
    }
    take(synthEvent(k));
  }
  // Every retained record is counted, not just the ones up to the visible page, so the footer total and the
  // page strip describe the whole filtered vault.
  return { rows, matched, pages: Math.max(1, Math.ceil(matched / size)) };
};

/** Operator names the audit filter offers, derived from the seeded window so the list cannot drift. */
export const LEDGER_OPERATORS = Array.from(new Set(LEDGER_SEED.map((e) => e.operator))).sort();

/** UTC form the audit ledger uses, e.g. "Today, 10:42:18 UTC". */
export const utcStamp = (ms: number): string => {
  const d = new Date(ms);
  const time = `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`;
  const day = d.getUTCDate();
  const today = new Date(SETTINGS_NOW).getUTCDate();
  if (day === today) return `Today, ${time}`;
  if (day === today - 1) return `Yesterday, ${time}`;
  return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(day)}`;
};

/** Mask a credential the way the ledger quotes one: head, ellipsis, last two characters. */
export const maskKey = (k: string): string => `${k.slice(0, 11)}...${k.slice(-2)}`;


// ------------------------------------------------------------------ localisation options

/** A currency the ledger can base itself on. `rate` is LKR per unit and drives the settlement caption. */
export interface Currency {
  code: string;
  label: string;
  rate: number;
}

export const CURRENCIES: Currency[] = [
  { code: 'LKR', label: 'LKR - Sri Lankan Rupee (Default Store Currency)', rate: 1 },
  { code: 'USD', label: 'USD - US Dollar', rate: 0.003 },
  { code: 'EUR', label: 'EUR - Euro', rate: 0.0028 },
  { code: 'GBP', label: 'GBP - Pound Sterling', rate: 0.0024 },
  { code: 'AED', label: 'AED - UAE Dirham', rate: 0.011 },
  { code: 'JPY', label: 'JPY - Japanese Yen', rate: 0.45 },
];

/** Date formats offered by the picker; `render` turns the frozen instant into the preview the option shows. */
export interface DateFormat {
  key: string;
  label: string;
  render: (d: Date) => string;
}

export const DATE_FORMATS: DateFormat[] = [
  { key: 'iso', label: 'YYYY-MM-DD HH:mm', render: (d) => `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}` },
  { key: 'eu', label: 'DD/MM/YYYY HH:mm', render: (d) => `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}` },
  { key: 'us', label: 'MM-DD-YYYY h:mm A', render: (d) => `${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}-${d.getUTCFullYear()} ${d.getUTCHours() % 12 || 12}:${p2(d.getUTCMinutes())} ${d.getUTCHours() < 12 ? 'AM' : 'PM'}` },
  { key: 'long', label: 'D MMM YYYY · HH:mm', render: (d) => `${d.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]} ${d.getUTCFullYear()} · ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}` },
];

function p2(n: number) {
  return String(n).padStart(2, '0');
}

/** A UTC offset in minutes, rendered the way the mock renders the timezone picker. */
export interface Zone {
  key: string;
  label: string;
  offset: number;
}

export const ZONES: Zone[] = [
  { key: 'Asia/Colombo', label: 'Asia/Colombo (GMT+5:30)', offset: 330 },
  { key: 'Asia/Dubai', label: 'Asia/Dubai (GMT+4:00)', offset: 240 },
  { key: 'Europe/Berlin', label: 'Europe/Berlin (GMT+1:00)', offset: 60 },
  { key: 'Europe/London', label: 'Europe/London (GMT+0:00)', offset: 0 },
  { key: 'Asia/Tokyo', label: 'Asia/Tokyo (GMT+9:00)', offset: 540 },
  { key: 'America/New_York', label: 'America/New_York (GMT-5:00)', offset: -300 },
];

/** The instant every preview in this panel is derived from, shifted into the operator's chosen zone. */
export const stampIn = (formatKey: string, zoneKey: string): string => {
  const fmt = DATE_FORMATS.find((f) => f.key === formatKey) ?? DATE_FORMATS[0];
  const zone = ZONES.find((z) => z.key === zoneKey) ?? ZONES[0];
  return fmt.render(new Date(SETTINGS_NOW + zone.offset * 60_000));
};

// ------------------------------------------------------------------ backup policy options

/** How often the daemon takes a cold-storage snapshot. `hint` is the caption under the picker. */
export interface Schedule {
  key: string;
  label: string;
  hint: string;
  /** Plain-language cadence for the automation switch caption. */
  every: string;
  /** Minutes between snapshots; Infinity for manual-only, which disables the daemon entirely. */
  everyMin: number;
  /** A UTC instant that sits on this schedule's grid; the next slot is counted from it, not from the last run. */
  anchor: number;
}

export const SCHEDULES: Schedule[] = [
  { key: 'daily', label: 'Daily Snapshot (04:00 UTC)', hint: 'One cold snapshot per day, written to every vault region.', every: 'every day at 04:00 UTC', everyMin: 1440, anchor: Date.UTC(2026, 9, 12, 4, 0) },
  { key: 'six', label: 'Every 6 Hours', hint: 'Four snapshots a day. Raises storage burn but shortens the data-loss window.', every: 'every 6 hours', everyMin: 360, anchor: Date.UTC(2026, 9, 12, 0, 0) },
  { key: 'weekly', label: 'Weekly · Sunday 03:00 UTC', hint: 'Lowest cost. Anything after Sunday is lost on restore.', every: 'every Sunday at 03:00 UTC', everyMin: 10080, anchor: Date.UTC(2026, 9, 11, 3, 0) },
  { key: 'manual', label: 'Manual Only', hint: 'The daemon never snapshots. Recovery depends on operator discipline.', every: 'only when an operator runs one', everyMin: Infinity, anchor: 0 },
];

/** Retention ladder: how many daily and monthly points survive compaction, and when a point drops to cold tier. */
export interface Retention {
  key: string;
  label: string;
  daily: number;
  monthly: number;
  coldDays: number;
}

export const RETENTIONS: Retention[] = [
  { key: 'r30', label: '30 daily + 12 monthly', daily: 30, monthly: 12, coldDays: 31 },
  { key: 'r14', label: '14 daily only', daily: 14, monthly: 0, coldDays: 15 },
  { key: 'r90', label: '90 daily + 24 monthly', daily: 90, monthly: 24, coldDays: 91 },
];

/** Cipher the vault keys use. AES-128 is kept for the legacy replica and is flagged as such. */
export const CIPHERS = [
  { key: 'aes256', label: 'AES-256 · vault-managed keys', chip: 'bg-emerald-50 text-emerald-700 border-emerald-200', ok: true },
  { key: 'aes128', label: 'AES-128 · legacy replica', chip: 'bg-amber-50 text-amber-800 border-amber-200', ok: false },
];

/** What a snapshot actually contains. */
export const SCOPES = [
  { key: 'full', label: 'Full state · catalogue, orders, ledger', parts: ['Catalogue', 'Orders & fulfilment', 'Ledger & refunds', 'Staff & clearance', 'Media manifest'] },
  { key: 'state', label: 'State only · no media bytes', parts: ['Catalogue', 'Orders & fulfilment', 'Ledger & refunds', 'Staff & clearance'] },
  { key: 'ops', label: 'Operational state · orders and stock only', parts: ['Orders & fulfilment', 'Stock positions'] },
];

// ------------------------------------------------------------------ snapshot ledger

/** Outcome of a snapshot attempt. A failed point stays failed; a retry writes a new row. */
export type SnapshotStatus = 'verified' | 'failed';

/** One restore point. */
export interface Snapshot {
  id: string;
  /** UTC instant the snapshot was taken. */
  at: number;
  trigger: 'Scheduled' | 'Operator' | 'Pre-upgrade' | 'Pre-restore';
  sizeGb: number;
  /** Wall-clock minutes the write took. */
  durationMin: number;
  /** Regions that acknowledged the manifest. */
  regions: number;
  status: SnapshotStatus;
  /** Short vault hash shown in the ledger and copied by the copy button. */
  hash: string;
  /** Parity percentage across the parts the scope covers. */
  parity: number;
  /** Why a failed point failed; absent on healthy rows. */
  error?: string;
  /** Attempt count, so a retried point can report that it was retried rather than pretending it never failed. */
  tries: number;
  /** Set on a failed point once the operator has re-run it; the retry is a new row, so this one stays failed. */
  retried?: boolean;
}

/** Vault hash for a snapshot index; the ledger copies this verbatim into a restore request. */
export const hashOf = (seed: number): string => `#${(0x7fa8e1b + seed * 0x1a3c).toString(16).slice(0, 7)}`;

/**
 * Eight restore points back from the frozen "today".
 * Points hang off the most recent 04:00 UTC rather off SETTINGS_NOW so the newest row reads "Today, 04:00 UTC"
 * the way a daily job actually would, instead of inheriting the wall-clock minute of the freeze.
 */
export const initialSnapshots = (): Snapshot[] => {
  const day = 86_400_000;
  const anchor = Math.floor((SETTINGS_NOW - 4 * 3600e3) / day) * day + 4 * 3600e3;
  const rows: [number, Snapshot['trigger'], number, number, number, SnapshotStatus, number, string?][] = [
    [0, 'Scheduled', 12.4, 6.2, 3, 'verified', 100],
    [1, 'Scheduled', 12.4, 6.1, 3, 'verified', 100],
    [1.55, 'Pre-upgrade', 12.3, 7.7, 3, 'verified', 100],
    [2, 'Scheduled', 12.3, 6.0, 3, 'verified', 100],
    [3, 'Scheduled', 12.1, 9.0, 2, 'failed', 96, 'Parity mismatch on singapore-1 · cold tier acknowledged a truncated manifest'],
    [4, 'Scheduled', 12.1, 6.2, 3, 'verified', 100],
    [5.1, 'Operator', 12.0, 6.6, 3, 'verified', 100],
    [5.9, 'Scheduled', 12.0, 5.8, 3, 'verified', 100],
  ];
  return rows.map(([ago, trigger, sizeGb, durationMin, regions, status, parity, error], i) => ({
    id: `snap-${i + 1}`,
    at: anchor - ago * day,
    trigger,
    sizeGb,
    durationMin,
    regions,
    status,
    hash: hashOf(i),
    parity,
    error,
    tries: 1,
  }));
};

/** Total restore points in the vault; the ledger shows only the retained window. */
export const SNAPSHOT_TOTAL = 12480;

/**
 * When the daemon will next write a point: the first slot of the schedule's own grid that falls after the
 * frozen now. Counting from the grid rather than the last row means an operator run never pushes the
 * schedule out, which is what a real cron-backed daemon does. Null when automation is off or manual-only.
 */
export const nextSnapshotAt = (scheduleKey: string, auto: boolean): number | null => {
  if (!auto) return null;
  const s = SCHEDULES.find((x) => x.key === scheduleKey) ?? SCHEDULES[0];
  if (!isFinite(s.everyMin)) return null;
  const cycle = s.everyMin * 60_000;
  return s.anchor + (Math.floor((SETTINGS_NOW - s.anchor) / cycle) + 1) * cycle;
};

/**
 * The event log's own timestamp format (YYYY-MM-DD HH:mm:ss). The seeded rows are literal Colombo wall times,
 * so a live entry is rendered in the same zone the console stamps records in rather than raw UTC.
 */
export const eventStamp = (ms: number, zoneKey = 'Asia/Colombo'): string => {
  const zone = ZONES.find((z) => z.key === zoneKey) ?? ZONES[0];
  const d = new Date(ms + zone.offset * 60_000);
  return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`;
};


// ------------------------------------------------------------------ vault regions

/** Replication target state. `syncing` is transient and always resolves to `in-sync` or `stale`. */
export type VaultState = 'in-sync' | 'syncing' | 'stale';

export interface VaultRegion {
  key: string;
  name: string;
  role: 'Primary' | 'Replica' | 'Cold tier';
  host: string;
  /** Minutes the target trails the primary. */
  lagMin: number;
  parity: number;
  lastSync: number;
  state: VaultState;
  tier: string;
}

export const VAULT_REGIONS: VaultRegion[] = [
  { key: 'colombo-1', name: 'Colombo · colombo-1', role: 'Primary', host: 'vault-01.aethos.lk', lagMin: 0, parity: 100, lastSync: SETTINGS_NOW - 4 * 60_000, state: 'in-sync', tier: 'Hot NVMe' },
  { key: 'frankfurt-2', name: 'Frankfurt · frankfurt-2', role: 'Replica', host: 'vault-07.aethos.eu', lagMin: 2, parity: 100, lastSync: SETTINGS_NOW - 11 * 60_000, state: 'in-sync', tier: 'Warm object store' },
  { key: 'singapore-1', name: 'Singapore · singapore-1', role: 'Cold tier', host: 'vault-12.aethos.sg', lagMin: 11, parity: 96, lastSync: SETTINGS_NOW - 63 * 60_000, state: 'stale', tier: 'Glacier class' },
];

/** The stages an on-demand snapshot walks through. Progress advances through these in order. */
export const BACKUP_PHASES = ['Quiescing write path', 'Encrypting delta', 'Writing to vault', 'Parity check', 'Manifest signed'];

/** Same for a restore, which is a longer, riskier job and gets its own stages. */
export const RESTORE_PHASES = ['Locking dispatch', 'Verifying manifest', 'Restoring catalogue', 'Restoring orders & ledger', 'Reopening write path'];

// ------------------------------------------------------------------ module feature flags

/**
 * One runtime switch. `nav` is the sidebar destination the flag gates: switching a flag off removes that screen
 * from the console, which is what the mock's own caption promises ("Active modules affect tenant catalog routes,
 * API hooks, and navigation panels"). Flags without a nav gate behaviour inside a screen instead.
 */
export interface FeatureFlag {
  key: string;
  category: string;
  label: string;
  icon: string;
  blurb: string;
  /** Sidebar label this switch hides when off. */
  nav?: string;
  /** What the operator loses by switching it off; shown on the card so the switch is never a guess. */
  offEffect: string;
}

export const MODULE_FLAGS: FeatureFlag[] = [
  { key: 'loyalty', category: 'Growth Engine', label: 'Loyalty & Rewards Program', icon: 'monitor', blurb: 'Multi-tier points, customer redemption threshold and VIP perks.', nav: 'Loyalty', offEffect: 'Tier accrual stops and the Loyalty screen leaves navigation.' },
  { key: 'sms', category: 'Telephony', label: 'SMS Transactional Gateway', icon: 'message', blurb: 'Twilio dispatch alerts for real-time delivery status updates.', offEffect: 'The SMS channel stops accepting dispatches in Notifications.' },
  { key: 'reviews', category: 'Customer Trust', label: 'Omnichannel Reviews & Moderation', icon: 'chart', blurb: 'Customer sentiment analysis, image verification, and response desk.', nav: 'Reviews', offEffect: 'Moderation queue closes and the Reviews screen leaves navigation.' },
  { key: 'carts', category: 'Sales Pipeline', label: 'Abandoned Cart Auto-Recovery', icon: 'cart', blurb: 'Timed automated email reminders and dynamic single-use discounts.', nav: 'Abandoned Carts', offEffect: 'Recovery campaigns stop sending and the report leaves navigation.' },
  { key: 'routing', category: 'Fulfillment', label: 'Multi-Warehouse Dispatch Routing', icon: 'branch', blurb: 'Split-order inventory logic across regional fulfillment hubs.', offEffect: 'Every order routes to the default hub, whatever the stock map says.' },
  { key: 'bundles', category: 'Merchandising', label: 'Curated Bundles & Packages', icon: 'package', blurb: 'Multi-SKU presentation packaging and bespoke add-on builder.', nav: 'Packages', offEffect: 'Bundle SKUs stop selling as units and the Packages screen leaves navigation.' },
];

/** Switch state as the console ships it; SMS is the one module held back, exactly as the mock draws it. */
export const initialFlags = (): Record<string, boolean> => ({ loyalty: true, sms: false, reviews: true, carts: true, routing: true, bundles: true });

/** Sidebar labels currently gated by a flag, so the shell can filter its own navigation. */
export const gatedNavs = (): Record<string, string> =>
  Object.fromEntries(MODULE_FLAGS.filter((f) => f.nav).map((f) => [f.nav as string, f.key]));

// ------------------------------------------------------------------ stores & fulfilment nodes

/** A physical or distribution node. This panel owns its configuration; stock positions stay on Inventory. */
export interface StoreNode {
  id: string;
  name: string;
  /** Node code quoted by the audit log, e.g. #NODE-US-01. */
  code: string;
  kind: string;
  address: string;
  /** Two-letter country the node sits in; the geo-fence rule reads this. */
  country: string;
  countryLabel: string;
  /** Orders the node can dispatch per day before the router holds overflow. */
  capacity: number;
  /** Key/value telemetry lines inside the node's own strip. */
  facts: { label: string; value: string }[];
  telemetry: string;
  /** Seconds since the node last answered its health probe; Infinity when it is not probing. */
  pingSec: number;
  online: boolean;
}

export const initialStoreNodes = (): StoreNode[] => [
  {
    id: 'soho', name: 'SoHo Flagship', code: '#NODE-US-01', kind: 'Retail POS + Micro-warehouse',
    address: '482 Broadway, SoHo, New York, NY 10013', country: 'US', countryLabel: 'United States',
    capacity: 1400, online: true, pingSec: 4,
    facts: [{ label: 'POS Terminals', value: '6 Online' }, { label: 'Express Packing Desks', value: '2 Active' }, { label: 'Local Radius', value: '15.0 mi' }],
    telemetry: 'Last ping: 4s ago via Starlink Mesh',
  },
  {
    id: 'central', name: 'Central Logistics Hub', code: '#NODE-LK-01', kind: 'Primary Global Warehouse',
    address: '104 R. A. De Mel Mawatha, Colombo 03, LK', country: 'LK', countryLabel: 'Sri Lanka',
    capacity: 18500, online: true, pingSec: 2,
    facts: [{ label: 'Sortation Belts', value: '4 High-Speed' }, { label: 'Refrigerated Zones', value: '850 sq.m' }, { label: 'Cross-docking', value: 'Enabled' }],
    telemetry: 'Telemetry link: 10 Gbps Fiber Dual-redundant',
  },
  {
    id: 'galleria', name: 'Galleria Store', code: '#NODE-LK-02', kind: 'Retail Boutique POS',
    address: 'Level 2, One Galle Face Mall, Colombo 02, LK', country: 'LK', countryLabel: 'Sri Lanka',
    capacity: 650, online: true, pingSec: 12,
    facts: [{ label: 'POS Terminals', value: '3 Dedicated' }, { label: 'Click & Collect Locker', value: 'Available' }, { label: 'Stock Holding', value: 'Fast-movers only' }],
    telemetry: 'Last ping: 12s ago via Secure Wireguard',
  },
];

/** Node kinds offered when a new hub is registered. */
export const NODE_KINDS = ['Retail POS + Micro-warehouse', 'Primary Global Warehouse', 'Retail Boutique POS', 'Distribution Micro-hub', 'Returns & QC Depot'];

// ------------------------------------------------------------------ store staff roster

/**
 * One associate on the store roster. `storeId` points at a real `StoreNode` id from this module, or is null when
 * the seat is unassigned; it is never a free-text location, so an assignment cannot drift onto a phantom store.
 * `role` is drawn from STAFF_ROLES and `joined` is an ISO date (YYYY-MM-DD) kept as a string because the console
 * never stamps it with a wall-clock time. `avatar` is optional; empty renders the navy monogram in the list.
 */
export interface Employee {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  /** The fulfilment node the associate works out of, or null when they are on the depot bench. */
  storeId: string | null;
  status: EmployeeStatus;
  /** ISO date (YYYY-MM-DD) the associate joined. */
  joined: string;
  /** Profile photo path or data URL; '' falls back to the initials monogram. */
  avatar: string;
}

/** Roster lifecycle. `terminated` is the historical state a removal leaves behind. */
export type EmployeeStatus = 'active' | 'leave' | 'terminated';

/** The one job title that keeps a store manager-led; the managerless guard keys off exactly this. */
export const MANAGER_ROLE = 'Store Manager';

/** Job titles the roster uses, matching the vocabulary already on the Roles & Permissions screen. */
export const STAFF_ROLES = [
  'Store Manager',
  'Sales Associate',
  'Inventory Specialist',
  'Visual Merchandiser',
  'Customer Service Rep',
  'Loss Prevention Officer',
  'E-commerce Coordinator',
];

/** Chip, dot and label copy per status, shaped like STATUS_META so the roster reads like the rest of the console. */
export const EMPLOYEE_STATUS: Record<EmployeeStatus, { label: string; chip: string; dot: string }> = {
  active: { label: 'Active', chip: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  leave: { label: 'On Leave', chip: 'bg-amber-50 text-amber-800', dot: 'bg-amber-500' },
  terminated: { label: 'Terminated', chip: 'bg-slate-200 text-slate-600', dot: 'bg-slate-400' },
};

export const EMPLOYEE_STATUS_KEYS: EmployeeStatus[] = ['active', 'leave', 'terminated'];

/**
 * The seeded roster, spread across the three real fulfilment nodes plus an unassigned bench.
 * Every node carries at least one active Store Manager so the managerless guard has something to defend, and the
 * three open seats (two floor associates and a manager) make the assign flow demonstrable. Personas reuse the
 * console's existing names where they already appear in the ledger (Nuwan Perera, Amara Silva).
 */
export const initialEmployees = (): Employee[] => [
  // SoHo Flagship (#NODE-US-01)
  { id: 'emp-1', name: 'Priya Fernando', email: 'priya.fernando@aethos.retail', phone: '+1 (212) 555-0140', role: MANAGER_ROLE, storeId: 'soho', status: 'active', joined: '2020-06-01', avatar: '' },
  { id: 'emp-2', name: 'Daniel Whitfield', email: 'daniel.whitfield@aethos.retail', phone: '+1 (212) 555-0141', role: 'Sales Associate', storeId: 'soho', status: 'active', joined: '2023-02-20', avatar: '' },
  { id: 'emp-3', name: 'Sofia Reyes', email: 'sofia.reyes@aethos.retail', phone: '+1 (212) 555-0142', role: 'Visual Merchandiser', storeId: 'soho', status: 'leave', joined: '2022-09-05', avatar: '' },

  // Central Logistics Hub (#NODE-LK-01)
  { id: 'emp-4', name: 'Nuwan Perera', email: 'nuwan.perera@aethos.retail', phone: '+94 77 214 5590', role: MANAGER_ROLE, storeId: 'central', status: 'active', joined: '2019-11-11', avatar: '' },
  { id: 'emp-5', name: 'Amara Silva', email: 'amara.silva@aethos.retail', phone: '+94 76 502 3318', role: 'Inventory Specialist', storeId: 'central', status: 'active', joined: '2021-07-19', avatar: '' },
  { id: 'emp-6', name: 'Kavindu Bandara', email: 'kavindu.bandara@aethos.retail', phone: '+94 71 838 2045', role: 'Loss Prevention Officer', storeId: 'central', status: 'active', joined: '2023-05-02', avatar: '' },
  { id: 'emp-7', name: 'Tharushi Peiris', email: 'tharushi.peiris@aethos.retail', phone: '+94 77 641 9002', role: 'Sales Associate', storeId: 'central', status: 'leave', joined: '2020-01-13', avatar: '' },
  { id: 'emp-8', name: 'Rajitha Gunawardena', email: 'rajitha.gunawardena@aethos.retail', phone: '+94 76 118 7740', role: 'E-commerce Coordinator', storeId: null, status: 'terminated', joined: '2018-03-22', avatar: '' },

  // Galleria Store (#NODE-LK-02)
  { id: 'emp-9', name: 'Malith Jayasuriya', email: 'malith.jayasuriya@aethos.retail', phone: '+94 77 903 1180', role: MANAGER_ROLE, storeId: 'galleria', status: 'active', joined: '2021-02-08', avatar: '' },
  { id: 'emp-10', name: 'Nethmi Karunaratne', email: 'nethmi.karunaratne@aethos.retail', phone: '+94 71 447 6620', role: 'Sales Associate', storeId: 'galleria', status: 'active', joined: '2023-08-25', avatar: '' },
  { id: 'emp-11', name: 'Isura Rathnayake', email: 'isura.rathnayake@aethos.retail', phone: '+94 76 355 8801', role: 'Customer Service Rep', storeId: 'galleria', status: 'leave', joined: '2022-04-17', avatar: '' },

  // Unassigned bench · depot
  { id: 'emp-12', name: 'Ashin De Silva', email: 'ashin.desilva@aethos.retail', phone: '+94 77 526 0093', role: 'Sales Associate', storeId: null, status: 'active', joined: '2024-01-10', avatar: '' },
  { id: 'emp-13', name: 'Farhan Rahim', email: 'farhan.rahim@aethos.retail', phone: '+94 76 772 4159', role: 'Inventory Specialist', storeId: null, status: 'active', joined: '2023-11-28', avatar: '' },
  { id: 'emp-14', name: 'Chloe Bennett', email: 'chloe.bennett@aethos.retail', phone: '+1 (646) 555-0118', role: MANAGER_ROLE, storeId: null, status: 'leave', joined: '2019-05-30', avatar: '' },
];

/** An associate is present on a store's roster when they are assigned to it and have not been terminated. */
const presentAt = (storeId: string | null, e: Employee): boolean => e.storeId === storeId && e.status !== 'terminated';

/** Headcount actually working out of a node, derived from the roster so the store row never quotes a stale number. */
export const headcountOf = (storeId: string, list: Employee[]): number => list.filter((e) => presentAt(storeId, e)).length;

/** Managers still holding a node (active or on leave); the guard uses this to decide whether a seat can be emptied. */
export const managerCountOf = (storeId: string, list: Employee[]): number =>
  list.filter((e) => presentAt(storeId, e) && e.role === MANAGER_ROLE).length;

export const isManager = (e: Employee): boolean => e.role === MANAGER_ROLE;

/** Count of associates on the depot bench (no node yet), for the unassigned filter and empty states. */
export const unassignedCount = (list: Employee[]): number => list.filter((e) => e.storeId === null).length;

/** Roles actually held by the roster, so the Role filter never lists a title that returns nothing. */
export const rolesInUse = (list: Employee[]): string[] => STAFF_ROLES.filter((r) => list.some((e) => e.role === r));

/** Monogram for the roster's avatar disc: up to two leading letters, matching the console's other initials tiles. */
export const initialsOf = (name: string): string =>
  name
    .split(' ')
    .filter((w) => /[A-Za-z]/.test(w[0] ?? ''))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

/** "1 Jun 2020" reading of a joined ISO date; returns the raw string when it does not parse. */
export const joinedLabel = (iso: string): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

/** Next free roster id, counted from the highest existing one so a deleted seat is never re-issued by accident. */
export const nextEmployeeId = (list: Employee[]): string => {
  const max = list.reduce((a, e) => Math.max(a, Number(e.id.replace(/^emp-/, '')) || 0), 0);
  return `emp-${max + 1}`;
};

/** Idle minutes before the console drops a session, per clearance tier. */
export const SUPER_IDLE = [
  { key: '10', label: '10 minutes (Maximum Restriction)' },
  { key: '15', label: '15 minutes (High Security / PCI-DSS)' },
  { key: '30', label: '30 minutes (Standard Elevated)' },
  { key: '60', label: '60 minutes (Operational Baseline)' },
];

export const STAFF_IDLE = [
  { key: '30', label: '30 minutes (Tightened Perimeter)' },
  { key: '60', label: '60 minutes (Operational Baseline)' },
  { key: '120', label: '120 minutes (Retail Floor Shifts)' },
  { key: '240', label: '240 minutes (Store Manager Grace)' },
];

export const GRACE_PERIODS = ['3 Days', '7 Days', '14 Days', '30 Days'];

// ------------------------------------------------------------------ outbound delivery

/** A relay the console can send through. Picking one rewrites the host, port and security triple. */
export const SMTP_PROVIDERS = [
  { key: 'postmark', label: 'Postmark (Transactional Mail Service)', host: 'smtp.postmarkapp.com', port: '587', security: 'SSL / TLS' },
  { key: 'sendgrid', label: 'SendGrid Enterprise Pool #SG-PROD-01', host: 'smtp.sendgrid.net', port: '587', security: 'STARTTLS' },
  { key: 'ses', label: 'AWS SES (eu-west-1 Relay)', host: 'email-smtp.eu-west-1.amazonaws.com', port: '465', security: 'SSL / TLS' },
  { key: 'mailgun', label: 'Mailgun Regional Delivery', host: 'smtp.mailgun.org', port: '25', security: 'STARTTLS' },
];

/** Credentials and identity for the transactional relay. */
export interface SmtpConfig {
  provider: string;
  host: string;
  port: string;
  security: string;
  user: string;
  pass: string;
  fromName: string;
  fromEmail: string;
  replyTo: string;
}

export const initialSmtp = (): SmtpConfig => ({
  provider: 'postmark',
  host: 'smtp.postmarkapp.com',
  port: '587',
  // 587 is the submission port and speaks STARTTLS; pairing it with implicit TLS is what the handshake refuses,
  // so the console has to ship on the combination its own relay answers.
  security: 'STARTTLS',
  user: 'pm_live_948201aethos_adm',
  pass: 'pm_sec_9941aethos_vault_token_live',
  fromName: 'Aéthos Concierge',
  fromEmail: 'notifications@aethos.com',
  replyTo: 'support@aethos.com',
});

/** Twilio SMS pipeline. */
export interface SmsConfig { sid: string; token: string; senderId: string; fallback: string }

export const SMS_CONFIG: SmsConfig = { sid: 'AC984b2e84019284091a189f729b10c', token: 'tw_auth_secret_token_1984029', senderId: 'AETHOS', fallback: 'AWS SNS' };

/** Outbound inventory webhook and the events it is subscribed to. */
export interface WebhookConfig { url: string; secret: string; events: string[] }

export const WEBHOOK_CONFIG: WebhookConfig = {
  url: 'https://sys-inventory.aethos.com/v1/webhook',
  secret: 'whsec_08914092184910248102948',
  events: ['stock.depleted', 'warehouse.transfer', 'purchase_order.received', 'shipment.dispatched'],
};

/**
 * Hourly dispatch volume and provider acknowledgement latency for the trailing 12 hours, oldest first.
 * The 24-hour KPIs are derived from these plus the seeded prior half-day, so the chart and the tiles agree.
 */
export const TELEMETRY = {
  volume: [168, 192, 145, 205, 232, 178, 241, 262, 198, 224, 186, 215],
  latency: [62, 71, 88, 79, 68, 74, 81, 69, 77, 73, 84, 70],
  /** Same two series for the 12 hours before the visible window; used for the delta arrows. */
  prevVolume: [151, 180, 160, 190, 210, 165, 220, 235, 180, 205, 170, 198],
  prevLatency: [68, 75, 90, 82, 71, 80, 86, 74, 81, 78, 90, 76],
  /** Rolling 24h totals the tiles quote; the visible half is the sum of `volume` above. */
  dispatched24h: 4820,
  delivered24h: 4743,
  bounced24h: 18,
};

/** Bucket label for one telemetry bar, counted back from the frozen hour. */
export const telemetryLabel = (i: number, n: number): string => {
  const now = Math.floor(SETTINGS_NOW / 3600e3) * 3600e3;
  const d = new Date(now - (n - 1 - i) * 3600e3);
  const hhmm = `${p2(d.getUTCHours())}:00`;
  if (i === n - 1) return `Current (${hhmm})`;
  return `${n - 1 - i}h ago (${hhmm})`;
};

// ------------------------------------------------------------------ payment rails

/** One credential row on a gateway card. `secret` rows are masked until revealed. */
export interface Credential {
  key: string;
  label: string;
  value: string;
  secret?: boolean;
  aside?: string;
  /** Caption under the field, saying what the operator may and may not do with this value. */
  hint?: string;
}

/** A processor rail wired into checkout. */
export interface Rail {
  id: string;
  name: string;
  blurb: string;
  enabled: boolean;
  credentials: Credential[];
  /** Card networks this rail clears; drives what checkout loses when the rail is switched off. */
  methods: string[];
  /** ISO currencies settled through this rail. */
  currencies: string[];
  route?: { title: string; text: string };
  footer?: { text: string; chip?: string };
}

export const initialRails = (): Rail[] => [
  {
    id: 'stripe', name: 'Stripe Connect', blurb: 'Cross-border multi-currency card clearing & express checkouts', enabled: true,
    credentials: [
      { key: 'pk', label: 'Publishable Key', value: 'pk_live_51MZ094820AethosCorporateGlobalVault99824', aside: 'Client SDK safe', hint: 'Public by design · embedding it in the storefront checkout is what it is for.' },
      { key: 'sk', label: 'Secret Key', value: 'sk_live_9841887201aethos_super_priv_001928', secret: true },
      { key: 'wh', label: 'Webhook Endpoint Secret', value: 'whsec_8492019aethos_endpoint_prod_event', secret: true },
    ],
    methods: ['Visa', 'Mastercard', 'AMEX', 'Apple Pay', 'Google Pay'],
    currencies: ['USD', 'EUR', 'GBP', 'AED', 'JPY'],
    footer: { text: 'Stripe Webhook Receiver Online', chip: 'v2025-11-06' },
  },
  {
    id: 'payhere', name: 'PayHere Gateway', blurb: 'Sri Lanka Central Bank registered merchant acquiring channel', enabled: true,
    credentials: [
      { key: 'mid', label: 'Merchant ID', value: '1218492', aside: 'MID verified', hint: 'The acquiring identity registered with the Central Bank; it identifies the merchant and is not a secret.' },
      { key: 'secret', label: 'Merchant Secret', value: '48A92801FBA98200CDA41', secret: true },
    ],
    methods: ['Visa', 'Mastercard', 'AMEX'],
    currencies: ['LKR'],
    route: { title: 'Automated Currency Settlement Route', text: 'routed directly to Commercial Bank Account (****4819).' },
    footer: { text: 'LankaPay IPG Direct Connect Enabled', chip: 'v2.4.1' },
  },
];

/**
 * A freshly rotated key. Deterministic per call so the same counter always yields the same secret, which keeps
 * the ledger entry, the toast and the field quoting one value instead of three.
 */
export const genKey = (prefix: string, seed: number): string => {
  const body = String(0x4c9a2e11 + seed * 0x1f3c9a7).padStart(10, '0').slice(-10);
  return `${prefix}${body}${'aethos'.slice(seed % 6)}${String(100000 + seed * 7919).slice(-6)}`;
};

// ------------------------------------------------------------------ security & access control

/** An edge-firewall allowlist entry. */
export interface CidrRule {
  id: string;
  cidr: string;
  alias: string;
  /** City or network scope shown under the pin/cloud glyph. */
  region: string;
  cloud?: boolean;
  access: string;
  /** 'primary' is the operator's own route, so removing it needs a second thought. */
  status: 'primary' | 'active';
}

export const initialCidrRules = (): CidrRule[] => [
  { id: 'cidr-1', cidr: '192.168.1.0/24', alias: 'Office Headquarters VPN', region: 'Colombo, LK', access: 'Full Administrative', status: 'primary' },
  { id: 'cidr-2', cidr: '104.28.19.0/24', alias: 'US Fulfillment Hub Gateway', region: 'New York, US', access: 'Warehouse Inbound', status: 'active' },
  { id: 'cidr-3', cidr: '10.244.0.0/16', alias: 'Automated CI/CD Cluster Daemon', region: 'VPC Internal', cloud: true, access: 'Read-Only Health Check', status: 'active' },
];

/** Access tiers a new block can be granted. */
export const ACCESS_LEVELS = ['Full Administrative', 'Warehouse Inbound', 'Read-Only Health Check', 'Finance Reconciliation Only'];

/** Countries the geo-fence permits. `pop` is the location a rule from that region is filed under in the allowlist. */
export const GEO_REGIONS = [
  { code: 'LK', label: 'Sri Lanka (LK)', pop: 'Colombo, LK' },
  { code: 'US', label: 'United States (US)', pop: 'New York, US' },
  { code: 'SG', label: 'Singapore (SG)', pop: 'Singapore, SG' },
];

/** Secret-rotation ladders with the days remaining, so the bar is arithmetic rather than decoration. */
export const ROTATIONS = [
  { key: 'db', label: 'DB & Redis Tokens', everyDays: 90, nextInDays: 14 },
  { key: 'wh', label: 'Webhook Secrets', everyDays: 180, nextInDays: 104 },
];

/**
 * Validate a CIDR block. Returns null when the block is usable, otherwise the reason it is not.
 * The console refuses a block that would overlap one already listed, because two overlapping routes with
 * different access levels resolve non-deterministically at the edge.
 */
export const validateCidr = (input: string, existing: CidrRule[]): string | null => {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(input.trim());
  if (!m) return 'Use dotted-quad notation with a prefix, e.g. 10.244.0.0/16.';
  const octets = m.slice(1, 5).map(Number);
  if (octets.some((o) => o > 255)) return 'Each octet must be 255 or lower.';
  const bits = Number(m[5]);
  if (bits > 32) return 'An IPv4 prefix cannot exceed /32.';
  const ip = octets.reduce((a, o) => (a << 8) + o, 0) >>> 0;
  const mask = bits === 0 ? 0 : ((0xffffffff << (32 - bits)) >>> 0);
  if ((ip & ~mask) !== 0) return 'The address must be the network address, not a host inside it.';
  for (const r of existing) {
    const em = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(r.cidr);
    if (!em) continue;
    const eip = em.slice(1, 5).map(Number).reduce((a, o) => (a << 8) + o, 0) >>> 0;
    const ebits = Number(em[5]);
    const shallow = Math.min(bits, ebits);
    const sm = shallow === 0 ? 0 : ((0xffffffff << (32 - shallow)) >>> 0);
    if ((ip & sm) === (eip & sm)) return `Overlaps ${r.cidr} (${r.alias}); the edge cannot resolve two routes for the same range.`;
  }
  return null;
};

/** The security panel's whole editable surface, kept as one shape so dirty-checking is a single compare. */
export interface SecPolicy {
  mandatoryMfa: boolean;
  fido2Only: boolean;
  smsFallbackOff: boolean;
  superIdle: string;
  staffIdle: string;
  /** How long a revoked session token is still honoured at the edge, so in-flight requests do not drop mid-call. */
  gracePeriod: string;
  concurrent: boolean;
  concurrentMax: number;
  torShield: boolean;
  geoFence: boolean;
  minLength: number;
  specialSymbols: boolean;
  pwnedCheck: boolean;
  lockoutThreshold: number;
  lockoutMinutes: number;
  botChallenge: number;
}

export const initialSecPolicy = (): SecPolicy => ({
  mandatoryMfa: true,
  fido2Only: true,
  smsFallbackOff: true,
  superIdle: '15',
  staffIdle: '60',
  gracePeriod: '7 Days',
  concurrent: true,
  concurrentMax: 2,
  torShield: true,
  geoFence: true,
  minLength: 14,
  specialSymbols: true,
  pwnedCheck: true,
  lockoutThreshold: 5,
  lockoutMinutes: 30,
  botChallenge: 3,
});


// ------------------------------------------------------------------ store entity defaults

/** The statutory and routing defaults every node inherits unless it overrides them. */
export interface StoreEntity {
  legalName: string;
  /** Node the router falls back to when an order carries no geo-specific assignment. */
  hubId: string;
  /** Units at or below which a line-item is tagged amber and the inventory webhook fires. */
  lowStock: number;
}

export const initialEntity = (): StoreEntity => ({ legalName: 'Aéthos Commerce HQ', hubId: 'central', lowStock: 5 });
