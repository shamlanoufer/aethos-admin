// Payment ledger screen of the Aethos admin console: one row per gateway movement (captures, holds, refunds,
// reversals, disputes) with status pills, a filter-rule builder, column picker, bulk release/flag actions, CSV and
// JSON export, a settlement-reconciliation run and a per-row detail drawer. Rows are seeded by transactionsData.ts
// around a fixed Oct 2024 session, so nothing here is fetched; the Dashboard shell renders it as the 'Transactions'
// nav item and clicking an order ref hands that id back to the Orders screen.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  Flag,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Columns3,
  X,
} from 'lucide-react';
import {
  COLUMNS,
  ENTRY_META,
  GATEWAYS,
  LEDGER_SNAPSHOT,
  PILL_GROUPS,
  RAILS,
  TX_STATUS,
  Tx,
  TxStatus,
  batchLabel,
  driftFor,
  feeOf,
  fmtInt,
  fmtLkr,
  initialTx,
  netOf,
  traceFor,
  usdOf,
  webhooksFor,
} from './transactionsData';
import {
  BulkBar,
  BulkButton,
  CancelButton,
  CheckRow,
  Chip,
  EmptyRow,
  Kpi,
  KV,
  Modal,
  ModalFoot,
  Pager,
  PageHeader,
  PerPage,
  Popover,
  Select,
  T,
  Toggle,
} from './ui';

// ------------------------------------------------------------------ component contract and filter-rule vocabulary

interface Props {
  showToast: (msg: string) => void;
  /** Order id handed to the Orders screen when a row's order ref is clicked. */
  onOpenOrder: (orderId: string) => void;
}

// One committed filter rule. Rules are ANDed together in the filter tree, and their value always holds the
// display label (or the typed text) rather than the underlying enum key, because that is what rows are compared against.
interface Rule {
  field: 'amount' | 'status' | 'rail' | 'kind' | 'order';
  op: 'is' | 'is not' | '>' | '<' | 'contains';
  value: string;
}

// Field picker options: [rule field, label shown in the dropdown and on the chip].
const RULE_FIELDS = [
  ['amount', 'Amount (LKR)'],
  ['status', 'Status'],
  ['rail', 'Payment rail'],
  ['kind', 'Entry type'],
  ['order', 'Order ref'],
] as const;

// Operators offered per field: amounts compare numerically, the enum fields match on their display label, and
// only the order ref can be substring-matched. Changing the field resets the operator to the first of these.
const RULE_OPS: Record<Rule['field'], Rule['op'][]> = {
  amount: ['>', '<', 'is not'],
  status: ['is', 'is not'],
  rail: ['is', 'is not'],
  kind: ['is', 'is not'],
  order: ['contains', 'is'],
};

// Date-range picker; the select keeps the day count as a string and 'all' drops the cutoff entirely.
const PERIODS: [string, string][] = [
  ['30', 'Last 30 Days'],
  ['7', 'Last 7 Days'],
  ['90', 'Last 90 Days'],
  ['all', 'All Time'],
];

// ------------------------------------------------------------------ settlement routes and payout position

// A release asks the gateway to put this movement into the next payout batch, so it only means something for
// money that was captured and has not paid out yet: an authorised capture waiting to clear ('succeeded') and a
// hold still in its capture window ('pending'). A decline captured nothing, a dispute sits with the issuer, a
// credit has already left the account, and a settled row is already in a batch - releasing any of those would
// invent a payout the processor can never produce.
const SETTLE_FROM: TxStatus[] = ['succeeded', 'pending'];
// An issuer chargeback is raised against movement that exists, so every state but a decline can be disputed.
const DISPUTE_FROM: TxStatus[] = ['succeeded', 'pending', 'settled', 'refunded', 'reversed'];

/** True when the gateway can actually move this row to `status`. */
const canMove = (t: Tx, status: TxStatus): boolean => (status === 'settled' ? SETTLE_FROM : DISPUTE_FROM).includes(t.status);

/** Ledger-side reason a row cannot enter a payout batch; what the disabled release controls print. */
const settleBlockReason = (t: Tx) =>
  t.status === 'failed'
    ? 'the gateway declined it, so nothing was ever captured'
    : t.status === 'disputed'
    ? 'the issuer holds it outside the payout batch'
    : t.status === 'settled'
    ? 'it already sits in a payout batch'
    : 'the credit has already left the account';

/** What the settlement column reads once a row lands in the batch: captures settle, credit flows are credited. */
const settleCaption = (t: Tx) => `${t.kind === 'capture' ? 'Settled' : 'Credited'} ${batchLabel(t.ts)}`;

/** Signed payout position for a set of rows. Magnitudes would let a refund inflate it, so amounts are added as stored. */
const positionOf = (list: Tx[]) => ({
  gross: list.reduce((s, t) => s + t.amount, 0),
  net: list.reduce((s, t) => s + netOf(t.amount), 0),
});

/** LKR with the table's typographic minus in front for a debit, so a negative position never reads as a gain. */
const signedLkr = (n: number) => `${n < 0 ? '−' : ''}${fmtLkr(Math.abs(n))}`;

/** Name of the action a reconcile card takes on one exception, which depends entirely on what that row is. */
const reconAction = (t: Tx) => (canMove(t, 'settled') ? 'Release & clear' : t.status === 'disputed' ? 'Accept issuer hold' : 'Accept decline');

// ------------------------------------------------------------------ ledger screen: state, derived rows, actions

export default function Transactions({ showToast, onOpenOrder }: Props) {
  // Ledger rows seeded once on mount; every action below rewrites this array, so nothing persists a reload.
  const [txs, setTxs] = useState<Tx[]>(() => initialTx());
  // Headline KPI snapshot: seeded from the data module, then moved by deltas in setStatus.
  const [snap, setSnap] = useState({ ...LEDGER_SNAPSHOT });
  // Filter controls: free text, rail, entry type, settlement bucket, date range and the status pill.
  const [q, setQ] = useState('');
  const [rail, setRail] = useState('all');
  const [kind, setKind] = useState('all');
  const [settle, setSettle] = useState('all');
  const [period, setPeriod] = useState('30');
  const [pill, setPill] = useState('all');
  // Committed rules plus the one still being composed in the popover (defaults to 'Amount > 100000').
  const [rules, setRules] = useState<Rule[]>([]);
  const [draft, setDraft] = useState<Rule>({ field: 'amount', op: '>', value: '100000' });
  // Column visibility keyed by column id; the reduce starts every column visible.
  const [cols, setCols] = useState<Record<string, boolean>>(() => COLUMNS.reduce((a, c) => ({ ...a, [c.key]: true }), {}));
  // Open flags for the two header popovers (column picker, rule builder); their toggles close the other one.
  const [showCols, setShowCols] = useState(false);
  const [showRules, setShowRules] = useState(false);
  // Selection ids, page index and page size; selection outlives pagination, so bulk actions read the full ledger.
  const [selected, setSelected] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(8);
  // The three overlays: drawer row, export dialog, reconcile dialog.
  const [detail, setDetail] = useState<Tx | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [reconcileOpen, setReconcileOpen] = useState(false);

  // ------------------------------------------------------------------ derived totals, pill counts and the filtered row set

  // The newest entry in the ledger stands in for 'now', so date ranges stay stable against the seeded data
  // instead of drifting with the wall clock.
  const newest = useMemo(() => txs.reduce((m, t) => Math.max(m, t.ts), 0), [txs]);

  // Counts behind each status pill; the 'all' pill spans every group, so it short-circuits to the row total.
  const pillCounts = useMemo(() => {
    const acc: Record<string, number> = {};
    PILL_GROUPS.forEach((g) => {
      acc[g.key] = g.groups.length === 4 ? txs.length : txs.filter((t) => g.groups.includes(TX_STATUS[t.status].group)).length;
    });
    return acc;
  }, [txs]);

  // The filter tree, ANDed per row: pill group, date cutoff, rail, entry type, settlement bucket, free-text
  // haystack, then every committed rule. Failing any one of them drops the row.
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    // Cutoff is relative to the ledger's newest entry: N days back in ms, or 0 for 'All Time'.
    const cutoff = period === 'all' ? 0 : newest - Number(period) * 86400000;
    // The selected pill's status groups; an unknown key means nothing matches, so no rule silently passes.
    const group = PILL_GROUPS.find((g) => g.key === pill)?.groups ?? [];
    return txs.filter((t) => {
      if (!group.includes(TX_STATUS[t.status].group)) return false;
      if (t.ts < cutoff) return false;
      if (rail !== 'all' && t.rail !== rail) return false;
      if (kind !== 'all' && t.kind !== kind) return false;
      // Settlement is a coarser bucket than status: 'settled' folds succeeded in with settled, 'exception'
      // covers declines and disputes, and pending stands alone.
      if (settle !== 'all') {
        if (settle === 'settled' && !(t.status === 'settled' || t.status === 'succeeded')) return false;
        if (settle === 'pending' && t.status !== 'pending') return false;
        if (settle === 'exception' && !(t.status === 'failed' || t.status === 'disputed')) return false;
      }
      // Search haystack: gateway hash, order ref, customer, email and the card's last four digits.
      if (needle) {
        const hay = `${t.hash} ${t.orderNum} ${t.customer} ${t.email} ${t.last4}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      for (const r of rules) {
        // Rules compare display strings, not stored keys: amounts use the magnitude (so refunds match on size),
        // status/rail/kind resolve through their metadata label, and order uses the ref text.
        const left =
          r.field === 'amount' ? Math.abs(t.amount) : r.field === 'status' ? TX_STATUS[t.status].label : r.field === 'rail' ? RAILS[t.rail].name : r.field === 'kind' ? ENTRY_META[t.kind].label : t.orderNum;
        const want = r.value.trim();
        // A rule without a value is skipped rather than excluding everything.
        if (!want) continue;
        if (r.op === 'contains') {
          if (!String(left).toLowerCase().includes(want.toLowerCase())) return false;
        } else if (r.op === '>') {
          // Both sides are coerced, so a typed threshold string compares as a number.
          if (!(Number(left) > Number(want))) return false;
        } else if (r.op === '<') {
          if (!(Number(left) < Number(want))) return false;
        } else if (r.op === 'is') {
          // Label matches are case-insensitive because the picker stores labels, not keys.
          if (String(left).toLowerCase() !== want.toLowerCase()) return false;
        } else if (String(left).toLowerCase() === want.toLowerCase()) {
          // 'is not' is the fallthrough: only an exact label match excludes the row.
          return false;
        }
      }
      return true;
    });
  }, [txs, q, rail, kind, settle, period, pill, rules, newest]);

  // Pagination over the filtered set; safePage clamps a stale page index after filters narrow the result.
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, pages);
  const rows = filtered.slice((safePage - 1) * perPage, safePage * perPage);
  // Header checkbox: on only when every row of the current page is already selected.
  const allOnPage = rows.length > 0 && rows.every((r) => selected.includes(r.id));
  // Bulk actions work off the full ledger rather than the page, so selections made on other pages still apply.
  const selectedTxs = txs.filter((t) => selected.includes(t.id));
  // Each bulk control arms only when at least one selected row can reach its target state; the tooltip names the
  // states that block it, so an inert button still explains itself.
  const releasable = selectedTxs.filter((t) => canMove(t, 'settled'));
  const disputable = selectedTxs.filter((t) => canMove(t, 'disputed'));
  const blockedBy = (status: TxStatus) => {
    const states = Array.from(new Set(selectedTxs.filter((t) => !canMove(t, status)).map((t) => TX_STATUS[t.status].label)));
    return `Nothing selected can become ${TX_STATUS[status].label} · every row here is ${states.join(' / ')}.`;
  };
  // Visible columns in table order; this same list drives the export writers.
  const visible = COLUMNS.filter((c) => cols[c.key]);

  // ------------------------------------------------------------------ reset, status mutations and export handlers

  // Back to the seeded default view; column visibility and page size are left as the operator set them.
  const reset = () => {
    setQ('');
    setRail('all');
    setKind('all');
    setSettle('all');
    setPeriod('30');
    setPill('all');
    setRules([]);
    setPage(1);
  };

  // Row checkbox: toggles one id without disturbing selections made on other pages.
  const toggle = (id: string) => setSelected((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  // The single write path behind every 'release / flag' action (bulk bar and drawer). Both target states are
  // gated on canMove(), so a decline is never rewritten into a payout and a caption is never stamped on a row
  // the processor cannot actually move.
  const setStatus = (ids: string[], status: TxStatus, verb: string) => {
    const targets = txs.filter((t) => ids.includes(t.id));
    const label = TX_STATUS[status].label.toLowerCase();
    // Rows already in the target state are no-ops; rows with no route to it are refusals. Only this subset is written.
    const moved = targets.filter((t) => t.status !== status && canMove(t, status));
    if (moved.length === 0) {
      const already = targets.filter((t) => t.status === status).length;
      const refused = targets.length - already;
      showToast(
        `Nothing to ${verb.toLowerCase()} · ${fmtInt(already)} ${already === 1 ? 'entry' : 'entries'} already ${label}` +
          (refused > 0 ? ` and ${fmtInt(refused)} ${refused === 1 ? 'entry has' : 'entries have'} no gateway route to it.` : '.')
      );
      return;
    }
    // A release is the only action that touches money; a dispute is a hold, not a payout.
    const release = status === 'settled';
    const { gross, net } = positionOf(moved);
    const movedIds = new Set(moved.map((t) => t.id));
    setTxs((list) =>
      list.map((t) =>
        movedIds.has(t.id)
          ? {
              ...t,
              status,
              settled: status === 'disputed' ? 'Held by issuer' : settleCaption(t),
              // Only a release reassigns the payout batch; flagging a chargeback leaves the batch it came from.
              batch: release ? `bd_rlx${t.batch.slice(3, 7)}` : t.batch,
            }
          : t
      )
    );
    // KPI deltas in millions of LKR, from the same signed roll-up the toast quotes - gross is the movement, net is
    // it after the blended gateway fee. A credit released beside a capture nets off rather than padding it.
    if (release) {
      setSnap((s) => ({ ...s, gross: +(s.gross + gross / 1000000).toFixed(2), net: +(s.net + net / 1000000).toFixed(2) }));
    }
    const skipped = targets.length - moved.length;
    showToast(
      `${verb} · ${fmtInt(moved.length)} ledger ${moved.length === 1 ? 'entry' : 'entries'} updated` +
        (skipped > 0 ? ` · ${fmtInt(skipped)} ${skipped === 1 ? 'entry' : 'entries'} left alone (no gateway route to ${label})` : '') +
        (release ? ` · ${signedLkr(gross)} gross · ${signedLkr(net)} net to the payout position.` : '.')
    );
    setSelected([]);
  };

  // Reconcile's own write path, so clearing an exception cannot silently become a release. Pending money is
  // released into the batch; a decline or an issuer hold is confirmed instead, because paying out a row the
  // gateway never captured would fabricate the settlement. Returns the ids this cleared so the dialog can drop
  // them from its open list and keep its 'cleared this session' count honest.
  const resolveExceptions = (ids: string[]): string[] => {
    const targets = txs.filter((t) => ids.includes(t.id));
    if (targets.length === 0) return [];
    const released = targets.filter((t) => canMove(t, 'settled'));
    const confirmed = targets.filter((t) => !canMove(t, 'settled'));
    const idSet = new Set(ids);
    setTxs((list) =>
      list.map((t) => {
        if (!idSet.has(t.id)) return t;
        if (canMove(t, 'settled')) {
          return { ...t, status: 'settled' as TxStatus, settled: settleCaption(t), batch: `bd_rlx${t.batch.slice(3, 7)}` };
        }
        // The exception stands down: the caption records what the gateway report proved.
        return { ...t, settled: t.status === 'disputed' ? 'Issuer hold confirmed · excluded from batch' : 'Decline confirmed · nothing captured' };
      })
    );
    const { gross, net } = positionOf(released);
    if (released.length > 0) {
      setSnap((s) => ({ ...s, gross: +(s.gross + gross / 1000000).toFixed(2), net: +(s.net + net / 1000000).toFixed(2) }));
    }
    const parts = [];
    if (released.length > 0) parts.push(`${fmtInt(released.length)} ${released.length === 1 ? 'entry' : 'entries'} released to the payout batch (${signedLkr(gross)} gross · ${signedLkr(net)} net)`);
    if (confirmed.length > 0) parts.push(`${fmtInt(confirmed.length)} ${confirmed.length === 1 ? 'exception' : 'exceptions'} confirmed against the gateway report, nothing to pay out`);
    showToast(`Reconciled · ${parts.join(' · ')}.`);
    return ids;
  };

  // Blob download helper for the export writers; the object URL is revoked straight after the synthetic click.
  const download = (text: string, name: string, type: string) => {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Exports honour the visible column set, so a download mirrors what the table shows.
  const exportRows = (list: Tx[], format: 'csv' | 'json', name: string) => {
    if (list.length === 0) {
      showToast('Nothing to export · the current selection is empty.');
      return;
    }
    const keys = visible.map((c) => c.key);
    // Cell projection shared by both formats, flattened to text: the rail folds in the last four digits, the
    // customer folds in the email, and amount stays the raw signed LKR figure.
    const cell = (t: Tx, key: string) =>
      key === 'txn'
        ? t.hash
        : key === 'order'
        ? t.orderNum
        : key === 'type'
        ? ENTRY_META[t.kind].label
        : key === 'rail'
        ? `${RAILS[t.rail].name} •••• ${t.last4}`
        : key === 'customer'
        ? `${t.customer} <${t.email}>`
        : key === 'status'
        ? TX_STATUS[t.status].label
        : key === 'amount'
        ? String(t.amount)
        : t.settled;
    // JSON: one object per row, keyed by column id rather than label.
    if (format === 'json') {
      download(
        JSON.stringify(list.map((t) => Object.fromEntries(keys.map((k) => [k, cell(t, k)]))), null, 2),
        `${name}.json`,
        'application/json'
      );
    } else {
      // CSV: every field is quoted with inner quotes doubled (so commas in names and notes survive), header from
      // the column labels, rows newline-joined, amounts unscaled.
      const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
      const head = visible.map((c) => esc(c.label)).join(',');
      download(
        [head, ...list.map((t) => keys.map((k) => esc(cell(t, k))).join(','))].join('\n'),
        `${name}.csv`,
        'text/csv;charset=utf-8'
      );
    }
    showToast(`Exported ${fmtInt(list.length)} ledger ${list.length === 1 ? 'row' : 'rows'} as ${format.toUpperCase()}.`);
  };

  // Reconcile scope is the whole ledger rather than the filtered view: declines, disputes and anything uncleared.
  const exceptions = txs.filter((t) => t.status === 'failed' || t.status === 'disputed' || t.status === 'pending');

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Transactions"
        sub="Filter, inspect, and execute bulk operational workflows across online and retail store orders."
        actions={
          <>
            <button onClick={() => setExportOpen(true)} className={T.outlineBtn}>
              <Download className="w-3.5 h-3.5" />
              Export Ledger
            </button>
            <button onClick={() => setReconcileOpen(true)} className={T.solidBtn}>
              <RefreshCw className="w-3.5 h-3.5" />
              Reconcile Gateway Batch
            </button>
          </>
        }
      />

      {/* ------------------------------------------------------------------ KPI strip: snapshot figures in millions, percentages and relay latency */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Kpi label="GROSS PROCESSED VOLUME" unit="LKR" value={`${snap.gross.toFixed(2)}M`} trend={{ dir: 'up', text: '+12.4%' }} sub="Across 4 Fulfillment Nodes" bar={{ tone: 'navy', pct: 78 }} />
        <Kpi label="NET REVENUE" unit="LKR" value={`${snap.net.toFixed(2)}M`} trend={{ dir: 'up', text: '+8.9%' }} sub="Compared to Last Quarter" bar={{ tone: 'rose', pct: 52 }} />
        <Kpi label="CUSTOMER SATISFACTION SCORE" prefix="N/A" value={`${snap.csat}%`} trend={{ dir: 'up', text: '+5.2%' }} sub="Based on Recent Surveys" bar={{ tone: 'emerald', pct: snap.csat }} />
        <Kpi label="ORDER FULFILLMENT RATE" prefix="N/A" value={`${snap.fulfilment}%`} trend={{ dir: 'up', text: '+3.7%' }} sub="Over the Past Month" bar={{ tone: 'amber', pct: snap.fulfilment }} />
      </div>

      {/* ------------------------------------------------------------------ filter card: pills, column picker, rule builder, search and selects */}
      <div className={T.pad}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Status pills with their row counts; picking one narrows the filter tree to its status groups. */}
            {PILL_GROUPS.map((g) => (
              <button
                key={g.key}
                onClick={() => {
                  setPill(g.key);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold cursor-pointer transition-colors flex items-center gap-1.5 ${
                  pill === g.key ? 'bg-white border border-slate-200 shadow-xs text-slate-900' : 'text-slate-500 hover:text-slate-800'
                } ${g.key === 'failed' ? 'text-rose-600' : ''}`}
              >
                {g.label}
                <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-md ${pill === g.key ? 'bg-slate-100 text-slate-700' : 'bg-slate-100/70 text-slate-500'}`}>
                  {fmtInt(pillCounts[g.key])}
                </span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            {/* Column picker; the two popovers are mutually exclusive so only one stays open. */}
            <Popover
              open={showCols}
              onToggle={() => {
                setShowCols((v) => !v);
                setShowRules(false);
              }}
              title="Visible columns"
              button={
                <>
                  <Columns3 className="w-3.5 h-3.5 text-slate-500" />
                  Columns ({visible.length})
                </>
              }
            >
              {COLUMNS.map((c) => (
                <Toggle
                  key={c.key}
                  label={c.label}
                  on={cols[c.key]}
                  onChange={() => {
                    const next = !cols[c.key];
                    // The last visible column cannot be hidden, so the table always has one column to render.
                    if (!next && visible.length === 1) {
                      showToast('At least one column must stay visible.');
                      return;
                    }
                    setCols((p) => ({ ...p, [c.key]: next }));
                  }}
                />
              ))}
            </Popover>
            {/* Filter-rule builder: composes one rule at a time and appends it to the ANDed rule list. */}
            <Popover
              open={showRules}
              onToggle={() => {
                setShowRules((v) => !v);
                setShowCols(false);
              }}
              title="Add a filter rule"
              width="w-72"
              button={
                <>
                  <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                  Filter Rules{rules.length > 0 ? ` (${rules.length})` : ''}
                </>
              }
            >
              <select
                value={draft.field}
                onChange={(e) => {
                  // Switching the field resets the operator to that field's first option and prefills the amount
                  // threshold, so a stale value can never leak into a differently typed rule.
                  const field = e.target.value as Rule['field'];
                  setDraft({ field, op: RULE_OPS[field][0], value: field === 'amount' ? '100000' : '' });
                }}
                className={T.select}
              >
                {RULE_FIELDS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2">
                <select value={draft.op} onChange={(e) => setDraft((d) => ({ ...d, op: e.target.value as Rule['op'] }))} className={`${T.select} flex-1`}>
                  {RULE_OPS[draft.field].map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
                {/* Enum fields offer a dropdown of display labels and store the label, which is how the rule tree
                    projects a row; text fields take a free value with a prefilled example. */}
                {draft.field === 'status' || draft.field === 'rail' || draft.field === 'kind' ? (
                  <select value={draft.value} onChange={(e) => setDraft((d) => ({ ...d, value: e.target.value }))} className={`${T.select} flex-1`}>
                    <option value="">Choose…</option>
                    {(draft.field === 'status'
                      ? Object.keys(TX_STATUS).map((k) => [k, TX_STATUS[k as TxStatus].label] as const)
                      : draft.field === 'rail'
                      ? Object.keys(RAILS).map((k) => [k, RAILS[k].name] as const)
                      : Object.keys(ENTRY_META).map((k) => [k, ENTRY_META[k as keyof typeof ENTRY_META].label] as const)
                    ).map(([v, l]) => (
                      <option key={v} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={draft.value}
                    onChange={(e) => setDraft((d) => ({ ...d, value: e.target.value }))}
                    placeholder={draft.field === 'amount' ? '100000' : '#ORD-'}
                    className={`${T.select} flex-1 w-full`}
                  />
                )}
              </div>
              <button
                onClick={() => {
                  // An empty rule would exclude nothing useful, so it is rejected instead of appended.
                  if (!draft.value.trim()) {
                    showToast('Give the rule a value before adding it.');
                    return;
                  }
                  // Rules stack (AND); the draft stays in the popover so another can be composed straight away.
                  setRules((p) => [...p, draft]);
                  setPage(1);
                }}
                className="w-full py-2 text-[11px] font-bold text-white bg-[#094777] hover:bg-[#07385e] rounded-lg cursor-pointer"
              >
                Add rule
              </button>
              {rules.length > 0 && (
                <button
                  onClick={() => {
                    setRules([]);
                    setPage(1);
                  }}
                  className="w-full py-1.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                >
                  Remove all rules
                </button>
              )}
            </Popover>
          </div>
        </div>

        {/* Text search plus rail / entry type / settlement / date-range selects; each one resets to page 1. */}
        <div className="mt-3 flex flex-col xl:flex-row xl:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search by Transaction ID (tx_...), Order ID, Card..."
              className={T.input}
            />
          </div>
          {/* Dropdown filters match on the stored key (t.rail, t.kind), unlike the rule builder, which matches on labels. */}
          <Select
            value={rail}
            onChange={(v) => {
              setRail(v);
              setPage(1);
            }}
          >
            <option value="all">All Payment Rails</option>
            {Object.entries(RAILS).map(([k, r]) => (
              <option key={k} value={k}>
                {r.name}
              </option>
            ))}
          </Select>
          <Select
            value={kind}
            onChange={(v) => {
              setKind(v);
              setPage(1);
            }}
          >
            <option value="all">All Entry Types</option>
            {Object.entries(ENTRY_META).map(([k, m]) => (
              <option key={k} value={k}>
                {m.label}
              </option>
            ))}
          </Select>
          <Select
            value={settle}
            onChange={(v) => {
              setSettle(v);
              setPage(1);
            }}
          >
            <option value="all">Settlement: All</option>
            <option value="settled">Settled</option>
            <option value="pending">Pending Clearing</option>
            <option value="exception">Exceptions</option>
          </Select>
          <Select
            value={period}
            onChange={(v) => {
              setPeriod(v);
              setPage(1);
            }}
            icon
          >
            {PERIODS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </div>

        {/* Active rules as chips: field label, operator and stored value; clicking drops that rule by index. */}
        {rules.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className={T.microLabel}>Active rules:</span>
            {rules.map((r, i) => (
              <button
                key={`${r.field}-${i}`}
                onClick={() => {
                  setRules((p) => p.filter((_, j) => j !== i));
                  setPage(1);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#094777]/5 border border-[#094777]/20 text-[11px] font-bold text-[#094777] cursor-pointer hover:bg-[#094777]/10"
                title="Remove rule"
              >
                {RULE_FIELDS.find((f) => f[0] === r.field)?.[1]} {r.op} {r.value}
                <X className="w-3 h-3" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ------------------------------------------------------------------ ledger table: header checkbox, projected cells, row actions */}
      <div className={T.card}>
        <div className={T.scroll}>
          <table className={`${T.table} min-w-[1180px]`}>
            <thead className={T.thead}>
              <tr className={T.headRow}>
                <th className={T.thLead}>
                  {/* Page-wide checkbox: selects every row on this page, or clears them if all are already on. */}
                  <CheckRow
                    on={allOnPage}
                    title={allOnPage ? 'Deselect page' : 'Select page'}
                    onClick={() =>
                      setSelected((p) =>
                        allOnPage ? p.filter((id) => !rows.some((r) => r.id === id)) : Array.from(new Set([...p, ...rows.map((r) => r.id)]))
                      )
                    }
                  />
                </th>
                {/* Amount and settlement are the two right-aligned columns. */}
                {visible.map((c) => (
                  <th key={c.key} className={`${T.th} ${c.key === 'amount' || c.key === 'settled' ? 'text-right' : ''}`}>
                    {c.label}
                  </th>
                ))}
                <th className={T.thTrail}>Actions</th>
              </tr>
            </thead>
            <tbody className={T.tbody}>
              {rows.map((t) => {
                // Per-row display bundles resolved once: entry metadata (label, icon, tone, direction), the
                // status chip, whether the row is checked, and whether money leaves the account.
                const meta = ENTRY_META[t.kind];
                const st = TX_STATUS[t.status];
                const on = selected.includes(t.id);
                // Out-bound flows (refunds, partials, reversals) drive the rose colour and the outward arrow.
                const out = meta.dir === 'out';
                return (
                  <tr key={t.id} className={`${T.row} ${on ? T.rowOn : ''}`}>
                    <td className={T.tdLead}>
                      <CheckRow on={on} onClick={() => toggle(t.id)} />
                    </td>
                    {visible.map((c) => {
                      // One branch per column id, in the same order as exportRows' cell() projection; the
                      // settlement column is the fallthrough at the end of the chain.
                      const key = c.key;
                      // Hash opens the drawer; the caption underneath is the row's seeded date stamp.
                      if (key === 'txn')
                        return (
                          <td className={T.td} key={key}>
                            <button
                              onClick={() => setDetail(t)}
                              className={`text-xs font-bold hover:underline cursor-pointer text-left ${out ? 'text-rose-600' : 'text-[#094777]'}`}
                            >
                              {t.hash}
                            </button>
                            <p className="text-[10px] text-slate-400 mt-0.5 whitespace-nowrap">{t.date}</p>
                          </td>
                        );
                      // Order ref deep-links into the Orders screen with the row's orderId (not its display ref).
                      if (key === 'order')
                        return (
                          <td className={T.td} key={key}>
                            <button
                              onClick={() => onOpenOrder(t.orderId)}
                              className={`inline-flex items-center gap-1.5 text-[11px] font-bold hover:underline cursor-pointer ${out ? 'text-rose-600' : 'text-slate-700'}`}
                              title={`Open ${t.orderNum} in Orders`}
                            >
                              {out ? <ArrowUpRight className="w-3 h-3" /> : <Copy className="w-3 h-3 text-slate-300" />}
                              {t.orderNum}
                            </button>
                          </td>
                        );
                      // Entry type: icon tile tinted by direction (rose out, amber hold, emerald in) plus the note line.
                      if (key === 'type')
                        return (
                          <td className={T.td} key={key}>
                            <span className="flex items-center gap-2">
                              <span className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${out ? 'bg-rose-50' : meta.dir === 'hold' ? 'bg-amber-50' : 'bg-emerald-50'}`}>
                                {meta.icon === 'up' ? (
                                  <ArrowUpRight className="w-3.5 h-3.5 text-rose-500" />
                                ) : meta.icon === 'lock' ? (
                                  <Lock className="w-3.5 h-3.5 text-amber-600" />
                                ) : meta.icon === 'flag' ? (
                                  <Flag className="w-3.5 h-3.5 text-amber-600" />
                                ) : (
                                  <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
                                )}
                              </span>
                              <span className={`text-xs font-bold ${meta.tone}`}>{meta.label}</span>
                            </span>
                            <p className="text-[10px] text-slate-400 mt-0.5 ml-8">{t.note}</p>
                          </td>
                        );
                      // Rail: branded cards show the brand badge and the masked digits, other rails show their name;
                      // the caption carries the authorisation detail.
                      if (key === 'rail') {
                        const r = RAILS[t.rail];
                        return (
                          <td className={T.td} key={key}>
                            <span className="flex items-center gap-2">
                              <span className={`w-[22px] h-[18px] flex items-center justify-center text-[9px] font-extrabold tracking-wide rounded ${r.badge}`}>
                                {r.brand || r.name.charAt(0)}
                              </span>
                              <span className="text-xs font-bold text-slate-800 whitespace-nowrap">
                                {r.brand ? `•••• ${t.last4}` : r.name}
                              </span>
                            </span>
                            <p className="text-[10px] text-slate-400 mt-0.5">{t.detail}</p>
                          </td>
                        );
                      }
                      // Customer avatar monogram reuses the tone seeded with the linked order.
                      if (key === 'customer')
                        return (
                          <td className={T.td} key={key}>
                            <span className="flex items-center gap-2">
                              <span className={`w-7 h-7 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0 ${t.tone}`}>{t.initials}</span>
                              <span className="min-w-0">
                                <span className="block text-xs font-bold text-slate-800 truncate max-w-[150px]">{t.customer}</span>
                                <span className="block text-[10px] text-slate-400 truncate max-w-[150px]">{t.email}</span>
                              </span>
                            </span>
                          </td>
                        );
                      if (key === 'status')
                        return (
                          <td className={T.td} key={key}>
                            <Chip chip={st.chip} dot={st.dot}>
                              {st.label}
                            </Chip>
                          </td>
                        );
                      // Amount: the signed figure itself, so a dispute that the ledger books as a debit prints with
                      // a typographic minus like any other credit flow (the flow icon keeps reading the entry's
                      // direction). LKR is printed as its own suffix and the same figure converts to USD at the
                      // fixed ledger rate.
                      if (key === 'amount') {
                        const debit = t.amount < 0;
                        return (
                          <td className={`${T.tdTrail} font-extrabold ${debit ? 'text-rose-600' : 'text-slate-900'}`} key={key}>
                            {debit ? '−' : ''}
                            {fmtLkr(Math.abs(t.amount)).replace('LKR ', '')}
                            <span className="text-[10px] font-bold text-slate-400 ml-1">LKR</span>
                            <p className="text-[10px] font-semibold text-slate-400">{usdOf(Math.abs(t.amount)).toFixed(2)} USD</p>
                          </td>
                        );
                      }
                      // Fallthrough column (settled): amber while clearing, plus the payout batch id.
                      return (
                        <td className={`${T.tdTrail} text-[11px] ${t.status === 'pending' ? 'text-amber-600 font-bold' : 'text-slate-500'}`} key={key}>
                          {t.settled}
                          <p className="text-[10px] text-slate-400 font-mono">{t.batch}</p>
                        </td>
                      );
                    })}
                    {/* Trailing actions column: the same drawer the transaction hash opens, so every row has two entry points. */}
                    <td className={T.tdTrail}>
                      <button
                        onClick={() => setDetail(t)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-[11px] font-bold text-slate-700 cursor-pointer transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                    </td>
                  </tr>
                );
              })}
              {/* Empty state: colSpan covers the leading checkbox column and the trailing actions column too. */}
              {rows.length === 0 && (
                <EmptyRow colSpan={visible.length + 2} title="No ledger entries match the current filters." hint="Try widening the period or clearing the status pill." onReset={reset} />
              )}
            </tbody>
          </table>
        </div>

        {/* ------------------------------------------------------------------ footer: result count, page size, pager, relay ping, auto-settle toggle */}
        <div className={T.foot}>
          <span className={T.footText}>
            {filtered.length === 0
              ? 'No transactions to display'
              : `Showing ${(safePage - 1) * perPage + 1} – ${Math.min(safePage * perPage, filtered.length)} of ${fmtInt(filtered.length)} ledger ${
                  filtered.length === 1 ? 'transaction' : 'transactions'
                }`}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <PerPage
              value={perPage}
              options={[8, 15, 25, 50]}
              onChange={(n) => {
                setPerPage(n);
                setPage(1);
              }}
            />
            <Pager page={safePage} pages={pages} onChange={setPage} variant="chevrons" />
            <button
              onClick={() => {
                // Deterministic fake latency: 4 + (previous ping * 7) mod 40 ms, so pings wander without randomness.
                const next = 4 + ((snap.relay * 7) % 40);
                setSnap((s) => ({ ...s, relay: next }));
                showToast(`Relay re-pinged · Stripe Webhook healthy in ${next}ms across ${GATEWAYS.length} gateways.`);
              }}
              className="flex items-center gap-1.5 text-[11px] cursor-pointer hover:opacity-80"
              title="Re-ping the gateway relay"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-slate-500">Stripe Webhook Relay:</span>
              <span className="font-bold text-emerald-600">Healthy ({snap.relay}ms)</span>
            </button>
            <button
              onClick={() => {
                // Display-only switch: it flips the label and what the reconcile dialog recommends, nothing auto-settles.
                setSnap((s) => ({ ...s, autoSettle: !s.autoSettle }));
                showToast(snap.autoSettle ? 'Auto-settle paused · batches now require manual release.' : 'Auto-settle active · pending batches release on the 02:00 UTC cycle.');
              }}
              className="flex items-center gap-1.5 text-[11px] cursor-pointer hover:opacity-80"
              title="Toggle automatic settlement"
            >
              <CheckCircle2 className={`w-3.5 h-3.5 ${snap.autoSettle ? 'text-emerald-600' : 'text-slate-400'}`} />
              <span className="text-slate-500">{snap.autoSettle ? 'Auto-settle active' : 'Auto-settle paused'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------------ bulk bar: every action runs on the selected ids across pages */}
      {selected.length > 0 && (
        <BulkBar>
          {fmtInt(selected.length)} {selected.length === 1 ? 'entry' : 'entries'} selected
          <BulkButton
            disabled={releasable.length === 0}
            title={releasable.length === 0 ? blockedBy('settled') : `Release ${fmtInt(releasable.length)} ${releasable.length === 1 ? 'entry' : 'entries'} into the next payout batch`}
            onClick={() => setStatus(selected, 'settled', 'Released to settlement')}
          >
            Capture &amp; Settle
          </BulkButton>
          <BulkButton
            tone="rose"
            disabled={disputable.length === 0}
            title={disputable.length === 0 ? blockedBy('disputed') : `Open an issuer chargeback against ${fmtInt(disputable.length)} ${disputable.length === 1 ? 'entry' : 'entries'}`}
            onClick={() => setStatus(selected, 'disputed', 'Flagged as disputed')}
          >
            Flag Dispute
          </BulkButton>
          {/* Bulk export reuses the same visible-column projection, named by selection size. */}
          <BulkButton onClick={() => exportRows(selectedTxs, 'csv', `aethos-ledger-selection-${selected.length}`)}>Export CSV</BulkButton>
          <BulkButton onClick={() => setSelected([])}>Clear</BulkButton>
        </BulkBar>
      )}

      {/* ------------------------------------------------------------------ drawer and modal mounts: each action reuses the shared handlers, scoped to one row or one scope */}
      {detail && (
        <TxDetail
          tx={detail}
          onClose={() => setDetail(null)}
          showToast={showToast}
          onOpenOrder={() => {
            onOpenOrder(detail.orderId);
          }}
          onSettle={() => setStatus([detail.id], 'settled', 'Released to settlement')}
          onExport={() => exportRows([detail], 'csv', `aethos-${detail.hash}`)}
        />
      )}

      {exportOpen && (
        <ExportModal
          filteredCount={filtered.length}
          selectedCount={selected.length}
          pageCount={rows.length}
          total={txs.length}
          onClose={() => setExportOpen(false)}
          onRun={(scope, format) => {
            // Scope maps to the row sets the dialog just showed counts for; 'filtered' is the default.
            const list = scope === 'selected' ? selectedTxs : scope === 'page' ? rows : scope === 'all' ? txs : filtered;
            // File name carries the ISO date (UTC, date part only) so a close-period export sorts by day.
            exportRows(list, format, `aethos-ledger-${scope}-${new Date().toISOString().slice(0, 10)}`);
            setExportOpen(false);
          }}
        />
      )}

      {reconcileOpen && (
        <ReconcileModal
          exceptions={exceptions}
          autoSettle={snap.autoSettle}
          onClose={() => setReconcileOpen(false)}
          onResolve={resolveExceptions}
          showToast={showToast}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------------------ detail

// Detail drawer for one ledger row: gateway context, money movement, the seeded trace and the webhook relay log.
// It owns no state of its own - every action is a callback into the screen's shared handlers.
function TxDetail({
  tx,
  onClose,
  showToast,
  onOpenOrder,
  onSettle,
  onExport,
}: {
  tx: Tx;
  onClose: () => void;
  showToast: (m: string) => void;
  onOpenOrder: () => void;
  onSettle: () => void;
  onExport: () => void;
}) {
  // Display bundles plus the lazily built trace and webhook log: both are re-derived from the row's gateway id,
  // so reopening the same row always shows the identical conversation.
  const meta = ENTRY_META[tx.kind];
  const st = TX_STATUS[tx.status];
  const trace = traceFor(tx);
  const hooks = webhooksFor(tx);
  // Fee in whole LKR on the magnitude (2.9% + LKR 35), so a refund's fee still reads as a cost, not a credit.
  const fee = feeOf(tx.amount);
  // Whether this movement debits the account, read off the stored amount rather than the flow label, so the
  // figure the drawer prints carries the same sign the table gives it.
  const debit = tx.amount < 0;

  return (
    <Modal title={`Ledger Entry ${tx.hash}`} sub="Immutable gateway conversation, webhook relay log and settlement position for this entry." onClose={onClose}>
      <div className="space-y-5">
        {/* Status chip, entry type and its explanatory blurb. */}
        <div className="flex flex-wrap items-center gap-2">
          <Chip chip={st.chip} dot={st.dot}>
            {st.label}
          </Chip>
          <span className={`text-[11px] font-bold ${meta.tone}`}>{meta.label}</span>
          <span className="text-[11px] text-slate-400">·</span>
          <span className="text-[11px] text-slate-500">{meta.blurb}</span>
        </div>

        {/* Two panels side by side: where the money went through, and how much of it lands. */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 space-y-2.5 text-[11px]">
            <p className={T.microLabel}>Gateway</p>
            <KV label="Rail" value={`${RAILS[tx.rail].name} •••• ${tx.last4}`} />
            {/* Processor name is looked up from the rail's gateway code, falling back to the raw code. */}
            <KV label="Processor" value={GATEWAYS.find((g) => g.code === tx.gateway)?.name ?? tx.gateway} />
            <KV label="Authorisation" value={tx.detail} />
            <KV label="Batch" value={tx.batch} mono />
            <KV label="Settlement" value={tx.settled} />
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 space-y-2.5 text-[11px]">
            <p className={T.microLabel}>Money movement</p>
            {/* Gross is the row's signed movement in LKR and net is that figure less the blended fee; the fee is
                charged on the magnitude, so it reads as a cost on a debit too. The USD line converts the same
                gross the table's USD line converts, so the two views of one row always agree. */}
            <KV label="Gross" value={signedLkr(tx.amount)} tone={debit ? 'text-rose-600' : 'text-slate-900'} />
            <KV label="Gateway fee" value={fmtLkr(fee)} tone="text-slate-500" />
            <KV label="Net to ledger" value={signedLkr(netOf(tx.amount))} />
            <KV label="Gross (USD)" value={`${usdOf(Math.abs(tx.amount)).toFixed(2)} USD`} tone="text-slate-500" />
            <KV label="Linked order" value={tx.orderNum} />
          </div>
        </div>

        <div>
          <p className={T.microLabel}>Customer</p>
          <div className="mt-2 flex items-center gap-3 rounded-xl border border-slate-100 p-3.5">
            <span className={`w-9 h-9 rounded-full text-[11px] font-bold flex items-center justify-center ${tx.tone}`}>{tx.initials}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-bold text-slate-900">{tx.customer}</span>
              <span className="block text-[11px] text-slate-500 truncate">{tx.email}</span>
            </span>
            {/* The drawer's only route back into the Orders screen; the screen closes nothing itself. */}
            <button onClick={onOpenOrder} className="text-[11px] font-bold text-[#094777] hover:underline cursor-pointer whitespace-nowrap">
              Open order detail
            </button>
          </div>
        </div>

        {/* Ledger trace: one dot per event, tinted by the event's tone, with a connector under all but the last. */}
        <div>
          <p className={T.microLabel}>Ledger trace</p>
          <ol className="mt-2.5 space-y-2.5">
            {trace.map((e, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="flex flex-col items-center pt-1">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      e.tone === 'rose' ? 'bg-rose-500' : e.tone === 'amber' ? 'bg-amber-500' : e.tone === 'emerald' ? 'bg-emerald-500' : 'bg-[#094777]'
                    }`}
                  />
                  {i < trace.length - 1 && <span className="w-px flex-1 bg-slate-200 mt-1" />}
                </span>
                <span className="flex-1 pb-1">
                  <span className="flex items-center justify-between gap-3">
                    <span className="text-[11px] font-bold text-slate-800">{e.title}</span>
                    <span className="text-[10px] text-slate-400 font-mono whitespace-nowrap">{e.at}</span>
                  </span>
                  <span className="block text-[11px] text-slate-500 mt-0.5">{e.sub}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>

        {/* Webhook relay log: three delivery attempts, the response coloured by the attempt's ok flag. */}
        <div>
          <p className={T.microLabel}>Webhook relay log</p>
          <div className="mt-2 rounded-xl border border-slate-100 overflow-hidden">
            <table className={T.table}>
              <thead className={T.thead}>
                <tr className={T.headRow}>
                  <th className={T.th}>Event</th>
                  <th className={T.th}>Response</th>
                  <th className={T.th}>Latency</th>
                  <th className={T.thTrail}>Delivered</th>
                </tr>
              </thead>
              <tbody className={T.tbody}>
                {hooks.map((h, i) => (
                  <tr key={i} className={T.row}>
                    <td className={`${T.td} font-mono text-[11px]`}>{h.event}</td>
                    <td className={T.td}>
                      <span className={`text-[11px] font-bold ${h.ok ? 'text-emerald-600' : 'text-rose-600'}`}>{h.code}</span>
                    </td>
                    <td className={T.td}>{h.latency}ms</td>
                    <td className={`${T.tdTrail} font-mono text-[11px] text-slate-500`}>{h.at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <ModalFoot
          note={
            <span className="flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-slate-400" />
              Ledger entries are append-only; corrections post as reversing entries.
            </span>
          }
        >
          {/* Best-effort clipboard write: the sync try/catch only catches an unavailable API, so a rejected
              promise still reports success in the toast. */}
          <button
            onClick={() => {
              try {
                navigator.clipboard?.writeText(tx.hash);
              } catch {
                /* clipboard blocked in this browser context */
              }
              showToast('Transaction ID copied to clipboard.');
            }}
            className={T.ghostBtn}
          >
            <Copy className="w-3.5 h-3.5" />
            Copy ID
          </button>
          {/* Export Row writes this one row as CSV through the screen's visible-column projection. */}
          <button onClick={onExport} className={T.ghostBtn}>
            <Download className="w-3.5 h-3.5" />
            Export Row
          </button>
          {/* Release arms only for a row the gateway can actually pay out; anything else reads as inert at the
              control and says why, rather than pretending to settle a decline. */}
          <button
            onClick={() => {
              onSettle();
              onClose();
            }}
            disabled={!canMove(tx, 'settled')}
            title={canMove(tx, 'settled') ? `Put ${tx.hash} into the ${batchLabel(tx.ts)} payout batch.` : `This entry cannot settle · ${settleBlockReason(tx)}.`}
            className={`${T.solidBtn} disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            <Activity className="w-3.5 h-3.5" />
            Release to Settlement
          </button>
        </ModalFoot>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ export

function ExportModal({
  filteredCount,
  selectedCount,
  pageCount,
  total,
  onClose,
  onRun,
}: {
  filteredCount: number;
  selectedCount: number;
  pageCount: number;
  total: number;
  onClose: () => void;
  onRun: (scope: 'all' | 'filtered' | 'page' | 'selected', format: 'csv' | 'json') => void;
}) {
  // Dialog-local choice of row set and format; it defaults to what the operator is looking at, and the screen
  // only ever sees the final (scope, format) pair handed to onRun.
  const [scope, setScope] = useState<'all' | 'filtered' | 'page' | 'selected'>('filtered');
  const [format, setFormat] = useState<'csv' | 'json'>('csv');
  // Row count per scope, printed on each tile and consulted before generating a file.
  const counts = { all: total, filtered: filteredCount, page: pageCount, selected: selectedCount };

  return (
    <Modal title="Export Ledger" sub="Download the payment ledger for finance close, audit or gateway reconciliation." onClose={onClose} width="max-w-xl">
      <div className="space-y-4">
        <div>
          {/* The four scope tiles map 1:1 to the row sets the screen resolves in onRun. */}
          <p className={T.microLabel}>Rows to include</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(
              [
                ['filtered', 'Current filtered view'],
                ['selected', 'Selected rows only'],
                ['page', 'This page'],
                ['all', 'Entire ledger'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setScope(k)}
                className={`text-left rounded-xl border p-3 cursor-pointer transition-all ${
                  scope === k ? 'border-[#094777] bg-[#094777]/[0.04] ring-2 ring-[#094777]/15' : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <span className="block text-[11px] font-bold text-slate-800">{label}</span>
                <span className="block text-[10px] text-slate-400 mt-0.5">{fmtInt(counts[k])} rows</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          {/* Format picker; the caption is a promise about the amount column, which both writers emit as the
              row's raw signed rupee figure rather than as cents. */}
          <p className={T.microLabel}>Format</p>
          <div className="mt-2 flex items-center gap-2">
            {(['csv', 'json'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFormat(f)}
                className={`px-4 py-2 rounded-lg text-[11px] font-bold cursor-pointer border ${
                  format === f ? 'bg-[#094777] text-white border-[#094777]' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {f.toUpperCase()}
              </button>
            ))}
            <span className="text-[11px] text-slate-400">UTF-8 · LKR minor units unscaled</span>
          </div>
        </div>
        {/* The note restates the two rules both writers follow: the visible column set decides the fields, the
            picked scope decides the rows. */}
        <ModalFoot note={`Columns follow the visible column set (${fmtInt(counts[scope])} rows queued).`}>
          <CancelButton onClick={onClose} />
          {/* An empty scope just dismisses the dialog, so no header-only file is ever downloaded. */}
          <button
            onClick={() => {
              if (counts[scope] === 0) {
                onClose();
                return;
              }
              onRun(scope, format);
            }}
            className={T.solidBtn}
          >
            <Download className="w-3.5 h-3.5" />
            Generate &amp; Download
          </button>
        </ModalFoot>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ reconcile

function ReconcileModal({
  exceptions,
  autoSettle,
  onClose,
  onResolve,
  showToast,
}: {
  exceptions: Tx[];
  autoSettle: boolean;
  onClose: () => void;
  /** Clears the listed exceptions and returns the ids it actually cleared; releasing is not the only way to reconcile. */
  onResolve: (ids: string[]) => string[];
  showToast: (m: string) => void;
}) {
  // Run machine: 'idle' hides the discrepancy panel, 'running' shows the progress caption and 'done' reveals the
  // drift cards. open is the dialog's own list of still-unresolved ids, seeded from the exceptions it mounted with.
  const [phase, setPhase] = useState<'idle' | 'running' | 'done'>('idle');
  const [open, setOpen] = useState(exceptions.map((e) => e.id));
  // The denominator for 'cleared this session': exceptions shrinks live as rows leave the ledger's exception
  // states, so counting against it would under-report anything this dialog released.
  const [total] = useState(exceptions.length);
  // Handle for the fake matching delay, plus a counter that only exists to recompute the batch roll-up after a run.
  const timer = useRef<number | null>(null);
  const [tick, setTick] = useState(0);

  // Drop a pending timer if the dialog unmounts mid-run, so the delayed setState cannot land on a closed modal.
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

  // Payout-batch roll-up: per batch id, what the gateway's payout report shows against what this ledger booked,
  // capped at the first six batches. Both sides are magnitudes because the question is 'did the report carry this
  // movement', not 'what does the account hold'.
  // tick is a dependency the body never reads - it only forces a recompute after a run, and because driftFor() is
  // a digest of the row id, a re-run always reproduces the same totals.
  const batches = useMemo(() => {
    const map = new Map<string, { id: string; reported: number; booked: number; rows: number }>();
    exceptions.forEach((e) => {
      const cur = map.get(e.batch) ?? { id: e.batch, reported: 0, booked: 0, rows: 0 };
      const drift = driftFor(e);
      cur.reported += drift.reported;
      cur.booked += drift.expected;
      cur.rows += 1;
      map.set(e.batch, cur);
    });
    return Array.from(map.values()).slice(0, 6);
  }, [exceptions, tick]);

  // Fake reconciliation: re-entrant calls are ignored while a run is in flight, and 900ms later the panel flips to
  // 'done'. Nothing mutates the ledger here - only the Resolve buttons do.
  const run = () => {
    if (phase === 'running') return;
    setPhase('running');
    showToast('Reconciliation started · comparing gateway payout reports against booked ledger entries.');
    timer.current = window.setTimeout(() => {
      setTick((t) => t + 1);
      setPhase('done');
    }, 900);
  };

  // Exceptions this dialog has not resolved yet. Rows the screen already settled leave the parent's exception list,
  // so they drop out of this projection without any bookkeeping.
  const unresolved = exceptions.filter((e) => open.includes(e.id));

  return (
    <Modal title="Reconcile Gateway Batch" sub="Match processor payout reports to booked ledger entries and clear settlement drift." onClose={onClose}>
      <div className="space-y-4">
        {/* Summary tiles: exception count, the batch roll-up length, and the distinct gateway codes the
            exceptions settle through, counted through a Set of the stored codes. */}
        <div className="grid sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
            <p className={T.microLabel}>Open exceptions</p>
            <p className="text-xl font-extrabold text-slate-900 mt-1">{fmtInt(exceptions.length)}</p>
            <p className="text-[11px] text-slate-500">Failed, disputed or uncleared</p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
            <p className={T.microLabel}>Payout batches</p>
            {/* Reads the capped roll-up above, so a seventh batch is never counted here. */}
            <p className="text-xl font-extrabold text-slate-900 mt-1">{fmtInt(batches.length)}</p>
            <p className="text-[11px] text-slate-500">Across {new Set(exceptions.map((e) => e.gateway)).size} gateways</p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
            <p className={T.microLabel}>Auto-settle</p>
            <p className="text-xl font-extrabold text-slate-900 mt-1">{autoSettle ? 'Active' : 'Paused'}</p>
            <p className="text-[11px] text-slate-500">{autoSettle ? 'Batches release at 02:00 UTC' : 'Manual release required'}</p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-100 overflow-hidden">
          <table className={T.table}>
            <thead className={T.thead}>
              <tr className={T.headRow}>
                <th className={T.th}>Batch</th>
                <th className={T.th}>Entries</th>
                <th className={T.th}>Gateway reported</th>
                <th className={T.thTrail}>Booked</th>
              </tr>
            </thead>
            <tbody className={T.tbody}>
              {/* Booked reads green only when it equals the reported total for the batch. driftFor() reports every
                  row at least 1 LKR short of its booked magnitude, so a batch holding rows is amber by construction. */}
              {batches.map((b) => (
                <tr key={b.id} className={T.row}>
                  <td className={`${T.td} font-mono text-[11px]`}>{b.id}</td>
                  <td className={T.td}>{fmtInt(b.rows)}</td>
                  <td className={T.td}>{fmtLkr(b.reported)}</td>
                  <td className={`${T.tdTrail} font-bold ${b.reported === b.booked ? 'text-emerald-600' : 'text-amber-600'}`}>{fmtLkr(b.booked)}</td>
                </tr>
              ))}
              {batches.length === 0 && <EmptyRow colSpan={4} title="No open exceptions · the ledger is fully reconciled." />}
            </tbody>
          </table>
        </div>

        {/* Discrepancy panel: hidden until a run finishes. Running shows the progress caption, done lists one
            card per still-open exception with its reason and the gap between the two figures. */}
        {phase !== 'idle' && (
          <div>
            <p className={T.microLabel}>Discrepancies{phase === 'running' ? ' · matching…' : ''}</p>
            <div className="mt-2 space-y-2 max-h-56 overflow-y-auto">
              {phase === 'running' && <p className="text-[11px] text-slate-500">Pulling payout reports, hashing transaction references and diffing against booked entries…</p>}
              {phase === 'done' &&
                unresolved.map((e) => {
                  const drift = driftFor(e);
                  const releasable = canMove(e, 'settled');
                  return (
                    <div key={e.id} className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/50 px-3.5 py-2.5">
                      <Ban className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />
                      <span className="flex-1 min-w-0">
                        <span className="block text-[11px] font-bold text-slate-800 truncate">{e.hash}</span>
                        <span className="block text-[10px] text-slate-500">
                          {TX_STATUS[e.status].label} · {drift.reason} · {e.orderNum} · {fmtLkr(drift.expected - drift.reported)} drift
                        </span>
                      </span>
                      {/* One action per exception, named for what it writes: pending money is released into the
                          batch, a hold or a decline is only confirmed. The dialog then clears the ids the screen
                          actually resolved, so its count cannot drift ahead of the ledger. */}
                      <button
                        onClick={() => {
                          const cleared = onResolve([e.id]);
                          setOpen((p) => p.filter((x) => !cleared.includes(x)));
                        }}
                        title={
                          releasable
                            ? `Release ${e.hash} into the ${batchLabel(e.ts)} batch · ${signedLkr(e.amount)} to the payout position.`
                            : `Confirm ${TX_STATUS[e.status].label.toLowerCase()} against the gateway report · ${settleBlockReason(e)}.`
                        }
                        className="text-[11px] font-bold text-[#094777] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        {reconAction(e)}
                      </button>
                    </div>
                  );
                })}
              {phase === 'done' && unresolved.length === 0 && (
                <p className="text-[11px] font-semibold text-emerald-700">Every discrepancy in this batch has been cleared.</p>
              )}
            </div>
          </div>
        )}

        {/* Foot note counts what this session cleared against the exception list the dialog mounted with (a
            released row leaves the ledger's exception states, so the live list would under-count it). */}
        <ModalFoot
          note={
            phase === 'done'
              ? `${fmtInt(total - open.length)} of ${fmtInt(total)} exceptions cleared this session.`
              : 'Reconciliation is read-only until you resolve an exception.'
          }
        >
          <CancelButton onClick={onClose} label={phase === 'idle' ? 'Cancel' : 'Close'} />
          {/* Resolve all is one call for every still-open exception, offered only while the list is non-empty. It
              releases what can settle and confirms the rest, exactly like the per-card action. */}
          {phase === 'done' && unresolved.length > 0 && (
            <button
              onClick={() => {
                const cleared = onResolve(unresolved.map((u) => u.id));
                setOpen((p) => p.filter((x) => !cleared.includes(x)));
              }}
              className={T.outlineBtn}
            >
              Resolve all ({fmtInt(unresolved.length)})
            </button>
          )}
          {/* One button for all three phases: the label and the spinning icon follow the run machine, and a click
              while running is ignored by run(). */}
          <button onClick={run} className={T.solidBtn}>
            <RefreshCw className={`w-3.5 h-3.5 ${phase === 'running' ? 'animate-spin' : ''}`} />
            {phase === 'idle' ? 'Run Reconciliation' : phase === 'running' ? 'Reconciling…' : 'Re-run Reconciliation'}
          </button>
        </ModalFoot>
      </div>
    </Modal>
  );
}
