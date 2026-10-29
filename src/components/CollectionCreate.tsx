// Create-collection wizard, mounted by Collections.tsx when its local route is 'create' (Add New Collection).
// Two columns: a four-section form on the left (details, schedule, creative, product assignment) and a live
// storefront simulation plus schedule diagnostics and a readiness checklist on the right. Nothing is stored until
// Publish / Save as Draft hand a built Collection to the parent; SKUs are seeded through collectionsData.ts.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Eye,
  Monitor,
  Smartphone,
  Copy,
  Check,
  Clock,
  Calendar,
  Zap,
  Flame,
  CalendarRange,
  Crosshair,
  UploadCloud,
  Image as ImageIcon,
  Bold,
  Italic,
  Underline,
  List,
  Link2,
  ShoppingCart,
  Sparkles,
  CheckCircle2,
  Circle,
  MinusCircle,
  Save,
  Rocket,
  X,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  Collection,
  MerchProduct,
  DAY,
  slugify,
  remainingParts,
  nextCampaignId,
} from './collectionsData';
import ProductPicker from './ProductPicker';
import { useCrumbs } from './Crumbs';
import mugImg from '../assets/images/product_matcha_jar_1792472407247.jpg';
import carafeImg from '../assets/images/product_perfume_bottle_1792472406969.jpg';

interface Props {
  live: Collection[];
  showToast: (msg: string) => void;
  onCancel: () => void;
  onPublish: (c: Collection) => void;
}

// ------------------------------------------------------------------ schedule field helpers and tint presets

// Epoch ms -> 'YYYY-MM-DD' for <input type=date>, in the browser's local calendar.
const toDateInput = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
// Epoch ms -> 'HH:MM' for <input type=time>, also local rather than the UTC the section headings advertise.
const toTimeInput = (t: number) => {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
// The inverse of the two above: the pair of strings is stitched back into one epoch ms, as local time.
const combine = (date: string, time: string) => {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  // The month field is 1-based while the Date constructor's month argument is 0-based.
  return new Date(y, m - 1, d, hh, mm).getTime();
};

// The four accent chips; the hex is what lands in Collection.tint and paints the simulation's ribbons.
const SWATCHES = [
  { hex: '#094777', name: 'Aéthos Navy' },
  { hex: '#ea580c', name: 'Ember Orange' },
  { hex: '#059669', name: 'Verdant' },
  { hex: '#7c3aed', name: 'Iris Violet' },
];

// ------------------------------------------------------------------ wizard state

export default function CollectionCreate({ live, showToast, onCancel, onPublish }: Props) {
  // Editorial fields; every one of them is mirrored live into the storefront simulation on the right rail.
  const [title, setTitle] = useState('');
  const [eyebrow, setEyebrow] = useState('');
  const [promo, setPromo] = useState('');
  // Manual slug and its latch; no control in this wizard writes either one.
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [synopsis, setSynopsis] = useState('');
  const [enforced, setEnforced] = useState(true);
  // Start/end are held as separate date and time strings, then combined only when read.
  const [startStr, setStartStr] = useState(toDateInput(Date.now()));
  const [startTime, setStartTime] = useState('00:00');
  const [endStr, setEndStr] = useState(toDateInput(Date.now() + 7 * DAY));
  const [endTime, setEndTime] = useState('23:59');
  const [preset, setPreset] = useState<'flash' | 'weekend' | 'monthly' | 'custom'>('custom');
  // Expiration pipeline choice; surfaced in the archive-vs-draft copy but never written onto the record.
  const [expiration, setExpiration] = useState<'history' | 'soft'>('history');
  const [tint, setTint] = useState('#094777');
  // Uploaded creatives held as local object URLs (null until a file lands); only the hero feeds the readiness gate.
  const [heroImg, setHeroImg] = useState<string | null>(null);
  const [gridImg, setGridImg] = useState<string | null>(null);
  const [products, setProducts] = useState<MerchProduct[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [frame, setFrame] = useState<'desktop' | 'mobile'>('desktop');
  // Once-per-second heartbeat that only exists to re-render the countdown; see the data-tick anchor below.
  const [tick, setTick] = useState(Date.now());

  // Hidden file inputs the dropzones click on their behalf, plus the textarea the markdown toolbar reads.
  const heroInput = useRef<HTMLInputElement>(null);
  const gridInput = useRef<HTMLInputElement>(null);
  const synopsisRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const id = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // ------------------------------------------------------------------ derived schedule

  const start = combine(startStr, startTime);
  const end = combine(endStr, endTime);
  const durationDays = Math.max(0, Math.round((end - start) / DAY));
  // Slug used by the URL preview, the readiness check and the saved record: the typed value would take over once
  // slugTouched latches, but no control in this wizard sets it, so this always stays slugify(title).
  const effectiveSlug = slugTouched ? slug : slugify(title);
  // A start date equal to today's local date is advertised as an immediate launch.
  const isToday = startStr === toDateInput(Date.now());

  // Recomputed from the wall clock on every render, which is why the interval above has to keep rendering.
  const countdown = remainingParts(end);

  // Presets rewrite only the end pair (start stays put) and stamp the exact instant `days` out.
  const applyPreset = (kind: 'flash' | 'weekend' | 'monthly') => {
    setPreset(kind);
    const days = kind === 'flash' ? 1 : kind === 'weekend' ? 3 : 30;
    const e = Date.now() + days * DAY;
    setEndStr(toDateInput(e));
    setEndTime(toTimeInput(e));
  };

  // ------------------------------------------------------------------ readiness checklist

  // The four gates behind the 'x of 4 Complete' meter. Hero assets are marked optional yet still count towards the
  // total, and the schedule gate ANDs the enforcement toggle with the span, so switching enforcement off can never
  // reach 4 of 4.
  const readiness = useMemo(() => {
    const items = [
      {
        label: 'Title & Canonical Slug',
        done: title.trim().length > 0 && effectiveSlug.length > 0,
        pending: 'Pending',
      },
      {
        label: 'Time Limitation & Schedule',
        done: enforced && end > start,
        pending: 'Pending',
      },
      {
        label: 'Hero Banner Assets',
        done: !!heroImg,
        optional: true,
        pending: 'Optional',
      },
      {
        label: 'Product Catalog SKUs',
        done: products.length > 0,
        pending: `${products.length} Linked`,
      },
    ];
    return { items, complete: items.filter((i) => i.done).length };
  }, [title, effectiveSlug, enforced, start, end, heroImg, products.length]);

  // ------------------------------------------------------------------ asset upload and markdown toolbar

  // First file only, rejected unless the MIME starts with image/; the "upload" is a local blob URL handed to the
  // setter, which is what the dropzone and the storefront simulation both render.
  const pickFile = (files: FileList | null, set: (url: string) => void, kind: string) => {
    const file = files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast(`${kind} must be a PNG, JPG or WebP image.`);
      return;
    }
    set(URL.createObjectURL(file));
    showToast(`${kind} uploaded · preview rendered in storefront simulation.`);
  };

  // Markdown toolbar: the selection lives on the DOM textarea rather than in state, so it is read through the ref,
  // the wrapper is spliced around it, and the caret is restored a frame later once React has committed the value.
  const wrapSelection = (before: string, after = before) => {
    const el = synopsisRef.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e, value } = el;
    const next = value.slice(0, s) + before + value.slice(s, e) + after + value.slice(e);
    setSynopsis(next);
    // The restored range shifts by the opening marker's length only, so it re-highlights the wrapped text and
    // leaves any closing marker (the link button appends '](https://)') outside the selection to be typed over.
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + before.length, e + before.length);
    });
  };

  // ------------------------------------------------------------------ record assembly and save guards

  // Snapshot of the whole form into a Collection. The id is a base36 timestamp, the campaign code comes from the
  // parent's live list, and status only drives the badge/headline pair - analytics always start at zero, the slot
  // type is fixed to Standard Grid Curation, and a missing hero degrades to an empty string (the 'No creative'
  // placeholder) rather than blocking the save. skuCount is the matrix length and the OOS figure inside skuNote is
  // the count of rows with inventory 0; eyebrow/promo fall back to their demo copy when left blank.
  const build = (status: Collection['status']): Collection => ({
    id: `col-new-${Date.now().toString(36)}`,
    campaignId: nextCampaignId(live),
    title: title.trim() || 'Untitled Collection',
    slug: effectiveSlug || 'untitled-collection',
    slotType: 'Standard Grid Curation',
    badge: status === 'active' ? 'Just Published' : 'Draft',
    badgeTone: status === 'active' ? 'bg-emerald-600 text-white' : 'bg-slate-500 text-white',
    status,
    image: heroImg || '',
    gridImage: gridImg || undefined,
    start,
    end,
    headline:
      status === 'active'
        ? 'Campaign live · Countdown timer active · All SKUs indexed and serving in grid slots'
        : 'Saved as draft · Awaiting schedule confirmation before activation',
    skuCount: products.length,
    skuNote: `Products Assigned (${products.filter((p) => p.inventory === 0).length} OOS)`,
    revenue: 0,
    conv: 0,
    eyebrow: eyebrow.trim() || 'LIMITED EDITION',
    promoBadge: promo.trim() || '30% OFF STOREWIDE',
    synopsis,
    tint,
    placements: [{ name: 'Homepage Hero Carousel', sub: 'Priority Slot #1 (Primary Impression)' }],
    products,
    impressions: 0,
  });

  // Publish guard: a title is mandatory and the span must run forward. Status then splits on the start instant -
  // a window that already began goes straight to the live rails, a future one joins the scheduled queue.
  const handlePublish = () => {
    if (!title.trim()) {
      showToast('Collection title is required before publishing.');
      return;
    }
    if (end <= start) {
      showToast('End date must be after the start date.');
      return;
    }
    const c = build(start <= Date.now() ? 'active' : 'scheduled');
    onPublish(c);
    showToast(`"${c.title}" published to ${c.status === 'active' ? 'live storefront rails' : 'scheduled queue'}.`);
  };

  // Draft guard is only the title: an inverted or elapsed window still saves, and build('scheduled') is what the
  // list uses for anything inactive, so a draft and a future campaign share one status.
  const handleDraft = () => {
    if (!title.trim()) {
      showToast('Collection title is required before saving a draft.');
      return;
    }
    const c = build('scheduled');
    onPublish(c);
    showToast(`"${c.title}" saved as draft.`);
  };

  const simProducts = products.slice(0, 2);

  // Pinned breadcrumb trail: back to the list (cancel) with 'Create new collection' as the terminal crumb.
  useCrumbs([{ label: 'Collections', onClick: onCancel }, { label: 'Create new collection' }]);

  // ------------------------------------------------------------------ render (two-column wizard)

  return (
    <div className="space-y-6 pb-10 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Create New Collection</h2>
          <p className="text-xs text-slate-500 mt-1 max-w-md">
            Define merchandised curation rules, campaign duration, auto-archival behavior, and visual assets.
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          <button onClick={onCancel} className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer shadow-2xs">
            Cancel
          </button>
          <button onClick={handleDraft} className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer shadow-2xs flex items-center gap-2">
            <Save className="w-3.5 h-3.5" />
            Save as Draft
          </button>
          <button onClick={handlePublish} className="px-4 py-2 bg-[#094777] text-white rounded-xl text-xs font-semibold hover:bg-[#07385e] cursor-pointer shadow-xs flex items-center gap-2">
            <Rocket className="w-3.5 h-3.5" />
            Publish Collection
          </button>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-6 items-start">
        {/* ============ LEFT: FORM ============ */}
        <div className="col-span-12 xl:col-span-8 space-y-6">
          {/* Core Merchandising Details */}
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6">
            <div className="flex items-start justify-between">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Core Merchandising Details</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">Storefront indexing, titles, and localized customer-facing hooks.</p>
                </div>
              </div>
              <span className="text-[9px] font-bold text-[#094777] tracking-wider">REQUIRED</span>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">Collection Title <span className="text-rose-500">*</span></label>
                  <span className="text-[10px] text-slate-400">{title.length} / 60</span>
                </div>
                <input
                  value={title}
                  maxLength={60}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Autumn Equinox Curated Essentials"
                  className="w-full px-3.5 py-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Campaign Eyebrow / Subtitle</label>
                  <input
                    value={eyebrow}
                    onChange={(e) => setEyebrow(e.target.value)}
                    placeholder="E.G., LIMITED EDITION DROPS"
                    className="w-full px-3.5 py-2.5 text-xs uppercase border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777] placeholder:normal-case"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Promo Headline & Ribbon Badge</label>
                  <div className="relative">
                    <input
                      value={promo}
                      onChange={(e) => setPromo(e.target.value)}
                      placeholder="e.g., 30% OFF STOREWIDE"
                      className="w-full px-3.5 py-2.5 pr-9 text-xs border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]"
                    />
                    <TagIcon className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
              </div>

              <div>
                {/* Read-only mirror of effectiveSlug with a copy affordance; there is no text field to override it */}
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Storefront Canonical URL Slug</label>
                <div className="flex items-center gap-2 px-3.5 py-2.5 border border-slate-200 rounded-xl bg-slate-50/70">
                  <span className="text-[11px] text-slate-400 shrink-0">https://aethos.store/collection/</span>
                  <span className="text-[11px] font-bold text-[#094777] truncate">{effectiveSlug || 'collection-slug'}</span>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(`https://aethos.store/collection/${effectiveSlug || 'collection-slug'}`);
                      showToast('Canonical URL copied to clipboard.');
                    }}
                    className="ml-auto text-slate-400 hover:text-[#094777] cursor-pointer shrink-0"
                    title="Copy URL"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 mt-1.5">Automated URL rewrite active. Updates dynamically with campaign title changes.</p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">Merchandising Editorial Synopsis</label>
                  <span className="text-[10px] text-slate-400">Markdown supported</span>
                </div>
                <div className="border border-slate-200 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-[#094777]/15 focus-within:border-[#094777]">
                  <div className="flex items-center gap-1 px-2 py-1.5 border-b border-slate-100 bg-slate-50/60">
                    <button onClick={() => wrapSelection('**')} title="Bold" className="p-1.5 rounded hover:bg-white text-slate-500 cursor-pointer"><Bold className="w-3.5 h-3.5" /></button>
                    <button onClick={() => wrapSelection('*')} title="Italic" className="p-1.5 rounded hover:bg-white text-slate-500 cursor-pointer"><Italic className="w-3.5 h-3.5" /></button>
                    <button onClick={() => wrapSelection('__')} title="Underline" className="p-1.5 rounded hover:bg-white text-slate-500 cursor-pointer"><Underline className="w-3.5 h-3.5" /></button>
                    <button onClick={() => wrapSelection('\n- ', '')} title="Bullet list" className="p-1.5 rounded hover:bg-white text-slate-500 cursor-pointer"><List className="w-3.5 h-3.5" /></button>
                    <button onClick={() => wrapSelection('[', '](https://)')} title="Link" className="p-1.5 rounded hover:bg-white text-slate-500 cursor-pointer"><Link2 className="w-3.5 h-3.5" /></button>
                    <span className="ml-2 text-[10px] text-slate-400">Rich editor preview ready</span>
                  </div>
                  <textarea
                    ref={synopsisRef}
                    value={synopsis}
                    onChange={(e) => setSynopsis(e.target.value)}
                    rows={5}
                    placeholder="Write compelling editorial copy explaining the story behind this curation..."
                    className="w-full px-3.5 py-3 text-xs resize-none focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Time Limitation */}
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#094777] text-white flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Time Limitation & Automated Archival Schedule</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5 max-w-md">
                    Automatically delist from the storefront and move this campaign into Collection History once the scheduled duration ends.
                  </p>
                </div>
              </div>
              {/* Enforcement switch: off dims and blocks the whole schedule block below, and it also fails the
                  schedule gate on the readiness rail rather than disabling validation */}
              <button onClick={() => setEnforced(!enforced)} className="flex items-center gap-2 shrink-0 cursor-pointer">
                <span className={`w-10 h-5.5 rounded-full p-0.5 transition-colors ${enforced ? 'bg-slate-900' : 'bg-slate-200'}`} style={{ height: 22 }}>
                  <span className={`block w-4.5 h-4.5 bg-white rounded-full shadow transition-transform ${enforced ? 'translate-x-4' : ''}`} style={{ width: 18, height: 18 }} />
                </span>
                <span className="text-xs font-semibold text-slate-700">Enforced</span>
              </button>
            </div>

            <div className={`mt-5 space-y-5 transition-opacity ${enforced ? '' : 'opacity-40 pointer-events-none'}`}>
              {/* Typing into any of these four fields drops the preset chip back to Custom */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800"><Clock className="w-3.5 h-3.5 text-slate-400" /> Start Date & Time (UTC)</span>
                    {isToday && <span className="text-[9px] font-bold text-emerald-600 leading-tight">Immediate /<br />Today</span>}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input type="date" value={startStr} onChange={(e) => { setStartStr(e.target.value); setPreset('custom'); }} className="px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50/60 focus:outline-none focus:ring-2 focus:ring-[#094777]/15" />
                    <input type="time" value={startTime} onChange={(e) => { setStartTime(e.target.value); setPreset('custom'); }} className="px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50/60 focus:outline-none focus:ring-2 focus:ring-[#094777]/15" />
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800"><Calendar className="w-3.5 h-3.5 text-rose-500" /> End Date & Expiry Time (UTC)</span>
                    <span className="text-[9px] font-bold text-slate-500 leading-tight text-right">Duration: <span className="text-[#094777]">{durationDays} Days</span></span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input type="date" value={endStr} onChange={(e) => { setEndStr(e.target.value); setPreset('custom'); }} className="px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50/60 focus:outline-none focus:ring-2 focus:ring-[#094777]/15" />
                    <input type="time" value={endTime} onChange={(e) => { setEndTime(e.target.value); setPreset('custom'); }} className="px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50/60 focus:outline-none focus:ring-2 focus:ring-[#094777]/15" />
                  </div>
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Quick Duration Presets</span>
                <div className="flex flex-wrap items-center gap-2 mt-2">
                  <PresetBtn active={preset === 'flash'} onClick={() => applyPreset('flash')} icon={<Zap className="w-3.5 h-3.5 text-amber-500" />} label="+24 Hours (Flash)" />
                  <PresetBtn active={preset === 'weekend'} onClick={() => applyPreset('weekend')} icon={<Flame className="w-3.5 h-3.5 text-rose-500" />} label="+3 Days (Weekend)" />
                  <PresetBtn active={preset === 'monthly'} onClick={() => applyPreset('monthly')} icon={<CalendarRange className="w-3.5 h-3.5 text-slate-500" />} label="+30 Days (Monthly)" />
                  <PresetBtn active={preset === 'custom'} onClick={() => setPreset('custom')} icon={<Crosshair className="w-3.5 h-3.5" />} label="Custom Target" solid />
                </div>
              </div>

              {/* Radio-style pair; the pick is held in state only and never written onto the published record */}
              <div>
                <span className="text-xs font-bold text-slate-800">Automated Expiration Pipeline</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
                  <PipelineCard
                    selected={expiration === 'history'}
                    onClick={() => setExpiration('history')}
                    title="Move to Collection History"
                    body="Delists collection, strips storefront links, and safely stores all product links & analytics snapshots in Collection History for future seasonal re-use."
                  />
                  <PipelineCard
                    selected={expiration === 'soft'}
                    onClick={() => setExpiration('soft')}
                    title="Soft Unpublish"
                    body="Converts collection back to standard unlisted Draft without sending telemetry snapshots to the archival log warehouse."
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Storefront Creative */}
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6">
            <div className="flex items-start justify-between">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                  <ImageIcon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Storefront Creative & Banners</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">High-fidelity imagery for storefront heroes and responsive catalog grid promos.</p>
                </div>
              </div>
              <span className="text-[10px] text-slate-400">Optional Assets</span>
            </div>

            {/* Each dropzone click opens the hidden file input declared beside it, so the drop and the browse
                paths share one pickFile handler; the pixel hints are label text only and are never measured */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5">
              <Dropzone
                label="Desktop Hero Banner"
                hint="1600 × 500 px • PNG, WebP up to 8MB"
                icon={<UploadCloud className="w-6 h-6" />}
                preview={heroImg}
                onPick={() => heroInput.current?.click()}
                onFiles={(f) => pickFile(f, setHeroImg, 'Desktop hero banner')}
                onClear={() => setHeroImg(null)}
              />
              <input ref={heroInput} type="file" accept="image/*" className="hidden" onChange={(e) => pickFile(e.target.files, setHeroImg, 'Desktop hero banner')} />
              <Dropzone
                label="Grid Promo Tile"
                hint="750 × 420 px • JPG, PNG up to 4MB"
                icon={<ImageIcon className="w-6 h-6" />}
                preview={gridImg}
                onPick={() => gridInput.current?.click()}
                onFiles={(f) => pickFile(f, setGridImg, 'Grid promo tile')}
                onClear={() => setGridImg(null)}
              />
              <input ref={gridInput} type="file" accept="image/*" className="hidden" onChange={(e) => pickFile(e.target.files, setGridImg, 'Grid promo tile')} />
            </div>

            {/* Swatches and the free-text field drive the same tint state; the guard accepts a partial hex while it
                is being typed and simply ignores anything else, so an invalid edit leaves the old value in place */}
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="flex-1">
                <span className="text-xs font-bold text-slate-800">Campaign Mood & Storefront Tint Accent</span>
                <p className="text-[11px] text-slate-500 mt-0.5">Applies subtle typographic accent tint and badge styling on the consumer site.</p>
              </div>
              <div className="flex items-center gap-2">
                {SWATCHES.map((s) => (
                  <button
                    key={s.hex}
                    title={s.name}
                    onClick={() => setTint(s.hex)}
                    className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${tint === s.hex ? 'ring-2 ring-offset-2 ring-slate-800 scale-110' : 'hover:scale-105'}`}
                    style={{ background: s.hex }}
                  />
                ))}
                <span className="w-px h-6 bg-slate-200 mx-1" />
                <input
                  value={tint}
                  onChange={(e) => /^#[0-9a-fA-F]{0,6}$/.test(e.target.value) && setTint(e.target.value)}
                  className="w-20 px-2 py-1.5 text-[11px] font-mono border border-slate-200 rounded-lg bg-white focus:outline-none"
                  placeholder="#000000"
                />
                <span className="text-[10px] text-slate-400">Custom<br />Hex</span>
              </div>
            </div>
          </section>

          {/* Included Products Selection */}
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6">
            <div className="flex items-start justify-between">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                  <ShoppingCart className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Included Products Selection</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">Link SKUs explicitly or configure dynamic merchandising conditions.</p>
                </div>
              </div>
              <span className={`text-[10px] font-bold px-2 py-1 rounded-lg ${products.length ? 'bg-[#094777]/10 text-[#094777]' : 'bg-slate-100 text-slate-500'}`}>
                {products.length} Products Linked
              </span>
            </div>

            {/* Two shapes of the same section: an empty state offering picker-or-rules, then the linked list with
                re-run and clear actions. Both rule buttons replace or extend the matrix from the stub matcher at
                the foot of this file, deduping on SKU rather than id so catalog repeats collapse */}
            {products.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 p-10 text-center">
                <ShoppingCart className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-800 mt-3">No products assigned to this collection yet</p>
                <p className="text-[11px] text-slate-500 mt-1 max-w-sm mx-auto">
                  Hand-pick individual catalog SKUs or define automated rules based on tags, stock threshold, or profit margin.
                </p>
                <div className="flex items-center justify-center gap-2 mt-5">
                  <button onClick={() => setPickerOpen(true)} className="px-4 py-2 bg-[#094777] text-white rounded-xl text-xs font-semibold hover:bg-[#07385e] cursor-pointer flex items-center gap-2">
                    <Plus className="w-3.5 h-3.5" /> Open Product Assignment Picker
                  </button>
                  <button
                    onClick={() => {
                      const matched = CATALOG_RULE_MATCH();
                      setProducts(matched);
                      showToast(`Smart rules matched ${matched.length} SKUs (margin > 40%, in stock, tagged seasonal).`);
                    }}
                    className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer flex items-center gap-2"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Use Smart Dynamic Rules
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-5">
                <div className="flex items-center gap-2 flex-wrap">
                  <button onClick={() => setPickerOpen(true)} className="px-3.5 py-2 bg-[#094777] text-white rounded-xl text-xs font-semibold hover:bg-[#07385e] cursor-pointer flex items-center gap-2">
                    <Plus className="w-3.5 h-3.5" /> Add Products
                  </button>
                  <button
                    onClick={() => {
                      setProducts((p) => [...p, ...CATALOG_RULE_MATCH().filter((n) => !p.some((x) => x.sku === n.sku))]);
                      showToast('Dynamic rules re-evaluated against live catalog.');
                    }}
                    className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer flex items-center gap-2"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Re-run Smart Rules
                  </button>
                  <button onClick={() => { setProducts([]); showToast('All linked SKUs removed from draft.'); }} className="ml-auto px-3 py-2 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer flex items-center gap-1.5">
                    <Trash2 className="w-3.5 h-3.5" /> Clear all
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {products.map((p) => (
                    <div key={p.id} className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-100 bg-slate-50/50">
                      <img src={p.image} alt={p.name} className="w-9 h-9 rounded-lg object-cover bg-white shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-semibold text-slate-800 truncate">{p.name}</p>
                        <p className="text-[10px] text-slate-400 font-mono">{p.sku}</p>
                      </div>
                      <span className="text-[11px] font-bold text-slate-700">${p.price.toFixed(2)}</span>
                      <button onClick={() => setProducts((list) => list.filter((x) => x.id !== p.id))} className="text-slate-400 hover:text-rose-600 cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* ============ RIGHT RAIL ============ */}
        <div className="col-span-12 xl:col-span-4 space-y-6 xl:sticky xl:top-6">
          {/* Live Storefront Simulation */}
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#094777]" />
                <h3 className="text-sm font-bold text-slate-900 leading-tight">Live Storefront<br className="sm:hidden" /> Simulation</h3>
              </div>
              <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-1">
                <button onClick={() => setFrame('desktop')} className={`p-1.5 rounded-md cursor-pointer ${frame === 'desktop' ? 'bg-white shadow-xs text-[#094777]' : 'text-slate-400'}`} title="Desktop frame">
                  <Monitor className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => setFrame('mobile')} className={`p-1.5 rounded-md cursor-pointer ${frame === 'mobile' ? 'bg-white shadow-xs text-[#094777]' : 'text-slate-400'}`} title="Mobile frame">
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Frame toggle only narrows the column below it; the hero keeps its 16/10 box either way, and the
                empty states are the demo title/promo rather than blanks */}
            <div className={`mx-auto mt-4 transition-all ${frame === 'mobile' ? 'max-w-[220px]' : ''}`}>
              <div className="relative rounded-xl overflow-hidden bg-slate-900 aspect-[16/10]">
                {heroImg ? (
                  <img src={heroImg} alt="Hero preview" className="absolute inset-0 w-full h-full object-cover opacity-80" />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-[#0b2a4a] via-[#123c63] to-[#094777]" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                <span className="absolute top-2.5 left-2.5 text-[8px] font-bold tracking-wider text-white px-2 py-1 rounded" style={{ background: tint }}>
                  {(eyebrow || 'LIMITED EDITION').toUpperCase()}
                </span>
                <div className="absolute bottom-0 inset-x-0 p-3">
                  <p className="text-white text-[13px] font-extrabold leading-tight drop-shadow">{title || 'Autumn Equinox Curated Essentials'}</p>
                  <p className="text-white/85 text-[9px] font-semibold mt-0.5">{(promo || '30% OFF STOREWIDE').toUpperCase()}</p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 px-1 py-2 bg-slate-900 -mt-1 rounded-b-xl">
                <span className="flex items-center gap-1 text-[9px] font-semibold text-white/90">
                  <Clock className="w-3 h-3" style={{ color: tint }} />
                  Hurry! Closes in: {countdown.days}d {String(countdown.hours).padStart(2, '0')}h {String(countdown.mins).padStart(2, '0')}m
                </span>
                <span className="text-[9px] font-bold text-white px-2 py-1 rounded" style={{ background: tint }}>
                  Shop Now
                </span>
              </div>

              {/* Two SKU tiles; they switch to the demo pair whenever fewer than two rows are linked, so a single
                  pick is not surfaced on its own */}
              <div className="grid grid-cols-2 gap-2 mt-3">
                {(simProducts.length === 2 ? simProducts : [SAMPLE_MUG, SAMPLE_CARAFE]).map((p) => (
                  <div key={p.id} className="rounded-xl border border-slate-100 overflow-hidden bg-white">
                    <img src={p.image} alt={p.name} className="w-full h-16 object-cover" />
                    <div className="p-2">
                      <p className="text-[10px] font-semibold text-slate-800 truncate">{p.name}</p>
                      <p className="text-[10px] font-bold text-slate-900 mt-0.5">${p.price.toFixed(2)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <p className="text-[10px] text-slate-400 text-center mt-3">Simulation updates in real time based on active form controls.</p>
          </section>

          {/* Schedule Diagnostics */}
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
            {/* The chip mirrors the enforcement toggle; the countdown below keeps running either way */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarRange className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900 leading-tight">Schedule<br />Diagnostics</h3>
              </div>
              <span className={`text-[10px] font-bold px-2.5 py-1 rounded-lg ${enforced ? 'bg-slate-100 text-slate-600' : 'bg-rose-50 text-rose-600'}`}>
                {enforced ? 'Active Engine' : 'Engine Disabled'}
              </span>
            </div>
            <div className="mt-4 rounded-xl bg-slate-50 border border-slate-100 p-4">
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Scheduled Window Countdown</span>
              <div className="grid grid-cols-4 gap-2 mt-2">
                {[
                  [countdown.days, 'DAYS'],
                  [countdown.hours, 'HOURS'],
                  [countdown.mins, 'MINS'],
                  [countdown.secs, 'SECS'],
                ].map(([v, l], i) => (
                  <div key={i} className="bg-white rounded-lg border border-slate-100 py-2 text-center shadow-2xs">
                    <div className="text-lg font-extrabold text-slate-900 tabular-nums">{String(v).padStart(2, '0')}</div>
                    <div className="text-[8px] font-bold text-slate-400 tracking-wider">{l as string}</div>
                  </div>
                ))}
              </div>
              {/* The seconds cell only moves because the one-second interval re-renders and remainingParts()
                  re-reads the clock; data-tick carries that heartbeat onto the line quoting the archive moment */}
              <p className="text-[10px] text-slate-400 mt-2 text-center tabular-nums" data-tick={tick}>
                {end > Date.now()
                  ? `Auto-archive executes ${new Date(end).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
                  : 'Window elapsed — collection will move to history on next sync'}
              </p>
            </div>
          </section>

          {/* Publishing Readiness */}
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Publishing Readiness</h3>
              <span className="text-[10px] font-bold text-[#094777]">{readiness.complete} of 4 Complete</span>
            </div>
            {/* Meter is out of the fixed four gates, not out of items.length, so the denominator matches the
                header text above it */}
            <div className="mt-3 h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full bg-[#094777] transition-all duration-300" style={{ width: `${(readiness.complete / 4) * 100}%` }} />
            </div>
            <div className="mt-4 space-y-2">
              {readiness.items.map((item) => (
                <div key={item.label} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/50 px-3 py-2.5">
                  <span className="flex items-center gap-2 text-[11px] font-semibold text-slate-700">
                    {item.done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : item.optional ? (
                      <MinusCircle className="w-4 h-4 text-slate-400" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-300" />
                    )}
                    {item.label}
                  </span>
                  {/* Pending colouring: the SKU gate turns green as soon as one row is linked, the other two read
                      rose until they pass and grey while optional */}
                  <span className={`text-[10px] font-bold ${item.done ? 'text-emerald-600' : item.optional ? 'text-slate-400' : /Linked/.test(item.pending) && item.pending !== '0 Linked' ? 'text-emerald-600' : 'text-rose-500'}`}>
                    {item.done ? 'Configured' : item.pending}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Shared picker over the catalog seed; it returns rows this wizard has not seen by SKU, so re-opening it
          cannot double up a line even when two catalog entries share a name */}
      <ProductPicker
        open={pickerOpen}
        linkedSkus={products.map((p) => p.sku)}
        onClose={() => setPickerOpen(false)}
        onAssign={(picked) => {
          setProducts((list) => {
            const fresh = picked.filter((p) => !list.some((x) => x.sku === p.sku));
            return [...list, ...fresh];
          });
          setPickerOpen(false);
          showToast(`${picked.length} SKU(s) linked to this collection.`);
        }}
      />
    </div>
  );
}

// ------------------------------------------------------------------ wizard subcomponents

// Duration preset chip; 'solid' is the Custom chip's filled look, since it is both a preset and the reset button.
function PresetBtn({ active, onClick, icon, label, solid }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string; solid?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`px-3.5 py-2 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
        active && solid
          ? 'bg-[#094777] text-white'
          : active
          ? 'bg-[#094777]/10 text-[#094777] border border-[#094777]/30'
          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

// Expiration-pipeline radio card: selected is rendered as a filled dot inside the ring.
function PipelineCard({ selected, onClick, title, body }: { selected: boolean; onClick: () => void; title: string; body: string }) {
  return (
    <button onClick={onClick} className={`text-left rounded-xl border p-4 cursor-pointer transition-colors ${selected ? 'border-[#094777] bg-[#094777]/5' : 'border-slate-200 hover:border-slate-300 bg-white'}`}>
      <span className="flex items-center gap-2">
        <span className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${selected ? 'border-[#094777]' : 'border-slate-300'}`}>
          {selected && <span className="w-1.5 h-1.5 rounded-full bg-[#094777]" />}
        </span>
        <span className="text-xs font-bold text-slate-800">{title}</span>
      </span>
      <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">{body}</p>
    </button>
  );
}

// Click opens the caller's hidden file input; a dragged file goes straight to the same handler. The clear button
// stops propagation so it does not re-open the picker it sits on.
function Dropzone({ label, hint, icon, preview, onPick, onFiles, onClear }: {
  label: string;
  hint: string;
  icon: React.ReactNode;
  preview: string | null;
  onPick: () => void;
  onFiles: (files: FileList | null) => void;
  onClear: () => void;
}) {
  const [over, setOver] = useState(false);
  return (
    <div>
      <span className="block text-xs font-semibold text-slate-700 mb-1.5">{label}</span>
      <div
        onClick={onPick}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); onFiles(e.dataTransfer.files); }}
        className={`relative rounded-xl border-2 border-dashed cursor-pointer overflow-hidden transition-colors ${
          over ? 'border-[#094777] bg-[#094777]/5' : 'border-slate-200 bg-slate-50/60 hover:border-[#094777]/50'
        }`}
        style={{ minHeight: 130 }}
      >
        {preview ? (
          <>
            <img src={preview} alt={label} className="absolute inset-0 w-full h-full object-cover" />
            <button
              onClick={(e) => { e.stopPropagation(); onClear(); }}
              className="absolute top-2 right-2 p-1.5 bg-white/90 rounded-lg text-rose-600 shadow cursor-pointer"
              title="Remove asset"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <span className="absolute bottom-2 left-2 flex items-center gap-1 text-[9px] font-bold text-white bg-black/55 px-2 py-0.5 rounded">
              <Check className="w-3 h-3" /> Asset staged
            </span>
          </>
        ) : (
          <div className="h-full flex flex-col items-center justify-center gap-2 py-6 text-center px-4">
            <span className="text-slate-300">{icon}</span>
            <span className="text-xs font-bold text-slate-700">Drop {label.toLowerCase()} asset here</span>
            <span className="text-[10px] text-slate-400">{hint}</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ inline icon, demo SKUs and rule stub

// Hand-drawn tag glyph used as the promo field's trailing adornment, declared locally instead of imported.
const TagIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 2H2v10l9.29 9.29a1 1 0 0 0 1.42 0l8.58-8.58a1 1 0 0 0 0-1.42Z" />
    <circle cx="7" cy="7" r="1.5" />
  </svg>
);

// Stand-in SKUs for the simulation tiles and the empty state; ids keep them distinct from real catalog rows.
const SAMPLE_MUG: MerchProduct = {
  id: 'sample-mug', name: 'Artisan Ceramic Mug', sku: 'HM-250-CER', image: mugImg, category: 'Home & Living',
  price: 38, compareAt: 52, inventory: 120, role: 'Standard',
};
const SAMPLE_CARAFE: MerchProduct = {
  id: 'sample-carafe', name: 'Smoked Glass Carafe', sku: 'HM-400-SMK', image: carafeImg, category: 'Home & Living',
  price: 64, compareAt: 88, inventory: 64, role: 'Standard',
};

// Stub behind both 'smart rules' buttons: it returns the two demo SKUs, so the margin/stock/seasonal predicate the
// toast describes is not evaluated anywhere. Declared last but only reached from click handlers, so it is defined
// by the time it is called.
const CATALOG_RULE_MATCH = () => [SAMPLE_MUG, SAMPLE_CARAFE];
