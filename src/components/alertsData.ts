// Operations alerts: the single store behind the top-navigation bell and the Operations Alerts tab of the
// Notifications screen. Before this module the bell held four hand-typed strings that no screen owned, and two of
// them contradicted the console (a "Whisk Stand reached 0 units" beside a SKU that had units, and a payout figure
// lifted from the Overview revenue tile). Every seed below is now computed from the records that already exist in
// inventoryData, transactionsData, notificationsData and ordersData, so an alert can only describe a row a reader
// can actually go and find.
// The store is external (subscribe/getSnapshot) rather than component state on purpose: the shell and the screen
// mount at different times and neither owns the queue. Both read the same array through useSyncExternalStore, so
// acknowledging a row on the tab clears the dot on the bell and vice versa.
import { NODES, initialSkus, statusOf, type Sku } from './inventoryData';
import { fmtLkr, initialTx, type Tx } from './transactionsData';
import { initialInquiries, initialLogs, NOTIF_NOW, rel } from './notificationsData';
import { initialOrders } from './ordersData';
import { ACTOR } from './operator';

// ------------------------------------------------------------------ vocabulary

/** What raised the alert. Drives the kind chip, the filter dropdown and the owning screen of the deep link. */
export type AlertKind = 'inventory' | 'order' | 'payment' | 'delivery' | 'inquiry';

export const ALERT_KINDS: { key: AlertKind; label: string; chip: string; dot: string }[] = [
  { key: 'inventory', label: 'Inventory', chip: 'bg-amber-100 text-amber-800', dot: 'bg-amber-500' },
  { key: 'order', label: 'Order intake', chip: 'bg-emerald-100 text-emerald-800', dot: 'bg-emerald-500' },
  { key: 'payment', label: 'Payments', chip: 'bg-sky-100 text-sky-800', dot: 'bg-sky-500' },
  { key: 'delivery', label: 'Gateway', chip: 'bg-violet-100 text-violet-700', dot: 'bg-violet-500' },
  { key: 'inquiry', label: 'Inquiry SLA', chip: 'bg-rose-100 text-rose-700', dot: 'bg-rose-500' },
];

export const kindOf = (key: AlertKind) => ALERT_KINDS.find((k) => k.key === key) ?? ALERT_KINDS[0];

/** How much attention the row demands. `rank` sorts the queue: critical first, info last. */
export type AlertSeverity = 'critical' | 'warning' | 'info';

export const SEVERITY: Record<AlertSeverity, { label: string; chip: string; dot: string; rank: number }> = {
  critical: { label: 'Critical', chip: 'bg-rose-100 text-rose-700', dot: 'bg-rose-600', rank: 0 },
  warning: { label: 'Warning', chip: 'bg-amber-100 text-amber-800', dot: 'bg-amber-500', rank: 1 },
  info: { label: 'Info', chip: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400', rank: 2 },
};

/** Triage state. Only `open` rows count toward the bell badge; resolved rows leave the queue but keep their trace. */
export type AlertState = 'open' | 'acknowledged' | 'resolved';

export const ALERT_STATES: { key: AlertState; label: string; chip: string; dot: string }[] = [
  { key: 'open', label: 'Open', chip: 'bg-rose-100 text-rose-700', dot: 'bg-rose-600' },
  { key: 'acknowledged', label: 'Acknowledged', chip: 'bg-amber-100 text-amber-800', dot: 'bg-amber-500' },
  { key: 'resolved', label: 'Resolved', chip: 'bg-emerald-100 text-emerald-800', dot: 'bg-emerald-600' },
];

export const stateOf = (key: AlertState) => ALERT_STATES.find((s) => s.key === key) ?? ALERT_STATES[0];

// ------------------------------------------------------------------ row shape

/** One line of the operator trace: who moved the alert, when, and the note they filed with it. */
export interface AlertAction {
  at: string;
  by: string;
  note: string;
}

/** An alert as both surfaces render it. */
export interface OpsAlert {
  id: string;
  /** Dedupe identity. A producer that fires twice for the same record refreshes the live row instead of stacking. */
  key: string;
  kind: AlertKind;
  severity: AlertSeverity;
  /** The headline the bell and the table print. */
  title: string;
  /** One sentence of substance, carrying the real figures and the record they came from. */
  detail: string;
  /** Screen that owns this alert plus the reference to click through to. */
  nav: string;
  refLabel: string;
  /** Order id handed to the shell when the deep link is an Orders row. */
  refId?: string;
  /** What fired it, printed as the trigger line in the detail dialog. */
  source: string;
  /** Minutes before NOTIF_NOW the trigger landed. Live raises use 0, which prints as "Just now". */
  firedMinAgo: number;
  state: AlertState;
  read: boolean;
  trace: AlertAction[];
}

/** What a producer supplies; the store fills in id, state, read flag and trace. */
export interface AlertDraft {
  key: string;
  kind: AlertKind;
  severity: AlertSeverity;
  title: string;
  detail: string;
  nav: string;
  refLabel: string;
  refId?: string;
  source: string;
  firedMinAgo?: number;
  /** Authored trace for seeded rows, so a pre-acknowledged alert shows who acknowledged it. */
  trace?: AlertAction[];
}

// ------------------------------------------------------------------ clock

/** Wall stamp an alert fired at, read off the Notifications screen's frozen clock. */
export const firedStamp = (minAgo: number): string => {
  const d = new Date(NOTIF_NOW - Math.max(0, minAgo) * 60_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
};

/** Bell caption: "Just now" for a live raise, otherwise the screen's shared relative-time helper. */
export const alertAgo = (minAgo: number): string => (minAgo <= 0 ? 'Just now' : rel(minAgo));

// ------------------------------------------------------------------ seed derivation

/** Short hub name a SKU sits in, from the node list Inventory itself renders. */
const nodeShort = (id: string) => NODES.find((n) => n.id === id)?.short ?? id;

/** Unit/suffix pluralisation used across the alert sentences. */
const units = (n: number) => `${n.toLocaleString('en-US')} unit${n === 1 ? '' : 's'}`;

/**
 * Depletion alert for a watched SKU that just hit zero. The figure comes off the row itself, so the bell can never
 * claim an empty shelf for something that has stock.
 */
const depletedAlert = (s: Sku, firedMinAgo: number): AlertDraft => ({
  key: `stock:${s.id}`,
  kind: 'inventory',
  severity: 'critical',
  title: `${s.name} is out of stock`,
  detail: `${s.sku} · ${s.variant} has ${units(s.available)} sellable at ${nodeShort(s.node)} against a ${
    s.reorderPoint
  }-unit safety margin. ${s.allocated} still allocated to open orders.`,
  nav: 'Inventory',
  refLabel: s.sku,
  source: 'Availability monitor · watchlist',
  firedMinAgo,
});

/**
 * Low-stock alert for a watched SKU that sits at or under its reorder point, with the coverage ratio in the
 * sentence so the reader sees how fast the margin is being eaten.
 */
const lowStockAlert = (s: Sku, firedMinAgo: number): AlertDraft => ({
  key: `stock:${s.id}`,
  kind: 'inventory',
  severity: 'warning',
  title: `${s.name} is under its reorder point`,
  detail: `${s.sku} · ${s.variant} holds ${units(s.available)} at ${nodeShort(s.node)} against a ${
    s.reorderPoint
  }-unit margin (${Math.round((s.available / s.reorderPoint) * 100)}% coverage). Draft a purchase order from Inventory.`,
  nav: 'Inventory',
  refLabel: s.sku,
  source: 'Availability monitor · watchlist',
  firedMinAgo,
});

/**
 * The alert queue as it stands when the console opens. Each row is derived from the seeded records behind the
 * screen it points at, so the counts in the sentences match what that screen shows on the same load.
 * Ages are authored: this offline console freezes one clock per screen, and the ledger rows are stamped from a
 * different window, so a real "minutes since" could not be computed against the alert clock anyway.
 */
const buildSeeds = (): OpsAlert[] => {
  const skus = initialSkus();
  const tx = initialTx();
  const logs = initialLogs();
  const inquiries = initialInquiries();
  const orders = initialOrders();

  // Watchlist rows only: the same 6 rows the Inventory screen's critical pill collects.
  const watch = skus.filter((s) => s.critical);
  const empty = watch.filter((s) => statusOf(s) === 'out');
  // Thinnest coverage first, so the queue leads with the SKU that runs out soonest.
  const thin = watch
    .filter((s) => statusOf(s) === 'low')
    .sort((a, b) => a.available / a.reorderPoint - b.available / b.reorderPoint);

  const disputed = tx.filter((t) => t.status === 'disputed');
  const uncaptured = tx.filter((t) => t.status === 'pending');
  const halted = logs.filter((l) => l.state === 'failed');
  const hardBounced = halted.filter((l) => l.permanent);
  const breaching = inquiries.filter((i) => i.slaMin !== null && i.slaMin <= 30);
  const held = orders.filter((o) => o.status === 'on-hold' && o.payment === 'pending');
  const broadcast = logs.find((l) => l.batch && l.state === 'delivered');

  const drafts: AlertDraft[] = [];

  if (empty[0]) drafts.push(depletedAlert(empty[0], 8));

  if (disputed[0]) {
    const t: Tx = disputed[0];
    drafts.push({
      key: `dispute:${t.hash}`,
      kind: 'payment',
      severity: 'critical',
      title: `Dispute opened on ${t.orderNum}`,
      detail: `${t.hash} · ${t.customer} filed a chargeback for ${fmtLkr(
        Math.abs(t.amount)
      )} on the ${t.gateway} rail. The evidence pack is due before the scheme deadline; the ledger shows it as ${t.status.toLowerCase()} until the issuer answers.`,
      nav: 'Transactions',
      refLabel: t.orderNum,
      source: 'PayHere webhook · dispute.created',
      firedMinAgo: 46,
    });
  }

  if (thin[0]) drafts.push(lowStockAlert(thin[0], 92));
  if (thin[1]) drafts.push(lowStockAlert(thin[1], 165));

  if (breaching[0]) {
    const i = breaching[0];
    drafts.push({
      key: `sla:${i.id}`,
      kind: 'inquiry',
      severity: 'critical',
      title: `Response SLA closes on ${i.ref}`,
      detail: `${i.name} (${i.tier.toUpperCase()} tier, ${i.lifetimeSpend} lifetime) has waited ${rel(
        i.ageMin
      ).replace(' ago', '')} and has ${i.slaMin} minutes of response budget left. Subject: ${i.subject}`,
      nav: 'Notifications',
      refLabel: i.ref,
      refId: i.id,
      source: 'Concierge SLA clock',
      firedMinAgo: Math.max(1, i.ageMin - 20),
    });
  }

  if (halted.length > 0) {
    drafts.push({
      key: `gateway:${halted.map((l) => l.id).join('-')}`,
      kind: 'delivery',
      severity: halted.length > 2 ? 'critical' : 'warning',
      title: `${halted.length} gateway transmissions halted`,
      detail: `${halted.length} of the last ${logs.length} logged dispatches spent their retry budget · ${hardBounced.length} ${
        hardBounced.length === 1 ? 'is a hard bounce' : 'are hard bounces'
      } that no redelivery can clear. The remaining addresses need correcting before the queue is released.`,
      nav: 'Notifications',
      refLabel: 'Failure Alerts',
      source: 'Dispatch monitor · retry budget exhausted',
      firedMinAgo: 138,
      // Pre-acknowledged by the other on-call operator, so the queue shows a handover rather than a wall of
      // untouched rows, and the trace names someone other than the signed-in operator.
      trace: [{ at: firedStamp(120), by: 'Nadia Fernando', note: 'Reviewed the halted queue; correcting addresses before any bulk re-send.' }],
    });
  }

  if (uncaptured.length > 0) {
    const total = uncaptured.reduce((sum, t) => sum + Math.abs(t.amount), 0);
    drafts.push({
      key: 'capture-window',
      kind: 'payment',
      severity: 'warning',
      title: `${uncaptured.length} authorisations are still uncaptured`,
      detail: `${fmtLkr(total)} of held value sits in ${uncaptured.length} pending rows. An authorisation older than seven days releases to the issuer and the capture fails, so these need a decision today.`,
      nav: 'Transactions',
      refLabel: 'Pending Clearing',
      source: 'Settlement reconciliation run',
      firedMinAgo: 210,
    });
  }

  if (held[0]) {
    const o = held[0];
    drafts.push({
      key: `hold:${o.id}`,
      kind: 'order',
      severity: 'warning',
      title: `${o.num} is on hold awaiting payment`,
      detail: `${o.customer} · ${o.items} item${o.items === 1 ? '' : 's'} · ${fmtLkr(
        o.total
      )}. Payment status reads ${o.payment} and the hub is ${o.hub}. Nothing will pick until the authorisation lands or the hold is released.`,
      nav: 'Orders',
      refLabel: o.num,
      refId: o.id,
      source: 'Fulfilment picker · blocked wave',
      firedMinAgo: 320,
    });
  }

  if (broadcast) {
    drafts.push({
      key: `restock:${broadcast.msgId}`,
      kind: 'delivery',
      severity: 'info',
      title: 'Restock broadcast delivered',
      detail: `${broadcast.recipient} on the ${broadcast.route} batch accepted ${broadcast.subject.toLowerCase()} · ${broadcast.slaNote}. No action outstanding.`,
      nav: 'Notifications',
      refLabel: broadcast.msgId,
      source: 'Broadcast batch reporter',
      firedMinAgo: 540,
      trace: [{ at: firedStamp(470), by: ACTOR, note: 'Confirmed the batch receipt and closed the notice.' }],
    });
  }

  // Seeds that never made their way into the queue above (an empty watchlist, no disputes) simply produce fewer
  // rows - the queue can never carry an alert about a record that is not there.
  return drafts.map((d, i) => hydrate(d, `al-seed-${i}`, d.key.startsWith('gateway') ? 'acknowledged' : d.key.startsWith('restock') ? 'resolved' : 'open'));
};

/** Turns a draft into a queued row: state, read flag and the default trace, all in one place. */
const hydrate = (d: AlertDraft, id: string, state: AlertState = 'open', read = false): OpsAlert => ({
  id,
  key: d.key,
  kind: d.kind,
  severity: d.severity,
  title: d.title,
  detail: d.detail,
  nav: d.nav,
  refLabel: d.refLabel,
  refId: d.refId,
  source: d.source,
  firedMinAgo: d.firedMinAgo ?? 0,
  state,
  // Anything the operator has already touched counts as read, so a handover row never re-lights the bell.
  read: state !== 'open' ? true : read,
  trace: d.trace ?? [],
});

// ------------------------------------------------------------------ external store

/** Listener set. Both surfaces subscribe; nothing else mutates the queue. */
const listeners = new Set<() => void>();

let queue: OpsAlert[] = buildSeeds();

const emit = () => listeners.forEach((fn) => fn());

/** Subscribe for useSyncExternalStore. Returns the unsubscribe the hook calls on cleanup. */
export const subscribeAlerts = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

/** Snapshot accessor: a stable array reference until the next write, which is what the hook requires. */
export const getAlerts = (): OpsAlert[] => queue;

/** Id counter for live raises; seeded rows use the al-seed- range above. */
let seq = 0;
const newId = () => `al-live-${(seq += 1)}`;

/**
 * Put a row in the queue. A draft whose key already matches an unresolved alert refreshes that row instead of
 * stacking a duplicate: the figures update, the bell relights, and the queue moves it back to the top.
 */
export const raiseAlert = (draft: AlertDraft): OpsAlert => {
  const live = queue.find((a) => a.key === draft.key && a.state !== 'resolved');
  const next = hydrate(draft, live?.id ?? newId(), 'open', false);
  queue = [next, ...queue.filter((a) => a.id !== next.id)];
  emit();
  return next;
};

/** Apply a note to one row and rewrite it immutably. */
const patch = (id: string, fn: (a: OpsAlert) => OpsAlert) => {
  queue = queue.map((a) => (a.id === id ? fn(a) : a));
  emit();
};

/** Append an operator action to a row's trace, stamped on the same frozen clock as the rest of the screen. */
const action = (note: string, by = ACTOR): AlertAction => ({ at: firedStamp(0), by, note });

/** Opening a row counts as reading it. */
export const markAlertRead = (id: string) => patch(id, (a) => (a.read ? a : { ...a, read: true }));

/** Mark every unread row read; returns how many changed so the caller's toast can quote the real number. */
export const markAllAlertsRead = (): number => {
  const n = queue.filter((a) => !a.read).length;
  if (n > 0) {
    queue = queue.map((a) => ({ ...a, read: true }));
    emit();
  }
  return n;
};

/** Take ownership of a row without closing it. */
export const acknowledgeAlert = (id: string, note?: string) =>
  patch(id, (a) =>
    a.state === 'resolved'
      ? a
      : {
          ...a,
          state: 'acknowledged',
          read: true,
          trace: [...a.trace, action(note && note.trim() ? note.trim() : 'Taken on by the console operator.')],
        }
  );

/** Close a row with the reason the operator typed. */
export const resolveAlert = (id: string, note: string) =>
  patch(id, (a) => ({
    ...a,
    state: 'resolved',
    read: true,
    trace: [...a.trace, action(note.trim())],
  }));

/** Send a closed row back to the queue, e.g. when the condition it described returns. */
export const reopenAlert = (id: string, note?: string) =>
  patch(id, (a) => ({
    ...a,
    state: 'open',
    read: false,
    trace: [...a.trace, action(note && note.trim() ? note.trim() : 'Re-opened; the underlying condition is present again.')],
  }));

/** Close a row from a producer, without an operator note, when the monitored figure recovers. */
const autoResolve = (key: string, note: string, by = 'Threshold monitor') => {
  const live = queue.find((a) => a.key === key && a.state !== 'resolved');
  if (!live) return;
  queue = queue.map((a) =>
    a.id === live.id ? { ...a, state: 'resolved', read: true, trace: [...a.trace, { at: firedStamp(0), by, note }] } : a
  );
  emit();
};

// ------------------------------------------------------------------ producers

/** A new order as the Overview quick action reports it. */
export interface LiveOrder {
  id: string;
  customer: string;
  product: string;
  amount: string;
}

/**
 * Producer used by the shell's Simulate New Order action. The order lives in the Overview's live feed, which is
 * where the deep link lands; the dedupe key is the order id, so repeat clicks cannot stack duplicates.
 */
export const raiseOrderAlert = (o: LiveOrder) =>
  raiseAlert({
    key: `order:${o.id}`,
    kind: 'order',
    severity: 'info',
    title: `New order ${o.id} received`,
    detail: `${o.customer} · ${o.product} · ${o.amount}. Paid and awaiting fulfilment; it is the newest row in the Overview live order feed.`,
    nav: 'Dashboard',
    refLabel: `${o.id} · live feed`,
    source: 'Storefront order webhook',
  });

/**
 * Producer used by every Inventory stock write. It reads the before and after row rather than the screen, so the
 * alert describes the figure the table now shows: depletion and a fresh dip under the margin both raise, and a
 * restock above the margin closes the live row automatically.
 */
export const reportStockChange = (before: Sku, after: Sku): void => {
  const key = `stock:${after.id}`;
  if (after.available === 0 && before.available > 0) {
    raiseAlert(depletedAlert(after, 0));
    return;
  }
  if (after.available <= after.reorderPoint && before.available > before.reorderPoint) {
    raiseAlert(lowStockAlert(after, 0));
    return;
  }
  if (after.damaged > before.damaged) {
    raiseAlert({
      key: `damage:${after.id}:${after.damaged}`,
      kind: 'inventory',
      severity: 'warning',
      title: `${after.name} moved to a damaged hold`,
      detail: `${after.sku} · ${units(after.damaged)} on hold at ${nodeShort(after.node)} after the adjustment (was ${units(
        before.damaged
      )}). The row reads damaged until the units are returned or scrapped.`,
      nav: 'Inventory',
      refLabel: after.sku,
      source: 'Stock adjustment · scrap',
    });
    return;
  }
  if (after.available > after.reorderPoint && before.available <= before.reorderPoint) {
    autoResolve(key, `Availability restored to ${units(after.available)} against a ${after.reorderPoint}-unit margin.`);
  }
};

/**
 * Producer for the failure queue: an operator re-queued a transmission whose address the gateway refuses
 * permanently, so the row is going back into the halted state rather than out the door.
 */
export const raiseHardBounceAlert = (event: string, recipient: string, diagnostic: string) =>
  raiseAlert({
    key: `bounce:${recipient}`,
    kind: 'delivery',
    severity: 'critical',
    title: `Re-queued to a permanently rejected address`,
    detail: `${event} was re-queued to ${recipient}, which the gateway refuses (${diagnostic}). The row returns to the halted queue on the next socket beat unless the address is corrected at source.`,
    nav: 'Notifications',
    refLabel: 'Failure Alerts',
    source: 'Dispatch monitor · hard-bounce address',
  });

// ------------------------------------------------------------------ selectors

/** Rows that still need someone: everything the bell badge counts. */
export const openAlerts = (list: OpsAlert[]): OpsAlert[] => list.filter((a) => a.state !== 'resolved');

/** Unread rows among the live queue - the bell's dot condition. */
export const unreadCount = (list: OpsAlert[]): number => openAlerts(list).filter((a) => !a.read).length;

/** Critical rows still in the queue, quoted by the panel banner. */
export const criticalCount = (list: OpsAlert[]): number => openAlerts(list).filter((a) => a.severity === 'critical').length;
