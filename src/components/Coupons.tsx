// Coupons & Promotion Rules list screen, routed by the Dashboard shell when activeNav === 'Coupons'.
// Holds the KPI strip, segment pills, four filters, a paginated rule table with per-row and bulk actions,
// the trailing-30-day campaign leaderboard and the quick-launch preset cards. Selecting a row or a preset
// swaps this entire screen for the CouponCreate editor. Rules are seeded from couponsData.ts via initialCoupons().
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Copy,
  Download,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Ticket,
  Trash2,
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
  Modal,
  ModalFoot,
  PageHeader,
  Pager,
  PerPage,
  Select,
  T,
  fmtInt,
} from './ui';
import {
  COUPON_COLUMNS,
  COUPON_NOW,
  COUPON_PILLS,
  Coupon,
  CouponStatus,
  DAY,
  LEDGER,
  PRESETS,
  STATUS_META,
  autoCode,
  couponCell,
  couponTotals,
  daysLeft,
  discountOptions,
  expiryLabel,
  initialCoupons,
  isExhausted,
  redemptionOptions,
  redemptionState,
  scopeOptions,
  topCampaigns,
  topShare,
  usedAgoLabel,
  usd0,
  usd2,
} from './couponsData';
import CouponCreate from './CouponCreate';

// ------------------------------------------------------------------ component contract and screen state

/** Toast sink and the Reports handoff, both passed down by the Dashboard shell. */
interface Props {
  showToast: (msg: string) => void;
  onOpenReports: () => void;
}

// ------------------------------------------------------------------ coupons list screen (state, filters, bulk actions)

export default function Coupons({ showToast, onOpenReports }: Props) {
  // The rule book lives in this state only; the editor replaces the list instead of overlaying it.
  const [coupons, setCoupons] = useState<Coupon[]>(() => initialCoupons());
  const [view, setView] = useState<'list' | 'edit' | 'new'>('list');
  // Edit addresses a row by code and new by preset id, so the editor always reads the live record.
  const [activeCode, setActiveCode] = useState<string | null>(null);
  const [presetId, setPresetId] = useState<string | null>(null);
  // Free-text needle plus the pill, discount-kind, scope and redemption selectors.
  const [q, setQ] = useState('');
  const [pill, setPill] = useState('all');
  const [kind, setKind] = useState('all');
  const [scope, setScope] = useState('all');
  const [redemption, setRedemption] = useState('any');
  // Selection is keyed by code and kept across filters, so rows hidden by a predicate stay checked.
  const [selected, setSelected] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(7);
  // Rule the delete dialog is pointed at, which also doubles as the bulk-delete signal below.
  const [confirm, setConfirm] = useState<Coupon | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Cmd/Ctrl+K drops focus into the code search box, the same shortcut the Packages and Users lists use.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ------------------------------------------------------------------ kpi rollups and pill counts

  const totals = useMemo(() => couponTotals(coupons), [coupons]);

  // Badges count against the whole book rather than the filtered rows, so switching pills cannot move the numbers.
  const pillCounts = useMemo(() => {
    const acc: Record<string, number> = {};
    COUPON_PILLS.forEach((p) => {
      acc[p.key] = coupons.reduce((n, c) => (p.test(c) ? n + 1 : n), 0);
    });
    return acc;
  }, [coupons]);

  // ------------------------------------------------------------------ filter predicates, pagination and leaderboard

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    // The active pill supplies the first predicate; an unknown key falls back to accepting everything.
    const segmentTest = COUPON_PILLS.find((p) => p.key === pill)?.test ?? (() => true);
    return coupons.filter((c) => {
      if (!segmentTest(c)) return false;
      if (kind !== 'all' && c.kind !== kind) return false;
      if (scope !== 'all' && c.scope !== scope) return false;
      if (redemption !== 'any') {
        const st = redemptionState(c);
        if (redemption === 'none' && st !== 'none') return false;
        // 'Partially claimed' also admits uncapped rules that have claims, since those can never exhaust.
        if (redemption === 'partial' && st !== 'partial' && st !== 'open') return false;
        if (redemption === 'exhausted' && st !== 'exhausted') return false;
      }
      // One needle across four fields; description is searched but never displayed in the row.
      if (needle) {
        if (!`${c.code} ${c.title} ${c.audience} ${c.description}`.toLowerCase().includes(needle)) return false;
      }
      return true;
    });
  }, [coupons, q, pill, kind, scope, redemption]);

  // Page index is clamped after each filter change, so removing rows cannot strand the pager past the end.
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, pages);
  const rows = filtered.slice((safePage - 1) * perPage, safePage * perPage);
  // Header checkbox lights only when every row on the current page is already selected.
  const allOnPage = rows.length > 0 && rows.every((r) => selected.includes(r.code));
  const ranked = useMemo(() => topCampaigns(coupons), [coupons]);
  // 'Burn in view' sums the leaderboard's 30-day attributed GMV and prints it next to the ledger's real burn figure.
  const lift = ranked.reduce((n, c) => n + c.gmv, 0);
  // The one-row delete dialog turns into a bulk delete whenever its target is part of a multi-selection.
  const bulkDelete = confirm !== null && selected.length > 1 && selected.includes(confirm.code);

  // ------------------------------------------------------------------ mutations: filter reset, patches, bulk, export

  // Clears the whole filter bar back to its opening state; also runs after a create so the new row is visible.
  const reset = () => {
    setQ('');
    setPill('all');
    setKind('all');
    setScope('all');
    setRedemption('any');
    setPage(1);
  };

  const toggle = (code: string) => setSelected((prev) => (prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]));

  // Codes key the rows, so a patch addresses one rule at a time; renaming happens in the editor's onSave instead.
  const patch = (code: string, next: Partial<Coupon>) =>
    setCoupons((list) => list.map((c) => (c.code === code ? { ...c, ...next } : c)));

  // Pause and resume touch only the status field; the window, quota and ledger stay as authored.
  const setStatus = (code: string, status: CouponStatus) => patch(code, { status });

  const patchMany = (codes: string[], fn: (c: Coupon) => Coupon, verb: string) => {
    // Only codes still present in the book are counted, so a stale selection cannot inflate the toast.
    const moved = coupons.filter((c) => codes.includes(c.code));
    if (moved.length === 0) {
      showToast(`Nothing to ${verb.toLowerCase()} · no rules are selected.`);
      return;
    }
    setCoupons((list) => list.map((c) => (codes.includes(c.code) ? fn(c) : c)));
    setSelected([]);
    showToast(`${verb} · ${fmtInt(moved.length)} promotion${moved.length === 1 ? '' : 's'} updated.`);
  };

  // CSV and clipboard are the only side effects here: build a blob URL, click an offscreen anchor, revoke it.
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

  const exportRows = (list: Coupon[], name: string) => {
    if (list.length === 0) {
      showToast('Nothing to export · the current selection is empty.');
      return;
    }
    // CSV escaping: wrap every field in quotes and double any quote inside it, then follow COUPON_COLUMNS order.
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const head = COUPON_COLUMNS.map((c) => esc(c.label)).join(',');
    download([head, ...list.map((c) => COUPON_COLUMNS.map((col) => esc(couponCell(c, col.key))).join(','))].join('\n'), `${name}.csv`, 'text/csv;charset=utf-8');
    showToast(`Exported ${fmtInt(list.length)} promotion${list.length === 1 ? '' : 's'} as CSV.`);
  };

  // ------------------------------------------------------------------ view handoff to the create/edit screen

  const openEdit = (code: string) => {
    setActiveCode(code);
    setPresetId(null);
    setView('edit');
  };

  // A preset id pre-fills the blank draft; null launches it untouched.
  const openNew = (preset: string | null) => {
    setActiveCode(null);
    setPresetId(preset);
    setView('new');
  };

  // Both addresses are cleared on the way out so a later Create cannot inherit a stale preset or row.
  const backToList = () => {
    setView('list');
    setActiveCode(null);
    setPresetId(null);
  };

  // ------------------------------------------------------------------ editor mounted in place of the list

  if (view !== 'list') {
    // The live row is looked up on every render, so the editor edits the stored object rather than a copy.
    const editing = view === 'edit' ? coupons.find((c) => c.code === activeCode) ?? null : null;
    return (
      <CouponCreate
        showToast={showToast}
        coupon={editing}
        siblings={coupons}
        presetId={presetId}
        onCancel={backToList}
        onSave={(next) => {
          if (editing) {
            setCoupons((list) => list.map((c) => (c.code === editing.code ? next : c)));
            // A renamed code has to follow the selection or the bulk bar would act on a dead row.
            setSelected((prev) => prev.map((code) => (code === editing.code ? next.code : code)));
            backToList();
            showToast(`${next.code} saved · checkout dictionary rebuilt for ${next.title}.`);
          } else {
            // New rows take the next audit number after the highest one in the book, then join the front.
            const audit = coupons.reduce((n, c) => Math.max(n, c.auditNo), 0) + 1;
            // Status derives from the window alone: a start that has already come round is live now, a future one is scheduled.
            const opens = COUPON_NOW >= next.startTs;
            setCoupons((list) => [{ ...next, auditNo: audit, status: opens ? 'active' : 'scheduled' }, ...list]);
            reset();
            backToList();
            showToast(
              opens
                ? `${next.code} created · checkout dictionary rebuilt for ${next.title}.`
                : `${next.code} scheduled · the code starts redeeming when its window opens.`
            );
          }
        }}
        onStatus={(code, status) => setStatus(code, status)}
        onDelete={(code) => {
          // Deleting here drops the row and prunes it from the selection before handing control back to the list.
          setCoupons((list) => list.filter((c) => c.code !== code));
          setSelected((prev) => prev.filter((x) => x !== code));
          backToList();
          showToast(`${code} deleted · the code no longer redeems at checkout.`);
        }}
      />
    );
  }

  return (
    <div className="space-y-6 pb-10">
      {/* ------------------------------------------------------------------ page header and create entry point */}
      <PageHeader
        title="Coupons & Promotion Rules"
        sub="Configure discount codes, tiered order thresholds, customer usage quotas, and category-level merchandising restrictions."
        actions={
          <button onClick={() => openNew(null)} className={T.solidBtn}>
            <Plus className="w-3.5 h-3.5" />
            Create Coupon
          </button>
        }
      />

      {/* ------------------------------------------------------------------ KPI strip: counts from couponTotals(), money straight from the ledger */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Kpi
          label="Active Rules"
          value={`${fmtInt(totals.active)} Active`}
          trend={{ dir: 'up', text: `+${totals.created}` }}
          sub={`created this month · ${totals.utilization}% utilization`}
          bar={{ tone: 'navy', pct: totals.utilization }}
        />
        {/* The rose dot is a standby alarm: it fires whenever any rule sits in the expiring bucket. */}
        <Kpi
          label="Promotional GMV"
          value={usd0(LEDGER.gmvUsd)}
          dot={totals.expiring ? 'bg-rose-500' : 'bg-emerald-500'}
          sub={`Action needed · ${topShare(coupons)}% attributed to ${ranked.length} ranked rules`}
        />
        <Kpi
          label="Total Redemptions"
          value={`${fmtInt(totals.used)} Used`}
          sub={`Avg. discount rate: ${LEDGER.avgRatePct}%`}
        />
        <Kpi
          label="Discount Burn Budget"
          value={usd2(LEDGER.burnUsd)}
          sub={`${totals.burnPct}% of the ${usd0(LEDGER.allocationUsd)} seasonal allocation`}
          bar={{ tone: 'amber', pct: totals.burnPct }}
        />
      </div>

      {/* ------------------------------------------------------------------ segment pills, code search and the three narrowing selects */}
      <div className={T.pad}>
        {/* Pills count the whole book, so switching one only changes which rows survive; each also rewinds to page 1. */}
        <div className="flex flex-wrap items-center gap-2">
          {COUPON_PILLS.map((p) => (
            <FilterPill
              key={p.key}
              label={p.label}
              count={pillCounts[p.key] ?? 0}
              on={pill === p.key}
              tone={p.tone}
              onClick={() => {
                setPill(p.key);
                setPage(1);
              }}
            />
          ))}
          <span className="ml-auto text-[10px] text-slate-400">
            Burn in view: <b className="text-slate-700">{usd0(lift)}</b> attributed · ledger <b className="text-slate-700">{usd0(LEDGER.burnUsd)}</b>
          </span>
        </div>

        {/* Free-text needle matches code, title, audience or description; the selects map 1:1 onto kind, scope and redemptionState(). */}
        <div className="mt-4 flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative lg:w-[400px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={searchRef}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search by coupon code (e.g. SUMMER20), campaign title, or customer cohort…"
              className={`${T.input} pr-12`}
            />
            <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 border border-slate-200 rounded px-1.5 py-0.5 bg-slate-50">
              ⌘K
            </kbd>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
            <Select
              value={kind}
              onChange={(v) => {
                setKind(v);
                setPage(1);
              }}
            >
              {discountOptions.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </Select>
            <Select
              value={scope}
              onChange={(v) => {
                setScope(v);
                setPage(1);
              }}
            >
              {scopeOptions.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </Select>
            <Select
              icon
              value={redemption}
              onChange={(v) => {
                setRedemption(v);
                setPage(1);
              }}
            >
              {redemptionOptions.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </Select>
            <button onClick={reset} className={T.ghostBtn}>
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------------ rule table: seven columns over the paginated rows */}
      <div className={T.card}>
        <div className={T.scroll}>
          <table className={`${T.table} min-w-[1140px]`}>
            <thead className={T.thead}>
              <tr className={T.headRow}>
                {/* Header checkbox unions the current page into the selection, or drops it whole if already on. */}
                <th className={T.thLead}>
                  <CheckRow
                    on={allOnPage}
                    title={allOnPage ? 'Deselect this page' : 'Select this page'}
                    onClick={() =>
                      setSelected((prev) =>
                        allOnPage ? prev.filter((code) => !rows.some((r) => r.code === code)) : [...new Set([...prev, ...rows.map((r) => r.code)])]
                      )
                    }
                  />
                </th>
                <th className={T.th}>Coupon Code &amp; Campaign</th>
                <th className={T.th}>Discount Value</th>
                <th className={T.th}>Min. Spend (MOV)</th>
                <th className={T.th}>Timeline Expiry</th>
                <th className={T.th}>Status</th>
                <th className={T.thTrail}>Row Actions</th>
              </tr>
            </thead>
            <tbody className={T.tbody}>
              {rows.map((c) => {
                const on = selected.includes(c.code);
                // A spent quota outranks the stored status on the chip, and is independent of the pill buckets.
                const exhausted = isExhausted(c);
                // Only a naturally expired row offers relaunch; a paused one still offers resume.
                const closed = c.status === 'expired';
                // Whole days until expiry: Infinity for perpetual rules, negative once the window has closed.
                const runway = daysLeft(c);
                return (
                  <tr key={c.code} className={`${T.row} ${on ? T.rowOn : ''}`}>
                    <td className={T.tdLead}>
                      <CheckRow on={on} onClick={() => toggle(c.code)} />
                    </td>
                    {/* Code doubles as the row key: the label itself opens the editor, audience is the cohort caption. */}
                    <td className={T.td}>
                      <span className="flex items-start gap-2.5">
                        <span className="w-8 h-8 rounded-lg bg-[#094777]/10 text-[#094777] flex items-center justify-center shrink-0">
                          <Ticket className="w-4 h-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5">
                            <button
                              onClick={() => openEdit(c.code)}
                              className="font-mono text-xs font-extrabold text-slate-900 hover:text-[#094777] hover:underline cursor-pointer tracking-wide"
                            >
                              {c.code}
                            </button>
                            <CopyButton text={c.code} showToast={showToast} what="Coupon code" />
                          </span>
                          <span className="block text-[11px] font-semibold text-slate-600 truncate max-w-[240px]">{c.title}</span>
                          <span className="block text-[10px] text-slate-400 truncate max-w-[240px]">{c.audience}</span>
                        </span>
                      </span>
                    </td>
                    {/* valueText carries the unit already; the sub-line branches on discount kind, and only percent rules quote a USD cap. */}
                    <td className={T.td}>
                      <p className="text-xs font-extrabold text-slate-900 whitespace-nowrap">{c.valueText}</p>
                      <p className="text-[10px] text-slate-500 mt-0.5 whitespace-nowrap">
                        {c.kind === 'percentage' ? `${usd2(c.cap)} deduction cap` : c.kind === 'shipping' ? 'Courier credit' : 'Flat rebate'}
                      </p>
                      {c.ladder.length > 0 && (
                        <p className="text-[10px] font-bold text-[#094777] mt-0.5 whitespace-nowrap">Ladder {c.ladder.join(' / ')}%</p>
                      )}
                    </td>
                    {/* MOV prints in whichever unit minMode selects: USD threshold, item count, or no gate at all. */}
                    <td className={T.td}>
                      <p className="text-[11px] font-bold text-slate-800 whitespace-nowrap">
                        {c.minMode === 'amount' ? usd2(c.minSpend) : c.minMode === 'quantity' ? `${c.minQty} items` : 'No minimum'}
                      </p>
                      <p className="text-[10px] text-slate-400 mt-0.5 whitespace-nowrap">
                        {c.minMode === 'none' ? 'Any basket value' : c.minMode === 'quantity' ? 'Cart quantity gate' : 'Min. bag total'}
                      </p>
                    </td>
                    {/* Expiry reads from endTs unless the rule is perpetual; the amber hint is a 45-day runway and never fires past expiry. */}
                    <td className={T.td}>
                      <p className="text-[11px] font-semibold text-slate-700 whitespace-nowrap">
                        {c.perpetual ? 'Never expires' : expiryLabel(c.endTs)}
                      </p>
                      <p className="text-[10px] text-slate-400 mt-0.5 whitespace-nowrap">{usedAgoLabel(c.usedAgo)}</p>
                      {!c.perpetual && runway > 0 && runway <= 45 && (
                        <p className="text-[10px] font-bold text-amber-600 mt-0.5 whitespace-nowrap">{runway} days left</p>
                      )}
                    </td>
                    {/* Exhausted outranks the stored status; quota 0 means the claim line reports 'uncapped' instead of a ceiling. */}
                    <td className={T.td}>
                      <Chip
                        chip={exhausted ? 'bg-rose-50 text-rose-700' : STATUS_META[c.status].chip}
                        dot={exhausted ? 'bg-rose-500' : STATUS_META[c.status].dot}
                      >
                        {exhausted ? 'Exhausted' : STATUS_META[c.status].label}
                      </Chip>
                      <p className="text-[10px] text-slate-500 mt-1.5 whitespace-nowrap">
                        {c.quota ? `${fmtInt(c.used)} of ${fmtInt(c.quota)} claims` : `${fmtInt(c.used)} claims · uncapped`}
                      </p>
                    </td>
                    {/* Row actions: edit, duplicate under a freshly minted code, pause/resume (relaunch once expired), delete. */}
                    <td className={T.tdTrail}>
                      <span className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openEdit(c.code)}
                          title={`Edit ${c.code}`}
                          className="w-8 h-8 rounded-lg text-slate-400 hover:text-[#094777] hover:bg-[#094777]/5 flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            // A clone keeps every rule field but re-keys the code, marks the title as a copy and takes the next audit number.
                            const next = autoCode(coupons, c.kind, c.value);
                            const audit = coupons.reduce((n, x) => Math.max(n, x.auditNo), 0) + 1;
                            // Counters and 30-day attribution reset so the copy starts its own ledger clean.
                            setCoupons((list) => [
                              { ...c, code: next, title: `${c.title} (Copy)`, used: 0, usedAgo: null, createdTs: COUPON_NOW, gmv30: 0, orders30: 0, auditNo: audit },
                              ...list,
                            ]);
                            reset();
                            showToast(`${next} cloned from ${c.code} · saved with zero redemptions against the new code.`);
                          }}
                          title={`Duplicate ${c.code}`}
                          className="w-8 h-8 rounded-lg text-slate-400 hover:text-[#094777] hover:bg-[#094777]/5 flex items-center justify-center cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            // An expired rule relaunches on a brand new 30-day window anchored to the console clock.
                            if (closed) {
                              patch(c.code, { status: 'active', startTs: COUPON_NOW, endTs: COUPON_NOW + 30 * DAY, perpetual: false });
                              showToast(`${c.code} relaunched · a fresh 30-day window opened today.`);
                              return;
                            }
                            // Everything else just flips live <-> paused, leaving the authored window untouched.
                            const next: CouponStatus = c.status === 'inactive' ? 'active' : 'inactive';
                            setStatus(c.code, next);
                            showToast(next === 'inactive' ? `${c.code} paused · checkout now rejects the code.` : `${c.code} resumed · redemptions reopened.`);
                          }}
                          title={closed ? `Relaunch ${c.code}` : c.status === 'inactive' ? `Resume ${c.code}` : `Pause ${c.code}`}
                          className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
                            closed || c.status === 'inactive' ? 'text-emerald-600 hover:bg-emerald-50' : 'text-slate-400 hover:text-amber-600 hover:bg-amber-50'
                          }`}
                        >
                          {closed || c.status === 'inactive' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          onClick={() => setConfirm(c)}
                          title={`Delete ${c.code}`}
                          className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    </td>
                  </tr>
                );
              })}
              {/* Empty state is filter-driven only; the seeded book itself is never empty. */}
              {rows.length === 0 && (
                <EmptyRow
                  colSpan={7}
                  title="No promotion rules match the current filters."
                  hint="Clear the code search, switch back to All Coupons, or reset every filter."
                  onReset={reset}
                />
              )}
            </tbody>
          </table>
        </div>
        {/* Range text is computed from the filtered count and the clamped page, so it survives shrinking the result set. */}
        <div className={T.foot}>
          <span className={T.footText}>
            {filtered.length === 0
              ? 'No coupons to display'
              : `Showing ${fmtInt((safePage - 1) * perPage + 1)} to ${fmtInt(Math.min(safePage * perPage, filtered.length))} of ${fmtInt(filtered.length)} coupons`}
            <span className="inline-flex items-center gap-1.5 ml-3">
              <span className="text-slate-300">·</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Checkout dictionary sync ok
            </span>
          </span>
          <div className="flex flex-wrap items-center gap-3">
            {/* Resizing the page rewinds to page one, exactly like every other filter control. */}
            <PerPage
              value={perPage}
              options={[7, 10, 25, 50]}
              onChange={(n) => {
                setPerPage(n);
                setPage(1);
              }}
            />
            <Pager page={safePage} pages={pages} onChange={setPage} />
            <span className="text-[11px] text-slate-500">
              Rules needing attention: <b className="text-slate-800">{fmtInt(totals.expiring)}</b>
            </span>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------------ campaign leaderboard and quick-launch presets */}
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <div className={`${T.card} p-5 sm:p-6`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 tracking-tight">Top Performing Promotion Campaigns</h3>
              <p className="text-[11px] text-slate-500 mt-1">Comparative Gross Merchandise Value driven by primary coupons (Trailing 30d)</p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#094777] bg-[#094777]/8 rounded-full px-2.5 py-1">
              <BarChart3 className="w-3 h-3" />
              High Conversion
            </span>
          </div>
          <div className="mt-5 space-y-3.5">
            {ranked.map((c) => {
              // Bars are normalised against the leader, so the top campaign always fills the track.
              const pct = Math.round((c.gmv / ranked[0].gmv) * 100);
              return (
                <button
                  key={c.code}
                  onClick={() => openEdit(c.code)}
                  className="w-full text-left cursor-pointer group"
                  title={`Open ${c.code} in the rule editor`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-slate-900 group-hover:text-[#094777]">
                      {c.code} <span className="font-semibold text-slate-500">({c.short})</span>
                    </span>
                    <span className="text-[11px] font-bold text-slate-700">{usd2(c.gmv)}</span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full bg-[#094777]" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">{fmtInt(c.orders)} orders attributed in the trailing 30 days</p>
                </button>
              );
            })}
          </div>
          <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] text-slate-500">
              Average basket lift with coupon applied:{' '}
              <b className="text-emerald-600 font-extrabold">+{LEDGER.basketLiftPct}%</b>
            </p>
            <button
              onClick={() => {
                // Hands the drill-down to the Reports screen; this card only ranks the trailing 30 days.
                onOpenReports();
                showToast('Promotion analytics opened inside Reports.');
              }}
              className="text-[11px] font-bold text-[#094777] hover:underline cursor-pointer inline-flex items-center gap-1.5"
            >
              Full Promotion Analytics
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className={`${T.card} p-5 sm:p-6`}>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 tracking-tight">Promotion Presets</h3>
            <p className="text-[11px] text-slate-500 mt-1">Quick-launch battle-tested promotional templates.</p>
          </div>
          <div className="mt-5 space-y-2.5">
            {/* Launching only pre-fills the draft in the editor; nothing is written until that screen saves. */}
            {PRESETS.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  openNew(p.id);
                  showToast(`${p.title} template loaded · review the rule, then create it.`);
                }}
                className="w-full flex items-center justify-between gap-3 text-left px-4 py-3.5 rounded-xl border border-slate-200 hover:border-[#094777]/40 hover:bg-[#094777]/[0.04] cursor-pointer transition-colors"
              >
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-slate-900">{p.title}</span>
                  <span className="block text-[10px] text-slate-500 mt-0.5">{p.note}</span>
                </span>
                <span className="shrink-0 inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#094777]">
                  Launch
                  <Plus className="w-3 h-3" />
                </span>
              </button>
            ))}
          </div>
          <p className="mt-4 pt-4 border-t border-slate-100 text-[10px] text-slate-400 leading-relaxed">
            A preset pre-fills the discount model, quota and catalog scope. Every field stays editable before the rule is created.
          </p>
        </div>
      </div>

      {/* ------------------------------------------------------------------ bulk bar: activate, pause, export or delete the selection */}
      {selected.length > 0 && (
        <BulkBar>
          {fmtInt(selected.length)} {selected.length === 1 ? 'rule' : 'rules'} selected
          <BulkButton onClick={() => patchMany(selected, (c) => ({ ...c, status: 'active' }), 'Promotions resumed')}>
            <Play className="w-3 h-3 inline mr-1" />
            Activate
          </BulkButton>
          <BulkButton onClick={() => patchMany(selected, (c) => ({ ...c, status: 'inactive' }), 'Promotions paused')}>
            <Pause className="w-3 h-3 inline mr-1" />
            Pause
          </BulkButton>
          {/* Export pulls the selection out of the whole book, so rows hidden by a filter still land in the CSV. */}
          <BulkButton onClick={() => exportRows(coupons.filter((c) => selected.includes(c.code)), 'aethos-selected-coupons')}>
            <Download className="w-3 h-3 inline mr-1" />
            Export CSV
          </BulkButton>
          {/* Bulk delete borrows the single-row dialog: it hands over the first selected rule, and bulkDelete widens the scope. */}
          <BulkButton tone="rose" onClick={() => setConfirm(coupons.find((c) => selected.includes(c.code)) ?? null)}>
            <Trash2 className="w-3 h-3 inline mr-1" />
            Delete
          </BulkButton>
          <button onClick={() => setSelected([])} className="text-white/70 hover:text-white cursor-pointer flex items-center gap-1">
            <X className="w-3 h-3" />
            Clear
          </button>
        </BulkBar>
      )}

      {/* ------------------------------------------------------------------ delete confirmation dialog */}
      {confirm && (
        <Modal
          title={`Delete ${confirm.code}`}
          sub="Removing a rule takes the code out of the checkout dictionary for every future basket."
          onClose={() => setConfirm(null)}
          width="max-w-lg"
        >
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3.5 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <p className="text-[11px] text-rose-800 leading-relaxed">
              {confirm.title} has {fmtInt(confirm.used)} settled redemption{confirm.used === 1 ? '' : 's'}. Pausing the rule is reversible and keeps the
              historical ledger attached to this campaign.
            </p>
          </div>
          <ModalFoot note={bulkDelete ? `${fmtInt(selected.length)} rules are selected · confirm covers all of them.` : 'Deleting cannot be undone.'}>
            <CancelButton onClick={() => setConfirm(null)} />
            <button
              onClick={() => {
                // Reversible escape hatch: the rule and its ledger stay, only the live status flips to paused.
                setStatus(confirm.code, 'inactive');
                setConfirm(null);
                showToast(`${confirm.code} paused instead · the rule stays in the ledger.`);
              }}
              className={T.outlineBtn}
            >
              Pause Instead
            </button>
            <button
              onClick={() => {
                // One removal pass over either the dialog's target alone or the entire selection.
                const codes = bulkDelete ? selected : [confirm.code];
                setCoupons((list) => list.filter((c) => !codes.includes(c.code)));
                setSelected([]);
                setConfirm(null);
                showToast(
                  codes.length === 1 ? `${confirm.code} deleted · the code no longer redeems.` : `${fmtInt(codes.length)} rules deleted · checkout dictionary rebuilt.`
                );
              }}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer transition-colors"
            >
              {bulkDelete ? `Delete ${fmtInt(selected.length)} Rules` : 'Delete Coupon'}
            </button>
          </ModalFoot>
        </Modal>
      )}
    </div>
  );
}
