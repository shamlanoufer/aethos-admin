// Curated Packages list screen of the Aethos admin console, rendered by the Dashboard shell (activeNav ===
// 'Packages'). Lists bundled packages in a filterable, paginated table or a storefront card grid, with a KPI row,
// bulk price/status actions and CSV export; opening a row swaps the whole screen for PackageEditor. Data is mocked
// from packagesData.ts via initialPackages() plus local state - there is no backend.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BadgeCheck,
  Copy,
  Download,
  Layers,
  LayoutGrid,
  Package,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
} from 'lucide-react';
import {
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
  fmtInt,
} from './ui';
import {
  CuratedPackage,
  PKG_COLUMNS,
  PKG_CATEGORIES,
  PKG_PILLS,
  PKG_STATUS_META,
  PackageStatus,
  benchmarkTotal,
  bottleneck,
  bundlesLeft,
  capacityPct,
  catalogItem,
  createdLabel,
  customizerLabel,
  initialPackages,
  lkrCompact,
  LKR,
  nextPackageSku,
  pkgTotals,
  readiness,
  savingsPct,
  shelfMargin,
  stockState,
} from './packagesData';
import { PkgThumb } from './PkgThumb';
import PackageCard from './PackageCard';
import PackageEditor from './PackageEditor';

// ------------------------------------------------------------------ run-stock labels and component contract

// The list prints only the top category segment as the short category chip.
const shortCat = (c: string) => c.split(' > ')[0] || 'Uncategorised';

/** A capsule with no limited run authored has not sold out; it simply has no run size yet. */
const runText = (p: CuratedPackage) => (p.capacity === 0 ? 'Run Size Unset' : bundlesLeft(p) === 0 ? 'Sold Out' : `${fmtInt(bundlesLeft(p))} Bundle${bundlesLeft(p) === 1 ? '' : 's'} Left`);
// Colour the run text emerald when the run is healthy and rose when it is not.
const runTone = (p: CuratedPackage) => (p.capacity === 0 ? 'text-slate-400' : stockState(p) === 'healthy' ? 'text-emerald-600' : 'text-rose-600');
// "Scarce" (a set run that is not healthy) drives the low-stock count shown in the footer.
const scarce = (p: CuratedPackage) => p.capacity > 0 && stockState(p) !== 'healthy';
// Compact run text for the grid card footer.
const runShort = (p: CuratedPackage) => (p.capacity === 0 ? 'Run unset' : bundlesLeft(p) === 0 ? 'Sold out' : `${fmtInt(bundlesLeft(p))} left`);

// showToast comes from the Dashboard shell so actions surface in the app-wide toast.
interface Props {
  showToast: (msg: string) => void;
}

// ------------------------------------------------------------------ packages list screen (state, filters, actions)

export default function Packages({ showToast }: Props) {
  // View/screen/search/filter/selection/pagination state; the catalog itself is seeded via initialPackages().
  const [packages, setPackages] = useState<CuratedPackage[]>(() => initialPackages());
  const [view, setView] = useState<'list' | 'grid'>('list');
  const [screen, setScreen] = useState<'list' | 'edit' | 'new'>('list');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [pill, setPill] = useState('all');
  const [cat, setCat] = useState('all');
  const [cust, setCust] = useState('all');
  const [stock, setStock] = useState('any');
  const [selected, setSelected] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(8);
  const [cols, setCols] = useState<string[]>(PKG_COLUMNS.slice(1));
  const [colOpen, setColOpen] = useState(false);
  const [confirm, setConfirm] = useState<CuratedPackage | null>(null);
  const [bulk, setBulk] = useState<'price' | 'status' | null>(null);
  const [bulkPct, setBulkPct] = useState('10');
  const [bulkStatus, setBulkStatus] = useState<PackageStatus>('live');
  const searchRef = useRef<HTMLInputElement>(null);

  // Global hotkey: Cmd/Ctrl+K focuses and selects the search box.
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

  // KPI rollups recomputed only when the package list changes.
  const totals = useMemo(() => pkgTotals(packages), [packages]);

  // Count how many packages each status pill would match, for the pill badges.
  const pillCounts = useMemo(() => {
    const acc: Record<string, number> = {};
    PKG_PILLS.forEach((p) => {
      acc[p.key] = packages.reduce((n, x) => (p.test(x) ? n + 1 : n), 0);
    });
    return acc;
  }, [packages]);

  // ------------------------------------------------------------------ derived rows: search, filters, pagination
  const filtered = useMemo(() => {
    // Case-insensitive free-text needle across name, SKU, category and core SKUs.
    const needle = q.trim().toLowerCase();
    // Resolve the active status pill to its predicate; the default keeps everything.
    const segment = PKG_PILLS.find((p) => p.key === pill)?.test ?? (() => true);
    return packages.filter((p) => {
      // Keep only rows passing the active pill, then each narrowing filter, then the free-text match.
      if (!segment(p)) return false;
      if (cat !== 'all' && shortCat(p.category) !== cat) return false;
      if (cust === 'on' && !(p.customizerOn && p.groups.length)) return false;
      if (cust === 'off' && p.customizerOn && p.groups.length) return false;
      if (stock !== 'any' && stockState(p) !== stock) return false;
      if (!needle) return true;
      return `${p.name} ${p.sku} ${p.category} ${p.core.join(' ')}`.toLowerCase().includes(needle);
    });
  }, [packages, q, pill, cat, cust, stock]);

  // Clamp to the last page, then slice out just the current page's rows for the table/grid.
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, pages);
  const rows = filtered.slice((safePage - 1) * perPage, safePage * perPage);
  // Header checkbox is on only when every row on the current page is already selected.
  const allOnPage = rows.length > 0 && rows.every((r) => selected.includes(r.id));

  // Selected rows and their combined base retail (LKR), shown in the floating bulk bar.
  const chosen = packages.filter((p) => selected.includes(p.id));
  const selectedValue = chosen.reduce((n, p) => n + p.base, 0);

  // A column renders when toggled on; the "Package & SKU" identity column is always shown.
  const show = (key: string) => cols.includes(key) || key === 'Package & SKU';

  // ------------------------------------------------------------------ list mutations and CSV export

  // Clear every filter and return to page one.
  const reset = () => {
    setQ('');
    setPill('all');
    setCat('all');
    setCust('all');
    setStock('any');
    setPage(1);
    showToast('Package filters reset · showing the full curated catalog.');
  };

  const toggle = (id: string) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  // Shallow-merge a field update into the row with the given id.
  const patch = (id: string, next: Partial<CuratedPackage>) => setPackages((list) => list.map((p) => (p.id === id ? { ...p, ...next } : p)));

  const setStatus = (ids: string[], status: PackageStatus) => {
    setPackages((list) => list.map((p) => (ids.includes(p.id) ? { ...p, status } : p)));
  };

  // Trigger a browser download for generated text; backs the CSV export.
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

  // Build a CSV from the columns: a header row then one quoted row per package.
  const exportRows = (list: CuratedPackage[], name: string) => {
    if (list.length === 0) {
      showToast('Nothing to export · the current selection is empty.');
      return;
    }
    // Quote a cell and double any inner quotes (RFC 4180 CSV escaping).
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const cell = (key: string, p: CuratedPackage) => {
      if (key === 'Package & SKU') return `${p.name} (${p.sku})`;
      if (key === 'Base Pricing & Delta') return `${LKR(p.base)} · ${savingsPct(p)}% below ${LKR(benchmarkTotal(p))}`;
      if (key === 'Core Components') return p.core.map((s) => catalogItem(s).name).join(' | ');
      if (key === 'Customizer Rules') return `${customizerLabel(p)} · Max ${p.maxAddOns} Add-Ons`;
      if (key === 'Inventory & Bottleneck') return `${runText(p)} · ${bottleneck(p).name}`;
      if (key === 'Bundle Performance') return `${LKR(p.gmv30)} GMV · ${p.attach}% attach`;
      return PKG_STATUS_META[p.status].label;
    };
    const head = PKG_COLUMNS.map((c) => esc(c)).join(',');
    download([head, ...list.map((p) => PKG_COLUMNS.map((c) => esc(cell(c, p))).join(','))].join('\n'), `${name}.csv`, 'text/csv;charset=utf-8');
    showToast(`Exported ${fmtInt(list.length)} curated package${list.length === 1 ? '' : 's'} as CSV.`);
  };

  const openEdit = (id: string) => {
    setActiveId(id);
    setScreen('edit');
  };

  const backToList = () => {
    setScreen('list');
    setActiveId(null);
  };

  // ------------------------------------------------------------------ editor handoff (edit / create)

  // While a capsule is open the whole list is replaced by PackageEditor.
  if (screen !== 'list') {
    const editing = screen === 'edit' ? packages.find((p) => p.id === activeId) ?? null : null;
    return (
      <PackageEditor
        showToast={showToast}
        pkg={editing}
        onCancel={backToList}
        onSave={(next) => {
          if (editing) {
            setPackages((list) => list.map((p) => (p.id === editing.id ? next : p)));
            backToList();
            showToast(`${next.name} saved · storefront bundle pricing recalculated.`);
          } else {
            // Create path: mint the next SKU so the new capsule never collides with an existing one.
            const sku = nextPackageSku(packages, next.category);
            const issued = { ...next, id: sku, sku };
            setPackages((list) => [issued, ...list]);
            setSelected([]);
            backToList();
            showToast(
              issued.status === 'live'
                ? `${issued.name} published as ${issued.sku} · the capsule is live on the storefront.`
                : `${issued.name} saved to ${issued.sku} as a draft · it stays out of the storefront catalog.`
            );
          }
        }}
        onDelete={(id, name) => {
          setPackages((list) => list.filter((p) => p.id !== id));
          setSelected((prev) => prev.filter((x) => x !== id));
          backToList();
          showToast(`${name} deleted · archived order snapshots keep their line items.`);
        }}
      />
    );
  }

  // Shared pagination footer (page-range text, per-page control and low-stock tally) under both views.
  const footer = (
    <div className={T.foot}>
      <span className={T.footText}>
        {filtered.length === 0
          ? 'No packages to display'
          : `Showing ${fmtInt((safePage - 1) * perPage + 1)} to ${fmtInt(Math.min(safePage * perPage, filtered.length))} of ${fmtInt(filtered.length)} packages`}
        <span className="inline-flex items-center gap-1.5 ml-3">
          <span className="text-slate-300">·</span>
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          Live syncing with storefront
        </span>
      </span>
      <div className="flex flex-wrap items-center gap-3">
        <PerPage
          value={perPage}
          options={[8, 15, 25, 50]}
          onChange={(n) => {
            setPerPage(n);
            setPage(1);
          }}
        />
        <Pager page={safePage} pages={pages} onChange={setPage} />
        <span className="text-[11px] text-slate-500">
          Low stock: <b className="text-slate-800">{fmtInt(packages.filter(scarce).length)}</b>
        </span>
      </div>
    </div>
  );

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Curated Packages"
        sub="Manage multi-item bundled packages, tier customizations, live storefront publication states, and dynamic bundle unit economics."
        actions={
          <>
            <button onClick={() => exportRows(filtered, 'aethos-curated-packages')} className={T.ghostBtn}>
              <Download className="w-3.5 h-3.5" />
              Export Catalog
            </button>
            <button
              onClick={() => {
                setActiveId(null);
                setScreen('new');
              }}
              className={T.solidBtn}
            >
              <Plus className="w-3.5 h-3.5" />
              Create New Package
            </button>
          </>
        }
      />

      {/* KPI summary cards rolled up from the whole catalog */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Kpi
          label="Total Active Packages"
          value={`${fmtInt(totals.live)}`}
          unit="in catalog"
          trend={{ dir: 'up', text: `+${totals.createdMonth} created this month` }}
          sub="Storefront live"
        />
        <Kpi label="Package GMV (30D)" value={lkrCompact(totals.gmv)} sub={`${totals.gmvShare}% of store`} />
        <Kpi
          label="Customization Rate"
          value={`${totals.attach}%`}
          trend={{ dir: 'up', text: '+5.6%' }}
          sub="attach rate · ≥1 upgrade selected"
        />
        <Kpi
          label="Avg. Bundle Margin"
          value={`${totals.margin}%`}
          sub={`Benchmark: >40.0%`}
          bar={{ tone: totals.margin >= 40 ? 'emerald' : 'rose', pct: totals.margin }}
        />
      </div>

      {/* Filter bar: status pills, view toggle, column picker, search and the three narrowing selects */}
      <div className={T.pad}>
        <div className="flex flex-wrap items-center gap-2">
          {PKG_PILLS.map((p) => (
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
          <div className="ml-auto flex items-center gap-2">
            <div className="flex items-center rounded-lg border border-slate-200 overflow-hidden">
              {[
                { key: 'list', icon: Layers, label: 'Table view' },
                { key: 'grid', icon: LayoutGrid, label: 'Card view' },
              ].map((v) => (
                <button
                  key={v.key}
                  onClick={() => setView(v.key as 'list' | 'grid')}
                  title={v.label}
                  className={`w-8 h-8 flex items-center justify-center cursor-pointer ${
                    view === v.key ? 'bg-[#094777] text-white' : 'bg-white text-slate-400 hover:text-[#094777]'
                  }`}
                >
                  <v.icon className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>
            <Popover
              button={
                <>
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Customize Columns
                </>
              }
              title="Table columns"
              open={colOpen}
              onToggle={() => setColOpen((o) => !o)}
            >
              {PKG_COLUMNS.slice(1).map((c) => (
                <CheckRow
                  key={c}
                  on={cols.includes(c)}
                  title={cols.includes(c) ? `Hide ${c}` : `Show ${c}`}
                  onClick={() => setCols((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]))}
                />
              ))}
              <p className="text-[10px] text-slate-400 pt-1">Package &amp; SKU is always visible.</p>
            </Popover>
          </div>
        </div>

        <div className="mt-4 flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative lg:w-[420px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={searchRef}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search by package name, SKU prefix, or category…"
              className={`${T.input} pr-12`}
            />
            <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 border border-slate-200 rounded px-1.5 py-0.5 bg-slate-50">
              ⌘K
            </kbd>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
            <Select
              value={cat}
              onChange={(v) => {
                setCat(v);
                setPage(1);
              }}
            >
              <option value="all">All Categories</option>
              {[...new Set(PKG_CATEGORIES.map(shortCat))].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
            <Select
              value={cust}
              onChange={(v) => {
                setCust(v);
                setPage(1);
              }}
            >
              <option value="all">Customization: All</option>
              <option value="on">Customizer On</option>
              <option value="off">Customizer Off</option>
            </Select>
            <Select
              value={stock}
              onChange={(v) => {
                setStock(v);
                setPage(1);
              }}
            >
              <option value="any">Stock: Any Status</option>
              <option value="low">Stock: Low (&lt;25)</option>
              <option value="out">Stock: Sold Out</option>
              <option value="healthy">Stock: Healthy</option>
              <option value="unset">Stock: No Run Size</option>
            </Select>
            <button
              onClick={() => {
                setQ('');
                setPill('all');
                setCat('all');
                setCust('all');
                setStock('any');
                setPage(1);
                showToast('Package filters reset · showing the full curated catalog.');
              }}
              className={T.ghostBtn}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Floating bulk-action bar, shown only while rows are selected */}
      {selected.length > 0 && (
        <BulkBar>
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-white" />
            {fmtInt(selected.length)} Package{selected.length === 1 ? '' : 's'} Selected
          </span>
          <span className="text-white/60">•</span>
          <span className="font-semibold text-white/80">Total Combined Value: {LKR(selectedValue)}</span>
          <span className="ml-2 flex items-center gap-1.5">
            <BulkButton onClick={() => setBulk('price')}>Bulk Price Adjust</BulkButton>
            <BulkButton onClick={() => setBulk('status')}>Update Status</BulkButton>
            <BulkButton
              tone="rose"
              onClick={() => {
                setStatus(selected, 'draft');
                showToast(`${fmtInt(selected.length)} package${selected.length === 1 ? '' : 's'} unpublished · drafts keep their configuration.`);
              }}
            >
              Unpublish
            </BulkButton>
            <BulkButton onClick={() => setSelected([])}>Clear</BulkButton>
          </span>
        </BulkBar>
      )}

      {/* Results: paginated table (list view) or storefront cards (grid view) */}
      {view === 'list' ? (
        <div className={T.card}>
          <div className={T.scroll}>
            <table className={`${T.table} min-w-[1240px]`}>
              <thead className={T.thead}>
                <tr className={T.headRow}>
                  <th className={T.thLead}>
                    <CheckRow
                      on={allOnPage}
                      title={allOnPage ? 'Deselect this page' : 'Select this page'}
                      onClick={() =>
                        setSelected((prev) =>
                          allOnPage ? prev.filter((id) => !rows.some((r) => r.id === id)) : [...new Set([...prev, ...rows.map((r) => r.id)])]
                        )
                      }
                    />
                  </th>
                  {PKG_COLUMNS.slice(1)
                    .filter((c) => show(c))
                    .map((c) => (
                      <th key={c} className={T.th}>
                        {c}
                      </th>
                    ))}
                  <th className={T.thTrail}>Row Actions</th>
                </tr>
              </thead>
              <tbody className={T.tbody}>
                {rows.map((p) => {
                  const on = selected.includes(p.id);
                  const low = scarce(p);
                  const bn = bottleneck(p);
                  return (
                    <tr key={p.id} className={`${T.row} ${on ? T.rowOn : ''}`}>
                      <td className={T.tdLead}>
                        <CheckRow on={on} onClick={() => toggle(p.id)} />
                      </td>
                      <td className={T.td}>
                        <span className="flex items-start gap-3">
                          <span className="relative shrink-0">
                            <PkgThumb
                              img={p.gallery[0]?.img ?? catalogItem(p.core[0]).img}
                              focus={p.gallery[0]?.focus ?? catalogItem(p.core[0]).focus}
                              className="w-11 h-11 rounded-lg border border-slate-200"
                              alt={p.name}
                            />
                            {p.featured && (
                              <span className="absolute -top-1.5 -left-1 text-[7px] font-extrabold uppercase tracking-wider bg-[#094777] text-white rounded px-1 py-px">
                                Featured
                              </span>
                            )}
                          </span>
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5">
                              <button
                                onClick={() => openEdit(p.id)}
                                className="text-xs font-bold text-slate-900 hover:text-[#094777] hover:underline cursor-pointer truncate max-w-[210px]"
                              >
                                {p.name || 'Untitled package'}
                              </button>
                            </span>
                            <span className="block text-[10px] font-mono text-slate-500 mt-0.5">
                              {p.sku} <span className="text-slate-300">·</span> {shortCat(p.category)}
                            </span>
                            {p.ratingOn ? (
                              <span className="flex items-center gap-1 text-[10px] text-slate-500 mt-1">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                <b className="text-slate-700">{p.rating.toFixed(1)}</b>
                                <span className="text-slate-400">({fmtInt(p.reviews)} verified customer reviews)</span>
                              </span>
                            ) : (
                              <span className="block text-[10px] text-slate-400 mt-1">{createdLabel(p.createdAgo)}</span>
                            )}
                          </span>
                        </span>
                      </td>
                      {show('Base Pricing & Delta') && (
                        <td className={T.td}>
                          <p className="text-xs font-extrabold text-slate-900 whitespace-nowrap">{LKR(p.base)}</p>
                          <p className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[10px] text-slate-400 line-through whitespace-nowrap">{LKR(benchmarkTotal(p))}</span>
                            <span className="text-[9px] font-extrabold text-emerald-700 bg-emerald-50 rounded px-1.5 py-px whitespace-nowrap">
                              {savingsPct(p)}% OFF
                            </span>
                          </p>
                          <p className="text-[10px] text-slate-500 mt-1 whitespace-nowrap">Margin: {shelfMargin(p)}%</p>
                        </td>
                      )}
                      {show('Core Components') && (
                        <td className={T.td}>
                          <span className="text-[10px] font-bold text-slate-700 bg-slate-100 rounded-md px-2 py-1 whitespace-nowrap">
                            {p.core.length} Core Item{p.core.length === 1 ? '' : 's'}
                          </span>
                          <span className="flex items-center gap-1 mt-2">
                            {p.core.slice(0, 4).map((s) => {
                              const it = catalogItem(s);
                              return <PkgThumb key={s} img={it.img} focus={it.focus} className="w-7 h-7 rounded-md border border-slate-200" alt={it.name} />;
                            })}
                          </span>
                        </td>
                      )}
                      {show('Customizer Rules') && (
                        <td className={T.td}>
                          <p className="flex items-center gap-1.5 text-[10px] font-bold text-slate-600 whitespace-nowrap">
                            <SlidersHorizontal className="w-3 h-3 text-[#094777]" />
                            {customizerLabel(p)}
                          </p>
                          <p className="flex items-center gap-1.5 text-[10px] font-bold text-slate-600 mt-1.5 whitespace-nowrap">
                            <Plus className="w-3 h-3 text-[#094777]" />
                            Max {p.maxAddOns} Add-Ons
                          </p>
                        </td>
                      )}
                      {show('Inventory & Bottleneck') && (
                        <td className={T.td}>
                          <p className={`text-[10px] font-extrabold whitespace-nowrap ${runTone(p)}`}>{runText(p)}</p>
                          <span className="block w-16 h-1 rounded-full bg-slate-100 overflow-hidden mt-1.5">
                            <span className={`block h-full rounded-full ${low ? 'bg-rose-500' : 'bg-emerald-500'}`} style={{ width: `${capacityPct(p)}%` }} />
                          </span>
                          <p className="flex items-center gap-1 text-[10px] text-slate-500 mt-1.5 whitespace-nowrap">
                            <AlertTriangle className="w-3 h-3 text-amber-500" />
                            {bn.name.split(' (')[0]}: {fmtInt(bn.stock)} units
                          </p>
                        </td>
                      )}
                      {show('Bundle Performance') && (
                        <td className={T.td}>
                          <p className="text-[11px] font-bold text-slate-800 whitespace-nowrap">{p.gmv30 ? lkrCompact(p.gmv30) : '—'}</p>
                          <p className="text-[10px] text-slate-500 mt-0.5 whitespace-nowrap">
                            {fmtInt(p.orders30)} orders · {p.attach}% attach
                          </p>
                        </td>
                      )}
                      {show('Status') && (
                        <td className={T.td}>
                          <Chip chip={PKG_STATUS_META[p.status].chip} dot={PKG_STATUS_META[p.status].dot}>
                            {PKG_STATUS_META[p.status].label}
                          </Chip>
                          <p className="text-[10px] text-slate-400 mt-1.5 whitespace-nowrap">{readiness(p).pct}% ready</p>
                        </td>
                      )}
                      <td className={T.tdTrail}>
                        <span className="inline-flex items-center gap-1">
                          <button
                            onClick={() => openEdit(p.id)}
                            title={`Edit ${p.sku}`}
                            className="w-8 h-8 rounded-lg text-slate-400 hover:text-[#094777] hover:bg-[#094777]/5 flex items-center justify-center cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              // Duplicate: keep the SKU stem but issue the next trailing number as the clone's id.
                              const n = packages.reduce((m, x) => Math.max(m, Number(/(\d+)$/.exec(x.sku)?.[1] ?? 0)), 0) + 1;
                              const stem = p.sku.replace(/-\d+$/, '') || p.sku;
                              const sku = `${stem}-${String(n).padStart(2, '0')}`;
                              // The clone is reset to a fresh draft: no sales history and not featured.
                              const clone: CuratedPackage = {
                                ...p,
                                id: sku,
                                sku,
                                name: `${p.name} (Copy)`,
                                status: 'draft',
                                featured: false,
                                sold: 0,
                                gmv30: 0,
                                orders30: 0,
                                attach: 0,
                                createdAgo: 0,
                              };
                              setPackages((list) => [clone, ...list]);
                              showToast(`${clone.sku} cloned from ${p.sku} · saved as a draft capsule.`);
                            }}
                            title={`Duplicate ${p.sku}`}
                            className="w-8 h-8 rounded-lg text-slate-400 hover:text-[#094777] hover:bg-[#094777]/5 flex items-center justify-center cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              // Publish/unpublish simply flips between live and draft; other states use the status modal.
                              const next: PackageStatus = p.status === 'live' ? 'draft' : 'live';
                              patch(p.id, { status: next });
                              showToast(next === 'live' ? `${p.sku} published · the capsule is back on the storefront.` : `${p.sku} unpublished · shoppers can no longer buy it.`);
                            }}
                            title={p.status === 'live' ? `Unpublish ${p.sku}` : `Publish ${p.sku}`}
                            className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
                              p.status === 'live' ? 'text-slate-400 hover:text-amber-600 hover:bg-amber-50' : 'text-emerald-600 hover:bg-emerald-50'
                            }`}
                          >
                            {p.status === 'live' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            onClick={() => {
                              patch(p.id, { status: 'archived' });
                              showToast(`${p.sku} archived · pulled from every storefront terminal.`);
                            }}
                            title={`Archive ${p.sku}`}
                            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setConfirm(p)}
                            title={`Delete ${p.sku}`}
                            className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && (
                  <EmptyRow
                    colSpan={cols.length + 2}
                    title="No curated packages match the current filters."
                    hint="Clear the search, switch back to All, or reset every filter."
                    onReset={reset}
                  />
                )}
              </tbody>
            </table>
          </div>
          {footer}
        </div>
      ) : (
        <>
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {rows.map((p) => (
            <div key={p.id} className={`${T.card} ${selected.includes(p.id) ? 'ring-2 ring-[#094777]/30' : ''} p-3 flex flex-col gap-3`}>
              <div className="flex items-center gap-2 min-w-0">
                <CheckRow on={selected.includes(p.id)} onClick={() => toggle(p.id)} />
                <span className="text-[10px] font-mono text-slate-400 truncate">{p.sku}</span>
                {p.featured && <Star className="w-3 h-3 text-[#094777] fill-[#094777]/10 shrink-0" />}
                <span className="ml-auto shrink-0">
                  <Chip chip={PKG_STATUS_META[p.status].chip} dot={PKG_STATUS_META[p.status].dot}>
                    {PKG_STATUS_META[p.status].pill}
                  </Chip>
                </span>
              </div>

              {/* Storefront tile reused from PackageCard: the console keeps no basket, so cart actions only mock a toast and Buy Now opens the editor */}
              <PackageCard
                pkg={p}
                onOpen={() => openEdit(p.id)}
                onAddToCart={() =>
                  showToast(
                    p.core.length
                      ? `${p.name || 'This capsule'} would enter the shopper basket at ${LKR(p.base)} · the admin console keeps no basket.`
                      : 'This capsule has no core components linked · the storefront would refuse it at the basket.'
                  )
                }
                onBuyNow={() => openEdit(p.id)}
              />

              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span className="text-slate-500 truncate">
                  {p.core.length} core item{p.core.length === 1 ? '' : 's'} · margin {shelfMargin(p)}%
                </span>
                <span className={`shrink-0 font-bold ${runTone(p)}`}>{runShort(p)}</span>
              </div>
            </div>
          ))}
          {rows.length === 0 && (
            <div className="col-span-full">
              <div className={`${T.pad} py-12 text-center`}>
                <p className="text-xs font-semibold text-slate-600">No curated packages match the current filters.</p>
                <p className="text-[11px] text-slate-400 mt-1">Clear the search, switch back to All, or reset every filter.</p>
                <button onClick={reset} className="mt-3 text-[11px] font-bold text-[#094777] hover:underline cursor-pointer">
                  Reset all filters
                </button>
              </div>
            </div>
          )}
          </div>
          <div className={T.card}>{footer}</div>
        </>
      )}

      {/* Insight cards: top performers and a needs-attention watchlist */}
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <div className={`${T.card} p-5 sm:p-6`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 tracking-tight">Top Performing Capsules</h3>
              <p className="text-[11px] text-slate-500 mt-1">Ranked on 30-day package GMV across the live catalog.</p>
            </div>
            <BadgeCheck className="w-4 h-4 text-[#094777]" />
          </div>
          {/* Top five by 30-day GMV; each bar is sized against the leader's GMV */}
          <div className="mt-4 space-y-2.5">
            {[...packages]
              .filter((p) => p.gmv30 > 0)
              .sort((a, b) => b.gmv30 - a.gmv30)
              .slice(0, 5)
              .map((p, i) => {
                // Leader GMV, recomputed per row so each bar is relative to the top capsule.
                const top = packages.filter((x) => x.gmv30 > 0).sort((a, b) => b.gmv30 - a.gmv30)[0];
                return (
                  <div key={p.id} className="flex items-center gap-3">
                    <span className="w-5 text-[11px] font-extrabold text-slate-400">{i + 1}</span>
                    <PkgThumb img={catalogItem(p.core[0]).img} focus={catalogItem(p.core[0]).focus} className="w-8 h-8 rounded-lg border border-slate-200 shrink-0" alt={p.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11px] font-bold text-slate-800 truncate">{p.name}</span>
                      <span className="block h-1 rounded-full bg-slate-100 overflow-hidden mt-1.5">
                        <span className="block h-full bg-[#094777]" style={{ width: `${Math.round((p.gmv30 / top.gmv30) * 100)}%` }} />
                      </span>
                    </span>
                    <span className="text-[11px] font-extrabold text-slate-900 whitespace-nowrap">{lkrCompact(p.gmv30)}</span>
                  </div>
                );
              })}
          </div>
        </div>

        <div className={`${T.card} p-5 sm:p-6`}>
          <h3 className="text-sm font-bold text-slate-900 tracking-tight">Needs Attention</h3>
          <p className="text-[11px] text-slate-500 mt-1">Capsules that cannot publish or are about to run dry.</p>
          {/* Watchlist: capsules low/out of stock or still drafts */}
          <div className="mt-4 space-y-2">
            {packages
              .filter((p) => stockState(p) !== 'healthy' || p.status === 'draft')
              .slice(0, 6)
              .map((p) => (
                <div key={p.id} className="flex items-center gap-3 rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5">
                  <Package className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-bold text-slate-800 truncate">{p.name}</span>
                    <span className="block text-[10px] text-slate-500">
                      {stockState(p) === 'out'
                        ? 'Sold out · restock before promoting'
                        : stockState(p) === 'low'
                          ? `${fmtInt(bundlesLeft(p))} bundles left`
                          : stockState(p) === 'unset'
                            ? 'No limited run size set'
                            : `Readiness ${readiness(p).pct}%`}
                    </span>
                  </span>
                  <button onClick={() => openEdit(p.id)} className="text-[10px] font-extrabold uppercase tracking-wider text-[#094777] hover:underline cursor-pointer shrink-0">
                    Open
                  </button>
                </div>
              ))}
          </div>
        </div>
      </div>

      {/* Bulk price adjust, bulk status and delete-confirm modals */}
      {bulk === 'price' && (
        <Modal title="Bulk Price Adjust" sub="Shift the base retail of every selected capsule by the same percentage." onClose={() => setBulk(null)} width="max-w-md">
          <label className={T.microLabel}>Adjustment</label>
          <div className="mt-2 flex items-center gap-2">
            <input
              type="number"
              value={bulkPct}
              onChange={(e) => setBulkPct(e.target.value)}
              className="w-28 px-3 py-2 text-xs font-bold text-slate-800 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#094777]/15"
            />
            <span className="text-[11px] text-slate-500">% of current base retail · use a negative figure to reduce.</span>
          </div>
          <div className="mt-4 rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3 space-y-1.5">
            {chosen.slice(0, 4).map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 text-[11px]">
                <span className="text-slate-600 truncate">{p.name}</span>
                <span className="font-bold text-slate-900 whitespace-nowrap">
                  {LKR(p.base)} → {LKR(p.base * (1 + Number(bulkPct || 0) / 100))}
                </span>
              </div>
            ))}
            {chosen.length > 4 && <p className="text-[10px] text-slate-400">+ {fmtInt(chosen.length - 4)} more</p>}
          </div>
          <ModalFoot note={`${fmtInt(chosen.length)} packages in scope`}>
            <CancelButton onClick={() => setBulk(null)} />
            <button
              onClick={() => {
                // Shift each selected base by the percent, then round the result to the nearest 100 LKR.
                const pct = Number(bulkPct || 0);
                setPackages((list) =>
                  list.map((p) => (selected.includes(p.id) ? { ...p, base: Math.round((p.base * (1 + pct / 100)) / 100) * 100 } : p))
                );
                setBulk(null);
                showToast(`Base retail adjusted ${pct >= 0 ? 'up' : 'down'} ${Math.abs(pct)}% across ${fmtInt(selected.length)} package${selected.length === 1 ? '' : 's'}.`);
              }}
              className={T.solidBtn}
            >
              Apply Adjustment
            </button>
          </ModalFoot>
        </Modal>
      )}

      {bulk === 'status' && (
        <Modal title="Update Publication Status" sub="Move every selected capsule to a new storefront state." onClose={() => setBulk(null)} width="max-w-md">
          {/* The state options are enumerated straight from the PKG_STATUS_META keys */}
          <div className="space-y-2">
            {(Object.keys(PKG_STATUS_META) as PackageStatus[]).map((s) => (
              <button
                key={s}
                onClick={() => setBulkStatus(s)}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border cursor-pointer text-left ${
                  bulkStatus === s ? 'border-[#094777]/40 bg-[#094777]/[0.05]' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span className="text-[11px] font-bold text-slate-700">{PKG_STATUS_META[s].label}</span>
                <Chip chip={PKG_STATUS_META[s].chip} dot={PKG_STATUS_META[s].dot}>
                  {PKG_STATUS_META[s].pill}
                </Chip>
              </button>
            ))}
          </div>
          <ModalFoot note="Publishing a capsule that is not 100% ready leaves it listed with incomplete media.">
            <CancelButton onClick={() => setBulk(null)} />
            <button
              onClick={() => {
                setStatus(selected, bulkStatus);
                setBulk(null);
                showToast(`${fmtInt(selected.length)} package${selected.length === 1 ? '' : 's'} moved to ${PKG_STATUS_META[bulkStatus].label}.`);
              }}
              className={T.solidBtn}
            >
              Update Status
            </button>
          </ModalFoot>
        </Modal>
      )}

      {confirm && (
        <Modal title={`Delete ${confirm.sku}`} sub="The capsule is removed from the storefront catalog immediately." onClose={() => setConfirm(null)} width="max-w-lg">
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3.5 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <p className="text-[11px] text-rose-800 leading-relaxed">
              {fmtInt(confirm.orders30)} orders in the last 30 days reference {confirm.name}. Historical snapshots keep their line items, but the capsule stops
              selling the moment you delete it.
            </p>
          </div>
          <ModalFoot note="Archiving keeps the configuration for a later relaunch.">
            <CancelButton onClick={() => setConfirm(null)} />
            <button
              onClick={() => {
                patch(confirm.id, { status: 'archived' });
                showToast(`${confirm.sku} archived instead · the configuration is preserved.`);
                setConfirm(null);
              }}
              className={T.ghostBtn}
            >
              <Archive className="w-3.5 h-3.5" />
              Archive
            </button>
            <button
              onClick={() => {
                setPackages((list) => list.filter((p) => p.id !== confirm.id));
                setSelected((prev) => prev.filter((x) => x !== confirm.id));
                showToast(`${confirm.sku} deleted · removed from every storefront terminal.`);
                setConfirm(null);
              }}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer transition-colors flex items-center gap-2"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Package
            </button>
          </ModalFoot>
        </Modal>
      )}
    </div>
  );
}
