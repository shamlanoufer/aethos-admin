// Orders & Fulfillment screen of the Aethos admin console, rendered by the Dashboard shell
// (activeNav === 'Orders'). Shows a filterable, paginated order table with a KPI row and bulk
// status transitions; selecting a row (or a deep link from the Transactions ledger) swaps in the
// OrderDetail child view. Orders are mocked from ordersData.ts via initialOrders() + local state.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  Ban,
  Check,
  ChevronDown,
  Clock,
  Copy,
  CreditCard,
  Eye,
  FileText,
  Globe,
  Info,
  Lock,
  MapPin,
  Package,
  Phone,
  Printer,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import {
  ALLOWED_TRANSITIONS,
  AuditEvent,
  CARRIERS,
  DISALLOWED_HINTS,
  Order,
  OrderStatus,
  PAYMENT_META,
  PILL_GROUPS,
  PaymentStatus,
  STATUS_META,
  TARGET_META,
  TODAY_SNAPSHOT,
  AWAITING,
  DELIVERY_STEPS,
  ROUTE,
  canTransition,
  fmtInt,
  fmtLkr,
  fmtUsd,
  initialOrders,
  orderTotal,
  stepIndexFor,
  utcStamp,
} from './ordersData';
import { BulkBar, BulkButton, CheckRow, EmptyRow, Modal, PageHeader, Pager, PerPage, T } from './ui';
import { useCrumbs } from './Crumbs';
import { ACTOR, OPERATOR } from './operator';

// ------------------------------------------------------------------ component contract and list constants

interface Props {
  showToast: (msg: string) => void;
  /** Order id handed over by the Transactions ledger to open straight into detail. */
  focusOrderId?: string | null;
  onFocusHandled?: () => void;
}

const PER_PAGE_OPTIONS = [7, 15, 25, 50];
// Fixed LKR -> USD ledger rate; totals are stored in LKR but surfaced in USD at 300:1.
const FX = 300;
const usdOf = (lkr: number) => lkr / FX;
// Resolve a carrier record by code, defaulting to the first (DHL) when unknown.
const carrierOf = (code: string) => CARRIERS.find((c) => c.code === code) ?? CARRIERS[0];

/** Payload a status transition commits: the target status plus optional dispatch/restock context. */
export interface TransitionPayload {
  to: OrderStatus;
  carrier?: string;
  tracking?: string;
  note: string;
  restock: boolean;
  notify: boolean;
}

// ------------------------------------------------------------------ orders list screen (state, filters, bulk actions)

export default function Orders({ showToast, focusOrderId, onFocusHandled }: Props) {
  const [orders, setOrders] = useState<Order[]>(() => initialOrders());
  const [today, setToday] = useState(TODAY_SNAPSHOT);

  // Filter, sort, selection and pagination state for the list.
  const [q, setQ] = useState('');
  const [fFulfillment, setFFulfillment] = useState<'all' | OrderStatus>('all');
  const [fPayment, setFPayment] = useState<'all' | PaymentStatus>('all');
  const [period, setPeriod] = useState('all');
  const [pill, setPill] = useState('all');
  const [sort, setSort] = useState('recent');
  const [selected, setSelected] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(7);

  // Transient modal targets: order ids mid-transition, the open detail id, and the order being refunded.
  const [statusFor, setStatusFor] = useState<string[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [refundFor, setRefundFor] = useState<Order | null>(null);

  // Deep-link handoff: an order id passed in by the Transactions ledger opens that order's detail directly.
  useEffect(() => {
    if (!focusOrderId) return;
    if (orders.some((o) => o.id === focusOrderId)) setOpenId(focusOrderId);
    onFocusHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusOrderId]);

  // ------------------------------------------------------------------ derived rows: filters, sort and pagination

  // Latest order ts acts as the 'now' reference, so the period filter is relative to the data (not the wall clock).
  const newest = useMemo(() => orders.reduce((m, o) => Math.max(m, o.ts), 0), [orders]);

  const pillCounts = useMemo(() => {
    const acc: Record<string, number> = {};
    PILL_GROUPS.forEach((g) => {
      acc[g.key] = orders.filter((o) => g.statuses.includes(o.status)).length;
    });
    return acc;
  }, [orders]);

  // Combined predicate: search matches order number, customer, email or any line SKU/name; pill, status,
  // payment and relative period further narrow it. The result is then sorted per the sort selector.
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const days = period === 'all' ? Infinity : Number(period);
    const group = PILL_GROUPS.find((g) => g.key === pill);
    const rows = orders.filter((o) => {
      if (group && !group.statuses.includes(o.status)) return false;
      if (fFulfillment !== 'all' && o.status !== fFulfillment) return false;
      if (fPayment !== 'all' && o.payment !== fPayment) return false;
      if (days !== Infinity && newest - o.ts > days * 86_400_000) return false;
      if (!needle) return true;
      return (
        o.num.toLowerCase().includes(needle) ||
        o.customer.toLowerCase().includes(needle) ||
        o.email.toLowerCase().includes(needle) ||
        o.lines.some((l) => l.sku.toLowerCase().includes(needle) || l.name.toLowerCase().includes(needle))
      );
    });
    const sorted = [...rows];
    if (sort === 'recent') sorted.sort((a, b) => b.ts - a.ts);
    else if (sort === 'oldest') sorted.sort((a, b) => a.ts - b.ts);
    else if (sort === 'high') sorted.sort((a, b) => b.total - a.total);
    else sorted.sort((a, b) => a.total - b.total);
    return sorted;
  }, [orders, q, pill, fFulfillment, fPayment, period, sort, newest]);

  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, pages);
  const pageRows = filtered.slice((safePage - 1) * perPage, safePage * perPage);
  // Header checkbox is on only when every row on the current page is already selected.
  const allOnPage = pageRows.length > 0 && pageRows.every((r) => selected.includes(r.id));

  const open = openId ? orders.find((o) => o.id === openId) ?? null : null;
  const selectedOrders = orders.filter((o) => selected.includes(o.id));

  // ------------------------------------------------------------------ status-transition engine (FSM mutations)

  // legal targets for the current selection (intersection of every source state)
  const transitionSources = statusFor ? orders.filter((o) => statusFor.includes(o.id)) : [];
  const legalTargets = useMemo(() => {
    if (transitionSources.length === 0) return [];
    const held = new Set(transitionSources.map((o) => o.status));
    const inter = ALLOWED_TRANSITIONS[transitionSources[0].status].filter(
      (t) => !held.has(t) && transitionSources.every((o) => canTransition(o.status, t))
    );
    return inter;
  }, [transitionSources]);

  // Core mutation: rewrites each selected order, prepends ledger events, derives payment state and nudges the
  // today-snapshot deltas (unless skipDeltas, used when a refund auto-chains through cancel first).
  const applyTransition = (ids: string[], payload: TransitionPayload, skipDeltas = false) => {
    const affected = orders.filter((o) => ids.includes(o.id));
    const to = payload.to;
    setOrders((list) =>
      list.map((o) => {
        if (!ids.includes(o.id)) return o;
        const from = o.status;
        // The target also implies a payment state: cancel/refund settle as refunded, on-hold drops to pending,
        // and clearing a pending order that ships or delivers marks it paid.
        const payment: PaymentStatus =
          to === 'cancelled' || to === 'refunded'
            ? 'refunded'
            : to === 'on-hold'
            ? 'pending'
            : o.payment === 'pending' && (to === 'processing' || to === 'shipped' || to === 'delivered')
            ? 'paid'
            : o.payment;
        // New ledger events are keyed off the order id + current audit length; the Date.now()+n offsets keep the
        // synthetic status / tracking / restock entries ordered relative to one another.
        const events: AuditEvent[] = [
          {
            id: `${o.id}-av-${o.audit.length + 1}`,
            title: `Status Changed: ${STATUS_META[from].label} → ${STATUS_META[to].label}`,
            actor: payload.note
              ? `${ACTOR} via Console · ${payload.note.slice(0, 64)}`
              : `${ACTOR} via Console`,
            time: utcStamp(Date.now()),
            tone: 'navy' as const,
          },
        ];
        if (payload.tracking && payload.tracking !== o.tracking) {
          events.unshift({
            id: `${o.id}-at-${o.audit.length + 1}`,
            title: `Tracking Number Attached (${payload.tracking})`,
            actor: `${carrierOf(payload.carrier ?? o.carrier).name} · webhook integration`,
            time: utcStamp(Date.now() + 1),
            tone: 'navy' as const,
          });
        }
        if (payload.restock) {
          events.unshift({
            id: `${o.id}-ar-${o.audit.length + 1}`,
            title: `Inventory Restock Queued (${o.items} SKUs)`,
            // The order ledger can only record the instruction it sent; the sellable pool is another system's count.
            actor: `Returns Gateway · release to ${o.hub} sellable pool queued`,
            time: utcStamp(Date.now() + 2),
            tone: 'emerald' as const,
          });
        }
        return {
          ...o,
          status: to,
          payment,
          carrier: payload.carrier ?? o.carrier,
          tracking: payload.tracking ?? o.tracking,
          audit: [...events, ...o.audit],
        };
      })
    );

    // Recompute today's KPI deltas: orders entering/leaving the awaiting bucket, rush count, revenue released by
    // cancellations/refunds, and the pending-payment tally.
    const leaving = affected.filter((o) => AWAITING.includes(o.status) && !AWAITING.includes(to)).length;
    const entering = affected.filter((o) => !AWAITING.includes(o.status) && AWAITING.includes(to)).length;
    const rushLeaving = affected.filter((o) => o.rush && AWAITING.includes(o.status) && !AWAITING.includes(to)).length;
    const released = affected.filter(
      (o) => (to === 'cancelled' || to === 'refunded') && o.status !== 'cancelled' && o.status !== 'refunded'
    );
    const wasPending = affected.filter((o) => o.payment === 'pending').length;
    const isPending = to === 'on-hold' || to === 'pending' || to === 'draft' ? affected.length : 0;
    if (!skipDeltas) {
      setToday((t) => ({
        ...t,
        awaiting: Math.max(0, t.awaiting - leaving + entering),
        rush: Math.max(0, t.rush - rushLeaving),
        gross: Math.max(0, t.gross - Math.round(released.reduce((s, o) => s + usdOf(o.total), 0))),
        pendingPayment: Math.max(0, t.pendingPayment - wasPending + isPending),
      }));
    }

    showToast(
      `${ids.length === 1 ? affected[0].num : `${ids.length} orders`} → ${STATUS_META[to].label}${
        payload.restock ? ' · restock queued' : ''
      }${payload.notify ? ' · customer notified' : ''}`
    );
  };

  const commitTransition = (ids: string[], payload: TransitionPayload) => {
    applyTransition(ids, payload);
    setStatusFor(null);
    setSelected([]);
  };

  // Opens the transition panel for the checked rows only. Both entry points guarantee a non-empty selection: this
  // toolbar button stays disabled until a row is ticked, and the bulk bar below only renders when rows are.
  const bulkStatus = () => setStatusFor(selected);

  // A refund needs a legal path to 'refunded'; when the source cannot go straight there it auto-chains through 'cancelled'.
  const refund = (order: Order, amount: number, reason: string, restock: boolean) => {
    const direct = canTransition(order.status, 'refunded');
    const viaCancel = !direct && canTransition(order.status, 'cancelled');
    if (!direct && !viaCancel) {
      showToast(`Refund blocked · ${STATUS_META[order.status].label} is a terminal state for #${order.num.replace('#', '')}.`);
      return;
    }
    if (viaCancel) applyTransition([order.id], { to: 'cancelled', note: `Auto-chained for refund: ${reason}`, restock, notify: true }, true);
    applyTransition([order.id], { to: 'refunded', note: `Refund ${fmtLkr(amount)} · ${reason}`, restock, notify: true });
    setRefundFor(null);
    showToast(
      `${fmtUsd(Math.round(usdOf(amount)))} credit settled via Stripe${viaCancel ? ' (auto-chained through Cancelled)' : ''}.`
    );
  };

  // Posts a staff-only note; its id mixes the order id, running note count and a timestamp so it stays unique.
  const addNote = (order: Order, body: string) => {
    setOrders((list) =>
      list.map((o) =>
        o.id === order.id
          ? {
              ...o,
              notes: [
                ...o.notes,
                {
                  id: `${o.id}-n${o.notes.length + 1}-${Date.now()}`,
                  author: OPERATOR.name,
                  role: OPERATOR.clearance,
                  initials: OPERATOR.initials,
                  time: `Today at ${new Date().toISOString().slice(11, 16)} UTC`,
                  body,
                },
              ],
            }
          : o
      )
    );
    showToast('Internal note posted to the fulfilment thread.');
  };

  const resetFilters = () => {
    setQ('');
    setPill('all');
    setFFulfillment('all');
    setFPayment('all');
    setPeriod('all');
    setPage(1);
  };

  // ------------------------------------------------------------------ modal mounts (transition + refund)

  const modals = (
    <>
      {statusFor && (
        <Modal title="Fulfillment Status & Allowed Transitions" sub="Deterministic finite-state machine governing inventory and shipment events" onClose={() => setStatusFor(null)}>
          <TransitionPanel
            sources={transitionSources}
            legalTargets={legalTargets}
            onCancel={() => setStatusFor(null)}
            onCommit={(payload) => commitTransition(statusFor, payload)}
            showToast={showToast}
          />
        </Modal>
      )}

      {refundFor && (
        <Modal title="Issue Refund & Credit Note" sub="Settles an instantaneous credit against the captured Stripe authorisation" onClose={() => setRefundFor(null)}>
          <RefundForm
            order={refundFor}
            onCancel={() => setRefundFor(null)}
            onSubmit={(amount, reason, restock) => refund(refundFor, amount, reason, restock)}
          />
        </Modal>
      )}
    </>
  );

  if (open) {
    return (
      <>
        <OrderDetail
          order={open}
          showToast={showToast}
          onBack={() => setOpenId(null)}
          onRefund={() => setRefundFor(open)}
          onCommit={(payload) => commitTransition([open.id], payload)}
          onAddNote={(body) => addNote(open, body)}
        />
        {modals}
      </>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Orders &amp; Fulfillment Management</h2>
        <p className="text-xs text-slate-500 mt-1">
          Filter, inspect, and execute bulk operational workflows across online and retail store orders.
        </p>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Kpi label="TOTAL ORDERS TODAY" value={fmtInt(today.orders)} sub={`↑ +12.4% Orders`} />
        <Kpi label="AWAITING FULFILLMENT" value={`${fmtInt(today.awaiting)} Orders`} tone="rose" dot="bg-rose-500" sub={`${today.rush} rush priorities`} />
        <Kpi label="PENDING PAYMENT" value={`${fmtInt(today.pendingPayment)} Orders`} sub="Requires capture verification" />
        <Kpi label="GROSS SALES (TODAY)" value={fmtUsd(today.gross)} sub={`${today.captureRate} capture rate`} />
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5">
        <div className="flex flex-col xl:flex-row xl:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search by Order ID (#ORD-), Customer Name, Email, SKU..."
              className="w-full pl-9 pr-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]"
            />
          </div>
          <Select label="Fulfillment:" value={fFulfillment} onChange={(v) => { setFFulfillment(v as 'all' | OrderStatus); setPage(1); }}>
            <option value="all">All Statuses</option>
            {Object.entries(STATUS_META).map(([k, m]) => (
              <option key={k} value={k}>
                {m.label}
              </option>
            ))}
          </Select>
          <Select label="Payment:" value={fPayment} onChange={(v) => { setFPayment(v as 'all' | PaymentStatus); setPage(1); }}>
            <option value="all">All Types</option>
            {Object.entries(PAYMENT_META).map(([k, m]) => (
              <option key={k} value={k}>
                {m.label}
              </option>
            ))}
          </Select>
          <Select label="" value={period} onChange={(v) => { setPeriod(v); setPage(1); }} icon>
            <option value="7">Last 7 Days</option>
            <option value="30">Last 30 Days</option>
            <option value="90">Last 90 Days</option>
            <option value="all">All Time</option>
          </Select>
        </div>

        <div className="mt-3 flex justify-end">
          {/* A status change always names its target rows, so this control waits for a ticked selection rather than
              assuming one. The hint carries the reason, matching how the rest of the console explains a locked button. */}
          <button
            onClick={bulkStatus}
            disabled={selected.length === 0}
            title={
              selected.length === 0
                ? 'Tick one or more order rows below to enable this'
                : `Change status for ${selected.length} selected order${selected.length === 1 ? '' : 's'}`
            }
            className="px-4 py-2 bg-[#094777] hover:bg-[#07385e] text-white text-xs font-bold rounded-lg cursor-pointer transition-colors flex items-center gap-2 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed disabled:hover:bg-slate-200"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Change Status{selected.length > 0 ? ` (${selected.length})` : ''}
          </button>
        </div>

        <div className="mt-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {PILL_GROUPS.map((g) => {
              const active = pill === g.key;
              return (
                <button
                  key={g.key}
                  onClick={() => {
                    setPill(g.key);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold cursor-pointer transition-colors border ${
                    active
                      ? 'bg-[#094777] text-white border-[#094777]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {g.label} ({fmtInt(pillCounts[g.key] ?? 0)})
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <span>Sorted by:</span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="bg-transparent text-[11px] font-bold text-slate-800 cursor-pointer focus:outline-none"
            >
              <option value="recent">Most Recent Orders</option>
              <option value="oldest">Oldest First</option>
              <option value="high">Highest Total</option>
              <option value="low">Lowest Total</option>
            </select>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className={T.card}>
        <div className={T.scroll}>
          <table className={`${T.table} min-w-[1080px]`}>
            <thead className={T.thead}>
              <tr className={T.headRow}>
                <th className={T.thLead}>
                  <CheckRow
                    on={allOnPage}
                    onClick={() =>
                      setSelected((prev) =>
                        allOnPage
                          ? prev.filter((id) => !pageRows.some((r) => r.id === id))
                          : Array.from(new Set([...prev, ...pageRows.map((r) => r.id)]))
                      )
                    }
                  />
                </th>
                <th className={T.th}>Order ID</th>
                <th className={T.th}>Customer</th>
                <th className={T.th}>Date &amp; Time</th>
                <th className={T.th}>Fulfillment Status</th>
                <th className={T.th}>Payment Status</th>
                <th className={T.th}>Items</th>
                <th className={T.th}>Total</th>
                <th className={T.thTrail}>Actions</th>
              </tr>
            </thead>
            <tbody className={T.tbody}>
              {pageRows.map((o) => {
                const on = selected.includes(o.id);
                return (
                  <tr key={o.id} className={`${T.row} ${on ? T.rowOn : ''}`}>
                    <td className={T.tdLead}>
                      <CheckRow
                        on={on}
                        onClick={() => setSelected((prev) => (on ? prev.filter((x) => x !== o.id) : [...prev, o.id]))}
                      />
                    </td>
                    <td className={T.td}>
                      <span className="text-xs font-bold text-slate-900">{o.num}</span>
                      {o.rush && <span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-orange-500 align-middle" title="Rush priority" />}
                    </td>
                    <td className={T.td}>
                      <div className="flex items-center gap-2.5">
                        <span className={`w-8 h-8 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${o.avatarTone}`}>
                          {o.initials}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-800 truncate">{o.customer}</div>
                          <div className="text-[10px] text-slate-400 truncate">{o.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className={`${T.td} text-[11px] whitespace-nowrap`}>{o.date}</td>
                    <td className={T.td}>
                      <StatusPill status={o.status} />
                    </td>
                    <td className={T.td}>
                      <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${PAYMENT_META[o.payment].chip}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${PAYMENT_META[o.payment].dot}`} />
                        {PAYMENT_META[o.payment].label}
                      </span>
                    </td>
                    <td className={T.td}>
                      <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 rounded-md px-2 py-1 whitespace-nowrap">
                        {o.items} {o.items === 1 ? 'item' : 'items'}
                      </span>
                    </td>
                    <td className={`${T.td} text-xs font-bold text-slate-900 whitespace-nowrap`}>{fmtLkr(o.total)}</td>
                    <td className={T.tdTrail}>
                      <button
                        onClick={() => setOpenId(o.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-[11px] font-bold text-slate-700 cursor-pointer transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                    </td>
                  </tr>
                );
              })}
              {pageRows.length === 0 && (
                <EmptyRow
                  colSpan={9}
                  title="No orders match the current filters."
                  hint="Try widening the period, clearing the status pill or resetting the search."
                  onReset={resetFilters}
                />
              )}
            </tbody>
          </table>
        </div>

        <div className={T.foot}>
          <span className={T.footText}>
            {filtered.length === 0
              ? 'No orders to display'
              : `Showing ${(safePage - 1) * perPage + 1} – ${Math.min(safePage * perPage, filtered.length)} of ${fmtInt(
                  filtered.length
                )} order${filtered.length === 1 ? '' : 's'}`}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <PerPage
              value={perPage}
              options={PER_PAGE_OPTIONS}
              onChange={(n) => {
                setPerPage(n);
                setPage(1);
              }}
            />
            <Pager page={safePage} pages={pages} onChange={setPage} />
          </div>
        </div>
      </div>

      {selected.length > 0 && (
        <BulkBar>
          <span>
            {fmtInt(selected.length)} order{selected.length === 1 ? '' : 's'} selected
          </span>
          <BulkButton onClick={bulkStatus}>Change Status</BulkButton>
          <BulkButton onClick={() => setSelected([])}>Clear</BulkButton>
        </BulkBar>
      )}

      {modals}
    </div>
  );
}

// ------------------------------------------------------------------ list atoms

function Kpi({ label, value, sub, tone, dot }: { label: string; value: string; sub: string; tone?: 'rose'; dot?: string }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs px-5 py-4 text-center">
      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{label}</span>
      <div className={`text-2xl font-extrabold mt-2 ${tone === 'rose' ? 'text-rose-600' : 'text-slate-900'}`}>{value}</div>
      <div className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
        {dot && <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />}
        {sub}
      </div>
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  children,
  icon,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
  icon?: boolean;
}) {
  return (
    <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
      {icon && <Clock className="w-3.5 h-3.5 text-slate-400" />}
      {label && <span className="text-[11px] text-slate-500">{label}</span>}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="text-[11px] font-bold text-slate-800 bg-transparent cursor-pointer focus:outline-none"
      >
        {children}
      </select>
    </div>
  );
}

export function StatusPill({ status }: { status: OrderStatus }) {
  const m = STATUS_META[status];
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap ${m.chip}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${m.dot}`} />
      {m.label}
    </span>
  );
}

// ------------------------------------------------------- transition panel

function TransitionPanel({
  sources,
  legalTargets,
  onCommit,
  onCancel,
  showToast,
  inline,
}: {
  sources: Order[];
  legalTargets: OrderStatus[];
  onCommit: (payload: TransitionPayload) => void;
  onCancel: () => void;
  showToast: (msg: string) => void;
  inline?: boolean;
}) {
  // Panel state: the target defaults to the first legal transition and a single-order selection prefills its existing
  // tracking number, so a re-dispatch starts with the waybill on hand.
  const [to, setTo] = useState<OrderStatus | null>(legalTargets[0] ?? null);
  const [carrier, setCarrier] = useState(carrierOf(sources[0]?.carrier ?? 'DHL').code);
  const [tracking, setTracking] = useState(sources.length === 1 ? sources[0].tracking : '');
  // The number carries over; the lookup never does. 'verified' records only what Verify just established, so a repeat
  // shipment has to re-check the waybill instead of reusing the previous dispatch's answer.
  const [verified, setVerified] = useState(false);
  const [note, setNote] = useState('');
  const [restock, setRestock] = useState(false);
  const [notify, setNotify] = useState(true);

  // The chosen target's requirement ('none' | 'carrier' | 'note' | 'restock') drives which extra fields render and validate.
  const req = to ? TARGET_META[to].req : 'none';
  const single = sources.length === 1;
  const stateLabel = single ? STATUS_META[sources[0].status].label : 'Mixed selection';
  const disallowed = DISALLOWED_HINTS[sources[0]?.status ?? 'processing'];

  const trackingOk = tracking.trim().length >= 8;
  // Commit is gated by the requirement: carrier needs a verified >=8-char waybill, note needs >=8 chars, restock needs the checkbox.
  const canCommit =
    !!to &&
    (req !== 'carrier' || (verified && trackingOk)) &&
    (req !== 'note' || note.trim().length >= 8) &&
    (req !== 'restock' || restock);

  const verify = () => {
    const prefix = carrierOf(carrier).prefix;
    const value = tracking.trim().toUpperCase();
    if (value.length < 8) {
      setVerified(false);
      showToast(`Waybill rejected · minimum 8 characters for ${carrierOf(carrier).name}.`);
      return;
    }
    if (!value.startsWith(prefix.toUpperCase())) {
      setVerified(false);
      showToast(`Waybill rejected · ${carrierOf(carrier).name} expects the "${prefix}" prefix.`);
      return;
    }
    setVerified(true);
    showToast(`${value} verified against the ${carrierOf(carrier).name} status API.`);
  };

  const commit = () => {
    if (!to) return;
    if (!canCommit) {
      showToast(
        req === 'carrier'
          ? 'Verify a carrier waybill before committing the dispatch transition.'
          : req === 'note'
          ? 'An operator justification note is mandatory for this transition.'
          : 'Confirm the automated SKU restock sequence to cancel this order.'
      );
      return;
    }
    onCommit({
      to,
      carrier: req === 'carrier' ? carrier : undefined,
      tracking: req === 'carrier' ? tracking.trim().toUpperCase() : undefined,
      note: note.trim(),
      restock: req === 'restock' ? restock : false,
      notify,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Select next legal transition target</span>
        <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
          <Info className="w-3.5 h-3.5 text-[#094777]" />
          Current state: <b className="text-[#094777]">{stateLabel}</b>
          {!single && <span className="text-slate-400">· {sources.length} orders</span>}
        </span>
      </div>

      {legalTargets.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-6 text-center">
          <Lock className="w-5 h-5 text-slate-400 mx-auto" />
          <p className="text-[11px] font-semibold text-slate-600 mt-2">
            No single transition is legal for every selected order. Narrow the selection to one state.
          </p>
        </div>
      ) : (
        <div className={`grid gap-3 ${legalTargets.length > 2 ? 'sm:grid-cols-3' : legalTargets.length === 2 ? 'sm:grid-cols-2' : ''}`}>
          {legalTargets.map((t) => {
            const meta = TARGET_META[t];
            const active = to === t;
            return (
              <button
                key={t}
                onClick={() => setTo(t)}
                className={`text-left rounded-xl border p-3.5 cursor-pointer transition-all ${
                  active ? 'border-[#094777] bg-[#094777]/[0.04] ring-2 ring-[#094777]/15' : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <span className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${active ? 'border-[#094777]' : 'border-slate-300'}`}>
                      {active && <span className="w-1.5 h-1.5 rounded-full bg-[#094777]" />}
                    </span>
                    <span className={`text-xs font-bold ${t === 'cancelled' || t === 'refunded' ? 'text-rose-600' : 'text-slate-900'}`}>
                      {STATUS_META[t].label}
                    </span>
                  </span>
                  <span
                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                      meta.badgeTone === 'rose' ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {meta.badge}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-2 leading-snug">{meta.blurb}</p>
              </button>
            );
          })}
        </div>
      )}

      <div className="rounded-xl bg-slate-50 border border-slate-100 px-4 py-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
        <Lock className="w-3.5 h-3.5 text-slate-400" />
        <span className="text-slate-500">
          Disallowed jumps from <b className="text-slate-700">{stateLabel}</b>:
        </span>
        <span className="ml-auto flex flex-wrap items-center gap-3 text-slate-400">
          {disallowed.map((d) => (
            <span key={d} className="line-through decoration-slate-300">
              {d}
            </span>
          ))}
        </span>
      </div>

      {req === 'carrier' && (
        <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 space-y-3">
          <h4 className="text-xs font-bold text-slate-900">Dispatch Logistics &amp; Waybill Verification</h4>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Carrier Provider</span>
              <div className="relative mt-1.5">
                <select
                  value={carrier}
                  onChange={(e) => {
                    setCarrier(e.target.value);
                    setVerified(false);
                    const p = carrierOf(e.target.value).prefix;
                    setTracking((prev) => (prev && !prev.startsWith(p) ? '' : prev));
                  }}
                  className="w-full px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#094777]/15"
                >
                  {CARRIERS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
            <div>
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Tracking Number</span>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  value={tracking}
                  onChange={(e) => {
                    setTracking(e.target.value);
                    setVerified(false);
                  }}
                  placeholder={`${carrierOf(carrier).prefix}-0000-0000-US`}
                  className="flex-1 px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 font-semibold tracking-wide"
                />
                <button
                  onClick={verify}
                  className="px-3 py-2.5 bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                >
                  <BadgeCheck className="w-3.5 h-3.5" />
                  Verify
                </button>
              </div>
            </div>
          </div>
          {verified && (
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
              <ShieldCheck className="w-3.5 h-3.5" />
              Waybill resolves to an active {carrierOf(carrier).name} consignment.
            </p>
          )}
        </div>
      )}

      {req === 'note' && (
        <div>
          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
            Operator Justification Note *
          </span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            placeholder="Record the reason for this transition — visible to backoffice staff and the audit ledger only…"
            className="mt-1.5 w-full px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 resize-none"
          />
          <p className="text-[10px] text-slate-400 mt-1">Minimum 8 characters. Signed into the immutable order ledger.</p>
        </div>
      )}

      {req === 'restock' && (
        <div className="rounded-xl border border-rose-100 bg-rose-50/50 p-4 space-y-3">
          <p className="text-[11px] font-semibold text-rose-700">
            Cancelling releases {sources.reduce((s, o) => s + o.items, 0)} reserved SKUs back to the sellable pool and opens a full
            credit against the captured authorisation.
          </p>
          <label className="flex items-start gap-2.5 cursor-pointer">
            <button
              onClick={() => setRestock((v) => !v)}
              className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                restock ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-300 text-transparent'
              }`}
            >
              <Check className="w-3 h-3" />
            </button>
            <span className="text-[11px] text-slate-600">
              Confirm automated SKU restock &amp; refund sequence
              <span className="block text-[10px] text-slate-400">Ledger nodes are written against the source fulfilment hub.</span>
            </span>
          </label>
          <div>
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Cancellation Note</span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder="Optional context for the customer service thread…"
              className="mt-1.5 w-full px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 resize-none"
            />
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <button onClick={() => setNotify((v) => !v)} className="flex items-start gap-2.5 cursor-pointer text-left">
          <span className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${notify ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-300 text-transparent'}`}>
            <Check className="w-3 h-3" />
          </span>
          <span className="text-[11px] text-slate-600 max-w-xs">
            Notify customer via automated dispatch email &amp; SMS upon status update
          </span>
        </button>
        <div className="flex items-center gap-2">
          {!inline && (
            <button onClick={onCancel} className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 rounded-xl cursor-pointer">
              Cancel
            </button>
          )}
          <button
            onClick={commit}
            className={`px-5 py-3 text-white text-xs font-bold rounded-xl cursor-pointer flex items-center gap-2 transition-colors ${
              canCommit ? 'bg-slate-900 hover:bg-black' : 'bg-slate-400 hover:bg-slate-500'
            }`}
          >
            <Truck className="w-4 h-4" />
            <span className="text-left leading-tight">
              Commit Status Transition
              <br />
              to &lsquo;{to ? STATUS_META[to].label : '—'}&rsquo;
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ detail view

function OrderDetail({
  order,
  showToast,
  onBack,
  onRefund,
  onCommit,
  onAddNote,
}: {
  order: Order;
  showToast: (msg: string) => void;
  onBack: () => void;
  onRefund: () => void;
  onCommit: (payload: TransitionPayload) => void;
  onAddNote: (body: string) => void;
}) {
  const [draft, setDraft] = useState('');
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const legal = ALLOWED_TRANSITIONS[order.status];
  // Money rows are derived fresh from the order's line items: subtotal + shipping + VAT - coupon discount.
  const totals = orderTotal(order.lines, order.carrier, order.coupon);
  // Delivery step index (0-3) drives both the progress track and the route map below.
  const step = stepIndexFor(order.status);
  const carrier = carrierOf(order.carrier);

  // Pinned breadcrumb trail: back to the list screen, then this order's id as the terminal crumb.
  useCrumbs([{ label: 'Orders & Fulfillment', onClick: onBack }, { label: order.id }]);

  const print = (doc: string) => showToast(`${doc} for ${order.num} queued to the office printer.`);

  const copy = (text: string, what: string) => {
    try {
      navigator.clipboard?.writeText(text);
    } catch {
      /* clipboard blocked in this browser context */
    }
    showToast(`${what} copied to clipboard.`);
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Orders &amp; Fulfillment Management</h2>
          <p className="text-xs text-slate-500 mt-1">
            Filter, inspect, and execute bulk operational workflows across online and retail store orders.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => print('Invoice')} className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer flex items-center gap-1.5">
            <Printer className="w-3.5 h-3.5" />
            Print Invoice
          </button>
          <button onClick={() => print('Packing slip')} className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5" />
            Print Packing Slip
          </button>
          <button onClick={onRefund} className="px-3 py-2 bg-rose-50 border border-rose-100 rounded-lg text-[11px] font-bold text-rose-600 hover:bg-rose-100 cursor-pointer flex items-center gap-1.5">
            <RotateCcw className="w-3.5 h-3.5" />
            Refund Action
          </button>
        </div>
      </div>

      <div className="flex justify-end -mt-3">
        <button
          onClick={() => showToast(`Order ${order.num} saved with ${order.audit.length} ledger events.`)}
          className="px-4 py-2.5 bg-[#094777] hover:bg-[#07385e] text-white text-xs font-bold rounded-lg cursor-pointer flex items-center gap-2"
        >
          <Save className="w-3.5 h-3.5" />
          Save Order Changes
        </button>
      </div>

      {/* order header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="text-lg font-extrabold text-slate-900">Order {order.num}</h3>
          <StatusPill status={order.status} />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${order.payment === 'paid' ? 'bg-emerald-50 text-emerald-700' : order.payment === 'pending' ? 'bg-amber-50 text-amber-700' : 'bg-rose-50 text-rose-600'}`}>
            <BadgeCheck className="w-3.5 h-3.5" />
            {PAYMENT_META[order.payment].label === 'Paid' ? 'Paid via Stripe (Credit Card)' : `${PAYMENT_META[order.payment].label} via Stripe`}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold">B2C RETAIL</span>
          {order.rush && <span className="px-2.5 py-1 rounded-full bg-orange-50 text-orange-700 text-[11px] font-bold">RUSH PRIORITY</span>}
        </div>
        <p className="text-[11px] text-slate-500 mt-3">
          Placed on {order.date} · Via Online Storefront (US-East)
          <span className="ml-3 font-bold text-[#094777]">Channel: {order.channel}</span>
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div className="xl:col-span-2 space-y-6">
          {/* FSM card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Fulfillment Status &amp; Allowed Transitions</h3>
                <p className="text-[11px] text-slate-500 mt-0.5 max-w-md">
                  Deterministic finite-state machine governing inventory and shipment events
                </p>
              </div>
              <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider bg-slate-100 rounded-md px-2 py-1 whitespace-nowrap">
                Enforced State Machine
              </span>
            </div>
            <div className="mt-4">
              <TransitionPanel
                sources={[order]}
                legalTargets={legal}
                onCommit={onCommit}
                onCancel={() => showToast('Transition discarded.')}
                showToast={showToast}
                inline
              />
            </div>
          </div>

          {/* items */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Ordered Items ({order.lines.length} {order.lines.length === 1 ? 'product' : 'products'})
              </h3>
              <span className="text-[11px] text-slate-500">
                Allocated from: <b className="text-slate-700">{order.hub} Hub</b>
              </span>
            </div>
            <div className={`mt-4 ${T.scroll} rounded-xl border border-slate-100`}>
              <table className={`${T.table} min-w-[560px]`}>
                <thead className={T.thead}>
                  <tr className={T.headRow}>
                    <th className={T.th}>Product Details</th>
                    <th className={T.th}>SKU</th>
                    <th className={T.th}>Qty</th>
                    <th className={T.th}>Unit Price</th>
                    <th className={T.thTrail}>Total</th>
                  </tr>
                </thead>
                <tbody className={T.tbody}>
                  {order.lines.map((l) => (
                    <tr key={l.sku} className={T.row}>
                      <td className={T.td}>
                        <div className="flex items-center gap-3">
                          <img src={l.img} alt={l.name} className="w-11 h-11 rounded-lg object-cover border border-slate-100 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-800 truncate">{l.name}</div>
                            <div className="text-[10px] text-slate-400 truncate">{l.variant}</div>
                          </div>
                        </div>
                      </td>
                      <td className={`${T.td} text-[11px] whitespace-nowrap`}>{l.sku}</td>
                      <td className={`${T.td} text-[11px] font-bold text-slate-700`}>{l.qty}</td>
                      <td className={`${T.td} text-[11px] whitespace-nowrap`}>{fmtLkr(l.unit)}</td>
                      <td className={`${T.tdTrail} text-[11px] font-bold text-slate-800`}>{fmtLkr(l.unit * l.qty)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 rounded-xl bg-slate-50/70 border border-slate-100 p-4 ml-auto max-w-xs space-y-1.5 text-[11px]">
              <Row label={`Subtotal (${order.items} items)`} value={fmtLkr(totals.subtotal)} />
              <Row label={`Shipping (${carrier.name.split(' (')[0]})`} value={fmtLkr(totals.shipping)} />
              <Row label="Tax (VAT 8%)" value={fmtLkr(totals.tax)} />
              {totals.discount > 0 && <Row label="Coupon: SUMMER20 (−10%)" value={`− ${fmtLkr(totals.discount)}`} tone="text-emerald-700" />}
              <div className="pt-2 mt-1 border-t border-slate-200 flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-900">Total Paid</span>
                <span className="text-xs font-extrabold text-slate-900">{fmtLkr(totals.total)}</span>
              </div>
            </div>
          </div>

          {/* notes */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Internal Notes (Team Only)</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Visible only to backoffice staff, never shown to customer</p>
              </div>
              <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider bg-slate-100 rounded-md px-2 py-1">
                {order.notes.length} {order.notes.length === 1 ? 'Entry' : 'Entries'}
              </span>
            </div>
            <div className="mt-4 space-y-3">
              {order.notes.map((n) => (
                <div key={n.id} className="rounded-xl bg-slate-50/70 border border-slate-100 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-slate-200 text-[9px] font-bold text-slate-600 flex items-center justify-center">{n.initials}</span>
                      <span className="text-[11px] font-bold text-slate-800">
                        {n.author} ({n.role})
                      </span>
                    </span>
                    <span className="text-[10px] text-slate-400 whitespace-nowrap">{n.time}</span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-2 leading-relaxed">{n.body}</p>
                </div>
              ))}
              {order.notes.length === 0 && <p className="text-[11px] text-slate-400">No internal notes yet.</p>}
            </div>
            <textarea
              ref={noteRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={3}
              placeholder="Write an internal note for fulfillment or support staff..."
              className="mt-4 w-full px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 resize-none"
            />
            <div className="mt-2 flex items-center justify-between gap-3">
              <button
                onClick={() => {
                  setDraft((d) => `${d}${d.endsWith('@') || d === '' ? '@' : ' @'}`);
                  noteRef.current?.focus();
                }}
                className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 hover:text-[#094777] cursor-pointer"
              >
                <Tag className="w-3.5 h-3.5" />
                Tag teammate with @handle
              </button>
              <button
                onClick={() => {
                  if (draft.trim().length < 4) {
                    showToast('Write at least a few words before posting the note.');
                    return;
                  }
                  onAddNote(draft.trim());
                  setDraft('');
                }}
                className="px-4 py-2 bg-slate-900 hover:bg-black text-white text-[11px] font-bold rounded-lg cursor-pointer transition-colors"
              >
                Add Note
              </button>
            </div>
          </div>

          {/* audit */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">Order Audit Trail &amp; Ledger History</h3>
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 rounded-md px-2 py-1">Cryptographically verified event stream</span>
            </div>
            <div className="mt-4 space-y-0">
              {order.audit.map((e, i) => (
                <div key={e.id} className="flex items-start gap-3 py-3">
                  <span
                    className={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                      e.tone === 'navy' ? 'bg-[#094777]' : e.tone === 'emerald' ? 'bg-emerald-500' : e.tone === 'rose' ? 'bg-rose-500' : 'bg-slate-300'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold text-slate-800">{e.title}</div>
                    <div className="text-[10px] text-slate-400">Actor: {e.actor}</div>
                  </div>
                  <span className="text-[10px] text-slate-400 whitespace-nowrap">{e.time}</span>
                  {i === 0 && <span className="sr-only">latest</span>}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* right rail */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Customer Information</h3>
              <button onClick={() => showToast('Client profile opened in the CRM workspace.')} className="text-[11px] font-bold text-[#094777] hover:underline cursor-pointer">
                View Client Profile
              </button>
            </div>
            <div className="mt-4 flex items-center gap-3">
              <span className={`w-11 h-11 rounded-full text-xs font-bold flex items-center justify-center ${order.avatarTone}`}>{order.initials}</span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-900 truncate">{order.customer}</span>
                  <BadgeCheck className="w-3.5 h-3.5 text-[#094777] shrink-0" />
                </div>
                <div className="text-[10px] text-slate-400 truncate">{order.email}</div>
                <div className="text-[10px] font-semibold text-[#094777]">5 orders · VIP Customer</div>
              </div>
            </div>
            <div className="mt-4 space-y-2 text-[11px] text-slate-600">
              <p className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-slate-400" />
                +1 (555) 389-2041
              </p>
              <p className="flex items-center gap-2">
                <Globe className="w-3.5 h-3.5 text-slate-400" />
                IP: 192.0.2.146 (United States / Oregon)
              </p>
            </div>
            <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Shipping Address</span>
                <button onClick={() => copy(`${order.customer}, 742 Evergreen Terrace, Springfield, OR 97477`, 'Shipping address')} className="flex items-center gap-1 text-[10px] font-bold text-slate-500 hover:text-[#094777] cursor-pointer">
                  <Copy className="w-3 h-3" />
                  Copy
                </button>
              </div>
              <p className="text-[11px] text-slate-600 mt-2 leading-relaxed">
                {order.customer}
                <br />
                742 Evergreen Terrace
                <br />
                Springfield, OR 97477
                <br />
                United States
              </p>
              <p className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-700 mt-2">
                <ShieldCheck className="w-3 h-3" />
                Validated with US Postal Service (CASS Verified)
              </p>
            </div>
            <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Billing Address</span>
              <p className="text-[11px] text-slate-600 mt-2">Same as shipping address</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Live Delivery Status</h3>
              <span className="text-[10px] font-bold text-slate-600 bg-slate-100 rounded-md px-2 py-1">{carrier.name.split(' (')[0]}</span>
            </div>
            <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-500">Estimated Delivery</span>
                <span className="font-extrabold text-slate-900">May 25, 2025</span>
              </div>
              <div className="mt-2.5 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div className="h-full rounded-full bg-[#094777] transition-all" style={{ width: `${((step + 1) / DELIVERY_STEPS.length) * 100}%` }} />
              </div>
              <div className="mt-2 flex items-center justify-between text-[9px] font-bold">
                {DELIVERY_STEPS.map((s, i) => (
                  <span key={s} className={i <= step ? 'text-[#094777]' : 'text-slate-400'}>
                    {s}
                  </span>
                ))}
              </div>
            </div>
            <RouteMap step={step} />
            <p className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-600 mt-2">
              <MapPin className="w-3 h-3 text-[#094777]" />
              Destination: Springfield Hub (OR-97477)
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-[10px]">
              {ROUTE.map((r) => (
                <div key={r.leg} className="rounded-lg border border-slate-100 bg-white p-2">
                  <span className="block text-slate-400">{r.leg}</span>
                  <span className="block font-bold text-slate-700 leading-tight">{r.place}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Payment Summary</h3>
              <span className={`text-[10px] font-bold rounded-md px-2 py-1 ${order.payment === 'refunded' ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-700'}`}>
                {order.payment === 'refunded' ? 'Refunded' : 'Captured'}
              </span>
            </div>
            <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-3">
              <span className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-slate-500" />
                <span className="text-[11px] font-bold text-slate-800">VISA</span>
                <span className="text-[11px] text-slate-500">Ending in 4242</span>
              </span>
              <span className="text-[10px] text-slate-400">Expires 09/27</span>
            </div>
            <div className="mt-3 space-y-2 text-[11px]">
              {/* Transaction id is synthesised from the numeric part of the order id; the captured amount converts LKR to USD at the fixed 300:1 ledger rate */}
              <Row label="Transaction ID:" value={`tx_${order.id.replace(/\D/g, '') || '98124'}_stripe`} mono />
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-700">Captured Amount:</span>
                <span className="font-extrabold text-slate-900">${usdOf(order.total).toFixed(2)} USD</span>
              </div>
              <p className="text-[10px] text-slate-400">Converted at the LKR 300 / USD ledger rate.</p>
            </div>
            <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 text-center">
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Refund Operations</span>
              <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">Initiate instantaneous credit returns via Stripe with restock options.</p>
              <button onClick={onRefund} className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] font-bold text-rose-600 hover:text-rose-700 cursor-pointer">
                <RotateCcw className="w-3.5 h-3.5" />
                Initiate Refund
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, tone, mono }: { label: string; value: string; tone?: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={`text-slate-500 ${tone ?? ''}`}>{label}</span>
      <span className={`font-bold text-slate-700 whitespace-nowrap ${mono ? 'font-mono text-[10px]' : ''} ${tone ?? ''}`}>{value}</span>
    </div>
  );
}

function RouteMap({ step }: { step: number }) {
  return (
    <div className="mt-3 rounded-xl overflow-hidden border border-slate-100 bg-[#eef3f0]">
      <svg viewBox="0 0 320 120" className="w-full h-28">
        <defs>
          <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M20 0H0V20" fill="none" stroke="#d7e2dc" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="320" height="120" fill="url(#grid)" />
        <path d="M0 78 C60 60 90 96 140 70 S240 34 320 52" fill="none" stroke="#cfe0d6" strokeWidth="14" strokeLinecap="round" />
        <path d="M28 92 C86 74 120 40 176 46 S268 66 300 30" fill="none" stroke="#b9cfc2" strokeWidth="3" />
        <path d="M28 96 C96 84 132 44 188 52 C240 60 268 44 296 26" fill="none" stroke="#094777" strokeWidth="2.5" strokeDasharray="6 5" />
        <circle cx="28" cy="96" r="5" fill="#094777" />
        <circle cx="188" cy="52" r="5" fill={step >= 2 ? '#094777' : '#94a3b8'} />
        <circle cx="296" cy="26" r="5" fill={step >= 3 ? '#10b981' : '#94a3b8'} />
        <text x="36" y="104" fontSize="9" fill="#475569" fontWeight="700">
          Colombo
        </text>
        <text x="196" y="48" fontSize="9" fill="#475569" fontWeight="700">
          Cincinnati (CVG)
        </text>
        <text x="240" y="20" fontSize="9" fill="#475569" fontWeight="700">
          Oregon
        </text>
      </svg>
    </div>
  );
}

// ------------------------------------------------------------------ refund form

function RefundForm({
  order,
  onSubmit,
  onCancel,
}: {
  order: Order;
  onSubmit: (amount: number, reason: string, restock: boolean) => void;
  onCancel: () => void;
}) {
  const [amount, setAmount] = useState(order.total);
  const [reason, setReason] = useState('Customer changed mind — within return window');
  const [restock, setRestock] = useState(true);
  const reasons = [
    'Customer changed mind — within return window',
    'Item arrived damaged in transit (carrier fault)',
    'Duplicate charge captured at checkout',
    'Counterfeit / wrong variant dispatched',
    'Goodwill gesture — service recovery',
  ];
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 flex items-center justify-between text-[11px]">
        <span className="text-slate-500">Order under review</span>
        <span className="font-bold text-slate-800">
          {order.num} · {fmtLkr(order.total)} · {PAYMENT_META[order.payment].label}
        </span>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Refund Amount (LKR)</span>
          <input
            type="number"
            min={1}
            max={order.total}
            value={amount}
            onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))}
            className="mt-1.5 w-full px-3 py-2.5 text-xs font-bold border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#094777]/15"
          />
          <p className="text-[10px] text-slate-400 mt-1">Maximum {fmtLkr(order.total)} captured on tx_{order.id.replace(/\D/g, '')}.</p>
        </div>
        <div>
          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Refund Reason Code</span>
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="mt-1.5 w-full px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#094777]/15"
          >
            {reasons.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
      </div>
      <button onClick={() => setRestock((v) => !v)} className="flex items-start gap-2.5 cursor-pointer text-left">
        <span className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${restock ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-300 text-transparent'}`}>
          <Check className="w-3 h-3" />
        </span>
        <span className="text-[11px] text-slate-600">
          Restock {order.items} SKUs to {order.hub} sellable pool
        </span>
      </button>
      <div className="flex items-center justify-between gap-3 pt-1">
        <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <Ban className="w-3.5 h-3.5 text-slate-400" />
          Refunds are irreversible in the ledger.
        </span>
        <div className="flex items-center gap-2">
          <button onClick={onCancel} className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 rounded-xl cursor-pointer">
            Cancel
          </button>
          <button
            onClick={() => {
              if (amount < 1 || amount > order.total) return;
              onSubmit(amount, reason, restock);
            }}
            disabled={amount < 1 || amount > order.total}
            className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl cursor-pointer flex items-center gap-2"
          >
            <Send className="w-3.5 h-3.5" />
            Settle Refund
          </button>
        </div>
      </div>
    </div>
  );
}
