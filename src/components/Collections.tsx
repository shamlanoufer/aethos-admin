// Collections list screen of the Aethos admin console, rendered by the Dashboard shell (activeNav === 'Collections').
// Holds both tabs - Active & Scheduled and Collection History - as one filterable, paginated card list with
// drag-to-reorder priority, and swaps in CollectionCreate.tsx / CollectionEdit.tsx as full-screen children.
// Records are seeded in collectionsData.ts; the exported CSV and storefront preview buttons only raise toasts.
import React, { useMemo, useState } from 'react';
import {
  Plus,
  Download,
  Search,
  Eye,
  Copy,
  Pause,
  Play,
  Pencil,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  MoveVertical,
  Filter,
  Layers,
  ShieldCheck,
  CalendarDays,
  Package,
  Clock,
} from 'lucide-react';
import {
  Collection,
  DAY,
  SLOT_TYPES,
  fmtMoney,
  fmtRange,
  fmtStamp,
  daysLeft,
  slotTone,
  initialCollections,
  archivedCollections,
  nextCampaignId,
} from './collectionsData';
import CollectionCreate from './CollectionCreate';
import CollectionEdit from './CollectionEdit';

// ------------------------------------------------------------------ screen constants and props

// Cards per page on both tabs; the footer pager rebuilds its number buttons from the same value.
const PER_PAGE = 5;

// The two tabs, which also pick which seeded array the list reads from.
type Tab = 'live' | 'history';

interface Props {
  showToast: (msg: string) => void;
}

// ------------------------------------------------------------------ state and derived list

export default function Collections({ showToast }: Props) {
  // Campaign rows this screen owns; history has no setter, so the archive tab is read-only apart from duplicates.
  const [live, setLive] = useState<Collection[]>(initialCollections);
  const [history] = useState<Collection[]>(archivedCollections);
  // Local route: the wizard and the editor render in place of the list rather than being shell-routed.
  const [route, setRoute] = useState<{ mode: 'list' } | { mode: 'create' } | { mode: 'edit'; id: string }>({ mode: 'list' });

  const [tab, setTab] = useState<Tab>('live');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [slotFilter, setSlotFilter] = useState('all');
  const [page, setPage] = useState(1);

  // Reorder drag pair: the row being carried, and which half of the hovered row the cursor sits on.
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropHint, setDropHint] = useState<{ id: string; before: boolean } | null>(null);

  const source = tab === 'live' ? live : history;

  // Combined predicate: free text matches title, slug or campaign id, then campaign type and lifecycle status
  // narrow it; the slot filter tests the storefront placement names on the card, which are not the slot type.
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return source.filter((c) => {
      if (q && !(`${c.title} ${c.slug} ${c.campaignId}`.toLowerCase().includes(q))) return false;
      if (typeFilter !== 'all' && c.slotType !== typeFilter) return false;
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (slotFilter !== 'all' && !c.placements.some((p) => p.name === slotFilter)) return false;
      return true;
    });
  }, [source, search, typeFilter, statusFilter, slotFilter]);

  // Page is clamped at render time instead of corrected in state, so tightening a filter never shows an empty slice.
  const pageCount = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const safePage = Math.min(page, pageCount);
  const pageRows = filtered.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);

  // KPI counters read the live array only: expiringSoon is active work closing inside two days, and the SKU
  // total skips paused campaigns because their slots are not serving.
  const expiringSoon = live.filter((c) => c.status === 'active' && c.end - Date.now() <= 2 * DAY).length;
  const totalSkus = live.filter((c) => c.status !== 'paused').reduce((s, c) => s + c.skuCount, 0);

  // ------------------------------------------------------------------ filter and tab controls

  const resetFilters = () => {
    setSearch('');
    setTypeFilter('all');
    setStatusFilter('all');
    setSlotFilter('all');
    setPage(1);
  };

  // A tab switch keeps search/type/slot but drops the status filter, since 'expired' rows only exist on history.
  const switchTab = (t: Tab) => {
    setTab(t);
    setPage(1);
    setStatusFilter('all');
  };

  // ------------------------------------------------------------------ row mutations

  // Priority reorder: the carried row is spliced out first, which shifts every later index down by one, so the
  // target is re-found in the shortened list and 'before' inserts at that index while 'after' inserts past it.
  const handleDrop = (targetId: string, before: boolean) => {
    if (!dragId || dragId === targetId) return;
    setLive((list) => {
      const from = list.findIndex((c) => c.id === dragId);
      if (from < 0) return list;
      const next = [...list];
      const [moved] = next.splice(from, 1);
      const to = next.findIndex((c) => c.id === targetId);
      next.splice(before ? to : to + 1, 0, moved);
      return next;
    });
    // Toast text is read off the pre-update state, which still holds the row under its original drag id.
    showToast(`"${live.find((c) => c.id === dragId)?.title}" priority updated.`);
  };

  // Pause and resume flip status and headline together, because the card's schedule strip quotes the headline.
  const togglePause = (c: Collection) => {
    setLive((list) =>
      list.map((x) =>
        x.id === c.id
          ? {
              ...x,
              status: x.status === 'paused' ? 'active' : 'paused',
              headline:
                x.status === 'paused'
                  ? 'Campaign live · Storefront slots restored from frozen snapshot'
                  : 'Campaign paused · Slots frozen pending budget reapproval from finance',
            }
          : x
      )
    );
    showToast(c.status === 'paused' ? `"${c.title}" resumed.` : `"${c.title}" paused. Storefront slots frozen.`);
  };

  // Duplicate mints a fresh scheduled campaign instead of reviving the source: a base36 timestamp suffix keeps
  // the id unique, analytics are zeroed so the copy earns its own numbers, and the window restarts a week out.
  const duplicate = (c: Collection, fromHistory: boolean) => {
    const copy: Collection = {
      ...c,
      id: `${c.id}-copy-${Date.now().toString(36)}`,
      campaignId: nextCampaignId(live),
      title: `${c.title} (Copy)`,
      slug: `${c.slug}-copy`,
      status: 'scheduled',
      badge: 'Duplicated',
      badgeTone: 'bg-slate-500 text-white',
      headline: 'Draft copy · Awaiting schedule confirmation before activation',
      start: Date.now() + 7 * DAY,
      end: Date.now() + 14 * DAY,
      revenue: 0,
      conv: 0,
      impressions: 0,
    };
    // Prepend plus a jump to page 1 (and back to the live tab when duplicated from the archive) so the copy is
    // on screen immediately rather than buried under the filters that produced the source row.
    setLive((l) => [copy, ...l]);
    setPage(1);
    if (fromHistory) setTab('live');
    showToast(`"${c.title}" duplicated into Active & Scheduled.`);
  };

  // Publish hand-off from the wizard: the new record lands at the top and every filter is cleared, which is what
  // guarantees the freshly created campaign is visible on the first page of the live tab.
  const publish = (c: Collection) => {
    setLive((l) => [c, ...l]);
    setRoute({ mode: 'list' });
    setTab('live');
    setSearch('');
    setTypeFilter('all');
    setStatusFilter('all');
    setSlotFilter('all');
    setPage(1);
  };

  // Save hand-off from the editor: the row is replaced in place, keeping its position in the priority order.
  const saveEdit = (c: Collection) => {
    setLive((l) => l.map((x) => (x.id === c.id ? c : x)));
    setRoute({ mode: 'list' });
    showToast(`"${c.title}" saved. Storefront placements re-synced.`);
  };

  // ------------------------------------------------------------------ child screen routing

  // The wizard takes the whole content area, along with the live list so it can mint a collision-free campaign id.
  if (route.mode === 'create') {
    return <CollectionCreate live={live} showToast={showToast} onCancel={() => setRoute({ mode: 'list' })} onPublish={publish} />;
  }

  if (route.mode === 'edit') {
    // Expired archive rows open this same editor behind the 'View Report' label, so history is searched as a fallback.
    const target = live.find((c) => c.id === route.id) || history.find((c) => c.id === route.id);
    if (!target) return null;
    return <CollectionEdit collection={target} showToast={showToast} onCancel={() => setRoute({ mode: 'list' })} onSave={saveEdit} />;
  }

  // ------------------------------------------------------------------ list view

  // Status chip copy and classes per lifecycle state; anything unmatched reads as EXPIRED.
  const statusPill = (c: Collection) => {
    if (c.status === 'active') return { label: 'ACTIVE', cls: 'bg-emerald-600 text-white' };
    if (c.status === 'scheduled') return { label: 'SCHEDULED', cls: 'bg-blue-600 text-white' };
    if (c.status === 'paused') return { label: 'PAUSED', cls: 'bg-amber-500 text-white' };
    return { label: 'EXPIRED', cls: 'bg-red-600 text-white' };
  };

  return (
    <div className="space-y-6 pb-10 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Collections</h2>
          <p className="text-xs text-slate-500 mt-1">
            Manage catalog items, pricing, inventory stock, and channel availability across Aéthos stores.
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          <button
            onClick={() => showToast('Collections export queued. CSV will download shortly.')}
            className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-2 hover:bg-slate-50 cursor-pointer shadow-2xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            onClick={() => setRoute({ mode: 'create' })}
            className="px-4 py-2 bg-[#094777] text-white rounded-xl text-xs font-semibold flex items-center gap-2 hover:bg-[#07385e] cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Collection</span>
          </button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* 'Total active collections' sums active and scheduled rows, matching the tab it sits under */}
        <Kpi label="TOTAL ACTIVE COLLECTIONS" value={String(live.filter((c) => c.status === 'active').length + live.filter((c) => c.status === 'scheduled').length)} sub="Live on Storefront Rails" trend="↑ +12.4%" trendTone="text-emerald-600" />
        <Kpi label="AUTO-EXPIRING SOON" value={String(expiringSoon)} sub="Within 48 hours" trend="●" trendTone="text-orange-500" />
        <Kpi label="TOTAL MERCH SKUS" value={`${totalSkus.toLocaleString('en-US')} Items`} sub="Suppliers contacted for restocking" trend="●" trendTone="text-orange-500" />
        <Kpi label="ARCHIVED IN HISTORY" value={`${history.length} Archived`} sub="Past Collections (Reusable)" trend="●" trendTone="text-emerald-600" />
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center justify-between px-4 border-b border-slate-100">
          <div className="flex items-center gap-6">
            <button
              onClick={() => switchTab('live')}
              className={`py-4 text-sm font-semibold border-b-2 cursor-pointer transition-colors ${
                tab === 'live' ? 'border-[#094777] text-[#094777]' : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              Active & Scheduled Collections ({live.length})
            </button>
            <button
              onClick={() => switchTab('history')}
              className={`py-4 text-sm font-semibold border-b-2 cursor-pointer transition-colors flex items-center gap-2 ${
                tab === 'history' ? 'border-[#094777] text-[#094777]' : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              Collection History & Expired
              <span className="text-[10px] font-bold bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded-md">{history.length} Past</span>
              <span className="text-[10px] font-semibold text-emerald-600">Auto-moved</span>
            </button>
          </div>
          <div className="hidden lg:flex items-center gap-1.5 text-[11px] text-slate-400 pr-1">
            <MoveVertical className="w-3.5 h-3.5" />
            <span>Reorder priority: Drag & drop active cards</span>
          </div>
        </div>

        {/* Filter bar */}
        <div className="p-4 flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search collection name, slug or campaign..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]"
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <select
              value={typeFilter}
              onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
              className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#094777]/15 cursor-pointer"
            >
              <option value="all">Campaign Type: All Types</option>
              {SLOT_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            {/* Status options span both tabs, so 'Expired' can only ever match while the history tab is open */}
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
              className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#094777]/15 cursor-pointer"
            >
              <option value="all">Status: All Active States</option>
              <option value="active">Active</option>
              <option value="scheduled">Scheduled</option>
              <option value="paused">Paused</option>
              <option value="expired">Expired</option>
            </select>
            <select
              value={slotFilter}
              onChange={(e) => { setSlotFilter(e.target.value); setPage(1); }}
              className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#094777]/15 cursor-pointer"
            >
              <option value="all">Slot: All Locations</option>
              <option value="Homepage Hero Carousel">Homepage Hero Carousel</option>
              <option value="Explore Our Collections Grid">Explore Collections Grid</option>
              <option value="Explore Trending Collection Shelf">Trending Collection Shelf</option>
            </select>
            <button
              onClick={resetFilters}
              title="Clear filters"
              className="px-3 py-2 border border-slate-200 rounded-xl text-slate-500 hover:text-[#094777] hover:border-[#094777]/40 cursor-pointer bg-white"
            >
              <Filter className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Cards */}
        <div className="px-4 pb-4 space-y-4">
          {pageRows.length === 0 && (
            <div className="py-16 text-center">
              <Layers className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs text-slate-500">No collections match the current filters.</p>
              <button onClick={resetFilters} className="mt-2 text-[11px] font-semibold text-[#094777] hover:underline cursor-pointer">
                Clear filters
              </button>
            </div>
          )}

          {pageRows.map((c) => {
            const pill = statusPill(c);
            // Runway badge: whole days left for a live campaign, whole days since close for an expired one.
            const dl = daysLeft(c.end);
            const endedAgo = Math.max(0, Math.floor((Date.now() - c.end) / DAY));
            return (
              <div
                key={c.id}
                draggable={tab === 'live'}
                onDragStart={() => setDragId(c.id)}
                onDragEnd={() => { setDragId(null); setDropHint(null); }}
                onDragOver={(e) => {
                  if (tab !== 'live' || !dragId || dragId === c.id) return;
                  e.preventDefault();
                  // Cursor in the top half of the card means 'insert before this row', bottom half means after.
                  const rect = e.currentTarget.getBoundingClientRect();
                  const before = e.clientY - rect.top < rect.height / 2;
                  if (dropHint?.id !== c.id || dropHint.before !== before) setDropHint({ id: c.id, before });
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dropHint) handleDrop(c.id, dropHint.before);
                  setDropHint(null);
                }}
                className={`relative bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 flex flex-col lg:flex-row gap-5 transition-all ${
                  dragId === c.id ? 'opacity-40' : ''
                } ${dropHint?.id === c.id ? (dropHint.before ? 'ring-2 ring-[#094777] ring-offset-2 -translate-y-0.5' : 'ring-2 ring-[#094777] ring-offset-2 translate-y-0.5') : ''}`}
              >
                {tab === 'live' && (
                  <span className="hidden lg:flex absolute -left-2.5 top-1/2 -translate-y-1/2 text-slate-300 cursor-grab active:cursor-grabbing items-center justify-center w-5 h-8 rounded-md bg-white border border-slate-200 shadow-2xs">
                    <GripVertical className="w-3.5 h-3.5" />
                  </span>
                )}

                {/* Thumbnail */}
                <div className="relative w-full lg:w-56 shrink-0 h-36 rounded-xl overflow-hidden bg-slate-100">
                  {c.image ? (
                    <img src={c.image} alt={c.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-slate-300">
                      <Layers className="w-6 h-6" />
                      <span className="text-[9px] font-bold uppercase tracking-wider">No creative</span>
                    </div>
                  )}
                  <div className="absolute top-2 left-2 flex gap-1.5">
                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded-md ${pill.cls}`}>{pill.label}</span>
                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded-md ${c.badgeTone}`}>{c.badge}</span>
                  </div>
                  <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/75 to-transparent px-2.5 pt-6 pb-1.5 flex items-end justify-between">
                    <span className="flex items-center gap-1 text-[9px] font-semibold text-white/95">
                      <CalendarDays className="w-3 h-3" />
                      {fmtRange(c.start, c.end)}
                    </span>
                    <span className="text-[9px] font-bold text-white bg-black/55 px-1.5 py-0.5 rounded">
                      {c.status === 'expired' ? `Ended ${endedAgo} days ago` : `${dl} Days`}
                    </span>
                  </div>
                </div>

                {/* Body */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-slate-900 truncate">{c.title}</h3>
                        <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${slotTone[c.slotType]}`}>{c.slotType}</span>
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-500 flex-wrap">
                        <span className="flex items-center gap-1">
                          <Eye className="w-3 h-3 text-slate-400" />
                          /collection/{c.slug}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">Campaign ID: {c.campaignId}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => setRoute({ mode: 'edit', id: c.id })}
                        className="px-3 py-1.5 bg-[#094777] text-white rounded-lg text-[11px] font-semibold flex items-center gap-1.5 hover:bg-[#07385e] cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>{c.status === 'expired' ? 'View Report' : 'Edit Campaign'}</span>
                      </button>
                      {(c.status === 'active' || c.status === 'paused') && (
                        <button
                          onClick={() => togglePause(c)}
                          className="px-3 py-1.5 bg-white border border-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
                        >
                          {c.status === 'paused' ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                          <span>{c.status === 'paused' ? 'Resume' : 'Pause'}</span>
                        </button>
                      )}
                      <button
                        onClick={() => duplicate(c, tab === 'history')}
                        className="px-3 py-1.5 bg-white border border-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Duplicate</span>
                      </button>
                      <button
                        onClick={() => showToast(`Opening storefront preview for "${c.title}"...`)}
                        className="p-1.5 bg-white border border-slate-200 text-slate-500 rounded-lg hover:text-[#094777] cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Schedule strip: rose when the campaign has not gone live yet; the label underneath comes from
                      grepping the headline for 'Awaiting', and the stamp is the close date for expired rows */}
                  <div className={`mt-3 rounded-xl border px-3 py-2.5 flex gap-3 text-[11px] ${
                    c.status === 'scheduled' ? 'bg-rose-50/40 border-rose-100' : 'bg-slate-50 border-slate-100'
                  }`}>
                    <span className="shrink-0">
                      <Clock className="w-3.5 h-3.5 text-[#094777]" />
                    </span>
                    <span className="font-bold text-slate-700 whitespace-nowrap">
                      {c.status === 'expired' ? 'Ended on' : c.status === 'scheduled' ? (c.headline.includes('Awaiting') ? 'Scheduled Launch Date:' : 'Scheduled Launch:') : 'Running since'}
                      {c.status !== 'scheduled' && <span className="block font-normal text-slate-400 text-[10px]">{fmtStamp(c.status === 'expired' ? c.end : c.start)}</span>}
                    </span>
                    <span className="text-slate-500">{c.headline}</span>
                  </div>

                  <div className="mt-3 flex items-center gap-3 flex-wrap">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                      <span className="text-[10px] font-bold text-[#094777] bg-[#094777]/10 rounded px-1.5 py-0.5">{c.skuCount}</span>
                      <span className="text-[10px] font-bold text-orange-600">SKU</span>
                      <Package className="w-3.5 h-3.5 text-slate-400" />
                    </span>
                    <span className="text-[11px] text-slate-600">
                      {c.skuCount} {c.skuNote}
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-center gap-2 text-[11px]">
                    <span className="text-slate-500">Net Revenue:</span>
                    <span className="font-bold text-slate-900">{c.revenue ? fmtMoney(c.revenue) : '—'}</span>
                    <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-100 rounded-full px-2 py-0.5">
                      ↑ {c.conv ? `${c.conv.toFixed(1)}%` : '—'} conv
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs px-5 py-4 flex flex-col lg:flex-row items-center justify-between gap-4">
        {/* Range text is derived from the clamped page, so a filtered list never claims rows it is not showing */}
        <div className="flex items-center gap-4 text-[11px] text-slate-500 w-full lg:w-auto justify-between lg:justify-start">
          <span>
            Showing {filtered.length === 0 ? 0 : (safePage - 1) * PER_PAGE + 1} to {Math.min(safePage * PER_PAGE, filtered.length)} of{' '}
            <span className="font-semibold text-slate-700">{filtered.length}</span> {tab === 'history' ? 'historical archives' : 'collections'}
          </span>
          <span className="hidden xl:flex items-center gap-1.5 text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-[#094777]" />
            Immutable Snapshot Guarantee: CDN banners, SKU positions & discounts preserved
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            disabled={safePage === 1}
            onClick={() => setPage(safePage - 1)}
            className="px-3 py-1.5 text-[11px] font-semibold border border-slate-200 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 cursor-pointer text-slate-600 flex items-center gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Previous
          </button>
          {Array.from({ length: pageCount }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              onClick={() => setPage(p)}
              className={`w-8 h-8 text-[11px] font-bold rounded-lg cursor-pointer ${
                p === safePage ? 'bg-[#094777] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {p}
            </button>
          ))}
          <button
            disabled={safePage === pageCount}
            onClick={() => setPage(safePage + 1)}
            className="px-3 py-1.5 text-[11px] font-semibold border border-slate-200 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 cursor-pointer text-slate-600 flex items-center gap-1"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ KPI tile

// Static tile: the trend glyph is passed in as text (arrow or bullet) with its own colour class.
function Kpi({ label, value, sub, trend, trendTone }: { label: string; value: string; sub: string; trend: string; trendTone: string }) {
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{label}</span>
      <div className="text-2xl font-extrabold text-slate-900 mt-1.5">{value}</div>
      <div className="text-[11px] mt-1.5 flex items-center gap-1.5">
        <span className={trendTone}>{trend}</span>
        <span className="text-slate-500">{sub}</span>
      </div>
    </div>
  );
}
