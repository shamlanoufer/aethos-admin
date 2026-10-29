// Coupon create/edit screen - opened from the Coupons list when its view is 'new' or 'edit'.
// One draft Coupon object drives every card: seeded from the rule being edited, or from
// DRAFT_DEFAULT()/a preset patch in couponsData.ts for new drafts. onCancel/onSave/onStatus/
// onDelete write straight back into the list's state - there is no backend, only mock data.
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Ban,
  Check,
  ChevronLeft,
  Clock,
  Download,
  Layers,
  Lock,
  Megaphone,
  Percent,
  RefreshCw,
  Search,
  ShieldAlert,
  ShoppingBag,
  Tag,
  Ticket,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { CancelButton, Chip, CopyButton, Modal, ModalFoot, T, fmtInt } from './ui';
import { useCrumbs } from './Crumbs';
import CheckoutPreview from './CheckoutPreview';
import {
  BASKET_SUBTOTAL,
  CATEGORY_POOL,
  COUPON_NOW,
  Coupon,
  DAY,
  DRAFT_DEFAULT,
  DiscountKind,
  ELIG_META,
  Eligibility,
  ESTIMATED_SHIPPING,
  KIND_KEYS,
  KIND_META,
  LEDGER,
  PRESETS,
  SANDBOX_ITEMS,
  SCOPE_META,
  ScopeKind,
  SKU_POOL,
  STATUS_META,
  TAX_RATE,
  auditFor,
  auditHash,
  autoCode,
  avgDiscount,
  codePattern,
  curvePeak,
  dayMonth,
  expiryLabel,
  isoField,
  maxLiability,
  netMargin,
  readiness,
  redemptionCurve,
  sandbox,
  scopeCoverage,
  skuByCode,
  usd0,
  usd2,
  validateDraft,
  valueTextFor,
} from './couponsData';

// ------------------------------------------------------------------ screen contract and module constants
/** The four storefront steps the sandbox preview mirrors. */
const CHECKOUT_STEPS = ['Specification', 'Shipping', 'Review & Pay', 'Confirmation'];

/** coupon === null opens a blank draft; siblings is every other rule, used for code uniqueness. */
interface Props {
  showToast: (m: string) => void;
  coupon: Coupon | null;
  siblings: Coupon[];
  presetId: string | null;
  onCancel: () => void;
  onSave: (c: Coupon) => void;
  onStatus: (code: string, next: Coupon['status']) => void;
  onDelete: (code: string) => void;
}

const pad = (n: number) => String(n).padStart(2, '0');

// Epoch ms -> UTC 'YYYY-MM-DD' / 'HH:MM:SS' halves for the date and time inputs.
const partsOf = (ts: number) => {
  const d = new Date(ts);
  return {
    date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`,
  };
};

// Inverse of partsOf: re-merge the two input strings into epoch ms (0 when the date is blank).
const merge = (date: string, time: string) => {
  const [y, mo, dd] = date.split('-').map(Number);
  const [h, mi, se] = (time || '00:00:00').split(':').map(Number);
  if (!y || !mo || !dd) return 0;
  return Date.UTC(y, mo - 1, dd, h || 0, mi || 0, se || 0);
};

// Quick-pick amounts offered under the value field, per kind: percent points first, then dollars.
const PRESET_VALUE: Record<DiscountKind, number[]> = {
  percentage: [10, 15, 20, 25, 50],
  fixed: [5, 10, 20, 30, 50],
  shipping: [10, 15, 25, 30, 50],
};

const KIND_ICON: Record<DiscountKind, typeof Percent> = { percentage: Percent, fixed: Tag, shipping: Truck };

// ------------------------------------------------------------------ local form atoms
function Card({ title, sub, badge, actions, children }: { title: string; sub?: string; badge?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className={`${T.card} p-5 sm:p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-900 tracking-tight">{title}</h3>
          {sub && <p className="text-[11px] text-slate-500 mt-1 max-w-md leading-snug">{sub}</p>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {badge && <span className="text-[9px] font-extrabold uppercase tracking-wider px-2 py-1 rounded-md bg-slate-100 text-slate-500">{badge}</span>}
          {actions}
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </div>
  );
}

function Field({ label, required, aside, children }: { label: string; required?: boolean; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-[11px] font-bold text-slate-700">
          {label}
          {required && <span className="text-rose-500"> *</span>}
        </span>
        {aside}
      </span>
      {children}
    </label>
  );
}

function Segmented({ value, onChange }: { value: DiscountKind; onChange: (k: DiscountKind) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 border border-slate-200 p-1.5">
      {KIND_KEYS.map((k) => {
        const Icon = KIND_ICON[k];
        const on = value === k;
        return (
          <button
            key={k}
            onClick={() => onChange(k)}
            className={`flex-1 min-w-[124px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
              on ? 'bg-[#094777] text-white shadow-xs' : 'text-slate-600 hover:bg-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {KIND_META[k].label}
          </button>
        );
      })}
    </div>
  );
}

function RadioRow({ on, onClick, title, hint, children }: { on: boolean; onClick: () => void; title: string; hint?: string; children?: React.ReactNode }) {
  return (
    <div className={`rounded-xl border px-4 py-3.5 transition-colors ${on ? 'border-[#094777]/40 bg-[#094777]/[0.04]' : 'border-slate-200 bg-white'}`}>
      <button onClick={onClick} className="w-full flex items-start gap-2.5 text-left cursor-pointer">
        <span className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${on ? 'border-[#094777]' : 'border-slate-300'}`}>
          {on && <span className="w-2 h-2 rounded-full bg-[#094777]" />}
        </span>
        <span className="min-w-0">
          <span className="text-xs font-bold text-slate-900">{title}</span>
          {hint && <span className="block text-[11px] text-slate-500 mt-0.5 leading-snug">{hint}</span>}
        </span>
      </button>
      {children && <div className="mt-3 ml-[26px]">{children}</div>}
    </div>
  );
}

function SwitchRow({ on, onClick, title, body, chip, chipTone }: { on: boolean; onClick: () => void; title: string; body: string; chip?: string; chipTone?: string }) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3.5">
      <div className="min-w-0">
        <p className="text-xs font-bold text-slate-900 flex items-center gap-2">
          {title}
          {chip && <span className={`text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded ${chipTone}`}>{chip}</span>}
        </p>
        <p className="text-[11px] text-slate-500 mt-1 leading-snug">{body}</p>
      </div>
      <button
        onClick={onClick}
        role="switch"
        aria-checked={on}
        aria-label={title}
        className={`shrink-0 w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${on ? 'bg-[#094777]' : 'bg-slate-300'}`}
      >
        <span className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
      </button>
    </div>
  );
}

/** UTC timestamp editor: date + time-of-day inputs re-merged into epoch ms on every change. */
function DateField({ label, ts, onChange, disabled }: { label: string; ts: number; onChange: (n: number) => void; disabled?: boolean }) {
  const p = ts ? partsOf(ts) : { date: '', time: '' };
  return (
    <div className={`rounded-xl border bg-white px-3.5 py-3 ${disabled ? 'border-slate-200 opacity-50' : 'border-slate-200'}`}>
      <p className={T.microLabel}>{label}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          type="date"
          value={p.date}
          disabled={disabled}
          onChange={(e) => onChange(merge(e.target.value, p.time || '00:00:00'))}
          className="px-2.5 py-1.5 text-[11px] font-bold text-slate-800 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 cursor-pointer disabled:cursor-not-allowed"
        />
        <input
          type="time"
          step={1}
          value={p.time}
          disabled={disabled}
          onChange={(e) => onChange(merge(p.date || partsOf(COUPON_NOW).date, e.target.value))}
          className="px-2.5 py-1.5 text-[11px] font-bold text-slate-800 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 cursor-pointer disabled:cursor-not-allowed"
        />
        <span className="text-[10px] font-bold text-slate-400 ml-auto">UTC</span>
      </div>
      <p className="text-[10px] text-slate-500 mt-2 font-mono">{disabled ? 'Never expires until manually disabled' : isoField(ts)}</p>
    </div>
  );
}

// ------------------------------------------------------------------ main screen component
export default function CouponCreate({ showToast, coupon, siblings, presetId, onCancel, onSave, onStatus, onDelete }: Props) {
  // ------------------------------------------------------- draft state and modals
  const isNew = coupon === null;
  const [d, setD] = useState<Coupon>(() => {
    const base = isNew ? { ...PRESET_BASE(presetId) } : { ...coupon! };
    return base;
  });
  const [dirty, setDirty] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [skuOpen, setSkuOpen] = useState(false);
  const [catQuery, setCatQuery] = useState('');
  const [skuQuery, setSkuQuery] = useState('');
  // Picker staging: the modals edit these copies and only commit them back on Apply/Assign.
  const [catDraft, setCatDraft] = useState<string[]>(d.categories);
  const [skuDraft, setSkuDraft] = useState<string[]>(d.skus);
  const [auditOpen, setAuditOpen] = useState(false);
  const [erase, setErase] = useState(false);
  const [eraseText, setEraseText] = useState('');
  /** Shopper-side simulation for the storefront preview: the key typed into the checkout voucher box. */
  const [typed, setTyped] = useState<string | null>(null);
  // entered drops to false while the shopper edits the box so the verdict shows its pre-apply state.
  const [entered, setEntered] = useState(true);
  /** Full-screen customer-facing checkout the "Preview at Checkout" button opens. */
  const [preview, setPreview] = useState(false);

  // The single draft mutator: any field write also flips the dirty flag that renames Cancel to Discard.
  const set = <K extends keyof Coupon>(k: K, v: Coupon[K]) => {
    setD((prev) => ({ ...prev, [k]: v }));
    setDirty(true);
  };

  // ------------------------------------------------------- derived sandbox maths
  // Sibling rules minus this campaign; clash = another rule already owning the typed code.
  const others = useMemo(() => siblings.filter((c) => c.code !== (coupon?.code ?? '')), [siblings, coupon]);
  const clash = others.find((c) => c.code === d.code) ?? null;
  const codeOk = codePattern.test(d.code);
  // sandbox() prices the draft against the fixed mock basket: rebate, shipping, tax, MOV gate.
  const math = sandbox(d);
  // Basket lines inside the draft's catalog scope; 0 means the code could never redeem here.
  const coverage = scopeCoverage(d);
  const applied = coverage > 0 && !clash && codeOk;
  // Voucher box text: the simulated shopper's typing until cleared, otherwise the draft code.
  const voucher = (typed ?? d.code).trim().toUpperCase();
  // Redeems only when entered + applied + the minimum-order gate passes + the text matches exactly.
  const redeemed = entered && applied && math.qualifies && voucher === d.code;
  const discount = redeemed ? math.discount : 0;
  // Shipping and tax fall back to undiscounted mock prices while the code is not applied.
  const shipCost = redeemed ? math.shipping : ESTIMATED_SHIPPING;
  const taxed = redeemed ? math.tax : Math.round(BASKET_SUBTOTAL * TAX_RATE * 100) / 100;
  // Saved = rebate + shipping refund; projected = subtotal - rebate + shipping + tax, cent-rounded.
  const saved = Math.round((discount + (ESTIMATED_SHIPPING - shipCost)) * 100) / 100;
  const projected = Math.round((BASKET_SUBTOTAL - discount + shipCost + taxed) * 100) / 100;
  const ready = readiness(d, others);
  const margin = applied ? netMargin(d) : 0;
  const curve = useMemo(() => redemptionCurve(d.code || 'NEW'), [d.code]);
  // Worst-case budget burn: global quota x average claim value (0 while the quota is uncapped).
  const liability = maxLiability(d);
  const avg = avgDiscount(d);
  // Quota burn percentage to one decimal; 0 whenever the rule is uncapped.
  const claimedPct = d.quota ? Math.round((d.used / d.quota) * 1000) / 10 : 0;
  // Whole days of promotional runway left; null on perpetual rules.
  const days = d.perpetual ? null : Math.max(0, Math.round((d.endTs - COUPON_NOW) / DAY));

  // Apply-toast prices: basket total with the code forced through vs priced with nothing.
  const rateLabel = d.kind === 'percentage' ? `${d.value}%` : d.kind === 'shipping' ? 'Free Shipping' : usd2(d.value);
  const okToRedeem = applied && math.qualifies && voucher === d.code;
  const afterTotal = Math.round((BASKET_SUBTOTAL - math.discount + math.shipping + math.tax) * 100) / 100;
  const bareTotal = Math.round((BASKET_SUBTOTAL + ESTIMATED_SHIPPING + BASKET_SUBTOTAL * TAX_RATE) * 100) / 100;
  // Sandbox verdict strip, in guard order: idle -> redeemed -> wrong key -> clash -> empty scope
  // -> invalid key -> minimum spend short. The rejection precedence is load-bearing, keep it ordered.
  const verdict = !entered
    ? { tone: 'idle', head: 'Awaiting code entry', body: 'The basket is priced without a voucher. Apply the code to preview the shopper-side total.' }
    : redeemed
    ? {
        tone: 'ok',
        head: 'Threshold Verified',
        body:
          d.minMode === 'amount'
            ? `Basket subtotal (${usd2(BASKET_SUBTOTAL)}) meets the minimum requirement of ${usd2(d.minSpend)} USD.`
            : d.minMode === 'quantity'
            ? `No value gate on this rule · the basket only needs ${d.minQty} item${d.minQty === 1 ? '' : 's'} in scope.`
            : 'No minimum order value on this rule · every basket redeems.',
      }
    : voucher !== d.code
    ? { tone: 'bad', head: 'Code Not Applied', body: `${voucher || 'That key'} is not the code this campaign publishes · checkout would reject it at step 2.` }
    : clash
    ? { tone: 'bad', head: 'Code Not Applied', body: `${d.code} collides with ${clash.title} · the checkout desk would reject the duplicate.` }
    : coverage === 0
    ? { tone: 'bad', head: 'Code Not Applied', body: 'No basket line falls inside the assigned catalog scope · the code would not redeem.' }
    : !codeOk
    ? { tone: 'bad', head: 'Code Not Applied', body: 'The code needs a valid, unique key before the sandbox will apply it.' }
    : { tone: 'bad', head: 'Minimum Not Met', body: `Basket subtotal (${usd2(BASKET_SUBTOTAL)}) is short of the ${usd2(d.minSpend)} minimum · the voucher stays greyed out.` };

  // ------------------------------------------------------- save gate, crumbs and header
  // Re-stamp the cart-facing text, drop ladders from non-percent kinds, keep the original
  // createdTs on edits, then block publish on validateDraft (code, title, value, cap, window, scope).
  const save = () => {
    const next = {
      ...d,
      valueText: valueTextFor(d.kind, d.value),
      ladder: d.kind === 'percentage' ? d.ladder : [],
      createdTs: isNew ? COUPON_NOW : coupon!.createdTs,
    };
    const err = validateDraft(next, others);
    if (err) {
      showToast(err);
      return;
    }
    onSave(next);
  };

  // Traffic-light hint beside the code field, in check order: empty / clash / bad pattern / owned / available.
  const identityAside = () => {
    if (!d.code) return <span className="text-[10px] font-bold text-slate-400">Awaiting code</span>;
    if (clash) return <span className="flex items-center gap-1 text-[10px] font-bold text-rose-600"><ShieldAlert className="w-3 h-3" /> Already claimed by {clash.title}</span>;
    if (!codeOk) return <span className="text-[10px] font-bold text-amber-600">4-20 uppercase letters or digits</span>;
    if (!isNew && d.code === coupon!.code) return <span className="flex items-center gap-1 text-[10px] font-bold text-slate-500"><BadgeCheck className="w-3 h-3" /> Owned by this campaign</span>;
    return <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-600"><BadgeCheck className="w-3 h-3" /> Code is available storewide</span>;
  };

  // Pin the trail in the sticky crumb bar; the Coupons crumb walks back via onCancel.
  useCrumbs([{ label: 'Coupons', onClick: onCancel }, { label: coupon ? `Edit ${coupon.code}` : 'New coupon' }]);

  // ------------------------------------------------------- screen sections (JSX data)
  // Back chevron, ticket icon, status chip and the Preview / Discard / Create-Save action row.
  const header = (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="flex items-start gap-3.5">
        <button onClick={onCancel} title="Back to Coupons" className="mt-1.5 w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-[#094777] flex items-center justify-center cursor-pointer">
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="w-11 h-11 rounded-xl bg-[#094777] text-white flex items-center justify-center shrink-0 mt-0.5">
          <Ticket className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Coupons &amp; Promotion Rules</h2>
          <p className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{isNew ? 'Draft a new discount rule · nothing is live until you create it.' : `${d.title} · ${d.audience}`}</span>
            {!isNew && (
              <>
                <span className="text-slate-300">•</span>
                <Chip chip={STATUS_META[d.status].chip} dot={STATUS_META[d.status].dot}>
                  {STATUS_META[d.status].label}
                </Chip>
              </>
            )}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          onClick={() => {
            setPreview(true);
            showToast(`Rendering ${d.code || 'the draft'} against a live ${d.audience.toLowerCase()} checkout.`);
          }}
          className={T.outlineBtn}
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          Preview at Checkout
        </button>
        <CancelButton onClick={onCancel} label={dirty ? 'Discard' : 'Cancel'} />
        <button onClick={save} className={T.solidBtn}>
          <Check className="w-3.5 h-3.5" />
          {isNew ? 'Create Coupon' : 'Save Coupon'}
        </button>
      </div>
    </div>
  );

  // Key + copy card; the code input uppercases and strips non-alphanumerics, Auto-Generate asks
  // autoCode() for a unique kind/value-flavoured key no sibling owns yet.
  const identity = (
    <Card title="Basic Code & Promotional Identity" sub="The voucher key shoppers type at checkout, plus the copy the cart shows them.">
      <div className="space-y-4">
        <Field
          label="Coupon Code"
          required
          aside={
            <span className="flex items-center gap-2">
              {identityAside()}
              <CopyButton text={d.code || 'NO-CODE'} showToast={showToast} what="Coupon code" label="Copy" />
              <button
                onClick={() => {
                  const next = autoCode(siblings, d.kind, d.value);
                  set('code', next);
                  showToast(`${next} generated · the code is unique across the rule book.`);
                }}
                className="text-[10px] font-bold text-[#094777] hover:underline cursor-pointer flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" />
                Auto-Generate
              </button>
            </span>
          }
        >
          <input
            value={d.code}
            onChange={(e) => set('code', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            placeholder="SUMMER20"
            className={`${T.input} pl-3 font-mono tracking-[0.14em] uppercase`}
          />
        </Field>
        <p className="text-[10px] text-slate-400 -mt-2">Customers enter this alphanumeric voucher key during step 2 of cart checkout.</p>
        <Field label="Internal Campaign Name" required>
          <input value={d.title} onChange={(e) => set('title', e.target.value)} placeholder="Mid-Year Flash Sale 2025" className={`${T.input} pl-3`} />
        </Field>
        <Field label="Public Customer Description (Cart / Checkout)">
          <textarea
            value={d.description}
            onChange={(e) => set('description', e.target.value)}
            rows={3}
            placeholder="Tell shoppers exactly what the code does…"
            className="w-full px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777] resize-y"
          />
        </Field>
        <SwitchRow
          on={d.ticker}
          onClick={() => set('ticker', !d.ticker)}
          title="Display in Storefront Header Ticker"
          body="Rotates the campaign message through the announcement bar for the whole promotional window."
          chip={d.ticker ? 'Live' : 'Hidden'}
          chipTone={d.ticker ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-500'}
        />
      </div>
    </Card>
  );

  // Kind switch reseeds the amount (20% / $25 / $15) and forces a >=$50 cap on percentage only;
  // typed amounts clamp at 100% or $5,000 and the deduction cap field is live for percentage rules.
  const discountCard = (
    <Card title="Discount Calculation Model & Value" sub="Pick how the rebate is computed, then cap it so a large basket cannot drain the budget.">
      <Segmented
        value={d.kind}
        onChange={(k) => {
          const value = k === d.kind ? d.value : k === 'percentage' ? 20 : k === 'fixed' ? 25 : 15;
          setD((prev) => ({ ...prev, kind: k, value, valueText: valueTextFor(k, value), cap: k === 'percentage' ? Math.max(50, prev.cap) : 0 }));
          setDirty(true);
        }}
      />
      <div className="mt-4 grid sm:grid-cols-2 gap-4">
        <Field label={d.kind === 'shipping' ? 'Shipping Credit Cap' : 'Discount Amount'} required>
          <div className="relative">
            <input
              value={String(d.value)}
              onChange={(e) => {
                const raw = e.target.value.replace(/[^0-9.]/g, '');
                const num = Math.min(d.kind === 'percentage' ? 100 : 5000, Number(raw) || 0);
                setD((prev) => ({ ...prev, value: num, valueText: valueTextFor(prev.kind, num) }));
                setDirty(true);
              }}
              className={`${T.input} pl-3 pr-9 text-right font-bold`}
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">{d.kind === 'percentage' ? '%' : '$'}</span>
          </div>
        </Field>
        <Field label="Maximum Deduction Cap" aside={<span className="text-[10px] text-slate-400">{d.kind === 'percentage' ? 'Applies per order' : 'Fixed rebates need no cap'}</span>}>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">$</span>
            <input
              value={d.cap ? d.cap.toFixed(2) : ''}
              disabled={d.kind !== 'percentage'}
              onChange={(e) => set('cap', Number(e.target.value.replace(/[^0-9.]/g, '')) || 0)}
              placeholder="50.00"
              className={`${T.input} pl-7 pr-3 text-right font-bold disabled:opacity-50 disabled:cursor-not-allowed`}
            />
          </div>
        </Field>
      </div>
      <p className="text-[10px] text-slate-400 -mt-2 leading-relaxed">
        {d.kind === 'percentage'
          ? 'Prevent excessive loss on high-value basket sizes by capping maximum rebate.'
          : d.kind === 'fixed'
          ? 'The rebate is deducted in full once the basket clears the minimum order value.'
          : 'Courier cost is refunded up to the cap · any excess stays with the shopper.'}
      </p>
      <div className="mt-4">
        <p className={T.microLabel}>Quick Presets</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {PRESET_VALUE[d.kind].map((v) => {
            const on = d.value === v;
            return (
              <button
                key={v}
                onClick={() => {
                  setD((prev) => ({ ...prev, value: v, valueText: valueTextFor(prev.kind, v) }));
                  setDirty(true);
                }}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer border transition-colors ${
                  on ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {d.kind === 'percentage' ? `${v}%` : `$${v}`}
                {on && <span className="ml-1.5 text-[9px] font-extrabold uppercase tracking-wider text-white/70">Active</span>}
              </button>
            );
          })}
        </div>
      </div>
      {/* Tiered ladder (percentage rules only): the in-panel toggle swaps between 15/20/25 steps and the flat rate. */}
      {d.kind === 'percentage' && d.ladder.length > 0 && (
        <div className="mt-4 rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-900">Tiered Cart Ladder</p>
            <button
              onClick={() => {
                setD((prev) => ({ ...prev, ladder: prev.ladder.length ? [] : [15, 20, 25] }));
                setDirty(true);
                showToast(d.ladder.length ? 'Cart ladder removed · single flat rate applies.' : 'Cart ladder armed · 15 / 20 / 25% escalations.');
              }}
              className="text-[10px] font-bold text-[#094777] hover:underline cursor-pointer"
            >
              {d.ladder.length ? 'Disable ladder' : 'Re-enable ladder'}
            </button>
          </div>
          {d.ladder.length > 0 && (
            <div className="mt-2.5 flex items-center gap-2">
              {d.ladder.map((step, i) => (
                <span key={step} className={`flex-1 text-center px-2 py-2 rounded-lg text-[11px] font-bold ${step === d.value ? 'bg-[#094777] text-white' : 'bg-white border border-slate-200 text-slate-600'}`}>
                  Tier {i + 1} · {step}%
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );

  // Minimum-basket guard (none / amount / quantity) plus customer scope; picking 'everyone' resets
  // the audience copy, while 'cohort' exposes a free-text cohort tag.
  const eligibility = (
    <Card title="Order Eligibility & Minimum Spend" sub="Guard the basket value or item count a shopper must reach before the code redeems.">
      <div className="space-y-2.5">
        <RadioRow on={d.minMode === 'none'} onClick={() => set('minMode', 'none')} title="No minimum order requirement" hint="Every basket qualifies, whatever its total." />
        <RadioRow on={d.minMode === 'amount'} onClick={() => set('minMode', 'amount')} title="Minimum purchase spend ($)" hint="The cart subtotal must reach the MOV before the rebate lands.">
          <div className="relative max-w-[220px]">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">$</span>
            <input
              value={d.minSpend ? String(d.minSpend) : ''}
              onChange={(e) => set('minSpend', Number(e.target.value.replace(/[^0-9.]/g, '')) || 0)}
              placeholder="75.00"
              className={`${T.input} pl-7 text-right font-bold`}
            />
          </div>
        </RadioRow>
        <RadioRow on={d.minMode === 'quantity'} onClick={() => set('minMode', 'quantity')} title="Minimum quantity of items" hint="Use for multipack and bundle pushes.">
          <input
            value={String(d.minQty)}
            onChange={(e) => set('minQty', Number(e.target.value.replace(/[^0-9]/g, '')) || 0)}
            className="w-24 px-3 py-2 text-xs font-bold text-right border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15"
          />
        </RadioRow>
      </div>
      <div className="mt-5">
        <p className={T.microLabel}>Customer Eligibility Scope</p>
        <div className="mt-2 space-y-2.5">
          {(Object.keys(ELIG_META) as Eligibility[]).map((k) => (
            <RadioRow
              key={k}
              on={d.elig === k}
              onClick={() => {
                setD((prev) => ({ ...prev, elig: k, audience: k === 'everyone' ? 'Available to all users' : prev.audience }));
                setDirty(true);
              }}
              title={ELIG_META[k].label}
              hint={ELIG_META[k].hint}
            />
          ))}
        </div>
        {d.elig === 'cohort' && (
          <div className="mt-3">
            <Field label="Cohort Tag">
              <input value={d.audience} onChange={(e) => set('audience', e.target.value)} placeholder="Cart abandonment cohort" className={`${T.input} pl-3`} />
            </Field>
          </div>
        )}
      </div>
    </Card>
  );

  // Quota toggle seeds 1,000 claims or clears to unlimited (0); the bar tracks redeemed vs remaining.
  const quotas = (
    <Card title="Usage Quotas & Redemption Limits" sub="Control how many times the promotion can redeem in total and per household.">
      <SwitchRow
        on={d.quota > 0}
        onClick={() => {
          set('quota', d.quota ? 0 : 1000);
          showToast(d.quota ? 'Global quota cleared · the code can redeem without limit.' : 'Global quota set at 1,000 redemptions.');
        }}
        title="Global Total Usage Quota"
        body={d.quota ? `${fmtInt(d.quota)} claims maximum across every channel.` : 'Unlimited claims · the promotional budget is only bounded by the campaign window.'}
        chip={d.quota ? 'Capped' : 'Uncapped'}
        chipTone={d.quota ? 'bg-[#094777]/10 text-[#094777]' : 'bg-rose-100 text-rose-700'}
      />
      {d.quota > 0 && (
        <div className="mt-3 grid sm:grid-cols-[160px_1fr] gap-4 items-center">
          <input
            value={String(d.quota)}
            onChange={(e) => set('quota', Number(e.target.value.replace(/[^0-9]/g, '')) || 0)}
            className={`${T.input} pl-3 text-right font-bold`}
            placeholder="1000"
          />
          <div>
            <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full rounded-full bg-[#094777]" style={{ width: `${Math.min(100, d.quota ? (d.used / d.quota) * 100 : 0)}%` }} />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px]">
              <span className="font-bold text-slate-700">{fmtInt(d.used)} Redeemed</span>
              <span className="text-slate-500">
                {fmtInt(Math.max(0, d.quota - d.used))} Remaining ({claimedPct}%)
              </span>
            </div>
          </div>
        </div>
      )}
      <div className="mt-4 space-y-2.5">
        <SwitchRow
          on={d.perCustomer}
          onClick={() => set('perCustomer', !d.perCustomer)}
          title="1 Redemption Per Customer"
          body="Validated via email + fingerprint."
        />
        <SwitchRow
          on={d.stacking}
          onClick={() => set('stacking', !d.stacking)}
          title="Promotional Stacking"
          body="Combine with flash sale vouchers."
          chip={d.stacking ? 'Allowed' : 'Blocked'}
          chipTone={d.stacking ? 'bg-amber-100 text-amber-700' : 'bg-slate-200 text-slate-500'}
        />
      </div>
    </Card>
  );

  // Scope radios open the category/SKU pickers (staged drafts commit only on Apply); the exclusion
  // checkboxes keep clearance markdowns and gift cards out of the funded set.
  const catalog = (
    <Card title="Applicable Catalog Scope & Merchandising" sub="Limit the promotion to a merchandised slice of the catalog and protect clearance margin.">
      <div className="space-y-2.5">
        {(['storewide', 'categories', 'skus'] as ScopeKind[]).map((k) => (
          <RadioRow
            key={k}
            on={d.scope === k}
            onClick={() => set('scope', k)}
            title={SCOPE_META[k].label}
            hint={SCOPE_META[k].note}
          >
            {k === 'categories' ? (
              <div>
                <div className="flex flex-wrap gap-2">
                  {d.categories.length === 0 && <span className="text-[11px] text-slate-400">No category selected yet.</span>}
                  {d.categories.map((c) => (
                    <span key={c} className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 bg-white border border-slate-200 rounded-full pl-2.5 pr-1.5 py-1">
                      {c}
                      <button
                        onClick={() => set('categories', d.categories.filter((x) => x !== c))}
                        title={`Remove ${c}`}
                        className="w-4 h-4 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                  <button
                    onClick={() => {
                      setCatDraft(d.categories);
                      setCatQuery('');
                      setCatOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#094777] bg-[#094777]/5 border border-dashed border-[#094777]/30 rounded-full px-3 py-1 hover:bg-[#094777]/10 cursor-pointer"
                  >
                    <Layers className="w-3 h-3" />
                    Browse {CATEGORY_POOL.length} Categories
                  </button>
                </div>
              </div>
            ) : k === 'skus' ? (
              <button
                onClick={() => {
                  setSkuDraft(d.skus);
                  setSkuQuery('');
                  setSkuOpen(true);
                }}
                className="flex items-center gap-1.5 text-[11px] font-bold text-[#094777] hover:underline cursor-pointer"
              >
                {d.skus.length ? `${fmtInt(d.skus.length)} SKU${d.skus.length === 1 ? '' : 's'} Assigned` : 'Assign Product SKUs'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </RadioRow>
        ))}
      </div>
      <div className="mt-5">
        <p className={T.microLabel}>Safety Exclusion Safeguards</p>
        <div className="mt-2 space-y-2.5">
          <button onClick={() => set('excludeClearance', !d.excludeClearance)} className="flex items-start gap-2.5 cursor-pointer text-left w-full">
            <span className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${d.excludeClearance ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-300 text-transparent'}`}>
              <Check className="w-3 h-3" />
            </span>
            <span className="text-[11px] text-slate-600">
              Exclude items already on seasonal clearance or promotional markdowns
              <span className="block text-[10px] text-slate-400">Protects the markdown ledger from double discounting.</span>
            </span>
          </button>
          <button onClick={() => set('excludeGiftCards', !d.excludeGiftCards)} className="flex items-start gap-2.5 cursor-pointer text-left w-full">
            <span className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${d.excludeGiftCards ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-300 text-transparent'}`}>
              <Check className="w-3 h-3" />
            </span>
            <span className="text-[11px] text-slate-600">
              Exclude electronic Gift Cards, membership tiers &amp; warranty add-ons
              <span className="block text-[10px] text-slate-400">Non-merchandise SKUs can never absorb promotional budget.</span>
            </span>
          </button>
        </div>
      </div>
    </Card>
  );

  // Start/end editors hold UTC epoch ms; perpetual blanks the end field and swaps the runway line.
  const schedule = (
    <Card title="Schedule & Expiration Timeline" sub="When the voucher key starts redeeming and when the checkout desk stops accepting it.">
      <div className="grid sm:grid-cols-2 gap-4">
        <DateField label="Start Date & Time (UTC)" ts={d.startTs} onChange={(n) => set('startTs', n)} />
        <DateField label="End Date & Expiration (UTC)" ts={d.endTs} onChange={(n) => set('endTs', n)} disabled={d.perpetual} />
      </div>
      <button onClick={() => set('perpetual', !d.perpetual)} className="mt-4 flex items-start gap-2.5 cursor-pointer text-left w-full">
        <span className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${d.perpetual ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-300 text-transparent'}`}>
          <Check className="w-3 h-3" />
        </span>
        <span className="text-[11px] text-slate-600">
          Set as perpetual promotion (Never expires until manually disabled)
          <span className="block text-[10px] text-slate-400">The rule keeps redeeming after the end date until an administrator pauses it.</span>
        </span>
      </button>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
        <Clock className="w-3.5 h-3.5 text-slate-400" />
        {isNew || d.status === 'scheduled' ? (
          <span>Launches {expiryLabel(d.startTs)} · shoppers can redeem once the window opens.</span>
        ) : d.perpetual ? (
          <span>Running since {expiryLabel(d.startTs)} · perpetual window.</span>
        ) : (
          <span>
            Running since {expiryLabel(d.startTs)} · {fmtInt(days ?? 0)} day{days === 1 ? '' : 's'} of promotional runway left.
          </span>
        )}
      </div>
    </Card>
  );

  // Live storefront mirror: ticker strip, 4-step rail (step 3 active), fixed basket, voucher box,
  // verdict panel and rebuilt totals - all fed by the derived maths above.
  const sandboxCard = (
    <div className={`${T.card} overflow-hidden`}>
      <div className="px-5 py-4 bg-[#094777] text-white">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[9px] font-extrabold uppercase tracking-wider text-white/70">Live Storefront Sandbox</p>
          <span className="text-[9px] font-extrabold uppercase tracking-wider bg-white/15 rounded-full px-2 py-0.5">Step 3 of 4</span>
        </div>
        <h3 className="text-sm font-bold mt-1">Simulated Order Basket</h3>
        <p className="text-[10px] text-white/60 mt-1.5 font-mono flex items-center gap-1.5">
          <Lock className="w-2.5 h-2.5 shrink-0" /> aethos.lk/checkout/review
        </p>
        <button
          onClick={() => {
            setPreview(true);
            showToast(`Rendering ${d.code || 'the draft'} against a live ${d.audience.toLowerCase()} checkout.`);
          }}
          className="mt-2.5 flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-wider text-white/60 hover:text-white cursor-pointer"
        >
          <ShoppingBag className="w-2.5 h-2.5" />
          Open the full storefront checkout
          <ArrowRight className="w-2.5 h-2.5" />
        </button>
      </div>

      <div className="bg-slate-100/80 p-3">
        {d.ticker && (
          <div className="-mx-3 -mt-3 mb-3 bg-[#07385e] px-4 py-2 flex items-center gap-2">
            <Megaphone className="w-3 h-3 shrink-0 text-white/60" />
            <p className="text-[10px] font-bold leading-snug text-white truncate">{d.description || `${d.code} is live in the announcement bar.`}</p>
          </div>
        )}

        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 pt-4 flex items-start">
            {CHECKOUT_STEPS.map((s, i) => (
              <React.Fragment key={s}>
                <div className="flex flex-col items-center gap-1.5 shrink-0 w-12">
                  <span
                    className={`w-5 h-5 rounded-full text-[9px] font-extrabold flex items-center justify-center ${
                      i < 2 ? 'bg-[#094777]/10 text-[#094777]' : i === 2 ? 'bg-[#094777] text-white ring-4 ring-[#094777]/10' : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {i < 2 ? <Check className="w-2.5 h-2.5" /> : i + 1}
                  </span>
                  <span className={`text-[7px] font-extrabold uppercase tracking-wide leading-tight text-center ${i === 2 ? 'text-[#094777]' : 'text-slate-400'}`}>{s}</span>
                </div>
                {i < 3 && <span className={`flex-1 h-px mt-2.5 ${i < 2 ? 'bg-[#094777]/30' : 'bg-slate-200'}`} />}
              </React.Fragment>
            ))}
          </div>

          <div className="px-4 pt-4 space-y-2.5">
            {SANDBOX_ITEMS.map((i) => (
              <div key={i.sku} className="flex items-center gap-2.5">
                <img src={i.img} alt={i.name} className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold text-slate-800 truncate">{i.name}</p>
                  <p className="text-[9px] text-slate-400 truncate">{i.variant} · {i.category}</p>
                </div>
                <span className="text-[11px] font-bold text-slate-700 shrink-0">{usd2(i.price)}</span>
              </div>
            ))}
          </div>

          {/* Voucher box: typing reruns the verdict live; Apply/Remove only flip entered/typed. */}
          <div className="px-4 pt-4">
            <p className={T.microLabel}>Promotional voucher or artisan gift token</p>
            <div className="mt-1.5 flex items-stretch gap-2">
              <div className="relative flex-1">
                <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={voucher}
                  onChange={(e) => {
                    setTyped(e.target.value.toUpperCase());
                    setEntered(false);
                  }}
                  placeholder="Enter code"
                  className={`${T.input} pl-9 font-mono tracking-wider`}
                />
              </div>
              <button
                onClick={() => {
                  setEntered(true);
                  showToast(
                    okToRedeem
                      ? `${voucher} applied at checkout · basket drops to ${usd2(afterTotal)}.`
                      : `${voucher || 'That key'} rejected at step 2 · the basket stays at ${usd2(bareTotal)}.`
                  );
                }}
                className={T.solidBtn}
              >
                Apply
              </button>
            </div>

            <div
              className={`mt-2 rounded-xl border px-3.5 py-2.5 ${
                !entered ? 'border-slate-200 bg-slate-50' : verdict.tone === 'ok' ? 'border-emerald-200 bg-emerald-50' : 'border-rose-200 bg-rose-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p
                  className={`text-[10px] font-extrabold uppercase tracking-wider ${
                    !entered ? 'text-slate-500' : verdict.tone === 'ok' ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {verdict.head}
                </p>
                {entered && (
                  <button
                    onClick={() => {
                      setEntered(false);
                      setTyped(null);
                      showToast(`${voucher || 'The code'} removed · the basket is back to its standalone price.`);
                    }}
                    className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 hover:text-rose-600 cursor-pointer flex items-center gap-1"
                  >
                    <X className="w-2.5 h-2.5" />
                    Remove
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-600 mt-1 leading-snug">{verdict.body}</p>
            </div>
          </div>

          {/* Totals: rebate, shipping refund and 8% VAT rebuild the projected checkout price. */}
          <div className="px-4 pt-4 pb-4 space-y-2 text-[11px]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Cart Subtotal</span>
              <span className="font-bold text-slate-900">{usd2(BASKET_SUBTOTAL)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className={redeemed ? 'font-bold text-[#094777]' : 'text-slate-400'}>
                {redeemed ? `${d.code} (${rateLabel})` : `${voucher || 'No code'} · not applied`}
              </span>
              <span className={`font-bold ${redeemed ? 'text-emerald-600' : 'text-slate-400'}`}>−{usd2(discount)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Estimated Shipping</span>
              <span className={`font-bold ${shipCost === 0 ? 'text-emerald-600' : 'text-slate-900'}`}>{shipCost === 0 ? 'Covered' : usd2(shipCost)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Estimated Sales Tax (8%)</span>
              <span className="font-bold text-slate-900">{usd2(taxed)}</span>
            </div>

            <div className="mt-1 rounded-xl bg-[#094777]/[0.06] border border-[#094777]/15 px-3.5 py-3 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Projected Total</p>
                <p className="text-[9px] text-slate-400 mt-0.5">Inclusive of all duties &amp; local VAT</p>
              </div>
              <p className="text-xl font-extrabold text-[#094777] leading-none whitespace-nowrap">{usd2(projected)}</p>
            </div>
            {redeemed && (
              <p className="text-[10px] font-bold text-emerald-600 flex items-center gap-1.5">
                <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
                The shopper saves {usd2(saved)} · {rateLabel} off a {usd2(BASKET_SUBTOTAL)} basket.
              </p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 px-4 pb-4 text-center">
            {[
              { icon: Truck, label: 'Island-wide 48h dispatch' },
              { icon: BadgeCheck, label: 'Guaranteed authentic' },
              { icon: ShoppingBag, label: 'Artisan gift curation' },
            ].map((t) => (
              <div key={t.label} className="rounded-xl bg-slate-50 border border-slate-100 px-1.5 py-2.5">
                <t.icon className="w-3.5 h-3.5 text-[#094777] mx-auto" />
                <p className="text-[7px] font-extrabold uppercase tracking-wide text-slate-500 mt-1.5 leading-tight">{t.label}</p>
              </div>
            ))}
          </div>

          <div className="px-4 py-3 bg-slate-50/80 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <p className={T.microLabel}>Pay with</p>
              <span className="text-[9px] font-bold text-slate-400 flex items-center gap-1">
                <Lock className="w-2.5 h-2.5" />
                256-bit encrypted
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {['VISA', 'MASTERCARD', 'AMEX', 'PAYHERE', 'COD'].map((x) => (
                <span key={x} className="px-2 py-1 rounded-md bg-white border border-slate-200 text-[8px] font-extrabold tracking-wider text-slate-500">
                  {x}
                </span>
              ))}
            </div>
            <p className="text-[9px] text-slate-400 mt-2 leading-snug">
              Shoppers are redirected to the PayHere dialog · card data never touches the storefront.
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  // Margin vs the 25% guard rail, worst-case liability (quota x avg claim) and the seeded curve.
  const safeguards = (
    <Card title="Financial Safeguards & Margin Diagnostics" sub="What the model costs if every claim lands at the average basket.">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-3">
          <p className={T.microLabel}>Net Gross Margin</p>
          <p className={`text-lg font-extrabold leading-tight mt-1 ${margin >= 25 ? 'text-emerald-600' : 'text-rose-600'}`}>{margin.toFixed(1)}%</p>
          <p className="text-[10px] text-slate-500 mt-0.5">{margin >= 25 ? 'Safe (>25% Buffer)' : 'Below the 25% guard rail'}</p>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-3">
          <p className={T.microLabel}>Max Liability</p>
          <p className={`text-lg font-extrabold leading-tight mt-1 ${d.quota ? 'text-slate-900' : 'text-rose-600'}`}>{d.quota ? usd0(liability) : 'Open'}</p>
          <p className="text-[10px] text-slate-500 mt-0.5">{d.quota ? `${fmtInt(d.quota)} claims × ${usd0(avg)} avg` : 'No global quota set'}</p>
        </div>
      </div>
      <div className="mt-4">
        <div className="flex items-center justify-between gap-2">
          <p className={T.microLabel}>Projected 30-Day Redemption Curve</p>
          <span className="text-[10px] font-bold text-slate-500">Peak: Day {curvePeak(curve)}</span>
        </div>
        <Curve data={curve} />
        <p className="text-[10px] text-slate-400 leading-relaxed mt-1">
          Modeled from the {usd2(LEDGER.burnUsd)} burn allocation · {LEDGER.avgRatePct}% average discount rate across live rules.
        </p>
      </div>
    </Card>
  );

  // readiness() pre-flight checklist scored to a percentage; a zero-coverage scope adds an explainer.
  const readinessCard = (
    <Card title="Promotion Readiness" sub="Pre-flight checks the checkout desk runs before the code is accepted.">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-bold text-slate-700">{ready.pct}% Ready</span>
        <span className={`font-extrabold ${ready.pct === 100 ? 'text-emerald-600' : 'text-amber-600'}`}>{ready.checks.filter((c) => c.ok).length}/{ready.checks.length} checks</span>
      </div>
      <div className="mt-2 h-2 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full rounded-full ${ready.pct === 100 ? 'bg-emerald-500' : 'bg-amber-400'}`} style={{ width: `${ready.pct}%` }} />
      </div>
      <div className="mt-3 space-y-2">
        {ready.checks.map((c) => (
          <p key={c.label} className="flex items-start gap-2 text-[11px]">
            <span className={`mt-0.5 w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${c.ok ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-600'}`}>
              {c.ok ? <Check className="w-2.5 h-2.5" /> : <X className="w-2.5 h-2.5" />}
            </span>
            <span className={c.ok ? 'text-slate-600' : 'text-slate-400'}>{c.label}</span>
          </p>
        ))}
      </div>
      {coverage === 0 && (
        <p className="mt-3 text-[11px] font-bold text-rose-600">
          {d.scope === 'categories'
            ? 'None of the simulated basket lines sit in the merchandised categories · the code will only redeem elsewhere.'
            : 'None of the simulated basket lines sit in the assigned SKUs · the code will only redeem elsewhere.'}
        </p>
      )}
    </Card>
  );

  // Lifecycle card: delete opens the erase modal (saved rules only), the audit log needs a saved rule.
  const danger = (
    <div className={`${T.card} p-5 sm:p-6 border-rose-200/70`}>
      <h3 className="text-sm font-bold text-rose-600 tracking-tight">Campaign Lifecycle</h3>
      <p className="text-[11px] text-slate-500 mt-1">Pausing stops new claims instantly; already-redeemed baskets keep their discount.</p>
      {!isNew && (
        <button
          onClick={() => {
            setEraseText('');
            setErase(true);
          }}
          className="mt-4 w-full px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer flex items-center justify-center gap-2"
        >
          <Ban className="w-3.5 h-3.5" />
          Deactivate &amp; Delete Coupon
        </button>
      )}
      <button
        onClick={() => setAuditOpen(true)}
        disabled={isNew}
        className="mt-2 w-full px-3 py-2 rounded-lg text-[11px] font-bold cursor-pointer flex items-center justify-center gap-2 bg-slate-50 border border-slate-200/70 text-slate-600 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <Clock className="w-3.5 h-3.5" />
        Audit Log {isNew ? '· available after saving' : `#${coupon!.auditNo}`}
      </button>
    </div>
  );

  // ------------------------------------------------------- layout and modals
  return (
    <div className="space-y-6 pb-10">
      {header}

      {/* Preset strip: shown when the list's template launcher pre-filled the draft. */}
      {presetId && (
        <div className="rounded-xl bg-[#094777]/[0.06] border border-[#094777]/20 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-slate-700">
            <b className="font-bold">{PRESETS.find((p) => p.id === presetId)?.title}</b> template pre-filled · adjust the code and window, then create the rule.
          </p>
          <button
            onClick={() => {
              setD(PRESET_BASE(null));
              setDirty(true);
              showToast('Preset cleared · back to the blank promotional model.');
            }}
            className="text-[11px] font-bold text-[#094777] hover:underline cursor-pointer"
          >
            Reset template
          </button>
        </div>
      )}

      {/* Two-column shell: six form cards left, sandbox + diagnostics + lifecycle right. */}
      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6">
          {identity}
          {discountCard}
          {eligibility}
          {quotas}
          {catalog}
          {schedule}
        </div>
        <div className="space-y-6">
          {sandboxCard}
          {safeguards}
          {readinessCard}
          {danger}
        </div>
      </div>

      {/* Category picker: local search over CATEGORY_POOL; Apply Scope commits catDraft into the draft. */}
      {catOpen && (
        <Modal title="Browse Categories" sub="Merchandise the promotion onto the catalog sections it should fund." onClose={() => setCatOpen(false)} width="max-w-xl">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={catQuery} onChange={(e) => setCatQuery(e.target.value)} placeholder="Search the 14 merchandised categories…" className={T.input} />
          </div>
          <div className="mt-4 grid sm:grid-cols-2 gap-2 max-h-[300px] overflow-y-auto pr-1">
            {CATEGORY_POOL.filter((c) => c.toLowerCase().includes(catQuery.trim().toLowerCase())).map((c) => {
              const on = catDraft.includes(c);
              return (
                <button key={c} onClick={() => setCatDraft(on ? catDraft.filter((x) => x !== c) : [...catDraft, c])} className={`flex items-center gap-2.5 text-left px-3 py-2.5 rounded-xl border cursor-pointer ${on ? 'border-[#094777]/40 bg-[#094777]/[0.05]' : 'border-slate-200 hover:bg-slate-50'}`}>
                  <span className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${on ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-300 text-transparent'}`}>
                    <Check className="w-3 h-3" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700">{c}</span>
                </button>
              );
            })}
          </div>
          <ModalFoot note={`${fmtInt(catDraft.length)} of ${CATEGORY_POOL.length} categories selected`}>
            <CancelButton onClick={() => setCatOpen(false)} />
            <button
              onClick={() => {
                set('categories', catDraft);
                setCatOpen(false);
                showToast(catDraft.length ? `${catDraft.length} categor${catDraft.length === 1 ? 'y' : 'ies'} merchandised onto ${d.code || 'the draft'}.` : 'Category scope emptied · switch to storewide to keep redeeming.');
              }}
              className={T.solidBtn}
            >
              <Check className="w-3.5 h-3.5" />
              Apply Scope
            </button>
          </ModalFoot>
        </Modal>
      )}

      {/* SKU picker: matches SKU, product or category text; Assign commits skuDraft into the draft. */}
      {skuOpen && (
        <Modal title="Assign Product SKUs" sub="Pick the exact stock keeping units the voucher may redeem against." onClose={() => setSkuOpen(false)} width="max-w-2xl">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={skuQuery} onChange={(e) => setSkuQuery(e.target.value)} placeholder="Search by SKU, product or category…" className={T.input} />
          </div>
          <div className="mt-4 grid sm:grid-cols-2 gap-2 max-h-[340px] overflow-y-auto pr-1">
            {SKU_POOL.filter((s) => `${s.sku} ${s.name} ${s.category}`.toLowerCase().includes(skuQuery.trim().toLowerCase())).map((s) => {
              const on = skuDraft.includes(s.sku);
              return (
                <button key={s.sku} onClick={() => setSkuDraft(on ? skuDraft.filter((x) => x !== s.sku) : [...skuDraft, s.sku])} className={`flex items-start gap-3 text-left px-3 py-2.5 rounded-xl border cursor-pointer ${on ? 'border-[#094777]/40 bg-[#094777]/[0.05]' : 'border-slate-200 hover:bg-slate-50'}`}>
                  <img src={s.img} alt={s.name} className="w-9 h-9 rounded-lg object-cover shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-[11px] font-bold text-slate-800 truncate">{s.name}</span>
                    <span className="block text-[10px] text-slate-500 truncate">{s.variant}</span>
                    <span className="block text-[10px] font-mono text-slate-400 mt-0.5">{s.sku} · {usd2(s.price)}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <ModalFoot note={`${fmtInt(skuDraft.length)} SKU${skuDraft.length === 1 ? '' : 's'} will be promoted`}>
            <CancelButton onClick={() => setSkuOpen(false)} />
            <button
              onClick={() => {
                set('skus', skuDraft);
                setSkuOpen(false);
                showToast(`${skuDraft.length} SKU${skuDraft.length === 1 ? '' : 's'} assigned to ${d.code || 'the draft'}.`);
              }}
              className={T.solidBtn}
            >
              <Check className="w-3.5 h-3.5" />
              Assign SKUs
            </button>
          </ModalFoot>
        </Modal>
      )}

      {/* Audit ledger: mock append-only events with pseudo-hashes; CSV export built client-side. */}
      {auditOpen && !isNew && (
        <Modal title={`Audit Log #${coupon!.auditNo}`} sub="Append-only ledger for this promotional rule." onClose={() => setAuditOpen(false)} width="max-w-xl">
          <div className="space-y-2.5">
            {auditFor(d).map((e) => (
              <div key={e.id} className="rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xs font-bold text-slate-900">{e.title}</p>
                  <span className="text-[10px] text-slate-400 font-mono">{e.time}</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{e.body}</p>
                <code className="block mt-2 text-[9px] font-mono text-slate-400 break-all">sha256:{auditHash(e.id)}</code>
              </div>
            ))}
          </div>
          <ModalFoot
            note={
              <button
                onClick={() => {
                  const rows = auditFor(d).map((e) => `"${e.title}","${e.body.replace(/"/g, '""')}","${e.time}"`);
                  const url = URL.createObjectURL(new Blob([['"Event","Detail","Timestamp (UTC)"', ...rows].join('\n')], { type: 'text/csv;charset=utf-8' }));
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${d.code}-promotion-audit.csv`;
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  URL.revokeObjectURL(url);
                  showToast('Promotion audit exported as CSV.');
                }}
                className="text-[11px] font-bold text-[#094777] hover:underline cursor-pointer flex items-center gap-1"
              >
                <Download className="w-3 h-3" />
                Export ledger
              </button>
            }
          >
            <button onClick={() => setAuditOpen(false)} className={T.ghostBtn}>
              Close
            </button>
          </ModalFoot>
        </Modal>
      )}

      {/* Delete confirm: the code must be typed verbatim; toggling to inactive is the reversible alternative. */}
      {erase && !isNew && (
        <Modal title={`Deactivate & Delete ${d.code}`} sub="Both actions take effect on the checkout dictionary immediately." onClose={() => { setErase(false); setEraseText(''); }} width="max-w-lg">
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3.5 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <p className="text-[11px] text-rose-800 leading-relaxed">
              {fmtInt(d.used)} redemption{d.used === 1 ? '' : 's'} already settled against this rule. Historical ledgers keep their attribution, but the code stops working immediately.
            </p>
          </div>
          <div className="mt-4">
            <button
              onClick={() => {
                const next = d.status === 'inactive' ? 'active' : 'inactive';
                onStatus(d.code, next);
                setErase(false);
                showToast(next === 'inactive' ? `${d.code} deactivated · new claims blocked, the rule stays in the ledger.` : `${d.code} reactivated · redemptions reopened.`);
              }}
              className="w-full px-3 py-2.5 rounded-lg bg-white border border-slate-300 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer flex items-center justify-center gap-2"
            >
              <Ban className="w-3.5 h-3.5" />
              {d.status === 'inactive' ? 'Reactivate Promotion Instead' : 'Deactivate Promotion Instead'}
            </button>
          </div>
          <div className="mt-4">
            <Field label={`Type “${d.code}” to confirm deletion`} required>
              <input value={eraseText} onChange={(e) => setEraseText(e.target.value.toUpperCase())} placeholder={d.code} className={`${T.input} pl-3 font-mono`} />
            </Field>
          </div>
          <ModalFoot note="Deactivating is reversible · deleting is not.">
            <CancelButton onClick={() => { setErase(false); setEraseText(''); }} />
            <button
              disabled={eraseText !== d.code}
              onClick={() => {
                setErase(false);
                setEraseText('');
                onDelete(d.code);
              }}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg cursor-pointer transition-colors flex items-center gap-2"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Coupon
            </button>
          </ModalFoot>
        </Modal>
      )}
      {/* Full-screen storefront checkout overlay sharing the live draft object. */}
      {preview && <CheckoutPreview coupon={d} showToast={showToast} onClose={() => setPreview(false)} />}
    </div>
  );
}

// ------------------------------------------------------------------ viz + seeding helpers
/** Area sparkline for the projected redemption curve; the peak column is highlighted. */
function Curve({ data }: { data: number[] }) {
  const max = Math.max(...data);
  const peak = data.indexOf(max);
  // Map samples onto a 280x58 viewBox; y is inverted so heavier redemption sits taller.
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 280},${54 - (v / max) * 44}`);
  const area = `0,58 ${pts.join(' ')} 280,58`;
  return (
    <svg viewBox="0 0 280 58" preserveAspectRatio="none" className="w-full h-16 mt-2" aria-hidden="true">
      <polygon points={area} fill="#094777" fillOpacity="0.12" />
      <polyline points={pts.join(' ')} fill="none" stroke="#094777" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={pts[peak].split(',')[0]} cy={pts[peak].split(',')[1]} r="2.6" fill="#094777" />
    </svg>
  );
}

/** Blank draft for the create screen, or the pre-filled draft a promotion preset asks for. */
function PRESET_BASE(presetId: string | null): Coupon {
  const preset = PRESETS.find((p) => p.id === presetId);
  return preset ? { ...DRAFT_DEFAULT(), ...preset.patch } : DRAFT_DEFAULT();
}
