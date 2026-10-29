// Loyalty / rewards-programme screen of the admin console, rendered by the Dashboard shell when
// activeNav === 'Loyalty'. Configures global earning/redemption mechanics and the four member tiers,
// then lists a searchable, paginated member ledger with manual balance adjustments.
// All records come from loyaltyData.ts and local state - there is no backend.
import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  BadgeCheck,
  ChevronDown,
  Coins,
  Download,
  MailCheck,
  Plus,
  Search,
  Settings2,
  SlidersHorizontal,
} from 'lucide-react';
import { CancelButton, Chip, EmptyRow, FilterPill, Modal, ModalFoot, PageHeader, Pager, T, fmtInt } from './ui';
import { initialsOf } from './usersData';
import {
  AUDIT_COLUMNS,
  CALC_STEPS,
  DEFAULT_CONFIG,
  EXPIRY_OPTIONS,
  LOYALTY_NOW,
  OPERATOR,
  OUTSTANDING_POINTS,
  QUICK_CREDITS,
  REASONS,
  SORTS,
  TIERS,
  TIER_PILLS,
  TOTAL_MEMBERS,
  WORKED_EXAMPLE,
  auditCsv,
  cashBack,
  clampAdjust,
  fmtLkr,
  initialMembers,
  matchesQuery,
  pointsFromOrder,
  ptsToLkr,
  rateLabel,
  spendRange,
  tierOf,
  tierPct,
} from './loyaltyData';
import type { AdjustKind, AdjustMethod, LoyaltyConfig, MemberRow, TierDef, TierKey } from './loyaltyData';

// ------------------------------------------------------------------ local tokens

const plate = 'bg-[#F5F5F4] rounded-xl';
const section = 'text-[13px] font-bold text-[#101828]';
const caption = 'text-[11px] font-bold text-slate-500';
const numBox = 'bg-white rounded-lg border border-[#E9EDF2] px-3 py-2 flex items-center gap-3';
const numInput = 'w-16 text-right text-[15px] font-extrabold text-[#101828] bg-transparent focus:outline-none';
const rowBtn =
  'px-3.5 py-2 rounded-lg text-[11.5px] font-bold text-slate-700 bg-[#F5F5F4] hover:bg-[#E9EDF2] cursor-pointer transition-colors';

/** The mock's KPI tiles centre the label and value, then split the footer left/right. */
function StatCard({
  label,
  value,
  inline,
  left,
  right,
}: {
  label: string;
  value: string;
  inline?: React.ReactNode;
  left: React.ReactNode;
  right: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs px-5 py-4">
      <p className={`${T.label} text-center`}>{label}</p>
      <div className="mt-2.5 flex items-baseline justify-center gap-2 flex-wrap">
        <span className="text-[30px] font-extrabold leading-none tracking-tight text-[#101828]">{value}</span>
        {inline}
      </div>
      <div className="mt-3.5 flex items-start justify-between gap-3 text-[11px]">
        <span className="text-slate-500">{left}</span>
        <span className="font-semibold text-slate-700 text-right">{right}</span>
      </div>
    </div>
  );
}

/** "LKR 100" style editor: unit prefix on the left, bold right-aligned number. */
function NumField({ unit, value, onChange, width = 'w-16' }: { unit: string; value: number; onChange: (n: number) => void; width?: string }) {
  return (
    <span className={numBox}>
      <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">{unit}</span>
      <input
        type="number"
        min={0}
        value={value}
        onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
        className={`${numInput} ${width}`}
      />
    </span>
  );
}

/** Section heading with an optional right-aligned aside (used for live readouts like the burn-cap value). */
function FieldLabel({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <p className={section}>{children}</p>
      {aside}
    </div>
  );
}

// ------------------------------------------------------------------ accrual card

/** Base Accrual & Redemption panel: earning ratio, order floor, point value, expiry model and burn cap. */
function AccrualCard({ cfg, set }: { cfg: LoyaltyConfig; set: (patch: Partial<LoyaltyConfig>) => void }) {
  // Effective cash-back figure (rupees per point + redemption percentage) shown under the redemption block.
  const cb = cashBack(cfg);
  return (
    <section className={`${T.pad} space-y-5`}>
      <div>
        <h3 className="text-[17px] font-bold text-[#101828] tracking-tight">Base Accrual &amp; Redemption</h3>
        <p className="text-[12.5px] text-slate-500 mt-1">Ratio mechanics governing customer spend conversion</p>
      </div>

      <div className="space-y-2">
        <FieldLabel>Base Earning Ratio</FieldLabel>
        <div className={`${plate} px-4 py-3 flex items-center justify-between gap-3`}>
          <span className="text-[13.5px] text-slate-700">Earn 1 Point per</span>
          <NumField unit="LKR" value={cfg.earnPer} onChange={(n) => set({ earnPer: n })} />
        </div>
        <p className={caption}>Baseline across standard tier prior to tier multipliers.</p>
      </div>

      <div className="space-y-2">
        <FieldLabel>Minimum Spend to Accrue</FieldLabel>
        <div className={`${plate} px-4 py-3 flex items-center justify-between gap-3`}>
          <span className="text-[13.5px] text-slate-700">Order Subtotal Floor</span>
          <NumField unit="LKR" value={cfg.floor} onChange={(n) => set({ floor: n })} />
        </div>
      </div>

      <div className="space-y-2">
        <FieldLabel>Point Monetary Value (Redemption)</FieldLabel>
        <div className={`${plate} px-4 py-3 space-y-3`}>
          <div className="flex items-center justify-between gap-3">
            <span className="text-[13.5px] text-slate-700">{fmtInt(cfg.redeemPts)} Points Equals</span>
            <NumField unit="LKR" value={cfg.redeemValue} onChange={(n) => set({ redeemValue: n })} width="w-20" />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12px] font-bold text-slate-600">Effective Cash-Back Ratio:</span>
            <span className="text-[12.5px] font-extrabold text-[#B54708]">{cb.text}</span>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <FieldLabel>Point Expiration Model</FieldLabel>
        <span className="relative block">
          <select
            value={cfg.expiry}
            onChange={(e) => set({ expiry: e.target.value })}
            className="w-full appearance-none px-4 py-3 pr-10 text-[13.5px] font-semibold text-slate-800 bg-white border border-[#E9EDF2] rounded-xl cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#094777]/15"
          >
            {EXPIRY_OPTIONS.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
          <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </span>
      </div>

      <div className="space-y-2.5">
        <FieldLabel aside={<span className="text-[12.5px] font-extrabold text-[#094777]">{cfg.burnCap}% Total Cap</span>}>
          Max Point Burn per Cart
        </FieldLabel>
        <input
          type="range"
          min={10}
          max={100}
          step={5}
          value={cfg.burnCap}
          onChange={(e) => set({ burnCap: Number(e.target.value) })}
          className="w-full accent-[#094777] cursor-pointer"
          aria-label="Maximum point burn per cart"
        />
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-mono text-slate-400">10% min</span>
          <span className="font-bold text-slate-500">Prevents zero-dollar gross sales abuse</span>
          <span className="font-mono text-slate-400">100% full burn</span>
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ tier card

/** One tier's summary card: name/badge/member share, qualifying-spend range, earn multiplier and perks. */
function TierCard({ t, onEdit }: { t: TierDef; onEdit: () => void }) {
  // Obsidian is the dark card, so its chrome switches to translucent whites instead of the light fills.
  const dark = t.key === 'obsidian';
  const pct = tierPct(t).toFixed(1);
  return (
    <div className="rounded-2xl p-4 sm:p-5" style={{ background: t.bg }}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h4 className="text-[15px] font-bold" style={{ color: t.strong }}>
              {t.name}
            </h4>
            <span
              className="px-2 py-0.5 rounded text-[9.5px] font-extrabold uppercase tracking-wider"
              style={{ background: dark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.55)', color: t.strong }}
            >
              {t.badge}
            </span>
            <span
              className="px-2.5 py-1 rounded-full text-[11px] font-bold"
              style={{ background: dark ? 'transparent' : '#FFFFFF', color: dark ? '#FFFFFF' : t.strong }}
            >
              {fmtInt(t.members)} members ({pct}%)
            </span>
          </div>
          <p className="text-[12.5px]" style={{ color: t.soft }}>
            Qualifying Spend:{' '}
            <b style={{ color: t.strong }}>
              {spendRange(t)} {t.entryNote && <span style={{ color: t.soft }}>{t.entryNote}</span>}
            </b>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            className="rounded-lg px-3 py-1.5 text-center min-w-[78px]"
            style={{ background: dark ? 'transparent' : '#FFFFFF' }}
          >
            <span className="block text-[10px] font-bold uppercase tracking-wider" style={{ color: t.soft }}>
              Earn Rate
            </span>
            <span className="block text-[15px] font-extrabold leading-tight" style={{ color: dark ? '#FFFFFF' : t.strong }}>
              {rateLabel(t.rate)}x
            </span>
          </div>
          <button
            onClick={onEdit}
            title={`Edit ${t.name}`}
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-opacity hover:opacity-100 opacity-70"
            style={{ color: dark ? '#FFFFFF' : '#475467' }}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="mt-4 pt-3 border-t" style={{ borderColor: dark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.12)' }}>
        <p className="text-[12px]" style={{ color: t.soft }}>
          <span className="font-bold">Key Perks:</span>{' '}
          {t.perks.map((p) => (
            <span key={p} className="mr-3" style={{ color: t.strong, opacity: 0.85 }}>
              {p}{' '}
            </span>
          ))}
        </p>
      </div>
    </div>
  );
}

/** Member Tier panel: distribution bar, the four tier cards and the 'View Calculation Logic' entry point. */
function TiersCard({ onEdit, onLogic }: { onEdit: (k: TierKey) => void; onLogic: () => void }) {
  return (
    <section className={`${T.pad} space-y-4`}>
      <div>
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="text-[17px] font-bold text-[#101828] tracking-tight">Member Tier Thresholds &amp; Multipliers</h3>
          <span className="px-2.5 py-1 rounded-full bg-[#F5F5F4] text-[11px] font-bold text-slate-600">4 Tiers Active</span>
        </div>
        <p className="text-[12.5px] text-slate-500 mt-1">
          Escalating perks based on trailing 365-day cumulative spend across {fmtInt(TOTAL_MEMBERS)} active members
        </p>
      </div>

      <div className={`${plate} p-4 space-y-3`}>
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-[13px] font-bold text-[#101828]">
            <Coins className="w-4 h-4 text-[#B54708]" />
            Tier Member Distribution
          </span>
          <span className="text-[11.5px] text-slate-500">
            Avg. Tier Retention: <b className="text-[#101828]">94.2%</b>
          </span>
        </div>
        <div className="flex h-2 rounded-full overflow-hidden bg-[#E9EDF2]">
          {TIERS.map((t) => (
            <span key={t.key} style={{ width: `${tierPct(t)}%`, background: t.bg }} title={`${t.name}: ${tierPct(t).toFixed(1)}%`} />
          ))}
        </div>
        <div className="grid sm:grid-cols-2 gap-x-6 gap-y-1.5">
          {TIERS.map((t) => (
            <span key={t.key} className="flex items-center gap-2 text-[11.5px] text-slate-500">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: t.key === 'silver' ? '#98A2B3' : t.bg }} />
              <b className="text-[#101828]">
                {t.name.split(' ')[0]}: {fmtInt(t.members)} ({tierPct(t).toFixed(1)}%)
              </b>
            </span>
          ))}
        </div>
      </div>

      {TIERS.map((t) => (
        <TierCard key={t.key} t={t} onEdit={() => onEdit(t.key)} />
      ))}

      <div className={`${plate} px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
        <p className="flex items-start gap-2.5 text-[12px] font-bold text-slate-700">
          <AlertCircle className="w-4 h-4 text-[#B54708] shrink-0 mt-0.5" />
          Saved changes immediately recalculate points at checkout runtime.
        </p>
        <button onClick={onLogic} className="text-[12px] font-bold text-[#094777] hover:underline cursor-pointer text-left shrink-0">
          View Calculation Logic
        </button>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ ledger

// Rows page five at a time in the member ledger.
const PER_PAGE = 5;

/** Avatar + name button (opens the history modal) with the email / member-id line under it. */
function MemberCell({ m, onOpen }: { m: MemberRow; onOpen: () => void }) {
  return (
    <div className="flex items-center gap-3 min-w-0">
      <span className="w-9 h-9 rounded-full bg-[#9D4300] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
        {initialsOf(m.name)}
      </span>
      <span className="min-w-0">
        <button onClick={onOpen} className="flex items-center gap-1.5 cursor-pointer group">
          <b className="text-[13px] font-bold text-[#101828] group-hover:text-[#094777] truncate">{m.name}</b>
          {m.verified && <BadgeCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
        </button>
        <span className="block text-[11px] text-slate-500 mt-0.5 truncate">
          {m.email} <span className="text-slate-300">•</span> #{m.id}
        </span>
      </span>
    </div>
  );
}

// ------------------------------------------------------------------ adjust desk modal

/** Local editable state of the credit/debit form; committed onto the member balance only on Apply. */
interface Draft {
  kind: AdjustKind;
  method: AdjustMethod;
  amount: number;
  orderValue: number;
  reason: string;
  note: string;
  notify: boolean;
}

/** Fresh draft: a +500 direct credit, first reason category and customer notify on. */
const emptyDraft = (): Draft => ({ kind: 'credit', method: 'direct', amount: 500, orderValue: 0, reason: REASONS[0], note: '', notify: true });

/** Admin Action Desk: credit or debit a member's balance, entered as direct points or a settled order value. */
function AdjustModal({
  member,
  cfg,
  onClose,
  onApply,
}: {
  member: MemberRow;
  cfg: LoyaltyConfig;
  onClose: () => void;
  onApply: (delta: number, reason: string, note: string, notify: boolean) => void;
}) {
  const [d, setD] = useState<Draft>(emptyDraft);
  const set = (patch: Partial<Draft>) => setD((p) => ({ ...p, ...patch }));

  // Points before clamping: the direct entry, or a settled order converted through the member's tier multiplier.
  const raw = d.method === 'direct' ? d.amount : pointsFromOrder(d.orderValue, cfg, member.tier);
  // A debit is capped at the available balance, so the applied amount can be smaller than `raw`.
  const amount = clampAdjust(d.kind, raw, member.pts);
  const sign = d.kind === 'credit' ? '+' : '−';
  const tier = tierOf(member.tier);
  const balanceAfter = d.kind === 'credit' ? member.pts + amount : member.pts - amount;

  return (
    <Modal title={member.name} sub={`#${member.id} · ${tier.name}`} onClose={onClose} width="max-w-md">
      <div className="space-y-5">
        <div>
          <p className={`${T.microLabel} text-[#094777]`}>Admin Action Desk</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
            <span className="text-[12.5px] font-bold text-slate-500">#{member.id}</span>
            <span className="w-1 h-1 rounded-full bg-slate-300" />
            <span className="px-2.5 py-1 rounded-full bg-[#101828] text-white text-[10.5px] font-extrabold uppercase tracking-wider">{tier.badge}</span>
            <span className="w-1 h-1 rounded-full bg-slate-300" />
            <span className="text-[12.5px] font-bold text-[#094777]">{fmtInt(member.pts)} pts available</span>
          </div>
        </div>

        <div className="space-y-2">
          <p className={section}>Adjustment Type</p>
          <div className={`${plate} p-1 flex gap-1`}>
            {(['credit', 'debit'] as AdjustKind[]).map((k) => (
              <button
                key={k}
                onClick={() => set({ kind: k })}
                className={`flex-1 py-2.5 rounded-lg text-[13px] font-bold cursor-pointer transition-colors ${
                  d.kind === k ? 'bg-white text-[#094777] shadow-xs' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {k === 'credit' ? '+ Credit Points' : '− Debit Points'}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <FieldLabel
            aside={
              <span className="flex items-center gap-2 text-[12px] font-bold">
                {(['direct', 'order'] as AdjustMethod[]).map((k, i) => (
                  <React.Fragment key={k}>
                    {i > 0 && <span className="text-slate-300">|</span>}
                    <button
                      onClick={() => set({ method: k })}
                      className={`cursor-pointer ${d.method === k ? 'text-[#094777] underline decoration-[#094777] underline-offset-4' : 'text-slate-500 hover:text-slate-700'}`}
                    >
                      {k === 'direct' ? 'Direct Pts' : 'By Order Value'}
                    </button>
                  </React.Fragment>
                ))}
              </span>
            }
          >
            Calculation Method
          </FieldLabel>

          {d.method === 'direct' ? (
            <>
              <div className={`${plate} px-4 py-3.5 flex items-center gap-3`}>
                <span className="text-[22px] font-extrabold text-[#094777] leading-none">{sign}</span>
                <input
                  type="number"
                  min={0}
                  value={d.amount}
                  onChange={(e) => set({ amount: Math.max(0, Number(e.target.value) || 0) })}
                  className="flex-1 min-w-0 text-[22px] font-extrabold text-[#101828] bg-transparent focus:outline-none"
                  aria-label="Point adjustment"
                />
                <span className="text-[13px] font-bold text-slate-500">Points</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {(d.kind === 'credit' ? QUICK_CREDITS : QUICK_CREDITS.map((n) => -n)).map((q) => (
                  <button
                    key={q}
                    onClick={() => set({ amount: Math.max(0, d.amount + q) })}
                    className="px-3 py-1.5 rounded-lg bg-[#F5F5F4] text-[11.5px] font-bold text-slate-700 hover:bg-[#E9EDF2] cursor-pointer"
                  >
                    {q > 0 ? `+${fmtInt(q)}` : `−${fmtInt(-q)}`}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className={`${plate} px-4 py-3.5 space-y-3`}>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[13px] text-slate-700">Settled Order Value</span>
                <NumField unit="LKR" value={d.orderValue} onChange={(n) => set({ orderValue: n })} width="w-28" />
              </div>
              <div className="flex items-center justify-between gap-3 text-[12px]">
                <span className="font-bold text-slate-500">
                  {fmtInt(cfg.earnPer)} LKR per point × {tier.rate}x {tier.name}
                </span>
                <span className="font-extrabold text-[#094777]">
                  {sign}
                  {fmtInt(amount)} pts
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <p className={section}>Reason Category</p>
          <span className="relative block">
            <select
              value={d.reason}
              onChange={(e) => set({ reason: e.target.value })}
              className={`w-full appearance-none ${plate} px-4 py-3 pr-10 text-[13.5px] font-semibold text-slate-800 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#094777]/15`}
            >
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </span>
        </div>

        <div className="space-y-2">
          <p className={section}>Internal Audit Note</p>
          <textarea
            rows={3}
            value={d.note}
            onChange={(e) => set({ note: e.target.value })}
            placeholder="Record the incident reference the concierge team raised this against."
            className={`w-full ${plate} px-4 py-3 text-[13px] text-slate-700 placeholder:text-[#98A2B3] focus:outline-none focus:ring-2 focus:ring-[#094777]/15 resize-none`}
          />
        </div>

        <button onClick={() => set({ notify: !d.notify })} className={`w-full ${plate} px-4 py-3.5 flex items-center gap-3 cursor-pointer text-left`}>
          <MailCheck className="w-5 h-5 text-[#094777] shrink-0" />
          <span className="min-w-0 flex-1">
            <b className="block text-[13px] font-bold text-[#101828]">Notify Customer</b>
            <span className="block text-[11.5px] font-semibold text-slate-500">Send SMS and Email balance update</span>
          </span>
          <span
            className={`w-[18px] h-[18px] rounded border shrink-0 flex items-center justify-center ${
              d.notify ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-300 text-transparent'
            }`}
          >
            <svg viewBox="0 0 16 16" className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 8.5l3.2 3.2L13 5" />
            </svg>
          </span>
        </button>

        <div className="pt-1 space-y-2.5">
          {/* Apply stays disabled while the clamped amount is zero: a blank entry or a debit against an empty balance. */}
          <button
            disabled={!amount}
            onClick={() => onApply(d.kind === 'credit' ? amount : -amount, d.reason, d.note, d.notify)}
            className="w-full py-3.5 rounded-xl bg-[#094777] hover:bg-[#07385e] disabled:opacity-45 disabled:cursor-not-allowed text-white text-[13.5px] font-bold cursor-pointer transition-colors flex items-center justify-center gap-2"
          >
            <Settings2 className="w-4 h-4" />
            Confirm &amp; Apply {sign}
            {fmtInt(amount)} Pts
          </button>
          <button onClick={onClose} className={`w-full py-3.5 rounded-xl ${plate} text-[13.5px] font-semibold text-slate-600 hover:bg-[#E9EDF2] cursor-pointer transition-colors`}>
            Cancel
          </button>
          <p className="text-[11.5px] font-semibold text-slate-400 text-center leading-relaxed pt-1">
            Operation executes under operator: {OPERATOR}
          </p>
          {d.kind === 'debit' && raw > member.pts && (
            <p className="text-[11.5px] font-bold text-rose-600 text-center">
              Debit capped at the available balance. New balance {fmtInt(balanceAfter)} pts.
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ tier editor modal

/** Edit one tier's spend band, earn multiplier and perk list; open-ended tiers ignore the 'Spend To' field. */
function TierModal({ tier, onClose, onSave }: { tier: TierDef; onClose: () => void; onSave: (patch: Partial<TierDef>) => void }) {
  const [min, setMin] = useState(tier.min);
  const [max, setMax] = useState(tier.max ?? 0);
  const [rate, setRate] = useState(tier.rate);
  // Perks are edited as newline-separated text and split back into an array on save.
  const [perks, setPerks] = useState(tier.perks.join('\n'));
  // The ceiling tier has no upper bound (max === null), so its 'Spend To' input stays disabled.
  const openEnded = tier.max === null;

  return (
    <Modal title={`Edit ${tier.name}`} sub="Qualifying spend window and accrual multiplier applied at settlement." onClose={onClose} width="max-w-lg">
      <div className="space-y-4">
        <div className="grid sm:grid-cols-3 gap-3">
          <label className="space-y-1.5">
            <span className={T.microLabel}>Spend From (LKR)</span>
            <input type="number" min={0} value={min} onChange={(e) => setMin(Math.max(0, Number(e.target.value) || 0))} className={T.input} style={{ paddingLeft: 12 }} />
          </label>
          <label className="space-y-1.5">
            <span className={T.microLabel}>{openEnded ? 'Spend To' : 'Spend To (LKR)'}</span>
            <input type="number" min={0} disabled={openEnded} value={openEnded ? 0 : max} onChange={(e) => setMax(Math.max(0, Number(e.target.value) || 0))} className={`${T.input} disabled:opacity-50`} style={{ paddingLeft: 12 }} />
          </label>
          <label className="space-y-1.5">
            <span className={T.microLabel}>Earn Rate</span>
            <input type="number" min={0.25} step={0.25} value={rate} onChange={(e) => setRate(Math.max(0.25, Number(e.target.value) || 1))} className={T.input} style={{ paddingLeft: 12 }} />
          </label>
        </div>
        {openEnded && <p className="text-[11px] text-slate-500 -mt-2">Obsidian VIP is the ceiling tier and has no upper spend limit.</p>}

        <label className="block space-y-1.5">
          <span className={T.microLabel}>Key Perks (one per line)</span>
          <textarea rows={4} value={perks} onChange={(e) => setPerks(e.target.value)} className={`${T.input} resize-none leading-relaxed`} style={{ paddingLeft: 12 }} />
        </label>

        <div className={`${plate} px-4 py-3 text-[12px] text-slate-600`}>
          Members in tier: <b className="text-[#101828]">{fmtInt(tier.members)}</b> · accrues{' '}
          <b className="text-[#101828]">{rate}</b> points per LKR 100 above the {fmtLkr(min)} floor.
        </div>
      </div>

      <ModalFoot note="Applies to future settlements only.">
        <CancelButton onClick={onClose} />
        <button
          onClick={() => onSave({ min, max: openEnded ? null : max, rate, perks: perks.split('\n').map((s) => s.trim()).filter(Boolean) })}
          className={T.solidBtn}
        >
          Save Tier
        </button>
      </ModalFoot>
    </Modal>
  );
}

// ------------------------------------------------------------------ calculation logic modal

/** Read-only walkthrough of the accrual -> tier multiplier -> redemption -> burn ceiling -> expiry pipeline. */
function LogicModal({ cfg, onClose }: { cfg: LoyaltyConfig; onClose: () => void }) {
  return (
    <Modal title="Loyalty Calculation Logic" sub="The order in which accrual, tier multipliers and burn limits resolve at checkout." onClose={onClose} width="max-w-xl">
      <div className="space-y-3.5">
        {CALC_STEPS.map((s) => (
          <div key={s.title} className={`${plate} px-4 py-3.5`}>
            <p className="text-[12.5px] font-bold text-[#094777]">{s.title}</p>
            <p className="text-[12.5px] text-slate-600 mt-1 leading-relaxed">{s.body}</p>
          </div>
        ))}
        <div className="rounded-xl bg-[#101828] px-4 py-3.5">
          <p className={`${T.microLabel} text-slate-400`}>Worked example</p>
          <pre className="mt-2 text-[11.5px] leading-relaxed text-slate-200 whitespace-pre-wrap font-mono">{WORKED_EXAMPLE(cfg)}</pre>
        </div>
      </div>
      <ModalFoot note="Values shown reflect the configuration currently loaded in Base Accrual & Redemption.">
        <button onClick={onClose} className={T.ghostBtn}>
          Close
        </button>
      </ModalFoot>
    </Modal>
  );
}

// ------------------------------------------------------------------ member history modal

/** One row of a member's synthetic point-activity ledger. */
interface LedgerEvent {
  label: string;
  delta: number;
  time: string;
  note: string;
}

/** Five-event history derived deterministically from the member's own figures (fixed fractions, no randomness). */
function historyOf(m: MemberRow): LedgerEvent[] {
  return [
    { label: m.event, delta: m.eventDelta, time: m.eventTime, note: 'Referral credited by the concierge desk' },
    { label: 'Order Accrual', delta: Math.round(m.spend / 100 / 3), time: '22 Oct 14:12', note: `Settled ${fmtLkr(m.spend / 3)} across 2 lines` },
    { label: 'Redemption', delta: -Math.round(m.lifetimePts / 12), time: '18 Oct 09:40', note: 'Applied against a Matcha Ritual order' },
    { label: 'Tier Multiplier Bonus', delta: Math.round(m.lifetimePts / 20), time: '11 Oct 20:05', note: `${tierOf(m.tier).name} at ${rateLabel(tierOf(m.tier).rate)}x` },
    { label: 'Annual Expiry', delta: -Math.round(m.lifetimePts / 40), time: '31 Dec 00:00', note: 'Rolling 12-month lapse from earn date' },
  ];
}

/** Member detail: a KPI strip over the event ledger, with a button that jumps straight into the adjust desk. */
function HistoryModal({ member, onClose, onAdjust }: { member: MemberRow; onClose: () => void; onAdjust: () => void }) {
  const events = historyOf(member);
  const tier = tierOf(member.tier);
  return (
    <Modal title={member.name} sub={`#${member.id} · ${member.email}`} onClose={onClose} width="max-w-xl">
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { k: 'Tier', v: tier.name },
            { k: 'Available', v: `${fmtInt(member.pts)} pts` },
            { k: 'Redeemable', v: ptsToLkr(member.pts) },
            { k: 'Lifetime Spend', v: fmtLkr(member.spend) },
          ].map((c) => (
            <div key={c.k} className={`${plate} px-3.5 py-3`}>
              <p className={T.microLabel}>{c.k}</p>
              <p className="text-[13px] font-extrabold text-[#101828] mt-1">{c.v}</p>
            </div>
          ))}
        </div>

        <div className={`${T.card} overflow-hidden`}>
          <table className={T.table}>
            <thead className={T.thead}>
              <tr className={T.headRow}>
                <th className={`${T.th} ${T.thLead}`}>Ledger Event</th>
                <th className={T.th}>Points</th>
                <th className={T.th}>When</th>
                <th className={`${T.th} ${T.thTrail}`}>Note</th>
              </tr>
            </thead>
            <tbody className={T.tbody}>
              {events.map((e) => (
                <tr key={`${e.label}-${e.time}`} className={T.row}>
                  <td className={`${T.td} ${T.thLead} font-semibold text-slate-800`}>{e.label}</td>
                  <td className={`${T.td} font-bold ${e.delta >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {e.delta >= 0 ? '+' : '−'}
                    {fmtInt(Math.abs(e.delta))}
                  </td>
                  <td className={T.td}>{e.time}</td>
                  <td className={`${T.td} ${T.thTrail} text-slate-500`}>{e.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ModalFoot note={`Balance reconciles to ${fmtInt(member.pts)} pts on record.`}>
        <button onClick={onClose} className={T.ghostBtn}>
          Close
        </button>
        <button onClick={onAdjust} className={T.solidBtn}>
          <Plus className="w-3.5 h-3.5" />
          Adjust Balance
        </button>
      </ModalFoot>
    </Modal>
  );
}

// ------------------------------------------------------------------ screen

export default function Loyalty({ showToast }: { showToast: (m: string) => void }) {
  // Working config vs the last-saved copy; their difference drives the dirty flag and the Save guard.
  const [cfg, setCfg] = useState<LoyaltyConfig>(DEFAULT_CONFIG);
  const [savedCfg, setSavedCfg] = useState<LoyaltyConfig>(DEFAULT_CONFIG);
  const [tiers, setTiers] = useState<TierDef[]>(TIERS);
  const [members, setMembers] = useState<MemberRow[]>(() => initialMembers());

  // Ledger search text, sort key, active tier filter pill and current page.
  const [q, setQ] = useState('');
  const [sort, setSort] = useState(SORTS[0].key);
  const [pill, setPill] = useState('all');
  const [page, setPage] = useState(1);

  // Which member or modal is open right now; null means closed.
  const [adjust, setAdjust] = useState<MemberRow | null>(null);
  const [history, setHistory] = useState<MemberRow | null>(null);
  const [editTier, setEditTier] = useState<TierKey | null>(null);
  const [logic, setLogic] = useState(false);
  const [confirmSave, setConfirmSave] = useState(false);

  // ------------------------------------------------------------------ derived: dirty flag, filtered page

  // Config counts as dirty when its serialised form differs from the saved copy (shallow deep-equal via JSON).
  const dirty = useMemo(() => JSON.stringify(cfg) !== JSON.stringify(savedCfg), [cfg, savedCfg]);

  // Keep rows matching the tier pill (or all) AND the free-text query, then order them by the selected comparator.
  const filtered = useMemo(() => {
    const cmp = SORTS.find((s) => s.key === sort)?.cmp ?? SORTS[0].cmp;
    return members.filter((m) => (pill === 'all' || m.tier === pill) && matchesQuery(m, q)).slice().sort(cmp);
  }, [members, pill, q, sort]);

  // Clamp the page to the real count so a shrinking filter never lands past the last page.
  const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const shown = filtered.slice((Math.min(page, pages) - 1) * PER_PAGE, Math.min(page, pages) * PER_PAGE);

  // ------------------------------------------------------------------ actions: export, save, adjust, tier edits

  const resetPage = () => setPage(1);
  const patchCfg = (patch: Partial<LoyaltyConfig>) => setCfg((p) => ({ ...p, ...patch }));

  // Stream the audit CSV; fall back to the whole base when the active filter empties the view.
  const exportCsv = () => {
    const rows = filtered.length ? filtered : members;
    try {
      const blob = new Blob([auditCsv(rows)], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      // Stamp the download name with the shared mock clock's date (LOYALTY_NOW = 24 Oct 2024 UTC), as YYYY-MM-DD.
      a.download = `aethos-loyalty-audit-${new Date(LOYALTY_NOW).toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      /* download blocked in this browser context */
    }
    showToast(`Audit CSV prepared with ${fmtInt(rows.length)} member rows.`);
  };

  // Accept the working config as the new saved baseline, clearing the dirty flag.
  const commitSave = () => {
    setSavedCfg(cfg);
    setConfirmSave(false);
    showToast('Loyalty configuration saved. Checkout accrual recalculated.');
  };

  // Patch the open member: apply the signed delta to pts (never below zero) and record it as the last event.
  const applyAdjustment = (delta: number, reason: string, note: string, notify: boolean) => {
    if (!adjust) return;
    setMembers((list) => list.map((m) => (m.id === adjust.id ? { ...m, pts: Math.max(0, m.pts + delta), event: reason, eventDelta: delta, eventTime: 'Just now' } : m)));
    setAdjust(null);
    showToast(
      `${delta >= 0 ? 'Credited' : 'Debited'} ${fmtInt(Math.abs(delta))} pts to ${adjust.name}${notify ? ' · customer notified' : ''}${note ? '' : ' · no audit note'}.`
    );
  };

  // Merge a tier editor patch into the tier matching the key being edited.
  const saveTier = (patch: Partial<TierDef>) => {
    if (!editTier) return;
    setTiers((list) => list.map((t) => (t.key === editTier ? { ...t, ...patch } : t)));
    setEditTier(null);
    showToast(`${tierOf(editTier).name} thresholds updated.`);
  };

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Loyalty"
        sub="Configure global earning mechanics, member tiers, point redemption thresholds, and manage customer reward balances."
        actions={
          <>
            <button onClick={exportCsv} className={T.outlineBtn}>
              <Download className="w-3.5 h-3.5" />
              Export Audit CSV
            </button>
            <button onClick={() => (dirty ? setConfirmSave(true) : showToast('No unsaved configuration changes.'))} className={T.solidBtn}>
              Save loyalty config
            </button>
          </>
        }
      />

      {/* The outstanding-points liability tile renders in millions: the seeded balance / 1e6 with 2 fixed decimals. */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Active Members"
          value={fmtInt(TOTAL_MEMBERS)}
          left={
            <span className="flex items-center gap-1 font-semibold text-emerald-600">
              <ArrowUpRight className="w-3.5 h-3.5" />
              +0.12 MoM uplift
            </span>
          }
          right="vs last month"
        />
        <StatCard label="Outstanding Points" value={`${(OUTSTANDING_POINTS / 1e6).toFixed(2)}M`} left="SLA Queue Velocity" right="total liability" />
        <StatCard label="Burn / Redemption" value="34.2%" left="Avg Resolution Time" right="3.2 hrs (Target < 4h)" />
        <StatCard
          label="Tier Promotions"
          value={fmtInt(tierOf('obsidian').members)}
          inline={
            <span className="flex items-center gap-0.5 text-[12px] font-bold text-emerald-600">
              <ArrowUpRight className="w-3.5 h-3.5" />
              +2.4% vs target
            </span>
          }
          left="Satisfaction on resolve"
          right="Target: 92.0%"
        />
      </div>

      <div className="grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 items-start">
        <AccrualCard cfg={cfg} set={patchCfg} />
        <TiersCard onEdit={(k) => setEditTier(k)} onLogic={() => setLogic(true)} />
      </div>

      <div className="space-y-3">
        <div>
          <h3 className="text-lg font-bold text-[#101828] tracking-tight">Customer Loyalty Ledger &amp; Adjustments</h3>
          <p className="text-xs text-slate-500 mt-1">Live member rewards balance, historical accrual velocity, and manual operational adjustments.</p>
        </div>

        <div className={T.card}>
          <div className="p-4 sm:p-5 space-y-3.5 border-b border-slate-100">
            <div className="flex flex-col lg:flex-row lg:items-center gap-3">
              <span className="relative w-full lg:max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    resetPage();
                  }}
                  placeholder="Search member, email, ID..."
                  className={`w-full ${plate} pl-9 pr-3 py-2.5 text-[12.5px] text-slate-700 placeholder:text-[#98A2B3] focus:outline-none focus:ring-2 focus:ring-[#094777]/15`}
                />
              </span>
              <span className="flex items-center gap-2.5 lg:ml-auto">
                <span className="text-[12px] font-bold text-slate-500">Sort by:</span>
                <span className="relative">
                  <select
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                    className={`appearance-none ${plate} pl-3.5 pr-9 py-2.5 text-[12.5px] font-semibold text-slate-700 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#094777]/15`}
                  >
                    {SORTS.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </span>
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {/* 'all' is a sentinel pill key; the rest match TierKey directly and show seeded tier headcounts. */}
              {TIER_PILLS.map((p) => {
                const count = p.key === 'all' ? TOTAL_MEMBERS : tierOf(p.key as TierKey).members;
                return (
                  <FilterPill
                    key={p.key}
                    label={p.label}
                    count={count}
                    on={pill === p.key}
                    onClick={() => {
                      setPill(p.key);
                      resetPage();
                    }}
                  />
                );
              })}
            </div>
          </div>

          <div className={T.scroll}>
            <table className={`${T.table} min-w-[980px]`}>
              <thead className={T.thead}>
                <tr className={T.headRow}>
                  <th className={`${T.th} ${T.thLead}`}>Customer</th>
                  <th className={T.th}>Tier</th>
                  <th className={T.th}>Available Pts</th>
                  <th className={T.th}>Lifetime Earned</th>
                  <th className={T.th}>Last Event</th>
                  <th className={`${T.th} ${T.thTrail}`}>Action</th>
                </tr>
              </thead>
              <tbody className={T.tbody}>
                {shown.map((m) => {
                  const tier = tierOf(m.tier);
                  return (
                    <tr key={m.id} className={T.row}>
                      <td className={`${T.td} ${T.thLead}`}>
                        <MemberCell m={m} onOpen={() => setHistory(m)} />
                      </td>
                      <td className={T.td}>
                        <Chip chip={tier.chip}>{tier.name.split(' ')[0]}</Chip>
                      </td>
                      <td className={T.td}>
                        <span className="block text-[14px] font-extrabold text-[#101828]">{fmtInt(m.pts)}</span>
                        <span className="block text-[11px] font-semibold text-[#B54708] mt-0.5">≈ {ptsToLkr(m.pts)}</span>
                      </td>
                      <td className={T.td}>
                        <span className="block text-slate-600">{fmtInt(m.lifetimePts)} pts</span>
                        <span className="block text-slate-400 mt-0.5">{fmtLkr(m.spend)} spend</span>
                      </td>
                      <td className={T.td}>
                        <span className="block text-slate-700">
                          {m.event} ({m.eventDelta >= 0 ? '+' : '−'}
                          {fmtInt(Math.abs(m.eventDelta))})
                        </span>
                        <span className="block text-slate-400 mt-0.5">{m.eventTime}</span>
                      </td>
                      <td className={`${T.td} ${T.thTrail}`}>
                        <button onClick={() => setAdjust(m)} className={rowBtn} title={`Adjust ${m.name}`}>
                          Adjust
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {!shown.length && <EmptyRow colSpan={6} title="No members match the current filters." hint="Clear the search or pick another tier." onReset={() => { setQ(''); setPill('all'); resetPage(); }} />}
              </tbody>
            </table>
          </div>

          <div className={T.foot}>
            <span className={T.footText}>
              Showing <b className="text-slate-700">{shown.length ? (page - 1) * PER_PAGE + 1 : 0}</b> to{' '}
              <b className="text-slate-700">{Math.min(page * PER_PAGE, filtered.length)}</b> of <b className="text-slate-700">{fmtInt(TOTAL_MEMBERS)}</b> members
            </span>
            <Pager page={Math.min(page, pages)} pages={pages} onChange={setPage} />
          </div>
        </div>
      </div>

      {adjust && <AdjustModal member={adjust} cfg={cfg} onClose={() => setAdjust(null)} onApply={applyAdjustment} />}
      {/* Both modal slots re-look-up the row by id so a balance adjusted moments ago shows through, falling back to the opened snapshot. */}
      {history && (
        <HistoryModal
          member={members.find((m) => m.id === history.id) ?? history}
          onClose={() => setHistory(null)}
          onAdjust={() => {
            setAdjust(members.find((m) => m.id === history.id) ?? history);
            setHistory(null);
          }}
        />
      )}
      {editTier && <TierModal tier={tierOf(editTier)} onClose={() => setEditTier(null)} onSave={saveTier} />}
      {logic && <LogicModal cfg={cfg} onClose={() => setLogic(false)} />}

      {confirmSave && (
        <Modal title="Save loyalty configuration?" sub="Checkout accrual and redemption maths switch to these values for every live cart." onClose={() => setConfirmSave(false)} width="max-w-md">
          <div className={`${plate} px-4 py-3.5 space-y-2 text-[12.5px] text-slate-600`}>
            <p className="flex justify-between gap-3">
              <span className="font-bold text-slate-500">Earn 1 point per</span>
              <span className="font-semibold text-[#101828]">{fmtLkr(cfg.earnPer)}</span>
            </p>
            <p className="flex justify-between gap-3">
              <span className="font-bold text-slate-500">Order floor</span>
              <span className="font-semibold text-[#101828]">{fmtLkr(cfg.floor)}</span>
            </p>
            <p className="flex justify-between gap-3">
              <span className="font-bold text-slate-500">Redemption</span>
              <span className="font-semibold text-[#101828]">
                {fmtInt(cfg.redeemPts)} pts = {fmtLkr(cfg.redeemValue)}
              </span>
            </p>
            <p className="flex justify-between gap-3">
              <span className="font-bold text-slate-500">Burn cap</span>
              <span className="font-semibold text-[#101828]">{cfg.burnCap}%</span>
            </p>
            <p className="flex justify-between gap-3">
              <span className="font-bold text-slate-500">Expiry</span>
              <span className="font-semibold text-[#101828] text-right">{cfg.expiry}</span>
            </p>
          </div>
          <ModalFoot note="Previously accrued balances are never rewritten.">
            <CancelButton onClick={() => setConfirmSave(false)} label="Keep editing" />
            <button onClick={commitSave} className={T.solidBtn}>
              Save loyalty config
            </button>
          </ModalFoot>
        </Modal>
      )}
    </div>
  );
}
