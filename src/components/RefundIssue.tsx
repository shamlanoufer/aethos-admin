// 'Issue new refund' wizard of the Refunds screen; Refunds.tsx swaps it in when view === 'issue' and
// hands back a finished claim via onCommit. Four numbered steps (order -> items -> amount -> reason)
// on the left, routing/policy panels on the right. It pins a 'Refunds / Issue new refund' crumb trail
// via useCrumbs. Eligible orders and all money math come from refundsData.ts + ordersData.ts - no backend.
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  Lock,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { CheckRow, PageHeader, T } from './ui';
import { useCrumbs } from './Crumbs';
import { ACTOR, OPERATOR } from './operator';
import { seed, type Order } from './ordersData';
import {
  BASE_TS,
  COUPON_RATE,
  CREDIT_BONUS,
  DUAL_APPROVAL_LKR,
  HANDLING_FEE,
  REASONS,
  REASON_KEYS,
  REFUND_SNAPSHOT,
  RESTOCK_OPTIONS,
  ReasonKey,
  Refund,
  RefundLine,
  RETURN_WINDOW_DAYS,
  VAT_RATE,
  allOrders,
  authCodeFor,
  capturedOrders,
  cardContext,
  computeMath,
  daysBetween,
  fmtLkr2,
  orderLines,
  relDate,
  shippingFor,
  tierFor,
} from './refundsData';
import { RAILS } from './transactionsData';

// ------------------------------------------------------------------ props, modes and presentational shells

interface Props {
  showToast: (msg: string) => void;
  nextId: string;
  nextRma: string;
  onCancel: () => void;
  onCommit: (refund: Refund, kind: 'draft' | 'issue') => void;
}

type Mode = 'full' | 'partial' | 'credit';
type Rail = 'original' | 'credit' | 'bank';

// Gateway key -> display name for the 'Payment Rail' readout on the target-order card.
const GATEWAY_NAME: Record<string, string> = { stripe: 'Stripe', adyen: 'Adyen', koko: 'Koko', payhere: 'PayHere', aethos: 'Aéthos Wallet' };

/** Numbered section card used across the four-step wizard. */
function Step({ n, title, aside, children }: { n: number; title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-full bg-[#094777]/10 text-[#094777] text-[11px] font-extrabold flex items-center justify-center shrink-0">{n}</span>
          <h3 className="text-sm font-bold text-[#094777] tracking-tight">{title}</h3>
        </div>
        {aside}
      </div>
      {children}
    </div>
  );
}

function RailOption({ on, onClick, title, chip, chipTone, body, right, children }: { on: boolean; onClick: () => void; title: string; chip: string; chipTone: string; body: string; right: React.ReactNode; children?: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
        on ? 'border-[#094777] bg-[#094777]/[0.04] ring-2 ring-[#094777]/15' : 'border-slate-200 bg-white hover:bg-slate-50'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <span className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${on ? 'border-[#094777] bg-[#094777]' : 'border-slate-300 bg-white'}`}>
          {on && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
        </span>
        <span className="flex-1 min-w-0">
          <span className="flex items-start justify-between gap-2">
            <span className="text-xs font-bold text-slate-900 leading-snug">{title}</span>
            <span className={`text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 ${chipTone}`}>{chip}</span>
          </span>
          <span className="block text-[11px] text-slate-500 mt-1 leading-snug">{body}</span>
          {right && <span className="block mt-1.5 text-[10px] font-bold text-slate-600 text-right">{right}</span>}
        </span>
      </div>
      {children}
    </button>
  );
}

function CalcRow({ label, hint, value, tone, strong }: { label: string; hint?: string; value: React.ReactNode; tone?: string; strong?: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-2">
      <span className="text-[11px] text-slate-600 flex items-center gap-2">
        {label}
        {hint && <span className="text-[10px] text-slate-400 line-through">{hint}</span>}
      </span>
      <span className={`${strong ? 'text-sm font-extrabold text-slate-900' : 'text-[11px] font-bold'} ${tone ?? 'text-slate-800'}`}>{value}</span>
    </div>
  );
}

// ------------------------------------------------------------------ wizard container and state

export default function RefundIssue({ showToast, nextId, nextRma, onCancel, onCommit }: Props) {
  // Only captured (paid/refunded) orders can be refunded; the candidate set is fixed for the session.
  const candidates = useMemo(() => capturedOrders(), []);

  // Crumb trail: 'Refunds' bails back to the list, 'Issue new refund' is the pinned current step.
  useCrumbs([{ label: 'Refunds', onClick: onCancel }, { label: 'Issue new refund' }]);
  const [orderId, setOrderId] = useState(candidates[0]?.id ?? '');
  const [query, setQuery] = useState('');
  const [picker, setPicker] = useState(false);
  const [skip, setSkip] = useState<Record<string, boolean>>({});
  const [reasons, setReasons] = useState<Record<string, ReasonKey>>({});
  const [restocks, setRestocks] = useState<Record<string, string>>({});
  const [mode, setMode] = useState<Mode>('full');
  const [deduction, setDeduction] = useState(0);
  const [shipBack, setShipBack] = useState(true);
  const [rail, setRail] = useState<Rail>('original');
  const [iban, setIban] = useState('');
  const [swift, setSwift] = useState('');
  const [reason, setReason] = useState<ReasonKey>('defective');
  const [internal, setInternal] = useState('');
  const [emailNote, setEmailNote] = useState('');
  const [sendPdf, setSendPdf] = useState(true);

  // ------------------------------------------------------------------ derived target order, lines and live math
  const order: Order | undefined = useMemo(() => allOrders().find((o) => o.id === orderId), [orderId]);
  // Payment card readout keyed to the rail the operator chose (credit/bank fall back to the card context).
  const ctx = order ? cardContext(order.id, rail === 'credit' ? 'credit' : rail === 'bank' ? 'bank' : 'card') : null;
  // o-9824 is hard-coded to VIP T2 to mirror the pinned REF-2024-8841 head row; everyone else via tierFor.
  const tier = order ? (order.id === 'o-9824' ? 'VIP T2' : tierFor(order.id)) : null;
  const orderShipping = order ? shippingFor(order) : 0;
  // Coupon credit only applies when the original order actually carried one.
  const couponRate = order?.coupon ? COUPON_RATE : 0;

  // Order lines re-labelled by per-line reason/restock overrides (keyed orderId-lineIndex).
  const rows: RefundLine[] = useMemo(() => {
    if (!order) return [];
    return orderLines(order).map((l, i) => ({
      ...l,
      reason: reasons[`${order.id}-${i}`] ?? l.reason,
      restock: restocks[`${order.id}-${i}`] ?? l.restock,
    }));
  }, [order, reasons, restocks]);

  // Lines not ticked off are dropped; the shared computeMath runs the same math as the ledger rows.
  const selected = rows.filter((_, i) => !skip[`${order?.id}-${i}`]);
  const math = computeMath(selected, {
    shipping: shipBack,
    vip: !!tier,
    deduction: mode === 'partial' ? deduction : 0,
    creditOnly: mode === 'credit',
    orderShipping,
    couponRate,
  });
  // Days from the order's capture to the fixed BASE_TS 'now', used by the return-window guardrail.
  const days = order ? daysBetween(BASE_TS, order.ts) : 0;
  // Deterministic fraud telemetry derived from the order id seed (risk % and a possible chargeback).
  const orderSeed = order ? seed(order.id) : 0;
  const risk = +(0.02 + (orderSeed % 240) / 1000).toFixed(2);
  const chargebacks = orderSeed % 17 === 0 ? 1 : 0;
  const needsDual = math.total > DUAL_APPROVAL_LKR;
  // Only instrument reversals are capped by the captured auth; a store-credit voucher is new money.
  const overCaptured = !!order && math.total > order.total && mode !== 'credit';
  const audit = `#AUD-2025-${1000 + (seed(`${orderId}-${nextId}`) % 9000)}`;

  // Order picker results: first 8 candidates when the search box is empty, else number/customer/email matches.
  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return candidates.slice(0, 8);
    return candidates
      .filter((o) => `${o.num} ${o.customer} ${o.email}`.toLowerCase().includes(needle))
      .slice(0, 8);
  }, [candidates, query]);

  // Swapping the target order resets every downstream pick back to defaults.
  const reset = (id: string) => {
    setOrderId(id);
    setSkip({});
    setReasons({});
    setRestocks({});
    setDeduction(0);
    setMode('full');
    setRail('original');
    setPicker(false);
    setQuery('');
  };

  // Routing the credit rail forces credit mode; leaving it drops back out of credit mode.
  const pick = (r: Rail) => {
    setRail(r);
    if (r === 'credit') setMode('credit');
    else if (mode === 'credit') setMode('full');
  };

  // Entering a target total in partial mode reverse-solves the deduction that produces it (rounded to LKR).
  const setTotal = (n: number) => {
    const gross = math.subtotal + math.tax + math.shipping - math.handling - math.discount;
    setDeduction(Math.max(0, Math.round(gross - n)));
  };

  // ------------------------------------------------------------------ validation gate (blocks submit)
  // Drafts skip the strict tier-2 checks; issuing (strict) additionally enforces reason + IBAN/SWIFT.
  const validate = (strict: boolean): string | null => {
    if (!order) return 'Choose the order this claim belongs to.';
    if (selected.length === 0) return 'Select at least one item to refund.';
    if (math.total <= 0) return 'The refund total must be greater than zero.';
    if (overCaptured) return `${fmtLkr2(math.total)} exceeds the ${fmtLkr2(order.total)} captured on ${order.num}.`;
    if (!strict) return null;
    if (!reason) return 'Pick a primary settlement reason.';
    if (rail === 'bank') {
      if (iban.replace(/\s/g, '').length < 12) return 'Direct bank transfers need a valid IBAN (12+ characters).';
      if (!/^[A-Z]{6}[0-9A-Z]{2}([0-9A-Z]{3})?$/i.test(swift.trim())) return 'BIC/SWIFT must be 8 or 11 characters.';
    }
    return null;
  };

  // ------------------------------------------------------------------ commit (build the Refund record)
  const commit = (kind: 'draft' | 'issue') => {
    if (!order || !ctx) return;
    const error = validate(kind === 'issue');
    if (error) {
      showToast(error);
      return;
    }
    // Seed off order+new id so the auth code is stable for this exact claim, not the original payment.
    const s = seed(`${order.id}-${nextId}`);
    // Hub is the leading 'City' segment of the first returned line's restock destination.
    const hub = (selected[0]?.restock ?? 'Colombo Central').split(' · ')[0];
    const refund: Refund = {
      id: nextId,
      rma: nextRma,
      orderId: order.id,
      orderNum: order.num,
      customer: order.customer,
      email: order.email,
      initials: order.initials,
      tone: order.avatarTone,
      tier,
      lines: selected,
      reason,
      evidence: REASONS[reason].evidence,
      evidenceTone: REASONS[reason].evidenceTone,
      dest: rail === 'credit' ? 'credit' : rail === 'bank' ? 'bank' : ctx.rail === 'apple' || ctx.rail === 'google' ? 'wallet' : 'card',
      rail: ctx.rail,
      gateway: ctx.gateway,
      last4: ctx.last4,
      authCode: authCodeFor(s),
      subtotal: math.subtotal,
      tax: math.tax,
      shipping: math.shipping,
      handling: math.handling,
      discount: math.discount,
      creditBonus: math.creditBonus,
      total: math.total,
      status: kind === 'draft' ? 'draft' : needsDual ? 'pending' : 'processing',
      ts: BASE_TS,
      date: relDate(BASE_TS),
      hub,
      orderTs: order.ts,
      captured: order.total,
      orderShipping,
      risk,
      chargebacks,
      // This session raises the claim whoever later counter-signs it; a claim above the dual-approval floor shows
      // that it is still waiting by sitting in 'pending' (the status above), not by naming a different raiser.
      operator: OPERATOR.name,
      note: internal.trim() || REASONS[reason].label,
    };
    onCommit(refund, kind);
  };

  // Guard: with no order selected the wizard cannot proceed; render a terminal empty state instead.
  if (!order || !ctx) {
    return (
      <div className="space-y-6">
        <PageHeader title="Issue New Refund" sub="No captured payment is available to refund." />
        <button onClick={onCancel} className={T.solidBtn}>
          Back to Refunds
        </button>
      </div>
    );
  }

  // Brand short name for the masked card readouts (falls back to 'Card' for unknown rails).
  const brand = RAILS[ctx.rail]?.name ?? 'Card';

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Issue New Refund"
        sub="Create an RMA claim, authorize customer return reversals, or issue discretionary ledger refunds across supported payment rails."
        actions={
          <>
            <button onClick={onCancel} className={T.ghostBtn}>
              Cancel
            </button>
            <button onClick={() => commit('draft')} className={T.outlineBtn}>
              <Download className="w-3.5 h-3.5" />
              Save as Draft
            </button>
            <button onClick={() => commit('issue')} className={T.solidBtn}>
              Authorize &amp; Process Refund
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* ============================================ LEFT · WIZARD STEPS */}
        <div className="xl:col-span-8 space-y-6">
          <Step
            n={1}
            title="Target Order Selection"
            aside={
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-extrabold uppercase tracking-wider">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Verified Captured
              </span>
            }
          >
            <p className={T.microLabel}>Select Order / RMA Context</p>
            <div className="relative mt-2">
              <button
                type="button"
                onClick={() => setPicker((v) => !v)}
                className="w-full flex items-center justify-between gap-3 px-3.5 py-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">
                    {order.num} — {order.customer} ({order.email.split('@')[0]} {brand} •••• {ctx.last4})
                  </span>
                </span>
                <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${picker ? 'rotate-180' : ''}`} />
              </button>
              {picker && (
                <div className="absolute z-30 mt-2 w-full bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
                  <div className="p-2 border-b border-slate-100">
                    <input
                      autoFocus
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search order #, customer or email…"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#094777]/15"
                    />
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                    {results.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => reset(o.id)}
                        className={`w-full text-left px-3.5 py-2.5 hover:bg-slate-50 cursor-pointer ${o.id === order.id ? 'bg-[#094777]/[0.04]' : ''}`}
                      >
                        <span className="block text-[11px] font-bold text-slate-800">
                          {o.num} — {o.customer}
                        </span>
                        <span className="block text-[10px] text-slate-500 mt-0.5">
                          {o.date} · {fmtLkr2(o.total)} · {o.lines.length} {o.lines.length === 1 ? 'line' : 'lines'}
                        </span>
                      </button>
                    ))}
                    {results.length === 0 && <p className="px-3.5 py-4 text-[11px] text-slate-500">No captured order matches “{query}”.</p>}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/60 p-4">
              <div className="flex items-start gap-3">
                <span className={`w-9 h-9 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${order.avatarTone}`}>{order.initials}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">{order.customer}</span>
                    {tier && <span className="text-[10px] font-extrabold text-[#094777] bg-[#094777]/10 rounded px-1.5 py-0.5">{tier.replace(' T', ' Tier ')}</span>}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    {order.email} • +94 77 {100 + (order.total % 899)} {String(1000 + (order.total % 8999))} {String(1000 + (order.items * 137) % 8999)}
                  </p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3">
                {[
                  ['ORDER DATE', order.date, 'text-slate-800'],
                  ['TOTAL CAPTURED', fmtLkr2(order.total), 'text-[#094777]'],
                  ['PAYMENT RAIL', `${GATEWAY_NAME[ctx.gateway] ?? ctx.gateway} (${brand} •••• ${ctx.last4})`, 'text-emerald-700'],
                ].map(([label, value, tone]) => (
                  <div key={label}>
                    <p className={T.label}>{label}</p>
                    <p className={`text-[11px] font-bold mt-1 ${tone}`}>{value}</p>
                  </div>
                ))}
              </div>
            </div>
          </Step>

          <Step
            n={2}
            title="Select Items & Restock Allocation"
            aside={<span className="text-[11px] text-slate-500">{selected.length} of {rows.length} items selected for return</span>}
          >
            <div className={T.scroll}>
              <table className={`${T.table} min-w-[720px]`}>
                <thead className={T.thead}>
                  <tr className={T.headRow}>
                    <th className={T.thLead}>
                      <CheckRow
                        on={selected.length === rows.length && rows.length > 0}
                        title={selected.length === rows.length ? 'Deselect all items' : 'Select all items'}
                        onClick={() => {
                          const selectAll = selected.length !== rows.length;
                          setSkip(Object.fromEntries(rows.map((_, i) => [`${order.id}-${i}`, !selectAll])));
                        }}
                      />
                    </th>
                    <th className={T.th}>Item Details</th>
                    <th className={T.th}>Unit Price</th>
                    <th className={T.th}>Return Reason</th>
                    <th className={T.thTrail}>Restock Location</th>
                  </tr>
                </thead>
                <tbody className={T.tbody}>
                  {rows.map((l, i) => {
                    const key = `${order.id}-${i}`;
                    const on = !skip[key];
                    // QA Hold / Write Off destinations force an inspection note instead of instant restock.
                    const qa = /QA Hold|Write Off/.test(l.restock);
                    return (
                      <tr key={`${l.sku}-${i}`} className={`${T.row} ${on ? T.rowOn : 'opacity-60'}`}>
                        <td className={T.tdLead}>
                          <CheckRow on={on} onClick={() => setSkip((p) => ({ ...p, [key]: on }))} />
                        </td>
                        <td className={T.td}>
                          <p className="text-xs font-bold text-slate-900">{l.name}</p>
                          <p className="text-[10px] text-slate-500 mt-0.5">
                            {l.variant} • SKU: {l.sku}
                          </p>
                          <p className="text-[10px] font-bold text-slate-600 mt-1">Qty: {l.qty}</p>
                          <p className={`text-[10px] font-semibold mt-1 ${REASONS[l.reason].evidenceTone}`}>{REASONS[l.reason].evidence}</p>
                        </td>
                        <td className={`${T.td} font-bold text-slate-900 whitespace-nowrap`}>{fmtLkr2(l.unit)}</td>
                        <td className={T.td}>
                          <select
                            value={l.reason}
                            onChange={(e) => setReasons((p) => ({ ...p, [key]: e.target.value as ReasonKey }))}
                            className={`${T.select} w-full max-w-[170px]`}
                          >
                            {REASON_KEYS.map((k) => (
                              <option key={k} value={k}>
                                {REASONS[k].label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className={`${T.tdTrail}`}>
                          <select
                            value={l.restock}
                            onChange={(e) => setRestocks((p) => ({ ...p, [key]: e.target.value }))}
                            className={`${T.select} w-full max-w-[190px]`}
                          >
                            {RESTOCK_OPTIONS.map((o) => (
                              <option key={o} value={o}>
                                {o}
                              </option>
                            ))}
                          </select>
                          <p className={`text-[10px] font-bold mt-1 ${qa ? 'text-amber-600' : 'text-emerald-600'}`}>
                            {qa ? 'QA Inspection required' : 'Immediate restock ready'}
                          </p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Step>

          <Step n={3} title="Refund Type & Financial Calculation" aside={<span className="text-[11px] text-slate-500">Auto-calculated with pro-rated taxes</span>}>
            <div className="grid sm:grid-cols-3 gap-3">
              {(
                [
                  ['full', 'Full Items Value', `${fmtLkr2(math.subtotal)} selected items`],
                  ['partial', 'Partial Adjustment', 'Specify custom deduction'],
                  ['credit', 'Store Credit Only', `+${Math.round(CREDIT_BONUS * 100)}% goodwill voucher`],
                ] as [Mode, string, string][]
              ).map(([k, label, hint]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setMode(k);
                    if (k === 'credit') setRail('credit');
                    else if (rail === 'credit') setRail('original');
                    if (k !== 'partial') setDeduction(0);
                  }}
                  className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                    mode === k ? 'border-[#094777] bg-[#094777]/[0.04] ring-2 ring-[#094777]/15' : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{label}</span>
                    <span className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${mode === k ? 'border-[#094777] bg-[#094777]' : 'border-slate-300'}`}>
                      {mode === k && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </span>
                  </span>
                  <span className="block text-[10px] text-slate-500 mt-1.5">{hint}</span>
                </button>
              ))}
            </div>

            <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-1 divide-y divide-slate-100">
              <CalcRow label="Selected Items Subtotal:" value={fmtLkr2(math.subtotal)} />
              <CalcRow label={`Pro-rated VAT / Sales Tax (${Math.round(VAT_RATE * 100)}%):`} value={`+ ${fmtLkr2(math.tax)}`} tone="text-slate-800" />
              {math.discount > 0 && (
                <CalcRow
                  label={`Basket coupon credited at capture (${Math.round(couponRate * 100)}%):`}
                  value={`− ${fmtLkr2(math.discount)}`}
                  tone="text-rose-600"
                />
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="text-[11px] text-slate-600 flex items-center gap-2">
                  Refund Original Shipping Fee:
                  <span className="text-[10px] text-slate-400 line-through">({fmtLkr2(orderShipping)})</span>
                </span>
                <span className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShipBack((v) => !v)}
                    title={shipBack ? 'Exclude shipping from the credit' : 'Refund the original shipping fee'}
                    className={`w-9 h-5 rounded-full p-0.5 transition-colors cursor-pointer ${shipBack ? 'bg-[#094777]' : 'bg-slate-300'}`}
                  >
                    <span className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${shipBack ? 'translate-x-4' : ''}`} />
                  </button>
                  <span className={`text-[11px] font-bold ${shipBack ? 'text-emerald-600' : 'text-slate-400'}`}>{shipBack ? `+ ${fmtLkr2(math.shipping)}` : 'Excluded'}</span>
                </span>
              </div>
              <CalcRow
                label="Restocking & Merchant Handling Fee:"
                value={
                  math.handling === 0 ? (
                    <span className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 rounded px-1.5 py-0.5">Waived for VIP</span>
                      <span className="text-slate-400 line-through">{fmtLkr2(HANDLING_FEE)}</span>
                    </span>
                  ) : (
                    `− ${fmtLkr2(math.handling)}`
                  )
                }
                tone={math.handling === 0 ? 'text-slate-400' : 'text-rose-600'}
              />
              {mode === 'partial' && (
                <div className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="text-[11px] text-slate-600">Custom Deduction (goodwill retained):</span>
                  <input
                    type="number"
                    min={0}
                    value={deduction}
                    onChange={(e) => setDeduction(Math.max(0, Number(e.target.value) || 0))}
                    className="w-32 px-2.5 py-1.5 text-xs font-bold text-slate-900 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15"
                  />
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">Total Refund Amount</p>
                <p className="text-[10px] text-slate-500 mt-1">MAX AUTHORIZED ON THIS CHARGE: {fmtLkr2(order.total)}</p>
              </div>
              <div className="flex items-center gap-2 rounded-xl border-2 border-[#094777]/40 bg-white px-3 py-2">
                <span className="text-[11px] font-bold text-slate-500">LKR</span>
                <input
                  type="number"
                  value={math.total}
                  readOnly={mode !== 'partial'}
                  onChange={(e) => setTotal(Number(e.target.value) || 0)}
                  className={`w-36 text-right text-base font-extrabold text-slate-900 focus:outline-none ${mode === 'partial' ? '' : 'bg-transparent cursor-default'}`}
                />
              </div>
            </div>
            {overCaptured && (
              <p className="mt-2 flex items-center gap-1.5 text-[11px] font-bold text-rose-600">
                <AlertTriangle className="w-3.5 h-3.5" /> Credit requested is above the captured amount on {order.num}.
              </p>
            )}
          </Step>

          <Step n={4} title="Reason, Audit & Customer Communication">
            <label className="block">
              <span className="text-xs font-bold text-slate-700">
                Primary Settlement Reason <span className="text-rose-500">*</span>
              </span>
              <select value={reason} onChange={(e) => setReason(e.target.value as ReasonKey)} className={`${T.select} w-full mt-1.5`}>
                {REASON_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {REASONS[k].label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block mt-4">
              <span className="text-xs font-bold text-slate-700">Internal Operational Notes (Audit Log & Compliance)</span>
              <textarea
                value={internal}
                onChange={(e) => setInternal(e.target.value)}
                rows={3}
                placeholder="What did the hub QC team confirm? Reference any carrier case numbers…"
                className="mt-1.5 w-full px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15"
              />
              <span className="block text-right text-[10px] text-slate-400 mt-1">{internal.length} / 500 characters</span>
            </label>

            <div className="mt-2 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <label className="block flex-1">
                <span className="text-xs font-bold text-slate-700">Customer Email Note (Included in RMA Notification)</span>
                <textarea
                  value={emailNote}
                  onChange={(e) => setEmailNote(e.target.value)}
                  rows={3}
                  placeholder="Hi {{first_name}}, we have approved your return…"
                  className="mt-1.5 w-full px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15"
                />
              </label>
              <button type="button" onClick={() => setSendPdf((v) => !v)} className="flex items-start gap-2 pt-6 text-left cursor-pointer shrink-0">
                <span className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${sendPdf ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-300 text-transparent'}`}>
                  <Check className="w-3 h-3" />
                </span>
                <span className="text-[11px] text-slate-600 max-w-[160px]">Send Credit Note PDF &amp; Return Label</span>
              </button>
            </div>
          </Step>
        </div>

        {/* ============================================ RIGHT · ROUTING + POLICY */}
        <div className="xl:col-span-4 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
            <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
              <h3 className={T.microLabel}>Destination Rail Routing</h3>
              <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#094777] bg-[#094777]/10 px-1.5 py-0.5 rounded">Instant Rail</span>
            </div>
            <div className="space-y-2.5">
              <RailOption
                on={rail === 'original'}
                onClick={() => pick('original')}
                title={`Original Payment Rail (${GATEWAY_NAME[ctx.gateway] ?? ctx.gateway})`}
                chip="Reversible"
                chipTone="bg-emerald-50 text-emerald-700"
                body="Instant ledger reversal. Zero gateway processing fees."
                right={`${brand} •••• ${ctx.last4}`}
              >
                <span className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 rounded px-1.5 py-0.5">Auth Code: {authCodeFor(seed(`${order.id}-pay`))}</span>
                  <span className="text-[10px] font-semibold text-slate-500">Latency: {REFUND_SNAPSHOT.relay}ms</span>
                </span>
              </RailOption>
              <RailOption
                on={rail === 'credit'}
                onClick={() => pick('credit')}
                title="Aéthos Store Credit / Voucher"
                chip="+5% Bonus"
                chipTone="bg-indigo-50 text-indigo-700"
                body={`Issue digital wallet funds instantly with 365-day expiry. Adds ${fmtLkr2(math.creditBonus)} goodwill on top.`}
                right={null}
              />
              <RailOption
                on={rail === 'bank'}
                onClick={() => pick('bank')}
                title="Direct Bank Transfer"
                chip="Manual Recon"
                chipTone="bg-slate-100 text-slate-600"
                body="Commercial Bank LK (Requires IBAN / Swift validation)."
                right={null}
              >
                {rail === 'bank' && (
                  <span className="mt-3 grid grid-cols-2 gap-2">
                    <input
                      value={iban}
                      onChange={(e) => setIban(e.target.value.toUpperCase())}
                      placeholder="IBAN LC00…"
                      className="px-2.5 py-2 text-[11px] font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#094777]/15"
                    />
                    <input
                      value={swift}
                      onChange={(e) => setSwift(e.target.value.toUpperCase())}
                      placeholder="BIC / SWIFT"
                      className="px-2.5 py-2 text-[11px] font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#094777]/15"
                    />
                  </span>
                )}
              </RailOption>
            </div>
            <button
              type="button"
              onClick={() =>
                showToast(
                  `Webhook relay re-pinged · healthy in ${REFUND_SNAPSHOT.relay}ms · ${REFUND_SNAPSHOT.reconciled}% of settlements reconciled.`
                )
              }
              className="mt-3 w-full flex items-center gap-2 rounded-xl bg-slate-50 border border-slate-100 px-3 py-2.5 text-[11px] text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Webhook Relay: <span className="font-bold text-slate-800">Healthy ({REFUND_SNAPSHOT.relay}ms)</span> • Reconciled Rate:{' '}
                <span className="font-bold text-slate-800">{REFUND_SNAPSHOT.reconciled}%</span>
              </span>
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
            <h3 className={`${T.microLabel} pb-3 mb-3 border-b border-slate-100`}>Policy &amp; Compliance Guardrails</h3>
            <div className="space-y-3.5">
              <Guardrail
                ok={days <= RETURN_WINDOW_DAYS}
                title="Return Window Compliance"
                body={`Ordered ${days} days ago. ${days <= RETURN_WINDOW_DAYS ? `Well within ${RETURN_WINDOW_DAYS}-day corporate return policy.` : `Outside the ${RETURN_WINDOW_DAYS}-day corporate return policy — director override required.`}`}
              />
              <Guardrail
                ok={chargebacks === 0}
                title={`Fraud & Radar Risk: ${risk}% (${risk < 0.5 ? 'Very Low' : risk < 1.5 ? 'Moderate' : 'Elevated'})`}
                body={`Stripe Radar verified. ${chargebacks} active ${chargebacks === 1 ? 'chargeback' : 'chargebacks'} on customer account.`}
              />
              <Guardrail
                ok={!needsDual}
                title="Dual-Approval Threshold Check"
                body={
                  needsDual
                    ? `Amount > ${fmtLkr2(DUAL_APPROVAL_LKR)} requires a second Super Admin counter-signature. This session is signed as ${ACTOR}; the second signature has to come from a different clearance holder.`
                    : `Within single-operator authority up to ${fmtLkr2(DUAL_APPROVAL_LKR)}.`
                }
              />
            </div>
          </div>

          <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-[#0b4c7f] via-[#094777] to-[#062b49] shadow-md">
            <div className="flex items-start justify-between gap-2">
              <span className="text-[9px] font-bold uppercase tracking-wider text-white/60">Cryptographic Preview</span>
              <span className="text-[9px] font-mono text-white/70 bg-white/10 rounded px-1.5 py-0.5">{audit}</span>
            </div>
            <h3 className="text-sm font-bold mt-1">Immutable Ledger Impact</h3>

            <div className="mt-4 flex flex-wrap items-center gap-2 text-[10px] font-bold">
              <span className="text-white/70">
                Order:
                <span className="block text-white">Active</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-white/40" />
              <span className="text-white/70">
                RMA
                <span className="block text-amber-300">{nextId}</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-white/40" />
              <span className="text-white/70">
                Ledger
                <span className="block text-emerald-300">Settled</span>
              </span>
            </div>

            <div className="mt-4 space-y-2 text-[11px] border-t border-white/10 pt-3">
              <ImpactRow label="Net Ledger Adjustment:" value={`− ${fmtLkr2(math.total)}`} tone="text-rose-300" />
              <ImpactRow
                label="Restocked Inventory SKUs:"
                value={`${selected.length} ${selected.length === 1 ? 'SKU' : 'SKUs'} (${selected.map((l) => l.bin).join(', ') || 'none'})`}
              />
              <ImpactRow label="Assigned Fulfillment Center:" value={`${(selected[0]?.restock ?? 'Colombo Central').split(' · ')[0]} Hub`} />
              <ImpactRow label="Customer Notification Dispatch:" value={sendPdf ? 'Automated Email + PDF Slip' : 'Suppressed by operator'} tone={sendPdf ? 'text-emerald-300' : 'text-white/60'} />
            </div>

            <button
              type="button"
              onClick={() => commit('issue')}
              className="mt-4 w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#2f6bed] hover:bg-[#2a61d2] text-white text-xs font-bold cursor-pointer transition-colors"
            >
              <Lock className="w-3.5 h-3.5" />
              Issue Refund ({fmtLkr2(math.total)})
            </button>
            <p className="mt-2.5 flex items-center justify-center gap-1.5 text-[10px] text-white/60">
              <ShieldCheck className="w-3 h-3" />
              Generates cryptographically signed audit ledger log
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ policy panel rows

// ok=false flips a guardrail to the amber 'override required' warning (window, chargeback, dual-approval).
function Guardrail({ ok, title, body }: { ok: boolean; title: string; body: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className={`mt-0.5 w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${ok ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
        {ok ? <Check className="w-2.5 h-2.5" /> : <AlertTriangle className="w-2.5 h-2.5" />}
      </span>
      <span className="min-w-0">
        <span className="block text-[11px] font-bold text-slate-800">{title}</span>
        <span className="block text-[10px] text-slate-500 mt-0.5 leading-snug">{body}</span>
      </span>
    </div>
  );
}

function ImpactRow({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-white/60">{label}</span>
      <span className={`font-bold text-right ${tone ?? 'text-white'}`}>{value}</span>
    </div>
  );
}
