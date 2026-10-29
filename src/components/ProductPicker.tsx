// ProductPicker: a catalog multi-select modal (default export) that searches and filters the mocked
// CATALOG fixture and hands the chosen items back through `onAssign`.
// Imported by CollectionCreate and CollectionEdit as the "add products" step of the collection editors;
// SKUs already linked to the collection arrive via `linkedSkus` and render as disabled rows.
import React, { useMemo, useState } from 'react';
import { X, Search, Check, ShoppingCart } from 'lucide-react';
import { CATALOG, MerchProduct } from './collectionsData';

// ------------------------------------------------------------------ component contract

/** Props: `open` gates rendering, `title` overrides the heading, `linkedSkus` mark rows already linked (and disabled), and `onAssign` receives the selected products. */
interface Props {
  open: boolean;
  title?: string;
  linkedSkus: string[];
  onClose: () => void;
  onAssign: (products: MerchProduct[]) => void;
}

// ------------------------------------------------------------------ picker modal

/** Full-screen catalog chooser: memoises the category list and the name/SKU + category filtered rows, renders nothing while `open` is false, and reports picks keyed by product id through `onAssign`. */
export default function ProductPicker({ open, title = 'Product Assignment Picker', linkedSkus, onClose, onAssign }: Props) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [picked, setPicked] = useState<string[]>([]);

  const categories = useMemo(() => Array.from(new Set(CATALOG.map((p) => p.category))), []);

  const rows = useMemo(() => {
    const query = q.trim().toLowerCase();
    return CATALOG.filter((p) => {
      if (query && !`${p.name} ${p.sku}`.toLowerCase().includes(query)) return false;
      if (cat !== 'all' && p.category !== cat) return false;
      return true;
    });
  }, [q, cat]);

  // Early return sits after the two useMemo hooks above, so their call order stays stable across open/close.
  if (!open) return null;

  const toggle = (id: string) =>
    setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  const linked = new Set(linkedSkus);

  // Fixed backdrop dismisses on outside click; the inner panel calls stopPropagation so clicks inside it keep the modal open.
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-[2px] animate-in fade-in duration-150" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-150" onClick={(e) => e.stopPropagation()}>
        <div className="shrink-0 p-5 border-b border-slate-100 flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#094777]/10 text-[#094777] flex items-center justify-center">
                <ShoppingCart className="w-4 h-4" />
              </div>
              <h3 className="text-base font-bold text-slate-900">{title}</h3>
            </div>
            <p className="text-[11px] text-slate-500 mt-2">
              Select catalog SKUs to link into this collection. Linked items inherit campaign pricing and merchandising rank.
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="shrink-0 p-4 flex gap-3 border-b border-slate-100">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search catalog by title or SKU..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]"
            />
          </div>
          <select
            value={cat}
            onChange={(e) => setCat(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white text-slate-600 focus:outline-none cursor-pointer"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {rows.map((p) => {
            const already = linked.has(p.sku);
            const on = picked.includes(p.id);
            return (
              <button
                key={p.id}
                onClick={() => !already && toggle(p.id)}
                disabled={already}
                className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition-colors ${
                  already ? 'opacity-50 cursor-not-allowed' : on ? 'bg-[#094777]/8 cursor-pointer' : 'hover:bg-slate-50 cursor-pointer'
                }`}
              >
                <span className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${on || already ? 'bg-[#094777] border-[#094777]' : 'border-slate-300'}`}>
                  {(on || already) && <Check className="w-3 h-3 text-white" />}
                </span>
                <img src={p.image} alt={p.name} className="w-10 h-10 rounded-lg object-cover bg-slate-100 shrink-0" />
                <span className="flex-1 min-w-0">
                  <span className="block text-xs font-semibold text-slate-800 truncate">{p.name}</span>
                  <span className="block text-[10px] text-slate-400 font-mono">{p.sku} · {p.category}</span>
                </span>
                <span className="text-xs font-bold text-slate-900 shrink-0">${p.price.toFixed(2)}</span>
                {already && <span className="text-[9px] font-bold text-emerald-600 shrink-0">LINKED</span>}
              </button>
            );
          })}
          {rows.length === 0 && <p className="py-10 text-center text-xs text-slate-400">No catalog items match this search.</p>}
        </div>

        <div className="p-4 border-t border-slate-100 flex items-center justify-between">
          <span className="text-[11px] text-slate-500">{picked.length} SKU{picked.length === 1 ? '' : 's'} selected</span>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer">
              Cancel
            </button>
            <button
              disabled={picked.length === 0}
              onClick={() => {
                onAssign(CATALOG.filter((p) => picked.includes(p.id)));
                setPicked([]);
                setQ('');
              }}
              className="px-4 py-2 bg-[#094777] text-white rounded-xl text-xs font-semibold hover:bg-[#07385e] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Assign {picked.length > 0 ? picked.length : ''} Product{picked.length === 1 ? '' : 's'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
