// Shared building blocks for the Settings screen, split out from Settings.tsx so each configuration-group
// panel can live in its own module without importing the screen that renders it.
// Everything here is a transcription of the tokens the supplied System Settings mock uses: a grey card header
// band, grey-filled controls rather than outlined ones, and an icon-led field caption with a muted hint under it.
// The draft-vs-applied footer (ApplyBar) also lives here, since every group ends with the same pair of buttons.
import React from 'react';
import { ChevronDown, Hash } from 'lucide-react';
import type { AuditEvent, AuditStatus, Severity } from './settingsData';

/**
 * How a panel reports a write to the cryptographic log. Every mocked change in Settings goes through this so the
 * audit ledger and the System panel's window tell the truth about what actually ran.
 */
export type LogEvent = (
  action: string,
  detail: string,
  severity?: Severity,
  status?: AuditStatus,
  extra?: Partial<Pick<AuditEvent, 'category' | 'scope' | 'scopeValue' | 'operator' | 'role' | 'origin' | 'location'>>,
) => void;

// ------------------------------------------------------------------ card shell tokens

/** Grey header band across the top of a card, carrying an uppercase title and an optional right slot. */
export const HEAD = 'bg-slate-50 border-b border-slate-100 px-5 py-4 flex flex-wrap items-center justify-between gap-3';
export const HEAD_TITLE = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-700';
export const BODY = 'p-4 sm:p-5 space-y-5';

/** A card title in sentence case, for the groups whose mock heads the title with a plain caption. */
export const CARD_TITLE = 'text-[15px] font-extrabold text-slate-900 tracking-tight';
export const CARD_SUB = 'text-[11px] text-slate-500 mt-1 leading-relaxed';

// ------------------------------------------------------------------ control tokens

// The mocks' controls are grey-filled rather than outlined, and read as fieldset tiles.
export const GREY_CTL =
  'w-full pl-4 pr-10 py-3 bg-slate-100/80 border border-transparent rounded-lg text-[13px] font-semibold text-slate-800 outline-none focus:bg-white focus:border-[#094777] focus:ring-2 focus:ring-[#094777]/15';

/** Same tile without the right-hand chevron gutter, for plain text inputs. */
export const GREY_INPUT = GREY_CTL.replace('pr-10', 'pr-4');

export const HINT = 'block text-[11px] text-slate-400 mt-2 leading-relaxed';

// ------------------------------------------------------------------ colour lookups

/** Tone of the grey compliance tiles above the event log: label, value and note each shift with it. */
export const TILE_TONE: Record<string, { label: string; value: string; note: string }> = {
  emerald: { label: 'text-slate-500', value: 'text-slate-900', note: 'text-emerald-600 font-bold' },
  rose: { label: 'text-rose-600', value: 'text-rose-600', note: 'text-rose-700 font-bold' },
  navy: { label: 'text-slate-500', value: 'text-slate-900', note: 'text-[#094777] font-bold' },
  slate: { label: 'text-slate-500', value: 'text-slate-900', note: 'text-slate-500' },
  amber: { label: 'text-slate-500', value: 'text-slate-900', note: 'text-amber-700 font-bold' },
};

/** Severity picker options, shared by the System panel's window and the full audit log. */
export const SEV_OPTIONS: { value: string; label: string }[] = [
  { value: 'all', label: 'All Severities' },
  { value: 'critical', label: 'Critical only' },
  { value: 'warning', label: 'Warning only' },
  { value: 'info', label: 'Info only' },
];

export const SEV_CHIP: Record<string, string> = {
  critical: 'bg-rose-50 text-rose-700',
  warning: 'bg-amber-50 text-amber-800',
  info: 'bg-slate-100 text-slate-600',
};

/** State chips used by the pending read-outs and the node/credential tables. */
export const TONE_CHIP: Record<string, string> = {
  emerald: 'bg-emerald-50 text-emerald-700',
  amber: 'bg-amber-50 text-amber-800',
  slate: 'bg-slate-100 text-slate-600',
  rose: 'bg-rose-50 text-rose-700',
  navy: 'bg-[#094777]/5 text-[#094777]',
  sky: 'bg-sky-50 text-sky-700',
};

// ------------------------------------------------------------------ field primitives

/** Icon-led caption over a control and its muted hint, exactly as the mocks stack them. */
export function Field({
  icon: Icon,
  label,
  hint,
  required,
  aside,
  children,
}: {
  icon?: typeof Hash;
  label: string;
  hint?: React.ReactNode;
  required?: boolean;
  /** Small right-aligned caption above the control, e.g. CLIENT SDK SAFE. */
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <span className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-[13px] font-bold text-slate-800 min-w-0">
          {Icon && <Icon className="w-4 h-4 text-slate-400 shrink-0" />}
          <span className="min-w-0">
            {label}
            {required && <span className="text-rose-500"> *</span>}
          </span>
        </span>
        {aside && <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 shrink-0">{aside}</span>}
      </span>
      <span className="block relative mt-2">{children}</span>
      {hint && <span className={HINT}>{hint}</span>}
    </div>
  );
}

/** Grey-filled select with the mock's own chevron, since the native arrow cannot be positioned. */
export function GreySelect({
  value,
  onChange,
  options,
  title,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  title: string;
  disabled?: boolean;
}) {
  return (
    <span className="block relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        title={title}
        disabled={disabled}
        className={`${GREY_CTL} appearance-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed`}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
    </span>
  );
}

/** Compact white select used inside filter rows, matching the mocks' "All Severities" control. */
export function MiniSelect({
  value,
  onChange,
  options,
  title,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  title: string;
}) {
  return (
    <span className="block relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        title={title}
        className="appearance-none pl-3 pr-8 py-2 bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-slate-800 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#094777]/15"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
    </span>
  );
}

/** Grey tile carrying a title, a caption and a square checkbox in the mock's own style. */
export function CheckTile({
  title,
  sub,
  on,
  onClick,
  disabled,
  disabledHint,
  titleCls,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  on: boolean;
  onClick: () => void;
  disabled?: boolean;
  /** Why this rule is locked; defaults to the generic higher-tier wording. */
  disabledHint?: string;
  titleCls?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={on}
      title={disabled ? disabledHint ?? 'Locked by a higher-tier rule' : on ? 'Click to turn this rule off' : 'Click to turn this rule on'}
      className="text-left w-full bg-slate-50 rounded-xl px-4 py-4 border border-transparent hover:border-slate-200 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span className="flex items-start justify-between gap-3">
        <span className={`text-[12.5px] font-bold text-slate-800 min-w-0 ${titleCls ?? ''}`}>{title}</span>
        <span
          className={`w-4 h-4 rounded-[5px] border shrink-0 mt-0.5 flex items-center justify-center ${
            on ? 'bg-[#094777] border-[#094777]' : 'bg-white border-slate-300'
          }`}
        >
          {on && (
            <svg viewBox="0 0 12 12" className="w-3 h-3 text-white" aria-hidden>
              <path d="M2.5 6.2 4.8 8.5 9.5 3.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </span>
      </span>
      {sub && <span className="block text-[11px] text-slate-500 mt-1.5 leading-relaxed">{sub}</span>}
    </button>
  );
}

/** One row of a label/value pair inside a grey tile. */
export function TileKV({ label, value, tone }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-[11px] text-slate-500">{label}</span>
      <span className={`text-[11px] font-bold text-right ${tone ?? 'text-slate-800'}`}>{value}</span>
    </div>
  );
}

// ------------------------------------------------------------------ apply footer

/** Draft-vs-applied footer: the note on the left, Discard/Apply on the right, both gated on `dirty`. */
export function ApplyBar({
  note,
  dirty,
  onApply,
  onDiscard,
  applyLabel,
}: {
  note: string;
  dirty: boolean;
  onApply: () => void;
  onDiscard: () => void;
  applyLabel: string;
}) {
  const off = 'disabled:opacity-40 disabled:cursor-not-allowed';
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <p className="text-[11px] text-slate-500 leading-relaxed max-w-xl">{note}</p>
      <div className="flex items-center gap-3 shrink-0">
        <button
          onClick={onDiscard}
          disabled={!dirty}
          className={`px-4 py-2.5 text-[13px] font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors ${off}`}
        >
          Discard Changes
        </button>
        <button
          onClick={onApply}
          disabled={!dirty}
          className={`px-5 py-3 bg-[#094777] hover:bg-[#07385e] text-white text-[13px] font-bold rounded-xl cursor-pointer transition-colors ${off}`}
        >
          {applyLabel}
        </button>
      </div>
    </div>
  );
}

/** Navy primary button used inside card headers (Add CIDR block, Add node, Save policies). */
export const NAVY_BTN =
  'px-3.5 py-2.5 bg-[#094777] hover:bg-[#07385e] text-white text-[11.5px] font-bold rounded-lg cursor-pointer transition-colors flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed';

/** White secondary button used beside a navy one. */
export const WHITE_BTN =
  'px-3.5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-[11.5px] font-bold rounded-lg cursor-pointer transition-colors flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed';

/** Destructive confirmation button, for the dialogs that take capability away rather than add it. */
export const ROSE_BTN =
  'px-3.5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-[11.5px] font-bold rounded-lg cursor-pointer transition-colors flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed';

/** Grey card header block: sentence-case title over its caption, with an optional right slot. */
export function CardHead({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className={CARD_TITLE}>{title}</h3>
        {sub && <p className={CARD_SUB}>{sub}</p>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );
}

/** Progress rail used by the rotation and telemetry tiles. */
export function Meter({ pct, tone = 'navy' }: { pct: number; tone?: 'navy' | 'amber' | 'emerald' | 'rose' }) {
  const bg = { navy: 'bg-[#094777]', amber: 'bg-amber-400', emerald: 'bg-emerald-500', rose: 'bg-rose-500' }[tone];
  return (
    <div className="h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
      <div className={`h-full rounded-full ${bg}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

/** Shared props every configuration-group panel receives from the Settings screen. */
export interface PanelProps {
  showToast: (m: string) => void;
  /** Sidebar destination the panel can hand control back to. */
  onGo: (nav: string) => void;
}
