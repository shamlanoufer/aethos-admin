// The package create/edit screen. Packages swaps its list for this editor when a row is opened for
// editing or Create New Package fires; initial values come from a deep clone of the `pkg` prop, or
// from DRAFT_SEED() for a new capsule. Nothing reaches the catalog until onSave hands the draft back.
import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  BarChart3,
  Bold,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Copy,
  GripVertical,
  Image as ImageIcon,
  Info,
  Italic,
  Layers,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Lock,
  Package,
  Pencil,
  Plus,
  PlusCircle,
  Quote,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Star,
  Store,
  Tag,
  Trash2,
  Upload,
  UploadCloud,
  X,
} from 'lucide-react';
import { CancelButton, Modal, ModalFoot, T, Toggle, fmtInt } from './ui';
import { useCrumbs } from './Crumbs';
import { PkgThumb } from './PkgThumb';
import PackageCard from './PackageCard';
import {
  AddOn,
  CuratedPackage,
  CustomGroup,
  GalleryAsset,
  GroupKind,
  PKG_CATALOG,
  PKG_CATEGORIES,
  PKG_PRESETS,
  Choice,
  addOnPrice,
  benchmarkTotal,
  blankGroup,
  bundleSavings,
  catalogItem,
  lkrDelta,
  marginHealth,
  money,
  msrpTotal,
  presetGroups,
  readiness,
  savingsPct,
  shortName,
  simulate,
  LKR,
  validatePackage,
} from './packagesData';

// ------------------------------------------------------------------ screen constants
const MAX_MEDIA = 8;

/** Inside the populated sandbox card the gate reads without its minimum-count suffixes. */
const READY_SHORT = ['Basic Info & Story', 'Keepsake Gallery', 'Core Items', 'Customizer Groups', 'Companion Add-Ons'];

/** Mock inputs sit on a filled grey plate rather than white. */
const field =
  'w-full px-3.5 py-2.5 text-[13px] font-semibold text-slate-800 border border-[#E4E7EC] rounded-lg bg-[#F9FAFB] placeholder:font-normal placeholder:text-[#98A2B3] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#094777]/12 focus:border-[#094777]';
const tiny =
  'px-2.5 py-1.5 text-[11px] font-bold text-slate-800 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15';
const whiteField =
  'w-full px-3 py-2 text-[13px] font-semibold text-slate-800 border border-[#E4E7EC] rounded-lg bg-white placeholder:font-normal placeholder:text-[#98A2B3] focus:outline-none focus:ring-2 focus:ring-[#094777]/12 focus:border-[#094777]';

/** Quiet grey plate the mock uses to group rows, footers and option cards. */
const plate = 'rounded-xl bg-[#F7F8FA] border border-[#EDF0F3]';

/** Navy primary button in the mock's proportions: 13px bold, 12px padding, 8px radius. */
const solidBtn =
  'inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#094777] hover:bg-[#073860] text-white text-[13px] font-bold cursor-pointer transition-colors whitespace-nowrap';

/** The four step cards; done() lights the jump buttons in the publish-rejected dialog. */
const STEPS = [
  { n: 1, id: 'pkg-step-1', label: 'Package Information & Identity', done: (p: CuratedPackage) => !!p.name.trim() && !!p.category && p.base > 0 },
  { n: 2, id: 'pkg-step-2', label: 'Included Base Components', done: (p: CuratedPackage) => p.core.length >= 2 },
  { n: 3, id: 'pkg-step-3', label: 'Package Customization Engine', done: (p: CuratedPackage) => !p.customizerOn || p.groups.length > 0 },
  { n: 4, id: 'pkg-step-4', label: 'Package Add-Ons & Curated Pairing', done: (p: CuratedPackage) => p.addOns.length > 0 },
];

// ------------------------------------------------------------------ form primitives
function Card({
  step,
  title,
  sub,
  anchor,
  actions,
  editing,
  children,
}: {
  step: number;
  title: string;
  sub: string;
  anchor: string;
  actions?: React.ReactNode;
  editing: boolean;
  children: React.ReactNode;
}) {
  return (
    <div id={anchor} className={`${T.card} p-5 sm:p-7 scroll-mt-4`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          {!editing && (
            <span className="w-9 h-9 shrink-0 rounded-lg bg-[#F2F4F7] border border-[#E9EDF2] flex items-center justify-center text-[13px] font-bold text-slate-700">
              {step}
            </span>
          )}
          <div className="min-w-0">
            <h3 className="text-[15px] font-bold text-slate-900 tracking-tight">
              {editing ? `Step ${step}: ${title}` : title}
            </h3>
            <p className="text-[13px] text-slate-500 mt-1 max-w-2xl leading-snug">{sub}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">{actions}</div>
      </div>
      <div className="mt-5">{children}</div>
    </div>
  );
}

function Field({ label, required, aside, children }: { label: string; required?: boolean; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="flex items-center justify-between gap-2 mb-2">
        <span className="text-[13px] font-bold text-slate-800">
          {label}
          {required && <span className="text-rose-600"> *</span>}
        </span>
        {aside}
      </span>
      {children}
    </label>
  );
}

/** A control that sits inside one of the mock's grey plates, so it keeps a white field. */
function MiniField({ label, muted, children }: { label: string; muted?: boolean; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className={`block text-[11.5px] font-semibold mb-1.5 ${muted ? 'text-[#98A2B3]' : 'text-slate-500'}`}>{label}</span>
      {children}
    </label>
  );
}

/** Select styled as one of the mock's plates, with the chevron drawn rather than native. */
function Sel({ value, onChange, children }: { value: string; onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void; children: React.ReactNode }) {
  return (
    <span className="relative block">
      <select value={value} onChange={onChange} className={`${field} appearance-none pr-10 w-full`}>
        {children}
      </select>
      <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
    </span>
  );
}

/** The line the mock prints at the right of a group header, naming the dialog style. */
const KIND_NOTE: Record<GroupKind, string> = {
  radio: 'Single Selection • Min 1 / Max 1',
  swatch: 'Single Selection • Swatch Picker',
  picker: 'Single Selection • Picker',
};

const radioPill = 'text-[12px] rounded-full px-3 py-1.5 whitespace-nowrap';

/** Each dialog style words and dresses its price line differently. */
function optPrice(kind: GroupKind, delta: number, image: boolean) {
  if (kind === 'radio')
    return delta <= 0
      ? { text: 'Included (+LKR 0)', cls: `${radioPill} font-semibold text-slate-600 bg-[#EEF1F4]` }
      : { text: `+${LKR(delta)}`, cls: `${radioPill} font-bold text-[#094777] bg-[#E1EAF6]` };
  if (kind === 'swatch')
    return delta <= 0
      ? { text: 'Included (+LKR 0)', cls: 'text-[12px] font-semibold text-slate-500' }
      : { text: `+${LKR(delta)} Surcharge`, cls: 'text-[12px] font-bold text-[#094777]' };
  if (image)
    return delta <= 0
      ? { text: 'Included (+LKR 0)', cls: 'text-[12px] font-semibold text-slate-500' }
      : { text: `+${LKR(delta)} Glaze`, cls: 'text-[12.5px] font-extrabold text-[#094777]' };
  return delta <= 0
    ? { text: 'Included (+LKR 0)', cls: 'text-[13.5px] font-bold text-[#101828]' }
    : { text: `+${LKR(delta)} Upgrade`, cls: 'text-[13.5px] font-extrabold text-[#B42318]' };
}

// LKR surcharge of the currently picked choice for a group; 0 while nothing is selected.
const choiceDelta = (g: CustomGroup, id: string) => g.choices.find((c) => c.id === id)?.delta ?? 0;

/** One label/value line of the economics rail. */
function RailRow({
  label,
  value,
  strike,
  navy,
  bold,
  strong,
  small,
}: {
  label: string;
  value: string;
  strike?: boolean;
  navy?: boolean;
  bold?: boolean;
  strong?: boolean;
  small?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className={`text-[12px] leading-snug text-slate-500 ${small ? 'text-[11.5px]' : ''}`}>{label}</span>
      <span
        className={`shrink-0 text-right ${small ? 'text-[11.5px]' : 'text-[12.5px]'} ${bold ? 'text-[14px] font-extrabold' : strong ? 'font-bold' : 'font-semibold'} ${
          strike ? 'text-slate-400 line-through font-medium' : navy ? 'text-[#094777] font-bold' : 'text-slate-900'
        }`}
      >
        {value}
      </span>
    </div>
  );
}

// ------------------------------------------------------------------ editor component
interface Props {
  showToast: (m: string) => void;
  pkg: CuratedPackage | null;
  onCancel: () => void;
  onSave: (p: CuratedPackage) => void;
  onDelete: (id: string, name: string) => void;
}

export default function PackageEditor({ showToast, pkg, onCancel, onSave, onDelete }: Props) {
  // ------------------------------------------------------------------ draft state + rails
  // Edit-vs-create branch: a null pkg means the New Package flow.
  const editing = !!pkg;
  // Work on a private deep clone so the list row is never mutated in place.
  const [d, setD] = useState<CuratedPackage>(() => (pkg ? JSON.parse(JSON.stringify(pkg)) as CuratedPackage : DRAFT_SEED()));
  const [coreQ, setCoreQ] = useState('');
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [picker, setPicker] = useState<'core' | 'addon' | null>(null);
  const [presetOpen, setPresetOpen] = useState(false);
  const [sandbox, setSandbox] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [conf, setConf] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [cfg, setCfg] = useState<Record<string, boolean>>({});
  const [pick, setPick] = useState<Record<string, string>>({});
  const [dragCore, setDragCore] = useState<number | null>(null);
  const [dragGroup, setDragGroup] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const storyRef = useRef<HTMLTextAreaElement>(null);

  const set = (partial: Partial<CuratedPackage>) => setD((prev) => ({ ...prev, ...partial }));
  const sim = useMemo(() => simulate(d), [d]);
  const ready = useMemo(() => readiness(d), [d]);
  /** The create-mode gate lists the storefront deployment checks, which differ from the merchandiser's edit list. */
  const gate = [
    { ok: !!d.name.trim() && !!d.category, label: 'Basic Info & Story', value: d.name.trim() && d.category ? 'Complete' : 'Missing' },
    { ok: d.gallery.length > 0, label: 'Keepsake Gallery (Min. 1)', value: `${d.gallery.length} Uploaded` },
    { ok: d.core.length >= 2, label: 'Core Items (Min. 2 SKUs)', value: `${d.core.length} Linked` },
    {
      ok: d.groups.length > 0,
      label: 'Customization Config',
      value: d.groups.length ? `${d.groups.length} Group${d.groups.length === 1 ? '' : 's'}` : 'Optional',
    },
    { ok: d.base > 0 && sim.margin >= 40, label: 'Pricing & Margins Checked', value: money(sim.total) },
  ];
  const gatePct = Math.round((gate.filter((c) => c.ok).length / gate.length) * 100);
  const gateBlocker = gate.find((c) => !c.ok);
  // LKR saved versus buying every core item plus the paulownia box at retail.
  const savings = bundleSavings(d);
  // Sandbox preview pick: explicit choice, else group default, else first choice.
  const chosenOf = (g: CustomGroup) => pick[g.id] ?? g.defaultId ?? g.choices[0]?.id ?? '';
  // Core SKUs that no group personalizes yet - the "Fixed Item" rows in Step 2.
  const pending = d.core.filter((sku) => !d.groups.some((g) => g.targetSku === sku));

  /** The sandbox card always renders a complete card, even before Step 1 has copy in it. */
  const preview: CuratedPackage = {
    ...d,
    name: d.name.trim() || 'Package Display Name',
    story: d.story.trim() || 'The merchandising story you write in Step 1 reads here exactly as shoppers see it.',
  };

  // ---------------------------------------------------------------- steps 1

  const onFiles = (files: FileList | null) => {
    if (!files || !files.length) return;
    const room = MAX_MEDIA - d.gallery.length;
    if (room <= 0) {
      showToast(`The keepsake gallery is full at ${MAX_MEDIA} assets · remove one before uploading.`);
      return;
    }
    // Object URLs stand in for CDN uploads; ids only need to be unique.
    const added: GalleryAsset[] = Array.from(files)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, room)
      .map((f, i) => ({ id: `up${Date.now()}-${i}`, img: URL.createObjectURL(f), focus: 'wide' }));
    if (!added.length) {
      showToast('Those files are not images · WebP, JPG or PNG only.');
      return;
    }
    set({ gallery: [...d.gallery, ...added] });
    showToast(`${added.length} media file${added.length === 1 ? '' : 's'} added to the keepsake gallery.`);
  };

  const insertStudio = () => {
    if (d.gallery.length >= MAX_MEDIA) {
      showToast(`The keepsake gallery is full at ${MAX_MEDIA} assets · remove one before adding.`);
      return;
    }
    // "Studio" fill cycles the cropped catalog shots in place of a real photo service.
    const pool = PKG_CATALOG.filter((c) => c.focus !== 'wide');
    const it = pool[d.gallery.length % pool.length];
    set({ gallery: [...d.gallery, { id: `st${Date.now()}`, img: it.img, focus: it.focus }] });
    showToast(`Studio crop of ${shortName(it.name)} added · marked ${it.focus}.`);
  };

  const removeAsset = (id: string) => {
    // Deleting the hero promotes the next asset: index 0 is always tagged Primary.
    const next = d.gallery.filter((a) => a.id !== id).map((a, i) => ({ ...a, tag: i === 0 ? 'Primary' : undefined }));
    set({ gallery: next });
  };

  // Primary is positional: the chosen asset moves to the front and takes the tag, everyone else loses it.
  const makePrimary = (id: string) => {
    const a = d.gallery.find((x) => x.id === id);
    if (!a) return;
    const rest = d.gallery.filter((x) => x.id !== id);
    set({ gallery: [{ ...a, tag: 'Primary' }, ...rest.map((x) => ({ ...x, tag: undefined }))] });
    showToast(`${shortName(a.tag ?? 'Asset')} promoted to the primary storefront shot.`);
  };

  // Wrap the live textarea selection in markdown marks; story capped at 900 chars, caret restored after re-render.
  const decorate = (before: string, after = before) => {
    const el = storyRef.current;
    if (!el) return;
    const s = el.selectionStart;
    const e = el.selectionEnd;
    const sel = d.story.slice(s, e) || 'selected text';
    const next = `${d.story.slice(0, s)}${before}${sel}${after}${d.story.slice(e)}`;
    set({ story: next.slice(0, 900) });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + before.length, s + before.length + sel.length);
    });
  };

  // Block prefix at the caret, adding a newline first when the caret is mid-line.
  const insertBlock = (token: string) => {
    const el = storyRef.current;
    if (!el) return;
    const s = el.selectionStart;
    const atLine = s === 0 || d.story[s - 1] === '\n';
    const next = `${d.story.slice(0, s)}${atLine ? '' : '\n'}${token}${d.story.slice(s)}`;
    set({ story: next.slice(0, 900) });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + (atLine ? 0 : 1) + token.length, s + (atLine ? 0 : 1) + token.length);
    });
  };

  // ---------------------------------------------------------------- steps 2-4

  const addCore = (skus: string[]) => {
    const next = [...d.core, ...skus.filter((s) => !d.core.includes(s))];
    // When base is still 0, auto-price it at 85% of total core MSRP rounded to the nearest LKR 100; first SKU becomes the bottleneck.
    set({ core: next, bottleneckSku: d.bottleneckSku || next[0] || '', base: d.base || Math.round((msrpTotal({ ...d, core: next }) * 0.85) / 100) * 100 });
    showToast(`${skus.length} core product${skus.length === 1 ? '' : 's'} linked · bundle pricing recalculated.`);
  };

  // Swapping a SKU re-points every group target and the bottleneck ref that used the old code.
  const swapCore = (sku: string, next: string) => {
    if (d.core.includes(next) && sku !== next) {
      showToast(`${next} is already in this bundle.`);
      return;
    }
    set({
      core: d.core.map((s) => (s === sku ? next : s)),
      groups: d.groups.map((g) => (g.targetSku === sku ? { ...g, targetSku: next, target: shortName(catalogItem(next).name) } : g)),
      bottleneckSku: d.bottleneckSku === sku ? next : d.bottleneckSku,
    });
  };

  // Dropping a core SKU cascades: groups targeting it and the bottleneck ref go with it.
  const removeCore = (sku: string) => {
    set({
      core: d.core.filter((s) => s !== sku),
      groups: d.groups.filter((g) => g.targetSku !== sku),
      bottleneckSku: d.bottleneckSku === sku ? '' : d.bottleneckSku,
    });
    setOpenRow((o) => (o === sku ? null : o));
    showToast(`${shortName(catalogItem(sku).name)} removed from the bundle.`);
  };

  // Drag-reorder of the core array: splice the moved SKU out, then back in at the drop index.
  const reorderCore = (from: number, to: number) => {
    if (from === to) return;
    const next = [...d.core];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    set({ core: next });
  };

  // Tri-state control from the row dialog: "none" detaches, "new" creates a swatch group, any other id re-targets that group.
  const linkGroup = (sku: string, value: string) => {
    if (value === 'none') {
      set({ groups: d.groups.filter((g) => g.targetSku !== sku) });
      showToast(`${shortName(catalogItem(sku).name)} is now a fixed item.`);
      return;
    }
    if (value === 'new') {
      const g = blankGroup(d.id, sku, 'swatch');
      set({ groups: [...d.groups, g], customizerOn: true });
      setCfg((c) => ({ ...c, [g.id]: true }));
      showToast(`Selection group created for ${shortName(catalogItem(sku).name)}.`);
      return;
    }
    set({
      groups: d.groups.map((g) => (g.id === value ? { ...g, targetSku: sku, target: shortName(catalogItem(sku).name) } : g)),
      customizerOn: true,
    });
    showToast(`${d.groups.find((g) => g.id === value)?.name} now personalizes ${shortName(catalogItem(sku).name)}.`);
  };

  const patchGroup = (id: string, partial: Partial<CustomGroup>) =>
    setD((prev) => ({ ...prev, groups: prev.groups.map((g) => (g.id === id ? { ...g, ...partial } : g)) }));

  const patchChoice = (gid: string, cid: string, partial: Partial<Choice>) =>
    setD((prev) => ({
      ...prev,
      groups: prev.groups.map((g) => (g.id === gid ? { ...g, choices: g.choices.map((c) => (c.id === cid ? { ...c, ...partial } : c)) } : g)),
    }));

  const addGroup = () => {
    // Bind the new radio group to the first pending (ungrouped) core SKU.
    const g = blankGroup(d.id, pending[0] ?? d.core[0] ?? '', 'radio');
    setD((prev) => ({ ...prev, groups: [...prev.groups, g], customizerOn: true }));
    setCfg((c) => ({ ...c, [g.id]: true }));
    showToast(`Group ${d.groups.length + 1} added · configure its options below.`);
  };

  const removeGroup = (id: string) => {
    const g = d.groups.find((x) => x.id === id);
    setD((prev) => ({ ...prev, groups: prev.groups.filter((x) => x.id !== id) }));
    showToast(`${g?.name ?? 'Group'} deleted · ${g?.choices.length ?? 0} options unpublished from the dialog.`);
  };

  const duplicateGroup = (id: string) => {
    const g = d.groups.find((x) => x.id === id);
    if (!g) return;
    // Fresh group id, but choice ids restart at c1 so the copied defaultId stays valid.
    const copy: CustomGroup = { ...g, id: `${g.id}-c${Date.now().toString(36)}`, name: `${g.name} (Copy)`, choices: g.choices.map((c, i) => ({ ...c, id: `c${i + 1}` })), defaultId: 'c1' };
    setD((prev) => ({ ...prev, groups: [...prev.groups, copy] }));
    setCfg((c) => ({ ...c, [copy.id]: true }));
    showToast(`${g.name} duplicated · edit the copy without touching the original.`);
  };

  const addChoice = (g: CustomGroup) => {
    // Timestamp suffix keeps ids unique even after earlier options were deleted.
    const id = `c${g.choices.length + 1}${Date.now().toString(36).slice(-3)}`;
    patchGroup(g.id, { choices: [...g.choices, { id, label: `New Option ${g.choices.length + 1}`, desc: 'Included (+LKR 0)', delta: 0, stock: 25, hex: g.kind === 'swatch' ? '#DCCBBE' : undefined }] });
  };

  const removeChoice = (g: CustomGroup, cid: string) => {
    // Deleting the default drops the fallback to the first surviving choice.
    const left = g.choices.filter((c) => c.id !== cid);
    patchGroup(g.id, { choices: left, defaultId: g.defaultId === cid ? left[0]?.id : g.defaultId });
  };

  const addOns = (skus: string[]) => {
    // Filter guards against pairing the same companion SKU twice.
    const next: AddOn[] = [...d.addOns, ...skus.filter((s) => !d.addOns.some((a) => a.sku === s)).map((sku) => ({ sku, customizable: false }))];
    set({ addOns: next });
    showToast(`${skus.length} companion${skus.length === 1 ? '' : 's'} paired at the ${d.bundlePct}% bundle privilege.`);
  };

  const applyPreset = (key: string) => {
    const p = PKG_PRESETS.find((x) => x.key === key);
    if (!p) return;
    // Preset core SKUs merge into the bundle (Set dedupes); groups and add-ons are rebuilt from the preset.
    const core = [...new Set([...d.core, ...p.core])];
    // The tasting mug is the one companion authored with glaze choices, so it is the sole customizable preset add-on.
    set({
      core,
      groups: presetGroups(d.id, p.groups, core),
      addOns: p.addOns.map((sku) => ({ sku, customizable: sku === 'MUG-DWL-180' })),
      customizerOn: true,
      bottleneckSku: d.bottleneckSku || core[0] || '',
      base: d.base || Math.round((msrpTotal({ ...d, core }) * 0.85) / 100) * 100,
    });
    setPresetOpen(false);
    showToast(`${p.label} preset imported · ${core.length} core items and ${p.groups} groups linked.`);
  };

  // ---------------------------------------------------------------- saving

  const publish = () => {
    // The first blocking message from validatePackage aborts the save and opens the jump-to-step dialog.
    const err = validatePackage({ ...d, status: 'live' });
    if (err) {
      setConf(true);
      showToast(err);
      return;
    }
    onSave({ ...d, status: 'live' });
  };

  const saveDraft = () => {
    // Drafts skip the full validator; a display name is all they need.
    if (!d.name.trim()) {
      setConf(true);
      showToast('Give the capsule a display name before saving it as a draft.');
      return;
    }
    onSave({ ...d, status: 'draft' });
  };

  useCrumbs([{ label: 'Packages', onClick: onCancel }, { label: pkg ? `Edit ${pkg.name}` : 'New package' }]);

  // JSON snapshot of the untouched draft; the dirty check compares every later edit against it.
  const baseline = useRef(JSON.stringify(d)).current;
  const dirty = JSON.stringify(d) !== baseline;
  const discard = () => {
    if (!dirty) {
      onCancel();
      return;
    }
    setDiscardOpen(true);
  };

  // Linked core SKUs narrowed by the Step 2 free-text search over name/SKU/meta.
  const coreRows = d.core.filter((s) => {
    const it = catalogItem(s);
    return `${it.name} ${it.sku} ${it.meta}`.toLowerCase().includes(coreQ.trim().toLowerCase());
  });

  const addGroupButton = (
    <button onClick={addGroup} className={`${solidBtn} w-full mt-4 justify-center`}>
      <Plus className="w-4 h-4" />
      Create Additional Customization Group
    </button>
  );

  // ------------------------------------------------------------------ right rail (economics, sandbox, gates)
  const rail = (
    <div className="space-y-6">
      {/* ------------------------------------------------ economics */}
      <div className={`${T.card} p-6`}>
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-[17px] font-bold text-[#101828] tracking-tight flex items-center gap-2">
            {!editing && <BarChart3 className="w-4 h-4 text-[#094777]" />}
            {editing ? 'Package Economics & Margin' : 'Economics & Live Margin'}
          </h3>
          {!editing && <span className="text-[11px] font-bold text-slate-500 bg-[#F2F4F7] rounded-md px-2.5 py-1 shrink-0">Real-time</span>}
        </div>

        {d.core.length === 0 ? (
          <>
            <div className="mt-4 space-y-2">
              <RailRow label="Base Package Retail Price" value={money(d.base)} bold />
              <RailRow label="Included Items Total MSRP" value={money(0)} bold />
              <RailRow label="Customer Bundle Savings" value={`0% (${LKR(0)})`} navy bold />
            </div>
            <div className="mt-3.5 pt-3.5 border-t border-slate-100">
              <RailRow label="Simulated Checkout Total" value={money(sim.total)} bold />
            </div>
            <div className={`mt-3.5 ${plate} rounded-xl px-3.5 py-3`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Gross Margin Health</span>
                <span className="text-[11px] font-semibold text-slate-400">Target: &gt;50%</span>
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <span className="text-[12px] text-slate-500">Awaiting item assignment</span>
                <span className="text-[12px] font-semibold text-slate-600">{sim.margin.toFixed(1)}%</span>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="mt-4 space-y-2">
              <RailRow label="Base Package Retail Price:" value={money(d.base)} bold />
              <RailRow label="Included Items Total MSRP:" value={money(benchmarkTotal(d))} strike />
              <RailRow label="Customer Bundle Savings:" value={`-${savingsPct(d)}% (-${LKR(savings)})`} navy />
              {/* simulate() models the worst-case basket (priciest surcharge + first companion), not the live picks */}
              <RailRow label={`${sim.upgradeLabel || 'Simulated Upgrade'}:`} value={sim.upgradeDelta ? lkrDelta(sim.upgradeDelta) : LKR(0)} />
              <RailRow label={`${sim.addOnLabel || 'Simulated Add-On'}:`} value={sim.addOnDelta ? lkrDelta(sim.addOnDelta) : LKR(0)} />
            </div>
            <div className="mt-3.5 pt-3.5 border-t border-slate-100">
              <RailRow label="Checkout Total in Simulation:" value={money(sim.total)} bold navy />
            </div>
            <div className={`mt-3.5 ${plate} rounded-xl px-3.5 py-3`}>
              <RailRow label="Estimated COGS" value={money(sim.cogs)} small />
              <RailRow label="Gross Profit" value={money(sim.profit)} small strong />
              <div className="mt-2.5 h-1.5 rounded-full bg-white overflow-hidden">
                {/* fill clamps the margin to 0-100%; navy/amber/rose bands mirror the marginHealth() thresholds */}
                <div className={`h-full rounded-full ${sim.margin >= 50 ? 'bg-[#094777]' : sim.margin >= 40 ? 'bg-amber-400' : 'bg-rose-500'}`} style={{ width: `${Math.max(0, Math.min(100, sim.margin))}%` }} />
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500">Target: &gt;50%</span>
                <span className={`text-[11.5px] font-bold ${sim.margin >= 50 ? 'text-[#094777]' : sim.margin >= 40 ? 'text-amber-600' : 'text-rose-600'}`}>
                  {sim.margin.toFixed(1)}% Margin ({marginHealth(sim.margin)})
                </span>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ------------------------------------------------ storefront sandbox */}
      <div className={`${T.card} p-6`}>
        <h3 className="text-[17px] font-bold text-[#101828] tracking-tight">{editing ? 'Storefront Live Sandbox' : 'Storefront Live Preview'}</h3>
        <div className="mt-4">
          <PackageCard
            mediaClass="aspect-[6/5]"
            pkg={preview}
            onAddToCart={() =>
              showToast(
                d.core.length
                  ? `${d.name || 'This capsule'} added to the sandbox basket at ${money(d.base)} · the storefront holds it for 30 minutes.`
                  : 'Nothing to add · link a base component in Step 2 before testing the basket.'
              )
            }
            onBuyNow={() => {
              if (!d.core.length) {
                showToast('Link at least one core component in Step 2 before testing the dialog.');
                return;
              }
              setSandbox(true);
            }}
          />
        </div>
        {!d.ratingOn && <p className="text-[10px] text-amber-700 mt-2.5">Social proof is switched off · the rating and buyer lines ship hidden.</p>}

        {editing && (
          <>
            <h4 className="mt-6 text-[15px] font-bold text-[#101828]">Publishing Readiness</h4>
            <div className="mt-3 space-y-2.5">
              {ready.checks.map((c, i) => (
                <div key={c.label} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-[12.5px] text-slate-700 min-w-0">
                    {c.ok ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> : <Circle className="w-4 h-4 text-slate-300 shrink-0" />}
                    <span className="truncate">{READY_SHORT[i] ?? c.label}</span>
                  </span>
                  <span className={`text-[12px] font-bold whitespace-nowrap ${c.ok ? 'text-emerald-600' : 'text-rose-600'}`}>{c.value}</span>
                </div>
              ))}
            </div>
            <div className={`mt-4 ${plate} rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-2`}>
              <span className="text-[12px] font-bold text-slate-700">Health Assessment:</span>
              <span className="text-[12.5px] font-bold text-[#094777] whitespace-nowrap">{ready.pct}% Ready to Publish</span>
            </div>
          </>
        )}
      </div>

      {/* ------------------------------------------------ readiness gate */}
      {!editing && (
        <div className={`${T.card} p-6`}>
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[17px] font-bold text-[#101828] tracking-tight flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-[#094777]" />
              Publishing Readiness
            </h3>
            <span className={`text-[11.5px] font-bold rounded-full px-2.5 py-1 shrink-0 ${gatePct === 100 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'}`}>
              {gate.filter((c) => c.ok).length} / {gate.length} Verified
            </span>
          </div>
          <div className="mt-4 space-y-3">
            {gate.map((c, i) => (
              <div key={c.label} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2.5 text-[12.5px] text-slate-600 min-w-0">
                  {c.ok ? <CheckCircle2 className="w-[18px] h-[18px] text-emerald-500 shrink-0" /> : <Circle className="w-[18px] h-[18px] text-slate-300 shrink-0" />}
                  <span className="truncate">{c.label}</span>
                </span>
                <span className={`text-[12px] font-bold whitespace-nowrap ${c.ok ? 'text-emerald-600' : i === 0 || i === 2 ? 'text-rose-600' : 'text-slate-400'}`}>
                  {c.value}
                </span>
              </div>
            ))}
          </div>
          <div className={`mt-4 ${plate} rounded-xl px-3.5 py-3`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-extrabold text-slate-900">{gatePct}% Ready to Publish</span>
              {gatePct === 100 ? <ShieldCheck className="w-4 h-4 text-emerald-600" /> : <Lock className="w-4 h-4 text-rose-500" />}
            </div>
            <p className="text-[12px] text-slate-500 mt-1.5 leading-relaxed">
              {gatePct === 100
                ? 'Every gate is green · publishing lists this capsule on the storefront immediately.'
                : gatePct === 0
                  ? 'Complete the mandatory product identity and link at least two base SKUs to unlock deployment to storefront catalog.'
                  : `Next gate: ${gateBlocker?.label} · ${gateBlocker?.value}.`}
            </p>
          </div>
        </div>
      )}

      {editing && (
        <div className="rounded-2xl border border-rose-200 bg-[#FEF4F4] p-5">
          <h3 className="text-[13px] font-extrabold uppercase tracking-wide text-[#D92D20] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            Danger Zone
          </h3>
          <p className="text-[12.5px] text-[#7A2E2E] mt-2.5 leading-relaxed">
            Once deleted, this product will be immediately delisted from all storefronts and terminals. Order history references will retain read-only
            archived snapshots.
          </p>
          <button
            onClick={() => {
              setConfirmText('');
              setAskDelete(true);
            }}
            className="mt-4 w-full py-2.5 bg-[#D92D20] hover:bg-[#B42318] text-white text-[13px] font-bold rounded-lg cursor-pointer transition-colors flex items-center justify-center gap-2"
          >
            <Trash2 className="w-4 h-4" />
            Delete Package Permanently
          </button>
        </div>
      )}
    </div>
  );

  // ------------------------------------------------------------------ main render
  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#101828] tracking-tight leading-tight">Curated Packages</h2>
          <p className="text-[14px] text-slate-500 mt-2 max-w-xl leading-snug">
            Manage multi-item bundled packages, tier customizations, live storefront publication states, and dynamic bundle unit economics.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button onClick={discard} className="px-5 py-2.5 rounded-lg bg-white border border-[#E4E7EC] text-[13px] font-bold text-slate-800 hover:bg-slate-50 cursor-pointer transition-colors whitespace-nowrap">
            Discard
          </button>
          <button onClick={publish} className={solidBtn}>
            Save &amp; Publish Package
          </button>
        </div>
      </div>

      <div className="grid xl:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
        <div className="space-y-6 min-w-0">
          {/* -------------------------------------------------- step 1 */}
          <Card
            step={1}
            editing={editing}
            anchor="pkg-step-1"
            title="Package Information & Identity"
            sub={editing ? 'Core merchandising metadata, presentation story, and Paulownia box imagery.' : 'Core merchandising taxonomy, localized copy, and keepsake visual assets.'}
          >
            <div className="space-y-5">
              <Field
                label={editing ? 'Package Name' : 'Package Display Name'}
                required={!editing}
                aside={
                  <span className={`text-[12px] whitespace-nowrap ${d.name.length > 60 ? 'font-bold text-rose-600' : 'text-slate-400'}`}>{d.name.length} / 60 chars</span>
                }
              >
                <input value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. The Artisanal Tea Ceremony or Minimalist Coffee Ritual" className={field} />
              </Field>

              <div className="grid sm:grid-cols-2 gap-5">
                <Field label={editing ? 'Primary Merchandising Category' : 'Merchandising Category'} required={!editing}>
                  <div className="relative">
                    <select value={d.category} onChange={(e) => set({ category: e.target.value })} className={`${field} appearance-none pr-10 ${d.category ? '' : 'text-[#98A2B3] font-normal'}`}>
                      <option value="">Select Category (e.g. Food &amp; Living &gt; Tea Rituals)</option>
                      {PKG_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {/* both replace arguments are identical, so the category label prints unchanged */}
                          {c.replace(' > ', ' > ')}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </Field>
                <Field label="Base Package Retail Price (LKR)" required={!editing}>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-slate-500 pointer-events-none">LKR</span>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={d.base || ''}
                      placeholder="0.00"
                      onChange={(e) => set({ base: Math.max(0, Number(e.target.value) || 0) })}
                      className={`${field} pl-12`}
                    />
                  </div>
                </Field>
              </div>

              <div className={`${plate} rounded-xl px-4 py-4`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <BadgeCheck className="w-[18px] h-[18px] text-[#094777] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-slate-900">{editing ? 'Display Curated Rating & Island-Wide Social Proof' : 'Curated Rating & Storefront Social Proof'}</p>
                      {!editing && <p className="text-[12px] text-slate-500 mt-0.5 leading-snug">Display editorial star rating pill and high-velocity purchasing credentials on storefront PDP</p>}
                    </div>
                  </div>
                  <Toggle label="" on={d.ratingOn} onChange={() => set({ ratingOn: !d.ratingOn })} />
                </div>

                {d.ratingOn ? (
                  <div className="mt-4 grid sm:grid-cols-3 gap-4">
                    <MiniField label="Rating Score">
                      <input type="number" min={0} max={5} step={0.1} value={d.rating} onChange={(e) => set({ rating: Number(e.target.value) || 0 })} className={whiteField} />
                    </MiniField>
                    <MiniField label="Verified Review Count">
                      <span className={`${whiteField} flex items-center gap-1.5`}>
                        <input
                          type="number"
                          min={0}
                          value={d.reviews}
                          onChange={(e) => set({ reviews: Math.max(0, Number(e.target.value) || 0) })}
                          className="w-14 min-w-0 bg-transparent focus:outline-none text-[13px] font-semibold text-slate-800"
                        />
                        <span className="text-[13px] text-slate-600 truncate">Verified Reviews</span>
                      </span>
                    </MiniField>
                    <MiniField label="Order Badge Metric">
                      <input value={d.buyers} onChange={(e) => set({ buyers: e.target.value })} placeholder="1,000+ ritualists purchased" className={whiteField} />
                    </MiniField>
                  </div>
                ) : (
                  <div className="mt-4 grid sm:grid-cols-2 gap-4">
                    <MiniField label="Rating Score Preset" muted>
                      <p className="text-[13px] text-[#98A2B3]">5.0 (Editor's Selection)</p>
                    </MiniField>
                    <MiniField label="Purchased Metric Badge" muted>
                      <p className="text-[13px] text-[#98A2B3]">1,000+ ritualists purchased</p>
                    </MiniField>
                  </div>
                )}
              </div>

              <div>
                <p className="text-[13px] font-bold text-slate-800 mb-2">{editing ? 'Package Story & Merchandising Description' : 'Package Story & Merchandising Experience'}</p>
                <div className="rounded-t-lg border border-b-0 border-[#E4E7EC] bg-[#F4F6F8] px-2.5 py-1.5 flex items-center gap-0.5">
                  {[
                    { icon: Bold, run: () => decorate('**'), label: 'Bold' },
                    { icon: Italic, run: () => decorate('*'), label: 'Italic' },
                    { icon: List, run: () => insertBlock('- '), label: 'Bulleted list' },
                    { icon: ListOrdered, run: () => insertBlock('1. '), label: 'Numbered list' },
                    { icon: Quote, run: () => insertBlock('> '), label: 'Quote' },
                    { icon: Link2, run: () => decorate('[', '](https://)'), label: 'Link' },
                  ].map((b, i) => (
                    <React.Fragment key={b.label}>
                      {i % 2 === 1 && <span className="w-px h-4 bg-[#D7DCE2] mx-1.5" />}
                      <button onClick={b.run} title={b.label} className="w-7 h-7 rounded-md text-slate-600 hover:bg-white hover:text-[#094777] flex items-center justify-center cursor-pointer">
                        <b.icon className="w-[15px] h-[15px]" />
                      </button>
                    </React.Fragment>
                  ))}
                </div>
                <textarea
                  ref={storyRef}
                  value={d.story}
                  onChange={(e) => set({ story: e.target.value.slice(0, 900) })}
                  rows={4}
                  placeholder="Describe the ritual, sensory journey, craftsmanship, and unboxing experience..."
                  className={`${field} rounded-t-none resize-y leading-relaxed`}
                />
                <p className="text-[11px] text-slate-400 mt-1.5">
                  {fmtInt(d.story.length)} / 900 characters · markdown marks render as styled storefront copy.
                </p>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13px] font-bold text-slate-800">
                    Keepsake Box Media &amp; Gallery Assets{' '}
                    <span className="text-[12px] font-normal text-slate-500">
                      {d.gallery.length ? `(${d.gallery.length} of ${MAX_MEDIA} uploaded)` : `${d.gallery.length} of ${MAX_MEDIA} uploaded (Min. 1 required)`}
                    </span>
                  </p>
                  <span className="flex items-center gap-3">
                    <button onClick={insertStudio} className="text-[12px] font-semibold text-slate-500 hover:text-[#094777] cursor-pointer">
                      Insert Studio Crop
                    </button>
                    <button onClick={() => fileRef.current?.click()} className="text-[12.5px] font-bold text-[#094777] hover:underline cursor-pointer flex items-center gap-1.5">
                      <UploadCloud className="w-4 h-4" />
                      Upload High-Res Media
                    </button>
                  </span>
                </div>
                <input ref={fileRef} type="file" accept="image/webp,image/jpeg,image/png" multiple className="hidden" onChange={(e) => onFiles(e.target.files)} />

                {d.gallery.length === 0 ? (
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      onFiles(e.dataTransfer.files);
                    }}
                    onClick={() => fileRef.current?.click()}
                    className="mt-3 rounded-xl border-2 border-dashed border-[#D7DCE2] bg-[#F7F8FA] px-6 py-10 text-center cursor-pointer hover:border-[#094777]/40 hover:bg-[#094777]/[0.03]"
                  >
                    <span className="w-12 h-12 rounded-full bg-white shadow-sm flex items-center justify-center mx-auto">
                      <UploadCloud className="w-5 h-5 text-[#094777]" />
                    </span>
                    <p className="text-[13px] font-bold text-slate-800 mt-3">
                      Drag &amp; drop package media here, or <span className="text-[#094777] underline">browse files</span>
                    </p>
                    <p className="text-[12px] text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">
                      High-res studio photography of full unboxing kit. WebP, JPG, or PNG up to 10MB each (2000×2000px recommended).
                    </p>
                  </div>
                ) : (
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      onFiles(e.dataTransfer.files);
                    }}
                    className="mt-3 grid grid-cols-3 sm:grid-cols-4 xl:grid-cols-5 gap-3"
                  >
                    {d.gallery.map((a, i) => (
                      <div key={a.id} className="relative group">
                        <PkgThumb img={a.img} focus={a.focus} className="w-full aspect-square rounded-lg border border-[#E4E7EC]" alt={`Gallery asset ${i + 1}`} />
                        {a.tag === 'Primary' && (
                          <span className="absolute top-2 left-2 text-[10px] font-bold bg-[#101828] text-white rounded px-2 py-0.5">Primary</span>
                        )}
                        <span className="absolute bottom-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          {a.tag !== 'Primary' && (
                            <button onClick={() => makePrimary(a.id)} title="Make primary" className="w-6 h-6 rounded-md bg-white/95 text-slate-500 hover:text-[#094777] flex items-center justify-center cursor-pointer">
                              <Star className="w-3 h-3" />
                            </button>
                          )}
                          <button onClick={() => removeAsset(a.id)} title="Remove asset" className="w-6 h-6 rounded-md bg-white/95 text-slate-500 hover:text-rose-600 flex items-center justify-center cursor-pointer">
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </span>
                      </div>
                    ))}
                    {d.gallery.length < MAX_MEDIA && (
                      <button
                        onClick={() => fileRef.current?.click()}
                        className="aspect-square rounded-lg bg-[#F2F4F7] border border-[#E4E7EC] flex flex-col items-center justify-center gap-1 text-slate-500 hover:border-[#094777]/40 cursor-pointer"
                      >
                        <UploadCloud className="w-5 h-5" />
                        <span className="text-[11.5px] font-bold">Drop Image</span>
                        <span className="text-[10px] text-slate-400">Up to 10MB</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </Card>

          {/* -------------------------------------------------- step 2 */}
          <Card
            step={2}
            editing={editing}
            anchor="pkg-step-2"
            title={editing ? 'Included Items (Core Package Components)' : 'Included Base Components'}
            sub={
              editing
                ? 'Guaranteed items in the base bundle. Customers receive all core items with purchase.'
                : 'Products hard-bundled inside the presentation box. Requires a minimum of 2 items.'
            }
            actions={
              d.core.length ? (
                <button onClick={() => setPicker('core')} className={solidBtn}>
                  <PlusCircle className="w-4 h-4" />
                  Add Product
                </button>
              ) : null
            }
          >
            {d.core.length === 0 ? (
              <div className={`${plate} rounded-xl px-6 py-12 text-center`}>
                <Package className="w-7 h-7 text-slate-400 mx-auto" />
                <p className="text-[15px] font-bold text-slate-900 mt-4">No Base Components Linked</p>
                <p className="text-[13px] text-slate-500 mt-2 max-w-lg mx-auto leading-relaxed">
                  Packages require at least 2 core products. Customers will be able to customize attributes (e.g. glaze color, volume, or grind size) for
                  configured items.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-4">
                  <button
                    onClick={() => setPicker('core')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#101828] hover:bg-[#1D2939] text-white text-[13px] font-bold cursor-pointer transition-colors"
                  >
                    <Store className="w-4 h-4" />
                    Open Product Catalog Picker
                  </button>
                  <button onClick={() => setPresetOpen(true)} className="text-[13px] font-bold text-slate-700 hover:text-[#094777] cursor-pointer">
                    Import from Preset Collection
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className={`${plate} rounded-lg px-3.5 py-2 flex flex-wrap items-center gap-3`}>
                    <Search className="w-4 h-4 text-slate-400 shrink-0" />
                    <input
                      value={coreQ}
                      onChange={(e) => setCoreQ(e.target.value)}
                      placeholder="Search catalog products..."
                      className="flex-1 min-w-[160px] bg-transparent text-[13px] text-slate-800 placeholder:text-[#98A2B3] focus:outline-none"
                    />
                    <button onClick={() => setPresetOpen(true)} className="text-[12px] font-bold text-slate-500 hover:text-[#094777] cursor-pointer whitespace-nowrap">
                      Import Preset
                    </button>
                    <span className="text-[12.5px] text-slate-500 whitespace-nowrap">{fmtInt(d.core.length)} Items Configured</span>
                  </div>
                <div className="mt-3 space-y-2">
                  {coreRows.map((sku) => {
                    // Absolute position inside d.core; the visible rows may be search-filtered.
                    const idx = d.core.indexOf(sku);
                    const it = catalogItem(sku);
                    const linked = d.groups.some((g) => g.targetSku === sku);
                    return (
                      <div
                        key={sku}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragCore !== null) reorderCore(dragCore, idx);
                          setDragCore(null);
                        }}
                        className={`${plate} rounded-xl px-3 py-2.5 flex flex-wrap items-center gap-3 ${openRow === sku ? 'ring-2 ring-[#094777]/15' : ''}`}
                      >
                        <span
                          draggable
                          onDragStart={() => setDragCore(idx)}
                          onDragEnd={() => setDragCore(null)}
                          title="Drag to reorder"
                          className="cursor-grab text-slate-300 hover:text-slate-500"
                        >
                          <GripVertical className="w-4 h-4" />
                        </span>
                        <PkgThumb img={it.img} focus={it.focus} className="w-11 h-11 rounded-lg border border-[#E4E7EC] shrink-0" alt={it.name} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13px] font-bold text-slate-900 truncate">{it.name}</span>
                          <span className="block text-[12px] text-slate-500 mt-0.5">
                            {it.meta} <span className="text-slate-300">•</span> SKU: {it.sku} <span className="text-slate-300">•</span> MSRP: {LKR(it.msrp)}
                          </span>
                        </span>
                        <span className={`text-[11.5px] font-bold rounded-md px-2.5 py-1 whitespace-nowrap ${linked ? 'bg-[#E7EFF8] text-[#094777]' : 'bg-[#EEF1F4] text-slate-600'}`}>
                          {linked ? 'Customizer Linked' : 'Fixed Item'}
                        </span>
                        <span className="flex items-center gap-1">
                          <button onClick={() => setOpenRow(openRow === sku ? null : sku)} title={`Configure ${it.name}`} className="w-8 h-8 rounded-lg text-slate-400 hover:text-[#094777] hover:bg-[#094777]/5 flex items-center justify-center cursor-pointer">
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => removeCore(sku)} title={`Unlink ${it.name}`} className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </span>
                        {openRow === sku && (
                            <div className="basis-full grid sm:grid-cols-2 gap-3 rounded-xl bg-white border border-[#E4E7EC] p-3.5">
                              <MiniField label="Linked Catalog SKU">
                                <Sel value={sku} onChange={(e) => swapCore(sku, e.target.value)}>
                                  {PKG_CATALOG.map((c) => (
                                    <option key={c.sku} value={c.sku}>
                                      {c.name} · {LKR(c.msrp)}
                                    </option>
                                  ))}
                                </Sel>
                              </MiniField>
                              <MiniField label="Customization">
                                <Sel value="none" onChange={(e) => linkGroup(sku, e.target.value)}>
                                  <option value="none">{linked ? 'Detach the linked selection group' : 'No group linked (fixed item)'}</option>
                                  <option value="new">+ Create a new selection group</option>
                                  {d.groups
                                    .filter((g) => g.targetSku !== sku)
                                    .map((g) => (
                                      <option key={g.id} value={g.id}>
                                        Link “{g.name}”
                                      </option>
                                    ))}
                                </Sel>
                              </MiniField>
                              <p className="sm:col-span-2 text-[11px] text-slate-500">
                                Stock on hand {fmtInt(it.stock)} units · unit cost {LKR(it.cogs)} · this SKU contributes {LKR(it.msrp)} to the standalone benchmark.
                              </p>
                            </div>
                          )}
                      </div>
                    );
                  })}
                  {coreRows.length === 0 && (
                    <p className="text-[12px] text-slate-500 px-1 py-3">
                      No linked component matches “{coreQ}”. <button onClick={() => setCoreQ('')} className="font-bold text-[#094777] hover:underline cursor-pointer">Clear search</button>
                    </p>
                  )}
                </div>
              </>
            )}

            <div className={`mt-4 ${plate} rounded-lg px-4 py-3 flex flex-wrap items-center gap-2`}>
              <Calculator className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="text-[13px] font-bold text-slate-800">Sum of Individual Core Items MSRP:</span>
              <span className="ml-auto flex items-baseline gap-1.5 flex-wrap">
                {/* benchmarkTotal = core MSRP sum + the LKR 5,000 paulownia presentation box */}
                <b className="text-[13px] font-extrabold text-slate-900">{money(msrpTotal(d))}</b>
                {d.core.length > 0 ? (
                  <span className="text-[13px] font-bold text-slate-800">({LKR(benchmarkTotal(d))} with presentation box)</span>
                ) : (
                  <span className="text-[12px] text-slate-500">Benchmark: {money(0)} with presentation box</span>
                )}
              </span>
            </div>

            {d.core.length > 0 && (
              <div className={`mt-3 ${plate} rounded-lg px-4 py-3.5 grid sm:grid-cols-3 gap-4 sm:items-end`}>
                <MiniField label="Limited Run Size (bundles)">
                  <span className={`${whiteField} flex items-center gap-2`}>
                    <input type="number" min={0} value={d.capacity} onChange={(e) => set({ capacity: Math.max(0, Number(e.target.value) || 0) })} className="w-16 min-w-0 bg-transparent focus:outline-none text-[13px] font-semibold text-slate-800" />
                    <span className="text-[12px] text-slate-500 truncate">sold {fmtInt(d.sold)}</span>
                  </span>
                </MiniField>
                <MiniField label="Bottleneck Component">
                  <Sel value={d.bottleneckSku} onChange={(e) => set({ bottleneckSku: e.target.value })}>
                    {d.core.map((s) => (
                      <option key={s} value={s}>
                        {catalogItem(s).name}
                      </option>
                    ))}
                  </Sel>
                </MiniField>
                <span className="flex items-center sm:justify-end">
                  <Toggle label="Feature on the storefront" hint="Marks the capsule as Featured in the catalog." on={d.featured} onChange={() => set({ featured: !d.featured })} />
                </span>
              </div>
            )}
          </Card>

          {/* -------------------------------------------------- step 3 */}
          <Card
            step={3}
            editing={editing}
            anchor="pkg-step-3"
            title="Package Customization Engine"
            sub={
              editing
                ? 'Allows customers to personalize specific components via modal dialogs before add-to-cart.'
                : 'Permit buyers to choose between curated color glazes, vessel capacities, and roast levels.'
            }
            actions={<Toggle label="" on={d.customizerOn} onChange={() => set({ customizerOn: !d.customizerOn })} />}
          >
            {d.core.length === 0 ? (
              <>
                <div className={`${plate} rounded-lg px-4 py-3.5 flex items-start gap-2.5`}>
                  <Info className="w-[18px] h-[18px] text-slate-500 shrink-0" />
                  <p className="text-[13px] text-slate-600 leading-snug">
                    Link base products in <b className="font-bold text-slate-900">Step 2</b> to enable customer modal personalization dialogs before checkout.
                  </p>
                </div>
                <div className={`mt-4 ${plate} rounded-xl px-5 py-5 min-h-[104px] flex flex-wrap items-start justify-between gap-3`}>
                  <span className="text-[11.5px] font-bold uppercase tracking-wider text-slate-400">Configurable Selection Matrix</span>
                  <span className="text-[12.5px] text-slate-400">Pending Core SKUs</span>
                </div>
                {addGroupButton}
              </>
            ) : !d.customizerOn ? (
              <div className={`${plate} rounded-lg px-4 py-3.5 text-[13px] text-slate-600 leading-relaxed`}>
                The engine is paused · shoppers add this capsule exactly as configured, with no personalization dialogs.
              </div>
            ) : (
              <>
                {d.groups.length === 0 && (
                  <div className={`${plate} rounded-xl px-4 py-4 flex flex-wrap items-center gap-3`}>
                    <span className="text-[11.5px] font-bold uppercase tracking-wider text-slate-400">Configurable Selection Matrix</span>
                    <span className="ml-auto flex flex-wrap items-center gap-2">
                      <span className="text-[12.5px] text-slate-500">Pending Core SKUs</span>
                      {pending.map((s) => (
                        <button
                          key={s}
                          onClick={() => linkGroup(s, 'new')}
                          title={`Create a selection group for ${catalogItem(s).name}`}
                          className="text-[12px] font-bold text-[#094777] bg-[#E7EFF8] rounded-full px-2.5 py-1 hover:bg-[#d8e6f5] cursor-pointer"
                        >
                          + {shortName(catalogItem(s).name)}
                        </button>
                      ))}
                    </span>
                  </div>
                )}

                <div className={`${d.groups.length ? 'mt-4 ' : ''}space-y-4`}>
                  {d.groups.map((g, gi) => {
                    const selected = chosenOf(g);
                    const open = !!cfg[g.id];
                    // Picker dialogs render photo tiles when any choice carries an image, plain cards otherwise.
                    const imageTiles = g.kind === 'picker' && g.choices.some((c) => c.img);
                    return (
                      <div
                        key={g.id}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          // Group drag-reorder, same splice pattern as reorderCore.
                          if (dragGroup !== null) {
                            const next = [...d.groups];
                            const [moved] = next.splice(dragGroup, 1);
                            next.splice(gi, 0, moved);
                            set({ groups: next });
                          }
                          setDragGroup(null);
                        }}
                        className={`group/g ${plate} rounded-2xl`}
                      >
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 sm:px-5 py-4">
                          <span className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[15px] font-bold text-[#101828] whitespace-nowrap">Group {gi + 1}:</span>
                            <input
                              value={g.name}
                              onChange={(e) => patchGroup(g.id, { name: e.target.value })}
                              aria-label={`Rename group ${gi + 1}`}
                              style={{ width: `${Math.max(8, g.name.length + 1)}ch` }}
                              className="text-[15px] font-bold text-[#101828] bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#094777] focus:outline-none px-0.5 py-0.5 min-w-0"
                            />
                          </span>
                          {g.kind === 'picker' ? (
                            <span className="text-[12.5px] font-bold text-[#094777] min-w-0 truncate">
                              Linked Catalog Parent: {catalogItem(g.targetSku).name}
                            </span>
                          ) : (
                            <span className="text-[12.5px] font-bold text-slate-500 min-w-0 truncate">
                              Targets: <span className="text-[#094777]">{g.target || 'unassigned'}</span>
                            </span>
                          )}

                          <span className="flex items-center gap-2 ml-auto">
                            <span className="text-[12.5px] font-medium text-slate-500 whitespace-nowrap">{KIND_NOTE[g.kind]}</span>
                            <span className={`flex items-center gap-1 transition-opacity ${open ? '' : 'opacity-0 group-hover/g:opacity-100 focus-within:opacity-100'}`}>
                              <span
                                draggable
                                onDragStart={() => setDragGroup(gi)}
                                onDragEnd={() => setDragGroup(null)}
                                title="Drag to reorder"
                                className="w-8 h-8 rounded-lg cursor-grab active:cursor-grabbing text-slate-300 hover:text-slate-500 flex items-center justify-center"
                              >
                                <GripVertical className="w-4 h-4" />
                              </span>
                              <button
                                onClick={() => setCfg((c) => ({ ...c, [g.id]: !open }))}
                                title="Configure options"
                                className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${open ? 'bg-[#094777] text-white' : 'text-slate-400 hover:text-[#094777] hover:bg-white'}`}
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                              </button>
                              <button onClick={() => duplicateGroup(g.id)} title={`Duplicate ${g.name}`} className="w-8 h-8 rounded-lg text-slate-400 hover:text-[#094777] hover:bg-white flex items-center justify-center cursor-pointer">
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button onClick={() => removeGroup(g.id)} title={`Delete ${g.name}`} className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </span>
                          </span>
                        </div>

                        <div className="px-4 sm:px-5 pb-4 sm:pb-5">
                          {open ? (
                            <div className="space-y-4">
                              <div className="grid sm:grid-cols-2 gap-3 rounded-xl bg-white border border-[#E4E7EC] p-3.5">
                                <MiniField label="Dialog Style">
                                  <Sel value={g.kind} onChange={(e) => patchGroup(g.id, { kind: e.target.value as GroupKind })}>
                                    <option value="radio">Radio List</option>
                                    <option value="swatch">Swatch Picker</option>
                                    <option value="picker">Volume Picker</option>
                                  </Sel>
                                </MiniField>
                                <MiniField label="Linked Catalog Parent">
                                  <Sel value={g.targetSku} onChange={(e) => patchGroup(g.id, { targetSku: e.target.value, target: shortName(catalogItem(e.target.value).name) })}>
                                    <option value="">Unassigned target</option>
                                    {d.core.map((s) => (
                                      <option key={s} value={s}>
                                        {catalogItem(s).name}
                                      </option>
                                    ))}
                                  </Sel>
                                </MiniField>
                              </div>

                              <div className={`space-y-2 ${plate} rounded-xl p-3`}>
                                {g.choices.map((c) => (
                                  <div key={c.id} className="grid grid-cols-[auto_minmax(0,1fr)_88px_66px_auto] gap-2 items-center">
                                    <button
                                      onClick={() => patchGroup(g.id, { defaultId: c.id })}
                                      title="Set as default selection"
                                      className={`w-6 h-6 rounded-full border flex items-center justify-center cursor-pointer ${c.id === selected ? 'border-[#094777] bg-[#094777] text-white' : 'border-slate-200 text-transparent hover:border-[#094777]/40'}`}
                                    >
                                      <Check className="w-3 h-3" />
                                    </button>
                                    <input value={c.label} onChange={(e) => patchChoice(g.id, c.id, { label: e.target.value })} placeholder="Option label" className={`${tiny} !font-semibold`} />
                                    {/* delta is the LKR surcharge added at checkout (min 0, steps of 50); stock counts units of this variant */}
                                    <input type="number" min={0} step={50} value={c.delta} onChange={(e) => patchChoice(g.id, c.id, { delta: Math.max(0, Number(e.target.value) || 0) })} className={`${tiny} text-right`} title="Price delta (LKR)" />
                                    <input type="number" min={0} value={c.stock} onChange={(e) => patchChoice(g.id, c.id, { stock: Math.max(0, Number(e.target.value) || 0) })} className={`${tiny} text-right`} title="Units available" />
                                    <span className="flex items-center gap-1">
                                      {g.kind !== 'radio' && (
                                        <input type="color" value={c.hex ?? '#DCCBBE'} onChange={(e) => patchChoice(g.id, c.id, { hex: e.target.value })} className="w-7 h-7 rounded-lg border border-slate-200 bg-white cursor-pointer" title="Swatch colour" />
                                      )}
                                      <button onClick={() => removeChoice(g, c.id)} title={`Delete ${c.label}`} className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer">
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </span>
                                    <input value={c.desc} onChange={(e) => patchChoice(g.id, c.id, { desc: e.target.value })} placeholder="Shopper-facing description" className={`${tiny} col-start-2 col-end-6`} />
                                  </div>
                                ))}
                                <button onClick={() => addChoice(g)} className={T.ghostBtn}>
                                  <Plus className="w-3.5 h-3.5" />
                                  Add Choice
                                </button>
                              </div>
                            </div>
                          ) : g.kind === 'radio' ? (
                            <div className="space-y-2">
                              {g.choices.map((c) => {
                                const on = c.id === selected;
                                const price = optPrice('radio', c.delta, false);
                                return (
                                  <button
                                    key={c.id}
                                    onClick={() => setPick((p) => ({ ...p, [g.id]: c.id }))}
                                    className={`w-full text-left rounded-xl bg-white border px-3.5 py-3 flex items-center gap-3 cursor-pointer transition-colors ${
                                      on ? 'border-[#094777]' : 'border-[#E9EDF2] hover:border-[#CBD5E1]'
                                    }`}
                                  >
                                    <span className={`w-[15px] h-[15px] rounded-full border-[5px] shrink-0 ${on ? 'border-[#094777]' : 'border-[#D0D5DD]'}`} />
                                    <span className="min-w-0 flex-1">
                                      <b className="block text-[13.5px] font-bold text-[#101828] truncate">{c.label}</b>
                                      <span className="block text-[12.5px] text-slate-500 mt-1 truncate">
                                        {c.desc} <span className="text-slate-300">•</span> Stock: {fmtInt(c.stock)} avail
                                      </span>
                                    </span>
                                    <span className={`shrink-0 ${price.cls}`}>{price.text}</span>
                                  </button>
                                );
                              })}
                            </div>
                          ) : g.kind === 'swatch' ? (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                              {g.choices.map((c) => {
                                const on = c.id === selected;
                                const isDefault = c.id === (g.defaultId ?? g.choices[0]?.id);
                                const price = optPrice('swatch', c.delta, false);
                                return (
                                  <button
                                    key={c.id}
                                    onClick={() => setPick((p) => ({ ...p, [g.id]: c.id }))}
                                    className={`text-left rounded-xl bg-white border px-3 py-3 cursor-pointer transition-colors ${on ? 'border-[#094777]' : 'border-[#E9EDF2] hover:border-[#CBD5E1]'}`}
                                  >
                                    <span className="relative block">
                                      {c.img ? (
                                        <PkgThumb img={c.img} focus={c.focus} className="w-full h-10 rounded-lg border border-[#EAECF0]" alt={c.label} />
                                      ) : (
                                        <span className="block w-full h-10 rounded-lg border border-[#EAECF0]" style={{ background: c.hex ?? '#E2E8F0' }} />
                                      )}
                                      {on && <span className="absolute inset-0 rounded-lg ring-2 ring-[#094777]" />}
                                    </span>
                                    <b className="block text-[13px] font-bold text-[#101828] mt-2 truncate">{c.label}</b>
                                    <span className={`block ${price.cls} mt-1`}>{price.text}</span>
                                    {isDefault && <span className="block text-[12px] font-semibold text-slate-500 mt-0.5">[Default]</span>}
                                  </button>
                                );
                              })}
                            </div>
                          ) : imageTiles ? (
                            <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5">
                              {g.choices.map((c) => {
                                const on = c.id === selected;
                                const isDefault = c.id === (g.defaultId ?? g.choices[0]?.id);
                                // Variants at 20 units or fewer wear the Low Stock badge.
                                const low = c.stock <= 20;
                                const price = optPrice('picker', c.delta, true);
                                return (
                                  <button
                                    key={c.id}
                                    onClick={() => setPick((p) => ({ ...p, [g.id]: c.id }))}
                                    className={`text-left rounded-xl bg-white border p-2 cursor-pointer transition-colors ${on ? 'border-[#094777]' : 'border-[#E9EDF2] hover:border-[#CBD5E1]'}`}
                                  >
                                    <span className="relative block aspect-[5/4] rounded-lg overflow-hidden bg-[#F2F4F7]">
                                      {c.img ? (
                                        <PkgThumb img={c.img} focus={c.focus} className="w-full h-full" alt={c.label} />
                                      ) : (
                                        <span className="absolute inset-0" style={{ background: c.hex ?? '#E2E8F0' }} />
                                      )}
                                      {low && (
                                        <span className="absolute top-1.5 left-1.5 text-[8.5px] font-extrabold uppercase tracking-wide bg-[#B42318] text-white rounded-md px-2 py-1">Low Stock</span>
                                      )}
                                      <span className="absolute bottom-1.5 left-1.5 flex items-center gap-1.5 bg-white/95 rounded-full px-2 py-1">
                                        <span className="w-2.5 h-2.5 rounded-full border border-black/10" style={{ background: c.hex ?? '#E2E8F0' }} />
                                        <span className="text-[9.5px] font-bold text-[#344054]">{c.hex ?? '—'}</span>
                                      </span>
                                      <span className="absolute top-1.5 right-1.5 flex flex-col items-end gap-1">
                                        {isDefault && (
                                          <span className="text-[8.5px] font-extrabold uppercase tracking-wide bg-[#101828] text-white rounded-md px-2 py-1">Default</span>
                                        )}
                                        {c.delta > 0 && (
                                          <span className="text-[10px] font-bold text-white bg-[#094777] rounded-full px-2 py-0.5">+{fmtInt(c.delta)}</span>
                                        )}
                                      </span>
                                    </span>
                                    <span className="flex items-start gap-2 mt-2">
                                      <span className="min-w-0 flex-1">
                                        <b className="block text-[13px] font-bold text-[#101828] truncate">{c.label}</b>
                                        <span className={`block ${price.cls} mt-0.5`}>{price.text}</span>
                                      </span>
                                      <span className={`shrink-0 rounded-md border border-[#EDF0F3] px-1.5 py-1 text-center ${low ? 'bg-rose-50 border-rose-200' : 'bg-[#F7F8FA]'}`}>
                                        <b className={`block text-[12px] font-extrabold leading-none ${low ? 'text-rose-600' : 'text-slate-800'}`}>{fmtInt(c.stock)}</b>
                                        <span className="block text-[8.5px] text-slate-400 mt-0.5">units</span>
                                      </span>
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                              {g.choices.map((c) => {
                                const on = c.id === selected;
                                const price = optPrice('picker', c.delta, false);
                                return (
                                  <button
                                    key={c.id}
                                    onClick={() => setPick((p) => ({ ...p, [g.id]: c.id }))}
                                    className={`text-left rounded-xl bg-white border px-3.5 py-3 cursor-pointer transition-colors ${on ? 'border-[#094777]' : 'border-[#E9EDF2] hover:border-[#CBD5E1]'}`}
                                  >
                                    <b className="block text-[14px] font-bold text-[#101828] leading-snug line-clamp-2">{c.label}</b>
                                    <span className="block text-[12.5px] text-slate-500 mt-2 leading-snug line-clamp-2">{c.desc}</span>
                                    <span className={`block ${price.cls} mt-3`}>{price.text}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {addGroupButton}
              </>
            )}
          </Card>

          {/* -------------------------------------------------- step 4 */}
          <Card
            step={4}
            editing={editing}
            anchor="pkg-step-4"
            title="Package Add-Ons &amp; Curated Pairing"
            sub={
              editing
                ? 'Complementary tools offered at bundle privileges. Governed by keepsake box packaging constraints.'
                : 'Complementary micro-upsells offered at promotional checkout prices.'
            }
            actions={
              <button onClick={() => setPicker('addon')} className={solidBtn}>
                <Plus className="w-4 h-4" />
                Add Companion Product
              </button>
            }
          >
            {d.addOns.length > 0 && (
              <div className="space-y-2.5">
                {d.addOns.map((a) => {
                  const it = catalogItem(a.sku);
                  // Companion bundle price: retail minus bundlePct%, floored to LKR 50 (packagesData).
                  const price = addOnPrice(d, a.sku);
                  const saved = Math.max(0, it.msrp - price);
                  return (
                    <div key={a.sku} className={`${plate} rounded-xl px-3.5 py-3 flex flex-wrap items-center gap-3`}>
                      <PkgThumb img={it.img} focus={it.focus} className="w-11 h-11 rounded-lg border border-[#EAECF0] bg-white shrink-0" alt={it.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-bold text-slate-900 truncate">{it.name}</span>
                        <span className="block text-[12px] text-slate-500 mt-0.5">
                          Retail: {LKR(it.msrp)} <span className="text-slate-300">•</span> Bundle:{' '}
                          <b className="font-bold text-slate-900">+{LKR(price)}</b>{' '}
                          {saved > 0 && <span className="text-slate-500">(-{LKR(saved)} saved)</span>}
                        </span>
                      </span>
                      <button
                        onClick={() => set({ addOns: d.addOns.map((x) => (x.sku === a.sku ? { ...x, customizable: !x.customizable } : x)) })}
                        title={a.customizable ? 'Stop personalizing this companion' : 'Offer this companion inside the customizer'}
                        className={`shrink-0 text-[11.5px] font-bold rounded-full px-2.5 py-1 cursor-pointer transition-colors ${
                          a.customizable ? 'bg-[#E7EFF8] text-[#094777]' : 'text-slate-500 hover:bg-[#EDF0F3]'
                        }`}
                      >
                        {a.customizable ? 'Customizer Enabled' : 'Fixed Item'}
                      </button>
                      <button
                        onClick={() => {
                          set({ addOns: d.addOns.filter((x) => x.sku !== a.sku) });
                          showToast(`${shortName(it.name)} unpaired · shoppers can no longer add it to this capsule.`);
                        }}
                        title={`Unpair ${it.name}`}
                        className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-white flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* the three clamps below mirror the publish rules: 1-5 box slots, 0-60% privilege, warnAt 1-6 */}
            <div className={`${d.addOns.length ? 'mt-4' : 'mt-0'} ${plate} rounded-xl px-4 py-4 grid sm:grid-cols-3 gap-4`}>
              <MiniField label="Max Selectable Add-Ons">
                <span className="flex items-center gap-2.5">
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={d.maxAddOns}
                    onChange={(e) => set({ maxAddOns: Math.min(5, Math.max(1, Number(e.target.value) || 1)) })}
                    className={`${whiteField} w-20 shrink-0 text-center`}
                  />
                  <span className="text-[12.5px] text-slate-500">Box Slot Limit</span>
                </span>
              </MiniField>
              <MiniField label="Bundle Privilege Discount">
                <span className="flex items-center gap-2.5">
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={d.bundlePct}
                    onChange={(e) => set({ bundlePct: Math.min(60, Math.max(0, Number(e.target.value) || 0)) })}
                    className={`${whiteField} w-20 shrink-0 text-center`}
                  />
                  <span className="text-[12.5px] text-slate-500">% OFF Retail</span>
                </span>
              </MiniField>
              <MiniField label={editing ? 'Capacity Warning Modal' : 'Box Capacity Warning'}>
                {editing ? (
                  <span className="inline-flex items-center gap-1 bg-[#E7EFF8] text-[#094777] rounded-full px-3 py-1.5 text-[12px] font-bold">
                    Active <span className="text-[#094777]/40">•</span> Trigger at
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={d.warnAt}
                      onChange={(e) => set({ warnAt: Math.min(6, Math.max(1, Number(e.target.value) || 1)) })}
                      className="w-8 min-w-0 bg-transparent focus:outline-none text-[12px] font-bold text-[#094777]"
                    />
                  </span>
                ) : (
                  <span className={`${whiteField} flex items-center gap-2`}>
                    <span className="text-[12px] text-slate-500 whitespace-nowrap">Warn at &gt;</span>
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={d.warnAt}
                      onChange={(e) => set({ warnAt: Math.min(6, Math.max(1, Number(e.target.value) || 1)) })}
                      className="w-10 min-w-0 bg-transparent focus:outline-none text-[13px] font-semibold text-slate-800"
                    />
                    <span className="text-[12px] text-slate-500 truncate">items</span>
                    <span className="ml-auto w-2 h-2 rounded-full bg-[#094777] shrink-0" />
                  </span>
                )}
              </MiniField>
            </div>

            {d.addOns.length === 0 && (
              <div className={`mt-4 ${plate} rounded-xl px-6 py-8 text-center`}>
                <Tag className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-[13px] font-bold text-slate-800 mt-2.5">No Add-On SKUs Assigned</p>
                <p className="text-[12px] text-slate-500 mt-1 max-w-md mx-auto leading-snug">
                  Select high-margin accessories, ceramics, or complementary consumables offered at bundle privilege pricing.
                </p>
                <button onClick={() => setPicker('addon')} className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-bold text-slate-900 hover:text-[#094777] cursor-pointer">
                  <Plus className="w-4 h-4" />
                  Link Companion SKU
                </button>
              </div>
            )}
          </Card>
        </div>

        {rail}
      </div>

      {/* -------------------------------------------------- modals */}
      {picker && (
        <CatalogPicker
          title={picker === 'core' ? 'Product Catalog Picker' : 'Companion Product Picker'}
          sub={picker === 'core' ? 'Link the catalog SKUs that ship inside this keepsake box.' : 'Pick companions to offer at the bundle privilege price.'}
          excluded={picker === 'core' ? d.core : d.addOns.map((a) => a.sku)}
          onClose={() => setPicker(null)}
          onConfirm={(skus) => {
            if (skus.length === 0) {
              showToast('Nothing selected · pick at least one catalog product.');
              return;
            }
            if (picker === 'core') addCore(skus);
            else addOns(skus);
            setPicker(null);
          }}
        />
      )}

      {presetOpen && (
        <Modal title="Import From Preset Collection" sub="A curated starting kit of components, groups and companions you can still edit." onClose={() => setPresetOpen(false)} width="max-w-lg">
          <div className="grid sm:grid-cols-2 gap-3">
            {PKG_PRESETS.map((p) => (
              <button key={p.key} onClick={() => applyPreset(p.key)} className="text-left rounded-xl border border-slate-200 bg-white p-3.5 hover:border-[#094777]/40 hover:bg-[#094777]/[0.03] cursor-pointer">
                <span className="flex items-center gap-2">
                  <Layers className="w-3.5 h-3.5 text-[#094777]" />
                  <b className="text-xs font-bold text-slate-900">{p.label}</b>
                </span>
                <span className="block text-[10px] text-slate-500 mt-1.5">{p.hint}</span>
                <span className="block text-[10px] font-mono text-slate-400 mt-1">{p.core.map((s) => shortName(catalogItem(s).name)).join(' · ')}</span>
              </button>
            ))}
          </div>
          <ModalFoot note="Import replaces the customization groups and companions; core items are merged.">
            <CancelButton onClick={() => setPresetOpen(false)} />
          </ModalFoot>
        </Modal>
      )}

      {sandbox && (
        <PackageSandbox
          pkg={d}
          showToast={showToast}
          onClose={() => {
            setSandbox(false);
            showToast('Sandbox closed · nothing was added to a real basket.');
          }}
        />
      )}

      {discardOpen && (
        <Modal title="Discard unsaved changes?" sub="This capsule has edits that were never saved to the catalog." onClose={() => setDiscardOpen(false)} width="max-w-md">
          <p className="text-[11px] text-slate-600 leading-relaxed">
            {d.name || 'Untitled package'} will keep the version that is live on the storefront. Media, groups and pricing you changed here are dropped.
          </p>
          <ModalFoot note="Saving as a draft keeps your work without publishing it.">
            <CancelButton onClick={() => setDiscardOpen(false)} label="Keep editing" />
            <button onClick={saveDraft} className={T.outlineBtn}>
              Save as Draft
            </button>
            <button
              onClick={() => {
                showToast(editing ? `${d.name || 'This capsule'} is unchanged · unsaved edits were discarded.` : 'Blank capsule discarded · nothing was added to the catalog.');
                onCancel();
              }}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer transition-colors"
            >
              Discard Changes
            </button>
          </ModalFoot>
        </Modal>
      )}

      {askDelete && (
        <Modal title={`Delete ${d.sku} permanently?`} sub="The capsule is delisted from every storefront and terminal the moment you confirm." onClose={() => setAskDelete(false)} width="max-w-lg">
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3.5 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <p className="text-[11px] text-rose-800 leading-relaxed">
              {fmtInt(d.orders30)} orders in the last 30 days reference {d.name || 'this capsule'}. Historical snapshots keep their line items, but the bundle
              stops selling immediately.
            </p>
          </div>
          <label className="block mt-4">
            <span className="text-[11px] font-bold text-slate-700">Type <span className="font-mono">{d.sku}</span> to confirm</span>
            <input value={confirmText} onChange={(e) => setConfirmText(e.target.value.toUpperCase())} className={`${field} mt-1.5 font-mono`} placeholder={d.sku} />
          </label>
          <ModalFoot note="Archiving from the catalog list preserves this configuration for a later relaunch.">
            <CancelButton onClick={() => setAskDelete(false)} />
            <button
              disabled={confirmText !== d.sku}
              onClick={() => {
                setAskDelete(false);
                onDelete(d.id, d.name || 'Untitled package');
              }}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg cursor-pointer transition-colors flex items-center gap-2"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Package Permanently
            </button>
          </ModalFoot>
        </Modal>
      )}

      {conf && (
        <Modal title="This capsule cannot publish yet" sub="The storefront gate rejected the save. Fix the highlighted step and try again." onClose={() => setConf(false)} width="max-w-md">
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3.5 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-[11px] text-amber-800 leading-relaxed">{validatePackage({ ...d, status: 'live' }) ?? 'Save the draft instead and finish the configuration later.'}</p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {STEPS.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  // Close the rejection dialog and scroll to the step card that still fails.
                  setConf(false);
                  document.getElementById(s.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className={`text-left rounded-xl border px-3 py-2.5 cursor-pointer ${s.done(d) ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-200 hover:bg-slate-50'}`}
              >
                <span className="block text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Step {s.n}</span>
                <span className="block text-[11px] font-bold text-slate-800">{s.label}</span>
              </button>
            ))}
          </div>
          <ModalFoot note="Drafts keep every field exactly as you left them.">
            <CancelButton onClick={() => setConf(false)} label="Back to editing" />
            <button onClick={saveDraft} className={T.outlineBtn}>
              Save as Draft
            </button>
          </ModalFoot>
        </Modal>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ sub-components
/** Blank create-mode draft; Packages replaces the placeholder id/sku with a real nextPackageSku on save. */
function DRAFT_SEED(): CuratedPackage {
  return {
    id: `PKG-NEW-${Date.now().toString(36)}`,
    sku: 'PKG-NEW',
    name: '',
    category: '',
    story: '',
    ratingOn: false,
    rating: 4.5,
    reviews: 128,
    buyers: '1,256+ bought this item',
    base: 0,
    core: [],
    groups: [],
    customizerOn: true,
    addOns: [],
    maxAddOns: 2,
    bundlePct: 15,
    warnAt: 2,
    gallery: [],
    status: 'draft',
    featured: false,
    capacity: 0,
    sold: 0,
    bottleneckSku: '',
    createdAgo: 0,
    gmv30: 0,
    orders30: 0,
    attach: 0,
  };
}

/** Shared multi-select browser over the merchandised catalog. */
function CatalogPicker({
  title,
  sub,
  excluded,
  onClose,
  onConfirm,
}: {
  title: string;
  sub: string;
  excluded: string[];
  onClose: () => void;
  onConfirm: (skus: string[]) => void;
}) {
  const [q, setQ] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  // Free-text filter over name/SKU/meta; SKUs in `excluded` stay listed but disabled.
  const rows = PKG_CATALOG.filter((c) => `${c.name} ${c.sku} ${c.meta}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Modal title={title} sub={sub} onClose={onClose} width="max-w-2xl">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the catalog by name, SKU or component type…" className={T.input} />
      </div>
      <div className="mt-3 max-h-[46vh] overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
        {rows.map((c) => {
          const already = excluded.includes(c.sku);
          const on = chosen.includes(c.sku);
          return (
            <button
              key={c.sku}
              disabled={already}
              onClick={() => setChosen((prev) => (prev.includes(c.sku) ? prev.filter((s) => s !== c.sku) : [...prev, c.sku]))}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-left ${already ? 'bg-slate-50/70 cursor-not-allowed' : on ? 'bg-[#094777]/[0.05]' : 'hover:bg-slate-50 cursor-pointer'}`}
            >
              <PkgThumb img={c.img} focus={c.focus} className="w-9 h-9 rounded-lg border border-slate-200 shrink-0" alt={c.name} />
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-bold text-slate-900 truncate">{c.name}</span>
                <span className="block text-[10px] text-slate-500">
                  {c.meta} <span className="text-slate-300">•</span> <span className="font-mono">{c.sku}</span> <span className="text-slate-300">•</span> stock {fmtInt(c.stock)}
                </span>
              </span>
              <span className="text-[11px] font-extrabold text-slate-900 whitespace-nowrap">{LKR(c.msrp)}</span>
              <span className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${on ? 'bg-[#094777] border-[#094777] text-white' : already ? 'bg-slate-100 border-slate-200 text-slate-400' : 'bg-white border-slate-300 text-transparent'}`}>
                {already ? <Check className="w-3 h-3" /> : <Check className="w-3 h-3" />}
              </span>
            </button>
          );
        })}
        {rows.length === 0 && <p className="px-4 py-8 text-center text-[11px] text-slate-500">No catalog product matches “{q}”.</p>}
      </div>
      <ModalFoot note={`${chosen.length} selected · already linked items are greyed out`}>
        <CancelButton onClick={onClose} />
        <button onClick={() => onConfirm(chosen)} className={T.solidBtn}>
          <Plus className="w-3.5 h-3.5" />
          Add {chosen.length || ''} Product{chosen.length === 1 ? '' : 's'}
        </button>
      </ModalFoot>
    </Modal>
  );
}

/** The customer-facing dialog, rendered live from the draft so the merchandiser sees the real math. */
function PackageSandbox({ pkg, showToast, onClose }: { pkg: CuratedPackage; showToast: (m: string) => void; onClose: () => void }) {
  const [sel, setSel] = useState<Record<string, string>>({});
  const [extras, setExtras] = useState<string[]>([]);
  // A paused engine removes every dialog from the checkout, not just the customization matrix.
  const groups = pkg.customizerOn ? pkg.groups : [];
  // Basket math in LKR: each group's chosen delta, falling back to the default then the first choice.
  const upgrade = groups.reduce((n, g) => n + choiceDelta(g, sel[g.id] ?? g.defaultId ?? g.choices[0]?.id ?? ''), 0);
  // Companions enter at their bundle-privilege price, not at retail.
  const extraTotal = extras.reduce((n, sku) => n + addOnPrice(pkg, sku), 0);
  const total = pkg.base + upgrade + extraTotal;
  // over() is the soft box-capacity nag past warnAt; maxAddOns is the hard cap enforced in the click handler.
  const over = extras.length > pkg.warnAt;

  return (
    <Modal title="Storefront Purchase Dialog" sub={`Live sandbox for ${pkg.name || 'this capsule'} · selections never touch a real basket.`} onClose={onClose} width="max-w-3xl">
      <div className="grid sm:grid-cols-2 gap-5">
        <div>
          {pkg.gallery.length ? (
            <PkgThumb img={pkg.gallery[0].img} focus={pkg.gallery[0].focus} className="w-full aspect-square rounded-xl border border-slate-200" alt={pkg.name} />
          ) : (
            <div className="w-full aspect-square rounded-xl bg-slate-100 flex items-center justify-center text-[10px] font-bold uppercase tracking-wider text-slate-400">No media yet</div>
          )}
          {pkg.gallery.length > 1 && (
            <div className="mt-2 flex items-center gap-1.5">
              {pkg.gallery.slice(1, 5).map((a) => (
                <PkgThumb key={a.id} img={a.img} focus={a.focus} className="w-9 h-9 rounded-md border border-slate-200" alt="" />
              ))}
            </div>
          )}
          <p className="mt-3 text-[11px] text-slate-600 leading-relaxed">{pkg.story || 'No merchandising story written yet.'}</p>
          <div className="mt-3 rounded-xl bg-slate-50 border border-slate-200/70 p-3 space-y-1.5 text-[11px]">
            {pkg.core.map((s) => {
              const it = catalogItem(s);
              return (
                <div key={s} className="flex items-center justify-between gap-2">
                  <span className="text-slate-600 truncate">{it.name}</span>
                  <span className="text-slate-400 line-through whitespace-nowrap">{LKR(it.msrp)}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <h4 className="text-sm font-extrabold text-slate-900 leading-snug">{pkg.name || 'Untitled package'}</h4>
            <p className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-1">
              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
              <b className="text-slate-700">{pkg.rating.toFixed(1)}</b> ({fmtInt(pkg.reviews)} reviews)
              <span className="text-slate-300">·</span>
              <span>{pkg.buyers}</span>
            </p>
            <p className="mt-2 flex items-end gap-2">
              <span className="text-xl font-extrabold text-slate-900">{LKR(pkg.base)}</span>
              <span className="text-[11px] text-slate-400 line-through mb-0.5">{LKR(benchmarkTotal(pkg))}</span>
            </p>
          </div>

          {groups.map((g) => {
            const on = sel[g.id] ?? g.defaultId ?? g.choices[0]?.id ?? '';
            return (
              <div key={g.id}>
                <p className={T.microLabel}>
                  {g.name} <span className="text-slate-400 font-semibold normal-case tracking-normal">· {g.target}</span>
                </p>
                <div className={`mt-2 ${g.kind === 'swatch' ? 'flex flex-wrap gap-2' : 'space-y-1.5'}`}>
                  {g.choices.map((c) => {
                    const picked = c.id === on;
                    return (
                      <button
                        key={c.id}
                        onClick={() => setSel((p) => ({ ...p, [g.id]: c.id }))}
                        className={`${g.kind === 'swatch' ? 'px-2.5 py-1.5' : 'w-full px-3 py-2'} rounded-lg border text-left cursor-pointer flex items-center gap-2 ${
                          picked ? 'border-[#094777] bg-[#094777]/[0.05]' : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {g.kind === 'swatch' ? (
                          <span className="w-5 h-5 rounded-full border border-slate-200 shrink-0" style={{ background: c.hex ?? '#E2E8F0' }} />
                        ) : (
                          <span className={`w-3.5 h-3.5 rounded-full border-[4px] shrink-0 ${picked ? 'border-[#094777]' : 'border-slate-200'}`} />
                        )}
                        <span className="min-w-0 flex-1 text-[11px] font-bold text-slate-800">{c.label}</span>
                        <span className={`text-[10px] whitespace-nowrap ${c.delta ? 'text-[#094777] font-extrabold' : 'text-slate-400'}`}>{c.delta ? `+${LKR(c.delta)}` : 'Included'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {pkg.addOns.length > 0 && (
            <div>
              <p className={T.microLabel}>Curated companions · up to {pkg.maxAddOns}</p>
              <div className="mt-2 space-y-1.5">
                {pkg.addOns.map((a) => {
                  const it = catalogItem(a.sku);
                  const on = extras.includes(a.sku);
                  return (
                    <button
                      key={a.sku}
                      onClick={() => {
                        if (on) {
                          setExtras((p) => p.filter((s) => s !== a.sku));
                          return;
                        }
                        if (extras.length >= pkg.maxAddOns) {
                          showToast(`This capsule takes ${pkg.maxAddOns} companion${pkg.maxAddOns === 1 ? '' : 's'} at most · unselect one first.`);
                          return;
                        }
                        setExtras((p) => [...p, a.sku]);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg border text-left cursor-pointer ${on ? 'border-[#094777] bg-[#094777]/[0.05]' : 'border-slate-200 hover:bg-slate-50'}`}
                    >
                      <PkgThumb img={it.img} focus={it.focus} className="w-8 h-8 rounded-md border border-slate-200 shrink-0" alt={it.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11px] font-bold text-slate-800 truncate">{it.name}</span>
                        <span className="block text-[10px] text-slate-500">
                          {LKR(it.msrp)} <span className="text-slate-300">•</span> bundle {LKR(addOnPrice(pkg, a.sku))}
                        </span>
                      </span>
                      <span className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${on ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-300 text-transparent'}`}>
                        <Check className="w-3 h-3" />
                      </span>
                    </button>
                  );
                })}
              </div>
              {over && (
                <p className="mt-2 flex items-start gap-1.5 text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-2">
                  <AlertTriangle className="w-3 h-3 shrink-0 mt-px" />
                  Box capacity warning · {extras.length} companions exceed the {pkg.warnAt} the keepsake box is rated for.
                </p>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between gap-3 text-slate-500">
              <span>Bundle base</span>
              <span className="font-semibold text-slate-800">{LKR(pkg.base)}</span>
            </div>
            {upgrade > 0 && (
              <div className="flex items-center justify-between gap-3 text-slate-500">
                <span>Selection upgrades</span>
                <span className="font-semibold text-[#094777]">+{LKR(upgrade)}</span>
              </div>
            )}
            {extraTotal > 0 && (
              <div className="flex items-center justify-between gap-3 text-slate-500">
                <span>Companions ({extras.length})</span>
                <span className="font-semibold text-[#094777]">+{LKR(extraTotal)}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs font-bold text-slate-900">Basket total</span>
              <span className="text-base font-extrabold text-slate-900">{LKR(total)}</span>
            </div>
          </div>

          <button
            onClick={() => {
              onClose();
              showToast(`${pkg.name || 'Capsule'} added to the sandbox basket at ${LKR(total)}${extras.length ? ` with ${extras.length} companion${extras.length === 1 ? '' : 's'}` : ''}.`);
            }}
            className={`${T.solidBtn} w-full justify-center`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            Add To Basket · {LKR(total)}
          </button>
        </div>
      </div>
    </Modal>
  );
}
