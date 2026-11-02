// System Audit Logs panel: the CONFIGURATION GROUP > System Audit Logs entry of the Settings screen.
// Cloned from the supplied mock: a filter bar (category, severity, operator, live polling) over the three-column
// cryptographic record and a pager that counts the whole vault.
// The vault holds far more than the console keeps in memory, so records past the seeded window are generated from
// their index by settingsData's synthEvent: paging to page 900 costs nothing and still shows the same record it
// showed last time. A filter really does scan all 14,892 entries rather than only what is on screen, and records
// written live by the other panels are prepended, so this table is the same log the System panel windows.
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CreditCard,
  Database,
  KeyRound,
  Mail,
  Package,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { Chip, Pager, PagerButton, T, fmtInt } from './ui';
import { GREY_CTL, SEV_OPTIONS } from './SettingsKit';
import {
  AUDIT_CATEGORIES,
  AUDIT_PAGE_SIZE,
  LEDGER_OPERATORS,
  matchLedger,
  utcStamp,
  type AuditCategory,
  type AuditEvent,
  type Severity,
} from './settingsData';

interface AuditPanelProps {
  /** Records written during this session, newest first; they sit above the seeded vault window. */
  events: AuditEvent[];
  showToast: (m: string) => void;
}

// Category glyph shown against a record's scope line.
const CATEGORY_ICON = {
  security: KeyRound,
  configuration: SlidersHorizontal,
  payments: CreditCard,
  data: Database,
  fulfilment: Package,
  delivery: Mail,
} as const;

// Role chip colours; a rejected record draws a FAILED chip in this slot instead, which is what the mock does.
const ROLE_CHIP: Record<string, string> = {
  'SUPER ADMIN': 'bg-[#094777] text-white',
  SECOPS: 'bg-sky-100 text-sky-800',
  OPS: 'bg-slate-100 text-slate-700',
  FINANCE: 'bg-violet-100 text-violet-700',
  BOT: 'bg-emerald-100 text-emerald-700',
};

/**
 * Colour of the action identifier. A rejected attempt is rose and an operation that moves data out of the vault
 * is amber; everything else is the console's navy. Severity is deliberately not the driver here, since most
 * credential rotations are logged as warnings but are not themselves incidents.
 */
const actionTone = (e: AuditEvent): string => {
  if (e.status === 'rejected') return 'text-rose-600';
  if (/EXPORT|DELETE|RESTORE|ERASE/.test(e.action)) return 'text-amber-700';
  return 'text-[#094777]';
};

/** Monogram, hardware-key warning or daemon glyph, chosen by who produced the record. */
function Actor({ e }: { e: AuditEvent }) {
  if (e.status === 'rejected') {
    return (
      <span className="w-8 h-8 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
        <AlertTriangle className="w-4 h-4 text-rose-600" />
      </span>
    );
  }
  if (e.role === 'BOT') {
    return (
      <span className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
        <Bot className="w-4 h-4 text-slate-500" />
      </span>
    );
  }
  const initials = e.operator.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <span className="w-8 h-8 rounded-full bg-[#094777] text-white text-[10px] font-extrabold flex items-center justify-center shrink-0">
      {initials}
    </span>
  );
}

/** One record row. */
function LedgerRow({ e }: { e: AuditEvent }) {
  const Icon = CATEGORY_ICON[e.category];
  const bad = e.status === 'rejected';
  const [day, time] = utcStamp(e.ms).split(', ');
  return (
    <tr className={`${T.row} align-top`}>
      <td className={`${T.tdLead} w-52`}>
        <span className="block text-[12px] font-bold text-slate-800 whitespace-nowrap">
          {day}
          {time && <span className="ml-1">{time}</span>}
          <span className="text-[9px] font-extrabold text-slate-400 ml-0.5">UTC</span>
        </span>
        <span className="block text-[10.5px] text-slate-400 mt-1 font-mono">{e.ref}</span>
        <span className={`block text-[10px] mt-0.5 font-mono ${bad ? 'text-rose-500' : 'text-slate-300'}`}>{e.blk}</span>
      </td>
      <td className={`${T.td} w-72`}>
        <span className="flex items-center gap-2.5">
          <Actor e={e} />
          <span className="min-w-0">
            <span className="flex items-center gap-2 flex-wrap">
              <span className="text-[12.5px] font-bold text-slate-800">{e.operator}</span>
              {bad ? <Chip chip="bg-rose-600 text-white">Failed</Chip> : <Chip chip={ROLE_CHIP[e.role] ?? ROLE_CHIP.OPS}>{e.role}</Chip>}
            </span>
            <span className={`block text-[10.5px] mt-0.5 ${bad ? 'text-rose-500' : 'text-slate-400'}`}>
              {e.origin} • {e.location}
            </span>
          </span>
        </span>
      </td>
      <td className={`${T.td} min-w-[320px]`}>
        <span className={`block text-[12px] font-extrabold tracking-wide ${actionTone(e)}`}>{e.action}</span>
        <span className="flex items-start gap-2 mt-1.5">
          <Icon className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
          <span className="text-[11px] text-slate-500 leading-snug min-w-0">
            {e.scope}
            {e.scopeValue && <span className="text-slate-400"> ( {e.scopeValue} )</span>}
          </span>
        </span>
      </td>
    </tr>
  );
}

/** Grey filter control with the mock's own chevron gutter. */
function FilterSelect({ value, onChange, options, title }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; title: string }) {
  return (
    <span className="relative block flex-1 min-w-[150px]">
      <select value={value} onChange={(e) => onChange(e.target.value)} title={title} className={`${GREY_CTL} appearance-none cursor-pointer`}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-500">⌄</span>
    </span>
  );
}

/** The audit group: filter bar, the record table, and paging across the whole retained vault. */
export default function AuditPanel({ events, showToast }: AuditPanelProps) {
  const [category, setCategory] = useState<string>('all');
  const [severity, setSeverity] = useState('all');
  const [operator, setOperator] = useState('all');
  const [page, setPage] = useState(1);
  // Bumping `tick` re-runs the scan, which is what the refresh button and the poll timer both do.
  const [tick, setTick] = useState(0);
  const [count, setCount] = useState(5);

  // The mock's "Polling 5s" badge is a real countdown: the ledger re-reads itself when it reaches zero.
  useEffect(() => {
    const t = setTimeout(() => {
      setCount((c) => (c <= 1 ? 5 : c - 1));
      if (count <= 1) setTick((n) => n + 1);
    }, 1000);
    return () => clearTimeout(t);
  }, [count]);

  const filter = { category: category as AuditCategory | 'all', severity: severity as Severity | 'all', operator, q: '' };
  const { rows, matched, pages } = useMemo(() => matchLedger(events, filter, page, AUDIT_PAGE_SIZE), [events, category, severity, operator, page, tick]);
  const safePage = Math.min(page, pages);
  const offset = (safePage - 1) * AUDIT_PAGE_SIZE;

  // A filter can shrink the result below the current page, so pull the page back rather than show an empty slice.
  useEffect(() => {
    if (page > pages) setPage(pages);
  }, [page, pages]);

  const setAndFirstPage = (fn: (v: string) => void) => (v: string) => {
    fn(v);
    setPage(1);
  };

  const refresh = () => {
    setTick((n) => n + 1);
    setCount(5);
    showToast(`Ledger re-read · ${fmtInt(matched)} records match the current filter.`);
  };

  return (
    <>
      {/* ------------------------------------------------------------------ filter bar */}
      <section className={`${T.card} p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center gap-3">
          <FilterSelect value={category} onChange={setAndFirstPage(setCategory)} options={AUDIT_CATEGORIES.map((c) => ({ value: c.key, label: c.label }))} title="Filter the ledger by what the record is about" />
          <FilterSelect value={severity} onChange={setAndFirstPage(setSeverity)} options={SEV_OPTIONS} title="Filter the ledger by severity" />
          <FilterSelect
            value={operator}
            onChange={setAndFirstPage(setOperator)}
            options={[{ value: 'all', label: 'All Operators' }, ...LEDGER_OPERATORS.map((o) => ({ value: o, label: o }))]}
            title="Filter the ledger by who produced the record"
          />
          <span className="flex items-center gap-2 ml-auto">
            <span className="flex items-center gap-2 px-3 py-2.5 bg-slate-100 rounded-lg text-[11px] font-bold text-slate-600" title="The ledger re-reads itself on this countdown">
              <span className={`w-1.5 h-1.5 rounded-full ${count <= 2 ? 'bg-amber-500' : 'bg-orange-400'}`} />
              Polling {count}s
            </span>
            <button onClick={refresh} title="Re-read the ledger now" className="p-2.5 rounded-lg border border-slate-200 text-slate-500 hover:text-[#094777] hover:border-[#094777]/40 cursor-pointer transition-colors">
              <RefreshCw className="w-4 h-4" />
            </button>
          </span>
        </div>
      </section>

      {/* ------------------------------------------------------------------ the record */}
      <section className={T.card}>
        <div className={T.scroll}>
          <table className={`${T.table} min-w-[860px]`}>
            <thead className={T.thead}>
              <tr className={T.headRow}>
                <th className={T.th}>Timestamp / Event ID</th>
                <th className={T.th}>Operator / Origin</th>
                <th className={T.th}>Action &amp; Event Scope</th>
              </tr>
            </thead>
            <tbody className={T.tbody}>
              {rows.map((e) => (
                <LedgerRow key={e.id} e={e} />
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-10 text-center">
                    <p className="text-[13px] font-bold text-slate-700">No record matches that filter</p>
                    <p className="text-[11px] text-slate-500 mt-1">The vault is append-only, so nothing is hidden · widen the category or severity.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className={T.foot}>
          <span className={T.footText}>
            Showing {fmtInt(matched === 0 ? 0 : offset + 1)} - {fmtInt(offset + rows.length)} of{' '}
            {/* `matched` is the count after the filters, so the total follows the query instead of naming the whole vault. */}
            {fmtInt(matched)} cryptographic audit records
          </span>
          <span className="flex items-center gap-1.5">
            <PagerButton disabled={safePage === 1} onClick={() => setPage(1)}>First</PagerButton>
            <Pager page={safePage} pages={pages} onChange={setPage} variant="chevrons" />
            <PagerButton disabled={safePage === pages} onClick={() => setPage(pages)}>Last</PagerButton>
          </span>
        </div>
      </section>
    </>
  );
}
