// Refunds ledger screen of the Aethos admin console, rendered by the Dashboard shell (activeNav === 'Refunds').
// Filterable, paginated table of RMA claims with KPI cards, bulk status moves, detail and export modals.
// "Issue New Refund" swaps this view for the RefundIssue wizard, which commits finished claims back via commitRefund.
// Claims are seeded from refundsData.ts through initialRefunds(); KPI deltas and drafts live in local state - no backend.
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  Landmark,
  Plus,
  RotateCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Ticket,
} from 'lucide-react';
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
  PageHeader,
  Pager,
  PerPage,
  Popover,
  Select,
  T,
  Toggle,
  fmtInt,
} from './ui';
import { HUBS } from './ordersData';
import { RAILS } from './transactionsData';
import { ACTOR } from './operator';
import {
  BASE_TS,
  DUAL_APPROVAL_LKR,
  PILLS,
  REASONS,
  REASON_KEYS,
  REFUND_SNAPSHOT,
  RETURN_WINDOW_DAYS,
  STATUS,
  Refund,
  RefundStatus,
  canTransition,
  destView,
  daysBetween,
  fmtLkr2,
  initialRefunds,
  nextRefundId,
  nextRmaId,
  nextStep,
  relDate,
  timelineFor,
  transitionBlock,
} from './refundsData';
import RefundIssue from './RefundIssue';

// ------------------------------------------------------------------ props, list constants and label helpers

interface Props {
  showToast: (msg: string) => void;
  onOpenOrder: (orderId: string) => void;
}

// Period dropdown values are day counts, except 'all' which disables the cutoff entirely.
const PERIODS: [string, string][] = [
  ['30', 'Last 30 Days'],
  ['7', 'Last 7 Days'],
  ['90', 'Last 90 Days'],
  ['all', 'All Time'],
];

const RAIL_ICON = { card: CreditCard, phone: Smartphone, ticket: Ticket, bank: Landmark };

const EXPORT_COLUMNS: { key: string; label: string }[] = [
  { key: 'id', label: 'Refund ID' },
  { key: 'rma', label: 'RMA' },
  { key: 'order', label: 'Associated Order' },
  { key: 'customer', label: 'Customer' },
  { key: 'reason', label: 'Reason' },
  { key: 'dest', label: 'Destination Rail' },
  { key: 'amount', label: 'Refund Amount (LKR)' },
  { key: 'status', label: 'Status' },
];

const shortName = (name: string) => name.split(' ').slice(0, 2).join(' ');

// Table row label: item count plus the first two product names, each trimmed to two words.
const itemsLabel = (r: Refund) => {
  const n = r.lines.length;
  const names = r.lines.slice(0, 2).map((l) => shortName(l.name)).join(' + ');
  return `${fmtInt(n)} ${n === 1 ? 'item' : 'items'} (${names})`;
};

/** A claim is flagged when it breaks the return window or sits on a charged-back account. */
const isFlagged = (r: Refund) => daysBetween(r.ts, r.orderTs) > RETURN_WINDOW_DAYS || r.chargebacks > 0;

// ------------------------------------------------------------------ state, filters and derived data

export default function Refunds({ showToast, onOpenOrder }: Props) {
  const [refunds, setRefunds] = useState<Refund[]>(() => initialRefunds());
  const [snap, setSnap] = useState({ ...REFUND_SNAPSHOT });
  const [view, setView] = useState<'list' | 'issue'>('list');
  const [q, setQ] = useState('');
  const [rail, setRail] = useState('all');
  const [reason, setReason] = useState('all');
  const [period, setPeriod] = useState('30');
  const [pill, setPill] = useState('all');
  const [hub, setHub] = useState('all');
  const [minAmt, setMinAmt] = useState('');
  const [dualOnly, setDualOnly] = useState(false);
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(7);
  const [detail, setDetail] = useState<Refund | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

  // Newest claim timestamp; the period filter measures its cutoff backward from here, not from now.
  const newest = useMemo(() => refunds.reduce((m, r) => Math.max(m, r.ts), 0), [refunds]);

  // Per-pill claim counts; the pill whose group list spans all four buckets ('All') counts every claim.
  const pillCounts = useMemo(() => {
    const acc: Record<string, number> = {};
    PILLS.forEach((g) => {
      acc[g.key] = g.groups.length === 4 ? refunds.length : refunds.filter((r) => g.groups.includes(STATUS[r.status].group)).length;
    });
    return acc;
  }, [refunds]);

  // Single pass over the ledger applying every active filter. Period cutoff is measured backward from
  // the newest claim's ts (N days * 86400000 ms); 'all' drops the cutoff to 0. Dual-approval claims are
  // those strictly over DUAL_APPROVAL_LKR, and the free-text needle spans id, RMA, order, name and email.
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const cutoff = period === 'all' ? 0 : newest - Number(period) * 86400000;
    const group = PILLS.find((g) => g.key === pill)?.groups ?? [];
    const floor = Number(minAmt) || 0;
    return refunds.filter((r) => {
      if (!group.includes(STATUS[r.status].group)) return false;
      if (r.ts < cutoff) return false;
      if (rail !== 'all' && r.rail !== rail) return false;
      if (reason !== 'all' && r.reason !== reason) return false;
      if (hub !== 'all' && r.hub !== hub) return false;
      if (floor && r.total < floor) return false;
      if (dualOnly && r.total <= DUAL_APPROVAL_LKR) return false;
      if (flaggedOnly && !isFlagged(r)) return false;
      if (needle) {
        const hay = `${r.id} ${r.rma} ${r.orderNum} ${r.customer} ${r.email}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [refunds, q, rail, reason, period, pill, hub, minAmt, dualOnly, flaggedOnly, newest]);

  // Clamp the stored page into range so shrinking the filter set never leaves a blank out-of-bounds page.
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, pages);
  const rows = filtered.slice((safePage - 1) * perPage, safePage * perPage);
  const allOnPage = rows.length > 0 && rows.every((r) => selected.includes(r.id));
  const selectedRefunds = refunds.filter((r) => selected.includes(r.id));
  const extraCount = (hub !== 'all' ? 1 : 0) + (minAmt ? 1 : 0) + (dualOnly ? 1 : 0) + (flaggedOnly ? 1 : 0);

  const reset = () => {
    setQ('');
    setRail('all');
    setReason('all');
    setPeriod('30');
    setPill('all');
    setHub('all');
    setMinAmt('');
    setDualOnly(false);
    setFlaggedOnly(false);
    setPage(1);
  };

  const toggle = (id: string) => setSelected((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  // Bulk and detail status moves share one write path, gated by the lifecycle table the Issue wizard follows: a
  // claim only moves along a legal step, and only the rows that actually moved are rewritten, signed and counted.
  const setStatus = (ids: string[], status: RefundStatus, verb: string) => {
    const targets = refunds.filter((r) => ids.includes(r.id));
    const moved = targets.filter((r) => canTransition(r.status, status));
    if (moved.length === 0) {
      // The refusal quotes the table's own reason for the first row, so a blocked jump explains itself.
      const first = targets[0];
      showToast(`Nothing to ${verb.toLowerCase()} · ${first ? transitionBlock(first, status) : 'no claim is selected.'}`);
      return;
    }
    // Only a settlement moves money: the credit reaches the ledger when the gateway clears it, not when it is approved.
    const released = status === 'settled' ? moved.reduce((s, r) => s + r.total, 0) : 0;
    const movedIds = new Set(moved.map((r) => r.id));
    // The claim keeps the stamp and the raiser it was opened with; this action is recorded as an audit line on the
    // case note, signed with the session's clearance and dated to the console's clock.
    const stamp = relDate(BASE_TS);
    setRefunds((list) =>
      list.map((r) => (movedIds.has(r.id) ? { ...r, status, note: `${verb} by ${ACTOR} · ${stamp} · ${r.note}` } : r))
    );
    setSnap((s) => ({ ...s, refunded: s.refunded + released }));
    setSelected([]);
    setDetail(null);
    const skipped = targets.length - moved.length;
    showToast(
      `${verb} · ${fmtInt(moved.length)} ${moved.length === 1 ? 'claim' : 'claims'} updated` +
        (skipped > 0 ? ` · ${fmtInt(skipped)} ${skipped === 1 ? 'claim has' : 'claims have'} no legal step to ${STATUS[status].label}` : '') +
        (released ? ` · ${fmtLkr2(released)} released to the ledger.` : '.')
    );
  };

  // Same table, read across the whole selection (which spans pages), so each bulk control arms only when at
  // least one selected claim can actually take that step.
  const movableTo = (status: RefundStatus) => selectedRefunds.filter((r) => canTransition(r.status, status));
  const bulkTitle = (status: RefundStatus, doing: string) => {
    const movable = movableTo(status).length;
    if (movable > 0) {
      // Spell out the split whenever a selection straddles the table, so the operator can see the click will not
      // touch the odd claim out before committing it.
      const skipped = selectedRefunds.length - movable;
      return `${doing} ${fmtInt(movable)} ${movable === 1 ? 'claim' : 'claims'}` +
        (skipped > 0 ? ` · ${fmtInt(skipped)} ${skipped === 1 ? 'claim has' : 'claims have'} no legal step to ${STATUS[status].label}` : '');
    }
    const blocked = transitionBlock(selectedRefunds[0], status);
    const rest = selectedRefunds.length - 1;
    return `${blocked}${rest > 0 ? ` (and ${fmtInt(rest)} more ${rest === 1 ? 'claim' : 'claims'})` : ''}`;
  };

  // Blob + object-URL download helper used by both the row export and the ledger export modal.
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

  // Serializes the given claims to CSV/JSON using EXPORT_COLUMNS. The amount cell writes the raw
  // LKR figure (unscaled); every CSV field is quoted and inner quotes are doubled for safe parsing.
  const exportRows = (list: Refund[], format: 'csv' | 'json', name: string) => {
    if (list.length === 0) {
      showToast('Nothing to export · the current selection is empty.');
      return;
    }
    const cell = (r: Refund, key: string) =>
      key === 'id'
        ? r.id
        : key === 'rma'
        ? r.rma
        : key === 'order'
        ? r.orderNum
        : key === 'customer'
        ? `${r.customer} <${r.email}>`
        : key === 'reason'
        ? REASONS[r.reason].label
        : key === 'dest'
        ? destView(r).label
        : key === 'amount'
        ? String(r.total)
        : STATUS[r.status].label;
    if (format === 'json') {
      download(
        JSON.stringify(list.map((r) => Object.fromEntries(EXPORT_COLUMNS.map((c) => [c.key, cell(r, c.key)]))), null, 2),
        `${name}.json`,
        'application/json'
      );
    } else {
      const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
      const head = EXPORT_COLUMNS.map((c) => esc(c.label)).join(',');
      download(
        [head, ...list.map((r) => EXPORT_COLUMNS.map((c) => esc(cell(r, c.key))).join(','))].join('\n'),
        `${name}.csv`,
        'text/csv;charset=utf-8'
      );
    }
    showToast(`Exported ${fmtInt(list.length)} refund ${list.length === 1 ? 'record' : 'records'} as ${format.toUpperCase()}.`);
  };

  // Wizard hand-off. A draft is prepended untouched; an issued claim splits its lines into salvaged vs written-off
  // SKUs by the 'Write Off' restock text but moves no money: the wizard commits as 'pending' or 'processing', and the
  // credit only reaches the month's refunded total when Approve & Release settles it - same rule the bulk bar obeys.
  const commitRefund = (refund: Refund, kind: 'draft' | 'issue') => {
    setRefunds((list) => [refund, ...list]);
    setSelected([]);
    setPill('all');
    setPage(1);
    setView('list');
    if (kind === 'draft') {
      showToast(`${refund.id} saved as a draft against ${refund.orderNum} · ${fmtLkr2(refund.total)} not yet committed.`);
      return;
    }
    const salvaged = refund.lines.filter((l) => !/Write Off/.test(l.restock)).length;
    setSnap((s) => ({
      ...s,
      restockedSkus: s.restockedSkus + salvaged,
      writtenOff: s.writtenOff + (refund.lines.length - salvaged),
    }));
    showToast(
      `${refund.id} authorised · ${fmtLkr2(refund.total)} queued to ${destView(refund).label}${
        refund.status === 'pending' ? ' pending Super Admin clearance.' : '.'
      }`
    );
  };

  // The wizard replaces the whole list screen; it receives fresh next ids computed from current rows.
  if (view === 'issue') {
    return (
      <RefundIssue
        showToast={showToast}
        nextId={nextRefundId(refunds)}
        nextRma={nextRmaId(refunds)}
        onCancel={() => setView('list')}
        onCommit={commitRefund}
      />
    );
  }

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Refunds"
        sub="Manage RMA customer returns, order cancellations, partial reversals, and cryptographic ledger settlements across multi-rail payment gateways."
        actions={
          <>
            <button onClick={() => setExportOpen(true)} className={T.outlineBtn}>
              <Download className="w-3.5 h-3.5" />
              Export Ledger
            </button>
            <button onClick={() => setView('issue')} className={T.solidBtn}>
              <Plus className="w-3.5 h-3.5" />
              Issue New Refund
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Kpi
          label="TOTAL REFUNDED (MTD)"
          unit="LKR"
          value={fmtInt(snap.refunded)}
          trend={{ dir: 'up', text: '+12.4%' }}
          sub="vs last month"
          spark={[36, 44, 38, 52, 47, 61, 55, 72]}
        />
        <Kpi
          label="PENDING REVIEW"
          value={`${fmtInt(pillCounts.pending)} Requests`}
          trend={{ dir: 'up', text: '+8.9%' }}
          sub="Compared to Last Quarter"
          bar={{ tone: 'rose', pct: 52 }}
        />
        <Kpi
          label="RESTOCKED TO STOCK"
          prefix="Rate"
          value={`${snap.rate}%`}
          sub={`${fmtInt(snap.restockedSkus)} SKUs salvaged · ${fmtInt(snap.writtenOff)} Written Off`}
          dot="bg-emerald-500"
        />
        <Kpi
          label="DISPUTE / RADAR RISK"
          prefix="(Very Low)"
          value={`${snap.radar}%`}
          sub={`${fmtInt(snap.chargebacks)} Active Chargebacks · Stripe Radar Active`}
        />
      </div>

      <div className={T.pad}>
        <div className="flex flex-wrap items-center gap-2">
          {PILLS.map((g) => (
            <button
              key={g.key}
              onClick={() => {
                setPill(g.key);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-full text-[11px] font-bold cursor-pointer transition-colors flex items-center gap-1.5 ${
                pill === g.key ? 'bg-white border border-slate-200 shadow-xs text-slate-900' : 'text-slate-500 hover:text-slate-800'
              } ${g.key === 'rejected' ? 'text-rose-600' : ''}`}
            >
              {g.label}
              <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-md ${pill === g.key ? 'bg-slate-100 text-slate-700' : 'bg-slate-100/70 text-slate-500'}`}>
                {fmtInt(pillCounts[g.key])}
              </span>
            </button>
          ))}
        </div>

        <div className="mt-3 flex items-center gap-2 text-[11px] text-slate-600">
          <span className="w-5 h-5 rounded-md bg-[#094777]/10 text-[#094777] flex items-center justify-center">
            <ShieldCheck className="w-3.5 h-3.5" />
          </span>
          <span className="font-bold">Gateway Reconciled:</span>
          <span>{snap.reconciled}%</span>
          <span className="text-slate-300">|</span>
          <span className="text-slate-500">
            {fmtInt(refunds.length)} open + closed claims · relay healthy in <span className="font-bold text-emerald-600">{snap.relay}ms</span>
          </span>
        </div>

        <div className="mt-3 flex flex-col xl:flex-row xl:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search by RMA ID, Order #, Customer name"
              className={T.input}
            />
          </div>
          <Select
            value={rail}
            onChange={(v) => {
              setRail(v);
              setPage(1);
            }}
          >
            <option value="all">Gateway Rail (All)</option>
            {Object.entries(RAILS).map(([k, r]) => (
              <option key={k} value={k}>
                {r.name}
              </option>
            ))}
          </Select>
          <Select
            value={reason}
            onChange={(v) => {
              setReason(v);
              setPage(1);
            }}
          >
            <option value="all">Reason (All Types)</option>
            {REASON_KEYS.map((k) => (
              <option key={k} value={k}>
                {REASONS[k].label}
              </option>
            ))}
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
          <div className="flex items-center gap-2">
            <Popover
              open={showFilters}
              onToggle={() => setShowFilters((v) => !v)}
              title="More filters"
              width="w-72"
              button={
                <>
                  <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                  More Filters{extraCount > 0 ? ` (${extraCount})` : ''}
                </>
              }
            >
              <span className={T.microLabel}>Fulfillment hub</span>
              <select
                value={hub}
                onChange={(e) => {
                  setHub(e.target.value);
                  setPage(1);
                }}
                className={`${T.select} w-full`}
              >
                <option value="all">All hubs</option>
                {HUBS.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
              <span className={T.microLabel}>Minimum refund amount (LKR)</span>
              <input
                value={minAmt}
                onChange={(e) => {
                  setMinAmt(e.target.value.replace(/[^0-9]/g, ''));
                  setPage(1);
                }}
                inputMode="numeric"
                placeholder="50000"
                className={`${T.select} w-full`}
              />
              <Toggle
                label={`Only dual-approval claims (over ${fmtLkr2(DUAL_APPROVAL_LKR)})`}
                on={dualOnly}
                onChange={() => {
                  setDualOnly((v) => !v);
                  setPage(1);
                }}
              />
              <Toggle
                label="Only flagged claims"
                hint="Outside the return window or on a charged-back account"
                on={flaggedOnly}
                onChange={() => {
                  setFlaggedOnly((v) => !v);
                  setPage(1);
                }}
              />
              {extraCount > 0 && (
                <button
                  onClick={() => {
                    setHub('all');
                    setMinAmt('');
                    setDualOnly(false);
                    setFlaggedOnly(false);
                    setPage(1);
                  }}
                  className="w-full py-1.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                >
                  Clear extra filters
                </button>
              )}
            </Popover>
            <button
              onClick={() => {
                // Deterministic fake relay latency: derive a 4-33ms reading from the current value's hash.
                const next = 4 + ((snap.relay * 7) % 30);
                setSnap((s) => ({ ...s, relay: next }));
                showToast(`RMA webhooks re-pinged · relay healthy in ${next}ms across ${HUBS.length} hubs.`);
              }}
              title="Re-ping the RMA webhook relay"
              className="p-2.5 bg-white border border-slate-200 rounded-xl text-slate-500 hover:bg-slate-50 hover:text-[#094777] cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className={T.card}>
        <div className={T.scroll}>
          <table className={`${T.table} min-w-[1280px]`}>
            <thead className={T.thead}>
              <tr className={T.headRow}>
                <th className={T.thLead}>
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
                <th className={T.th}>Refund ID &amp; RMA</th>
                <th className={T.th}>Associated Order</th>
                <th className={T.th}>Customer</th>
                <th className={T.th}>Items &amp; Reason</th>
                <th className={T.th}>Destination Rail</th>
                <th className={`${T.th} text-right`}>Refund Amount</th>
                <th className={T.th}>Status</th>
                <th className={T.thTrail}>Actions</th>
              </tr>
            </thead>
            <tbody className={T.tbody}>
              {rows.map((r) => {
                const st = STATUS[r.status];
                const dv = destView(r);
                const Icon = RAIL_ICON[dv.icon as keyof typeof RAIL_ICON] ?? CreditCard;
                const on = selected.includes(r.id);
                const flagged = isFlagged(r);
                return (
                  <tr key={r.id} className={`${T.row} ${on ? T.rowOn : ''}`}>
                    <td className={T.tdLead}>
                      <CheckRow on={on} onClick={() => toggle(r.id)} />
                    </td>
                    <td className={T.td}>
                      <span className="flex items-center gap-1.5">
                        <button onClick={() => setDetail(r)} className="text-xs font-bold text-[#094777] hover:underline cursor-pointer">
                          {r.id}
                        </button>
                        {r.status === 'pending' && <span className="w-1.5 h-1.5 rounded-full bg-rose-500" title="Awaiting review" />}
                      </span>
                      <p className="text-[10px] text-slate-400 mt-0.5 whitespace-nowrap">{r.rma}</p>
                    </td>
                    <td className={T.td}>
                      <button
                        onClick={() => onOpenOrder(r.orderId)}
                        className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#094777] hover:underline cursor-pointer"
                        title={`Open ${r.orderNum} in Orders`}
                      >
                        {r.orderNum}
                        <ExternalLink className="w-3 h-3 text-slate-400" />
                      </button>
                      <p className="text-[10px] text-slate-400 mt-0.5 whitespace-nowrap">{r.date}</p>
                    </td>
                    <td className={T.td}>
                      <span className="flex items-center gap-2">
                        <span className={`w-7 h-7 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0 ${r.tone}`}>{r.initials}</span>
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5">
                            <span className="block text-xs font-bold text-slate-800 truncate max-w-[140px]">{r.customer}</span>
                            {r.tier && <span className="text-[9px] font-extrabold text-[#094777] bg-[#094777]/10 rounded px-1 py-0.5 shrink-0">{r.tier}</span>}
                          </span>
                          <span className="block text-[10px] text-slate-400 truncate max-w-[150px]">{r.email}</span>
                        </span>
                      </span>
                    </td>
                    <td className={T.td}>
                      <p className="text-[11px] font-semibold text-slate-700 whitespace-nowrap">{itemsLabel(r)}</p>
                      <span className="flex items-center gap-2 mt-1">
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${REASONS[r.reason].chip}`}>{REASONS[r.reason].label}</span>
                        <span className={`text-[10px] ${r.evidenceTone}`}>{r.evidence}</span>
                      </span>
                    </td>
                    <td className={T.td}>
                      <span className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                          <Icon className="w-3.5 h-3.5 text-slate-600" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[11px] font-bold text-slate-800 whitespace-nowrap">{dv.label}</span>
                          <span className="block text-[10px] text-slate-400 whitespace-nowrap">{dv.sub}</span>
                        </span>
                      </span>
                    </td>
                    <td className={`${T.tdTrail} font-extrabold text-slate-900`}>
                      {fmtLkr2(r.total)}
                      <p className="text-[10px] font-semibold text-slate-400">
                        {r.creditBonus > 0 ? `+ ${fmtLkr2(r.creditBonus)} credit bonus` : `incl. ${fmtLkr2(r.tax)} VAT`}
                      </p>
                    </td>
                    <td className={T.td}>
                      <Chip chip={st.chip} dot={st.dot}>
                        {st.label}
                      </Chip>
                      {flagged && (
                        <p className="mt-1 flex items-center gap-1 text-[10px] font-bold text-amber-600">
                          <AlertTriangle className="w-3 h-3" />
                          Policy flag
                        </p>
                      )}
                    </td>
                    <td className={T.tdTrail}>
                      <button
                        onClick={() => setDetail(r)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-[11px] font-bold text-slate-700 cursor-pointer transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <EmptyRow
                  colSpan={9}
                  title="No refund claims match the current filters."
                  hint="Widen the period, clear the hub filter, or reset everything."
                  onReset={reset}
                />
              )}
            </tbody>
          </table>
        </div>

        <div className={T.foot}>
          <span className={T.footText}>
            {filtered.length === 0
              ? 'No refund records to display'
              : `Showing ${(safePage - 1) * perPage + 1} – ${Math.min(safePage * perPage, filtered.length)} of ${fmtInt(filtered.length)} refund records`}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <PerPage
              value={perPage}
              options={[7, 15, 25, 50]}
              onChange={(n) => {
                setPerPage(n);
                setPage(1);
              }}
            />
            <Pager page={safePage} pages={pages} onChange={setPage} variant="chevrons" />
          </div>
        </div>
      </div>

      {selected.length > 0 && (
        <BulkBar>
          {fmtInt(selected.length)} {selected.length === 1 ? 'claim' : 'claims'} selected
          <BulkButton
            disabled={movableTo('settled').length === 0}
            title={bulkTitle('settled', 'Release')}
            onClick={() => setStatus(selected, 'settled', 'Approved & released')}
          >
            Approve &amp; Release
          </BulkButton>
          <BulkButton
            disabled={movableTo('processing').length === 0}
            title={bulkTitle('processing', 'Move')}
            onClick={() => setStatus(selected, 'processing', 'Moved to in-flight')}
          >
            Mark In Flight
          </BulkButton>
          <BulkButton
            tone="rose"
            disabled={movableTo('rejected').length === 0}
            title={bulkTitle('rejected', 'Reject')}
            onClick={() => setStatus(selected, 'rejected', 'Rejected')}
          >
            Reject
          </BulkButton>
          <BulkButton onClick={() => exportRows(selectedRefunds, 'csv', `aethos-refunds-selection-${selected.length}`)}>Export CSV</BulkButton>
          <BulkButton onClick={() => setSelected([])}>Clear</BulkButton>
        </BulkBar>
      )}

      {detail && (
        <RefundDetail
          refund={detail}
          onClose={() => setDetail(null)}
          showToast={showToast}
          onOpenOrder={() => onOpenOrder(detail.orderId)}
          onAdvance={(status) => setStatus([detail.id], status, status === 'settled' ? 'Approved & released' : 'Moved to in-flight')}
          onReject={() => setStatus([detail.id], 'rejected', 'Rejected')}
          onExport={() => exportRows([detail], 'csv', `aethos-${detail.id.replace('#', '')}`)}
        />
      )}

      {exportOpen && (
        <ExportModal
          filteredCount={filtered.length}
          selectedCount={selected.length}
          pageCount={rows.length}
          total={refunds.length}
          onClose={() => setExportOpen(false)}
          onRun={(scope, format) => {
            const list = scope === 'selected' ? selectedRefunds : scope === 'page' ? rows : scope === 'all' ? refunds : filtered;
            exportRows(list, format, `aethos-refunds-${scope}-${new Date().toISOString().slice(0, 10)}`);
            setExportOpen(false);
          }}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------------------ detail

function RefundDetail({
  refund,
  onClose,
  showToast,
  onOpenOrder,
  onAdvance,
  onReject,
  onExport,
}: {
  refund: Refund;
  onClose: () => void;
  showToast: (m: string) => void;
  onOpenOrder: () => void;
  /** Moves the claim to a status the transition table allows from where it stands. */
  onAdvance: (status: RefundStatus) => void;
  onReject: () => void;
  onExport: () => void;
}) {
  const st = STATUS[refund.status];
  const dv = destView(refund);
  const timeline = timelineFor(refund);
  // Elapsed days from the order's capture date to when the claim was raised; drives the window bar.
  const days = daysBetween(refund.ts, refund.orderTs);
  // The primary button is the claim's own next legal step, not a fixed 'settle' jump, and Reject obeys the
  // same table - both read their disabled reason from it rather than inventing one here.
  const next = nextStep(refund);
  const canReject = canTransition(refund.status, 'rejected');

  return (
    <Modal title={`Refund ${refund.id}`} sub={`${refund.rma} raised against ${refund.orderNum} · immutable RMA ledger record.`} onClose={onClose}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Chip chip={st.chip} dot={st.dot}>
            {st.label}
          </Chip>
          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${REASONS[refund.reason].chip}`}>{REASONS[refund.reason].label}</span>
          <span className="text-[11px] text-slate-500">{refund.evidence}</span>
          {refund.tier && <span className="text-[10px] font-extrabold text-[#094777] bg-[#094777]/10 rounded px-1.5 py-0.5">{refund.tier}</span>}
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 space-y-2.5 text-[11px]">
            <p className={T.microLabel}>Claim</p>
            <KV label="Refund ID" value={refund.id} mono />
            <KV label="RMA" value={refund.rma} mono />
            <KV label="Raised" value={refund.date} />
            <KV label="Return window" value={`${days} of ${RETURN_WINDOW_DAYS} days`} tone={days > RETURN_WINDOW_DAYS ? 'text-rose-600' : 'text-emerald-700'} />
            <KV label="Fulfillment hub" value={refund.hub} />
            <KV label="Operator" value={refund.operator} />
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 space-y-2.5 text-[11px]">
            <p className={T.microLabel}>Settlement</p>
            <KV label="Captured on order" value={fmtLkr2(refund.captured)} />
            <KV label="Items subtotal" value={fmtLkr2(refund.subtotal)} />
            <KV label="Pro-rated VAT" value={`+ ${fmtLkr2(refund.tax)}`} />
            <KV label="Shipping refunded" value={refund.shipping ? `+ ${fmtLkr2(refund.shipping)}` : 'Excluded'} />
            {refund.discount > 0 && <KV label="Basket coupon" value={`− ${fmtLkr2(refund.discount)}`} tone="text-rose-600" />}
            <KV label="Handling fee" value={refund.handling ? `− ${fmtLkr2(refund.handling)}` : 'Waived'} tone={refund.handling ? 'text-rose-600' : 'text-slate-500'} />
            {refund.creditBonus > 0 && <KV label="Credit bonus" value={`+ ${fmtLkr2(refund.creditBonus)}`} tone="text-[#094777]" />}
            <KV label="Total credit" value={fmtLkr2(refund.total)} tone="text-slate-900" />
          </div>
        </div>

        <div>
          <p className={T.microLabel}>Destination rail</p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-3.5">
            <span className="flex items-center gap-2.5">
              <span className={`w-7 h-6 rounded flex items-center justify-center text-[9px] font-extrabold ${dv.badge}`}>{dv.label.charAt(0)}</span>
              <span>
                <span className="block text-xs font-bold text-slate-900">{dv.label}</span>
                <span className="block text-[11px] text-slate-500">
                  {dv.sub} · auth {refund.authCode}
                </span>
              </span>
            </span>
            <span className="text-[11px] font-bold text-slate-500">
              Radar risk <span className="text-emerald-600">{refund.risk}%</span> · {refund.chargebacks} active{' '}
              {refund.chargebacks === 1 ? 'chargeback' : 'chargebacks'}
            </span>
          </div>
        </div>

        <div>
          <p className={T.microLabel}>Returned lines</p>
          <div className="mt-2 rounded-xl border border-slate-100 overflow-hidden">
            <div className={T.scroll}>
              <table className={`${T.table} min-w-[520px]`}>
                <thead className={T.thead}>
                  <tr className={T.headRow}>
                    <th className={T.th}>Item</th>
                    <th className={T.th}>Qty</th>
                    <th className={T.th}>Reason</th>
                    <th className={T.th}>Restock</th>
                    <th className={T.thTrail}>Value</th>
                  </tr>
                </thead>
                <tbody className={T.tbody}>
                  {refund.lines.map((l, i) => (
                    <tr key={`${l.sku}-${i}`} className={T.row}>
                      <td className={T.td}>
                        <p className="text-[11px] font-bold text-slate-800">{l.name}</p>
                        <p className="text-[10px] text-slate-400">
                          {l.variant} • {l.sku}
                        </p>
                      </td>
                      <td className={T.td}>{l.qty}</td>
                      <td className={T.td}>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${REASONS[l.reason].chip}`}>{REASONS[l.reason].label}</span>
                      </td>
                      <td className={T.td}>
                        <p className="text-[11px] text-slate-600">{l.restock}</p>
                        <p className="text-[10px] text-slate-400">{l.bin}</p>
                      </td>
                      <td className={`${T.tdTrail} font-bold text-slate-900`}>{fmtLkr2(l.unit * l.qty)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div>
          <p className={T.microLabel}>RMA activity</p>
          <ol className="mt-2.5 space-y-2.5">
            {timeline.map((e, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="flex flex-col items-center pt-1">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      e.tone === 'rose' ? 'bg-rose-500' : e.tone === 'amber' ? 'bg-amber-500' : e.tone === 'emerald' ? 'bg-emerald-500' : 'bg-[#094777]'
                    }`}
                  />
                  {i < timeline.length - 1 && <span className="w-px flex-1 bg-slate-200 mt-1" />}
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

        <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
          <p className={T.microLabel}>Internal operational note</p>
          <p className="text-[11px] text-slate-600 mt-1">{refund.note}</p>
        </div>

        <ModalFoot
          note={
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
              Settlements are append-only; reversing a credit posts a new signed entry.
            </span>
          }
        >
          <button
            onClick={() => {
              try {
                navigator.clipboard?.writeText(refund.rma);
              } catch {
                /* clipboard blocked in this browser context */
              }
              showToast('RMA code copied to clipboard.');
            }}
            className={T.ghostBtn}
          >
            Copy RMA
          </button>
          <button onClick={onExport} className={T.ghostBtn}>
            <Download className="w-3.5 h-3.5" />
            Export Row
          </button>
          <button onClick={onOpenOrder} className={T.ghostBtn}>
            <ExternalLink className="w-3.5 h-3.5" />
            Open Order
          </button>
          <button
            onClick={() => onReject()}
            disabled={!canReject}
            title={canReject ? `Reject ${refund.id} and notify the customer.` : transitionBlock(refund, 'rejected')}
            className={`${T.outlineBtn} disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            <Ban className="w-3.5 h-3.5" />
            Reject
          </button>
          <button
            onClick={() => next && onAdvance(next.status)}
            disabled={next === null}
            title={next ? `${next.label}: ${STATUS[next.status].label} is the next step from ${st.label}.` : transitionBlock(refund, 'settled')}
            className={`${T.solidBtn} disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {next ? next.label : st.label}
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
  const [scope, setScope] = useState<'all' | 'filtered' | 'page' | 'selected'>('filtered');
  const [format, setFormat] = useState<'csv' | 'json'>('csv');
  const counts = { all: total, filtered: filteredCount, page: pageCount, selected: selectedCount };

  return (
    <Modal title="Export Refund Ledger" sub="Download the RMA settlement ledger for finance close, audit or gateway reconciliation." onClose={onClose} width="max-w-xl">
      <div className="space-y-4">
        <div>
          <p className={T.microLabel}>Rows to include</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(
              [
                ['filtered', 'Current filtered view'],
                ['selected', 'Selected claims only'],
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
        <ModalFoot note={`Columns follow the ledger view (${fmtInt(counts[scope])} rows queued).`}>
          <CancelButton onClick={onClose} />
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
