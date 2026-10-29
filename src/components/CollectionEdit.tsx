// Edit-collection screen of the admin console, mounted by Collections.tsx when its local route is 'edit' (and behind
// the list's 'View Report' label for expired campaigns). Left column is the campaign snapshot plus the product
// matrix that can be re-ranked and re-roled; the right rail is read-only lifecycle, placement and performance data.
// Records come in through the `collection` prop from collectionsData.ts seeds; nothing is written back until Save.
import React, { useMemo, useState } from 'react';
import {
  ExternalLink,
  Eye,
  Monitor,
  Smartphone,
  LayoutGrid,
  Search,
  MoveVertical,
  Plus,
  GripVertical,
  MoreVertical,
  ChevronLeft,
  ChevronRight,
  CalendarClock,
  DollarSign,
  TrendingUp,
  Activity,
  Check,
} from 'lucide-react';
import {
  Collection,
  MerchProduct,
  fmtMoney,
  fmtStamp,
  fmtUtc,
  remainingParts,
  elapsedPct,
} from './collectionsData';
import ProductPicker from './ProductPicker';
import { EmptyRow, Pager, T, fmtInt } from './ui';
import { useCrumbs } from './Crumbs';

// ------------------------------------------------------------------ editor constants and props

interface Props {
  collection: Collection;
  showToast: (msg: string) => void;
  onCancel: () => void;
  onSave: (c: Collection) => void;
}

// Rows per page of the products matrix; the shared Pager gets the same denominator.
const PER_PAGE = 4;

// ------------------------------------------------------------------ matrix state and derived views

export default function CollectionEdit({ collection, showToast, onCancel, onSave }: Props) {
  // Local copy of the campaign's matrix: re-ranking and role edits live here until Save hands the record back.
  const [products, setProducts] = useState<MerchProduct[]>(collection.products);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pickerOpen, setPickerOpen] = useState(false);
  // Drag pair for re-ranking: the row being carried and the row currently under the cursor.
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropId, setDropId] = useState<string | null>(null);

  // Taxon options are whatever this campaign happens to contain, so the select never lists an empty category.
  const categories = useMemo(() => Array.from(new Set(products.map((p) => p.category))), [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (q && !`${p.name} ${p.sku}`.toLowerCase().includes(q)) return false;
      if (catFilter !== 'all' && p.category !== catFilter) return false;
      return true;
    });
  }, [products, search, catFilter]);

  // Same clamp-the-page approach as the list screen: a narrowing filter falls back to the last real page.
  const pageCount = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const safePage = Math.min(page, pageCount);
  const rows = filtered.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);

  // ------------------------------------------------------------------ reorder and role mutations

  // Drop handler: the dragged row is lifted out first (shifting later indexes down by one), then re-inserted at
  // the target's fresh index. There is no before/after half-card split here as on the list screen, so a row always
  // lands on the slot the target currently occupies.
  const move = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    setProducts((list) => {
      const from = list.findIndex((p) => p.id === dragId);
      if (from < 0) return list;
      const next = [...list];
      const [moved] = next.splice(from, 1);
      const to = next.findIndex((p) => p.id === targetId);
      next.splice(to, 0, moved);
      return next;
    });
    showToast('Merchandising rank updated · re-syncing to CDN placements.');
  };

  // Role edits mutate the row in place and are only persisted through the Save button.
  const setRole = (id: string, role: MerchProduct['role']) =>
    setProducts((list) => list.map((p) => (p.id === id ? { ...p, role } : p)));

  // ------------------------------------------------------------------ lifecycle and stock readouts

  // Both snapshots are computed once per render: unlike the create wizard there is no interval here, so the
  // countdown text only refreshes when something else re-renders the screen.
  const remaining = remainingParts(collection.end);
  const pct = elapsedPct(collection.start, collection.end);

  // Inventory bucket for the table's dot and label; 0 and <= 20 share the rose tone, >= 300 reads as a buffer.
  const stockTone = (p: MerchProduct) =>
    p.inventory === 0
      ? { label: 'Out of Stock', cls: 'text-rose-600', dot: 'bg-rose-500' }
      : p.inventory <= 20
      ? { label: 'Low Stock Alert', cls: 'text-rose-600', dot: 'bg-rose-500' }
      : p.inventory >= 300
      ? { label: 'High Buffer', cls: 'text-emerald-600', dot: 'bg-emerald-500' }
      : { label: 'In Stock', cls: 'text-emerald-600', dot: 'bg-emerald-500' };

  // Pinned breadcrumb trail: back to the list (cancel) with this campaign's title as the terminal crumb.
  useCrumbs([{ label: 'Collections', onClick: onCancel }, { label: `Edit ${collection.title}` }]);

  // ------------------------------------------------------------------ render

  return (
    <div className="space-y-6 pb-10 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Collections</h2>
          <p className="text-xs text-slate-500 mt-1 max-w-xl">
            Primary high-conversion promotional umbrella for mid-season clearance and luxury accessories.
          </p>
          <div className="flex items-center gap-4 mt-2 text-[11px]">
            <span className="flex items-center gap-1.5 text-slate-500">
              <CalendarClock className="w-3.5 h-3.5 text-[#094777]" />
              Auto-Archive Armed ({fmtUtc(collection.end)})
            </span>
            <span className="font-mono font-bold text-[#094777]">ID: {collection.campaignId}</span>
          </div>
        </div>
        <div className="flex gap-2 shrink-0">
          <button onClick={onCancel} className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer shadow-2xs">
            Cancel
          </button>
          {/* Save is the only write-back: the matrix and its count are re-spliced over the incoming record while
              schedule, creative and analytics pass through untouched */}
          <button
            onClick={() => onSave({ ...collection, products, skuCount: products.length })}
            className="px-4 py-2 bg-[#094777] text-white rounded-xl text-xs font-semibold hover:bg-[#07385e] cursor-pointer shadow-xs"
          >
            Save Changes
          </button>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-6 items-start">
        {/* ============ LEFT ============ */}
        <div className="col-span-12 xl:col-span-8 space-y-6">
          {/* Campaign Snapshot */}
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold text-[#094777] uppercase tracking-wider">Asset Distribution & Merchandising</span>
                <h3 className="text-lg font-bold text-slate-900 mt-1 max-w-sm leading-snug">Campaign Snapshot & Included Hero Assets</h3>
              </div>
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(`https://aethos.store/collection/${collection.slug}`);
                  showToast('Canonical collection URL copied.');
                }}
                className="flex items-start gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 text-[11px] font-semibold text-[#094777] hover:bg-slate-100 cursor-pointer max-w-[260px]"
              >
                <span className="break-all text-left">https://aethos.store/collection/{collection.slug}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5">
              <Snapshot label="MERCHANDISING EYEBROW" value={collection.eyebrow || '—'} />
              <Snapshot label="PRIMARY OFFER BADGE" value={collection.promoBadge || '—'} tone="text-rose-600 bg-rose-50 border-rose-100" />
              <Snapshot label="STOREFRONT PLACEMENT SCOPE" value={`${collection.placements.length} Active Display Position${collection.placements.length === 1 ? '' : 's'}`} />
            </div>

            <div className="mt-5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 font-semibold text-slate-700"><Monitor className="w-3.5 h-3.5" /> Desktop Hero Banner (1600 × 500 Active Production Master)</span>
                <span className="text-slate-400">WebP / 420 KB</span>
              </div>
              <div className="relative mt-2 rounded-xl overflow-hidden border border-slate-100">
                {collection.image ? (
                  <img src={collection.image} alt={collection.title} className="w-full h-56 object-cover" />
                ) : (
                  <div className="w-full h-56 flex items-center justify-center text-xs font-semibold text-slate-400 bg-slate-50">
                    No hero creative uploaded
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
                <span className="absolute top-3 right-3 text-[9px] font-bold text-white/90 bg-black/40 px-2 py-1 rounded">EDITORIAL BANNER 01</span>
                <div className="absolute bottom-0 inset-x-0 p-4 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-white text-sm font-extrabold leading-tight drop-shadow">{collection.title}</p>
                    <div className="flex gap-2 mt-2">
                      {/* First three ranked SKUs as caption chips; the split drops the '(Edition n)' suffix the
                          generated catalog rows carry so the chip stays short */}
                      {products.slice(0, 3).map((p) => (
                        <span key={p.id} className="text-[9px] text-white/85 bg-white/10 backdrop-blur px-1.5 py-0.5 rounded truncate max-w-[110px]">
                          {p.name.split('(')[0].trim()} · ${p.price.toFixed(0)}
                        </span>
                      ))}
                    </div>
                  </div>
                  <span className="text-[9px] font-bold text-slate-700 bg-white/90 rounded px-2 py-1 leading-tight">Primary Header<br />Target</span>
                </div>
              </div>
            </div>

            {/* Two secondary asset tiles; both fall back to the desktop hero when the campaign has no dedicated
                mobile or grid creative, and the status text is a fixed label rather than a measured state */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
              <AssetTile
                head={<><Smartphone className="w-3.5 h-3.5" /> Mobile Aspect Banner (800 × 1000)</>}
                status="Active"
                img={collection.mobileImage || collection.image}
                overlay="Responsive Viewport Crop"
              />
              <AssetTile
                head={<><LayoutGrid className="w-3.5 h-3.5" /> Grid Promo Tile (800 × 800)</>}
                status="Active"
                img={collection.gridImage || collection.image}
                overlay="Card Promo Placement"
              />
            </div>
          </section>

          {/* Included Products Matrix */}
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <h3 className="text-lg font-bold text-slate-900 leading-tight">Included<br className="hidden sm:block" /> Products Matrix</h3>
                <span className="text-[10px] font-bold text-[#094777] bg-[#094777]/10 rounded-lg px-2 py-1 mt-1 whitespace-nowrap">
                  {products.length} Products Assigned
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                    placeholder="Search in collection..."
                    className="w-48 pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]"
                  />
                </div>
                <select
                  value={catFilter}
                  onChange={(e) => { setCatFilter(e.target.value); setPage(1); }}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white text-slate-600 cursor-pointer focus:outline-none"
                >
                  <option value="all">All Categories</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <button
                  onClick={() => showToast('Bulk reorder mode active · drag any rank grip to re-sequence.')}
                  className="px-3 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer flex items-center gap-1.5"
                >
                  <MoveVertical className="w-3.5 h-3.5" /> Bulk Reorder
                </button>
                <button
                  onClick={() => setPickerOpen(true)}
                  className="px-3 py-2 bg-[#094777] text-white rounded-xl text-xs font-semibold hover:bg-[#07385e] cursor-pointer flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Open Assignment Picker
                </button>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 mt-2">Drag to rearrange prioritization ranking or filter SKUs by catalog taxons.</p>

            <div className="mt-4 rounded-xl border border-slate-200 overflow-hidden">
            <div className={T.scroll}>
              <table className={`${T.table} min-w-[620px]`}>
                <thead className={T.thead}>
                  <tr className={T.headRow}>
                    <th className={`${T.th} w-14`}>Rank</th>
                    <th className={T.th}>Product details / SKU</th>
                    <th className={`${T.th} w-32`}>Campaign pricing</th>
                    <th className={`${T.th} w-32`}>Inventory</th>
                    <th className={`${T.th} w-32`}>Merch role</th>
                    <th className={`${T.th} w-8`} />
                  </tr>
                </thead>
                <tbody className={T.tbody}>
                  {rows.length === 0 && (
                    <EmptyRow colSpan={6} title="No products in this collection match the filter." hint="Clear the search or taxon filter to see every assignment." onReset={() => { setSearch(''); setCatFilter('all'); }} />
                  )}
                  {rows.map((p) => {
                    // Rank is the position in the full matrix, not the page slice, so filters never renumber it.
                    const rank = products.findIndex((x) => x.id === p.id) + 1;
                    const tone = stockTone(p);
                    // The row itself is the drop zone: hovering it tints the target, and the carried row dims.
                    return (
                      <tr
                        key={p.id}
                        onDragOver={(e) => {
                          if (dragId && dragId !== p.id) {
                            e.preventDefault();
                            setDropId(p.id);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          move(p.id);
                          setDropId(null);
                        }}
                        className={`${T.row} ${
                          dropId === p.id && dragId !== p.id ? 'bg-[#094777]/5' : ''
                        } ${dragId === p.id ? 'opacity-40' : ''}`}
                      >
                        <td className={T.td}>
                          <div className="flex items-center gap-1.5">
                            <span
                              draggable
                              onDragStart={(e) => { setDragId(p.id); e.dataTransfer.effectAllowed = 'move'; }}
                              onDragEnd={() => { setDragId(null); setDropId(null); }}
                              className="text-slate-300 hover:text-[#094777] cursor-grab active:cursor-grabbing"
                              title="Drag to re-rank"
                            >
                              <GripVertical className="w-4 h-4" />
                            </span>
                            <span className="font-bold text-slate-500">#{String(rank).padStart(2, '0')}</span>
                          </div>
                        </td>
                        <td className={T.td}>
                          <div className="flex items-center gap-3">
                            <img src={p.image} alt={p.name} className="w-10 h-10 rounded-lg object-cover bg-slate-100" />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-800 truncate">{p.name}</p>
                              <p className="text-[10px] text-slate-400 font-mono">{p.sku}</p>
                            </div>
                          </div>
                        </td>
                        {/* Discount is derived per row from the two prices (no stored field), so compareAt doubles
                            as the strike-through anchor */}
                        <td className={T.td}>
                          <div className="font-bold text-slate-900">${p.price.toFixed(2)}</div>
                          <div className="flex items-center gap-1.5 text-[10px]">
                            <span className="text-slate-400 line-through">${p.compareAt.toFixed(2)}</span>
                            <span className="font-bold text-rose-600">-{Math.round((1 - p.price / p.compareAt) * 100)}%</span>
                          </div>
                        </td>
                        <td className={T.td}>
                          <div className="font-semibold text-slate-800">{p.inventory} units</div>
                          <div className={`flex items-center gap-1 text-[10px] font-semibold ${tone.cls}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${tone.dot}`} />
                            {tone.label}
                          </div>
                        </td>
                        <td className={T.td}>
                          <select
                            value={p.role}
                            onChange={(e) => setRole(p.id, e.target.value as MerchProduct['role'])}
                            className={`text-[10px] font-bold rounded-lg px-2 py-1 border cursor-pointer focus:outline-none ${
                              p.role === 'Primary Hero'
                                ? 'bg-[#094777]/10 text-[#094777] border-[#094777]/20'
                                : p.role === 'Secondary Hero'
                                ? 'bg-violet-50 text-violet-700 border-violet-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            <option>Primary Hero</option>
                            <option>Secondary Hero</option>
                            <option>Standard</option>
                          </select>
                        </td>
                        <td className={T.td}>
                          <button
                            onClick={() => showToast(`Row actions for ${p.sku}: duplicate, unassign, or override pricing.`)}
                            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className={T.foot}>
              <span className={T.footText}>
                Showing {filtered.length === 0 ? 0 : (safePage - 1) * PER_PAGE + 1} – {Math.min(safePage * PER_PAGE, filtered.length)} of{' '}
                {fmtInt(filtered.length)} configured products
              </span>
              <Pager page={safePage} pages={pageCount} onChange={setPage} variant="chevrons" />
            </div>
            </div>
          </section>
        </div>

        {/* ============ RIGHT RAIL ============ */}
        <div className="col-span-12 xl:col-span-4 space-y-6 xl:sticky xl:top-6">
          {/* Lifecycle */}
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Lifecycle State</span>
            <h3 className="text-sm font-bold text-slate-900 mt-0.5">Active Time Window</h3>
            <div className="mt-4 space-y-2">
              {/* Start line hardcodes '00:00 UTC' beside a fmtStamp that drops the time; the end line uses fmtUtc
                  and so shows the real stored minutes */}
              <div className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-100 px-3 py-2.5 text-[11px]">
                <span className="text-slate-500">Start Date</span>
                <span className="font-semibold text-slate-800">{fmtStamp(collection.start)} 00:00 UTC</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-100 px-3 py-2.5 text-[11px]">
                <span className="text-slate-500">End Date</span>
                <span className="font-semibold text-rose-600">{fmtUtc(collection.end)}</span>
              </div>
            </div>
            <div className="mt-4">
              <div className="flex items-center justify-between text-[11px] mb-1.5">
                <span className="font-bold text-slate-700">{remaining.days} Days, {remaining.hours} Hours Left</span>
                <span className="font-bold text-[#094777]">{pct}% Elapsed</span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-[#094777] transition-all duration-500" style={{ width: `${pct}%` }} />
              </div>
            </div>
            <div className="mt-4 rounded-xl bg-slate-50 border border-slate-100 p-3.5">
              <span className="flex items-center gap-2 text-[11px] font-bold text-slate-800">
                <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center"><Check className="w-3 h-3" /></span>
                Auto-Move to History on Expiry
              </span>
              <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                Upon expiration, this collection will automatically delist from all {collection.placements.length} storefront placements, unbind promotional tags, and save an immutable snapshot in Collection History.
              </p>
            </div>
          </section>

          {/* Placements */}
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Live Injection</span>
            <h3 className="text-sm font-bold text-slate-900 mt-0.5 leading-tight">Storefront Placements</h3>
            <div className="mt-4 space-y-2">
              {/* Glyph is chosen by position index, not by placement name, so a fourth entry reuses the third */}
              {collection.placements.map((p, i) => (
                <div key={p.name} className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-3">
                  <span className="w-7 h-7 rounded-lg bg-white border border-slate-200 text-[#094777] flex items-center justify-center shrink-0">
                    {i === 0 ? <Monitor className="w-3.5 h-3.5" /> : i === 1 ? <LayoutGrid className="w-3.5 h-3.5" /> : <TrendingUp className="w-3.5 h-3.5" />}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-bold text-slate-800">{p.name}</p>
                    <p className="text-[10px] text-slate-500">{p.sub}</p>
                  </div>
                  <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-600 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Active
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Metrics */}
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
            <div className="flex items-start justify-between">
              <div className="flex items-start gap-2">
                <Activity className="w-4 h-4 text-[#094777] mt-0.5" />
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Real-Time Metrics</span>
                  <h3 className="text-sm font-bold text-slate-900 leading-tight">Campaign<br />Performance Lift</h3>
                </div>
              </div>
              <span className="text-[10px] text-slate-400 text-right leading-tight">Last updated<br />5m ago</span>
            </div>

            {/* Revenue is whole LKR through fmtMoney; the velocity card under it quotes a hardcoded USD peak, and
                the conversion delta beside it is static text rather than a measured lift */}
            <div className="mt-4 space-y-2">
              <Metric icon={<DollarSign className="w-3.5 h-3.5" />} label="GENERATED REVENUE" value={fmtMoney(collection.revenue)} tone="bg-emerald-50 text-emerald-600" />
              <Metric icon={<Eye className="w-3.5 h-3.5" />} label="STOREFRONT IMPRESSIONS" value={collection.impressions.toLocaleString('en-US')} tone="bg-slate-100 text-slate-600" />
              <div className="flex items-start justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5">
                <div>
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Conversion Rate</span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-lg font-extrabold text-slate-900">{collection.conv.toFixed(1)}%</span>
                    <span className="text-[10px] font-bold text-emerald-600">↑+1.2%</span>
                  </div>
                  <span className="text-[10px] text-slate-400">vs. store baseline</span>
                </div>
                <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center"><TrendingUp className="w-3.5 h-3.5" /></span>
              </div>
            </div>

            <div className="mt-2 rounded-xl border border-slate-100 bg-slate-50/60 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-600">Daily GMV Velocity</span>
                <span className="text-[11px] font-bold text-slate-900">$12.4k Peak</span>
              </div>
              <Sparkline />
            </div>
          </section>
        </div>
      </div>

      {/* Same shared picker as the wizard; appends only the SKUs this matrix does not already carry, so re-opening
          it cannot duplicate a line, and the assignment lands locally until Save */}
      <ProductPicker
        open={pickerOpen}
        linkedSkus={products.map((p) => p.sku)}
        onClose={() => setPickerOpen(false)}
        onAssign={(picked) => {
          setProducts((list) => [...list, ...picked.filter((p) => !list.some((x) => x.sku === p.sku))]);
          setPickerOpen(false);
          showToast(`${picked.length} SKU(s) added to the collection matrix.`);
        }}
      />
    </div>
  );
}

// ------------------------------------------------------------------ detail subcomponents

// Snapshot stat tile; `tone` replaces the whole card palette, so the offer badge is the only tinted one.
function Snapshot({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className={`rounded-xl border px-3.5 py-3 ${tone ?? 'bg-white border-slate-200 text-slate-900'}`}>
      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{label}</span>
      <div className="text-xs font-extrabold mt-1">{value}</div>
    </div>
  );
}

// Secondary creative slot; `img` arrives already resolved to the fallback hero by the caller.
function AssetTile({ head, status, img, overlay }: { head: React.ReactNode; status: string; img?: string; overlay: string }) {
  return (
    <div>
      <div className="flex items-center justify-between text-[11px] mb-2">
        <span className="flex items-center gap-1.5 font-semibold text-slate-700">{head}</span>
        <span className="text-slate-400">{status}</span>
      </div>
      <div className="relative rounded-xl overflow-hidden border border-slate-100">
        {img ? (
          <img src={img} alt={overlay} className="w-full h-40 object-cover" />
        ) : (
          <div className="w-full h-40 flex items-center justify-center text-[11px] font-semibold text-slate-400 bg-slate-50">
            No creative uploaded
          </div>
        )}
        <span className="absolute bottom-2 left-2 text-[9px] font-bold text-white bg-black/55 px-2 py-0.5 rounded">{overlay}</span>
      </div>
    </div>
  );
}

// Labelled metric row; `value` is pre-formatted by the caller, so unit choice lives at the call site.
function Metric({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: string }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5">
      <div>
        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{label}</span>
        <div className="text-base font-extrabold text-slate-900">{value}</div>
      </div>
      <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${tone}`}>{icon}</span>
    </div>
  );
}

// Decorative GMV sparkline drawn from a fixed 20-point series; the gradient id is global to the page.
function Sparkline() {
  const pts = [4, 9, 6, 12, 8, 16, 11, 20, 15, 24, 19, 28, 22, 30, 26, 34, 24, 30, 18, 26];
  const w = 260;
  const h = 56;
  // Peak of the series is the scale reference, so the tallest point always touches the top of the band.
  const max = Math.max(...pts);
  // x steps evenly across the viewBox; y inverts the value and reserves 8px of headroom above the line.
  const step = w / (pts.length - 1);
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)},${(h - (p / max) * (h - 8)).toFixed(1)}`).join(' ');
  // The fill path reuses the line and closes it down to the baseline at both ends.
  const area = `${line} L${w},${h} L0,${h} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-14 mt-2">
      <defs>
        <linearGradient id="gmvfill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#094777" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#094777" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#gmvfill)" />
      <path d={line} fill="none" stroke="#094777" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
