// Shared UI primitives for the Aethos admin console: the design-token table (T) plus buttons,
// pills, cards, KPI tiles, filter atoms, pagination, modal shells and table-state rows.
// Nearly every screen imports this module (Orders, Transactions, Refunds, Shipping, Users,
// Coupons, Packages, Loyalty, Reviews, Inventory, Banners) so padding, type scale and focus rings stay identical.
import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Camera, Check, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';

// ------------------------------------------------------------------ design tokens

/**
 * Canonical design tokens for the whole admin. Every data table must compose these
 * classes instead of writing its own padding/typography, so screens stay identical.
 */
export const T = {
  card: 'bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden',
  pad: 'bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5',
  scroll: 'overflow-x-auto',
  table: 'w-full text-left',
  thead: 'bg-slate-50/80',
  headRow: 'text-[10px] font-bold text-slate-500 uppercase tracking-wider',
  th: 'px-3 py-3 whitespace-nowrap',
  thLead: 'px-4 py-3 w-10',
  thTrail: 'px-4 py-3 text-right',
  tbody: 'divide-y divide-slate-100',
  row: 'hover:bg-slate-50/70 transition-colors',
  rowOn: 'bg-[#094777]/[0.03]',
  td: 'px-3 py-3 align-middle text-xs text-slate-600',
  tdLead: 'px-4 py-3 align-middle',
  tdTrail: 'px-4 py-3 align-middle text-right whitespace-nowrap',
  foot: 'px-4 py-3.5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50',
  footText: 'text-[11px] text-slate-500',
  label: 'text-[9px] font-bold text-slate-400 uppercase tracking-wider',
  microLabel: 'text-[10px] font-bold text-slate-400 uppercase tracking-wider',
  ghostBtn:
    'px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer flex items-center gap-1.5',
  solidBtn: 'px-4 py-2 bg-[#094777] hover:bg-[#07385e] text-white text-xs font-bold rounded-lg cursor-pointer transition-colors flex items-center gap-2',
  outlineBtn:
    'px-4 py-2 bg-white border border-[#094777]/30 text-[#094777] hover:bg-[#094777]/5 text-xs font-bold rounded-lg cursor-pointer transition-colors flex items-center gap-2',
  input:
    'w-full pl-9 pr-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]',
  select:
    'px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#094777]/15',
} as const;

/** Formats an integer with US thousands separators, used in filter-pill counts and table footers. */
export const fmtInt = (n: number) => n.toLocaleString('en-US');

// ------------------------------------------------------------------ page header

/** Screen masthead: an h2 title, a one-line sub caption, and an optional right-aligned actions slot rendered only when `actions` is passed. */
export function PageHeader({
  title,
  sub,
  actions,
}: {
  title: string;
  sub: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">{title}</h2>
        <p className="text-xs text-slate-500 mt-1 max-w-2xl">{sub}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

// ------------------------------------------------------------------ kpi card

/** Accent colour names a KPI progress bar accepts: navy, rose, emerald or amber. */
export type KpiTone = 'navy' | 'rose' | 'emerald' | 'amber';

// Variant lookup: maps a KpiTone to the fill class for the bar's filled portion.
const BAR_TONE: Record<KpiTone, string> = {
  navy: 'bg-[#094777]',
  rose: 'bg-rose-500',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-400',
};

/** Stat tile: label plus large value (with optional prefix/unit), an inline trend/dot/tag caption, and optionally a progress bar (pct clamped to 0-100), proportional `segments` bars, a `spark` mini trendline, and a `foot` line beneath the caption. */
export function Kpi({
  label,
  value,
  unit,
  sub,
  prefix,
  tag,
  tone,
  dot,
  trend,
  bar,
  spark,
  segments,
  foot,
}: {
  label: string;
  value: string;
  unit?: string;
  sub?: string;
  prefix?: string;
  tag?: string;
  tone?: 'rose';
  dot?: string;
  trend?: { dir: 'up' | 'down'; text: string };
  bar?: { tone: KpiTone; pct: number };
  spark?: number[];
  /** Proportional bars for a single-part-of-whole tile (e.g. headcount per clearance tier). */
  segments?: { bar: string; pct: number; name: string }[];
  /** Second caption line under the sub/trend row, for tiles that report a denominator. */
  foot?: string;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs px-5 py-4">
      <span className={T.label}>{label}</span>
      <div className="mt-2 flex items-baseline justify-center gap-1.5">
        {prefix && <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{prefix}</span>}
        {unit && <span className="text-[11px] font-bold text-slate-500">{unit}</span>}
        <span className={`text-2xl font-extrabold leading-none ${tone === 'rose' ? 'text-rose-600' : 'text-slate-900'}`}>{value}</span>
      </div>
      {(sub || trend || tag) && (
        <div className="mt-2.5 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          {trend &&
            (trend.dir === 'up' ? (
              <ArrowUp className="w-3 h-3 text-emerald-600" />
            ) : (
              <ArrowDown className="w-3 h-3 text-rose-600" />
            ))}
          {trend && <span className="font-semibold text-slate-600">{trend.text}</span>}
          {dot && <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />}
          {tag && <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#094777]">{tag}</span>}
          {sub && <span>{sub}</span>}
        </div>
      )}
      {bar && (
        <div className="mt-3 h-1 rounded-full bg-slate-100 overflow-hidden">
          <div className={`h-full rounded-full ${BAR_TONE[bar.tone]}`} style={{ width: `${Math.max(0, Math.min(100, bar.pct))}%` }} />
        </div>
      )}
      {/* Segment row: each bar grows by its share, so the gaps never push the strip past the tile. */}
      {segments && (
        <div className="mt-3.5 flex items-center gap-1.5">
          {segments.map((s) => (
            <span key={s.name} title={`${s.name} · ${fmtInt(s.pct)}%`} className={`h-1.5 rounded-full ${s.bar}`} style={{ flexGrow: s.pct, flexBasis: 0 }} />
          ))}
        </div>
      )}
      {spark && <Spark values={spark} />}
      {foot && <p className="text-[10px] text-slate-500 mt-2 text-center leading-snug">{foot}</p>}
    </div>
  );
}

/** Trend squiggle for the KPI cards that report a series rather than a progress bar. */
function Spark({ values }: { values: number[] }) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  // `|| 1` keeps a flat series from dividing by zero; a single-point series still yields NaN from the x-step.
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${20 - ((v - min) / (max - min || 1)) * 16}`).join(' ');
  return (
    <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="w-full h-6 mt-2.5" aria-hidden="true">
      <polyline
        points={pts}
        fill="none"
        stroke="#094777"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

// ------------------------------------------------------------------ filter atoms

/** Inline labelled dropdown for filter bars: `children` supply the <option> elements, `label` is optional and `icon` prepends a clock glyph. */
export function Select({
  label,
  value,
  onChange,
  children,
  icon,
}: {
  label?: string;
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

/** Table-row selection checkbox: the Check glyph is always rendered but hidden via text-transparent when off, so toggling never shifts layout; `title` falls back to Select/Deselect row. */
export function CheckRow({ on, onClick, title }: { on: boolean; onClick: () => void; title?: string }) {
  return (
    <button onClick={onClick} className="cursor-pointer" title={title ?? (on ? 'Deselect row' : 'Select row')}>
      <span
        className={`w-4 h-4 rounded border flex items-center justify-center ${
          on ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-300 text-transparent'
        }`}
      >
        <Check className="w-3 h-3" />
      </span>
    </button>
  );
}

/** Checkbox-style toggle row for form options: navy-filled box when on (glyph hidden when off) with the label and an optional `hint` caption beneath it. */
export function Toggle({ label, on, onChange, hint }: { label: string; on: boolean; onChange: () => void; hint?: string }) {
  return (
    <button onClick={onChange} className="flex items-start gap-2.5 cursor-pointer text-left w-full">
      <span
        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
          on ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-300 text-transparent'
        }`}
      >
        <Check className="w-3 h-3" />
      </span>
      <span className="text-[11px] text-slate-600">
        {label}
        {hint && <span className="block text-[10px] text-slate-400">{hint}</span>}
      </span>
    </button>
  );
}

/** Pill on/off switch: the bare track is the button, so the caller owns the label row. `disabled` is for a control that has nothing it can legally do right now. */
export function Switch({
  on,
  onClick,
  title,
  disabled,
}: {
  on: boolean;
  onClick: () => void;
  title?: string;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-pressed={on}
      title={title ?? (on ? 'Turn off' : 'Turn on')}
      className={`relative w-9 h-5 rounded-full shrink-0 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
        on ? 'bg-[#094777]' : 'bg-slate-300'
      }`}
    >
      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} />
    </button>
  );
}

/** Toggleable round filter chip with a count badge: `on` fills navy, and `tone='rose'` tints the off-state text red instead of slate. */
export function FilterPill({
  label,
  count,
  on,
  onClick,
  tone,
}: {
  label: string;
  count: number;
  on: boolean;
  onClick: () => void;
  tone?: 'rose';
}) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 rounded-full text-[11px] font-bold cursor-pointer transition-colors border flex items-center gap-1.5 ${
        on
          ? 'bg-[#094777] border-[#094777] text-white'
          : tone === 'rose'
          ? 'bg-white border-slate-200 text-rose-600 hover:bg-rose-50'
          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
      }`}
    >
      {label}
      <span className={`text-[10px] font-extrabold ${on ? 'text-white/80' : 'text-slate-400'}`}>{fmtInt(count)}</span>
    </button>
  );
}

/** Static status pill: `chip` is the full colour class string applied to the wrapper and `dot` an optional leading colour dot; the label comes from `children`. */
export function Chip({ chip, dot, children }: { chip: string; dot?: string; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap ${chip}`}>
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />}
      {children}
    </span>
  );
}

// ------------------------------------------------------------------ popovers

/**
 * Dismissal for any click-opened panel: attach the returned ref to the wrapper that holds both the
 * trigger and the panel, then a pointerdown landing outside it — or Escape — calls `onDismiss`.
 * Listening on the wrapper rather than the panel keeps the trigger's own click out of the way.
 */
export function useDismiss(open: boolean, onDismiss: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onDismiss();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onDismiss]);
  return ref;
}

/** Right-aligned drop panel under a ghost button: the parent owns the open state (`open`/`onToggle`) and the panel is absolutely positioned (z-30) off a relative wrapper rather than a portal. */
export function Popover({
  button,
  title,
  children,
  width = 'w-60',
  open,
  onToggle,
}: {
  button: React.ReactNode;
  title: string;
  children: React.ReactNode;
  width?: string;
  open: boolean;
  onToggle: () => void;
}) {
  // The hook only listens while open, so toggling here can only ever close the panel.
  const ref = useDismiss(open, onToggle);
  return (
    <div ref={ref} className="relative">
      <button onClick={onToggle} className={T.ghostBtn}>
        {button}
      </button>
      {open && (
        <div className={`absolute right-0 top-10 z-30 ${width} bg-white border border-slate-200 rounded-xl shadow-lg p-3 space-y-2.5`}>
          <p className={T.microLabel}>{title}</p>
          {children}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ pagination

/** Text Prev/Next pagination button; greys out and blocks clicks when `disabled`. */
export function PagerButton({ children, disabled, onClick }: { children: React.ReactNode; disabled: boolean; onClick: () => void }) {
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      className="px-2.5 h-8 rounded-lg text-[11px] font-bold bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
    >
      {children}
    </button>
  );
}

/** Page numbers with a leading window and an ellipsis to the last page: 1 2 3 … 528. */
export function pageWindow(page: number, pages: number, size = 3): number[] {
  if (pages <= size + 1) return Array.from({ length: pages }, (_, i) => i + 1);
  const start = Math.min(Math.max(1, page - 1), pages - size);
  return Array.from({ length: size }, (_, i) => start + i);
}

/** Page-number strip built from pageWindow: `variant='labels'` renders Prev/Next text buttons while `'chevrons'` renders arrow buttons, and an ellipsis plus the final page appear whenever the window leaves a gap. */
export function Pager({
  page,
  pages,
  onChange,
  variant = 'labels',
}: {
  page: number;
  pages: number;
  onChange: (p: number) => void;
  variant?: 'labels' | 'chevrons';
}) {
  const nums = pageWindow(page, pages);
  const num = (n: number) => (
    <button
      key={n}
      onClick={() => onChange(n)}
      className={`w-8 h-8 rounded-lg text-[11px] font-bold cursor-pointer ${
        page === n ? 'bg-[#094777] text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
      }`}
    >
      {n}
    </button>
  );
  return (
    <div className="flex items-center gap-1.5">
      {variant === 'labels' ? (
        <PagerButton disabled={page === 1} onClick={() => onChange(Math.max(1, page - 1))}>
          Previous
        </PagerButton>
      ) : (
        <button
          disabled={page === 1}
          onClick={() => onChange(Math.max(1, page - 1))}
          className="w-8 h-8 rounded-lg flex items-center justify-center bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
      )}
      {nums.map(num)}
      {pages > nums[nums.length - 1] + 1 && <span className="text-[11px] text-slate-400 px-0.5">…</span>}
      {pages > nums[nums.length - 1] + 1 && num(pages)}
      {variant === 'labels' ? (
        <PagerButton disabled={page === pages} onClick={() => onChange(Math.min(pages, page + 1))}>
          Next
        </PagerButton>
      ) : (
        <button
          disabled={page === pages}
          onClick={() => onChange(Math.min(pages, page + 1))}
          className="w-8 h-8 rounded-lg flex items-center justify-center bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

/** "Per page" row-density select; coerces the chosen <option> back to a Number before calling `onChange`. */
export function PerPage({ value, onChange, options }: { value: number; onChange: (n: number) => void; options: number[] }) {
  return (
    <span className="flex items-center gap-2 text-[11px] text-slate-500">
      Per page:
      <select
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="px-2 h-8 rounded-lg text-[11px] font-bold text-slate-800 bg-white border border-slate-200 cursor-pointer focus:outline-none"
      >
        {options.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    </span>
  );
}

// ------------------------------------------------------------------ table states

/** Full-width "no results" table row: an optional hint plus a "Reset all filters" link when `onReset` is given; `colSpan` must match the table's column count. */
export function EmptyRow({ colSpan, title, hint, onReset }: { colSpan: number; title: string; hint?: string; onReset?: () => void }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-12 text-center">
        <p className="text-xs font-semibold text-slate-600">{title}</p>
        {hint && <p className="text-[11px] text-slate-400 mt-1">{hint}</p>}
        {onReset && (
          <button onClick={onReset} className="mt-3 text-[11px] font-bold text-[#094777] hover:underline cursor-pointer">
            Reset all filters
          </button>
        )}
      </td>
    </tr>
  );
}

/** Sticky floating bulk-action bar over a scrolled table (sticky bottom-4, z-20); the action buttons are passed as `children`. */
export function BulkBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-4 z-20 mx-auto w-fit flex flex-wrap items-center justify-center gap-3 bg-[#094777] text-white text-[11px] font-bold px-4 py-2.5 rounded-xl shadow-lg">
      {children}
    </div>
  );
}

/** Translucent white action button for the BulkBar; `tone='rose'` renders the red destructive variant. `disabled` keeps a control that cannot act visible but inert, with `title` carrying the reason. */
export function BulkButton({
  children,
  onClick,
  tone,
  disabled,
  title,
}: {
  children: React.ReactNode;
  onClick: () => void;
  tone?: 'rose';
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`px-2.5 py-1 rounded-lg ${
        disabled
          ? 'bg-white/10 text-white/40 cursor-not-allowed'
          : `cursor-pointer ${tone === 'rose' ? 'bg-rose-500/90 hover:bg-rose-500 text-white' : 'bg-white/15 hover:bg-white/25 text-white'}`
      }`}
    >
      {children}
    </button>
  );
}

// ------------------------------------------------------------------ modal

/**
 * The console's one dialog geometry: a centred panel capped to the viewport, a header that stays put while
 * the body scrolls beneath it. Screens with a bespoke header (title dot, draft chip, etc.) compose these
 * strings instead of copying them, so every popup on every screen behaves the same way.
 */
export const DIALOG = {
  overlay: 'fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-[2px]',
  panel: 'bg-white rounded-2xl w-full shadow-2xl flex flex-col max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] overflow-hidden',
  head: 'shrink-0 flex items-start justify-between gap-4 px-5 sm:px-6 pt-4 pb-3.5 border-b border-slate-100',
  body: 'flex-1 min-h-0 overflow-auto px-5 sm:px-6 py-4',
} as const;

/**
 * Centred dialog: the panel never grows past the viewport - the header and the action bar stay pinned
 * and only the body scrolls - so a long form cannot swallow the screen. `width` defaults to max-w-3xl
 * and only the header X calls `onClose` (there is no backdrop click).
 */
export function Modal({
  title,
  sub,
  children,
  onClose,
  width = 'max-w-3xl',
}: {
  title: string;
  sub: string;
  children: React.ReactNode;
  onClose: () => void;
  width?: string;
}) {
  return (
    <div className={DIALOG.overlay}>
      <div className={`${DIALOG.panel} ${width}`}>
        <div className={DIALOG.head}>
          <div>
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
            <p className="text-[11px] text-slate-500 mt-0.5 max-w-lg">{sub}</p>
          </div>
          <button onClick={onClose} title="Close" className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className={DIALOG.body}>{children}</div>
      </div>
    </div>
  );
}

/**
 * Modal action row: an optional `note` caption on the left and the buttons (`children`) on the right.
 * Sticky because it is always the body's last child, so Save/Cancel stay visible on a scrolling form.
 */
export function ModalFoot({ note, children }: { note?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-5 sm:-mx-6 px-5 sm:px-6 pt-3.5 pb-1 bg-white border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <span className="text-[11px] text-slate-500">{note}</span>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

/** Plain text-cancel button for modal footers; `label` defaults to "Cancel". */
export function CancelButton({ onClick, label = 'Cancel' }: { onClick: () => void; label?: string }) {
  return (
    <button onClick={onClick} className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 rounded-xl cursor-pointer">
      {label}
    </button>
  );
}

/** Stacked form control: bold caption with an optional red asterisk, the control beneath, then either a rose `error` line or a muted `hint` line. */
export function FormField({
  label,
  required,
  hint,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-[11px] font-bold text-slate-700">
        {label}
        {required && <span className="text-rose-500"> *</span>}
      </span>
      <span className="block mt-1.5">{children}</span>
      {error ? (
        <span className="block text-[10px] font-semibold text-rose-600 mt-1">{error}</span>
      ) : (
        hint && <span className="block text-[10px] text-slate-400 mt-1">{hint}</span>
      )}
    </label>
  );
}

/** Band used by the long dialogs and the invite page: a rule-titled group whose fields fall into one shared two-column grid, so every section lines up. */
export function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="flex items-center gap-2.5 mb-2.5">
        <span className={T.microLabel}>{title}</span>
        <span className="h-px flex-1 bg-slate-100" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">{children}</div>
    </section>
  );
}

// ------------------------------------------------------------------ avatar
/**
 * Circular profile-photo control: renders `src` as a photo, falls back to the navy `initials`
 * monogram when empty, and offers Upload / Replace plus a Remove link. The picked file is encoded
 * locally as a base64 data URL through FileReader, so the bytes never leave the browser.
 */
export function AvatarPicker({
  src,
  initials,
  name,
  onChange,
  showToast,
}: {
  src: string;
  initials: string;
  name: string;
  onChange: (next: string) => void;
  showToast: (m: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  // An invite has no typed name yet, so an empty monogram falls back to a camera glyph rather than a blank disc.
  const box = 'w-16 h-16 text-sm';

  const pickFile = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('That file is not an image · choose a PNG, JPG or WEBP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('Photo exceeds the 5 MB limit · pick a smaller file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange(reader.result);
        showToast(`${name} photo updated · staged locally, nothing uploaded yet.`);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <span className="flex items-center gap-3">
      {/* Hidden native picker; the ghost button below is what the operator actually clicks. */}
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          pickFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {src ? (
        <img src={src} alt={`${name} profile photo`} className={`${box} rounded-full object-cover shrink-0 border border-slate-200`} />
      ) : (
        <span className={`${box} rounded-full bg-[#094777] text-white font-bold flex items-center justify-center shrink-0`}>
          {initials || <Camera className="w-5 h-5 opacity-70" />}
        </span>
      )}
      <span className="flex flex-col items-start gap-1">
        <button onClick={() => fileRef.current?.click()} className={T.ghostBtn}>
          <Camera className="w-3.5 h-3.5" />
          {src ? 'Replace Photo' : 'Upload Photo'}
        </button>
        {src ? (
          <button onClick={() => { onChange(''); showToast(`${name} photo removed · reverted to initials.`); }} className="text-[10px] font-bold text-slate-400 hover:text-rose-600 cursor-pointer">
            Remove photo
          </button>
        ) : (
          <span className="text-[10px] text-slate-400">PNG, JPG or WEBP up to 5 MB.</span>
        )}
      </span>
    </span>
  );
}

/**
 * Read-only profile disc: the initials `tone`-coloured monogram with a photo laid over it once the photo has
 * actually loaded. Tracking the loaded and failed srcs (instead of one boolean) means swapping in a new file
 * re-probes cleanly, and a portrait that is missing from disk silently keeps the monogram rather than flashing a
 * broken-image icon. Pass `onClick` to make the disc a control, e.g. opening the account it belongs to.
 */
export function Avatar({
  src,
  initials,
  tone,
  box,
  name,
  onClick,
  title,
}: {
  src: string;
  initials: string;
  tone: string;
  box: string;
  name: string;
  onClick?: () => void;
  title?: string;
}) {
  const [loaded, setLoaded] = useState('');
  const [broken, setBroken] = useState('');
  const disc = (
    <>
      <span className={`${box} rounded-full ${tone} font-bold flex items-center justify-center`}>{initials}</span>
      {src !== '' && src !== broken && (
        <img
          src={src}
          alt={`${name} profile photo`}
          onLoad={() => setLoaded(src)}
          onError={() => setBroken(src)}
          className={`absolute inset-0 ${box} rounded-full object-cover border border-slate-200 transition-opacity duration-200 ${
            loaded === src ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </>
  );
  return onClick ? (
    <button onClick={onClick} title={title} className="relative inline-flex shrink-0 cursor-pointer">
      {disc}
    </button>
  ) : (
    <span className="relative inline-flex shrink-0">{disc}</span>
  );
}

// ------------------------------------------------------------------ misc rows

/** Label/value detail row for read-only panels: `tone` overrides the default slate-900 value colour and `mono` switches the value to a monospace font. */
export function KV({ label, value, tone, mono }: { label: string; value: string; tone?: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="font-bold text-slate-700">{label}</span>
      <span className={`${mono ? 'font-mono' : 'font-semibold'} ${tone ?? 'text-slate-900'} text-right`}>{value}</span>
    </div>
  );
}

/** Copy-to-clipboard text button that never throws when the clipboard is blocked. */
export function CopyButton({ text, label, showToast, what }: { text: string; label?: string; showToast: (m: string) => void; what: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      onClick={() => {
        try {
          navigator.clipboard?.writeText(text);
        } catch {
          /* clipboard blocked in this browser context */
        }
        setDone(true);
        setTimeout(() => setDone(false), 1400);
        showToast(`${what} copied to clipboard.`);
      }}
      className="text-slate-400 hover:text-[#094777] cursor-pointer inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider"
      title={`Copy ${what.toLowerCase()}`}
    >
      <Check className={`w-3 h-3 ${done ? 'text-emerald-600' : ''}`} />
      {label}
    </button>
  );
}
