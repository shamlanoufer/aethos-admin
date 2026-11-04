// Roles & Permissions directory of the Aethos admin console, rendered by the Dashboard shell when the
// SYSTEM > 'Roles & Permissions' nav item is active. Shows the four fleet KPI tiles, a search plus
// Role/Store/Status filter bar, and a paginated table of internal staff accounts with per-row action
// menus. 'Edit' opens the in-place credential/employment/privilege modal (EditStaffModal below); the
// photo column falls back to a navy monogram until an operator uploads one there. 'Create New User'
// swaps the whole screen for RoleCreate.tsx. The roster is the seeded initialStaff() array from
// rolesData.ts held in local state - there is no backend and every write is mocked.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  KeyRound,
  MoreVertical,
  Pencil,
  Search,
  ShieldCheck,
  ShieldOff,
  UserPlus,
  UserX,
} from 'lucide-react';
import {
  AvatarPicker,
  CancelButton,
  Chip,
  EmptyRow,
  FormField,
  FormSection,
  Kpi,
  Modal,
  ModalFoot,
  PageHeader,
  Pager,
  PerPage,
  Select,
  T,
  Toggle,
  fmtInt,
} from './ui';
import {
  JOB_ROLES,
  PERMISSIONS,
  ROSTER_SIZE,
  STORES,
  STORE_OPTIONS,
  STATUS_KEYS,
  STATUS_META,
  Staff,
  StaffStatus,
  TIERS,
  UNASSIGNED,
  coverageDelta,
  coveragePct,
  initialsOf,
  nextBadge,
  nextStaffId,
  phoneOk,
  tierCounts,
  tierOf,
  SHIFTS_FULFILLED,
  SHIFTS_TOTAL,
  staffStamp,
  initialStaff,
  statusCounts,
  storesInUse,
} from './rolesData';
import RoleCreate from './RoleCreate';

// ------------------------------------------------------------------ props and export helpers

/** Only the shell toast sink: this screen owns its whole roster and links to no other domain. */
interface Props {
  showToast: (msg: string) => void;
}

/** Columns written by the CSV/JSON export, mirroring the table's own reading order. */
const EXPORT_COLUMNS: { key: keyof Staff | 'tier' | 'lastActiveLabel'; label: string }[] = [
  { key: 'id', label: 'Staff ID' },
  { key: 'name', label: 'Full Legal Name' },
  { key: 'username', label: 'Username' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'badge', label: 'Badge ID' },
  { key: 'role', label: 'Job Role' },
  { key: 'tier', label: 'Clearance Tier' },
  { key: 'store', label: 'Assigned Store' },
  { key: 'status', label: 'Status' },
  { key: 'lastActiveLabel', label: 'Last Active' },
];

const cellOf = (s: Staff, key: (typeof EXPORT_COLUMNS)[number]['key']) =>
  key === 'tier' ? tierOf(s.tier).name : key === 'lastActiveLabel' ? staffStamp(s.lastActive) : String(s[key]);

// ------------------------------------------------------------------ list screen

export default function Roles({ showToast }: Props) {
  const [staff, setStaff] = useState<Staff[]>(() => initialStaff());
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState('');
  const [role, setRole] = useState('all');
  const [store, setStore] = useState('all');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(7);
  const [edit, setEdit] = useState<Staff | null>(null);
  const [confirm, setConfirm] = useState<Staff | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  // Open row menu: the record id plus the click point, so the panel can be painted in fixed coordinates.
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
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

  // The row menu is painted in viewport coordinates, so any scroll or resize detaches it - close instead.
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [menu]);

  // ------------------------------------------------------------------ derived counts and filtering

  // KPI rollups computed over the whole roster, independent of the active filters.
  const counts = useMemo(() => {
    const byTier = tierCounts(staff);
    return {
      roster: staff.length,
      byTier,
      unassigned: staff.filter((s) => s.store === UNASSIGNED).length,
      byStatus: statusCounts(staff),
      pct: coveragePct(),
      delta: coverageDelta(),
    };
  }, [staff]);

  // AND-chain of the three bar filters plus free text; each unset filter degrades to a pass-through.
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return staff.filter((s) => {
      if (role !== 'all' && s.role !== role) return false;
      if (store !== 'all' && s.store !== store) return false;
      if (status !== 'all' && s.status !== status) return false;
      if (needle) {
        const hay = `${s.id} ${s.name} ${s.email} ${s.username} ${s.phone} ${s.badge} ${s.role} ${s.store}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [staff, q, role, store, status]);

  // Pagination runs over the filtered view; safePage clamps a stale page number back into range.
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, pages);
  const rows = filtered.slice((safePage - 1) * perPage, safePage * perPage);

  // Filter choices are built from rows that exist, so no option can lead to an empty table.
  const roleChoices = useMemo(() => JOB_ROLES.filter((r) => staff.some((s) => s.role === r)), [staff]);
  const storeChoices = useMemo(() => storesInUse(staff), [staff]);

  const reset = () => {
    setQ('');
    setRole('all');
    setStore('all');
    setStatus('all');
    setPage(1);
  };

  // ------------------------------------------------------------------ row writers and export helpers

  // Single-row update: shallow-merge the patch onto the matching roster record.
  const patch = (id: string, next: Partial<Staff>) => setStaff((list) => list.map((s) => (s.id === id ? { ...s, ...next } : s)));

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

  // Serialises the given rows through EXPORT_COLUMNS as JSON or CSV, then hands off to download().
  const exportRows = (list: Staff[], format: 'csv' | 'json', name: string) => {
    if (list.length === 0) {
      showToast('Nothing to export · the current selection is empty.');
      return;
    }
    if (format === 'json') {
      download(JSON.stringify(list.map((s) => Object.fromEntries(EXPORT_COLUMNS.map((c) => [c.label, cellOf(s, c.key)]))), null, 2), `${name}.json`, 'application/json');
    } else {
      // CSV quoting: wrap every cell and double any embedded quote.
      const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
      const head = EXPORT_COLUMNS.map((c) => esc(c.label)).join(',');
      download([head, ...list.map((s) => EXPORT_COLUMNS.map((c) => esc(cellOf(s, c.key))).join(','))].join('\n'), `${name}.csv`, 'text/csv;charset=utf-8');
    }
    showToast(`Exported ${fmtInt(list.length)} ${list.length === 1 ? 'roster record' : 'roster records'} as ${format.toUpperCase()}.`);
  };

  // ------------------------------------------------------------------ create page swap

  // The invite flow is a full-screen swap, not a modal, so the list keeps its filters while it is open.
  if (creating) {
    return (
      <RoleCreate
        showToast={showToast}
        onCancel={() => setCreating(false)}
        isDuplicate={(email) => staff.some((s) => s.email.toLowerCase() === email.toLowerCase())}
        nextId={nextStaffId(staff)}
        nextBadge={nextBadge(staff)}
        onCreate={(s) => {
          setStaff((list) => [s, ...list]);
          setCreating(false);
          setPage(1);
          showToast(`${s.name} invited · ${s.id} added to the roster.`);
        }}
      />
    );
  }

  // ------------------------------------------------------------------ list screen rendering

  return (
    <div className="space-y-6 pb-10">
      {/* ------------------------------------------------------------------ page header */}
      <PageHeader
        title="Roles & Permissions"
        sub="Manage global carrier integrations, dispatch zones, fulfillment rules, and delivery tracking."
        actions={
          <button onClick={() => setCreating(true)} className={T.solidBtn}>
            <UserPlus className="w-3.5 h-3.5" />
            Create New User
          </button>
        }
      />

      {/* ------------------------------------------------------------------ KPI tiles (whole-roster rollups) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Kpi label="Total Active Fleet Staff" value={fmtInt(counts.roster)} sub={`Across ${STORES.length} global retail locations`} />
        <Kpi
          label="Role Allocation"
          value={`${TIERS.length} Tiers`}
          segments={counts.byTier.map((t) => ({ bar: t.tier.bar, pct: Math.max(4, Math.round((t.n / Math.max(1, counts.roster)) * 100)), name: t.tier.name }))}
        />
        <Kpi
          label="Unassigned Roster"
          value={String(counts.unassigned).padStart(2, '0')}
          sub="Awaiting store or transfer deployment"
          dot={counts.unassigned ? 'bg-amber-500' : 'bg-emerald-500'}
        />
        <Kpi
          label="Weekly Shift Coverage"
          value={`${counts.pct}%`}
          trend={{ dir: 'up', text: `+${counts.delta}%` }}
          sub="vs target"
          foot={`${fmtInt(SHIFTS_FULFILLED)} of ${fmtInt(SHIFTS_TOTAL)} store shifts fulfilled`}
        />
      </div>

      {/* ------------------------------------------------------------------ search and filter bar */}
      <div className={T.pad}>
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative lg:flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={searchRef}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search employee name, role, email, or assigned store…"
              className={`${T.input} pr-12`}
            />
            <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 border border-slate-200 rounded px-1.5 py-0.5 bg-slate-50">
              ⌘K
            </kbd>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
            <Select
              label="Role"
              value={role}
              onChange={(v) => {
                setRole(v);
                setPage(1);
              }}
            >
              <option value="all">All Roles</option>
              {roleChoices.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Select>
            <Select
              label="Store"
              value={store}
              onChange={(v) => {
                setStore(v);
                setPage(1);
              }}
            >
              <option value="all">All Stores ({STORES.length})</option>
              {storeChoices.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
            <Select
              label="Status"
              value={status}
              onChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
            >
              <option value="all">All ({fmtInt(counts.roster)})</option>
              {STATUS_KEYS.map((k) => (
                <option key={k} value={k}>
                  {STATUS_META[k].label} ({fmtInt(counts.byStatus[k])})
                </option>
              ))}
            </Select>
            <button onClick={() => setExportOpen(true)} title="Export roster" className={`${T.ghostBtn} px-2.5`}>
              <Download className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        {(q || role !== 'all' || store !== 'all' || status !== 'all') && (
          <button onClick={reset} className="mt-3 text-[11px] font-bold text-slate-500 hover:text-[#094777] cursor-pointer">
            Reset filters · showing {fmtInt(filtered.length)} of {fmtInt(counts.roster)}
          </button>
        )}
      </div>

      {/* ------------------------------------------------------------------ roster table (one page of rows) */}
      <div className={T.card}>
        <div className={T.scroll}>
          <table className={`${T.table} min-w-[1000px]`}>
            <thead className={T.thead}>
              <tr className={T.headRow}>
                <th className={T.thLead}>Employee</th>
                <th className={T.th}>Role Tier</th>
                <th className={T.th}>Contact &amp; Telephony</th>
                <th className={T.th}>Status</th>
                <th className={T.thTrail}>Assignment Actions</th>
              </tr>
            </thead>
            <tbody className={T.tbody}>
              {rows.map((s) => {
                const meta = STATUS_META[s.status];
                const tier = tierOf(s.tier);
                const inactive = s.status === 'inactive';
                return (
                  <tr key={s.id} className={T.row}>
                    <td className={T.tdLead}>
                      <span className="flex items-center gap-3">
                        {/* Uploaded photo when the operator has one; the navy monogram circle is the fallback for every tier. */}
                        {s.avatar ? (
                          <img src={s.avatar} alt={`${s.name} profile photo`} className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0" />
                        ) : (
                          <span className="w-10 h-10 rounded-full bg-[#094777] text-white text-[11px] font-bold flex items-center justify-center shrink-0">{initialsOf(s.name)}</span>
                        )}
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5">
                            <button onClick={() => setEdit(s)} className="text-xs font-bold text-slate-900 hover:underline cursor-pointer truncate max-w-[170px]">
                              {s.name}
                            </button>
                            {s.verified && <span className="w-1.5 h-1.5 rounded-full bg-[#094777] shrink-0" title="Email verified" />}
                          </span>
                          <span className="block text-[10px] text-slate-500 truncate max-w-[200px]">{s.email}</span>
                        </span>
                      </span>
                    </td>
                    <td className={T.td}>
                      <p className="text-[11px] font-bold text-slate-800 leading-snug max-w-[120px]">{s.role}</p>
                      <span className={`inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-wider ${tier.chip}`}>
                        <span className={`w-1 h-1 rounded-full ${tier.dot}`} />
                        {tier.short}
                      </span>
                    </td>
                    <td className={T.td}>
                      <p className="text-[11px] font-semibold text-slate-700 whitespace-nowrap">{s.phone}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5 whitespace-nowrap">
                        Badge ID: <span className="font-mono">#{s.badge}</span>
                      </p>
                    </td>
                    <td className={T.td}>
                      <Chip chip={meta.chip} dot={meta.dot}>
                        {meta.label}
                      </Chip>
                      {/* Assigned location sits under the chip so the Store filter and the unassigned tile stay legible. */}
                      <p className={`text-[10px] mt-1.5 whitespace-nowrap ${s.store === UNASSIGNED ? 'font-bold text-amber-600' : 'text-slate-400'}`}>{s.store}</p>
                    </td>
                    <td className={T.tdTrail}>
                      <span className="inline-flex items-center gap-1.5">
                        <button onClick={() => setEdit(s)} title={`Edit ${s.name}`} className={T.ghostBtn}>
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        {/* The kebab opens a fixed-position menu; see the menu render at the bottom of this block. */}
                        <button
                          onClick={(e) => {
                            const r = e.currentTarget.getBoundingClientRect();
                            setMenu(menu?.id === s.id ? null : { id: s.id, x: r.right, y: r.bottom });
                          }}
                          title={`More actions for ${s.name}`}
                          className="w-8 h-8 rounded-lg text-slate-400 hover:text-[#094777] hover:bg-[#094777]/5 flex items-center justify-center cursor-pointer"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                      </span>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && <EmptyRow colSpan={5} title="No roster records match the current filters." hint="Clear the search, pick another store, or reset every filter." onReset={reset} />}
            </tbody>
          </table>
        </div>
        <div className={T.foot}>
          <span className={T.footText}>
            {filtered.length === 0
              ? 'No employees to display'
              : `Showing ${fmtInt((safePage - 1) * perPage + 1)} - ${fmtInt(Math.min(safePage * perPage, filtered.length))} of ${fmtInt(filtered.length)} employees`}
            <span className="inline-flex items-center gap-1.5 ml-3">
              <span className="text-slate-300">·</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Roster sync ok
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
            <Pager page={safePage} pages={pages} onChange={setPage} variant="chevrons" />
            <span className="text-[11px] text-slate-500">
              Roster target: <b className="text-slate-800">{fmtInt(ROSTER_SIZE)}</b>
            </span>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------------ row action menu (fixed so the scrolling table cannot clip it) */}
      {menu &&
        (() => {
          const s = staff.find((x) => x.id === menu.id);
          if (!s) return null;
          const off = s.status === 'inactive';
          // Each item closes the menu first, then performs its mocked write or opens the matching dialog.
          const run = (fn: () => void) => () => {
            setMenu(null);
            fn();
          };
          const item = (icon: React.ReactNode, label: string, onClick: () => void, tone?: 'rose') => (
            <button
              onClick={run(onClick)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-[11px] font-semibold cursor-pointer ${
                tone === 'rose' ? 'text-rose-600 hover:bg-rose-50' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className="shrink-0 text-slate-400">{icon}</span>
              {label}
            </button>
          );
          return (
            <div className="fixed inset-0 z-40" onClick={() => setMenu(null)}>
              {/* Anchor the panel to the click point, then clamp it inside the viewport on both axes. */}
              <div
                className="absolute w-60 bg-white border border-slate-200 rounded-xl shadow-lg p-1.5 space-y-0.5"
                style={{
                  top: Math.max(12, Math.min(menu.y + 6, window.innerHeight - 268)),
                  left: Math.max(12, Math.min(menu.x - 240, window.innerWidth - 252)),
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <p className="px-3 pt-1.5 pb-2 text-[10px] text-slate-400">
                  <span className="block font-bold text-slate-700 text-[11px]">{s.name}</span>
                  <span className="font-mono">{s.id}</span> · last active {staffStamp(s.lastActive)}
                </p>
                {item(<Pencil className="w-3.5 h-3.5" />, 'Edit role & permissions', () => setEdit(s))}
                {item(<KeyRound className="w-3.5 h-3.5" />, 'Send password reset', () => showToast(`Password reset link queued · ${s.email}.`))}
                {item(
                  s.mfa ? <ShieldOff className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />,
                  s.mfa ? 'Revoke MFA enrolment' : 'Send MFA invitation',
                  () => {
                    patch(s.id, { mfa: !s.mfa });
                    showToast(s.mfa ? `${s.name} must re-enrol MFA at next sign-in.` : `MFA invitation sent · ${s.email}.`);
                  }
                )}
                {item(
                  off ? <ShieldCheck className="w-3.5 h-3.5" /> : <UserX className="w-3.5 h-3.5" />,
                  off ? 'Reactivate console access' : 'Deactivate console access',
                  () => {
                    patch(s.id, { status: off ? 'active' : 'inactive' });
                    showToast(off ? `${s.name} reactivated · console access restored.` : `${s.name} deactivated · sessions terminated.`);
                  }
                )}
                <div className="pt-1 mt-1 border-t border-slate-100">
                  {item(<UserX className="w-3.5 h-3.5" />, 'Remove from roster', () => setConfirm(s), 'rose')}
                </div>
              </div>
            </div>
          );
        })()}

      {/* ------------------------------------------------------------------ edit modal */}
      {edit && (
        <EditStaffModal
          key={edit.id}
          staff={edit}
          roster={staff}
          showToast={showToast}
          onCancel={() => setEdit(null)}
          onSave={(next, passwordChanged) => {
            patch(edit.id, next);
            setEdit(null);
            showToast(
              passwordChanged
                ? `${next.name ?? edit.name} updated · credential rotated.`
                : `${next.name ?? edit.name} updated · ${tierOf(next.tier ?? edit.tier).name} clearance saved.`
            );
          }}
        />
      )}

      {/* ------------------------------------------------------------------ roster removal confirmation */}
      {confirm && (
        <Modal title={`Remove ${confirm.name} from roster`} sub="Deleting a roster record revokes console access and detaches the badge from the fleet ledger." onClose={() => setConfirm(null)} width="max-w-lg">
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3.5 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <p className="text-[11px] text-rose-800 leading-relaxed">
              {confirm.id} · {confirm.email} holds {tierOf(confirm.tier).name} clearance with {fmtInt(confirm.permissions.length)} of {fmtInt(PERMISSIONS.length)} privileges. Deactivating access is reversible and keeps the badge history.
            </p>
          </div>
          <ModalFoot note={`Last active ${staffStamp(confirm.lastActive)} · badge #${confirm.badge}`}>
            <CancelButton onClick={() => setConfirm(null)} />
            <button
              onClick={() => {
                patch(confirm.id, { status: 'inactive' });
                const name = confirm.name;
                setConfirm(null);
                showToast(`${name} deactivated instead · badge history kept.`);
              }}
              className={T.outlineBtn}
            >
              Deactivate Instead
            </button>
            <button
              onClick={() => {
                const name = confirm.name;
                setStaff((list) => list.filter((s) => s.id !== confirm.id));
                setConfirm(null);
                showToast(`${name} removed · record deleted from the roster.`);
              }}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer transition-colors"
            >
              Remove From Roster
            </button>
          </ModalFoot>
        </Modal>
      )}

      {/* ------------------------------------------------------------------ export scopes modal */}
      {exportOpen && (
        <Modal title="Export Staff Roster" sub="Download clearance tiers, privilege grants and store assignments for audit or HR hand-off." onClose={() => setExportOpen(false)} width="max-w-xl">
          <div className="space-y-2.5">
            {[
              { label: 'Current filters', hint: `${fmtInt(filtered.length)} employees`, list: filtered },
              { label: 'This page', hint: `${fmtInt(rows.length)} employees`, list: rows },
              { label: 'Entire roster', hint: `${fmtInt(staff.length)} employees`, list: staff },
            ].map((scope) => (
              <button
                key={scope.label}
                disabled={scope.list.length === 0}
                onClick={() => {
                  exportRows(scope.list, 'csv', 'aethos-staff-roster');
                  setExportOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 text-left px-4 py-3 rounded-xl border ${
                  scope.list.length === 0
                    ? 'border-slate-200 opacity-50 cursor-not-allowed'
                    : 'border-slate-200 hover:border-[#094777]/40 hover:bg-[#094777]/[0.04] cursor-pointer'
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
          <ModalFoot note="JSON keeps the privilege key array intact for tooling imports.">
            <button
              onClick={() => {
                exportRows(filtered, 'json', 'aethos-staff-roster');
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

// ------------------------------------------------------------------ edit modal

/**
 * 'Edit User Role &amp; Permissions' dialog from the mock: credentials, the employment record (photo,
 * job role, telephony, badge, store), clearance tier, status and the privilege panel. Hydrates from the
 * clicked row and saves back through onSave; the password field is deliberately blank-on-open because a
 * real console never echoes a stored credential back.
 */
function EditStaffModal({
  staff: s,
  roster,
  showToast,
  onCancel,
  onSave,
}: {
  staff: Staff;
  roster: Staff[];
  showToast: (m: string) => void;
  onCancel: () => void;
  onSave: (patch: Partial<Staff>, passwordChanged: boolean) => void;
}) {
  const [name, setName] = useState(s.name);
  const [email, setEmail] = useState(s.email);
  const [username, setUsername] = useState(s.username);
  const [password, setPassword] = useState('');
  const [avatar, setAvatar] = useState(s.avatar);
  const [job, setJob] = useState(s.role);
  const [phone, setPhone] = useState(s.phone);
  const [badge, setBadge] = useState(s.badge);
  const [store, setStore] = useState(s.store);
  const [tier, setTier] = useState(s.tier);
  const [status, setStatus] = useState<StaffStatus>(s.status);
  const [permissions, setPermissions] = useState<string[]>(s.permissions);

  const ceiling = tierOf(tier).ceiling;
  // Required-field and uniqueness checks run on submit; the same email already on this row is fine.
  const emailTaken = roster.some((r) => r.id !== s.id && r.email.toLowerCase() === email.trim().toLowerCase());
  const errors = {
    name: !name.trim() ? 'Full legal name is required.' : '',
    email: !email.trim() ? 'Email address is required.' : emailTaken ? 'Another roster record already uses this email.' : '',
    username: !username.trim() ? 'Username is required.' : '',
    phone: !phone.trim() ? 'Phone number is required.' : !phoneOk(phone.trim()) ? 'Enter at least 7 digits, e.g. +1 (212) 555-0193.' : '',
    badge: !badge.trim() ? 'Badge ID is required.' : '',
  };
  const valid = !errors.name && !errors.email && !errors.username && !errors.phone && !errors.badge;
  // Save is dead until the record is clean, so the first unmet rule rides on the button as its reason.
  const blocker = errors.name || errors.email || errors.username || errors.phone || errors.badge;
  // A rule about text the operator actually typed shows under that field. Rules about empty fields stay on the
  // button instead of lighting up five untouched inputs the moment the modal opens.
  const shown = (msg: string, value: string) => (msg !== '' && value.trim() !== '' ? msg : '');
  // Privileges above the selected tier's ceiling are locked off, so a downgrade cannot keep a stale grant.
  const granted = permissions.filter((k) => ceiling.includes(k));
  const allGranted = granted.length === ceiling.length && ceiling.length > 0;

  const togglePerm = (key: string) => setPermissions((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  const submit = () => {
    if (!valid) return;
    onSave(
      {
        name: name.trim(),
        email: email.trim(),
        username: username.trim(),
        avatar,
        role: job,
        phone: phone.trim(),
        badge: badge.trim(),
        store,
        tier,
        status,
        // Anything outside the new ceiling is dropped rather than silently retained.
        permissions: granted,
      },
      password.trim().length > 0
    );
  };

  return (
    <Modal
      title="Edit User Role & Permissions"
      sub="Update credentials, employment record, clearance tier and account status."
      onClose={onCancel}
      width="max-w-2xl"
    >
      <div className="space-y-4">
        <FormSection title="Account">
          <FormField label="Full Legal Name" required error={shown(errors.name, name)}>
            <input value={name} onChange={(e) => setName(e.target.value)} className={`${T.input} pl-3`} placeholder="e.g. Alexander Vance" />
          </FormField>
          <FormField label="Email Address" required error={shown(errors.email, email)}>
            <input value={email} onChange={(e) => setEmail(e.target.value)} className={`${T.input} pl-3`} placeholder="name@aethos.retail" />
          </FormField>
          <FormField label="Username" required error={shown(errors.username, username)}>
            <input value={username} onChange={(e) => setUsername(e.target.value)} className={`${T.input} pl-3`} />
          </FormField>
          <FormField label="Password (leave blank to keep)">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`${T.input} pl-3 bg-slate-50`}
              placeholder="••••••••"
              autoComplete="new-password"
            />
          </FormField>
        </FormSection>

        <FormSection title="Employment">
          {/* Not a FormField: a <label> would forward every click to the picker's hidden file input. */}
          <div className="sm:col-span-2 flex items-center gap-4">
            <span className="text-[11px] font-bold text-slate-700 w-[84px] shrink-0">Profile Photo</span>
            <AvatarPicker src={avatar} initials={initialsOf(name)} name={name} onChange={setAvatar} showToast={showToast} />
          </div>
          <FormField label="Job Role">
            <select value={job} onChange={(e) => setJob(e.target.value)} className={T.select}>
              {/* A title outside the pick list stays selectable, so the select never silently rewrites it. */}
              {!JOB_ROLES.includes(job) && <option value={job}>{job}</option>}
              {JOB_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Phone Number" required error={shown(errors.phone, phone)}>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className={`${T.input} pl-3`} placeholder="+1 (212) 555-0193" />
          </FormField>
          <FormField label="Badge ID" required error={shown(errors.badge, badge)}>
            <input value={badge} onChange={(e) => setBadge(e.target.value)} className={`${T.input} pl-3 font-mono`} placeholder="ETH-8820" />
          </FormField>
          <FormField label="Assigned Store" hint={store === UNASSIGNED ? 'Counted in the unassigned roster tile.' : undefined}>
            <select value={store} onChange={(e) => setStore(e.target.value)} className={T.select}>
              {/* A depot bucket outside the pick list is kept as an option so the current value still renders. */}
              {!STORE_OPTIONS.includes(store) && <option value={store}>{store}</option>}
              {STORE_OPTIONS.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </FormField>
        </FormSection>

        <FormSection title="Access control">
          <FormField label="System Clearance Role" hint={`Ceiling: ${tierOf(tier).ceiling.length} of ${PERMISSIONS.length} privileges`}>
            <select value={tier} onChange={(e) => setTier(e.target.value as Staff['tier'])} className={T.select}>
              {TIERS.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Status">
            <select value={status} onChange={(e) => setStatus(e.target.value as StaffStatus)} className={T.select}>
              {STATUS_KEYS.map((k) => (
                <option key={k} value={k}>
                  {STATUS_META[k].label}
                </option>
              ))}
            </select>
          </FormField>

          {/* ------------------------------------------------------------------ privilege panel */}
          <div className="sm:col-span-2 rounded-xl bg-slate-50 border border-slate-200/70 p-4">
            {/* The grant-all shortcut sits in the header so the panel costs one line less. */}
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className={T.microLabel}>Access Control Privileges</span>
              <span className="flex items-center gap-3">
                {tier !== 'administrator' && (
                  <button onClick={() => setPermissions(ceiling)} className="text-[11px] font-bold text-[#094777] hover:underline cursor-pointer">
                    Grant all {tierOf(tier).short.toLowerCase()}
                  </button>
                )}
                <span className={`text-[10px] font-extrabold uppercase tracking-wider ${allGranted ? 'text-emerald-700' : 'text-slate-400'}`}>
                  {allGranted ? 'All Granted' : `${fmtInt(granted.length)} of ${fmtInt(ceiling.length)}`}
                </span>
              </span>
            </div>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5">
              {PERMISSIONS.map((p) => {
                const locked = !ceiling.includes(p.key);
                return (
                  // Checked state reads `granted`, so a tier downgrade visibly clears the privileges it no longer allows.
                  <Toggle
                    key={p.key}
                    label={p.label}
                    // A privilege outside the tier's ceiling is annotated rather than hidden, so the lock is explicit.
                    hint={locked ? `Above ${tierOf(tier).short} ceiling` : p.hint}
                    on={granted.includes(p.key)}
                    onChange={() => {
                      if (locked) {
                        showToast(`${p.label} is above the ${tierOf(tier).short} ceiling.`);
                        return;
                      }
                      togglePerm(p.key);
                    }}
                  />
                );
              })}
            </div>
          </div>
        </FormSection>
      </div>

      {/* Badge and store are editable now, so the footer reports the immutable identity unless a rule blocks it. */}
      <ModalFoot note={blocker || `${s.id} · last active ${staffStamp(s.lastActive)}`}>
        <CancelButton onClick={onCancel} />
        <button
          onClick={submit}
          disabled={!!blocker}
          title={blocker || 'Write this record to the roster and the audit log'}
          className={`${T.solidBtn} disabled:opacity-50 disabled:cursor-not-allowed`}
        >
          <Check className="w-3.5 h-3.5" />
          Save Updates
        </button>
      </ModalFoot>
    </Modal>
  );
}
