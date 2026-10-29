// Storefront checkout overlay of the coupon editor: CouponCreate mounts it from its "Preview at
// Checkout" button. It renders the store's review-and-pay step around one fixed package basket so
// the admin can watch the coupon rule being edited redeem, get rejected or hit its caps live. All
// prices, shipping and the shopper record are mocked in-file plus couponsData.ts - there is no backend.
import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Facebook,
  Instagram,
  Lock,
  Mail,
  MapPin,
  Menu,
  Package,
  Phone,
  Search,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Twitter,
  User,
  X,
  Youtube,
} from 'lucide-react';
import matchaImg from '../assets/images/product_matcha_jar_1792472407247.jpg';
import { COUPON_NOW, Coupon, SKU_POOL, codePattern, dayMonth } from './couponsData';

// ------------------------------------------------------------------ currency and basket fixture constants

/** Gateway rate the storefront prices at · admin rules are authored in USD. */
const RATE = 288;

const lkr = (n: number) => `LKR ${Math.round(n).toLocaleString('en-US')}`;
// Converts a USD rule field (fixed value, cap, minimum spend) into storefront LKR.
const usdToLkr = (n: number) => n * RATE;

/** The curated package the mock checkout reviews, and the catalog SKUs inside it. */
const PACKAGE_SKUS = ['MP-CER-250', 'TF-1000-BLK', 'EDP-AMB-50'];
const PACKAGE_LINES = SKU_POOL.filter((s) => PACKAGE_SKUS.includes(s.sku));
// LKR price lines of the fixed basket: the base set plus two hand-picked add-ons.
const BASE_SET = 25000;
const ADD_ONS = [
  { name: 'Organic Barista Oat Milk 1L', price: 1200 },
  { name: 'Hand-thrown Stoneware Mug (250ml)', price: 3800 },
];
// Headline LKR figures the summary prints: full value, standing bundle credit, then the voucher base.
const STANDALONE_VALUE = 34600;
const BUNDLE_CREDIT = 5800;
/** What the voucher redeems against once the bundle credit has landed. */
const PACKAGE_TOTAL = STANDALONE_VALUE - BUNDLE_CREDIT;
// Fixed item count (4 core + 4 add-ons) that quantity-minimum rules are checked against.
const ITEMS_IN_BASKET = 8;

// Static storefront chrome: header nav, the checkout stepper, card brands and footer link columns.
const NAV = ['Products', 'Categories', 'Collection', 'Packages'];
// Stepper labels; index 2 ("Review & Payhere") is always the step the preview sits on.
const STEPS = ['Specification & Inclusions', 'Shipping & Delivery', 'Review & Payhere', 'Confirmation'];
const BRANDS = ['VISA', 'Mastercard', 'AMEX', 'PayPal'];
const FOOTER_COLS: { head: string; links: string[] }[] = [
  { head: 'Shop', links: ['Products', 'Categories', 'Collections', 'Packages', 'New Arrivals', 'Clearance'] },
  { head: 'Customer Care', links: ['Track My Order', 'Help Centre', 'Shopping', 'Returns', 'Contact Us'] },
  { head: 'Company', links: ['About Aethos', 'All Products', 'Careers', 'Privacy', 'Terms'] },
];

// ------------------------------------------------------------------ voucher eligibility evaluation

/** One redeem verdict: tone picks the panel colour, discount is in LKR, note flags a not-yet-open window. */
interface Redeem {
  tone: 'idle' | 'ok' | 'bad';
  head: string;
  body: string;
  discount: number;
  shipCredit?: boolean;
  note?: string;
}

/** The resting panel before any code is applied: zero discount with explainer copy. */
const IDLE: Redeem = {
  tone: 'idle',
  head: 'No voucher entered',
  body: 'This is what every shopper pays until a code clears the checkout dictionary.',
  discount: 0,
};

/** Runs the draft coupon through the checkout's validation order against the fixed package basket; `key` is the typed code. */
function redeem(c: Coupon, key: string): Redeem {
  // Shopper-typed codes are matched case-insensitively, like the storefront voucher field.
  const code = key.trim().toUpperCase();
  // Kind-specific headline text: percent, "Free Shipping", or the fixed USD amount shown in LKR.
  const rateLabel = c.kind === 'percentage' ? `${c.value}%` : c.kind === 'shipping' ? 'Free Shipping' : lkr(usdToLkr(c.value));
  // Scope test: storewide always passes; category scope needs a package line in a listed category; sku scope needs a package SKU.
  const inScope =
    c.scope === 'storewide'
      ? true
      : c.scope === 'categories'
      ? c.categories.some((x) => PACKAGE_LINES.some((p) => p.category === x))
      : c.skus.some((s) => PACKAGE_SKUS.includes(s));

  // Rejections are checked in storefront order: publishable code, exact match, enabled, in scope, unexpired, then minimums.
  if (!codePattern.test(c.code)) {
    return { tone: 'bad', head: 'Rule Not Publishable', body: 'This draft has no valid code yet, so the checkout dictionary has nothing to match against.', discount: 0 };
  }
  if (code !== c.code) {
    return { tone: 'bad', head: 'Code Not Recognised', body: `${code} is not a promotion this storefront publishes · checkout rejects the key before pricing.`, discount: 0 };
  }
  if (c.status === 'inactive') {
    return { tone: 'bad', head: 'Promotion Disabled', body: `${c.code} is switched off in the admin · the checkout dictionary stopped serving it.`, discount: 0 };
  }
  if (!inScope) {
    return { tone: 'bad', head: 'Outside Catalog Scope', body: `None of this package's items (${PACKAGE_LINES.map((p) => p.sku).join(', ')}) sit in the merchandised scope · checkout will not fund ${c.code} here.`, discount: 0 };
  }
  // Perpetual rules skip the clock; endTs is compared against the frozen console clock COUPON_NOW.
  if (!c.perpetual && c.endTs <= COUPON_NOW) {
    return { tone: 'bad', head: 'Promotion Expired', body: `${c.code} closed on ${dayMonth(c.endTs)} UTC · the storefront already dropped it from the voucher field.`, discount: 0 };
  }
  // A not-yet-open rule still prices here, but the panel carries a heads-up about its future window.
  const note = COUPON_NOW < c.startTs ? `Window opens ${dayMonth(c.startTs)} UTC · the totals below assume the rule goes live as scheduled.` : undefined;

  // Basket math is all LKR, so the USD minimum spend is converted before comparing.
  if (c.minMode === 'amount' && PACKAGE_TOTAL < usdToLkr(c.minSpend)) {
    return { tone: 'bad', head: 'Minimum Not Met', body: `This package lands at ${lkr(PACKAGE_TOTAL)} · ${c.code} needs a ${lkr(usdToLkr(c.minSpend))} basket to redeem.`, discount: 0, note };
  }
  if (c.minMode === 'quantity' && ITEMS_IN_BASKET < c.minQty) {
    return { tone: 'bad', head: 'Item Minimum Not Met', body: `${c.code} needs ${c.minQty} qualifying items · this package ships ${ITEMS_IN_BASKET}.`, discount: 0, note };
  }
  // Shipping kind never moves money: the courier on this package is already free, so shipCredit marks it absorbed.
  if (c.kind === 'shipping') {
    return {
      tone: 'ok',
      head: 'Threshold Verified',
      body: `${c.code} is applied · the insured island-wide courier on this package is already free, so the shipping credit has nothing left to absorb.`,
      discount: 0,
      shipCredit: true,
      note,
    };
  }

  // Percentage rules take pct of the basket and clamp at the cap (USD -> LKR); fixed rules clamp at the basket value.
  let discount = c.kind === 'percentage' ? (PACKAGE_TOTAL * c.value) / 100 : Math.min(usdToLkr(c.value), PACKAGE_TOTAL);
  let capped = false;
  if (c.kind === 'percentage' && c.cap && discount > usdToLkr(c.cap)) {
    discount = usdToLkr(c.cap);
    capped = true;
  }
  discount = Math.round(discount);
  return {
    tone: 'ok',
    head: 'Threshold Verified',
    body: `${c.code} applied · ${rateLabel} off the ${lkr(PACKAGE_TOTAL)} package${capped ? `, held down by the ${lkr(usdToLkr(c.cap))} deduction cap` : ''}.`,
    discount,
    note,
  };
}

// ------------------------------------------------------------------ overlay state and voucher round-trip

/** `coupon` is the draft rule being edited; CouponCreate mounts the overlay and Esc or a backdrop click closes it. */
interface Props {
  coupon: Coupon;
  showToast: (m: string) => void;
  onClose: () => void;
}

export default function CheckoutPreview({ coupon, showToast, onClose }: Props) {
  // Voucher key, whether a verdict is shown, the chosen payment instrument, the terms box and the footer newsletter address.
  const [key, setKey] = useState('');
  const [applied, setApplied] = useState(false);
  const [pay, setPay] = useState<'payhere' | 'cod' | 'bank'>('payhere');
  const [tos, setTos] = useState(false);
  const [mail, setMail] = useState('');

  // Esc dismisses the overlay, matching the Close button and the backdrop click.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Panel verdict: idle until Apply, then the draft rule is re-evaluated against the fixed package.
  const v = applied ? redeem(coupon, key) : IDLE;
  // Final basket total in LKR after the accepted voucher discount.
  const total = PACKAGE_TOTAL - v.discount;
  // Codes are matched upper-case; this display form is also what the toasts quote back.
  const entered = key.trim().toUpperCase();

  // Apply re-tests the typed key so the toast reports exactly what the panel then shows.
  const apply = () => {
    setApplied(true);
    const next = redeem(coupon, key);
    showToast(
      next.tone === 'ok'
        ? `${entered} redeemed at checkout · the package drops to ${lkr(PACKAGE_TOTAL - next.discount)}.`
        : `${next.head.toLowerCase()} · checkout keeps the package at ${lkr(PACKAGE_TOTAL)}.`
    );
  };

  // ------------------------------------------------------------------ storefront frame and overlay layout

  // Full-bleed backdrop closes the overlay on click; the inner card stops propagation so clicks inside survive.
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-[2px] overflow-y-auto" onClick={onClose}>
      <div className="min-h-full w-full flex justify-center sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-full max-w-[1180px] bg-white shadow-2xl flex flex-col sm:rounded-2xl overflow-hidden">
          {/* Sticky so the close bar stays reachable while the tall storefront scrolls inside the overlay. */}
          {/* admin strip */}
          <div className="sticky top-0 z-20 flex items-center gap-3 bg-[#0b1b2b] px-4 py-2.5">
            <span className="text-[9px] font-extrabold uppercase tracking-wider bg-white/10 text-white rounded-full px-2 py-0.5 shrink-0">
              Storefront Preview
            </span>
            <p className="text-[10px] text-white/55 truncate hidden sm:block">
              aethos.lk checkout step 3 · the rule you are editing is live in the voucher field below.
            </p>
            <button
              onClick={onClose}
              className="ml-auto flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-white/70 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-3 h-3" />
              Close · Esc
            </button>
          </div>

          {/* storefront header */}
          <div className="bg-[#094777] text-white px-5 sm:px-8 py-3.5 flex items-center gap-4">
            <Menu className="w-4 h-4 shrink-0 opacity-80" />
            <span className="flex items-center gap-2 shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              <span className="text-base font-extrabold tracking-tight">Aéthos</span>
            </span>
            <nav className="hidden lg:flex items-center gap-6 ml-6">
              {NAV.map((n) => (
                <span key={n} className="text-[11px] font-semibold text-white/85">
                  {n}
                </span>
              ))}
            </nav>
            <div className="ml-auto hidden md:flex items-center gap-2 bg-white/95 rounded-lg px-3 py-2 w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-[11px] text-slate-400">Search products, brands &amp; categories ...</span>
            </div>
            <span className="relative shrink-0">
              <ShoppingBag className="w-[18px] h-[18px]" />
              <span className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-amber-400 text-[8px] font-extrabold text-[#094777] flex items-center justify-center">
                3
              </span>
            </span>
            <User className="w-[18px] h-[18px] shrink-0" />
          </div>

          <div className="px-5 sm:px-8 py-6 bg-white">
            <button
              onClick={onClose}
              className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-700 hover:text-[#094777] cursor-pointer"
            >
              <ArrowLeft className="w-3 h-3" />
              Back to Packages
            </button>

            {/* stepper */}
            {/* Index 2 draws as the live step (ring), earlier steps as completed, later ones grey. */}
            <div className="mt-7 flex items-start max-w-3xl mx-auto">
              {STEPS.map((s, i) => (
                <React.Fragment key={s}>
                  <div className="flex flex-col items-center gap-2 shrink-0 w-24 sm:w-32">
                    <span
                      className={`w-7 h-7 rounded-full text-[11px] font-extrabold flex items-center justify-center ${
                        i === 2 ? 'bg-[#094777] text-white ring-4 ring-[#094777]/10' : i < 3 ? 'bg-[#094777] text-white' : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span className={`text-[8px] sm:text-[9px] font-extrabold uppercase tracking-wider text-center leading-tight ${i === 2 ? 'text-[#094777]' : 'text-slate-400'}`}>
                      {s}
                    </span>
                  </div>
                  {i < 3 && <span className={`flex-1 h-[2px] mt-3.5 ${i < 2 ? 'bg-[#094777]' : 'bg-slate-200'}`} />}
                </React.Fragment>
              ))}
            </div>

            <div className="mt-9 grid lg:grid-cols-[1fr_360px] gap-8 items-start">
              {/* left column */}
              <div>
                <div className="flex flex-wrap items-start justify-between gap-5 pb-6 border-b border-slate-200">
                  <div className="max-w-md">
                    <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Curated Order Validation</p>
                    <h3 className="text-xl font-bold text-slate-900 mt-1.5">Review Order &amp; Payment Method</h3>
                    <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
                      Confirm your customized package configuration, delivery coordinates, and complete payment via PayHere Sri Lanka.
                    </p>
                  </div>
                  <div className="flex items-center gap-3 rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
                    <img src={matchaImg} alt="The Everyday Matcha Ritual" className="w-16 h-16 rounded-lg object-cover" />
                    <div className="max-w-[190px]">
                      <p className="text-[11px] font-bold text-slate-800 leading-snug">The Everyday Matcha Ritual</p>
                      <p className="text-[9px] text-slate-500 mt-1 leading-snug">Includes 4 Curated Foundation Items + 4 Bespoke Add-ons</p>
                    </div>
                  </div>
                </div>

                {/* ------------------------------------------------------------------ address & shipping step (static recipient record) */}
                {/* shipping */}
                <div className="mt-6 rounded-2xl border border-slate-200 p-5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-wider text-[#094777]">
                      <Truck className="w-3.5 h-3.5" />
                      Shipping Destination &amp; Recipient
                    </p>
                    <button
                      onClick={() => showToast('Step 2 of the storefront flow is outside this preview · shipping coordinates come from the customer record.')}
                      className="text-[9px] font-extrabold uppercase tracking-wider text-amber-600 hover:text-amber-700 cursor-pointer"
                    >
                      Edit Coordinates
                    </button>
                  </div>
                  <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold text-slate-900">Sarah Jessica</p>
                      <p className="text-[11px] text-slate-500 mt-1">+94 77 123 4567 • sarahjes@gmail.com</p>
                      <p className="text-[11px] text-slate-600 mt-2 leading-relaxed">
                        <MapPin className="w-3 h-3 inline mr-1 text-slate-400" />
                        No. 42 Lake Drive,
                        <br />
                        Colombo 07, Western Province
                      </p>
                    </div>
                    <ul className="text-[9px] font-bold uppercase tracking-wider text-slate-500 space-y-1 text-right">
                      <li>• Insured island-wide courier</li>
                      <li>• Est. delivery: within 48 hours</li>
                      <li className="text-emerald-600">• Status: Ready for dispatch</li>
                    </ul>
                  </div>
                </div>

                {/* ------------------------------------------------------------------ payment step: three radio-style instruments + terms box */}
                {/* payment */}
                <div className="mt-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-wider text-[#094777]">
                      <Package className="w-3.5 h-3.5" />
                      Select Payment Instrument
                    </p>
                    <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-500">Encrypted Sandbox &amp; Production Gateway</p>
                  </div>

                  <div className="mt-3 space-y-3">
                    <Instrument on={pay === 'payhere'} onClick={() => setPay('payhere')} title="PayHere Sri Lanka (Online Card & Local Banking)" tag="Preferred">
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        Instant authorization via Central Bank approved national payment aggregator.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {BRANDS.map((b) => (
                          <span key={b} className="px-2.5 py-1.5 rounded-md bg-white border border-slate-200 text-[8px] font-extrabold tracking-wider text-slate-600">
                            {b}
                          </span>
                        ))}
                      </div>
                      <p className="mt-3 flex items-start gap-1.5 text-[9px] font-bold text-slate-500 leading-relaxed">
                        <Lock className="w-3 h-3 shrink-0 mt-px" />
                        You will be securely redirected to PayHere 256-bit encrypted gateway dialog to complete your transaction without leaving the session.
                      </p>
                    </Instrument>

                    <Instrument on={pay === 'cod'} onClick={() => setPay('cod')} title="Cash on Delivery (Island-Wide COD)">
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        Pay with physical cash or digital QR upon package handover by our verified white-glove courier.
                      </p>
                    </Instrument>

                    <Instrument on={pay === 'bank'} onClick={() => setPay('bank')} title="Direct Bank Transfer / Slip Upload">
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        Transfer directly to Commercial Bank of Ceylon PLC account and upload proof of receipt.
                      </p>
                    </Instrument>
                  </div>

                  <label className="mt-4 flex items-start gap-2.5 rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3.5 cursor-pointer">
                    <input type="checkbox" checked={tos} onChange={(e) => setTos(e.target.checked)} className="mt-0.5 w-3.5 h-3.5 accent-[#094777] cursor-pointer" />
                    <span className="text-[11px] text-slate-600 leading-relaxed">
                      I agree to the <span className="font-semibold text-slate-800 underline">Aéthos Terms of Service</span>, the complimentary{' '}
                      <span className="font-semibold text-slate-800 underline">7-Day Artisan Ceramic Exchange Pledge</span>, and acknowledge the privacy policy
                      processing standards.
                    </span>
                  </label>
                </div>
              </div>

              {/* right rail */}
              {/* ------------------------------------------------------------------ order summary rail: line items, voucher field, totals (sticky on desktop) */}
              <aside className="lg:sticky lg:top-16 space-y-4">
                <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-5">
                  <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Currency: LKR</p>
                  <h4 className="text-lg font-bold text-slate-900 mt-1">Order Summary</h4>

                  <div className="mt-4 space-y-2.5 text-[11px]">
                    {/* ------------------------------------------------------------------ totals math: LKR line items, bundle credit, voucher, final total */}
                    <Line label="Base Curated Set (4 Core Items)" value={lkr(BASE_SET)} />
                    <Line label={`Individual Add-ons Subtotal (${ADD_ONS.length} Items)`} value={lkr(ADD_ONS.reduce((n, a) => n + a.price, 0))} />
                    {ADD_ONS.map((a) => (
                      <div key={a.name} className="flex items-start justify-between gap-3 pl-2">
                        <span className="text-slate-400">• {a.name}</span>
                        <span className="text-slate-500 whitespace-nowrap">+{lkr(a.price)}</span>
                      </div>
                    ))}
                    <Line label="Standalone Total Value" value={lkr(STANDALONE_VALUE)} />
                  </div>

                  <div className="mt-3.5 rounded-xl bg-emerald-50/70 border border-emerald-100 px-3.5 py-3 flex items-start justify-between gap-3">
                    <span className="text-[11px] font-bold text-emerald-700 leading-snug">Bundle Preservation Discount (15%)</span>
                    <span className="text-[11px] font-extrabold text-emerald-700 whitespace-nowrap">−{lkr(BUNDLE_CREDIT)}</span>
                  </div>

                  <div className="mt-4">
                    <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-500">Promotional Voucher or Artisan Gift Token</p>
                    <div className="mt-2 flex items-stretch gap-2">
                      {/* Typing invalidates the last verdict until Apply runs again; the field pre-fills the draft's own code. */}
                      <input
                        value={key}
                        onChange={(e) => {
                          setKey(e.target.value.toUpperCase());
                          setApplied(false);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') apply();
                        }}
                        placeholder={coupon.code || 'Enter code'}
                        className="flex-1 min-w-0 px-3 py-2.5 text-[11px] font-mono tracking-wider text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#094777]/15"
                      />
                      <button onClick={apply} className="px-4 py-2.5 bg-[#094777] hover:bg-[#07385e] text-white text-[10px] font-extrabold uppercase tracking-wider rounded-lg cursor-pointer transition-colors shrink-0">
                        Apply
                      </button>
                    </div>

                    {v.tone !== 'idle' && (
                      <div className={`mt-2.5 rounded-xl border px-3.5 py-2.5 ${v.tone === 'ok' ? 'border-emerald-200 bg-emerald-50' : 'border-rose-200 bg-rose-50'}`}>
                        <div className="flex items-center justify-between gap-2">
                          <p className={`text-[9px] font-extrabold uppercase tracking-wider ${v.tone === 'ok' ? 'text-emerald-700' : 'text-rose-700'}`}>{v.head}</p>
                          <button
                            onClick={() => {
                              setApplied(false);
                              setKey('');
                              showToast(`${entered} removed · the package is back to ${lkr(PACKAGE_TOTAL)}.`);
                            }}
                            className="flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-wider text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <X className="w-2.5 h-2.5" />
                            Remove
                          </button>
                        </div>
                        <p className="text-[10px] text-slate-600 mt-1 leading-relaxed">{v.body}</p>
                        {v.note && <p className="text-[9px] font-bold text-amber-700 mt-1.5 leading-relaxed">{v.note}</p>}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 space-y-2.5 text-[11px]">
                    {/* The coupon line appears only once the code is accepted and adds a discount or a courier credit. */}
                    {v.tone === 'ok' && (v.discount > 0 || v.shipCredit) ? (
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-bold text-[#094777]">
                          {coupon.code} {coupon.kind === 'shipping' ? '(Courier Credit)' : `(${coupon.kind === 'percentage' ? `${coupon.value}%` : lkr(usdToLkr(coupon.value))})`}
                        </span>
                        <span className="font-extrabold text-emerald-600 whitespace-nowrap">{v.discount ? `−${lkr(v.discount)}` : 'Included'}</span>
                      </div>
                    ) : null}
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-500">Island-Wide Insured Courier</span>
                      <span className="font-extrabold text-emerald-600">FREE</span>
                    </div>
                  </div>

                  <div className="mt-3.5 rounded-xl bg-white border border-slate-200 px-3.5 py-3 flex items-end justify-between gap-3">
                    {/* Final basket total in LKR; storefront prices are quoted VAT-inclusive, so no tax line is computed. */}
                    <div className="min-w-0">
                      <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-500">Final Package Total</p>
                      <p className="text-[9px] text-slate-400 mt-0.5">Inclusive of all duties &amp; local VAT</p>
                    </div>
                    <p className="text-xl font-extrabold text-[#094777] leading-none whitespace-nowrap">{lkr(total)}</p>
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-50 border border-slate-200/70 px-5 py-4 flex items-start gap-3">
                  <BadgeCheck className="w-4 h-4 text-[#094777] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-800">Batch &amp; Dispatch Certified</p>
                    <p className="text-[10px] text-slate-500 mt-1 leading-relaxed">Inspected at Aéthos Vault No. 04. Serial No. #LK-2025-9981</p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 text-center">
                  {[
                    { icon: Truck, label: 'Island-wide 48h dispatch' },
                    { icon: ShieldCheck, label: 'Guaranteed authentic' },
                    { icon: Package, label: 'Artisan gift curation' },
                  ].map((t) => (
                    <div key={t.label} className="rounded-xl border border-slate-200/70 px-2 py-3">
                      <t.icon className="w-4 h-4 text-[#094777] mx-auto" />
                      <p className="text-[7px] font-extrabold uppercase tracking-wider text-slate-500 mt-1.5 leading-tight">{t.label}</p>
                    </div>
                  ))}
                </div>

                <div className="flex items-stretch gap-2">
                  <button
                    onClick={onClose}
                    className="flex-1 px-3 py-3 rounded-lg bg-slate-100 text-[9px] font-extrabold uppercase tracking-wider text-slate-600 hover:bg-slate-200 cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    Back to Inclusions
                  </button>
                  {/* Checkout is gated on the terms box; every instrument only toasts its mocked gateway outcome. */}
                  <button
                    disabled={!tos}
                    onClick={() =>
                      showToast(
                        pay === 'payhere'
                          ? `PayHere dialog would open for ${lkr(total)} · card data never touches the storefront.`
                          : pay === 'cod'
                          ? `Cash on delivery would be booked at ${lkr(total)} · courier collects on handover.`
                          : `Bank transfer instructions would be emailed for ${lkr(total)} · slip review before dispatch.`
                      )
                    }
                    className="flex-[1.4] px-3 py-3 rounded-lg bg-[#094777] hover:bg-[#07385e] disabled:opacity-40 disabled:cursor-not-allowed text-white text-[9px] font-extrabold uppercase tracking-wider cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
                  >
                    Continue to Review &amp; Payment
                    <ArrowLeft className="w-3 h-3 rotate-180" />
                  </button>
                </div>
                {!tos && <p className="text-[9px] font-bold text-slate-400 text-right">Accept the terms &amp; exchange pledge to continue.</p>}
              </aside>
            </div>
          </div>

          {/* storefront footer */}
          <div className="bg-[#094777] text-white mt-auto">
            <div className="px-5 sm:px-8 py-9 grid sm:grid-cols-2 lg:grid-cols-5 gap-8">
              <div className="lg:col-span-2">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  <span className="text-base font-extrabold tracking-tight">Aéthos</span>
                </span>
                <p className="text-[11px] text-white/60 mt-3 leading-relaxed max-w-xs">
                  Everyday Essentials And Considered Finds, Delivered Island-Wide. Curated Categories, Honest Prices, And Support That Actually Responds.
                </p>
                <ul className="mt-4 space-y-2 text-[11px] text-white/70">
                  <li className="flex items-center gap-2"><MapPin className="w-3 h-3 text-white/50" /> 124 Peradeniya Road, Kandy, Sri Lanka</li>
                  <li className="flex items-center gap-2"><Phone className="w-3 h-3 text-white/50" /> +94 81 222 4567</li>
                  <li className="flex items-center gap-2"><Mail className="w-3 h-3 text-white/50" /> Hello@Aethos.Lk</li>
                </ul>
              </div>
              {FOOTER_COLS.map((col) => (
                <div key={col.head}>
                  <p className="text-[9px] font-extrabold uppercase tracking-wider text-white/80">{col.head}</p>
                  <ul className="mt-3 space-y-2">
                    {col.links.map((l) => (
                      <li key={l} className="text-[11px] text-white/55">
                        {l}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <div>
                <p className="text-[9px] font-extrabold uppercase tracking-wider text-white/80">Subscribe</p>
                <p className="text-[11px] text-white/55 mt-3 leading-relaxed">Get Early Access To Sales, New Arrivals, And Members-Only Offers.</p>
                <div className="mt-3 flex items-stretch gap-1.5">
                  <input
                    value={mail}
                    onChange={(e) => setMail(e.target.value)}
                    placeholder="Enter your email"
                    className="min-w-0 flex-1 px-2.5 py-2 text-[11px] text-slate-800 bg-white/95 rounded-md focus:outline-none"
                  />
                  <button
                    onClick={() => showToast(mail.includes('@') ? `${mail} added to the sandbox subscriber list · preview only, nothing leaves the admin.` : 'Enter a valid email to test the subscribe flow.')}
                    className="px-3 py-2 rounded-md bg-slate-100 text-[11px] font-bold text-slate-700 hover:bg-white cursor-pointer shrink-0"
                  >
                    Subscribe
                  </button>
                </div>
                <div className="mt-4 flex items-center gap-2">
                  {[Facebook, Instagram, Twitter, Youtube].map((Icon, i) => (
                    <span key={i} className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center">
                      <Icon className="w-3.5 h-3.5 text-white/70" />
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-5 sm:px-8 py-5 border-t border-white/10 flex flex-wrap items-center gap-x-8 gap-y-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-white/80">We Accept</span>
                {[...BRANDS, 'COD'].map((b) => (
                  <span key={b} className="px-2 py-1 rounded bg-white text-[8px] font-extrabold tracking-wider text-slate-700">
                    {b}
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-6 ml-auto text-[10px] text-white/60">
                <span className="flex items-center gap-1.5"><ShieldCheck className="w-3 h-3" /> Secure checkout</span>
                <span className="flex items-center gap-1.5"><Truck className="w-3 h-3" /> Island-wide delivery</span>
                <span className="flex items-center gap-1.5"><ArrowLeft className="w-3 h-3" /> Easy 7-day returns</span>
              </div>
            </div>

            <div className="px-5 sm:px-8 py-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-[10px] text-white/45">
              <p>Copyright © 2026 Aéthos Pvt Ltd. All rights reserved. · Developed By allinOne</p>
              <p className="flex flex-wrap gap-x-4">
                <span>Terms of Service</span>
                <span>Privacy Policy</span>
                <span>Cookie Policy</span>
                <span>Sitemap</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ presentational sub-components

/** One label/value row in the Order Summary; the value arrives pre-formatted as LKR text. */
function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-slate-500">{label}</span>
      <span className="font-bold text-slate-800 whitespace-nowrap">{value}</span>
    </div>
  );
}

/** Radio-style payment card: `on` paints the selected state, `tag` is an optional badge such as "Preferred". */
function Instrument({ on, onClick, title, tag, children }: { on: boolean; onClick: () => void; title: string; tag?: string; children: React.ReactNode }) {
  return (
    <div className={`rounded-2xl border p-4 transition-colors ${on ? 'border-[#094777]/40 bg-[#094777]/[0.03]' : 'border-slate-200 bg-slate-50/60'}`}>
      <button onClick={onClick} className="w-full flex items-start gap-3 text-left cursor-pointer">
        <span className={`mt-1 w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${on ? 'border-[#094777]' : 'border-slate-300 bg-white'}`}>
          {on && <span className="w-1.5 h-1.5 rounded-full bg-[#094777]" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-900">{title}</span>
            {tag && <span className="text-[8px] font-extrabold uppercase tracking-wider bg-[#094777] text-white rounded px-1.5 py-0.5">{tag}</span>}
          </span>
          <span className="block mt-1.5">{children}</span>
        </span>
      </button>
    </div>
  );
}
