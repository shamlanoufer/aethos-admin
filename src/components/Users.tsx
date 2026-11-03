// Users directory screen of the Aethos admin console, rendered by the Dashboard shell when the
// 'Users' nav item is active. Shows KPI tiles, segment pills, search/filters and a paginated
// table of customer accounts with row and bulk actions; opening a row or Add User swaps the
// list for UserDetail. The directory is the seeded initialUsers() array from usersData.ts held
// in local state - there is no backend and every write is mocked.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  Download,
  Mail,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  Avatar,
  BulkBar,
  BulkButton,
  CancelButton,
  CheckRow,
  Chip,
  EmptyRow,
  FilterPill,
  Kpi,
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
import {
  EXPORT_COLUMNS,
  LIFECYCLE_META,
  SEGMENT_PILLS,
  SEGMENT_POOL,
  USER_NOW,
  User,
  cellFor,
  initialsOf,
  joinedLabel,
  joinedWindows,
  lastOrderLabel,
  nextUserId,
  photoOf,
  segmentsOf,
  statusOptions,
  tierFilter,
  tierOptions,
  toneFor,
  initialUsers,
} from './usersData';
import UserDetail from './UserDetail';

// ------------------------------------------------------------------ props and shared formatters

/** Shell sinks: a toast for every mocked action and a deep link into the Orders detail screen. */
interface Props {
  showToast: (msg: string) => void;
  onOpenOrder: (orderId: string) => void;
}

// Directory money renders as whole US dollars; ltv is already stored in USD.
const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

// ------------------------------------------------------------------ list state and filters

export default function Users({ showToast, onOpenOrder }: Props) {
  const [users, setUsers] = useState<User[]>(() => initialUsers());
  const [view, setView] = useState<'list' | 'detail' | 'new'>('list');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [tier, setTier] = useState('all');
  const [status, setStatus] = useState('all');
  const [period, setPeriod] = useState('all');
  const [pill, setPill] = useState('all');
  const [segment, setSegment] = useState('all');
  const [ltvFloor, setLtvFloor] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [noOrders, setNoOrders] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(7);
  const [exportOpen, setExportOpen] = useState(false);
  const [confirm, setConfirm] = useState<User | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Ctrl/Cmd+K focuses and selects the search input from anywhere on this screen.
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

  // ------------------------------------------------------------------ derived counts and filtering

  const active = activeId ? users.find((u) => u.id === activeId) ?? null : null;

  // KPI rollups computed over the whole directory, independent of the active filters.
  const counts = useMemo(() => {
    const total = users.length;
    const by = (test: (u: User) => boolean) => users.reduce((n, u) => (test(u) ? n + 1 : n), 0);
    const activeN = by((u) => u.status === 'active');
    // Engagement = active/total as a percentage, scaled x1000, floored, then /10 to truncate at one decimal.
    return {
      total,
      active: activeN,
      suspended: by((u) => u.status === 'suspended'),
      vip: by((u) => u.tier !== 'standard'),
      engagement: (Math.floor((activeN / Math.max(1, total)) * 1000) / 10).toFixed(1),
      ltv: users.reduce((s, u) => s + u.ltv, 0),
    };
  }, [users]);

  // Per-pill hit counts: every segment predicate run across the whole directory.
  const pillCounts = useMemo(() => {
    const acc: Record<string, number> = {};
    SEGMENT_PILLS.forEach((s) => {
      acc[s.key] = users.reduce((n, u) => (s.test(u) ? n + 1 : n), 0);
    });
    return acc;
  }, [users]);

  // AND-chain of every active filter; each unset filter degrades to a pass-through test.
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const win = joinedWindows.find((w) => w.key === period);
    // Joined-window cutoff: the frozen console clock (USER_NOW) minus N days in milliseconds.
    const cutoff = win && win.days ? USER_NOW - win.days * 86400000 : 0;
    // The active pill supplies the segment predicate; 'all' has no entry, so everything passes.
    const segmentTest = SEGMENT_PILLS.find((s) => s.key === pill)?.test ?? (() => true);
    const floor = Number(ltvFloor) || 0;
    return users.filter((u) => {
      if (!segmentTest(u)) return false;
      if (!tierFilter(u, tier)) return false;
      if (status !== 'all' && u.status !== status) return false;
      if (cutoff && u.joinedTs < cutoff) return false;
      if (floor && u.ltv < floor) return false;
      if (verifiedOnly && !u.verified) return false;
      if (noOrders && u.orders > 0) return false;
      // Extra segment filter: membership test against the account's generated segment-name list.
      if (segment !== 'all' && !segmentsOf(u).includes(segment)) return false;
      if (needle) {
        const hay = `${u.id} ${u.name} ${u.email} ${u.phone}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [users, q, tier, status, period, pill, segment, ltvFloor, verifiedOnly, noOrders]);

  // Pagination runs over the filtered view; safePage clamps a stale page number back into range.
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, pages);
  const rows = filtered.slice((safePage - 1) * perPage, safePage * perPage);
  // The page-header checkbox is on only when every visible row is already selected.
  const allOnPage = rows.length > 0 && rows.every((r) => selected.includes(r.id));
  // Badge on the More Filters button: how many of its four extra controls are set.
  const extraCount = (segment !== 'all' ? 1 : 0) + (ltvFloor ? 1 : 0) + (verifiedOnly ? 1 : 0) + (noOrders ? 1 : 0);
  // USD lifetime value summed over the filtered rows, shown as "directory value in view".
  const viewLtv = filtered.reduce((s, u) => s + u.ltv, 0);

  // ------------------------------------------------------------------ row writers and export helpers

  const reset = () => {
    setQ('');
    setTier('all');
    setStatus('all');
    setPeriod('all');
    setPill('all');
    setSegment('all');
    setLtvFloor('');
    setVerifiedOnly(false);
    setNoOrders(false);
    setPage(1);
  };

  const toggle = (id: string) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  // Single-row update: shallow-merge the patch onto the matching directory record.
  const patch = (id: string, next: Partial<User>) => setUsers((list) => list.map((u) => (u.id === id ? { ...u, ...next } : u)));

  // Bulk update: counts the rows that actually match up front so the toast can name the real delta.
  const patchMany = (ids: string[], fn: (u: User) => User, verb: string) => {
    const moved = users.filter((u) => ids.includes(u.id));
    if (moved.length === 0) {
      showToast(`Nothing to ${verb.toLowerCase()} · no rows are selected.`);
      return;
    }
    setUsers((list) => list.map((u) => (ids.includes(u.id) ? fn(u) : u)));
    setSelected([]);
    showToast(`${verb} · ${fmtInt(moved.length)} ${moved.length === 1 ? 'account' : 'accounts'} updated.`);
  };

  // Client-side file save: blob object URL clicked through a throwaway anchor, since there is no server.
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

  // Serialises the given rows through the shared EXPORT_COLUMNS as JSON or CSV, then hands off to download().
  const exportRows = (list: User[], format: 'csv' | 'json', name: string) => {
    if (list.length === 0) {
      showToast('Nothing to export · the current selection is empty.');
      return;
    }
    if (format === 'json') {
      download(
        JSON.stringify(list.map((u) => Object.fromEntries(EXPORT_COLUMNS.map((c) => [c.key, cellFor(u, c.key)]))), null, 2),
        `${name}.json`,
        'application/json'
      );
    } else {
      // CSV quoting: wrap every cell and double any embedded quote.
      const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
      const head = EXPORT_COLUMNS.map((c) => esc(c.label)).join(',');
      download(
        [head, ...list.map((u) => EXPORT_COLUMNS.map((c) => esc(cellFor(u, c.key))).join(','))].join('\n'),
        `${name}.csv`,
        'text/csv;charset=utf-8'
      );
    }
    showToast(`Exported ${fmtInt(list.length)} ${list.length === 1 ? 'account' : 'accounts'} as ${format.toUpperCase()}.`);
  };

  // ------------------------------------------------------------------ detail and invite branch

  // The editor is a full-screen swap, not a modal: 'new' opens a blank invite, 'detail' edits the activeId row.
  if (view !== 'list') {
    return (
      <UserDetail
        showToast={showToast}
        user={view === 'new' ? null : active}
        nextId={nextUserId(users)}
        isDuplicate={(email) => users.some((u) => u.email.toLowerCase() === email.toLowerCase())}
        onCancel={() => {
          setView('list');
          setActiveId(null);
        }}
        onPatch={patch}
        onCreate={(u) => {
          setUsers((list) => [u, ...list]);
          setView('list');
          setActiveId(null);
          setPage(1);
          setPill('all');
          showToast(`${u.name} created · ${u.id} added to the directory.`);
        }}
        onDelete={(id) => {
          const name = users.find((u) => u.id === id)?.name ?? 'Account';
          setUsers((list) => list.filter((u) => u.id !== id));
          setSelected((prev) => prev.filter((x) => x !== id));
          setView('list');
          setActiveId(null);
          showToast(`${name} anonymized · record removed from the directory.`);
        }}
        onOpenOrder={onOpenOrder}
      />
    );
  }

  // ------------------------------------------------------------------ list screen rendering

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Users"
        sub="Manage authenticated customer accounts, internal staff roles, lifecycle states, and security access policies across the Aéthos platform."
        actions={
          <>
            <button onClick={() => setExportOpen(true)} className={T.outlineBtn}>
              <Download className="w-3.5 h-3.5" />
              Export Directory
            </button>
            <button
              onClick={() => {
                setView('new');
                setActiveId(null);
              }}
              className={T.solidBtn}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Add User
            </button>
          </>
        }
      />

      {/* ------------------------------------------------------------------ KPI tiles (whole-directory rollups) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Kpi
          label="Total Registered Users"
          value={fmtInt(counts.total)}
          trend={{ dir: 'up', text: '+12.4%' }}
          sub="vs last month"
          spark={[38, 46, 41, 55, 49, 63, 58, 74]}
        />
        <Kpi
          label="Active Accounts"
          value={fmtInt(counts.active)}
          sub={`${counts.engagement}% engagement rate`}
          bar={{ tone: 'emerald', pct: Number(counts.engagement) }}
        />
        <Kpi
          label="VIP & Wholesale"
          value={fmtInt(counts.vip)}
          tag="Enterprise"
          trend={{ dir: 'up', text: '+4.0%' }}
          sub="High LTV tier segment"
        />
        <Kpi
          label="Suspended / Inactive"
          value={fmtInt(counts.suspended)}
          sub="Action needed"
          dot={counts.suspended ? 'bg-rose-500' : 'bg-emerald-500'}
          tone={counts.suspended ? 'rose' : undefined}
        />
      </div>

      {/* ------------------------------------------------------------------ segment pills, search and filter bar */}
      <div className={T.pad}>
        <div className="flex flex-wrap items-center gap-2">
          {SEGMENT_PILLS.map((s) => (
            <FilterPill
              key={s.key}
              label={s.label}
              count={pillCounts[s.key] ?? 0}
              on={pill === s.key}
              tone={s.key === 'dormant' ? 'rose' : undefined}
              onClick={() => {
                setPill(s.key);
                setPage(1);
              }}
            />
          ))}
          <span className="ml-auto text-[10px] text-slate-400">
            Directory value in view: <b className="text-slate-700">{usd(viewLtv)}</b> · Ledger total <b className="text-slate-700">{usd(counts.ltv)}</b>
          </span>
        </div>

        <div className="mt-4 flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative lg:w-[360px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={searchRef}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search by name, email, user ID, or phone…"
              className={`${T.input} pr-12`}
            />
            <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 border border-slate-200 rounded px-1.5 py-0.5 bg-slate-50">
              ⌘K
            </kbd>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
            <Select
              value={tier}
              onChange={(v) => {
                setTier(v);
                setPage(1);
              }}
            >
              {tierOptions.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </Select>
            <Select
              value={status}
              onChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
            >
              {statusOptions.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </Select>
            <Select
              icon
              value={period}
              onChange={(v) => {
                setPeriod(v);
                setPage(1);
              }}
            >
              {joinedWindows.map((w) => (
                <option key={w.key} value={w.key}>
                  {w.label}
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
              <Select label="Segment" value={segment} onChange={(v) => { setSegment(v); setPage(1); }}>
                <option value="all">Any segment</option>
                {SEGMENT_POOL.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
              <input
                value={ltvFloor}
                onChange={(e) => {
                  setLtvFloor(e.target.value.replace(/[^0-9]/g, ''));
                  setPage(1);
                }}
                placeholder="Min lifetime value (USD)"
                className={`${T.input} pl-3`}
              />
              <Toggle label="Verified emails only" on={verifiedOnly} onChange={() => { setVerifiedOnly((o) => !o); setPage(1); }} />
              <Toggle label="No orders placed" hint="Accounts that never converted" on={noOrders} onChange={() => { setNoOrders((o) => !o); setPage(1); }} />
              {extraCount > 0 && (
                <button
                  onClick={() => {
                    setSegment('all');
                    setLtvFloor('');
                    setVerifiedOnly(false);
                    setNoOrders(false);
                    setPage(1);
                  }}
                  className="text-[11px] font-bold text-slate-500 hover:text-[#094777] cursor-pointer"
                >
                  Clear extra filters
                </button>
              )}
            </Popover>
            <button onClick={reset} className={T.ghostBtn}>
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------------ directory table (one page of rows) */}
      <div className={T.card}>
        <div className={T.scroll}>
          <table className={`${T.table} min-w-[1080px]`}>
            <thead className={T.thead}>
              <tr className={T.headRow}>
                {/* Page select unions this page's ids into the prior selection without duplicating them. */}
                <th className={T.thLead}>
                  <CheckRow
                    on={allOnPage}
                    title={allOnPage ? 'Deselect this page' : 'Select this page'}
                    onClick={() => setSelected((prev) => (allOnPage ? prev.filter((id) => !rows.some((r) => r.id === id)) : [...new Set([...prev, ...rows.map((r) => r.id)])]))}
                  />
                </th>
                <th className={T.th}>Customer &amp; Contact</th>
                <th className={T.th}>Lifecycle Status</th>
                <th className={T.th}>Orders &amp; Lifetime Spend (LTV)</th>
                <th className={T.th}>Acquisition Date</th>
                <th className={T.thTrail}>Row Actions</th>
              </tr>
            </thead>
            <tbody className={T.tbody}>
              {rows.map((u) => {
                // Chip and dot copy are looked up per row from the lifecycle table in usersData.
                const meta = LIFECYCLE_META[u.status];
                const on = selected.includes(u.id);
                const suspended = u.status === 'suspended';
                return (
                  <tr key={u.id} className={`${T.row} ${on ? T.rowOn : ''}`}>
                    <td className={T.tdLead}>
                      <CheckRow on={on} onClick={() => toggle(u.id)} />
                    </td>
                    <td className={T.td}>
                      <span className="flex items-start gap-2.5">
                        {/* The disc is a second way into the account, matching the name link beside it. */}
                        <Avatar
                          src={photoOf(u)}
                          initials={initialsOf(u.name)}
                          tone={toneFor(u.id)}
                          box="w-8 h-8 text-[10px]"
                          name={u.name}
                          onClick={() => {
                            setActiveId(u.id);
                            setView('detail');
                          }}
                          title={`Open the profile for ${u.name}`}
                        />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5">
                            <button onClick={() => { setActiveId(u.id); setView('detail'); }} className="text-xs font-bold text-slate-900 hover:underline cursor-pointer truncate max-w-[170px]">
                              {u.name}
                            </button>
                            {u.verified && <BadgeCheck className="w-3.5 h-3.5 text-[#094777] shrink-0" />}
                          </span>
                          <span className="block text-[10px] text-slate-500 truncate max-w-[210px]">{u.email}</span>
                          <span className="block text-[10px] text-slate-400 font-mono">{u.phone}</span>
                        </span>
                      </span>
                    </td>
                    <td className={T.td}>
                      <Chip chip={meta.chip} dot={meta.dot}>
                        {meta.short}
                      </Chip>
                      {/* Premium rows print a tier tag; B2B on a standard account shows a bare B2B label. */}
                      {(u.tier !== 'standard' || u.b2b) && (
                        <span className="block text-[9px] font-extrabold uppercase tracking-wider text-slate-400 mt-1.5">
                          {u.tier === 'standard' ? 'B2B' : `${u.b2b ? 'B2B · ' : ''}${u.tier === 'vip2' ? 'VIP Tier 2' : 'VIP Tier 1'}`}
                        </span>
                      )}
                    </td>
                    <td className={T.td}>
                      <p className="text-xs font-extrabold text-slate-900 whitespace-nowrap">
                        {usd(u.ltv)} <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">LTV</span>
                      </p>
                      <p className="text-[10px] text-slate-500 mt-0.5 whitespace-nowrap">
                        {fmtInt(u.orders)} {u.orders === 1 ? 'order' : 'orders'} placed
                      </p>
                    </td>
                    <td className={T.td}>
                      <p className="text-[11px] font-semibold text-slate-700 whitespace-nowrap">{joinedLabel(u.joinedTs)}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5 whitespace-nowrap">{lastOrderLabel(u.lastOrderMons)}</p>
                    </td>
                    <td className={T.tdTrail}>
                      <span className="inline-flex items-center gap-1">
                        <button
                          onClick={() => {
                            setActiveId(u.id);
                            setView('detail');
                          }}
                          title={`Edit ${u.name}`}
                          className="w-8 h-8 rounded-lg text-slate-400 hover:text-[#094777] hover:bg-[#094777]/5 flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {/* Suspend/reactivate flips the row between its two lifecycle states in place. */}
                        <button
                          onClick={() => {
                            patch(u.id, { status: suspended ? 'active' : 'suspended' });
                            showToast(suspended ? `${u.name} reactivated · checkout unlocked.` : `${u.name} suspended · sessions terminated.`);
                          }}
                          title={suspended ? `Reactivate ${u.name}` : `Suspend ${u.name}`}
                          className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${suspended ? 'text-emerald-600 hover:bg-emerald-50' : 'text-slate-400 hover:text-amber-600 hover:bg-amber-50'}`}
                        >
                          {suspended ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          onClick={() => setConfirm(u)}
                          title={`Delete ${u.name}`}
                          className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && <EmptyRow colSpan={6} title="No accounts match the current filters." hint="Clear the search, widen the acquisition window, or reset every filter." onReset={reset} />}
            </tbody>
          </table>
        </div>
        <div className={T.foot}>
          <span className={T.footText}>
            {filtered.length === 0
              ? 'No customers to display'
              : `Showing ${fmtInt((safePage - 1) * perPage + 1)} to ${fmtInt(Math.min(safePage * perPage, filtered.length))} of ${fmtInt(filtered.length)} customers`}
            <span className="inline-flex items-center gap-1.5 ml-3">
              <span className="text-slate-300">·</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Directory sync ok
            </span>
          </span>
          <div className="flex flex-wrap items-center gap-3">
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
              Premium accounts: <b className="text-slate-800">{fmtInt(counts.vip)}</b>
            </span>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------------ bulk selection bar */}
      {selected.length > 0 && (
        <BulkBar>
          {fmtInt(selected.length)} {selected.length === 1 ? 'account' : 'accounts'} selected
          <BulkButton onClick={() => patchMany(selected, (u) => ({ ...u, verified: true }), 'Verification reminders sent')}>
            <Mail className="w-3 h-3 inline mr-1" />
            Send Verification Email
          </BulkButton>
          {/* Granting VIP only upgrades standard accounts; existing VIP tiers stay untouched. */}
          <BulkButton onClick={() => patchMany(selected, (u) => ({ ...u, tier: u.tier === 'standard' ? 'vip1' : u.tier }), 'Promoted to VIP Tier 1')}>
            <Star className="w-3 h-3 inline mr-1" />
            Grant VIP Tier 1
          </BulkButton>
          <BulkButton onClick={() => patchMany(selected, (u) => ({ ...u, status: 'suspended' }), 'Accounts suspended')}>
            <Ban className="w-3 h-3 inline mr-1" />
            Suspend
          </BulkButton>
          <BulkButton onClick={() => patchMany(selected, (u) => ({ ...u, status: 'active', verified: true }), 'Accounts reactivated')}>
            <ShieldCheck className="w-3 h-3 inline mr-1" />
            Activate
          </BulkButton>
          <BulkButton onClick={() => exportRows(users.filter((u) => selected.includes(u.id)), 'csv', 'aethos-selected-accounts')}>
            <Download className="w-3 h-3 inline mr-1" />
            Export CSV
          </BulkButton>
          <button onClick={() => setSelected([])} className="text-white/70 hover:text-white cursor-pointer flex items-center gap-1">
            <X className="w-3 h-3" />
            Clear
          </button>
        </BulkBar>
      )}

      {/* ------------------------------------------------------------------ delete confirmation modal */}
      {confirm && (
        <Modal title={`Delete ${confirm.name}`} sub="Removing a directory record detaches it from every order, cart and ledger reference in the console." onClose={() => setConfirm(null)} width="max-w-lg">
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3.5 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <p className="text-[11px] text-rose-800 leading-relaxed">
              {confirm.id} · {confirm.email} holds {fmtInt(confirm.orders)} order{confirm.orders === 1 ? '' : 's'} worth {usd(confirm.ltv)}. Prefer a reversible route? Suspend the account instead.
            </p>
          </div>
          {/* "Suspend Instead" is the reversible path the warning banner nudges toward. */}
          <ModalFoot note="Compliance retention keeps an anonymized ledger row.">
            <CancelButton onClick={() => setConfirm(null)} />
            <button
              onClick={() => {
                patch(confirm.id, { status: 'suspended' });
                setConfirm(null);
                showToast(`${confirm.name} suspended instead · sessions terminated, record kept.`);
              }}
              className={T.outlineBtn}
            >
              Suspend Instead
            </button>
            <button
              onClick={() => {
                const name = confirm.name;
                setUsers((list) => list.filter((u) => u.id !== confirm.id));
                setSelected((prev) => prev.filter((x) => x !== confirm.id));
                setConfirm(null);
                showToast(`${name} deleted · record scrubbed from the directory.`);
              }}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer transition-colors"
            >
              Delete Account
            </button>
          </ModalFoot>
        </Modal>
      )}

      {/* ------------------------------------------------------------------ export scopes modal */}
      {exportOpen && (
        <Modal title="Export User Directory" sub="Download account records, tier entitlements and lifetime value rollups." onClose={() => setExportOpen(false)} width="max-w-xl">
          <div className="space-y-2.5">
            {/* Four export scopes built from live filter/page/selection state; empty scopes render disabled. */}
            {[
              { label: 'Current filters', hint: `${fmtInt(filtered.length)} accounts`, list: filtered },
              { label: 'This page', hint: `${fmtInt(rows.length)} accounts`, list: rows },
              { label: 'Selected rows', hint: `${fmtInt(selected.length)} accounts`, list: users.filter((u) => selected.includes(u.id)) },
              { label: 'Entire directory', hint: `${fmtInt(users.length)} accounts`, list: users },
            ].map((scope) => (
              <button
                key={scope.label}
                disabled={scope.list.length === 0}
                onClick={() => {
                  exportRows(scope.list, 'csv', 'aethos-user-directory');
                  setExportOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 text-left px-4 py-3 rounded-xl border cursor-pointer ${
                  scope.list.length === 0
                    ? 'border-slate-200 opacity-50 cursor-not-allowed'
                    : 'border-slate-200 hover:border-[#094777]/40 hover:bg-[#094777]/[0.04]'
                }`}
              >
                <span>
                  <span className="block text-xs font-bold text-slate-900">{scope.label}</span>
                  <span className="block text-[10px] text-slate-500 mt-0.5">{scope.hint}</span>
                </span>
                <Download className="w-3.5 h-3.5 text-slate-400" />
              </button>
            ))}
          </div>
          <ModalFoot note="JSON keeps segment arrays and address blocks intact.">
            <button
              onClick={() => {
                exportRows(filtered, 'json', 'aethos-user-directory');
                setExportOpen(false);
              }}
              className={T.outlineBtn}
            >
              <Download className="w-3.5 h-3.5" />
              Export {fmtInt(filtered.length)} as JSON
            </button>
          </ModalFoot>
        </Modal>
      )}
    </div>
  );
}
