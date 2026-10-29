// Banners studio - the 'Banners' screen of the admin console, rendered by the Dashboard
// shell (activeNav === 'Banners'). Opens on a page-card grid; picking a page enters the
// desktop or mobile banner studio with phone and storefront previews alongside.
// All data is mocked from bannerData.ts plus local component state - there is no backend.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  Facebook,
  Gift,
  Heart,
  Home,
  Image as ImageIcon,
  Instagram,
  Layers,
  Mail,
  MapPin,
  Music2,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Scan,
  Search,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  Truck,
  Twitter,
  User,
  Eye,
  X,
  Youtube,
} from 'lucide-react';
import { CancelButton, Chip, KV, Modal, ModalFoot, PageHeader, T, Toggle, fmtInt } from './ui';
import { CATALOG, fmtMoney } from './collectionsData';
import { useCrumbs } from './Crumbs';
import {
  BANNER_NOW,
  COLLECTION_PICKS,
  FOOTER_COLS,
  FOCAL_OPTIONS,
  MAX_BANNER,
  MAX_BYTES,
  MAX_PAGE_BANNERS,
  MIN_BANNER,
  PAGES,
  SIZE_PRESETS,
  STORE_CATEGORIES,
  STORE_CHIPS,
  STORE_FALLBACK,
  STORE_NAV,
  STORE_PACKAGES,
  STORE_PRODUCTS,
  assetKey,
  bannerSections,
  defaultBanners,
  fmtSize,
  isHomepage,
  focalCss,
  fmtBytes,
  initialLive,
  newBanner,
  sectionsFor,
  slideBase,
} from './bannerData';
import type { BannerAsset, BannerCfg, BannerPage, BannerSize, CollectionPick, Section, Slot, StorePackage, StoreProduct, Variant } from './bannerData';

// ------------------------------------------------------------------ local tokens

const plate = 'bg-[#F5F5F4] rounded-xl';
const ink = '#121B2F';
const microLabel = 'text-[9px] font-bold text-slate-400 uppercase tracking-wider';
const darkBtn = 'px-4 py-2 rounded-lg text-xs font-bold text-white cursor-pointer transition-colors bg-[#121B2F] hover:bg-[#0a1220] flex items-center gap-2';
const ghostBtn =
  'px-4 py-2 rounded-lg text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer transition-colors flex items-center gap-2';
const linkBtn = 'text-[11px] font-bold text-[#094777] hover:text-[#07385e] cursor-pointer flex items-center gap-1';
const fieldCls = 'w-full px-3 py-2.5 text-[12.5px] border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15';

/** Ceiling on a single advertisement rotation so one slot cannot swallow the storefront carousel. */
const MAX_SLIDES = 24;
const stepBtn =
  'w-6 h-6 rounded-md border border-slate-200 bg-white text-slate-600 text-sm font-bold leading-none flex items-center justify-center cursor-pointer hover:bg-slate-50 disabled:bg-slate-50 disabled:text-slate-300 disabled:cursor-not-allowed';

type ModalState =
  | { t: 'discard' }
  | { t: 'preview' }
  | { t: 'deploy' }
  | { t: 'cache'; slot: Slot }
  | { t: 'rules'; slot: Slot }
  | { t: 'collection'; slot: Slot }
  | { t: 'variant'; slot: Slot }
  | { t: 'asset'; slot: Slot; variant: Variant }
  | null;

interface SlotOverride {
  chip: string;
  statValue: string;
}

interface AssetMeta {
  alt: string;
  href: string;
}

// ------------------------------------------------------------------ state and derived values

export default function Banners({ showToast }: { showToast: (m: string) => void }) {
  const [page, setPage] = useState<BannerPage | null>(null);
  const [variant, setVariant] = useState<Variant>('desktop');
  const [draft, setDraft] = useState<Record<string, BannerAsset>>({});
  const [live, setLive] = useState<Record<string, BannerAsset>>(initialLive);
  const [focal, setFocal] = useState<Record<string, string>>({});
  const [overrides, setOverrides] = useState<Record<string, SlotOverride>>({});
  const [meta, setMeta] = useState<Record<string, AssetMeta>>({});
  const [modal, setModal] = useState<ModalState>(null);
  const [dragKey, setDragKey] = useState('');
  const [deployed, setDeployed] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  /** How many advertisement slides a slot rotates through — the mock default until the admin sets their own number. */
  const [slideCount, setSlideCount] = useState<Record<string, number>>({});
  /** Banners the operator placed on a listing page. Only the homepage ships a fixed grid of slots. */
  const [banners, setBanners] = useState<Record<string, BannerCfg[]>>({});

  const fileRef = useRef<HTMLInputElement>(null);
  const pendingKey = useRef<{ slot: Slot; variant: Variant } | null>(null);

  // Rotation slides staged for one page/slot/variant, keyed `page|slotKey|variant`.
  const slideTotal = (pageKey: string, slot: Slot, v: Variant) => slideCount[`${pageKey}|${slot.key}|${v}`] ?? slideBase(slot);

  // Derived getters. bannersFor = placed list with the homepage's fixed grid as fallback;
  // sectionsOf wraps each placed banner as one single-slot section; slotTotal sums the slots.
  const bannersFor = (pageKey: string) => banners[pageKey] ?? defaultBanners(pageKey);
  const sectionsOf = (pageKey: string, v: Variant) => (isHomepage(pageKey) ? sectionsFor(pageKey, v) : bannerSections(bannersFor(pageKey), v));
  const slotTotal = (pageKey: string, v: Variant) => sectionsOf(pageKey, v).reduce((n, s) => n + s.slots.length, 0);

  // ------------------------------------------------------------- banner count/size handlers
  function addBanner() {
    if (!page) return;
    const cur = bannersFor(page.key);
    // Guard the per-page banner ceiling before placing another.
    if (cur.length >= MAX_PAGE_BANNERS) {
      showToast(`${page.name} is at the ${fmtInt(MAX_PAGE_BANNERS)}-banner ceiling — remove one before placing another.`);
      return;
    }
    const cfg = newBanner(page.key, cur.length + 1);
    setBanners((b) => ({ ...b, [page.key]: [...cur, cfg] }));
    showToast(`${cfg.title} placed on ${page.name} — set its size and drop the creative in.`);
  }

  function removeBanner(key: string) {
    if (!page) return;
    const cur = bannersFor(page.key);
    const cfg = cur.find((c) => c.key === key);
    // Guard: the last remaining banner is the page hero and cannot be removed.
    if (!cfg || cur.length <= 1) return;
    setBanners((b) => ({ ...b, [page.key]: cur.filter((c) => c.key !== key) }));
    // Key prefix shared by every staged upload (both variants, all rotation slides) of this banner.
    const prefix = `${page.key}|${key}`;
    setDraft((d) => Object.fromEntries(Object.entries(d).filter(([k]) => !k.startsWith(`${prefix}|`) && !k.startsWith(`${prefix}-t`))));
    showToast(`${cfg.title} removed from ${page.name} — its staged creatives were dropped too.`);
  }

  function resizeBanner(key: string, v: Variant, size: BannerSize) {
    if (!page) return;
    // Clamp each side to [MIN_BANNER, MAX_BANNER] px; a blank/NaN field falls back to MIN_BANNER.
    const clamped: BannerSize = {
      w: Math.min(MAX_BANNER, Math.max(MIN_BANNER, Math.round(size.w) || MIN_BANNER)),
      h: Math.min(MAX_BANNER, Math.max(MIN_BANNER, Math.round(size.h) || MIN_BANNER)),
    };
    // Desktop writes the size onto cfg.d, mobile onto cfg.m - the two variants are stored independently.
    const field = v === 'desktop' ? 'd' : 'm';
    setBanners((b) => ({
      ...b,
      [page.key]: bannersFor(page.key).map((c) => (c.key === key ? { ...c, [field]: clamped } : c)),
    }));
  }

  function setSlides(slot: Slot, v: Variant, n: number) {
    if (!page) return;
    // Clamp the rotation between 1 and MAX_SLIDES.
    const count = Math.min(MAX_SLIDES, Math.max(1, n));
    const rotationKey = `${page.key}|${slot.key}|${v}`;
    setSlideCount((p) => ({ ...p, [rotationKey]: count }));
    const prefix = `${page.key}|${slot.key}-t`;
    const suffix = `|${v}`;
    // After shrinking the rotation, drop any staged slide whose index now exceeds the count.
    setDraft((d) =>
      Object.fromEntries(
        Object.entries(d).filter(([k]) => {
          if (!k.startsWith(prefix) || !k.endsWith(suffix)) return true;
          return Number(k.slice(prefix.length, -suffix.length)) < count;
        })
      )
    );
  }

  // ------------------------------------------------------------- upload pipeline

  function accept(file: File, target: { slot: Slot; variant: Variant }) {
    // Reject anything that is not PNG/JPEG/WebP, then anything over the 8 MB ceiling.
    if (!/image\/(png|jpeg|webp)/.test(file.type)) {
      showToast(`Rejected ${file.name} — banners accept PNG, WebP or JPEG only.`);
      return;
    }
    if (file.size > MAX_BYTES) {
      showToast(`Rejected ${file.name} — ${fmtBytes(file.size)} exceeds the 8 MB banner ceiling.`);
      return;
    }
    // Draft keys follow the `page|slot|variant` assetKey convention.
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const asset: BannerAsset = {
        key: assetKey(page?.key ?? '', target.slot.key, target.variant),
        src: url,
        name: file.name,
        bytes: file.size,
        w: img.naturalWidth,
        h: img.naturalHeight,
        at: BANNER_NOW,
      };
      setDraft((d) => ({ ...d, [asset.key]: asset }));
      // A key ending `-t<index>` means the upload is a rotation slide - bump the count to cover it.
      const tile = target.slot.key.match(/^(.+)-t(\d+)$/);
      if (tile) {
        const rotationKey = `${page?.key ?? ''}|${tile[1]}|${target.variant}`;
        setSlideCount((p) => ({ ...p, [rotationKey]: Math.max(p[rotationKey] ?? slideBase(target.slot), Number(tile[2]) + 1) }));
      }
      // Crop warning once the image ratio drifts more than 0.6 from the slot target.
      const ratio = img.naturalWidth / img.naturalHeight;
      const slotRatio = target.slot.aspect ?? (target.variant === 'desktop' ? 3.2 : 0.56);
      showToast(
        `${file.name} staged ${
          tile ? `as slide ${Number(tile[2]) + 1} of the ${target.slot.title} rotation` : `for ${target.slot.title}`
        } — ${fmtInt(img.naturalWidth)} × ${fmtInt(img.naturalHeight)} px${
          Math.abs(ratio - slotRatio) > 0.6 ? ' · aspect differs from the slot, crop before deploy' : ''
        }`
      );
    };
    img.onerror = () => showToast(`Could not read ${file.name} — the file looks corrupt.`);
    img.src = url;
  }

  function requestFile(slot: Slot, v: Variant) {
    pendingKey.current = { slot, variant: v };
    fileRef.current?.click();
  }

  function onFilePicked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const target = pendingKey.current;
    e.target.value = '';
    if (file && target) accept(file, target);
    pendingKey.current = null;
  }

  function onDrop(e: React.DragEvent, slot: Slot, v: Variant) {
    e.preventDefault();
    setDragKey('');
    const file = e.dataTransfer.files?.[0];
    if (file) accept(file, { slot, variant: v });
  }

  function removeAsset(k: string, label: string) {
    setDraft((d) => {
      const next = { ...d };
      delete next[k];
      return next;
    });
    setMeta((m) => {
      const next = { ...m };
      delete next[k];
      return next;
    });
    showToast(`Removed ${label} from the upload queue — the live asset stays on the storefront.`);
  }

  // ------------------------------------------------------------- page flow

  function openPage(p: BannerPage) {
    setPage(p);
    setVariant('desktop');
  }

  const pageDrafts = useMemo(() => Object.values(draft).filter((a) => a.key.startsWith(`${page?.key ?? ''}|`)), [draft, page]);

  // The queued mobile assets for the open page, counted by the `|mobile` key suffix.
  const queuedMobileCount = pageDrafts.filter((a) => a.key.endsWith('|mobile')).length;
  const queuedMobile = `${fmtInt(queuedMobileCount)} asset${queuedMobileCount === 1 ? '' : 's'}`;

  function saveAndUnlockMobile() {
    if (!page) return;
    setLive((l) => ({ ...l, ...Object.fromEntries(pageDrafts.map((a) => [a.key, a])) }));
    setBusy(true);
    // Mock optimise pass: a short delay, then the mobile studio unlocks.
    window.setTimeout(() => {
      setBusy(false);
      setVariant('mobile');
      showToast(
        pageDrafts.length === 0
          ? `No desktop assets queued for ${page.name} — the mobile studio is showing the live set.`
          : `Saved ${fmtInt(pageDrafts.length)} desktop asset${pageDrafts.length === 1 ? '' : 's'} for ${page.name} — mobile studio unlocked.`
      );
    }, 450);
  }

  function deployMobile() {
    if (!page) return;
    const queued = Object.values(draft).filter((a) => a.key.startsWith(`${page.key}|`) && a.key.endsWith('|mobile'));
    setLive((l) => ({ ...l, ...Object.fromEntries(queued.map((a) => [a.key, a])) }));
    setDeployed((d) => (d.includes(page.key) ? d : [...d, page.key]));
    setModal(null);
    showToast(`Deployed ${queuedMobile} for ${page.name} to ${page.path} — edge cache purged.`);
  }

  // Drop every page-scoped map back to live; the deployed storefront is left untouched.
  function discardChanges() {
    if (!page) return;
    setDraft((d) => Object.fromEntries(Object.entries(d).filter(([k]) => !k.startsWith(`${page.key}|`))));
    setFocal((f) => Object.fromEntries(Object.entries(f).filter(([k]) => !k.startsWith(`${page.key}|`))));
    setOverrides((o) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith(`${page.key}|`))));
    setSlideCount((s) => Object.fromEntries(Object.entries(s).filter(([k]) => !k.startsWith(`${page.key}|`))));
    setBanners((b) => {
      const next = { ...b };
      delete next[page.key];
      return next;
    });
    setModal(null);
    showToast(`Discarded unsubmitted changes on ${page.name} — ${page.name} reverted to the live set.`);
  }

  // ------------------------------------------------------------- ad rotations

  async function applyCollection(slot: Slot, c: CollectionPick) {
    const items = slideTotal(page?.key ?? '', slot, variant);
    // Fetch the campaign image once so every slide reuses the same blob/object URL.
    const blob = await (await fetch(c.image)).blob();
    const src = URL.createObjectURL(blob);
    const dims = await new Promise<{ w: number; h: number }>((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => resolve({ w: 0, h: 0 });
      img.src = src;
    });
    const slug = c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    setDraft((d) => {
      const next = { ...d };
      // Fan the one image out across every slide of the rotation, keyed `-t<i>`.
      for (let i = 0; i < items; i++) {
        const k = assetKey(page?.key ?? '', `${slot.key}-t${i}`, variant);
        next[k] = { key: k, src, name: `${slug}-${i + 1}.png`, bytes: blob.size, w: dims.w, h: dims.h, at: BANNER_NOW };
      }
      return next;
    });
    setModal(null);
    showToast(`${c.name} bound to ${slot.title} — ${fmtInt(items)} campaign slides queued for the rotation, each replaceable from disk.`);
  }

  // ------------------------------------------------------------- render

  // Publish Banners / page / studio to the sticky breadcrumb bar; the root crumb is clickable back to the page grid.
  useCrumbs(
    page
      ? [
          {
            label: 'Banners',
            onClick: () => {
              setPage(null);
              setModal(null);
            },
          },
          { label: page.name },
          { label: `${variant === 'desktop' ? 'Desktop' : 'Mobile'} studio` },
        ]
      : [],
  );

  if (!page) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Banners"
          sub="Configure the creative slots that render across the storefront, attach campaign assets, and publish desktop and mobile variants per page."
        />
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {PAGES.map((p) => (
            <button
              key={p.key}
              onClick={() => openPage(p)}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col sm:flex-row gap-5 text-left hover:shadow-md transition-shadow cursor-pointer"
            >
              <span className="block w-full sm:w-[300px] h-[200px] shrink-0 rounded-xl overflow-hidden bg-slate-100">
                <img src={p.photo} alt={p.name} className="w-full h-full object-cover" />
              </span>
              <span className="flex flex-col items-start gap-3 flex-1">
                <span className="text-[17px] font-bold" style={{ color: ink }}>
                  {p.name}
                </span>
                <span className="text-[13px] leading-relaxed text-slate-500">{p.blurb}</span>
                <span className="mt-auto flex items-center gap-3">
                  <span className={darkBtn}>
                    <Pencil className="w-3.5 h-3.5" /> Edit banners
                  </span>
                  {Object.keys(draft).some((k) => k.startsWith(`${p.key}|`)) && (
                    <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">Unsaved queue</span>
                  )}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const sections = sectionsOf(page.key, variant);
  const desktopSections = sectionsOf(page.key, 'desktop');
  const pageBanners = bannersFor(page.key);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${variant === 'desktop' ? 'Desktop' : 'Mobile'} Banner Asset Management Studio`}
        sub={`Editing ${page.name} at ${page.path} · ${fmtInt(slotTotal(page.key, 'desktop'))} desktop banner${
          slotTotal(page.key, 'desktop') === 1 ? '' : 's'
        } and ${fmtInt(slotTotal(page.key, 'mobile'))} mobile banner${slotTotal(page.key, 'mobile') === 1 ? '' : 's'} · ${fmtInt(
          pageDrafts.length
        )} asset${pageDrafts.length === 1 ? '' : 's'} queued and held until you deploy.`}
        actions={
          variant === 'desktop' ? (
            <>
              <button onClick={() => setModal({ t: 'discard' })} className={ghostBtn}>
                <X className="w-3.5 h-3.5" /> Discard Changes
              </button>
              <button onClick={() => setModal({ t: 'preview' })} className={`${ghostBtn} !border-[#094777]/30 !text-[#094777]`}>
                <Eye className="w-3.5 h-3.5" /> Preview on Storefront
              </button>
              <button onClick={saveAndUnlockMobile} className={darkBtn}>
                <CloudUpload className="w-3.5 h-3.5" /> Save &amp; Mobile Access
              </button>
            </>
          ) : (
            <>
              <button onClick={() => setVariant('desktop')} className={`${ghostBtn} !border-[#094777]/30 !text-[#094777]`}>
                <Eye className="w-3.5 h-3.5" />
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Desktop Assets
              </button>
              <button onClick={() => setModal({ t: 'deploy' })} className={darkBtn}>
                <CloudUpload className="w-3.5 h-3.5" /> Deploy Mobile Storefront
              </button>
            </>
          )
        }
      />

      {busy && (
        <div className={`${T.pad} flex items-center gap-3 border-[#094777]/30`}>
          <RefreshCw className="w-4 h-4 animate-spin text-[#094777]" />
          <span className="text-xs font-semibold text-slate-600">Optimising queued assets and unlocking the mobile studio…</span>
        </div>
      )}

      <div className={variant === 'mobile' ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start' : 'space-y-6'}>
        <div className="space-y-6">
          {!isHomepage(page.key) && (
            <section className={`${T.pad} flex flex-wrap items-center justify-between gap-4`}>
              <div className="min-w-0">
                <span className={microLabel}>Banners on this page</span>
                <p className="text-[12px] text-slate-500 mt-1">
                  {page.name} opens with its hero band — unlike the homepage it carries no fixed grid. Add the banners the campaign needs and size each one yourself.
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white pl-2.5 pr-1 py-1">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Banners</span>
                  <button
                    onClick={() => removeBanner(pageBanners[pageBanners.length - 1].key)}
                    disabled={pageBanners.length <= 1}
                    className={stepBtn}
                    aria-label="One banner fewer"
                  >
                    −
                  </button>
                  <span className="w-6 text-center text-[12px] font-bold tabular-nums" style={{ color: ink }}>
                    {fmtInt(pageBanners.length)}
                  </span>
                  <button onClick={addBanner} disabled={pageBanners.length >= MAX_PAGE_BANNERS} className={stepBtn} aria-label="One banner more">
                    +
                  </button>
                </div>
                <button onClick={addBanner} disabled={pageBanners.length >= MAX_PAGE_BANNERS} className={`${darkBtn} disabled:opacity-40 disabled:cursor-not-allowed`}>
                  <Plus className="w-3.5 h-3.5" /> Add banner
                </button>
              </div>
            </section>
          )}
          {sections.map((s, i) => (
            <SectionCard
              key={s.key}
              section={s}
              pageKey={page.key}
              variant={variant}
              draft={draft}
              live={live}
              focal={focal}
              overrides={overrides}
              meta={meta}
              dragKey={dragKey}
              setDragKey={setDragKey}
              onPick={requestFile}
              onDrop={onDrop}
              onOpen={(slot, v) => setModal({ t: 'asset', slot, variant: v })}
              onFocal={(slot, v) => setFocal((f) => ({ ...f, [`${page.key}|${slot.key}`]: v }))}
              onMobileVariant={(slot) => setModal({ t: 'variant', slot })}
              onSelectCollection={(slot) => setModal({ t: 'collection', slot })}
              onFooterAction={(slot) => setModal(slot.footer?.kind === 'rules' ? { t: 'rules', slot } : { t: 'cache', slot })}
              onTilePick={(slot, index) => requestFile({ ...slot, key: `${slot.key}-t${index}` }, variant)}
              onSlideCount={(slot, n) => setSlides(slot, variant, n)}
              slideTotal={slideTotal}
              banner={
                isHomepage(page.key) || !pageBanners[i]
                  ? undefined
                  : {
                      cfg: pageBanners[i],
                      ordinal: i + 1,
                      onSize: (v, size) => resizeBanner(pageBanners[i].key, v, size),
                      onRename: (title) =>
                        setBanners((b) => ({ ...b, [page.key]: bannersFor(page.key).map((c, j) => (j === i ? { ...c, title } : c)) })),
                      onRemove: () => removeBanner(pageBanners[i].key),
                    }
              }
            />
          ))}
        </div>

        {variant === 'mobile' && <PhonePreview page={page} sections={sections} draft={draft} live={live} slideTotal={slideTotal} />}
      </div>

      <input ref={fileRef} type="file" accept="image/png,image/webp,image/jpeg" className="hidden" onChange={onFilePicked} />

      {modal?.t === 'discard' && (
        <Modal title="Discard unsubmitted changes?" sub={`${fmtInt(pageDrafts.length)} queued asset(s), focal settings and campaign bindings for ${page.name} will be dropped.`} onClose={() => setModal(null)} width="max-w-lg">
          <div className="space-y-4">
            <div className={`${plate} p-4 space-y-2`}>
              <KV label="Page" value={page.name} />
              <KV label="Queued assets" value={fmtInt(pageDrafts.length)} />
              <KV label="Live set" value="Untouched — nothing is rolled back on the storefront" />
            </div>
            <ModalFoot note="The deployed storefront keeps serving until you deploy again.">
              <CancelButton onClick={() => setModal(null)} label="Keep editing" />
              <button onClick={discardChanges} className="px-4 py-2.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer flex items-center gap-2">
                <Trash2 className="w-3.5 h-3.5" /> Discard changes
              </button>
            </ModalFoot>
          </div>
        </Modal>
      )}

      {modal?.t === 'preview' && (
        <StorefrontPreview page={page} sections={desktopSections} draft={draft} live={live} focal={focal} slideTotal={slideTotal} onClose={() => setModal(null)} />
      )}

      {modal?.t === 'deploy' && (
        <Modal title="Deploy mobile storefront" sub={`Push the queued mobile variants for ${page.name} to ${page.path} on handsets.`} onClose={() => setModal(null)} width="max-w-lg">
          <div className="space-y-4">
            <div className={`${plate} p-4 space-y-2`}>
              <KV label="Target" value={`${page.name} · ${page.path}`} />
              <KV label="Mobile queue" value={queuedMobile} />
              <KV label="Propagation" value="Edge CDN purge · ~90 seconds" tone="text-[#094777]" />
            </div>
            <ModalFoot note="Desktop assets stay live regardless of this deploy.">
              <CancelButton onClick={() => setModal(null)} />
              <button onClick={deployMobile} className={darkBtn}>
                <CloudUpload className="w-3.5 h-3.5" /> Deploy now
              </button>
            </ModalFoot>
          </div>
        </Modal>
      )}

      {modal?.t === 'cache' && (
        <Modal title="Clear edge cache" sub={`Rewarm the CDN for ${modal.slot.title} on ${page.name}.`} onClose={() => setModal(null)} width="max-w-lg">
          <div className="space-y-4">
            <div className={`${plate} p-4 space-y-2`}>
              <KV label="Slot" value={modal.slot.title} />
              <KV label="Bound collection" value={overrideFor(overrides, page.key, modal.slot).chip} />
              <KV label="Current expiry" value={overrideFor(overrides, page.key, modal.slot).statValue} />
            </div>
            <ModalFoot note="Visitors on the old render keep it until their session refreshes.">
              <CancelButton onClick={() => setModal(null)} />
              <button
                onClick={() => {
                  setOverrides((o) => ({ ...o, [`${page.key}|${modal.slot.key}`]: { chip: overrideFor(overrides, page.key, modal.slot).chip, statValue: `Cleared at ${BANNER_NOW}` } }));
                  setModal(null);
                  showToast(`Edge cache cleared for ${modal.slot.title} — ${page.name} rewarmed from origin.`);
                }}
                className={darkBtn}
              >
                <RefreshCw className="w-3.5 h-3.5" /> Clear and rewarm
              </button>
            </ModalFoot>
          </div>
        </Modal>
      )}

      {modal?.t === 'rules' && (
        <RulesModal
          slot={modal.slot}
          current={overrideFor(overrides, page.key, modal.slot)}
          onClose={() => setModal(null)}
          onApply={(chip, statValue) => {
            setOverrides((o) => ({ ...o, [`${page.key}|${modal.slot.key}`]: { chip, statValue } }));
            setModal(null);
            showToast(`${modal.slot.title} now filters ${statValue.toLowerCase()} under ${chip}.`);
          }}
        />
      )}

      {modal?.t === 'collection' && (
        <Modal title="Select Collection" sub="Bind a campaign to this slot — its creatives are queued as the slides the banner rotates through." onClose={() => setModal(null)} width="max-w-2xl">
          <div className="space-y-2.5">
            {COLLECTION_PICKS.map((c) => (
              <button
                key={c.name}
                onClick={() => applyCollection(modal.slot, c)}
                className="w-full flex items-center gap-4 p-3 rounded-xl border border-slate-200 hover:border-[#094777]/40 hover:bg-[#094777]/[0.03] text-left cursor-pointer transition-colors"
              >
                <img src={c.image} alt={c.name} className="w-16 h-12 rounded-lg object-cover shrink-0" />
                <span className="flex-1 min-w-0">
                  <span className="block text-xs font-bold text-slate-800">{c.name}</span>
                  <span className="block text-[11px] text-slate-500 truncate">{c.sub}</span>
                </span>
                <span className="text-[11px] font-bold text-[#094777] shrink-0">{fmtInt(c.items)} SKUs</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        </Modal>
      )}

      {modal?.t === 'variant' && (
        <Modal title="Mobile variant" sub={`Upload the ${modal.slot.size.replace(/\d+ × \d+/, '750 × 1334')} crop shown on handsets for ${modal.slot.title}.`} onClose={() => setModal(null)} width="max-w-xl">
          <div className="space-y-4">
            <Dropzone
              slot={modal.slot}
              pageKey={page.key}
              variant="mobile"
              asset={draft[assetKey(page.key, modal.slot.key, 'mobile')]}
              live={live[assetKey(page.key, modal.slot.key, 'mobile')]}
              drag={dragKey === `m-${modal.slot.key}`}
              setDrag={(d) => setDragKey(d ? `m-${modal.slot.key}` : '')}
              onPick={requestFile}
              onDrop={onDrop}
              onOpen={() => setModal({ t: 'asset', slot: modal.slot, variant: 'mobile' })}
              tall
            />
            <ModalFoot note="Saving the desktop set copies this crop across when no mobile asset is supplied.">
              <CancelButton onClick={() => setModal(null)} label="Done" />
              <button onClick={() => setModal(null)} className={darkBtn}>
                <Phone className="w-3.5 h-3.5" /> Preview in phone
              </button>
            </ModalFoot>
          </div>
        </Modal>
      )}

      {modal?.t === 'asset' && (
        <AssetModal
          slot={modal.slot}
          variantOf={modal.variant}
          pageKey={page.key}
          asset={draft[assetKey(page.key, modal.slot.key, modal.variant)]}
          meta={meta[assetKey(page.key, modal.slot.key, modal.variant)]}
          onMeta={(m) => setMeta((all) => ({ ...all, [assetKey(page.key, modal.slot.key, modal.variant)]: m }))}
          onReplace={() => requestFile(modal.slot, modal.variant)}
          onRemove={() => {
            const k = assetKey(page.key, modal.slot.key, modal.variant);
            removeAsset(k, modal.slot.title);
            setModal(null);
          }}
          onClose={() => setModal(null)}
        />
      )}

    </div>
  );
}

/** Effective footer chip/stat for a slot: the operator override if set, else the slot's static defaults. */
function overrideFor(overrides: Record<string, SlotOverride>, pageKey: string, slot: Slot): SlotOverride {
  const o = overrides[`${pageKey}|${slot.key}`];
  if (o) return o;
  return { chip: slot.footer?.chip ?? '', statValue: slot.footer?.statValue ?? '' };
}

// ------------------------------------------------------------------ section card

interface SectionProps {
  section: Section;
  pageKey: string;
  variant: Variant;
  draft: Record<string, BannerAsset>;
  live: Record<string, BannerAsset>;
  focal: Record<string, string>;
  overrides: Record<string, SlotOverride>;
  meta: Record<string, AssetMeta>;
  dragKey: string;
  setDragKey: (k: string) => void;
  onPick: (slot: Slot, v: Variant) => void;
  onDrop: (e: React.DragEvent, slot: Slot, v: Variant) => void;
  onOpen: (slot: Slot, v: Variant) => void;
  onFocal: (slot: Slot, v: string) => void;
  onMobileVariant: (slot: Slot) => void;
  onSelectCollection: (slot: Slot) => void;
  onFooterAction: (slot: Slot) => void;
  onTilePick: (slot: Slot, index: number) => void;
  onSlideCount: (slot: Slot, n: number) => void;
  slideTotal: (pageKey: string, slot: Slot, v: Variant) => number;
  /** Present on the pages the operator builds banner by banner — drives the size and placement strip. */
  banner?: { cfg: BannerCfg; ordinal: number; onSize: (v: Variant, s: BannerSize) => void; onRename: (t: string) => void; onRemove: () => void };
}

/** Width and height the operator types in, kept in sync with the preset menu. */
function BannerStrip({ banner, variant }: { banner: NonNullable<SectionProps['banner']>; variant: Variant }) {
  const { cfg, ordinal, onSize, onRename, onRemove } = banner;
  const size = variant === 'desktop' ? cfg.d : cfg.m;
  // Back-match the current size to a preset so the menu shows it; 'custom' when nothing lines up.
  const preset = SIZE_PRESETS.find((p) => {
    const s = variant === 'desktop' ? p.d : p.m;
    return s.w === size.w && s.h === size.h;
  });
  // Aspect readout in the render normalises size.w / size.h to W:1 when wide, 1:H when tall.
  const num = 'w-[86px] px-2 py-1.5 text-[12px] border border-slate-200 rounded-lg bg-white text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-[#094777]/15';

  return (
    <div className="mt-4 bg-[#F4F6FA] rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className={microLabel}>Banner {fmtInt(ordinal)} · {variant} size</span>
        <div className="flex items-center gap-3">
          <input
            value={cfg.title}
            onChange={(e) => onRename(e.target.value)}
            aria-label="Rename banner"
            className="w-[190px] px-2.5 py-1.5 text-[12px] font-semibold border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15"
          />
          <button onClick={onRemove} disabled={ordinal === 1} className={`${linkBtn} disabled:text-slate-300 disabled:cursor-not-allowed`} title={ordinal === 1 ? 'The hero band cannot be removed' : 'Remove this banner'}>
            <Trash2 className="w-3 h-3" /> Remove
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={preset ? preset.label : 'custom'}
          onChange={(e) => {
            const p = SIZE_PRESETS.find((x) => x.label === e.target.value);
            if (p) onSize(variant, variant === 'desktop' ? p.d : p.m);
          }}
          className="px-2.5 py-1.5 text-[12px] border border-slate-200 rounded-lg bg-white focus:outline-none cursor-pointer"
        >
          {SIZE_PRESETS.map((p) => (
            <option key={p.label} value={p.label}>
              {p.label} · {fmtSize(p.d)}
            </option>
          ))}
          <option value="custom">Custom size</option>
        </select>
        <input
          type="number"
          min={MIN_BANNER}
          max={MAX_BANNER}
          step={10}
          value={size.w}
          onChange={(e) => onSize(variant, { w: Number(e.target.value), h: size.h })}
          className={num}
          aria-label="Banner width in pixels"
        />
        <span className="text-[12px] text-slate-400">×</span>
        <input
          type="number"
          min={MIN_BANNER}
          max={MAX_BANNER}
          step={10}
          value={size.h}
          onChange={(e) => onSize(variant, { w: size.w, h: Number(e.target.value) })}
          className={num}
          aria-label="Banner height in pixels"
        />
        <span className="text-[11px] text-slate-500">px · aspect {size.w / size.h >= 1 ? `${(size.w / size.h).toFixed(2)}:1` : `1:${(size.h / size.w).toFixed(2)}`}</span>
      </div>
      <p className="text-[11px] text-slate-500">
        {ordinal === 1
          ? 'The hero sits at the top of the page. Banners you add below it stack in order, desktop and mobile sized independently.'
          : `This band renders below banner ${fmtInt(ordinal - 1)} on the live page.`}
      </p>
    </div>
  );
}

function SectionCard(props: SectionProps) {
  const { section, pageKey, variant, draft, live, overrides, dragKey, setDragKey } = props;

  if (section.kind === 'single') {
    const slot = section.slots[0];
    return (
      <section className={T.card}>
        <SlotHead slot={slot} />
        <div className="p-4 sm:p-5">
          <SlotBody {...props} slot={slot} />
          {props.banner && <BannerStrip banner={props.banner} variant={variant} />}
        </div>
      </section>
    );
  }

  if (section.kind === 'pair') {
    return (
      <section className={T.card}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 p-4 sm:p-5">
          {section.slots.map((slot) => (
            <div key={slot.key} className={`${plate} p-4`}>
              <SlotHead slot={slot} inline />
              <SlotBody {...props} slot={slot} />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (section.kind === 'masonry') {
    /** Mirrors the storefront bento: a tower, a wide feature over two small tiles, then the closing tower. */
    // slot 0 = opening tower, slot 1 = the wide feature, last slot = closing tower, rest = the small pair.
    const [towerA, wide, ...tail] = section.slots;
    const smalls = tail.slice(0, -1);
    const towerB = tail[tail.length - 1];
    const plateFor = (slot: Slot, opts?: { tall?: boolean; compact?: boolean }) => (
      <div key={slot.key} className={`${plate} p-4`}>
        <SlotHead slot={slot} inline />
        <SlotBody {...props} slot={slot} tall={opts?.tall} compact={opts?.compact} />
      </div>
    );
    if (variant === 'mobile') {
      return (
        <section className={T.card}>
          <div className="grid grid-cols-1 gap-5 p-4 sm:p-5">
            {section.slots.slice(0, 2).map((slot) => plateFor(slot))}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{section.slots.slice(2).map((slot) => plateFor(slot))}</div>
          </div>
        </section>
      );
    }
    return (
      <section className={T.card}>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 p-4 sm:p-5">
          {towerA && plateFor(towerA, { tall: true })}
          <div className="space-y-5">
            {wide && plateFor(wide)}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">{smalls.map((slot) => plateFor(slot, { compact: true }))}</div>
          </div>
          {towerB && plateFor(towerB, { tall: true })}
        </div>
      </section>
    );
  }

  if (section.kind === 'strip') {
    const slot = section.slots[0];
    return (
      <section className={T.card}>
        <SlotHead slot={slot} />
        <div className="p-4 sm:p-5 space-y-4">
          <SlotBody {...props} slot={slot} />
        </div>
      </section>
    );
  }

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {section.slots.map((slot) => (
        <div key={slot.key} className={T.card}>
          <SlotHead slot={slot} />
          <div className="p-4 sm:p-5 space-y-4">
            <SlotBody {...props} slot={slot} tall />
            {slot.footer && (
              <div className="bg-[#F4F6FA] rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className={microLabel}>{slot.footer.label}</span>
                  <span className="px-2.5 py-1 rounded-md bg-white text-[11px] font-bold" style={{ color: ink }}>
                    {overrideFor(overrides, pageKey, slot).chip}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[12px] text-slate-600">
                    {slot.footer.statLabel}: <span className="font-bold" style={{ color: ink }}>{overrideFor(overrides, pageKey, slot).statValue}</span>
                  </span>
                  <button onClick={() => props.onFooterAction(slot)} className={linkBtn}>
                    {slot.footer.action}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ))}
    </section>
  );
}

// ------------------------------------------------------------------ slot pieces

function SlotHead({ slot, inline }: { slot: Slot; inline?: boolean }) {
  return (
    <div className={inline ? 'flex items-start justify-between gap-3 mb-3' : `px-4 sm:px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3`}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-1">
          <span className="text-sm font-bold" style={{ color: ink }}>
            {slot.title}
          </span>
          {slot.note && <span className="text-xs text-slate-500">{slot.note}</span>}
        </div>
        {slot.hint && <p className="text-[12px] text-slate-500 mt-0.5">{slot.hint}</p>}
      </div>
      <span className="text-[11px] text-slate-400 shrink-0">{slot.size}</span>
    </div>
  );
}

function SlotBody(props: SectionProps & { slot: Slot; tall?: boolean; compact?: boolean }) {
  const { slot, pageKey, variant, draft, live, focal, dragKey, setDragKey } = props;
  // assetKey composes `page|slot|variant` - the single string every draft/live/focal map is keyed by.
  const k = assetKey(pageKey, slot.key, variant);
  const total = props.slideTotal(pageKey, slot, variant);
  /** The trailing dashed box is not a frame — it appends the next one to the rotation. */
  const tiles = Array.from({ length: total + 1 }, (_, i) => i);

  return (
    <div className="space-y-4">
      <Dropzone
        slot={slot}
        pageKey={pageKey}
        variant={variant}
        asset={draft[k]}
        live={live[k]}
        drag={dragKey === k}
        setDrag={(d) => setDragKey(d ? k : '')}
        onPick={props.onPick}
        onDrop={props.onDrop}
        onOpen={() => props.onOpen(slot, variant)}
        tall={props.tall}
        compact={props.compact}
        focalCss={slot.focal ? focalCss(focal[`${pageKey}|${slot.key}`] ?? FOCAL_OPTIONS[0]) : undefined}
      />

      {slot.focal && (
        <div className="space-y-2">
          <span className={microLabel}>Focal alignment &amp; mobile variant</span>
          <div className="flex items-center gap-3">
            <div className="flex-1 bg-[#F5F5F4] border border-slate-200 rounded-lg px-3 py-2.5">
              <select
                value={focal[`${pageKey}|${slot.key}`] ?? FOCAL_OPTIONS[0]}
                onChange={(e) => props.onFocal(slot, e.target.value)}
                className="w-full text-xs font-semibold text-slate-800 bg-transparent cursor-pointer focus:outline-none"
              >
                {FOCAL_OPTIONS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
            <button onClick={() => props.onMobileVariant(slot)} className={ghostBtn}>
              <Phone className="w-3.5 h-3.5 text-[#094777]" /> Mobile
            </button>
          </div>
        </div>
      )}

      {(slot.showcase || slot.tiles) && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className={microLabel}>{`${slot.showcase?.label ?? 'Advertisement rotation'} · after the lead banner`}</span>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white pl-2.5 pr-1 py-1">
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Slides</span>
                <button onClick={() => props.onSlideCount(slot, total - 1)} disabled={total <= 1} className={stepBtn} aria-label="One slide fewer">
                  −
                </button>
                <span className="w-6 text-center text-[12px] font-bold tabular-nums" style={{ color: ink }}>
                  {fmtInt(total)}
                </span>
                <button onClick={() => props.onSlideCount(slot, total + 1)} disabled={total >= MAX_SLIDES} className={stepBtn} aria-label="One slide more">
                  +
                </button>
              </div>
              {slot.showcase?.link && (
                <button onClick={() => props.onSelectCollection(slot)} className={linkBtn}>
                  {slot.showcase.link} <ArrowUpRight className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
          <div className={`grid ${slot.tiles ? 'grid-cols-5 sm:grid-cols-10' : 'grid-cols-4 sm:grid-cols-7'} gap-3`}>
            {tiles.map((i) => {
              const tileKey = assetKey(pageKey, `${slot.key}-t${i}`, variant);
              const tileAsset = draft[tileKey];
              if (tileAsset) {
                return (
                  <button
                    key={i}
                    onClick={() => props.onOpen({ ...slot, key: `${slot.key}-t${i}`, title: `${slot.title} · slide ${i + 1}` }, variant)}
                    className="relative group block aspect-square rounded-lg overflow-hidden bg-white border border-slate-200 cursor-pointer hover:ring-2 hover:ring-[#094777]/20"
                  >
                    <img src={tileAsset.src} alt={tileAsset.name} className="w-full h-full object-cover" />
                    <span className="absolute inset-x-0 bottom-0 bg-[#121B2F]/80 text-white text-[8px] font-bold px-1.5 py-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      {tileAsset.name}
                    </span>
                    <span className="absolute top-1 left-1 rounded bg-white/85 px-1 text-[8px] font-bold text-slate-600">{i + 1}</span>
                  </button>
                );
              }
              const append = i === total;
              return (
                <button
                  key={i}
                  onClick={() => props.onTilePick(slot, i)}
                  title={append ? 'Add another slide to the rotation' : `Upload slide ${i + 1}`}
                  className={`aspect-square rounded-lg bg-white border flex flex-col items-center justify-center gap-1 cursor-pointer hover:border-[#094777]/40 hover:bg-[#094777]/[0.03] transition-colors ${
                    append ? 'border-dashed border-slate-300' : 'border-slate-200'
                  }`}
                >
                  <Plus className="w-4 h-4" style={{ color: ink }} />
                  {append && <span className="text-[7.5px] font-bold uppercase tracking-wider text-slate-400">Add slide</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ dropzone

function Dropzone({
  slot,
  variant,
  asset,
  live,
  drag,
  setDrag,
  onPick,
  onDrop,
  onOpen,
  tall,
  compact,
  focalCss: css,
}: {
  slot: Slot;
  pageKey: string;
  variant: Variant;
  asset?: BannerAsset;
  live?: BannerAsset;
  drag: boolean;
  setDrag: (on: boolean) => void;
  onPick: (slot: Slot, v: Variant) => void;
  onDrop: (e: React.DragEvent, slot: Slot, v: Variant) => void;
  onOpen: () => void;
  tall?: boolean;
  compact?: boolean;
  focalCss?: string;
}) {
  /** A hand-sized banner draws its own aspect ratio instead of one of the three stock heights. */
  const boxStyle = slot.aspect ? { aspectRatio: String(slot.aspect), maxHeight: 420 } : undefined;
  // A custom-aspect slot fills width and lets boxStyle drive the height; otherwise a fixed stock height.
  const height = slot.aspect ? 'w-full' : tall ? 'h-[420px]' : compact ? 'h-[120px]' : 'h-[230px]';
  if (asset) {
    return (
      <div className={`relative ${height} rounded-xl overflow-hidden border border-slate-200 bg-slate-100 group`} style={boxStyle}>
        <img src={asset.src} alt={asset.name} className="w-full h-full object-cover" style={{ objectPosition: css }} />
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 px-3 py-2.5 bg-[#121B2F]/85">
          <span className="min-w-0">
            <span className="block text-[11px] font-bold text-white truncate">{asset.name}</span>
            <span className="block text-[10px] text-slate-300">
              {fmtInt(asset.w)} × {fmtInt(asset.h)} px · {fmtBytes(asset.bytes)} · staged {asset.at}
            </span>
          </span>
          <span className="flex items-center gap-1.5 shrink-0">
            <button onClick={onOpen} className="px-2.5 py-1.5 rounded-md bg-white/15 text-white text-[10px] font-bold hover:bg-white/25 cursor-pointer flex items-center gap-1">
              <Settings2 className="w-3 h-3" /> Details
            </button>
            <button onClick={() => onPick(slot, variant)} className="px-2.5 py-1.5 rounded-md bg-white/15 text-white text-[10px] font-bold hover:bg-white/25 cursor-pointer">
              Replace
            </button>
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => onDrop(e, slot, variant)}
      className={`relative ${height} rounded-xl border-2 border-dashed ${drag ? 'border-[#094777] bg-[#094777]/[0.05]' : 'border-slate-300 bg-white'} flex flex-col items-center justify-center gap-1.5 text-center px-4 transition-colors`}
      style={boxStyle}
    >
      {live && (
        <>
          <img src={live.src} alt="" className="absolute inset-0 w-full h-full object-cover opacity-[0.13]" style={{ objectPosition: css }} />
          <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-600 z-10">Live · replace to update</span>
        </>
      )}
      <ImageIcon className="absolute inset-0 m-auto w-24 h-24 text-slate-200/70 pointer-events-none" />
      <CloudUpload className="w-5 h-5 relative z-10" style={{ color: ink }} />
      <span className="relative z-10 text-[13px] font-bold" style={{ color: ink }}>
        {slot.drop}
      </span>
      {!compact && (
        <span className="relative z-10 text-[11px] text-slate-500">
          {slot.size} • PNG, WebP up to 8MB
        </span>
      )}
      {!compact && (
        <button onClick={() => onPick(slot, variant)} className={`${darkBtn} relative z-10 mt-1 !py-1.5`}>
          Browse File
        </button>
      )}
      {compact && (
        <button onClick={() => onPick(slot, variant)} className={`${linkBtn} relative z-10 mt-1`}>
          Browse File
        </button>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ asset modal

function AssetModal({
  slot,
  variantOf,
  pageKey,
  asset,
  meta,
  onMeta,
  onReplace,
  onRemove,
  onClose,
}: {
  slot: Slot;
  variantOf: Variant;
  pageKey: string;
  asset?: BannerAsset;
  meta?: AssetMeta;
  onMeta: (m: AssetMeta) => void;
  onReplace: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  if (!asset) {
    return (
      <Modal title={slot.title} sub="No asset is queued for this slot yet." onClose={onClose} width="max-w-md">
        <p className="text-xs text-slate-500">Close this dialog and drop a file onto the placeholder, or use Browse File.</p>
      </Modal>
    );
  }
  // asset.w / asset.h - the staged creative's own ratio, compared against the slot target below.
  const ratio = asset.w / asset.h;
  return (
    <Modal title={`${slot.title} · ${variantOf} asset`} sub="Review the staged crop, set the accessibility text and the click-through link." onClose={onClose} width="max-w-2xl">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div className="rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
          <img src={asset.src} alt={asset.name} className="w-full h-[200px] object-cover" />
        </div>
        <div className="space-y-2.5">
          <KV label="File" value={asset.name} />
          <KV label="Dimensions" value={`${fmtInt(asset.w)} × ${fmtInt(asset.h)} px`} />
          <KV label="Aspect ratio" value={`${ratio.toFixed(2)}:1`} tone={Math.abs(ratio - (variantOf === 'desktop' ? 3.2 : 0.56)) > 0.6 ? 'text-amber-600' : 'text-emerald-600'} />
          <KV label="Weight" value={fmtBytes(asset.bytes)} />
          <KV label="Staged at" value={asset.at} />
          <KV label="Slot target" value={slot.size} />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5">
        <label className="block">
          <span className={microLabel}>Alt text</span>
          <input
            value={meta?.alt ?? ''}
            onChange={(e) => onMeta({ alt: e.target.value, href: meta?.href ?? '' })}
            placeholder="Winter collection hero with layered outerwear"
            className={`${fieldCls} mt-1.5`}
          />
        </label>
        <label className="block">
          <span className={microLabel}>Click-through link</span>
          <input
            value={meta?.href ?? ''}
            onChange={(e) => onMeta({ alt: meta?.alt ?? '', href: e.target.value })}
            placeholder="/collections/winter-solstice"
            className={`${fieldCls} mt-1.5`}
          />
        </label>
      </div>
      <ModalFoot note="Changes apply to the queued copy only — the live storefront is untouched until deploy.">
        <button onClick={onRemove} className="px-4 py-2.5 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-xl cursor-pointer flex items-center gap-2">
          <Trash2 className="w-3.5 h-3.5" /> Remove
        </button>
        <CancelButton onClick={onClose} />
        <button onClick={onReplace} className={darkBtn}>
          <RefreshCw className="w-3.5 h-3.5" /> Replace file
        </button>
      </ModalFoot>
    </Modal>
  );
}

// ------------------------------------------------------------------ rules modal

function RulesModal({
  slot,
  current,
  onClose,
  onApply,
}: {
  slot: Slot;
  current: SlotOverride;
  onClose: () => void;
  onApply: (chip: string, statValue: string) => void;
}) {
  const [tag, setTag] = useState(current.chip);
  const [category, setCategory] = useState('all');
  const [inStock, setInStock] = useState(true);
  const [maxPrice, setMaxPrice] = useState(12000);

  const categories = useMemo(() => Array.from(new Set(CATALOG.map((p) => p.category))).sort(), []);

  // Re-query the live catalog each time a rule changes - the count shown before applying.
  const matches = useMemo(
    () =>
      CATALOG.filter((p) => {
        if (inStock && p.inventory <= 0) return false;
        if (p.price > maxPrice) return false;
        if (category !== 'all' && p.category !== category) return false;
        return true;
      }),
    [inStock, maxPrice, category]
  );

  return (
    <Modal title="Change Rules" sub={`Re-target ${slot.title} — the rail re-queries the catalog on save.`} onClose={onClose} width="max-w-xl">
      <div className="space-y-4">
        <label className="block">
          <span className={microLabel}>Filter tag</span>
          <input value={tag} onChange={(e) => setTag(e.target.value)} className={`${fieldCls} mt-1.5`} placeholder="#AutumnTrendline" />
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className={microLabel}>Category</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${fieldCls} mt-1.5`}>
              <option value="all">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={microLabel}>Ceiling price · {fmtMoney(maxPrice)}</span>
            <input type="range" min={2000} max={20000} step={500} value={maxPrice} onChange={(e) => setMaxPrice(Number(e.target.value))} className="w-full mt-3 accent-[#094777]" />
          </label>
        </div>
        <div className={`${plate} p-3`}>
          <Toggle label="In-stock SKUs only" on={inStock} onChange={() => setInStock((v) => !v)} hint="Out-of-stock items drop out of the rail automatically." />
        </div>
        <div className="bg-[#F4F6FA] rounded-xl p-4 flex items-center justify-between gap-3">
          <span className="text-[12px] text-slate-600">
            Live products filtered: <span className="font-bold" style={{ color: ink }}>{fmtInt(matches.length)} items</span>
          </span>
          <Chip chip="bg-[#094777]/10 text-[#094777]">{tag || 'untagged'}</Chip>
        </div>
        <ModalFoot note={`${fmtInt(matches.length)} of ${fmtInt(CATALOG.length)} catalog SKUs qualify.`}>
          <CancelButton onClick={onClose} />
          <button onClick={() => onApply(tag || '#Untagged', `${fmtInt(matches.length)} items`)} className={darkBtn}>
            <BadgeCheck className="w-3.5 h-3.5" /> Apply rules
          </button>
        </ModalFoot>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ phone preview

function PhonePreview({
  page,
  sections,
  draft,
  live,
  slideTotal,
}: {
  page: BannerPage;
  sections: Section[];
  draft: Record<string, BannerAsset>;
  live: Record<string, BannerAsset>;
  slideTotal: (pageKey: string, slot: Slot, v: Variant) => number;
}) {
  // First single-slot section is the handset hero; the rest are the ad-rotation slots interleaved below.
  const [heroSlot, ...adSlots] = sections.filter((s) => s.kind === 'single').map((s) => s.slots[0]);
  // The masonry (bento) section's tiles render as the Featured Collections band.
  const tileSlots = sections.find((s) => s.kind === 'masonry')?.slots ?? [];

  const [beat, setBeat] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setBeat((v) => v + 1), 4500);
    return () => window.clearInterval(t);
  }, []);

  /** Handset-scale banner: the mobile asset opens the rotation and each staged mobile ad slide follows it. */
  const banner = (slot: Slot | undefined, fallback: string, height: string) => {
    const asset = slot ? draft[assetKey(page.key, slot.key, 'mobile')] ?? live[assetKey(page.key, slot.key, 'mobile')] : undefined;
    const tiles = slot
      ? (Array.from({ length: slideTotal(page.key, slot, 'mobile') }, (_, i) => draft[assetKey(page.key, `${slot.key}-t${i}`, 'mobile')]).filter(Boolean) as BannerAsset[])
      : [];
    const slides = [asset?.src, ...tiles.map((t) => t.src)].filter(Boolean) as string[];
    const list = slides.length ? slides : [fallback];
    // Shared beat wraps around the slide list so every phone carousel auto-advances in step.
    const idx = beat % list.length;
    const style = slot?.aspect ? { aspectRatio: String(slot.aspect) } : undefined;
    return (
      <div key={slot?.key ?? fallback} className={`relative ${slot?.aspect ? 'w-full' : height} rounded-xl overflow-hidden bg-slate-200`} style={style}>
        {list.map((s, i) => (
          <img
            key={`${s}-${i}`}
            src={s}
            alt={slot?.title ?? ''}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${i === idx ? 'opacity-100' : 'opacity-0'}`}
          />
        ))}
        {list.length > 1 && (
          <div className="absolute bottom-2 inset-x-0 flex items-center justify-center gap-1">
            {list.map((_, i) => (
              <span key={i} className={`h-1 rounded-full transition-all ${i === idx ? 'w-3.5 bg-white' : 'w-1 bg-white/50'}`} />
            ))}
          </div>
        )}
        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/55 text-white text-[7px] font-bold uppercase tracking-wider">
          {slot?.title ?? 'Banner'}
          {list.length > 1 ? ` · ${list.length} slides` : ''}
        </span>
      </div>
    );
  };

  const head = (title: string, cta: string) => (
    <div className="flex items-end justify-between gap-2 pt-1">
      <h3 className="text-[13px] font-bold text-[#101828]">{title}</h3>
      <span className="shrink-0 text-[9px] font-semibold text-[#101828] underline underline-offset-2">{cta}</span>
    </div>
  );

  // The returned frame is xl:sticky (pinned beside the studio) with an internally scrolling body; home renders the bento, listing pages the campaign layout.
  const grid = (items: StoreProduct[], badge?: 'new') => (
    <div className="grid grid-cols-2 gap-2">
      {items.map((p) => (
        <StoreCard key={p.name} p={p} badge={badge} />
      ))}
    </div>
  );

  return (
    <div className="xl:sticky xl:top-[76px] z-10 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className={microLabel}>Live handset render</span>
        <span className="text-[10px] font-bold text-[#094777]">{heroSlot && draft[assetKey(page.key, heroSlot.key, 'mobile')] ? 'Hero queued' : heroSlot && live[assetKey(page.key, heroSlot.key, 'mobile')] ? 'Hero synced' : 'No mobile hero yet'}</span>
      </div>
      <div className="mx-auto w-[320px] rounded-[3.2rem] bg-[#0b0f19] p-[10px] shadow-2xl">
        <div className="relative h-[660px] max-h-[calc(100vh-12rem)] rounded-[2.6rem] overflow-hidden bg-white flex flex-col">
          <div className="absolute top-2 left-1/2 -translate-x-1/2 w-24 h-5 rounded-full bg-[#0b0f19] z-20" />
          <div className="shrink-0 bg-gradient-to-b from-[#0d3f6b] to-[#121B2F] px-4 pt-8 pb-3">
            <div className="flex items-center justify-between text-white text-[10px] font-bold">
              <span>9:41</span>
              <span className="flex items-center gap-1">
                <Scan className="w-3 h-3" /> {fmtInt(4)} bars
              </span>
            </div>
            <div className="mt-4 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                <span className="text-[15px] font-bold text-white">Aéthos</span>
              </span>
              <span className="flex items-center gap-3 text-white">
                <Heart className="w-3.5 h-3.5" />
                <Sparkles className="w-3.5 h-3.5" />
                <ShoppingBag className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="mt-3 flex items-center gap-1 bg-white rounded-lg pl-3 pr-1 py-1">
              <input readOnly value="Shoes For Woman" className="flex-1 min-w-0 bg-transparent text-[10px] text-slate-600 focus:outline-none" />
              <span className="text-slate-400">
                <ImageIcon className="w-3.5 h-3.5" />
              </span>
              <span className="w-6 h-6 rounded-md bg-[#094777] flex items-center justify-center">
                <Search className="w-3 h-3 text-white" />
              </span>
            </div>
            <div className="mt-2.5 flex items-center gap-3 overflow-hidden">
              {STORE_CHIPS.map((c, i) => (
                <span key={c} className={`text-[9px] whitespace-nowrap ${i === 0 ? 'text-white font-bold' : 'text-slate-300'}`}>
                  {c}
                </span>
              ))}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[#F5F5F4] px-2.5 py-2.5 space-y-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {!isHomepage(page.key) ? (
              <>
                {banner(sections[0]?.slots[0], STORE_FALLBACK.hero, 'h-[150px]')}
                <div className="flex items-center gap-1 px-1 text-[8px] text-slate-500">
                  <span className="font-semibold text-[#101828]">Home</span>
                  <span>/</span>
                  <span>{page.name.replace(/ Page$/, '')}</span>
                  <span>/</span>
                  <span className="font-semibold text-[#101828]">Campaign</span>
                </div>
                {page.key === 'product' ? (
                  <div className="space-y-2">
                    <div className="h-[150px] rounded-xl overflow-hidden bg-white border border-slate-200">
                      <img src={STORE_PRODUCTS[0].img} alt="" className="w-full h-full object-cover" />
                    </div>
                    <div className="rounded-xl bg-white border border-[#EAECF0] p-2.5 space-y-1.5">
                      <h3 className="text-[12px] font-bold text-[#101828]">{STORE_PRODUCTS[0].name}</h3>
                      <p className="text-[9px] text-[#667085] leading-snug">{STORE_PRODUCTS[0].blurb}</p>
                      <span className="block text-[12px] font-semibold text-[#F5942F]">{fmtMoney(STORE_PRODUCTS[0].price)}</span>
                    </div>
                  </div>
                ) : (
                  grid(STORE_PRODUCTS.slice(0, 6))
                )}
                {sections.slice(1).map((s) => banner(s.slots[0], STORE_FALLBACK.strip, 'h-[110px]'))}
              </>
            ) : (
            <>
            {banner(heroSlot, STORE_FALLBACK.hero, 'h-[150px]')}

            <div className="grid grid-cols-4 gap-2">
              {STORE_CATEGORIES.slice(0, 4).map((c) => (
                <span key={c.label} className="flex flex-col items-center gap-1">
                  <span className="w-11 h-11 rounded-full overflow-hidden bg-slate-200 ring-1 ring-slate-200">
                    <img src={c.img} alt="" className="w-full h-full object-cover" />
                  </span>
                  <span className="text-[8px] font-semibold text-[#101828] leading-tight text-center">{c.label}</span>
                </span>
              ))}
            </div>

            {head('Featured Products', 'Explore Collections')}
            {grid(STORE_PRODUCTS.slice(0, 4))}
            {banner(adSlots[0], STORE_FALLBACK.feature, 'h-[190px]')}

            {tileSlots.length > 0 && head('Featured Collections', 'Explore Categories')}
            {tileSlots.map((s, i) => banner(s, STORE_FALLBACK.categories[i % STORE_FALLBACK.categories.length], 'h-[120px]'))}

            {head('Featured Packages', 'Explore Packages')}
            <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {STORE_PACKAGES.map((k) => (
                <div key={k.name} className="w-[150px] shrink-0">
                  <StorePkgCard k={k} />
                </div>
              ))}
            </div>
            {banner(adSlots[1], STORE_FALLBACK.strip, 'h-[150px]')}

            {head('Trending Items', 'Explore Trends')}
            {grid(STORE_PRODUCTS.slice(4, 8))}
            {banner(adSlots[2], STORE_FALLBACK.trending, 'h-[190px]')}

            {head('New Arrivals', 'Explore New Items')}
            {grid(STORE_PRODUCTS.slice(2, 6), 'new')}

            <div className="rounded-xl bg-[#104a7c] px-3 py-3 text-center">
              <span className="text-[8px] font-bold tracking-[0.2em] text-[#fb923c]">AÉTHOS DEALS</span>
              <p className="text-white text-[12px] font-bold leading-tight mt-1">Worth discovering before it&apos;s gone.</p>
              <span className="inline-block mt-2 bg-[#fb923c] text-white text-[9px] font-semibold px-3 py-1 rounded-md">Shop Deals</span>
            </div>

            {head('Discounted Items', 'Explore Discount Items')}
            {grid(STORE_PRODUCTS.filter((p) => p.was).slice(0, 4))}
            {banner(adSlots[3], STORE_FALLBACK.arrivals, 'h-[150px]')}
            </>
            )}
          </div>

          <div className="shrink-0 bg-[#121B2F] px-2 py-2 flex items-end justify-between">
            {STORE_NAV.map((n, i) => (
              <span key={n} className={`flex flex-col items-center gap-0.5 w-12 ${i === 0 ? 'text-amber-400' : 'text-slate-400'}`}>
                {i === 0 ? <Home className="w-3.5 h-3.5" /> : i === 1 ? <Layers className="w-3.5 h-3.5" /> : i === 2 ? <Scan className="w-3.5 h-3.5" /> : i === 3 ? <Gift className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
                <span className="text-[7px] font-semibold">{n}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
      <p className="text-[11px] text-slate-500 text-center max-w-[320px] mx-auto">
        The handset stays pinned while you work the studio — scroll inside the frame to walk the deployed mobile set. Uploads you stage here appear only after you save and deploy.
      </p>
    </div>
  );
}

// ------------------------------------------------------------------ storefront preview

function StorefrontPreview({
  page,
  sections,
  draft,
  live,
  focal,
  slideTotal,
  onClose,
}: {
  page: BannerPage;
  sections: Section[];
  draft: Record<string, BannerAsset>;
  live: Record<string, BannerAsset>;
  focal: Record<string, string>;
  slideTotal: (pageKey: string, slot: Slot, v: Variant) => number;
  onClose: () => void;
}) {
  const [cart, setCart] = useState(0);
  const [note, setNote] = useState('');
  const noteTimer = useRef<number | undefined>(undefined);
  // Preview reads desktop assets: the staged draft first, falling back to the live deployed copy.
  const assetFor = (slot: Slot) => draft[assetKey(page.key, slot.key, 'desktop')] ?? live[assetKey(page.key, slot.key, 'desktop')];
  const tilesFor = (slot?: Slot) =>
    slot
      ? (Array.from({ length: slideTotal(page.key, slot, 'desktop') }, (_, i) => draft[assetKey(page.key, `${slot.key}-t${i}`, 'desktop')]).filter(Boolean) as BannerAsset[])
      : [];

  // Slot consts split the sections by kind so the render below places each in its storefront region.
  const heroSlot = sections.find((s) => s.kind === 'single')?.slots[0];
  const pairSlots = sections.filter((s) => s.kind === 'pair').flatMap((s) => s.slots);
  const masonrySlots = sections.find((s) => s.kind === 'masonry')?.slots ?? [];
  const stripSlots = sections.filter((s) => s.kind === 'strip').flatMap((s) => s.slots);
  const verticalSlots = sections.find((s) => s.kind === 'verticals')?.slots ?? [];

  const posOf = (slot: Slot) => (slot.focal ? focalCss(focal[`${page.key}|${slot.key}`] ?? FOCAL_OPTIONS[0]) : '50% 50%');
  const flash = (m: string) => {
    setNote(m);
    window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(''), 3200);
  };
  const chunk = (list: Slot[]): [Slot | undefined, Slot | undefined][] => {
    const out: [Slot | undefined, Slot | undefined][] = [];
    for (let i = 0; i < list.length; i += 2) out.push([list[i], list[i + 1]]);
    return out;
  };
  const addToCart = (p: StoreProduct) => {
    setCart((c) => c + 1);
    flash(`${p.name} added to the basket.`);
  };

  useEffect(() => {
    // Escape closes the full-screen preview overlay.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const [beat, setBeat] = useState(0);
  /** A manual jump on one carousel, held as an offset from the shared beat so the others keep rotating in step. */
  const [offset, setOffset] = useState<Record<string, number>>({});

  useEffect(() => {
    const t = window.setInterval(() => setBeat((v) => v + 1), 4500);
    return () => window.clearInterval(t);
  }, []);

  /** Every banner slot rotates: the slot asset is slide 1 and each staged slide follows it on the shared beat. */
  const frame = (slot: Slot | undefined, fallback: string, height: string, extra = '') => {
    const asset = slot ? assetFor(slot) : undefined;
    const slides = [asset?.src, ...tilesFor(slot).map((t) => t.src)].filter(Boolean) as string[];
    const list = slides.length ? slides : [fallback];
    const key = slot?.key ?? 'static';
    const idx = (beat + (offset[key] ?? 0)) % list.length;
    // Snap this carousel to slide i by storing a per-slot offset from the shared beat (positive modulo).
    const go = (i: number) => setOffset((o) => ({ ...o, [key]: ((((i - beat) % list.length) + list.length) % list.length) }));
    return (
      <div key={slot?.key} className={`group relative ${height} rounded-xl overflow-hidden bg-slate-100 ${extra}`}>
        {list.map((s, i) => (
          <img
            key={`${s}-${i}`}
            src={s}
            alt={slot?.title ?? ''}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${i === idx ? 'opacity-100' : 'opacity-0'}`}
            style={{ objectPosition: slot ? posOf(slot) : '50% 50%' }}
          />
        ))}
        {list.length > 1 && (
          <>
            <div className="absolute bottom-3 inset-x-0 flex items-center justify-center gap-1.5">
              {list.map((_, i) => (
                <button
                  key={i}
                  aria-label={`Slide ${i + 1}`}
                  onClick={() => go(i)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${i === idx ? 'w-5 bg-white' : 'w-1.5 bg-white/50 hover:bg-white/90'}`}
                />
              ))}
            </div>
            <button
              aria-label="Previous slide"
              onClick={() => go((idx - 1 + list.length) % list.length)}
              className="absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/35 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer hover:bg-black/55"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              aria-label="Next slide"
              onClick={() => go((idx + 1) % list.length)}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/35 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer hover:bg-black/55"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}
        {asset || !slot ? (
          asset ? (
            <span className="absolute top-3 left-3 px-2 py-1 rounded-md bg-black/55 text-white text-[9px] font-bold uppercase tracking-wider">
              {draft[assetKey(page.key, slot!.key, 'desktop')] ? 'Queued' : 'Live'} · {slot!.title}
              {list.length > 1 ? ` · ${list.length} slides` : ''}
            </span>
          ) : null
        ) : slides.length ? (
          <span className="absolute top-3 left-3 px-2 py-1 rounded-md bg-amber-100/95 text-[#8a5a00] text-[9px] font-bold uppercase tracking-wider">
            Ad slides only · {slot.title} · {list.length} slide{list.length === 1 ? '' : 's'}
          </span>
        ) : (
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-white/75 px-3 text-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#8a5a00]">{slot.title}</span>
            <span className="text-[10px] text-slate-500">{slot.size} · no asset bound</span>
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-[#0b1220]/80">
      <div className="shrink-0 flex items-center gap-3 px-4 sm:px-6 py-2.5 bg-[#121B2F] border-b border-white/10">
        <button onClick={onClose} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold cursor-pointer transition-colors">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to studio
        </button>
        <span className="flex items-center gap-1.5 text-[11px] font-bold text-white">
          <span className="w-2 h-2 rounded-full bg-[#F5942F]" /> Aéthos
        </span>
        <span className="flex-1 min-w-0 truncate text-[10px] text-slate-400">aethos.store{page.path} · desktop · {page.name}</span>
        <span className="hidden sm:block text-[10px] font-bold text-[#F5942F]">Preview only — nothing published</span>
        <span className="flex items-center gap-1.5 text-[10px] font-bold text-white">
          <ShoppingBag className="w-3.5 h-3.5" /> {fmtInt(cart)} in cart
        </span>
      </div>

      <div className="flex-1 overflow-y-auto bg-white">
        {isHomepage(page.key) ? (
        <div className="w-full max-w-[1440px] mx-auto pb-20">
          <section className="w-full px-6 pt-6">
            {frame(heroSlot, STORE_FALLBACK.hero, 'h-[320px] sm:h-[500px]')}
          </section>

          <section className="w-full py-8 px-6">
            <div className="grid grid-cols-5 lg:grid-cols-10 gap-x-5 gap-y-6">
              {STORE_CATEGORIES.map((c) => (
                <button key={c.label} onClick={() => flash(`${c.label} is storefront merchandising — banner slots are the image positions on this page.`)} className="flex flex-col items-center gap-2 group cursor-pointer">
                  <span className="w-12 h-12 sm:w-[68px] sm:h-[68px] rounded-full overflow-hidden bg-slate-100 ring-1 ring-slate-200 group-hover:ring-2 group-hover:ring-[#094777] transition-all">
                    <img src={c.img} alt={c.label} className="w-full h-full object-cover" />
                  </span>
                  <span className="text-[9px] sm:text-[11px] font-semibold text-[#101828] leading-tight text-center">{c.label}</span>
                </button>
              ))}
            </div>
          </section>

          <Region title="Featured Products" cta="Explore Products" onCta={() => flash('Explore Products opens the catalog index on the live storefront.')}>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-5 gap-y-6">
              {STORE_PRODUCTS.slice(0, 10).map((p) => (
                <StoreCard key={p.name} p={p} onAdd={() => addToCart(p)} onBuy={() => flash(`${p.name} sent to checkout · LKR ${fmtInt(p.price)}`)} />
              ))}
            </div>
          </Region>

          {chunk(pairSlots).map(([a, b], i) => (
            <section key={`pair-${i}`} className="w-full px-6 py-[45px]">
              <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-6">
                {frame(a, STORE_FALLBACK.feature, 'h-[260px] sm:h-[472px]')}
                {frame(b, STORE_FALLBACK.capsule, 'h-[260px] sm:h-[472px]')}
              </div>
            </section>
          ))}

          {masonrySlots.length > 0 && (
            <Region title="Featured Collections" cta="Explore Categories" onCta={() => flash('Explore Categories opens the department index on the live storefront.')}>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-[7fr_3fr_3fr_7fr] lg:grid-rows-2 lg:h-[600px]">
                {frame(masonrySlots[0], STORE_FALLBACK.categories[0], 'h-[300px] lg:h-full', 'lg:col-start-1 lg:row-start-1 lg:row-end-3')}
                {frame(masonrySlots[1], STORE_FALLBACK.categories[1], 'h-[280px] lg:h-full', 'lg:col-start-2 lg:col-end-4 lg:row-start-1')}
                {frame(masonrySlots[2], STORE_FALLBACK.categories[2], 'h-[280px] lg:h-full', 'lg:col-start-2 lg:row-start-2')}
                {frame(masonrySlots[3], STORE_FALLBACK.categories[3], 'h-[280px] lg:h-full', 'lg:col-start-3 lg:row-start-2')}
                {frame(masonrySlots[4], STORE_FALLBACK.categories[4], 'h-[300px] lg:h-full', 'lg:col-start-4 lg:row-start-1 lg:row-end-3')}
              </div>
            </Region>
          )}

          <Region title="Featured Packages" cta="Explore Packages" onCta={() => flash('Explore Packages opens the capsule index on the live storefront.')}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {STORE_PACKAGES.map((k) => (
                <StorePkgCard key={k.name} k={k} onAdd={() => flash(`${k.name} added to cart.`)} onBuy={() => flash(`${k.name} sent to checkout · LKR ${fmtInt(k.price)}`)} />
              ))}
            </div>
            <div className="mt-[90px]">
              {frame(stripSlots[0], STORE_FALLBACK.strip, 'h-[260px] sm:h-[472px]')}
            </div>
          </Region>

          <Region title="Trending Now" cta="Explore Trends" onCta={() => flash('Explore Trends opens the trend rail on the live storefront.')}>
            <div className="grid grid-cols-1 lg:grid-cols-[542px_1fr] gap-6">
              {frame(verticalSlots[0], STORE_FALLBACK.trending, 'h-[300px] lg:h-[600px]')}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-5 content-start">
                {STORE_PRODUCTS.slice(0, 6).map((p) => (
                  <StoreCard key={p.name} p={p} onAdd={() => addToCart(p)} onBuy={() => flash(`${p.name} sent to checkout · LKR ${fmtInt(p.price)}`)} />
                ))}
              </div>
            </div>
          </Region>

          <Region title="New Arrivals" cta="Explore New Items" onCta={() => flash('Explore New Items opens the arrivals feed on the live storefront.')}>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-5 gap-y-6">
              {STORE_PRODUCTS.slice(2, 12).map((p) => (
                <StoreCard key={p.name} p={p} badge="new" onAdd={() => addToCart(p)} onBuy={() => flash(`${p.name} sent to checkout · LKR ${fmtInt(p.price)}`)} />
              ))}
            </div>
          </Region>

          <section className="w-full px-6 py-[45px]">
            <div className="w-full bg-[#104a7c] rounded-xl p-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6 mb-10">
              <div className="flex flex-col gap-2">
                <span className="text-[#fb923c] font-bold text-sm tracking-widest">AÉTHOS DEALS</span>
                <h2 className="text-white text-3xl sm:text-4xl font-bold">Worth discovering before it's gone.</h2>
                <p className="text-blue-100 mt-1">Explore limited-time offers across selected products.</p>
              </div>
              <button onClick={() => flash('Shop Deals takes the shopper to the discounted rail below.')} className="shrink-0 bg-[#fb923c] hover:bg-[#ea832d] text-white px-8 py-3 rounded-md font-semibold transition-colors cursor-pointer">
                Shop Deals
              </button>
            </div>

            <Region title="Discounted Items" cta="Explore Discount Items" onCta={() => flash('Explore Discount Items opens the clearance feed on the live storefront.')}>
              <div className="grid grid-cols-1 lg:grid-cols-[826px_1fr] gap-5">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-5 content-start">
                  {STORE_PRODUCTS.filter((p) => p.was).map((p) => (
                    <StoreCard key={p.name} p={p} onAdd={() => addToCart(p)} onBuy={() => flash(`${p.name} sent to checkout · LKR ${fmtInt(p.price)}`)} />
                  ))}
                </div>
                {frame(verticalSlots[1], STORE_FALLBACK.arrivals, 'h-[300px] lg:h-full')}
              </div>
            </Region>
          </section>

          <section className="w-full px-6 py-10">
            <div className="relative w-full h-[320px] sm:h-[400px] bg-gray-200 rounded-xl overflow-hidden flex flex-col items-center justify-center text-center p-10">
              <img src={STORE_FALLBACK.cta} alt="" className="absolute inset-0 w-full h-full object-cover opacity-40" />
              <div className="relative z-10 flex flex-col items-center gap-6">
                <p className="text-[#104a7c] font-semibold text-base sm:text-lg">Explore products, collections and packages curated for everyday living.</p>
                <h2 className="text-[#104a7c] text-4xl sm:text-6xl font-black max-w-2xl leading-tight">Discover what's worth choosing.</h2>
                <button onClick={() => flash('Start Shopping is the storefront primary CTA — it is not a banner slot.')} className="bg-white text-[#104a7c] hover:bg-gray-50 px-8 py-3 rounded-full font-semibold transition-colors flex items-center gap-2 shadow-sm cursor-pointer">
                  Start Shopping <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </section>
        </div>
        ) : (
          <ListingBody page={page} sections={sections} draft={draft} live={live} focal={focal} onFlash={flash} />
        )}

        <StoreFooter onSubscribe={(email) => flash(email ? `Subscribed ${email} to the Aéthos offer list.` : 'The shopper has to type an address first.')} />
      </div>

      {note && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 max-w-[90vw] px-4 py-2.5 rounded-xl bg-[#121B2F] text-white text-[11px] font-semibold shadow-2xl">{note}</div>
      )}
    </div>
  );

}

// ------------------------------------------------------------------ listing page preview

const TRUST = [
  { icon: BadgeCheck, title: 'Premium Quality', copy: 'Every banner you place is served at the exact pixel size the frame asks for.' },
  { icon: ShieldCheck, title: 'Secure 256-Bit Checkout', copy: 'Apple Pay, Visa Infinite and Amex with instant biometric tokenisation.' },
  { icon: Truck, title: 'Island-wide Delivery', copy: 'Hand-sealed crates delivered chilled and humidity-stable within 48 hours.' },
];

/**
 * Everything except the homepage is one hero band over the page's own content,
 * plus however many extra banners the operator placed below it.
 */
function ListingBody({
  page,
  sections,
  draft,
  live,
  focal,
  onFlash,
}: {
  page: BannerPage;
  sections: Section[];
  draft: Record<string, BannerAsset>;
  live: Record<string, BannerAsset>;
  focal: Record<string, string>;
  onFlash: (m: string) => void;
}) {
  // First section slot is the hero band; the rest are the extra banners the operator placed below it.
  const [hero, ...placed] = sections.map((s) => s.slots[0]).filter(Boolean) as Slot[];

  const band = (slot: Slot | undefined, fallback: string) => {
    if (!slot) return null;
    const asset = draft[assetKey(page.key, slot.key, 'desktop')] ?? live[assetKey(page.key, slot.key, 'desktop')];
    return (
      <section key={slot.key} className="w-full px-6 py-6">
        <div className="relative w-full rounded-xl overflow-hidden bg-slate-100 border border-slate-200" style={{ aspectRatio: String(slot.aspect ?? 3.2), maxHeight: 560 }}>
          {asset ? (
            <img
              src={asset.src}
              alt={slot.title}
              className="absolute inset-0 w-full h-full object-cover"
              style={{ objectPosition: focalCss(focal[`${page.key}|${slot.key}`] ?? FOCAL_OPTIONS[0]) }}
            />
          ) : (
            <>
              <img src={fallback} alt="" className="absolute inset-0 w-full h-full object-cover opacity-25" />
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-center px-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#104a7c]">{slot.title}</span>
                <span className="text-[11px] text-slate-500">{slot.size} · no creative bound yet</span>
              </div>
            </>
          )}
          <span className="absolute top-3 left-3 px-2 py-1 rounded-md bg-black/55 text-white text-[9px] font-bold uppercase tracking-wider">
            {slot.title} · {slot.size}
          </span>
        </div>
      </section>
    );
  };

  const crumbs = ['Home', page.name.replace(/ Page$/, ''), page.key === 'product' ? STORE_PRODUCTS[0].name : 'Summer Sale'];

  const sidebar = (
    <aside className="hidden lg:block w-[240px] shrink-0 bg-white border border-[#EAECF0] rounded-xl p-4 h-fit space-y-5">
      <div>
        <span className={microLabel}>Bundle type</span>
        <div className="mt-2 space-y-1">
          {[['All packages', 50], ['Single-category', 35], ['Mixed-category', 15]].map(([label, n], i) => (
            <button
              key={label}
              onClick={() => onFlash(`${label} is storefront merchandising — the banner slots are the image positions on this page.`)}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[12px] cursor-pointer border ${
                i === 0 ? 'border-[#094777] text-[#094777] font-bold bg-[#094777]/[0.04]' : 'border-transparent text-slate-600 hover:bg-slate-50'
              }`}
            >
              {label} <span className="text-[11px] text-slate-400">{n}</span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <span className={microLabel}>Categories</span>
        <div className="mt-2 space-y-1.5">
          {STORE_CATEGORIES.slice(0, 8).map((c, i) => (
            <label key={c.label} className="flex items-center gap-2 text-[12px] text-slate-600 cursor-pointer">
              <input type="checkbox" className="accent-[#094777]" defaultChecked={i === 0} />
              <span className="flex-1 truncate">{c.label}</span>
              <span className="text-[11px] text-slate-400">{fmtInt(12 - i)}</span>
            </label>
          ))}
        </div>
      </div>
      <div>
        <span className={microLabel}>Price range (LKR)</span>
        <div className="mt-2 flex items-center gap-2">
          <input placeholder="Min" className="w-full px-2.5 py-1.5 text-[12px] border border-slate-200 rounded-lg focus:outline-none" />
          <span className="text-slate-300">-</span>
          <input placeholder="Max" className="w-full px-2.5 py-1.5 text-[12px] border border-slate-200 rounded-lg focus:outline-none" />
        </div>
      </div>
      <button onClick={() => onFlash('Filters are storefront state — the banner studio has none to clear.')} className={ghostBtn}>
        Clear all filters
      </button>
    </aside>
  );

  const catalogue = (
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[26px] font-bold text-[#101828]">Shop Summer Sale</h2>
          <p className="text-[13px] text-[#667085] mt-0.5">{fmtInt(48)} Products</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-2 border border-slate-200 rounded-lg bg-white">
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <input placeholder="Search products" className="w-[170px] text-[12px] focus:outline-none" />
          </div>
          <select className="px-3 py-2 border border-slate-200 rounded-lg bg-white text-[12px] cursor-pointer" defaultValue="low">
            <option value="low">Price: Low to High</option>
            <option value="high">Price: High to Low</option>
            <option value="new">Newest first</option>
          </select>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-4">
        <span className="text-[12px] text-slate-500">Active Filters:</span>
        {['All Categories', 'Max: $350'].map((f) => (
          <span key={f} className="px-2.5 py-1 rounded-md bg-[#094777]/[0.06] text-[#094777] text-[11px] font-bold">
            {f} ×
          </span>
        ))}
        <button onClick={() => onFlash('Filters are storefront state — the banner studio has none to clear.')} className="text-[12px] font-bold text-[#F5942F] cursor-pointer">
          Clear Filter
        </button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-5 mt-6">
        {STORE_PRODUCTS.slice(0, 8).map((p) => (
          <StoreCard key={p.name} p={p} onAdd={() => onFlash(`${p.name} added to the basket.`)} onBuy={() => onFlash(`${p.name} sent to checkout · ${fmtMoney(p.price)}`)} />
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 mt-8">
        <span className="text-[12px] text-slate-500">
          Showing <b className="text-[#101828]">1</b> to <b className="text-[#101828]">8</b> of <b className="text-[#101828]">{fmtInt(48)}</b> Products
        </span>
        <div className="flex items-center gap-1.5">
          {['1', '2', '3', '…', '9'].map((n, i) => (
            <button
              key={n}
              onClick={() => onFlash(`Page ${n} of the storefront catalog — the banner preview always shows page one.`)}
              className={`w-8 h-8 rounded-lg text-[12px] font-bold cursor-pointer border ${i === 0 ? 'bg-[#101828] text-white border-[#101828]' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  const product = (
    <div className="min-w-0 flex-1">
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8">
        <div>
          <div className="h-[380px] rounded-xl overflow-hidden bg-[#F2F4F7]">
            <img src={STORE_PRODUCTS[0].img} alt={STORE_PRODUCTS[0].name} className="w-full h-full object-cover" />
          </div>
          <div className="grid grid-cols-4 gap-3 mt-3">
            {STORE_PRODUCTS.slice(0, 4).map((p) => (
              <span key={p.name} className="block h-[86px] rounded-lg overflow-hidden bg-[#F2F4F7] border border-[#EAECF0]">
                <img src={p.img} alt="" className="w-full h-full object-cover" />
              </span>
            ))}
          </div>
        </div>
        <div className="space-y-3">
          <h2 className="text-[26px] font-bold text-[#101828] leading-tight">{STORE_PRODUCTS[0].name}</h2>
          <div className="flex items-center gap-2">
            <Star className="w-4 h-4 fill-[#0A3866] text-[#0A3866]" />
            <b className="text-[13px]">{STORE_PRODUCTS[0].rating}</b>
            <span className="text-[12px] text-slate-500">({fmtInt(STORE_PRODUCTS[0].reviews)} reviews) · {fmtInt(STORE_PRODUCTS[0].buyers)}+ bought this item</span>
          </div>
          <p className="text-[13px] text-[#667085] leading-relaxed">{STORE_PRODUCTS[0].blurb}</p>
          <span className="block text-[24px] font-bold text-[#F5942F]">{fmtMoney(STORE_PRODUCTS[0].price)}</span>
          <div className="flex items-center gap-3">
            <button onClick={() => onFlash(`${STORE_PRODUCTS[0].name} added to the basket.`)} className={ghostBtn}>
              <ShoppingBag className="w-3.5 h-3.5" /> Add to cart
            </button>
            <button onClick={() => onFlash(`${STORE_PRODUCTS[0].name} sent to checkout.`)} className={darkBtn}>
              Buy Now
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            The gallery above is merchandising, not a banner slot. This page advertises through its hero band{placed.length ? ` and the ${fmtInt(placed.length)} banner${placed.length === 1 ? '' : 's'} below` : ''}.
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 mt-8">
        {STORE_PRODUCTS.slice(4, 8).map((p) => (
          <StoreCard key={p.name} p={p} onAdd={() => onFlash(`${p.name} added to the basket.`)} onBuy={() => onFlash(`${p.name} sent to checkout · ${fmtMoney(p.price)}`)} />
        ))}
      </div>
    </div>
  );

  const basket = (
    <div className="min-w-0 flex-1 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-8">
      <div className="space-y-3">
        {STORE_PRODUCTS.slice(0, 3).map((p) => (
          <div key={p.name} className="flex items-center gap-4 bg-white border border-[#EAECF0] rounded-xl p-3">
            <span className="w-[84px] h-[84px] rounded-lg overflow-hidden bg-[#F2F4F7] shrink-0">
              <img src={p.img} alt="" className="w-full h-full object-cover" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-[14px] font-semibold text-[#101828] truncate">{p.name}</h3>
              <p className="text-[12px] text-slate-500 truncate">{p.blurb}</p>
              <span className="text-[14px] font-bold text-[#F5942F]">{fmtMoney(p.price)}</span>
            </div>
            <button onClick={() => onFlash(`${p.name} removed from the basket.`)} className="text-[11px] font-bold text-slate-400 hover:text-red-500 cursor-pointer">
              Remove
            </button>
          </div>
        ))}
      </div>
      <div className="bg-white border border-[#EAECF0] rounded-xl p-4 h-fit space-y-2.5">
        <span className={microLabel}>Order summary</span>
        <div className="flex items-center justify-between text-[13px]"><span className="text-slate-500">Subtotal</span><b>{fmtMoney(48500)}</b></div>
        <div className="flex items-center justify-between text-[13px]"><span className="text-slate-500">Delivery</span><b className="text-[#0B7A50]">Free</b></div>
        <div className="border-t border-[#EAECF0] pt-2.5 flex items-center justify-between text-[15px]"><span className="font-bold">Total</span><b className="text-[#F5942F]">{fmtMoney(48500)}</b></div>
        <button onClick={() => onFlash('Checkout is storefront state — the banner preview cannot place an order.')} className={`${darkBtn} w-full justify-center`}>
          Proceed to checkout
        </button>
      </div>
    </div>
  );

  return (
    <>
      {band(hero, STORE_FALLBACK.hero)}
      <section className="w-full px-6">
        <div className="flex items-center gap-2 text-[12px] text-slate-500 pb-5">
          {crumbs.map((c, i) => (
            <span key={c} className="flex items-center gap-2">
              {i > 0 && <span>/</span>}
              <span className={i === crumbs.length - 1 ? 'font-semibold text-[#101828]' : ''}>{c}</span>
            </span>
          ))}
        </div>
        <div className="flex gap-6 items-start">
          {page.key === 'product' || page.key === 'cart' ? null : sidebar}
          {page.key === 'product' ? product : page.key === 'cart' ? basket : catalogue}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mt-10">
          {TRUST.map((t) => (
            <div key={t.title} className="flex items-start gap-3 bg-[#F5F5F4] rounded-xl p-4">
              <span className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center shrink-0">
                <t.icon className="w-4 h-4 text-[#094777]" />
              </span>
              <div className="min-w-0">
                <h3 className="text-[13px] font-bold text-[#101828]">{t.title}</h3>
                <p className="text-[12px] text-slate-500 mt-0.5 leading-snug">{t.copy}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
      {placed.map((slot, i) => band(slot, [STORE_FALLBACK.feature, STORE_FALLBACK.capsule, STORE_FALLBACK.strip, STORE_FALLBACK.trending, STORE_FALLBACK.arrivals][i % 5]))}
    </>
  );
}

// ------------------------------------------------------------------ storefront building blocks

function Region({ title, cta, onCta, children }: { title: string; cta: string; onCta: () => void; children: React.ReactNode }) {
  return (
    <section className="w-full px-6 py-[45px]">
      <h2 className="text-[#101828] text-[26px] sm:text-[32px] font-bold">{title}</h2>
      <div className="flex items-end justify-between gap-4 mt-3 mb-8">
        <p className="text-[#364153] text-[15px] sm:text-base">Everything you need, thoughtfully grouped.</p>
        <button onClick={onCta} className="shrink-0 flex items-center gap-1.5 text-[14px] sm:text-[15px] font-semibold text-[#101828] underline underline-offset-4 cursor-pointer hover:text-[#094777]">
          {cta} <ArrowRight className="w-4 h-4" />
        </button>
      </div>
      {children}
    </section>
  );
}

const CartAddIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" className="shrink-0">
    <path d="M2.5 4.5h3.2l1.1 4" stroke="#094777" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M5.8 8h15c0.6 0 1 0.5 0.9 1.1l-1.4 6c-0.1 0.6-0.6 1-1.2 1H8.3c-0.6 0-1.1-0.4-1.2-1L5.8 8z" fill="#094777" />
    <path d="M13.2 10.2v3.8M11.3 12.1h3.8" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="9.2" cy="18.8" r="1.5" fill="white" stroke="#094777" strokeWidth="1.6" />
    <circle cx="16.5" cy="18.8" r="1.5" fill="white" stroke="#094777" strokeWidth="1.6" />
  </svg>
);

function StoreCard({ p, badge, onAdd, onBuy }: { p: StoreProduct; badge?: 'new'; onAdd?: () => void; onBuy?: () => void }) {
  const [saved, setSaved] = useState(false);
  // Percent off, derived from the original price; 0 when the product has no discount.
  const off = p.was ? Math.round((1 - p.price / p.was) * 100) : 0;
  return (
    <article className="bg-white border border-[#EAECF0] rounded-[10px] overflow-hidden flex flex-col hover:shadow-lg transition-shadow">
      <div className="relative h-[150px] sm:h-[170px] bg-[#F2F4F7]">
        <img src={p.img} alt={p.name} className="w-full h-full object-cover" />
        {badge === 'new' && (
          <span className="absolute top-0 left-2 bg-[#1b4a78] text-white text-[9px] font-bold tracking-widest px-1 py-2 [writing-mode:vertical-rl] rotate-180">NEW</span>
        )}
        <button onClick={() => setSaved((v) => !v)} aria-label="Save" className="absolute top-2.5 right-3 w-[25px] h-[25px] rounded-full bg-white shadow flex items-center justify-center cursor-pointer">
          <Bookmark className={`w-2.5 h-2.5 ${saved ? 'fill-[#101828] text-[#101828]' : 'text-[#101828]'}`} />
        </button>
        <span className="absolute left-3 bottom-2 flex items-center gap-1.5 px-1.5 py-1 rounded bg-white/95 shadow-sm">
          <ShoppingBag className="w-3 h-3 text-[#475467]" />
          <span className="text-[9px] font-medium text-[#344054]">{fmtInt(p.buyers)}+ bought this item</span>
        </span>
      </div>
      <div className="flex flex-col flex-1 p-3">
        <div className="flex items-start justify-between gap-1">
          <h3 className="truncate text-[13px] font-semibold text-[#101828]">{p.name}</h3>
          <span className="shrink-0 flex items-center gap-1">
            <Star className="w-3 h-3 fill-[#0A3866] text-[#0A3866]" />
            <b className="text-[11px] text-[#101828]">{p.rating.toFixed(1)}</b>
            <span className="text-[10px] text-[#8896AB]">({p.reviews})</span>
          </span>
        </div>
        <p className="mt-1 text-[10px] leading-[16px] text-[#667085] line-clamp-2 min-h-[32px]">{p.blurb}</p>
        <div className="border-t border-[#EAECF0] mt-2 mb-2" />
        <div className="flex items-center justify-between gap-1 mb-2.5">
          <span className="flex items-baseline gap-1 min-w-0">
            <span className="text-[#F5942F] text-[13px] font-semibold whitespace-nowrap">{fmtMoney(p.price)}</span>
            {p.was && <span className="text-[#9CA3AF] text-[10px] line-through whitespace-nowrap">{fmtMoney(p.was)}</span>}
          </span>
          {off > 0 && <span className="shrink-0 px-1.5 rounded bg-red-500/10 text-[#F62D2D] text-[10px] font-bold">{off}% OFF</span>}
        </div>
        {p.wallet && (
          <div className="flex items-center gap-1 mb-2.5">
            <span className="px-1.5 py-0.5 rounded bg-[#4D3B8F] text-white text-[8px] font-bold">KOKO</span>
            <span className="px-1.5 py-0.5 rounded bg-[#0B7A50] text-white text-[8px] font-bold">mintpay</span>
          </div>
        )}
        <div className="mt-auto flex items-center gap-2">
          <button onClick={onAdd} aria-label="Add to cart" className="w-[34px] h-[32px] rounded-[5px] border border-[#094777] bg-white flex items-center justify-center hover:bg-slate-50 cursor-pointer shrink-0">
            <CartAddIcon />
          </button>
          <button onClick={onBuy} className="flex-1 h-[32px] rounded-[5px] bg-[#094777] hover:bg-[#073860] text-white text-[10px] font-semibold cursor-pointer transition-colors">
            Buy Now
          </button>
        </div>
      </div>
    </article>
  );
}

function StorePkgCard({ k, onAdd, onBuy }: { k: StorePackage; onAdd?: () => void; onBuy?: () => void }) {
  const [saved, setSaved] = useState(false);
  const off = Math.round((1 - k.price / k.was) * 100);
  return (
    <article className="bg-white border border-[#EAECF0] rounded-[10px] overflow-hidden flex flex-col hover:shadow-lg transition-shadow">
      <div className="relative h-[150px] sm:h-[170px] bg-[#F2F4F7]">
        <img src={k.imgs[0]} alt={k.name} className="w-full h-full object-cover" />
        {k.badge === 'new' && (
          <span className="absolute top-0 left-2 bg-[#1b4a78] text-white text-[9px] font-bold tracking-widest px-1 py-2 [writing-mode:vertical-rl] rotate-180">NEW</span>
        )}
        {k.badge === 'out' && (
          <span className="absolute top-0 left-2 bg-[#787878] text-white text-[8px] font-semibold tracking-widest px-1 py-2 [writing-mode:vertical-rl] rotate-180">OUT OF STOCK</span>
        )}
        <button onClick={() => setSaved((v) => !v)} aria-label="Save" className="absolute top-2.5 right-3 w-[25px] h-[25px] rounded-full bg-white shadow flex items-center justify-center cursor-pointer">
          <Bookmark className={`w-2.5 h-2.5 ${saved ? 'fill-[#101828] text-[#101828]' : 'text-[#101828]'}`} />
        </button>
        <span className="absolute left-3 bottom-2 flex items-center gap-1.5 px-1.5 py-1 rounded bg-white/95 shadow-sm">
          <ShoppingBag className="w-3 h-3 text-[#475467]" />
          <span className="text-[9px] font-medium text-[#344054]">1,256+ bought this item</span>
        </span>
      </div>
      <div className="flex flex-col flex-1 p-3">
        <div className="flex items-start justify-between gap-1">
          <h3 className="truncate text-[13px] font-semibold text-[#101828]">{k.name}</h3>
          <span className="shrink-0 flex items-center gap-1">
            <Star className="w-3 h-3 fill-[#0A3866] text-[#0A3866]" />
            <b className="text-[11px] text-[#101828]">4.5</b>
            <span className="text-[10px] text-[#8896AB]">(128)</span>
          </span>
        </div>
        <p className="mt-1 text-[10px] leading-[16px] text-[#667085] line-clamp-2 min-h-[32px]">{k.story}</p>
        <div className="grid grid-cols-4 gap-2 mt-2.5">
          {[0, 1, 2, 3].map((i) =>
            i < k.imgs.length ? (
              <img key={i} src={k.imgs[i]} alt="" className="aspect-square w-full rounded-lg object-cover bg-[#F2F4F7]" />
            ) : (
              <span key={i} className="relative aspect-square w-full rounded-lg overflow-hidden bg-[#F2F4F7]">
                <img src={k.imgs[0]} alt="" className="absolute inset-0 w-full h-full object-cover opacity-40" />
                <span className="absolute inset-0 flex items-center justify-center text-[13px] font-bold text-[#101828]">{k.extra}+</span>
              </span>
            )
          )}
        </div>
        <div className="border-t border-[#EAECF0] mt-3 mb-2" />
        <div className="flex items-center gap-1.5 mb-2.5">
          <span className="text-[#F5942F] text-[13px] font-semibold">{fmtMoney(k.price)}</span>
          <span className="text-[#9CA3AF] text-[10px] line-through">{fmtMoney(k.was)}</span>
          <span className="ml-auto px-1.5 rounded bg-red-500/10 text-[#F62D2D] text-[10px] font-bold">{off}% OFF</span>
        </div>
        <div className="mt-auto flex items-center gap-2">
          <button onClick={onAdd} aria-label="Add bundle to cart" className="w-[34px] h-[32px] rounded-[5px] border border-[#094777] bg-white flex items-center justify-center hover:bg-slate-50 cursor-pointer shrink-0">
            <CartAddIcon />
          </button>
          <button
            onClick={onBuy}
            disabled={k.badge === 'out'}
            className="flex-1 h-[32px] rounded-[5px] bg-[#094777] hover:bg-[#073860] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-[10px] font-semibold cursor-pointer transition-colors"
          >
            {k.badge === 'out' ? 'Sold Out' : 'Buy Now'}
          </button>
        </div>
      </div>
    </article>
  );
}

function StoreFooter({ onSubscribe }: { onSubscribe: (email: string) => void }) {
  const [email, setEmail] = useState('');
  return (
    <footer className="bg-[#104a7c] text-white">
      <div className="max-w-[1440px] mx-auto px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1.4fr] gap-8">
        <div>
          <p className="flex items-center gap-2 text-[18px] font-bold">
            <span className="w-3 h-3 rounded-full bg-[#F5942F]" /> Aéthos
          </p>
          <p className="text-[12px] leading-[20px] text-slate-300 mt-4">
            Everyday Essentials And Considered Finds, Delivered Island-Wide. Curated Categories, Honest Prices, And Support That Actually Responds.
          </p>
          <ul className="mt-5 space-y-2.5 text-[11px] text-slate-300">
            <li className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5 text-[#F5942F]" /> 124 Peradeniya Road, Kandy, Sri Lanka</li>
            <li className="flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-[#F5942F]" /> +94 81 222 4567</li>
            <li className="flex items-center gap-2"><Mail className="w-3.5 h-3.5 text-[#F5942F]" /> Hello@Aethos.Lk</li>
          </ul>
        </div>
        {FOOTER_COLS.map((col) => (
          <div key={col.title}>
            <p className="text-[11px] font-bold uppercase tracking-wider">{col.title}</p>
            <ul className="mt-4 space-y-3">
              {col.links.map((l) => (
                <li key={l}>
                  <a onClick={() => onSubscribe('')} className="text-[12px] text-slate-300 hover:text-white cursor-pointer">{l}</a>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider">Subscribe</p>
          <p className="text-[12px] text-slate-300 mt-4 leading-[19px]">Get Early Access To Sales, New Arrivals, And Members-Only Offers.</p>
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-white/10 p-1.5">
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter your email" className="flex-1 min-w-0 bg-transparent px-2 text-[12px] text-white placeholder:text-slate-400 focus:outline-none" />
            <button onClick={() => onSubscribe(email.trim())} className="shrink-0 px-4 py-2 rounded-lg bg-white text-[#104a7c] text-[11px] font-bold cursor-pointer hover:bg-slate-100">
              Subscribe
            </button>
          </div>
          <div className="mt-5 flex items-center gap-2.5">
            {[Facebook, Instagram, Twitter, Youtube, Music2].map((Icon, i) => (
              <span key={i} className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors">
                <Icon className="w-4 h-4" />
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="max-w-[1440px] mx-auto px-6 py-6 flex flex-col lg:flex-row lg:items-center gap-6">
          <p className="flex items-center gap-3 text-[11px] font-bold uppercase tracking-wider">
            We accept
            {['VISA', 'Mastercard', 'Amex', 'PayPal', 'COD'].map((b) => (
              <span key={b} className="px-2.5 py-1.5 rounded-md bg-white text-[#104a7c] text-[10px] font-bold">{b}</span>
            ))}
          </p>
          <p className="lg:ml-auto flex flex-wrap items-center gap-6 text-[11px] text-slate-300">
            <span className="flex items-center gap-2"><ShieldCheck className="w-4 h-4" /> Secure checkout</span>
            <span className="flex items-center gap-2"><Truck className="w-4 h-4" /> Island-wide delivery</span>
            <span className="flex items-center gap-2"><RotateCcw className="w-4 h-4" /> Easy 7-day returns</span>
          </p>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="max-w-[1440px] mx-auto px-6 py-5 flex flex-col sm:flex-row sm:items-center gap-4 text-[11px] text-slate-400">
          <p>Copyright © 2026 Aéthos Pvt Ltd. All rights reserved. Developed By allinOne.</p>
          <p className="sm:ml-auto flex flex-wrap items-center gap-5">
            {['Terms of Service', 'Privacy Policy', 'Cookie Policy', 'Sitemap'].map((l) => (
              <a key={l} onClick={() => onSubscribe('')} className="hover:text-white cursor-pointer">{l}</a>
            ))}
          </p>
        </div>
      </div>
    </footer>
  );
}
