// Site content screen: the storefront's static pages - policies, FAQ, About and Contact - listed, edited and published.
// SRS module scope put these pages on the storefront but gave the operator no way to change them; this is that way.
// Two views share one screen: a list of the content estate, and a full-page editor with a live storefront preview.

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  Eye,
  FileText,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  Chip,
  EmptyRow,
  FilterPill,
  Modal,
  ModalFoot,
  PageHeader,
  Select,
  T,
  fmtInt,
} from './ui';
import { useCrumbs } from './Crumbs';
import { ACTOR } from './operator';
import {
  BLOCK_META,
  BlockType,
  PageBlock,
  PageKind,
  StaticPage,
  blockCount,
  blockIsEmpty,
  countBy,
  initialPages,
  nextBlockId,
  pagesStamp,
  publishBlockers,
  qaCount,
  slugify,
} from './pagesData';

interface PagesProps {
  showToast: (message: string) => void;
}

// ------------------------------------------------------------------ presentation maps

/** Status chip classes, kept out of the JSX so the list, the editor and the preview all read the same truth. */
const STATUS_META: Record<string, { label: string; chip: string; dot: string }> = {
  published: { label: 'Live', chip: 'bg-emerald-100 text-emerald-700', dot: 'bg-emerald-500' },
  draft: { label: 'Draft', chip: 'bg-amber-100 text-amber-700', dot: 'bg-amber-500' },
};

/** Family labels and the tint the filter pills and table both use. */
const KIND_META: Record<PageKind, { label: string; chip: string }> = {
  policy: { label: 'Policy', chip: 'bg-slate-100 text-slate-700' },
  content: { label: 'Content', chip: 'bg-[#094777]/10 text-[#094777]' },
  faq: { label: 'FAQ', chip: 'bg-indigo-100 text-indigo-700' },
  contact: { label: 'Contact', chip: 'bg-orange-100 text-orange-700' },
};

const KIND_ORDER: PageKind[] = ['policy', 'content', 'faq', 'contact'];

/** Which block families a shopper can actually expand versus read; drives both editor fields and the preview. */
const TYPES: BlockType[] = ['heading', 'paragraph', 'list', 'steps', 'qa', 'cta'];

// ------------------------------------------------------------------ small pieces

/** Edit field: caption, control, and a caption line that reports real state rather than filler guidance. */
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={T.microLabel}>{label}</span>
      <span className="mt-1.5 block">{children}</span>
      {hint && <span className="mt-1 block text-[10px] text-slate-400 leading-snug">{hint}</span>}
    </label>
  );
}

/**
 * The storefront side of the editor: renders the draft exactly as the shopper would see it, including the URL bar.
 * Read-only by design - content is changed in the left column, never by clicking the preview.
 */
function StorefrontPage({ page }: { page: StaticPage }) {
  return (
    <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
      {/* Browser chrome carries the real slug so the path the operator typed is the path being previewed. */}
      <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border-b border-slate-200">
        <span className="flex gap-1">
          <span className="w-2 h-2 rounded-full bg-slate-300" />
          <span className="w-2 h-2 rounded-full bg-slate-300" />
          <span className="w-2 h-2 rounded-full bg-slate-300" />
        </span>
        <span className="flex-1 truncate text-[10px] font-mono text-slate-500 bg-white border border-slate-200 rounded px-2 py-0.5">
          aethos.lk/{page.slug || 'untitled'}
        </span>
      </div>

      <div className="px-5 py-5 max-h-[60vh] overflow-y-auto">
        <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{KIND_META[page.kind].label}</p>
        <h3 className="text-lg font-bold text-slate-900 mt-1 tracking-tight">{page.title.trim() || 'Untitled page'}</h3>
        <p className="text-[10px] text-slate-400 mt-1.5">
          Last updated {page.revisions[0]?.at ?? 'never'} · {page.revisions[0]?.by ?? 'not saved yet'}
        </p>

        <div className="mt-4 space-y-3.5">
          {page.blocks.length === 0 && (
            <p className="text-[11px] text-slate-400 italic">This page has no blocks yet - shoppers would see a blank page.</p>
          )}
          {page.blocks.map((b, i) => (
            <BlockView key={b.id} block={b} ordinal={i + 1} />
          ))}
        </div>
      </div>

      {/* Visibility strip: a draft preview must never read as a live page, so the state is stated where it is seen. */}
      <div className={`px-5 py-2.5 border-t text-[10px] font-bold uppercase tracking-wider ${page.status === 'published' ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 'bg-amber-50 text-amber-700 border-amber-100'}`}>
        {page.status === 'published' ? 'Live on the storefront' : 'Draft - shoppers cannot reach this page'}
      </div>
    </div>
  );
}

/** One block as the shopper sees it. Each family has its own typographic treatment, matching the storefront. */
function BlockView({ block, ordinal }: { block: PageBlock; ordinal: number }) {
  if (blockIsEmpty(block)) {
    return (
      <p className="text-[10px] text-amber-600 font-semibold border border-dashed border-amber-200 rounded-lg px-2.5 py-1.5">
        {BLOCK_META[block.type].label} {ordinal} is empty
      </p>
    );
  }
  switch (block.type) {
    case 'heading':
      return <h4 className="text-[13px] font-bold text-slate-900 pt-1">{block.text}</h4>;
    case 'paragraph':
      return <p className="text-[11px] text-slate-600 leading-relaxed">{block.text}</p>;
    case 'list':
      return (
        <ul className="space-y-1">
          {block.items.map((it, i) => (
            <li key={i} className="text-[11px] text-slate-600 leading-relaxed flex gap-2">
              <span className="text-slate-300">•</span>
              <span>
                {it.q}
                {it.a && <span className="text-slate-400"> — {it.a}</span>}
              </span>
            </li>
          ))}
        </ul>
      );
    case 'steps':
      return (
        <ol className="space-y-1.5">
          {block.items.map((it, i) => (
            <li key={i} className="flex gap-2.5">
              <span className="w-4 h-4 shrink-0 rounded-full bg-[#094777]/10 text-[#094777] text-[9px] font-bold flex items-center justify-center">
                {i + 1}
              </span>
              <span className="text-[11px] text-slate-600 leading-relaxed">
                <b className="text-slate-800">{it.q}.</b> {it.a}
              </span>
            </li>
          ))}
        </ol>
      );
    case 'qa':
      return (
        <div className="space-y-1.5">
          {block.items.map((it, i) => (
            <div key={i} className="rounded-lg border border-slate-200 px-3 py-2">
              <p className="text-[11px] font-bold text-slate-800">{it.q}</p>
              {it.a && <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{it.a}</p>}
            </div>
          ))}
        </div>
      );
    case 'cta':
      return (
        <div className="rounded-lg bg-[#094777]/5 border border-[#094777]/15 px-3.5 py-2.5">
          <p className="text-[11px] text-[#094777] font-semibold leading-relaxed">{block.text}</p>
        </div>
      );
  }
}

// ------------------------------------------------------------------ screen

export default function Pages({ showToast }: PagesProps) {
  const [pages, setPages] = useState<StaticPage[]>(initialPages);
  const [activeId, setActiveId] = useState<string | null>(null);
  // Working copy in the editor. Nothing reaches the page list until the operator saves, so Discard is always possible.
  const [draft, setDraft] = useState<StaticPage | null>(null);
  const [note, setNote] = useState('');

  const [q, setQ] = useState('');
  const [kind, setKind] = useState<'all' | PageKind>('all');
  const [status, setStatus] = useState<'all' | 'published' | 'draft'>('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newKind, setNewKind] = useState<PageKind>('content');
  const [confirm, setConfirm] = useState<{ page: StaticPage; action: 'unpublish' | 'delete' } | null>(null);

  const active = activeId ? pages.find((p) => p.id === activeId) ?? null : null;
  // The editor renders the draft, not the stored row, so the preview tracks typing.
  const dirty = !!draft && !!active && JSON.stringify(draft) !== JSON.stringify(active);
  const blockers = draft ? publishBlockers(draft) : [];

  // List screens own no crumb; the editor republishes one so the sticky bar shows Pages / ‹page›.
  useCrumbs(draft ? [{ label: 'Pages', onClick: () => { setDraft(null); setActiveId(null); } }, { label: draft.title.trim() || 'Untitled page' }] : []);

  // ------------------------------------------------------------------ list filtering

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return pages.filter(
      (p) =>
        (kind === 'all' || p.kind === kind) &&
        (status === 'all' || p.status === status) &&
        (!needle || `${p.title} ${p.slug} ${KIND_META[p.kind].label}`.toLowerCase().includes(needle))
    );
  }, [pages, q, kind, status]);

  const resetFilters = () => {
    setQ('');
    setKind('all');
    setStatus('all');
  };

  // ------------------------------------------------------------------ writers

  const patchDraft = (fn: (d: StaticPage) => StaticPage) => setDraft((d) => (d ? fn(d) : d));

  const openEditor = (p: StaticPage) => {
    setActiveId(p.id);
    // Clone so edits stage in the draft; the stored row only changes on save.
    setDraft(JSON.parse(JSON.stringify(p)) as StaticPage);
    setNote('');
  };

  const save = () => {
    if (!draft || !dirty) return;
    const stamped: StaticPage = {
      ...draft,
      revisions: [{ at: pagesStamp(draft.revisions.length + 12), by: ACTOR, note: note.trim() || 'Content edited.' }, ...draft.revisions],
    };
    setPages((list) => list.map((p) => (p.id === stamped.id ? stamped : p)));
    setDraft(stamped);
    setNote('');
    showToast(`${stamped.title} saved · revision recorded.`);
  };

  const discard = () => {
    if (!active) return;
    setDraft(JSON.parse(JSON.stringify(active)) as StaticPage);
    setNote('');
  };

  const toggleStatus = () => {
    if (!draft || !active) return;
    const toPublish = draft.status === 'draft';
    if (toPublish && blockers.length) return;
    const next: StaticPage = {
      ...draft,
      status: toPublish ? 'published' : 'draft',
      revisions: [
        {
          at: pagesStamp(draft.revisions.length + 14),
          by: ACTOR,
          note: toPublish ? 'Published to the storefront.' : 'Unpublished - hidden from shoppers.',
        },
        ...draft.revisions,
      ],
    };
    setPages((list) => list.map((p) => (p.id === next.id ? next : p)));
    setDraft(next);
    showToast(toPublish ? `${next.title} is live on the storefront.` : `${next.title} taken down - shoppers now see a 404.`);
  };

  // ------------------------------------------------------------------ block writers

  const addBlock = (type: BlockType) =>
    patchDraft((d) => ({ ...d, blocks: [...d.blocks, { id: nextBlockId(d, type), type, text: '', items: [] }] }));

  const removeBlock = (id: string) => patchDraft((d) => ({ ...d, blocks: d.blocks.filter((b) => b.id !== id) }));

  const moveBlock = (index: number, dir: -1 | 1) =>
    patchDraft((d) => {
      const to = index + dir;
      if (to < 0 || to >= d.blocks.length) return d;
      const blocks = [...d.blocks];
      [blocks[index], blocks[to]] = [blocks[to], blocks[index]];
      return { ...d, blocks };
    });

  const setBlockText = (id: string, text: string) =>
    patchDraft((d) => ({ ...d, blocks: d.blocks.map((b) => (b.id === id ? { ...b, text } : b)) }));

  const setBlockType = (id: string, type: BlockType) =>
    patchDraft((d) => ({
      ...d,
      // Changing family discards the shape that no longer fits: prose cannot survive as a question list.
      blocks: d.blocks.map((b) => (b.id === id ? { ...b, type, text: BLOCK_META[type].usesText ? b.text : '', items: BLOCK_META[type].usesItems ? b.items : [] } : b)),
    }));

  const setItem = (blockId: string, index: number, key: 'q' | 'a', value: string) =>
    patchDraft((d) => ({
      ...d,
      blocks: d.blocks.map((b) => (b.id === blockId ? { ...b, items: b.items.map((it, i) => (i === index ? { ...it, [key]: value } : it)) } : b)),
    }));

  const addItem = (blockId: string) =>
    patchDraft((d) => ({ ...d, blocks: d.blocks.map((b) => (b.id === blockId ? { ...b, items: [...b.items, { q: '', a: '' }] } : b)) }));

  const removeItem = (blockId: string, index: number) =>
    patchDraft((d) => ({ ...d, blocks: d.blocks.map((b) => (b.id === blockId ? { ...b, items: b.items.filter((_, i) => i !== index) } : b)) }));

  // ------------------------------------------------------------------ create and destroy

  const createPage = () => {
    const title = newTitle.trim();
    if (!title) return;
    const id = `pg-${slugify(title) || 'page'}-${pages.length + 1}`;
    // A new page starts as a draft with nothing written: publishBlockers() keeps it off the storefront until authored.
    const page: StaticPage = {
      id,
      title,
      slug: slugify(title),
      kind: newKind,
      status: 'draft',
      inFooter: false,
      blocks: [],
      revisions: [{ at: pagesStamp(30), by: ACTOR, note: 'Page created.' }],
    };
    setPages((list) => [page, ...list]);
    setCreateOpen(false);
    setNewTitle('');
    setNewKind('content');
    openEditor(page);
    showToast(`${page.title} drafted · not live until you publish it.`);
  };

  const runConfirm = () => {
    if (!confirm) return;
    const { page, action } = confirm;
    if (action === 'delete') {
      setPages((list) => list.filter((p) => p.id !== page.id));
      if (activeId === page.id) {
        setDraft(null);
        setActiveId(null);
      }
      showToast(`${page.title} deleted · its path no longer resolves.`);
    } else {
      const next: StaticPage = {
        ...page,
        status: 'draft',
        revisions: [{ at: pagesStamp(31), by: ACTOR, note: 'Unpublished from the storefront.' }, ...page.revisions],
      };
      setPages((list) => list.map((p) => (p.id === next.id ? next : p)));
      if (activeId === page.id) setDraft(next);
      showToast(`${page.title} taken down · the storefront footer link is now dead.`);
    }
    setConfirm(null);
  };

  // ------------------------------------------------------------------ dialogs

  // Both views render the same dialogs: the list branch returns early, so they cannot live inside the editor only.
  const modals = (
    <>
      {createOpen && (
        <Modal title="New Page" sub="A page is drafted empty and cannot be published until it holds content." onClose={() => setCreateOpen(false)} width="max-w-lg">
          <div className="space-y-4">
            <Field label="Page title" hint="The path is chosen from the title; edit it in the editor afterwards.">
              <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Size & Fit Guide" className={`${T.input} pl-3`} />
            </Field>
            <Field label="Family">
              <Select value={newKind} onChange={(v) => setNewKind(v as PageKind)}>
                {KIND_ORDER.map((k) => (
                  <option key={k} value={k}>
                    {KIND_META[k].label}
                  </option>
                ))}
              </Select>
            </Field>
            {newTitle.trim() !== '' && (
              <p className="text-[10px] text-slate-500 font-mono">aethos.lk/{slugify(newTitle) || 'untitled'}</p>
            )}
          </div>
          <ModalFoot note="Drafts stay hidden from shoppers until you publish them.">
            <button onClick={() => setCreateOpen(false)} className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 rounded-xl cursor-pointer">
              Cancel
            </button>
            <button onClick={createPage} disabled={!newTitle.trim()} title={newTitle.trim() ? 'Create the draft' : 'A page needs a title before it can be addressed'} className={`${T.solidBtn} disabled:opacity-40 disabled:cursor-not-allowed`}>
              <Plus className="w-3.5 h-3.5" />
              Create Draft
            </button>
          </ModalFoot>
        </Modal>
      )}

      {confirm && (
        <Modal
          title={confirm.action === 'delete' ? 'Delete Page' : 'Take Page Down'}
          sub={
            confirm.action === 'delete'
              ? 'Removes the draft and its revision history for good.'
              : 'Shoppers at this URL get a 404 until it is published again.'
          }
          onClose={() => setConfirm(null)}
          width="max-w-md"
        >
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3.5 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <p className="text-[11px] text-rose-800 leading-relaxed">
              {confirm.action === 'delete' ? (
                <>
                  <b>{confirm.page.title}</b> holds {fmtInt(confirm.page.blocks.length)} {confirm.page.blocks.length === 1 ? 'block' : 'blocks'} and{' '}
                  {fmtInt(confirm.page.revisions.length)} {confirm.page.revisions.length === 1 ? 'revision' : 'revisions'}. None of it survives this action.
                </>
              ) : (
                <>
                  <b>{confirm.page.title}</b> is at aethos.lk/{confirm.page.slug}
                  {confirm.page.inFooter ? ' and is linked from the storefront footer, which would then lead shoppers to a dead page.' : '.'}
                </>
              )}
            </p>
          </div>
          <ModalFoot note={confirm.action === 'delete' ? 'Re-create it afterwards from a blank draft.' : 'Nothing is deleted; the content stays as a draft.'}>
            <button onClick={() => setConfirm(null)} className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 rounded-xl cursor-pointer">
              Cancel
            </button>
            <button onClick={runConfirm} className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer flex items-center gap-2">
              <Trash2 className="w-3.5 h-3.5" />
              {confirm.action === 'delete' ? 'Delete Page' : 'Take Down'}
            </button>
          </ModalFoot>
        </Modal>
      )}
    </>
  );

  // ------------------------------------------------------------------ list view

  if (!draft) {
    const live = countBy(pages, (p) => p.status === 'published');
    const drafts = countBy(pages, (p) => p.status === 'draft');
    const empty = countBy(pages, (p) => p.blocks.some(blockIsEmpty));

    return (
      <div className="space-y-5">
        <PageHeader
          title="Site Pages & Policies"
          sub="Author the static pages the storefront serves - returns, delivery, terms, FAQ and contact. Nothing publishes until it is written and saved."
          actions={
            <button onClick={() => setCreateOpen(true)} className={T.solidBtn}>
              <Plus className="w-3.5 h-3.5" />
              New Page
            </button>
          }
        />

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Live Pages', value: live, sub: 'Served on the storefront now' },
            { label: 'Drafts', value: drafts, sub: 'Written but not published' },
            { label: 'Blocks Authored', value: blockCount(pages), sub: `${KIND_ORDER.length} page families` },
            { label: 'Questions Answered', value: qaCount(pages), sub: 'Expandable FAQ items live today' },
          ].map((k) => (
            <div key={k.label} className={`${T.pad}`}>
              <p className={T.label}>{k.label}</p>
              <p className="text-2xl font-bold text-slate-900 tracking-tight mt-1.5 tabular-nums">{fmtInt(k.value)}</p>
              <p className="text-[10px] text-slate-400 mt-1 leading-snug">{k.sub}</p>
            </div>
          ))}
        </div>

        {empty > 0 && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-[11px] text-amber-800 leading-relaxed">
              <b>{fmtInt(empty)} {empty === 1 ? 'page holds' : 'pages hold'} an empty block.</b> An empty block publishes as blank space
              on the storefront, so it is marked in the editor before it can go live.
            </p>
          </div>
        )}

        <div className={T.card}>
          <div className="px-4 py-3.5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search pages or paths..."
                className={T.input}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <FilterPill label="All" count={pages.length} on={kind === 'all' && status === 'all'} onClick={() => { setKind('all'); setStatus('all'); }} />
              {KIND_ORDER.map((k) => (
                <FilterPill key={k} label={KIND_META[k].label} count={countBy(pages, (p) => p.kind === k)} on={kind === k} onClick={() => setKind(kind === k ? 'all' : k)} />
              ))}
              <span className="w-px h-5 bg-slate-200" />
              <FilterPill label="Live" count={live} on={status === 'published'} onClick={() => setStatus(status === 'published' ? 'all' : 'published')} />
              <FilterPill label="Drafts" count={drafts} on={status === 'draft'} onClick={() => setStatus(status === 'draft' ? 'all' : 'draft')} tone="rose" />
            </div>
          </div>

          <div className={T.scroll}>
            <table className={T.table}>
              <thead className={T.thead}>
                <tr className={T.headRow}>
                  <th className={T.th}>Page</th>
                  <th className={T.th}>Family</th>
                  <th className={T.th}>Storefront Path</th>
                  <th className={T.th}>Content</th>
                  <th className={T.th}>Status</th>
                  <th className={T.th}>Last Edited</th>
                  <th className={T.thTrail}>Actions</th>
                </tr>
              </thead>
              <tbody className={T.tbody}>
                {filtered.length === 0 && (
                  <EmptyRow colSpan={7} title="No page matches these filters" hint="Try clearing the search or switching back to All." onReset={resetFilters} />
                )}
                {filtered.map((p) => {
                  const empties = p.blocks.filter(blockIsEmpty).length;
                  const canDelete = p.status === 'draft';
                  return (
                    <tr key={p.id} className={T.row}>
                      <td className={T.tdLead}>
                        <div className="flex items-start gap-2.5">
                          <span className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
                            <FileText className="w-3.5 h-3.5 text-slate-400" />
                          </span>
                          <div className="min-w-0">
                            <button onClick={() => openEditor(p)} className="text-xs font-bold text-slate-900 hover:text-[#094777] text-left truncate block">
                              {p.title}
                            </button>
                            {p.inFooter && <p className="text-[10px] text-slate-400 mt-0.5">Linked from the storefront footer</p>}
                          </div>
                        </div>
                      </td>
                      <td className={T.td}>
                        <Chip chip={KIND_META[p.kind].chip}>{KIND_META[p.kind].label}</Chip>
                      </td>
                      <td className={T.td}>
                        <code className="text-[11px] font-mono text-slate-600 bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5">
                          /{p.slug}
                        </code>
                      </td>
                      <td className={T.td}>
                        <span className="text-[11px] text-slate-600">
                          {fmtInt(p.blocks.length)} {p.blocks.length === 1 ? 'block' : 'blocks'}
                        </span>
                        {empties > 0 && <p className="text-[10px] text-amber-600 font-semibold mt-0.5">{fmtInt(empties)} empty</p>}
                      </td>
                      <td className={T.td}>
                        <Chip chip={STATUS_META[p.status].chip} dot={STATUS_META[p.status].dot}>
                          {STATUS_META[p.status].label}
                        </Chip>
                      </td>
                      <td className={T.td}>
                        <p className="text-[11px] text-slate-600 font-semibold">{p.revisions[0]?.by.split(' (')[0] ?? '—'}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">{p.revisions[0]?.at ?? 'never saved'}</p>
                      </td>
                      <td className={T.tdTrail}>
                        <div className="flex items-center justify-end gap-1.5">
                          <button onClick={() => openEditor(p)} className={T.ghostBtn}>
                            Edit
                          </button>
                          {/* A live page is reachable by URL, so taking it down is deliberate and always confirmed. */}
                          {p.status === 'published' && (
                            <button onClick={() => setConfirm({ page: p, action: 'unpublish' })} className={T.ghostBtn}>
                              <Eye className="w-3.5 h-3.5" />
                              Take down
                            </button>
                          )}
                          <button
                            onClick={() => (canDelete ? setConfirm({ page: p, action: 'delete' }) : undefined)}
                            disabled={!canDelete}
                            title={canDelete ? 'Delete this draft' : 'Published pages must be taken down before they can be deleted'}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className={T.foot}>
            <p className={T.footText}>
              Showing {fmtInt(filtered.length)} of {fmtInt(pages.length)} pages · {fmtInt(live)} live, {fmtInt(drafts)} in draft
            </p>
          </div>
        </div>

        {modals}
      </div>
    );
  }

  // ------------------------------------------------------------------ editor view

  const meta = STATUS_META[draft.status];

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <button
            onClick={() => {
              setDraft(null);
              setActiveId(null);
            }}
            title="Back to Pages"
            className="mt-1 w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-[#094777] flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">{draft.title.trim() || 'Untitled page'}</h2>
            <p className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <code className="font-mono">aethos.lk/{draft.slug || 'untitled'}</code>
              <span className="text-slate-300">•</span>
              <Chip chip={meta.chip} dot={meta.dot}>
                {meta.label}
              </Chip>
              <span className="text-slate-300">•</span>
              <span>{fmtInt(draft.blocks.length)} blocks</span>
              {dirty && (
                <>
                  <span className="text-slate-300">•</span>
                  <span className="font-bold text-amber-600">unsaved changes</span>
                </>
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={toggleStatus}
            disabled={draft.status === 'draft' && blockers.length > 0}
            title={
              draft.status === 'published'
                ? 'Unpublish - shoppers will get a 404 at this path'
                : blockers.length
                  ? `Cannot publish yet: ${blockers.join(' · ')}`
                  : 'Publish this page to the storefront'
            }
            className={`${T.outlineBtn} disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            {draft.status === 'published' ? 'Take down' : 'Publish'}
          </button>
          <button
            onClick={discard}
            disabled={!dirty}
            title={dirty ? 'Throw away every unsaved change' : 'Nothing has changed since the last save'}
            className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 rounded-lg cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Discard
          </button>
          <button
            onClick={save}
            disabled={!dirty}
            title={dirty ? 'Write a revision and keep the current storefront copy until then' : 'Nothing to save yet'}
            className={`${T.solidBtn} disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            <Check className="w-3.5 h-3.5" />
            Save Changes
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: the authored content. Identity fields first, then the block list the preview mirrors. */}
        <div className="xl:col-span-7 space-y-4">
          <div className={T.pad}>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Page title">
                <input
                  value={draft.title}
                  onChange={(e) => patchDraft((d) => ({ ...d, title: e.target.value }))}
                  placeholder="Return & Refund Policy"
                  className={`${T.input} pl-3`}
                />
              </Field>
              <Field label="Family" hint="Decides the filter it appears under and how the storefront frames it.">
                <Select value={draft.kind} onChange={(v) => patchDraft((d) => ({ ...d, kind: v as PageKind }))}>
                  {KIND_ORDER.map((k) => (
                    <option key={k} value={k}>
                      {KIND_META[k].label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="mt-4">
              <Field label="Storefront path" hint="Lower-case letters, digits and hyphens. Shoppers and search engines follow this, so it is only rewritten when you change it here.">
                <input
                  value={draft.slug}
                  onChange={(e) => patchDraft((d) => ({ ...d, slug: e.target.value }))}
                  placeholder="return-policy"
                  className={`${T.input} pl-3 font-mono`}
                />
              </Field>
              {/* Slug integrity is reported only when the typed value is genuinely unusable. */}
              {draft.slug !== '' && draft.slug !== slugify(draft.slug) && (
                <p className="mt-1.5 text-[10px] text-rose-600 font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-3 h-3" />
                  '{draft.slug}' is not a valid path segment · choose '{slugify(draft.slug) || 'empty'}'
                </p>
              )}
              {draft.title.trim() !== '' && draft.slug === slugify(draft.title) && (
                <p className="mt-1.5 text-[10px] text-slate-400">Path still matches the title.</p>
              )}
            </div>
          </div>

          <div className={T.pad}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-slate-900">Page content</p>
                <p className="text-[10px] text-slate-400 mt-0.5">Ordered top to bottom - the preview follows this list exactly.</p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {TYPES.map((t) => (
                  <button
                    key={t}
                    onClick={() => {
                      addBlock(t);
                      showToast(`${BLOCK_META[t].label} added to the bottom of the page.`);
                    }}
                    title={`Add: ${BLOCK_META[t].hint}`}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[10px] font-bold text-slate-600 hover:border-[#094777]/40 hover:text-[#094777] flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    {BLOCK_META[t].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {draft.blocks.length === 0 && (
                <p className="text-[11px] text-slate-400 italic rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center">
                  Nothing written yet. Add a block above - an empty page cannot be published.
                </p>
              )}
              {draft.blocks.map((b, i) => (
                <div key={b.id} className={`rounded-xl border px-4 py-3.5 ${blockIsEmpty(b) ? 'border-amber-200 bg-amber-50/40' : 'border-slate-200 bg-white'}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="w-5 h-5 rounded-md bg-slate-100 text-slate-500 text-[10px] font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                    <span className="w-32 shrink-0">
                      <Select value={b.type} onChange={(v) => setBlockType(b.id, v as BlockType)}>
                        {TYPES.map((t) => (
                          <option key={t} value={t}>
                            {BLOCK_META[t].label}
                          </option>
                        ))}
                      </Select>
                    </span>
                    {blockIsEmpty(b) && (
                      <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">empty</span>
                    )}
                    <span className="flex-1" />
                    <button
                      onClick={() => moveBlock(i, -1)}
                      disabled={i === 0}
                      title={i === 0 ? 'Already the first block' : 'Move up'}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-[#094777] hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => moveBlock(i, 1)}
                      disabled={i === draft.blocks.length - 1}
                      title={i === draft.blocks.length - 1 ? 'Already the last block' : 'Move down'}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-[#094777] hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => removeBlock(b.id)}
                      title={`Remove this ${BLOCK_META[b.type].label.toLowerCase()}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {BLOCK_META[b.type].usesText ? (
                    <textarea
                      value={b.text}
                      onChange={(e) => setBlockText(b.id, e.target.value)}
                      rows={b.type === 'heading' ? 1 : 3}
                      placeholder={BLOCK_META[b.type].hint}
                      className="mt-3 w-full px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777] resize-y"
                    />
                  ) : (
                    <div className="mt-3 space-y-2">
                      {b.items.map((it, idx) => (
                        <div key={idx} className="flex items-start gap-2">
                          <div className="flex-1 space-y-1.5">
                            <input
                              value={it.q}
                              onChange={(e) => setItem(b.id, idx, 'q', e.target.value)}
                              placeholder={b.type === 'qa' ? 'Question' : b.type === 'steps' ? 'Step' : 'Point'}
                              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]"
                            />
                            {b.type !== 'list' && (
                              <input
                                value={it.a}
                                onChange={(e) => setItem(b.id, idx, 'a', e.target.value)}
                                placeholder="Detail the shopper reads after opening it"
                                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]"
                              />
                            )}
                          </div>
                          <button
                            onClick={() => removeItem(b.id, idx)}
                            title="Remove this item"
                            className="mt-1.5 p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      <button onClick={() => addItem(b.id)} className="text-[10px] font-bold text-[#094777] hover:underline flex items-center gap-1 cursor-pointer">
                        <Plus className="w-3 h-3" />
                        Add {b.type === 'qa' ? 'question' : b.type === 'steps' ? 'step' : 'point'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className={T.pad}>
            <p className="text-xs font-bold text-slate-900">Change note</p>
            <p className="text-[10px] text-slate-400 mt-0.5">Goes on the revision with your name. Save with nothing here and it records "Content edited."</p>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Added the COD credit route after two disputes"
              className={`${T.input} mt-2.5 pl-3`}
            />
          </div>
        </div>

        {/* Right: what the shopper sees, then who changed what. Sticky so it survives a long block list. */}
        <div className="xl:col-span-5 space-y-4 xl:sticky xl:top-28 self-start">
          <StorefrontPage page={draft} />

          <div className={T.pad}>
            <p className="text-xs font-bold text-slate-900">Revision history</p>
            {blockers.length > 0 && draft.status === 'draft' && (
              <div className="mt-2.5 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2">
                <p className="text-[10px] font-bold text-amber-800 uppercase tracking-wider">Blocked from publishing</p>
                {/* Every blocker is a sentence publishBlockers() derived from the draft itself, never a generic warning. */}
                {blockers.map((b) => (
                  <p key={b} className="text-[11px] text-amber-800 mt-1">
                    · {b}
                  </p>
                ))}
              </div>
            )}
            <div className="mt-3 space-y-2.5">
              {draft.revisions.map((r, i) => (
                <div key={i} className="flex gap-2.5">
                  <span className={`mt-1 w-2 h-2 rounded-full shrink-0 ${i === 0 ? 'bg-[#094777]' : 'bg-slate-200'}`} />
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-700 font-semibold leading-snug">{r.note}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {r.by} · {r.at}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {draft.inFooter && (
            <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3">
              <p className="text-[11px] text-slate-500 leading-relaxed">
                This page is linked from the storefront footer. {draft.status === 'published' ? 'Taking it down leaves that link pointing at a 404 until you unlink it.' : 'The footer link will work again as soon as this draft is published.'}
              </p>
            </div>
          )}
        </div>
      </div>

      {modals}

    </div>
  );
}
