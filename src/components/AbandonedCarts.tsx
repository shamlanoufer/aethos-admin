// Abandoned Cart Report screen of the admin console, rendered by the Dashboard shell
// (activeNav === 'Abandoned Carts'). Filterable session table with KPI cards, bulk chase actions,
// an order-evidenced recovery dialog, a per-session detail modal, CSV/JSON export and saved campaign
// drafts; "Create Recovery Campaign" swaps in the RecoveryCampaign wizard. All carts come from
// abandonedData.ts plus local state, and every accepted recovery reference comes from the order ledger.
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Eye,
  Percent,
  Plus,
  RotateCw,
  Search,
  Send,
  ShoppingCart,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  BulkBar,
  BulkButton,
  CancelButton,
  CheckRow,
  Chip,
  CopyButton,
  EmptyRow,
  FilterPill,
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
import { HUBS, Order, PAYMENT_META, PaymentStatus } from './ordersData';
import { allOrders } from './refundsData';
import { ACTOR, OPERATOR } from './operator';
import {
  CART_NOW,
  CART_SNAPSHOT,
  CampaignSpec,
  Cart,
  PILLS,
  RAIL_KEYS,
  SIGNAL_KEYS,
  SIGNAL_META,
  STAGE_META,
  Bucket,
  cartPeriods,
  cartValueBands,
  campaignId,
  funnelFor,
  initialCarts,
  measure,
  railBadge,
  resumeLink,
  stampOf,
  fmtLkr2,
} from './abandonedData';
import RecoveryCampaign from './RecoveryCampaign';

// ------------------------------------------------------------------ component contract and list constants

interface Props {
  showToast: (msg: string) => void;
  /** Orders-screen handoff used by the "Converts to #ORD" deep link on recovered carts. */
  onOpenOrder: (orderId: string) => void;
}

// Column layout for CSV/JSON export; the value column ships raw whole LKR.
const EXPORT_COLUMNS: { key: string; label: string }[] = [
  { key: 'id', label: 'Cart ID' },
  { key: 'session', label: 'Session ID' },
  { key: 'customer', label: 'Customer' },
  { key: 'email', label: 'Email' },
  { key: 'items', label: 'Items' },
  { key: 'value', label: 'Cart Value (LKR)' },
  { key: 'rail', label: 'Payment Intent' },
  { key: 'stage', label: 'Funnel Stage' },
  { key: 'signal', label: 'Recovery Signal' },
  { key: 'updated', label: 'Last Updated' },
];

const shortName = (name: string) => name.split(' ').slice(0, 2).join(' ');

const itemsSummary = (c: Cart) => `${c.items} ${c.items === 1 ? 'item' : 'items'}`;

/** A completed checkout a recovery claim can be bound to, read off the real order ledger. */
interface Lead {
  id: string;
  num: string;
  total: number;
  items: number;
  date: string;
  payment: PaymentStatus;
}

const toLead = (o: Order): Lead => ({ id: o.id, num: o.num, total: o.total, items: o.items, date: o.date, payment: o.payment });

/** A settled checkout converts exactly one session, so whichever cart already holds an order claims it. */
const claimedBy = (orderId: string, carts: Cart[]) => carts.find((c) => c.bucket === 'recovered' && c.orderId === orderId);

/**
 * Only a settled order carrying this session's customer email can convert it, so the ledger itself
 * decides which references the recovery dialog will accept.
 */
const settledOrders = (cart: Cart, carts: Cart[]): Lead[] =>
  allOrders()
    .filter((o) => o.email.toLowerCase() === cart.email.toLowerCase() && (o.payment === 'paid' || o.payment === 'refunded') && !claimedBy(o.id, carts))
    .map(toLead);

/** Ledger-side explanation for a reference the recovery dialog refuses. */
const rejectReason = (num: string, cart: Cart, carts: Cart[]): string => {
  const order = allOrders().find((o) => o.num === num);
  if (!order) return `${num} is not in the order ledger.`;
  if (order.payment !== 'paid' && order.payment !== 'refunded')
    return `${order.num} shows ${PAYMENT_META[order.payment].label.toLowerCase()} — nothing was captured, so it cannot convert a session.`;
  if (order.email.toLowerCase() !== cart.email.toLowerCase())
    return `${order.num} belongs to ${order.customer}, not ${cart.customer}; a recovery binds a session to its own customer's checkout.`;
  const claim = claimedBy(order.id, carts);
  if (claim) return `${order.num} is already recorded against ${claim.id}; one settled checkout converts one session.`;
  return '';
};

// Tolerates the ledger form (#ORD-9824) and the bare digits an operator copies from a support ticket.
const orderRef = (raw: string) => {
  const digits = raw.replace(/[^0-9]/g, '');
  return digits ? `#ORD-${digits}` : '';
};

// ------------------------------------------------------------------ report list screen

export default function AbandonedCarts({ showToast, onOpenOrder }: Props) {
  // Filters, search, paging and selection state; 'view'/'draft' are the wizard handoff and 'snap' the KPI snapshot.
  const [carts, setCarts] = useState<Cart[]>(() => initialCarts());
  const [snap, setSnap] = useState({ ...CART_SNAPSHOT });
  const [view, setView] = useState<'list' | 'campaign'>('list');
  const [draft, setDraft] = useState<CampaignSpec | null>(null);
  const [drafts, setDrafts] = useState<{ spec: CampaignSpec; reach: number }[]>([]);
  const [q, setQ] = useState('');
  const [band, setBand] = useState('all');
  const [signal, setSignal] = useState('all');
  const [period, setPeriod] = useState('all');
  const [pill, setPill] = useState<'all' | Bucket>('all');
  const [stage, setStage] = useState('all');
  const [rail, setRail] = useState('all');
  const [hub, setHub] = useState('all');
  const [vipOnly, setVipOnly] = useState(false);
  const [couponOnly, setCouponOnly] = useState(false);
  const [untouchedOnly, setUntouchedOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(7);
  const [detail, setDetail] = useState<Cart | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  // Recovery dialog target, frozen with its accepted order references so the ledger cannot shift mid-form.
  const [recover, setRecover] = useState<{ cart: Cart; leads: Lead[] } | null>(null);

  // ------------------------------------------------------------------ derived rows: pills, filters, paging

  // Per-bucket tallies shown on the filter pills; 'all' is the whole ledger.
  const pillCounts = useMemo(() => {
    const acc: Record<string, number> = { all: carts.length };
    PILLS.forEach((p) => {
      if (p.key !== 'all') acc[p.key] = carts.filter((c) => c.bucket === p.key).length;
    });
    return acc;
  }, [carts]);

  // Combined predicate: pill, LKR value band, signal, stage, rail, hub and the three toggles, then a
  // recency window measured from the later of ts/touchTs back against CART_NOW, and free-text search
  // over ids, order number, customer, email and every line name/SKU.
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const test = cartValueBands.find((b) => b.key === band)?.test ?? (() => true);
    const hours = cartPeriods.find((p) => p.key === period)?.hours ?? 0;
    return carts.filter((c) => {
      if (pill !== 'all' && c.bucket !== pill) return false;
      if (!test(c)) return false;
      if (signal !== 'all' && c.signal !== signal) return false;
      if (stage !== 'all' && c.stage !== stage) return false;
      if (rail !== 'all' && c.rail !== rail) return false;
      if (hub !== 'all' && c.hub !== hub) return false;
      if (vipOnly && !c.tier) return false;
      if (couponOnly && !c.coupon) return false;
      if (untouchedOnly && c.touchTs !== null) return false;
      if (hours && CART_NOW - Math.max(c.ts, c.touchTs ?? 0) > hours * 3600000) return false;
      if (needle) {
        const hay = `${c.id} ${c.session} ${c.orderNum ?? ''} ${c.customer} ${c.email} ${c.lines.map((l) => `${l.name} ${l.sku}`).join(' ')}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [carts, q, band, signal, period, pill, stage, rail, hub, vipOnly, couponOnly, untouchedOnly]);

  // Clamp the page index after a filter change shrinks the result set.
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, pages);
  const rows = filtered.slice((safePage - 1) * perPage, safePage * perPage);
  // Header checkbox is on only when every row on the current page is already selected.
  const allOnPage = rows.length > 0 && rows.every((r) => selected.includes(r.id));
  const selectedCarts = carts.filter((c) => selected.includes(c.id));
  // Badge count for the "More Filters" popover: how many advanced predicates are active.
  const extraCount = (stage !== 'all' ? 1 : 0) + (rail !== 'all' ? 1 : 0) + (hub !== 'all' ? 1 : 0) + (vipOnly ? 1 : 0) + (couponOnly ? 1 : 0) + (untouchedOnly ? 1 : 0);
  // Ledger footer: LKR value of every session not yet recovered.
  const atRisk = useMemo(() => carts.filter((c) => c.bucket !== 'recovered').reduce((s, c) => s + c.value, 0), [carts]);
  // A session that already converted is no longer recoverable, so the headline card walks the same predicate.
  const recoverable = carts.length - (pillCounts.recovered ?? 0);

  // ------------------------------------------------------------------ operator actions

  const reset = () => {
    setQ('');
    setBand('all');
    setSignal('all');
    setPeriod('all');
    setPill('all');
    setStage('all');
    setRail('all');
    setHub('all');
    setVipOnly(false);
    setCouponOnly(false);
    setUntouchedOnly(false);
    setPage(1);
  };

  const toggle = (id: string) => setSelected((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  /** Any operator touch re-stamps the session so "Last Updated" reflects the action. */
  const patch = (ids: string[], fn: (c: Cart) => Cart, verb: string) => {
    const hit = carts.filter((c) => ids.includes(c.id));
    if (hit.length === 0) {
      showToast(`Nothing to ${verb.toLowerCase()} · no session is selected.`);
      return;
    }
    setCarts((list) => list.map((c) => (ids.includes(c.id) ? { ...fn(c), ago: 'Just now', updatedSub: stampOf(CART_NOW), touchTs: CART_NOW } : c)));
    setSelected([]);
    setDetail(null);
    showToast(`${verb} · ${fmtInt(hit.length)} ${hit.length === 1 ? 'session' : 'sessions'} updated.`);
  };

  // A recovery binds one session to one completed order, so the bulk control arms only for a single
  // selected session whose customer already has an unclaimed settled checkout on the ledger; `recoverHint`
  // is what the disabled button tells the operator instead.
  const recoverTarget = useMemo(() => {
    if (selected.length !== 1) return null;
    const cart = carts.find((c) => c.id === selected[0]);
    if (!cart || cart.bucket === 'recovered' || settledOrders(cart, carts).length === 0) return null;
    return cart;
  }, [selected, carts]);

  const recoverHint =
    selected.length > 1
      ? 'One session at a time · each recovery binds its own order reference.'
      : carts.find((c) => c.id === selected[0])?.bucket === 'recovered'
      ? 'This session already converts to an order.'
      : 'No unclaimed settled checkout in the ledger carries this customer, so there is nothing to bind this session to.';

  // Same rule inside the session inspector: the recovery button only appears when there is an order to bind.
  const detailLeads = useMemo(() => (detail && detail.bucket !== 'recovered' ? settledOrders(detail, carts) : []), [detail, carts]);

  /** The evidenced write: the basket stays as it was, the session gains the order it turned into. */
  const recordRecovery = (cart: Cart, lead: Lead) => {
    patch(
      [cart.id],
      (c) => ({ ...c, bucket: 'recovered', signal: 'recovered', orderId: lead.id, orderNum: lead.num, note: `Converted to ${lead.num} · recorded by ${OPERATOR.short}` }),
      'Recovery recorded'
    );
    setRecover(null);
  };

  // Blob + throwaway anchor trick: the browser writes the file locally, nothing is fetched.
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

  const exportRows = (list: Cart[], format: 'csv' | 'json', name: string) => {
    if (list.length === 0) {
      showToast('Nothing to export · the current selection is empty.');
      return;
    }
    // Per-column cell picker; stage and signal print their human meta labels, value ships whole LKR.
    const cell = (c: Cart, key: string) =>
      key === 'id'
        ? c.id
        : key === 'session'
        ? c.session
        : key === 'customer'
        ? c.customer
        : key === 'email'
        ? c.email
        : key === 'items'
        ? String(c.items)
        : key === 'value'
        ? String(c.value)
        : key === 'rail'
        ? c.railLabel
        : key === 'stage'
        ? STAGE_META[c.stage].title
        : key === 'signal'
        ? SIGNAL_META[c.signal].label
        : c.updatedSub;
    // JSON re-keys rows to the header labels; CSV quotes every cell and doubles inner quotes.
    if (format === 'json') {
      download(JSON.stringify(list.map((c) => Object.fromEntries(EXPORT_COLUMNS.map((k) => [k.key, cell(c, k.key)]))), null, 2), `${name}.json`, 'application/json');
    } else {
      const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
      download([EXPORT_COLUMNS.map((k) => esc(k.label)).join(','), ...list.map((c) => EXPORT_COLUMNS.map((k) => esc(cell(c, k.key))).join(','))].join('\n'), `${name}.csv`, 'text/csv;charset=utf-8');
    }
    showToast(`Exported ${fmtInt(list.length)} abandoned ${list.length === 1 ? 'cart' : 'carts'} as ${format.toUpperCase()}.`);
  };

  // Wizard commit: step 1 dispatches at once - the audience flips to email/sent, and the fresh touchTs
  // parks each session inside the fatigue window until the later steps come due.
  const launch = (spec: CampaignSpec, ids: string[]) => {
    const id = campaignId(spec.name);
    setCarts((list) =>
      list.map((c) =>
        ids.includes(c.id)
          ? {
              ...c,
              bucket: 'email' as Bucket,
              signal: 'sent' as const,
              ago: 'Just now',
              updatedSub: stampOf(CART_NOW),
              touchTs: CART_NOW,
              emails: c.emails + 1,
              // The note claims SMS only when the spec has an SMS channel, so the counter moves with it.
              sms: spec.channels.sms ? c.sms + 1 : c.sms,
              note: `${id} step 1 dispatched · ${spec.channels.sms ? 'email + SMS' : 'email only'}`,
            }
          : c
      )
    );
    setDrafts((d) => d.filter((x) => x.spec.name !== spec.name));
    setDraft(null);
    setView('list');
    setPage(1);
    // Step 1 is all this console writes - the remaining steps only exist as a schedule, and the KPI
    // snapshot stays as the mock's month-to-date figures - so the toast says exactly that.
    const later = spec.steps.length - 1;
    showToast(
      `${id} launched · step 1 of ${fmtInt(spec.steps.length)} dispatched to ${fmtInt(ids.length)} ${ids.length === 1 ? 'session' : 'sessions'}${
        later > 0 ? ` · the remaining ${fmtInt(later)} ${later === 1 ? 'step' : 'steps'} are scheduled, not sent` : ''
      }.`
    );
  };

  // Drafts keep their audience criteria; reach is priced now and frozen onto the draft card.
  const saveDraft = (spec: CampaignSpec) => {
    const reach = measure(carts, spec).reach;
    setDrafts((d) => [{ spec, reach }, ...d.filter((x) => x.spec.name !== spec.name)]);
    setView('list');
    showToast(`${campaignId(spec.name)} saved as a draft · ${fmtInt(reach)} sessions staged for review.`);
  };

  // The wizard replaces the whole screen; a non-null draft resumes a saved campaign, null starts fresh.
  if (view === 'campaign') {
    return (
      <RecoveryCampaign
        showToast={showToast}
        carts={carts}
        initial={draft}
        onCancel={() => {
          setDraft(null);
          setView('list');
          showToast('Returned to the abandoned cart report · no campaign was dispatched.');
        }}
        onSaveDraft={saveDraft}
        onLaunch={launch}
      />
    );
  }

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Abandoned Cart Report"
        sub="Filter, analyze, and recover uncompleted customer checkout sessions."
        actions={
          <>
            <button onClick={() => setExportOpen(true)} className={T.outlineBtn}>
              <Download className="w-3.5 h-3.5" />
              Export Report
            </button>
            <button
              onClick={() => {
                setDraft(null);
                setView('campaign');
              }}
              className={T.solidBtn}
            >
              <Plus className="w-3.5 h-3.5" />
              Create Recovery Campaign
            </button>
          </>
        }
      />

      {/* ------------------------------------------------------------------ KPI snapshot cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Kpi
          label="TOTAL ABANDONED (MTD)"
          unit="LKR"
          value={fmtInt(snap.abandoned)}
          trend={{ dir: 'up', text: '+12.4%' }}
          sub="vs lastmonth"
          spark={[38, 46, 41, 55, 49, 63, 58, 74]}
        />
        <Kpi label="RECOVERABLE SESSIONS" value={fmtInt(recoverable)} unit="Carts" sub={`${fmtInt(pillCounts.high ?? 0)} flagged for instant reachout`} />
        <Kpi
          label="RECOVERY RATE"
          prefix={`+${snap.rateDelta}%`}
          value={`${snap.rate}%`}
          sub={`Above benchmark · ${fmtInt(snap.savedThisWeek)} saved this week`}
        />
        <Kpi label="POTENTIAL REVENUE AT RISK" unit="LKR" value={fmtInt(snap.atRisk)} sub={`Active window · Avg cart: LKR ${fmtInt(snap.avgCart)}`} dot="bg-rose-500" tone="rose" />
      </div>

      {/* ------------------------------------------------------------------ bucket pills and auto-recovery engine toggle */}
      <div className={T.pad}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {PILLS.map((p) => (
              <FilterPill
                key={p.key}
                label={p.label}
                count={pillCounts[p.key] ?? 0}
                on={pill === p.key}
                onClick={() => {
                  setPill(p.key);
                  setPage(1);
                }}
              />
            ))}
          </div>
          <button
            onClick={() => {
              // Latency cycles deterministically off the old value; no real webhook is pinged.
              setSnap((s) => ({ ...s, engineActive: !s.engineActive, latency: 4 + ((s.latency * 7) % 40) }));
              showToast(snap.engineActive ? 'Auto-Recovery Engine paused · sessions will queue for manual release.' : `Auto-Recovery Engine active · webhooks re-pinged in ${4 + ((snap.latency * 7) % 40)}ms.`);
            }}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] cursor-pointer hover:bg-slate-100"
            title="Toggle the automated recovery engine"
          >
            <span className={`w-1.5 h-1.5 rounded-full ${snap.engineActive ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
            <span className="text-slate-500">Auto-Recovery Engine:</span>
            <b className="text-slate-900">{snap.engineActive ? 'Active' : 'Paused'}</b>
            <span className="text-slate-300">·</span>
            <span className="text-slate-500">Latency {snap.latency}ms</span>
          </button>
        </div>
      </div>

      {/* ------------------------------------------------------------------ saved drafts (cards keyed by campaign id + name) */}
      {drafts.length > 0 && (
        <div className={T.pad}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className={T.microLabel}>Saved recovery campaigns</p>
            <span className="text-[10px] text-slate-400">Drafts keep their audience criteria until launch.</span>
          </div>
          <div className="mt-3 grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {drafts.map((d) => (
              <div key={campaignId(d.spec.name) + d.spec.name} className="rounded-xl border border-slate-200 p-3.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">{d.spec.name}</p>
                  <p className="text-[10px] text-slate-500 mt-1">
                    {campaignId(d.spec.name)} · {fmtInt(d.reach)} sessions · {d.spec.steps.length} {d.spec.steps.length === 1 ? 'step' : 'steps'}
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      onClick={() => {
                        setDraft(d.spec);
                        setView('campaign');
                      }}
                      className="text-[10px] font-bold text-[#094777] hover:underline cursor-pointer"
                    >
                      Resume
                    </button>
                    <button onClick={() => setDrafts((p) => p.filter((x) => x !== d))} className="text-[10px] font-bold text-slate-400 hover:text-rose-600 cursor-pointer">
                      Discard
                    </button>
                  </div>
                </div>
                <span className="w-7 h-7 rounded-lg bg-[#094777]/5 text-[#094777] flex items-center justify-center shrink-0">
                  <ShoppingCart className="w-3.5 h-3.5" />
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ search, value/signal/period selects and extra filters */}
      <div className={T.pad}>
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative lg:w-[320px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search cart ID, session, SKU or customer…"
              className={T.input}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
            <Select value={band} onChange={(v) => { setBand(v); setPage(1); }}>
              {cartValueBands.map((b) => (
                <option key={b.key} value={b.key}>
                  {b.label}
                </option>
              ))}
            </Select>
            <Select value={signal} onChange={(v) => { setSignal(v); setPage(1); }}>
              <option value="all">Recovery Status (All)</option>
              {SIGNAL_KEYS.map((k) => (
                <option key={k} value={k}>
                  {SIGNAL_META[k].label}
                </option>
              ))}
            </Select>
            <Select value={period} onChange={(v) => { setPeriod(v); setPage(1); }} icon>
              {cartPeriods.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </Select>
            <Popover
              button={
                <>
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  More Filters
                  {extraCount > 0 && <span className="ml-1 text-[10px] font-extrabold text-[#094777]">{extraCount}</span>}
                </>
              }
              title="More Filters"
              open={showFilters}
              onToggle={() => setShowFilters((o) => !o)}
            >
              <Select label="Funnel stage" value={stage} onChange={(v) => { setStage(v); setPage(1); }}>
                <option value="all">Any stage</option>
                {(['shipping', 'payment', 'cart'] as const).map((k) => (
                  <option key={k} value={k}>
                    {STAGE_META[k].title}
                  </option>
                ))}
              </Select>
              <Select label="Payment intent" value={rail} onChange={(v) => { setRail(v); setPage(1); }}>
                <option value="all">Any rail</option>
                {RAIL_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {k === 'paypal' ? 'PayPal Checkout' : k === 'apple' ? 'Apple Pay Intent' : k === 'google' ? 'Google Pay Intent' : k === 'bank' ? 'Bank Transfer Rail' : k === 'koko' ? 'Koko BNPL Intent' : k === 'mc' ? 'Mastercard' : k === 'amex' ? 'Amex Direct' : 'Visa Gateway'}
                  </option>
                ))}
              </Select>
              <Select label="Reservation hub" value={hub} onChange={(v) => { setHub(v); setPage(1); }}>
                <option value="all">All hubs</option>
                {HUBS.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </Select>
              <Toggle label="VIP members only" on={vipOnly} onChange={() => { setVipOnly((o) => !o); setPage(1); }} />
              <Toggle label="Coupon already applied" on={couponOnly} onChange={() => { setCouponOnly((o) => !o); setPage(1); }} />
              <Toggle label="Never chased" hint="Sessions with no recovery touch" on={untouchedOnly} onChange={() => { setUntouchedOnly((o) => !o); setPage(1); }} />
              {extraCount > 0 && (
                <button
                  onClick={() => {
                    setStage('all');
                    setRail('all');
                    setHub('all');
                    setVipOnly(false);
                    setCouponOnly(false);
                    setUntouchedOnly(false);
                    setPage(1);
                  }}
                  className="text-[11px] font-bold text-slate-500 hover:text-[#094777] cursor-pointer"
                >
                  Clear extra filters
                </button>
              )}
            </Popover>
            <button
              onClick={() => {
                setSnap((s) => ({ ...s, latency: 4 + ((s.latency * 7) % 40) }));
                showToast(`Session relay re-polled · ${fmtInt(carts.length)} carts synced in ${4 + ((snap.latency * 7) % 40)}ms.`);
              }}
              className={T.ghostBtn}
              title="Re-poll the checkout session relay"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------------ session table */}
      <div className={T.card}>
        <div className={T.scroll}>
          <table className={`${T.table} min-w-[1240px]`}>
            <thead className={T.thead}>
              <tr className={T.headRow}>
                <th className={T.thLead}>
                  <CheckRow
                    on={allOnPage}
                    title={allOnPage ? 'Deselect page' : 'Select page'}
                    onClick={() => setSelected((p) => (allOnPage ? p.filter((id) => !rows.some((r) => r.id === id)) : Array.from(new Set([...p, ...rows.map((r) => r.id)]))))}
                  />
                </th>
                <th className={T.th}>Cart ID &amp; Session</th>
                <th className={T.th}>Customer</th>
                <th className={T.th}>Items</th>
                <th className={T.th}>Value</th>
                <th className={T.th}>Last Updated</th>
                <th className={T.thTrail}>Actions</th>
              </tr>
            </thead>
            <tbody className={T.tbody}>
              {rows.map((c) => {
                const meta = SIGNAL_META[c.signal];
                const on = selected.includes(c.id);
                // Recovered rows print their money in emerald and link to the converted order.
                const recovered = c.bucket === 'recovered';
                return (
                  <tr key={c.id} className={`${T.row} ${on ? T.rowOn : ''}`}>
                    <td className={T.tdLead}>
                      <CheckRow on={on} onClick={() => toggle(c.id)} />
                    </td>
                    <td className={T.td}>
                      <span className="flex items-center gap-2">
                        <button onClick={() => setDetail(c)} className="text-xs font-extrabold text-slate-900 hover:underline cursor-pointer">
                          {c.id}
                        </button>
                        <Chip chip={meta.chip} dot={meta.dot}>
                          {meta.label}
                        </Chip>
                      </span>
                      {recovered && c.orderNum ? (
                        <button
                          onClick={() => c.orderId && onOpenOrder(c.orderId)}
                          className="flex items-center gap-1 text-[10px] font-bold text-emerald-600 hover:underline cursor-pointer mt-1"
                          title={`Open ${c.orderNum} in Orders`}
                        >
                          Converts to {c.orderNum}
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      ) : (
                        <p className="text-[10px] text-slate-400 mt-1">Session ID: {c.session}</p>
                      )}
                    </td>
                    <td className={T.td}>
                      <span className="flex items-center gap-2">
                        <span className={`w-7 h-7 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0 ${c.tone}`}>{c.initials}</span>
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-800 truncate max-w-[150px]">{c.customer}</span>
                            {c.tier && <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#094777] text-white">{c.tier}</span>}
                          </span>
                          <span className="block text-[10px] text-slate-400 truncate max-w-[180px]">{c.email}</span>
                        </span>
                      </span>
                    </td>
                    <td className={T.td}>
                      <span className="flex items-center gap-2">
                        <span className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex flex-col items-center justify-center shrink-0">
                          <b className="text-[11px] leading-none text-slate-900">{c.items}</b>
                          <span className="text-[8px] leading-none text-slate-500 mt-0.5">{c.items === 1 ? 'item' : 'items'}</span>
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold text-slate-800 truncate max-w-[220px]">{c.lines.map((l) => shortName(l.name)).join(', ')}</span>
                          <span className="block text-[10px] text-slate-400 truncate max-w-[220px]">{c.note}</span>
                        </span>
                      </span>
                    </td>
                    <td className={T.td}>
                      <p className={`text-xs font-extrabold whitespace-nowrap ${recovered ? 'text-emerald-600' : 'text-slate-900'}`}>{fmtLkr2(c.value)}</p>
                      <p className={`text-[10px] font-bold mt-0.5 ${recovered ? 'text-emerald-600' : 'text-slate-400'}`}>{c.railLabel}</p>
                    </td>
                    <td className={T.td}>
                      <p className="text-[11px] font-semibold text-slate-700 whitespace-nowrap">{c.ago}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5 whitespace-nowrap">{c.updatedSub}</p>
                    </td>
                    <td className={T.tdTrail}>
                      <button
                        onClick={() => setDetail(c)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-[11px] font-bold text-slate-700 cursor-pointer transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && <EmptyRow colSpan={7} title="No abandoned sessions match the current filters." hint="Widen the value band, clear the recovery status, or reset every filter." onReset={reset} />}
            </tbody>
          </table>
        </div>
        <div className={T.foot}>
          <span className={T.footText}>
            {filtered.length === 0
              ? 'No carts to display'
              : `Showing ${(safePage - 1) * perPage + 1} – ${Math.min(safePage * perPage, filtered.length)} of ${fmtInt(filtered.length)} abandoned ${
                  filtered.length === 1 ? 'cart' : 'carts'
                }`}
            <span className="inline-flex items-center gap-1.5 ml-3">
              <span className="text-slate-300">·</span>
              <span className={`w-1.5 h-1.5 rounded-full ${snap.engineActive ? 'bg-emerald-500' : 'bg-slate-400'}`} />
              Automated relay heartbeat ok
            </span>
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
            <span className="text-[11px] text-slate-500">
              Basket at risk in view: <b className="text-slate-800">{fmtLkr2(filtered.reduce((s, c) => s + c.value, 0)).replace('.00', '')}</b>
            </span>
            <span className="text-[11px] text-slate-500">
              Ledger total: <b className="text-slate-800">{fmtLkr2(atRisk).replace('.00', '')}</b>
            </span>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------------ bulk actions: chase buttons flip bucket/signal through patch(); recovery opens the evidence dialog */}
      {selected.length > 0 && (
        <BulkBar>
          {fmtInt(selected.length)} {selected.length === 1 ? 'session' : 'sessions'} selected
          <BulkButton onClick={() => patch(selected, (c) => ({ ...c, bucket: 'email', signal: 'sent', emails: c.emails + 1, note: 'Manual reminder dispatched · awaiting click' }), 'Reminder queued')}>
            Send Reminder
          </BulkButton>
          <BulkButton onClick={() => patch(selected, (c) => ({ ...c, bucket: 'discount', signal: 'promo', coupon: c.coupon ?? 'RECOVER-10-AUT', note: '10% voucher issued · awaiting redemption' }), 'Vouchers issued')}>
            Issue 10% Voucher
          </BulkButton>
          <BulkButton onClick={() => patch(selected, (c) => ({ ...c, bucket: 'high', signal: 'high', note: STAGE_META[c.stage].funnel }), 'Escalated to high priority')}>
            Escalate
          </BulkButton>
          <BulkButton
            tone="rose"
            disabled={recoverTarget === null}
            title={recoverTarget ? `Bind ${recoverTarget.id} to a settled checkout · one session per order` : recoverHint}
            onClick={() => {
              if (!recoverTarget) return;
              setRecover({ cart: recoverTarget, leads: settledOrders(recoverTarget, carts) });
            }}
          >
            Record Recovery
          </BulkButton>
          <BulkButton onClick={() => exportRows(selectedCarts, 'csv', `aethos-carts-selection-${selected.length}`)}>Export CSV</BulkButton>
          <BulkButton onClick={() => setSelected([])}>Clear</BulkButton>
        </BulkBar>
      )}

      {/* ------------------------------------------------------------------ detail modal: actions rerun patch() for this one id */}
      {detail && (
        <CartDetail
          cart={detail}
          onClose={() => setDetail(null)}
          showToast={showToast}
          onOpenOrder={onOpenOrder}
          onSend={() => patch([detail.id], (c) => ({ ...c, bucket: 'email', signal: 'sent', emails: c.emails + 1, note: 'Manual reminder dispatched · awaiting click' }), 'Reminder queued')}
          onVoucher={() => patch([detail.id], (c) => ({ ...c, bucket: 'discount', signal: 'promo', coupon: c.coupon ?? 'RECOVER-10-AUT', note: '10% voucher issued · awaiting redemption' }), 'Voucher issued')}
          onRecover={
            detailLeads.length > 0
              ? () => {
                  setRecover({ cart: detail, leads: detailLeads });
                  setDetail(null);
                }
              : undefined
          }
          onExport={() => exportRows([detail], 'csv', `aethos-${detail.id.replace('#', '')}`)}
        />
      )}

      {/* ------------------------------------------------------------------ recovery evidence dialog */}
      {recover && <RecoveryDialog cart={recover.cart} leads={recover.leads} carts={carts} onClose={() => setRecover(null)} onConfirm={(lead) => recordRecovery(recover.cart, lead)} />}

      {/* ------------------------------------------------------------------ export scope/format picker */}
      {exportOpen && (
        <ExportModal
          filteredCount={filtered.length}
          selectedCount={selected.length}
          pageCount={rows.length}
          total={carts.length}
          onClose={() => setExportOpen(false)}
          onRun={(scope, format) => {
            const list = scope === 'selected' ? selectedCarts : scope === 'page' ? rows : scope === 'all' ? carts : filtered;
            exportRows(list, format, `aethos-carts-${scope}-${new Date().toISOString().slice(0, 10)}`);
            setExportOpen(false);
          }}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------------------ detail

// Single-session inspector: telemetry cards, the held-basket table, the funnel trace and the resume link.
function CartDetail({
  cart,
  onClose,
  showToast,
  onOpenOrder,
  onSend,
  onVoucher,
  onRecover,
  onExport,
}: {
  cart: Cart;
  onClose: () => void;
  showToast: (m: string) => void;
  onOpenOrder: (id: string) => void;
  onSend: () => void;
  onVoucher: () => void;
  /** Present only when a settled checkout exists to bind this session to; see the parent's detailLeads. */
  onRecover?: () => void;
  onExport: () => void;
}) {
  const meta = SIGNAL_META[cart.signal];
  const stage = STAGE_META[cart.stage];
  const funnel = funnelFor(cart);
  const link = resumeLink(cart);

  return (
    <Modal title={`Abandoned Session ${cart.id}`} sub="Checkout telemetry, reserved basket and recovery position for this session." onClose={onClose} width="max-w-4xl">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Chip chip={meta.chip} dot={meta.dot}>
            {meta.label}
          </Chip>
          <Chip chip={stage.tagChip}>{stage.title}</Chip>
          {cart.tier && <Chip chip="bg-[#094777] text-white">{cart.tier}</Chip>}
          {cart.coupon && <Chip chip="bg-violet-50 text-violet-700">Coupon {cart.coupon}</Chip>}
          <span className="text-[11px] text-slate-400 ml-auto whitespace-nowrap">{cart.stamp}</span>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 space-y-2.5 text-[11px]">
            <p className={T.microLabel}>Session intelligence</p>
            <KV label="Session ID" value={cart.session} mono />
            <KV label="Customer" value={cart.customer} />
            <KV label="Email" value={cart.email} />
            <KV label="Device" value={cart.device} />
            <KV label="Region" value={cart.geo} />
            <KV label="Reservation hub" value={cart.hub} />
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 space-y-2.5 text-[11px]">
            <p className={T.microLabel}>Basket position</p>
            <KV label="Cart value" value={fmtLkr2(cart.value)} tone="text-slate-900" />
            <KV label="Units held" value={itemsSummary(cart)} />
            <KV label="Payment intent" value={cart.railLabel} />
            <KV label="Drop-off stage" value={stage.title} />
            <KV label="Recovery touches" value={`${cart.emails} email · ${cart.sms} SMS`} />
            <KV label="Converted order" value={cart.orderNum ?? 'Not converted'} tone={cart.orderNum ? 'text-emerald-600' : 'text-slate-500'} />
          </div>
        </div>

        <div>
          <p className={T.microLabel}>Reserved basket · held for 24h at {cart.hub}</p>
          <div className="mt-2 rounded-xl border border-slate-100 overflow-hidden">
            <div className={T.scroll}>
              <table className={T.table}>
                <thead className={T.thead}>
                  <tr className={T.headRow}>
                    <th className={T.thLead}>Item</th>
                    <th className={T.th}>SKU</th>
                    <th className={T.th}>Qty</th>
                    <th className={T.thTrail}>Line value</th>
                  </tr>
                </thead>
                <tbody className={T.tbody}>
                  {cart.lines.map((l) => (
                    <tr key={l.sku} className={T.row}>
                      <td className={T.tdLead}>
                        <span className="flex items-center gap-2.5">
                          <img src={l.img} alt={l.name} className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0" />
                          <span className="min-w-0">
                            <span className="block text-xs font-bold text-slate-900 truncate">{l.name}</span>
                            <span className="block text-[10px] text-slate-500 truncate">{l.variant}</span>
                          </span>
                        </span>
                      </td>
                      <td className={`${T.td} font-mono text-[11px]`}>{l.sku}</td>
                      <td className={T.td}>{l.qty}</td>
                      <td className={`${T.tdTrail} font-bold text-slate-900`}>{fmtLkr2(l.unit * l.qty)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div>
          <p className={T.microLabel}>Checkout funnel trace</p>
          <ol className="mt-2.5 space-y-2.5">
            {funnel.map((e, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="flex flex-col items-center pt-1">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      e.tone === 'rose' ? 'bg-rose-500' : e.tone === 'amber' ? 'bg-amber-500' : e.tone === 'emerald' ? 'bg-emerald-500' : e.tone === 'slate' ? 'bg-slate-400' : 'bg-[#094777]'
                    }`}
                  />
                  {i < funnel.length - 1 && <span className="w-px flex-1 bg-slate-200 mt-1" />}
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

        <div className="rounded-xl border border-[#094777]/15 bg-[#094777]/[0.04] p-3.5 flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-[11px] text-slate-600 min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            {stage.blurb} Inventory stays reserved for 24 hours after the last touch.
          </span>
          <CopyButton text={link} label="Copy resume link" showToast={showToast} what="Resume link" />
        </div>

        <ModalFoot
          note={
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-slate-400" />
              Session data is captured from the checkout webhook relay; basket edits are not permitted.
            </span>
          }
        >
          <button onClick={onExport} className={T.ghostBtn}>
            <Download className="w-3.5 h-3.5" />
            Export Row
          </button>
          {cart.orderId && (
            <button onClick={() => onOpenOrder(cart.orderId!)} className={T.ghostBtn}>
              <ArrowUpRight className="w-3.5 h-3.5" />
              Open {cart.orderNum}
            </button>
          )}
          {onRecover && (
            <button onClick={onRecover} className={T.outlineBtn} title="Bind this session to a completed order from the ledger">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Record Recovery
            </button>
          )}
          <button onClick={onVoucher} className={T.outlineBtn}>
            <Percent className="w-3.5 h-3.5" />
            Issue Voucher
          </button>
          <button onClick={onSend} className={T.solidBtn}>
            <Send className="w-3.5 h-3.5" />
            Send Reminder
          </button>
        </ModalFoot>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ recovery evidence

/**
 * Records a conversion this console could not otherwise prove: the operator names a settled checkout
 * belonging to this session's customer — picked from the ledger or typed — and only that reference is
 * written onto the cart. Nothing here captures a payment.
 */
function RecoveryDialog({ cart, leads, carts, onClose, onConfirm }: { cart: Cart; leads: Lead[]; carts: Cart[]; onClose: () => void; onConfirm: (lead: Lead) => void }) {
  const [raw, setRaw] = useState('');
  const typed = orderRef(raw);
  const match = leads.find((l) => l.num === typed);
  const error = typed !== '' && !match ? rejectReason(typed, cart, carts) : '';
  // Eight cards is the readable ceiling; the free-text field reaches the rest of the customer's ledger.
  const shown = leads.slice(0, 8);

  return (
    <Modal title="Record Cart Recovery" sub={`${cart.id} · ${cart.customer} · ${fmtLkr2(cart.value)} held at ${cart.hub}`} onClose={onClose} width="max-w-lg">
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-[11px] text-slate-600 leading-relaxed">
          This console records payments, it does not take them. A session only counts as recovered once it is bound to a checkout that settled, so every conversion on this
          report carries an order reference anyone can open in Orders.
        </div>

        <div>
          <label className={T.microLabel} htmlFor="recovery-order-ref">
            Completed order reference
          </label>
          <input
            id="recovery-order-ref"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder="#ORD-9824"
            className="mt-1.5 w-full px-3 py-2.5 text-xs font-mono border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]"
          />
          {error ? (
            <p className="mt-1.5 flex items-start gap-1.5 text-[10px] font-bold text-rose-600 leading-snug">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
              {error}
            </p>
          ) : (
            <p className="mt-1.5 text-[10px] text-slate-400">
              {match ? `${match.num} · ${fmtLkr2(match.total)} · ${PAYMENT_META[match.payment].label}` : `Accepted only if it matches one of the ${fmtInt(leads.length)} settled ${leads.length === 1 ? 'checkout' : 'checkouts'} below.`}
            </p>
          )}
        </div>

        <div>
          <p className={T.microLabel}>Settled checkouts on file for {cart.email}</p>
          <div className="mt-2 grid sm:grid-cols-2 gap-2">
            {shown.map((l) => (
              <button
                key={l.id}
                onClick={() => setRaw(l.num)}
                className={`text-left rounded-xl border p-2.5 cursor-pointer transition-all ${typed === l.num ? 'border-[#094777] bg-[#094777]/[0.04] ring-2 ring-[#094777]/15' : 'border-slate-200 hover:bg-slate-50'}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-slate-900 font-mono">{l.num}</span>
                  <span className={`text-[9px] font-bold uppercase tracking-wider ${l.payment === 'refunded' ? 'text-amber-600' : 'text-emerald-600'}`}>{PAYMENT_META[l.payment].label}</span>
                </span>
                <span className="block text-[10px] text-slate-400 mt-1">
                  {fmtLkr2(l.total)} · {l.items} {l.items === 1 ? 'unit' : 'units'} · {l.date}
                </span>
              </button>
            ))}
          </div>
          {leads.length > shown.length && <p className="mt-1.5 text-[10px] text-slate-400">+{fmtInt(leads.length - shown.length)} more on this customer — type the reference to reach them.</p>}
        </div>

        <ModalFoot note={`Signed as ${ACTOR} · the basket value stays as it was; only the order link is written.`}>
          <CancelButton onClick={onClose} />
          <button
            type="button"
            disabled={!match}
            onClick={() => match && onConfirm(match)}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
              match ? 'bg-[#094777] hover:bg-[#07385e] text-white cursor-pointer shadow-xs' : 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            {match ? `Convert to ${match.num}` : 'Awaiting a settled order'}
          </button>
        </ModalFoot>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ export

// Scope x format chooser for the report; the parent maps the picked scope to its derived list.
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
  onRun: (scope: string, format: 'csv' | 'json') => void;
}) {
  const [scope, setScope] = useState('filtered');
  const [format, setFormat] = useState<'csv' | 'json'>('csv');
  // Row count behind each scope card; unknown keys fall through to the filtered set.
  const countFor = (k: string) => (k === 'selected' ? selectedCount : k === 'page' ? pageCount : k === 'all' ? total : filteredCount);
  const scopes: [string, string, number][] = [
    ['filtered', 'Current filters', countFor('filtered')],
    ['page', 'This page', countFor('page')],
    ['selected', 'Selected rows', countFor('selected')],
    ['all', 'Entire report', countFor('all')],
  ];

  return (
    <Modal title="Export Abandoned Cart Report" sub="Ship the current session set to accounting, or hand the raw telemetry to the CRM team." onClose={onClose}>
      <div className="space-y-5">
        <div>
          <p className={T.microLabel}>Scope</p>
          <div className="mt-2 grid sm:grid-cols-2 gap-2.5">
            {scopes.map(([k, label, n]) => (
              <button
                key={k}
                onClick={() => setScope(k)}
                className={`text-left rounded-xl border p-3 cursor-pointer transition-all ${scope === k ? 'border-[#094777] bg-[#094777]/[0.04] ring-2 ring-[#094777]/15' : 'border-slate-200 hover:bg-slate-50'}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">{label}</span>
                  <span className="text-[11px] font-extrabold text-slate-500">{fmtInt(n)}</span>
                </span>
                <span className="block text-[10px] text-slate-400 mt-1">
                  {n === 1 ? '1 session' : `${fmtInt(n)} sessions`}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className={T.microLabel}>Format</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {(['csv', 'json'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFormat(f)}
                className={`px-3 py-2 rounded-xl border text-[11px] font-bold cursor-pointer ${format === f ? 'border-[#094777] bg-[#094777]/[0.04] text-[#094777]' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
              >
                {f.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <ModalFoot note={`Columns: ${EXPORT_COLUMNS.map((c) => c.label).join(' · ')}`}>
          <button onClick={onClose} className={T.ghostBtn}>
            <X className="w-3.5 h-3.5" />
            Cancel
          </button>
          <button onClick={() => onRun(scope, format)} className={T.solidBtn}>
            <Download className="w-3.5 h-3.5" />
            Export {fmtInt(countFor(scope))} sessions
          </button>
        </ModalFoot>
      </div>
    </Modal>
  );
}
