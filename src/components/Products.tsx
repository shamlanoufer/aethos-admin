// Products catalogue screen of the Aethos admin console, rendered by the Dashboard shell
// (activeNav === 'Products'): a filterable table whose KPI cards and stock pills are both summed from the
// seeded array in local state, with bulk checkboxes and a CSV export (no backend). 'Add New Product' and the
// row pencil swap in the ProductAdd / ProductEdit sub-views, whose saved record returns via handleSaveProduct.
import React, { useState, useMemo } from 'react';
import ProductEdit, { ProductItem } from './ProductEdit';
import ProductAdd from './ProductAdd';
import { CancelButton, CheckRow, Chip, EmptyRow, Modal, ModalFoot, T } from './ui';
import { buildDemand, savedOn, DEMAND_CALL_LABEL, type DemandCall } from './wishlistData';
import {
  Plus,
  Download,
  Search,
  ChevronDown,
  Pencil,
  Trash2,
  SlidersHorizontal,
  X,
  Check,
  TrendingUp,
  AlertCircle,
  FileSpreadsheet,
  Heart,
} from 'lucide-react';

// ------------------------------------------------------------------ screen props, view mode and seed catalogue

// Props from the Dashboard shell: onBackToDashboard is accepted but never called here, because the
// list view is this component's own root state rather than a child screen.
interface ProductsProps {
  onBackToDashboard: () => void;
  showToast: (msg: string) => void;
}

// The valuation card is narrow, so it keeps the mock's compact 'M' form instead of a grouped seven-digit number.
const compactLkr = (n: number) => `LKR ${(n / 1_000_000).toFixed(1)}M`;

// Full grouped LKR price for the demand table's "saved then vs now" column; savers' prices are whole-unit figures.
const lkr = (n: number) => `LKR ${Math.round(n).toLocaleString('en-US')}`;

// Chip classes for the demand table, keyed off the same stock buckets and merchandising calls the catalog rows use.
const STOCK_CHIP: Record<ProductItem['stockType'], { chip: string; dot: string; label: string }> = {
  out: { chip: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500', label: 'Out of stock' },
  low: { chip: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500', label: 'Low stock' },
  in: { chip: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500', label: 'In stock' },
};

// The derived call rendered as a pill: rose for a restock gap, amber for a price that outran its savers.
const CALL_CHIP: Record<DemandCall, { chip: string; dot: string }> = {
  restock: { chip: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500' },
  'price-drop': { chip: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500' },
  demand: { chip: 'bg-[#094777]/10 text-[#094777]', dot: 'bg-[#094777]' },
  converted: { chip: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  dropped: { chip: 'bg-slate-100 text-slate-500', dot: 'bg-slate-400' },
};

export default function Products({ onBackToDashboard, showToast }: ProductsProps) {
  // Navigation / View state
  // 'list' renders the table below; 'add' and 'edit' short-circuit into the full-page sub-views.
  const [viewMode, setViewMode] = useState<'list' | 'add' | 'edit'>('list');
  const [selectedProductForEdit, setSelectedProductForEdit] = useState<ProductItem | null>(null);

  // ------------------------------------------------------------------ seed catalogue (local state only)
  // Rows exist just in this useState literal: no *Data.ts module backs the screen and nothing persists.
  // Initial catalog matching Products_53a648c0.png and Edit_257de33b.png
  const [products, setProducts] = useState<ProductItem[]>([
    {
      id: 'p-tote',
      name: 'Aura Minimalist Calfskin Tote',
      sku: 'AET-HB-042',
      salesVolume: '1.25K total sales',
      category: 'Fashion & Apparel',
      price: 'LKR 85,000',
      rawPrice: 85000,
      compareAtPrice: 98000,
      costPrice: 36500,
      margin: '57% margin',
      stockCount: 84,
      stockType: 'in',
      stockLabel: '84 units',
      status: 'Active',
      img: 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=600&q=80',
      subtitle: 'Handcrafted architectural tote bag crafted from full-grain Italian calfskin with micro-suede lining.',
      description: 'Meticulously constructed from full-grain vegetable-tanned Tuscan calfskin leather, the Aura Minimalist Tote combines clean architectural lines with daily functionality.',
      brand: 'Aéthos Atelier Leathercraft',
      classification: 'Luxury Handbags & Fine Leather Goods',
      rating: 4.8,
      reviewCount: 128,
      socialProofText: '1,256+ bought this item',
      barcode: '8901234567895',
      tags: ['#Leather', '#Handbag', '#ToteBag', '#Calfskin', '#Luxury', '#ItalianCraft'],
      collections: ['Spring 2025 Luxury', 'Signature Totes', 'Italian Leather'],
    },
    {
      id: 'p1',
      name: 'Thermal Flask Matte 1000ml',
      sku: 'AET-OD-118',
      salesVolume: '2.50M total sales',
      category: 'Home & Living',
      price: 'LKR 8,500',
      rawPrice: 8500,
      compareAtPrice: 11000,
      costPrice: 5525,
      margin: '35% margin',
      stockCount: 0,
      stockType: 'out',
      stockLabel: '0 left',
      status: 'Inactive',
      img: '/src/assets/images/product_thermal_flask_1792472407419.jpg',
      subtitle: 'Double-walled vacuum insulated stainless steel water flask with matte finish.',
      brand: 'Aéthos Hydration Lab',
      classification: 'Drinkware & Insulated Vessels',
      rating: 4.6,
      reviewCount: 84,
      socialProofText: '840+ bought this item',
      barcode: '8901234567118',
      tags: ['#Thermal', '#Drinkware', '#MatteBlack', '#EcoFriendly'],
      collections: ['Essentials', 'Everyday Carry'],
    },
    {
      id: 'p2',
      name: 'Ceremonial Uji Matcha 250g',
      sku: 'MP-CER-250',
      salesVolume: '2.98M total sales',
      category: 'Groceries & Pantry',
      price: 'LKR 14,200',
      rawPrice: 14200,
      compareAtPrice: 16500,
      costPrice: 7384,
      margin: '48% margin',
      stockCount: 3,
      stockType: 'low',
      stockLabel: '3 left',
      status: 'Active',
      img: '/src/assets/images/product_matcha_jar_1792472407247.jpg',
      subtitle: 'First harvest stone-ground ceremonial grade green tea from Kyoto Uji plantations.',
      brand: 'Komorebi Tea Guild',
      classification: 'Artisanal Teas & Superfoods',
      rating: 4.9,
      reviewCount: 230,
      socialProofText: '2,100+ bought this item',
      barcode: '8901234567250',
      tags: ['#CeremonialMatcha', '#KyotoTea', '#Organic', '#Superfood'],
      collections: ['Kyoto Harvest 2024', 'Tea Ceremony'],
    },
    {
      id: 'p3',
      name: 'Merino Wool Structured Overcoat',
      sku: 'MW-OVC-88',
      salesVolume: '5.17M total sales',
      category: 'Fashion & Apparel',
      price: 'LKR 45,000',
      rawPrice: 45000,
      compareAtPrice: 58000,
      costPrice: 21600,
      margin: '52% margin',
      stockCount: 38,
      stockType: 'in',
      stockLabel: '38 units',
      status: 'Active',
      img: '/src/assets/images/product_wool_overcoat_1792472408307.jpg',
      subtitle: 'Tailored double-breasted overcoat crafted from heavy 100% Australian Merino wool.',
      brand: 'Aéthos Bespoke Studio',
      classification: 'Outerwear & Tailoring',
      rating: 4.7,
      reviewCount: 95,
      socialProofText: '450+ bought this item',
      barcode: '8901234567088',
      tags: ['#MerinoWool', '#Overcoat', '#WinterLuxury', '#Tailored'],
      collections: ['Autumn/Winter 2024', 'Heritage Outerwear'],
    },
    {
      id: 'p4',
      name: 'Hand-thrown Stoneware Mug Set',
      sku: 'HM-250-OAT',
      salesVolume: '1.84M total sales',
      category: 'Home & Living',
      price: 'LKR 7,500',
      rawPrice: 7500,
      compareAtPrice: 9500,
      costPrice: 4500,
      margin: '40% margin',
      stockCount: 8,
      stockType: 'low',
      stockLabel: '8 left',
      status: 'Active',
      img: '/src/assets/images/product_perfume_bottle_1792472406969.jpg',
      subtitle: 'Set of two rustic stoneware ceramics with speckled oatmeal matte reactive glaze.',
      brand: 'Atelier Terra Ceramics',
      classification: 'Handcrafted Tableware',
      rating: 4.8,
      reviewCount: 160,
      socialProofText: '980+ bought this item',
      barcode: '8901234567251',
      tags: ['#Ceramics', '#Stoneware', '#RusticLiving', '#CoffeeMug'],
      collections: ['Artisan Tableware', 'Morning Rituals'],
    },
    {
      id: 'p5',
      name: 'Bamboo Whisk (Chasen) Artisanal',
      sku: 'BW-100',
      salesVolume: '1.12M total sales',
      category: 'Groceries & Pantry',
      price: 'LKR 4,200',
      rawPrice: 4200,
      compareAtPrice: 5500,
      costPrice: 1596,
      margin: '62% margin',
      stockCount: 7,
      stockType: 'low',
      stockLabel: '7 left',
      status: 'Active',
      img: '/src/assets/images/product_matcha_jar_1792472407247.jpg',
      subtitle: 'Traditional 100-prong golden bamboo whisk hand-carved in Takayama.',
      brand: 'Komorebi Tea Guild',
      classification: 'Tea Utensils',
      rating: 4.9,
      reviewCount: 310,
      socialProofText: '1,840+ bought this item',
      barcode: '8901234567100',
      tags: ['#Chasen', '#BambooWhisk', '#MatchaUtensil', '#Handmade'],
      collections: ['Tea Ceremony Essentials'],
    },
    {
      id: 'p6',
      name: 'Thermal Flask Matte 1000ml (Edition 2)',
      sku: 'AET-OD-118-B',
      salesVolume: '2.50M total sales',
      category: 'Home & Living',
      price: 'LKR 8,500',
      rawPrice: 8500,
      compareAtPrice: 11000,
      costPrice: 5525,
      margin: '35% margin',
      stockCount: 0,
      stockType: 'out',
      stockLabel: '0 left',
      status: 'Inactive',
      img: '/src/assets/images/product_thermal_flask_1792472407419.jpg',
      subtitle: 'Double-walled vacuum insulated stainless steel water flask with matte finish.',
      brand: 'Aéthos Hydration Lab',
      classification: 'Drinkware & Insulated Vessels',
      rating: 4.6,
      reviewCount: 84,
      barcode: '8901234567119',
    },
    {
      id: 'p7',
      name: 'Ceremonial Uji Matcha 250g (Batch B)',
      sku: 'MP-CER-250-B',
      salesVolume: '2.98M total sales',
      category: 'Groceries & Pantry',
      price: 'LKR 14,200',
      rawPrice: 14200,
      compareAtPrice: 16500,
      costPrice: 7384,
      margin: '48% margin',
      stockCount: 3,
      stockType: 'low',
      stockLabel: '3 left',
      status: 'Active',
      img: '/src/assets/images/product_matcha_jar_1792472407247.jpg',
      subtitle: 'First harvest stone-ground ceremonial grade green tea from Kyoto Uji plantations.',
      brand: 'Komorebi Tea Guild',
      classification: 'Artisanal Teas & Superfoods',
      rating: 4.9,
      reviewCount: 230,
      barcode: '8901234567252',
    },
    {
      id: 'p8',
      name: 'Merino Wool Structured Overcoat (Charcoal)',
      sku: 'MW-OVC-88-C',
      salesVolume: '5.17M total sales',
      category: 'Fashion & Apparel',
      price: 'LKR 45,000',
      rawPrice: 45000,
      compareAtPrice: 58000,
      costPrice: 21600,
      margin: '52% margin',
      stockCount: 38,
      stockType: 'in',
      stockLabel: '38 units',
      status: 'Active',
      img: '/src/assets/images/product_wool_overcoat_1792472408307.jpg',
      subtitle: 'Tailored double-breasted overcoat crafted from heavy 100% Australian Merino wool.',
      brand: 'Aéthos Bespoke Studio',
      classification: 'Outerwear & Tailoring',
      rating: 4.7,
      reviewCount: 95,
      barcode: '8901234567089',
    },
    {
      id: 'p9',
      name: 'Hand-thrown Stoneware Mug Set (Earth Glaze)',
      sku: 'HM-250-OAT-E',
      salesVolume: '1.84M total sales',
      category: 'Home & Living',
      price: 'LKR 7,500',
      rawPrice: 7500,
      compareAtPrice: 9500,
      costPrice: 4500,
      margin: '40% margin',
      stockCount: 8,
      stockType: 'low',
      stockLabel: '8 left',
      status: 'Active',
      img: '/src/assets/images/product_perfume_bottle_1792472406969.jpg',
      subtitle: 'Set of two rustic stoneware ceramics with speckled oatmeal matte reactive glaze.',
      brand: 'Atelier Terra Ceramics',
      classification: 'Handcrafted Tableware',
      rating: 4.8,
      reviewCount: 160,
      barcode: '8901234567253',
    },
    {
      id: 'p10',
      name: 'Bamboo Whisk (Chasen) Artisanal (120-Prong)',
      sku: 'BW-120',
      salesVolume: '1.12M total sales',
      category: 'Groceries & Pantry',
      price: 'LKR 4,200',
      rawPrice: 4200,
      compareAtPrice: 5500,
      costPrice: 1596,
      margin: '62% margin',
      stockCount: 7,
      stockType: 'low',
      stockLabel: '7 left',
      status: 'Active',
      img: '/src/assets/images/product_matcha_jar_1792472407247.jpg',
      subtitle: 'Traditional 120-prong golden bamboo whisk hand-carved in Takayama.',
      brand: 'Komorebi Tea Guild',
      classification: 'Tea Utensils',
      rating: 4.9,
      reviewCount: 310,
      barcode: '8901234567101',
    },
  ]);

  // ------------------------------------------------------------------ search, filter and bulk-selection state
  // Search & filter states matching Products_53a648c0.png
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('All Categories');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState('All Statuses');
  // Rendered for layout parity but disabled below: no catalog row carries channel data, so there is no
  // field for a predicate to read. The value only ever holds its sentinel.
  const [selectedChannelFilter, setSelectedChannelFilter] = useState('All Channels');
  const [activeTab, setActiveTab] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock' | 'drafts'>('all');

  // Checkbox selection state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Delete modal state
  const [deletingProduct, setDeletingProduct] = useState<ProductItem | null>(null);

  // ------------------------------------------------------------------ derived rows: filter predicates
  // Pass everything except the stock pill. The pills count against this set, so the number on a pill is
  // exactly how many rows clicking it will show, whatever the search box and the two dropdowns hold.
  const baseRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      // Free-text OR match over name, SKU, category, barcode and tags - the placeholder advertises all five.
      if (
        q &&
        !(
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.barcode ?? '').toLowerCase().includes(q) ||
          (p.tags ?? []).some((t) => t.toLowerCase().includes(q))
        )
      ) {
        return false;
      }

      // The two dropdowns are equality narrowing: the sentinel option means "do not filter".
      if (selectedCategoryFilter !== 'All Categories' && p.category !== selectedCategoryFilter) return false;
      if (selectedStatusFilter !== 'All Statuses' && p.status !== selectedStatusFilter) return false;
      return true;
    });
  }, [products, searchQuery, selectedCategoryFilter, selectedStatusFilter]);

  // The four stock pills test the precomputed stockType bucket; Drafts alone reads status, and no seed row
  // is a Draft, so it only ever matches records the editors save in.
  const filteredProducts = useMemo(
    () =>
      baseRows.filter((p) => {
        if (activeTab === 'in_stock') return p.stockType === 'in';
        if (activeTab === 'low_stock') return p.stockType === 'low';
        if (activeTab === 'out_of_stock') return p.stockType === 'out';
        if (activeTab === 'drafts') return p.status === 'Draft';
        return true;
      }),
    [baseRows, activeTab]
  );

  // Rows stay in seed-array order: the footer labels a 'Highest Velocity' default sort but no comparator runs.

  // ------------------------------------------------------------------ KPI cards: every figure summed from the catalog
  // The four cards answer questions about the whole catalog, not the narrowed view, so they read `products`
  // while the pills above read `baseRows`. Both agree the moment no filter is applied.
  const catalogStats = useMemo(() => {
    const bucket = (type: ProductItem['stockType']) => products.filter((p) => p.stockType === type).length;

    // Stock at retail, plus the profit that same stock carries. Rows without a cost price contribute value
    // but no margin, so an editor-saved row can only ever pull the weighted average down, never past 100%.
    let value = 0;
    let profit = 0;
    products.forEach((p) => {
      const line = p.rawPrice * p.stockCount;
      value += line;
      profit += p.costPrice ? Math.max(0, p.rawPrice - p.costPrice) * p.stockCount : 0;
    });

    return {
      active: products.filter((p) => p.status === 'Active').length,
      rows: products.length,
      categories: new Set(products.map((p) => p.category)).size,
      low: bucket('low'),
      out: bucket('out'),
      outInactive: products.filter((p) => p.stockType === 'out' && p.status !== 'Active').length,
      drafts: products.filter((p) => p.status === 'Draft').length,
      value,
      margin: value > 0 ? (profit / value) * 100 : 0,
    };
  }, [products]);

  // ------------------------------------------------------------------ saved-item demand
  // The merchandising read of the wishlist, joined to the live catalog so every figure reflects the rows that
  // exist right now: delete a saved SKU and it drops out of this view too. buildDemand sums the same
  // WISHLIST_ENTRIES array the customer panel reads, so the two can never disagree about a SKU's save count.
  const demand = useMemo(
    () =>
      buildDemand(
        products.map((p) => ({ sku: p.sku, name: p.name, rawPrice: p.rawPrice, stockCount: p.stockCount, stockType: p.stockType }))
      ),
    [products]
  );

  // Pill labels read the same buckets as the predicate above, so a count can never disagree with its rows.
  const pillCount = (id: string) => {
    if (id === 'in_stock') return baseRows.filter((p) => p.stockType === 'in').length;
    if (id === 'low_stock') return baseRows.filter((p) => p.stockType === 'low').length;
    if (id === 'out_of_stock') return baseRows.filter((p) => p.stockType === 'out').length;
    if (id === 'drafts') return baseRows.filter((p) => p.status === 'Draft').length;
    return baseRows.length;
  };

  // ------------------------------------------------------------------ bulk selection and CSV export

  // Select all handler
  // Header flip: on only when selectedIds already mirrors the filtered set, so filtering away can
  // silently drop stale ids from the selection.
  const handleSelectAll = () => {
    const allOn = filteredProducts.length > 0 && selectedIds.length === filteredProducts.length;
    setSelectedIds(allOn ? [] : filteredProducts.map((p) => p.id));
  };

  // Flip one id in or out of the selection array used as a set.
  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  // Export CSV handler matching Products_53a648c0.png button
  // Serialises filteredProducts (what the operator sees), not the full catalogue.
  const handleExportCSV = () => {
    // Text columns are wrapped in quotes by hand, so embedded commas or quotes are not escaped.
    const headers = ['ID', 'Name', 'SKU', 'Category', 'Price (LKR)', 'Margin', 'Stock', 'Status'];
    const rows = filteredProducts.map((p) => [
      p.id,
      `"${p.name}"`,
      p.sku,
      `"${p.category}"`,
      p.rawPrice,
      `"${p.margin}"`,
      p.stockCount,
      p.status,
    ]);

    // Header row plus one line per product, packed into a data: URI rather than a Blob.
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');

    // A throwaway anchor element fires the download, then removes itself from the DOM.
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'Aethos_Products_Catalog.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast('Products catalog exported to CSV successfully.');
  };

  // ------------------------------------------------------------------ catalog mutations and editor handoff

  // Save from ProductEdit component
  // Shared target for both sub-views: an id already in the catalog replaces that row in place, an
  // unknown id (ProductAdd mints new ones) is prepended so it leads the un-sorted list.
  const handleSaveProduct = (updated: ProductItem) => {
    const exists = products.some((p) => p.id === updated.id);
    if (exists) {
      setProducts(products.map((p) => (p.id === updated.id ? updated : p)));
      showToast(`Product "${updated.name}" updated successfully.`);
    } else {
      setProducts([updated, ...products]);
      showToast(`Product "${updated.name}" added to catalog.`);
    }
    setViewMode('list');
    setSelectedProductForEdit(null);
  };

  // Delete product permanently
  // Hard delete with no archive path: the row and its checkbox id both disappear, and the toast is
  // built from the row captured before the filter, in case the id was already gone.
  const handleDeleteProduct = (id: string) => {
    const target = products.find((p) => p.id === id);
    setProducts(products.filter((p) => p.id !== id));
    setSelectedIds((prev) => prev.filter((i) => i !== id));
    setDeletingProduct(null);
    setViewMode('list');
    setSelectedProductForEdit(null);
    showToast(`Product "${target?.name || 'Item'}" removed from catalog.`);
  };

  // ------------------------------------------------------------------ add / edit sub-view routing
  // Each branch replaces the whole screen; both children call back into handleSaveProduct, so this
  // component's products state is the single catalog the list renders from.
  // If in Add mode, render ProductAdd (Add_b05cebeb.png)
  if (viewMode === 'add') {
    return (
      <ProductAdd
        onSave={handleSaveProduct}
        onCancel={() => {
          setViewMode('list');
          setSelectedProductForEdit(null);
        }}
        showToast={showToast}
      />
    );
  }

  // If in Edit mode, render ProductEdit (Edit_257de33b.png)
  if (viewMode === 'edit') {
    // products[0] is the fallback whenever the editor is opened without a picked row.
    return (
      <ProductEdit
        initialProduct={selectedProductForEdit || products[0]}
        onSave={handleSaveProduct}
        onCancel={() => {
          setViewMode('list');
          setSelectedProductForEdit(null);
        }}
        onDelete={handleDeleteProduct}
        showToast={showToast}
      />
    );
  }

  // Otherwise render Products List (Products_53a648c0.png)
  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-150">
      {/* ------------------------------------------------------------------ list screen: header, KPI cards, filter bar, table, dialogs */}
      {/* Top Header matching Products_53a648c0.png */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Products
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Manage catalog items, pricing, inventory stock, and channel availability across Aéthos stores.
          </p>
        </div>

        {/* Add New Product switches viewMode rather than opening the quick-add dialog below */}
        {/* Action Buttons: Add New Product & Export CSV */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('add')}
            className="px-4 py-2 bg-[#094777] hover:bg-[#07385e] text-white rounded-xl text-xs font-semibold flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Add New Product</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            className="px-4 py-2 bg-white border border-slate-200/90 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-2xs transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* ------------------------------------------------------------------ KPI cards: layout from the mock, figures summed from products */}
      {/* 4 Top KPI Cards matching Products_53a648c0.png */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: TOTAL ACTIVE PRODUCTS */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Total Active Products
          </span>
          <div className="my-2.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {catalogStats.active}
            </span>
          </div>
          {/* No growth delta: the mock's '↑ +12.4%' had no prior period to compare against. */}
          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span>
              {catalogStats.categories} {catalogStats.categories === 1 ? 'category' : 'categories'} · {catalogStats.rows} catalog rows
            </span>
          </div>
        </div>

        {/* Card 2: LOW STOCK ALERT */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Low Stock Alert
          </span>
          <div className="my-2.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {catalogStats.low} Items
            </span>
          </div>
          {/* The band the bucket actually encodes: the editors write low for 1-10 units, out for zero. */}
          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
            <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
            <span>Threshold ≤ 10 units in stock</span>
          </div>
        </div>

        {/* Card 3: OUT OF STOCK */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Out of Stock
          </span>
          <div className="my-2.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {catalogStats.out} Items
            </span>
          </div>
          {/* Restock is another system's job and this mock queues nothing, so the card reports what the rows
              say instead: how many of the empty SKUs are still listed for sale. */}
          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
            <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
            <span>
              {catalogStats.outInactive} of {catalogStats.out} already listed Inactive
            </span>
          </div>
        </div>

        {/* Card 4: CATALOG VALUATION */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Catalog Valuation
          </span>
          <div className="my-2.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {compactLkr(catalogStats.value)}
            </span>
          </div>
          {/* Stock at retail, weighted by the cost price each row carries - not a flat average of the margins. */}
          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span>Weighted avg margin {catalogStats.margin.toFixed(1)}%</span>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------------ filter bar: search, selects, bulk actions, stock pills */}
      {/* Filter and Search Bar Card matching Products_53a648c0.png */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Debounce-free: every keystroke re-runs the predicate through filteredProducts */}
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search product by title, SKU, barcode, or tag..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-9 py-2 text-xs rounded-xl border border-slate-200/90 bg-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777] transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-slate-400 hover:text-slate-600 absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Category and Status feed the predicate directly; Channels is decoration until rows carry channels */}
          {/* Select Category */}
          <div className="relative shrink-0">
            <select
              value={selectedCategoryFilter}
              onChange={(e) => setSelectedCategoryFilter(e.target.value)}
              className="appearance-none bg-white border border-slate-200/90 rounded-xl px-3.5 py-2 pr-8 text-xs font-medium text-slate-700 hover:border-slate-300 focus:outline-none cursor-pointer"
            >
              <option>All Categories</option>
              <option>Home & Living</option>
              <option>Groceries & Pantry</option>
              <option>Fashion & Apparel</option>
              <option>Electronics & Wearables</option>
              <option>Beauty & Fragrance</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Select Status */}
          <div className="relative shrink-0">
            <select
              value={selectedStatusFilter}
              onChange={(e) => setSelectedStatusFilter(e.target.value)}
              className="appearance-none bg-white border border-slate-200/90 rounded-xl px-3.5 py-2 pr-8 text-xs font-medium text-slate-700 hover:border-slate-300 focus:outline-none cursor-pointer"
            >
              <option>All Statuses</option>
              <option>Active</option>
              <option>Inactive</option>
              <option>Draft</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Select Channels */}
          {/* Disabled rather than removed: catalog rows have no channel field to filter on, so this control
              could only ever look busy while doing nothing. The hint tells the operator which is true. */}
          <div className="relative shrink-0">
            <select
              value={selectedChannelFilter}
              onChange={(e) => setSelectedChannelFilter(e.target.value)}
              disabled
              title="No channel data is stored on catalog rows yet, so there is nothing to filter by."
              className="appearance-none bg-slate-50 border border-slate-200/90 rounded-xl px-3.5 py-2 pr-8 text-xs font-medium text-slate-400 focus:outline-none cursor-not-allowed"
            >
              <option>All Channels</option>
              <option>Direct Storefront</option>
              <option>Mobile App</option>
              <option>Wholesale & B2B</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Counter-only affordance: it toasts how many rows are ticked, no bulk mutation follows */}
          {/* Bulk Actions Button */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                if (selectedIds.length === 0) {
                  showToast('Please select products using checkboxes first.');
                } else {
                  showToast(`Selected ${selectedIds.length} items for bulk processing.`);
                }
              }}
              className="bg-white border border-slate-200/90 hover:bg-slate-50 text-slate-700 rounded-xl px-3.5 py-2 text-xs font-semibold flex items-center gap-2 cursor-pointer shadow-2xs"
            >
              <span>Bulk Actions ({selectedIds.length})</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>
        </div>

        {/* Bottom filter pills row matching Products_53a648c0.png */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Each label counts the rows its own predicate would keep, over the search-and-dropdown set. */}
            {[
              { id: 'all', label: 'All' },
              { id: 'in_stock', label: 'In Stock' },
              { id: 'low_stock', label: 'Low Stock' },
              { id: 'out_of_stock', label: 'Out of Stock' },
              { id: 'drafts', label: 'Drafts' },
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#094777] text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  {`${tab.label} (${pillCount(tab.id)})`}
                </button>
              );
            })}
          </div>

          {/* Rows arrive in catalog order - ProductAdd prepends, the seed block keeps its written order - so the
              label states that instead of the mock's 'Highest Velocity', which no comparator ever produced. */}
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
            <span>
              Showing default sort: <strong className="font-semibold text-slate-700">Catalog order</strong>
            </span>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------------ table: whole filtered set, no pagination */}
      {/* Products Table Card matching Products_53a648c0.png */}
      <div className={T.card}>
        <div className={T.scroll}>
          <table className={`${T.table} min-w-[900px]`}>
            <thead className={T.thead}>
              <tr className={T.headRow}>
                <th className={T.thLead}>
                  {/* ticked when the selection mirrors the filtered rows one-for-one */}
                  <CheckRow
                    on={filteredProducts.length > 0 && selectedIds.length === filteredProducts.length}
                    onClick={handleSelectAll}
                    title="Select all filtered products"
                  />
                </th>
                <th className={T.th}>Product Details</th>
                <th className={T.th}>Category</th>
                <th className={T.th}>Retail Price</th>
                <th className={T.th}>Stock Status</th>
                <th className={T.th}>Status</th>
                <th className={T.thTrail}>Actions</th>
              </tr>
            </thead>
            {/* ------------------------------------------------------------------ rows: empty state or one tr per filtered product */}
            <tbody className={T.tbody}>
              {filteredProducts.length === 0 ? (
                <EmptyRow
                  colSpan={7}
                  title="No products found matching filters."
                  hint="Try a different category, status or clear the search."
                  onReset={() => {
                    // 'Reset all filters' has to clear the stock pill too, or the widest view still hides rows.
                    setSearchQuery('');
                    setSelectedCategoryFilter('All Categories');
                    setSelectedStatusFilter('All Statuses');
                    setSelectedChannelFilter('All Channels');
                    setActiveTab('all');
                  }}
                />
              ) : (
                filteredProducts.map((p) => {
                  // The seed id (or p-<timestamp> for quick-created rows) doubles as the React key.
                  const isChecked = selectedIds.includes(p.id);

                  // Category badge styling
                  // Home & Living is the implicit default, so Beauty & Fragrance also renders amber.
                  let catBadgeClass = 'bg-amber-50 text-amber-800 border-amber-200/60';
                  if (p.category === 'Groceries & Pantry') {
                    catBadgeClass = 'bg-emerald-50 text-emerald-800 border-emerald-200/60';
                  } else if (p.category === 'Fashion & Apparel') {
                    catBadgeClass = 'bg-purple-50 text-purple-800 border-purple-200/60';
                  } else if (p.category === 'Electronics & Wearables') {
                    catBadgeClass = 'bg-blue-50 text-blue-800 border-blue-200/60';
                  }

                  return (
                    <tr key={p.id} className={`${T.row} ${isChecked ? T.rowOn : ''}`}>
                      {/* Checkbox */}
                      <td className={T.tdLead}>
                        <CheckRow on={isChecked} onClick={() => handleToggleSelect(p.id)} title={isChecked ? 'Deselect product' : 'Select product'} />
                      </td>

                      {/* The title button is a second way into the editor, identical to the pencil action */}
                      {/* Product Details (Image, Title, SKU, Sales) */}
                      <td className={T.td}>
                        <div className="flex items-center gap-3">
                          <img
                            src={p.img}
                            alt={p.name}
                            onError={(e) => {
                              // Rows reference /src/assets paths; when one misses, retry on the remote tote photo.
                              // Fallback image
                              (e.target as HTMLImageElement).src =
                                'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=120&q=80';
                            }}
                            className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0 bg-slate-100"
                          />
                          <div>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedProductForEdit(p);
                                setViewMode('edit');
                              }}
                              className="font-bold text-slate-900 hover:text-[#094777] text-left transition-colors cursor-pointer text-xs"
                            >
                              {p.name}
                            </button>
                            <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                              <span>SKU: {p.sku}</span>
                              <span className="mx-1">•</span>
                              <span>{p.salesVolume}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Category Badge */}
                      <td className={T.td}>
                        <span
                          className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-semibold border ${catBadgeClass}`}
                        >
                          {p.category}
                        </span>
                      </td>

                      {/* Retail Price & Margin */}
                      <td className={T.td}>
                        <div className="font-bold text-slate-900 text-xs">{p.price}</div>
                        <div className="text-[11px] font-semibold text-emerald-600 mt-0.5">
                          {p.margin}
                        </div>
                      </td>

                      {/* Stock Status with Progress Bar */}
                      <td className={T.td}>
                        {p.stockType === 'out' ? (
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200/60">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                              Out of Stock
                            </span>
                            <span className="text-[11px] text-slate-500 font-medium">0 left</span>
                          </div>
                        ) : p.stockType === 'low' ? (
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/60">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              Low Stock
                            </span>
                            <div className="w-12 h-1.5 bg-amber-100 rounded-full overflow-hidden">
                              <div
                                className="bg-amber-500 h-full rounded-full"
                                style={{ width: `${Math.min(100, (p.stockCount / 10) * 100)}%` }}
                              />
                            </div>
                            <span className="text-[11px] text-slate-600 font-medium">
                              {p.stockLabel}
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              In Stock
                            </span>
                            <div className="w-12 h-1.5 bg-emerald-100 rounded-full overflow-hidden">
                              <div
                                className="bg-emerald-500 h-full rounded-full"
                                style={{ width: '80%' }}
                              />
                            </div>
                            <span className="text-[11px] text-slate-600 font-medium">
                              {p.stockLabel}
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Status */}
                      <td className={T.td}>
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            p.status === 'Active' ? 'text-emerald-600' : 'text-slate-500'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              p.status === 'Active' ? 'bg-emerald-500' : 'bg-slate-400'
                            }`}
                          />
                          <span>{p.status}</span>
                        </span>
                      </td>

                      {/* Actions: Edit & Delete */}
                      <td className={T.tdTrail}>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProductForEdit(p);
                              setViewMode('edit');
                            }}
                            title="Edit Product"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#094777] hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingProduct(p)}
                            title="Delete Product"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ------------------------------------------------------------------ saved-item demand table: the merchandising read */}
      {/* A second table on the same screen, summed from the wishlist entries the customer account panel reads. Read-
          only by design: the console surfaces the demand signal, but the storefront owns the shopper's list, so no
          control here can add or remove a save. */}
      <div className={T.card}>
        <div className="px-4 sm:px-5 pt-4 sm:pt-5 pb-3 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Heart className="w-4 h-4 text-rose-500" /> Saved-Item Demand
            </h3>
            <p className="text-[11px] text-slate-500 mt-1 max-w-xl leading-snug">
              What shoppers have asked to keep, per SKU. A saved-but-out SKU is a restock priority; a heavily-saved SKU
              now priced above what its savers saw is a price-drop candidate.
            </p>
          </div>
          {/* Headline figures, each counted straight off the entries so the tiles and the table agree. */}
          {demand && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
                <strong className="font-extrabold text-slate-800">{demand.totals.activeSaves}</strong> live saves
              </span>
              <span className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200/60 rounded-lg px-2.5 py-1">
                <strong className="font-extrabold">{demand.totals.restock}</strong> restock priorit{demand.totals.restock === 1 ? 'y' : 'ies'}
              </span>
              <span className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200/60 rounded-lg px-2.5 py-1">
                <strong className="font-extrabold">{demand.totals.priceDrop}</strong> price-drop candidate{demand.totals.priceDrop === 1 ? '' : 's'}
              </span>
            </div>
          )}
        </div>

        <div className={T.scroll}>
          <table className={`${T.table} min-w-[860px]`}>
            <thead className={T.thead}>
              <tr className={T.headRow}>
                <th className={T.th}>Product / SKU</th>
                <th className={T.th}>Times Saved</th>
                <th className={T.th}>Stock Now</th>
                <th className={T.th}>Price When Saved → Now</th>
                <th className={T.th}>Last Save</th>
                <th className={T.thTrail}>Merchandising Call</th>
              </tr>
            </thead>
            <tbody className={T.tbody}>
              {!demand ? (
                <EmptyRow
                  colSpan={6}
                  title="No saved-item demand yet."
                  hint="Nothing in the wishlist resolves to a SKU the catalog still carries."
                />
              ) : (
                demand.rows.map((r) => {
                  // The stock pill and the merchandising call both come from the derived row, never from a stored flag.
                  const stock = STOCK_CHIP[r.stockType];
                  const call = CALL_CHIP[r.call];
                  return (
                    <tr key={r.sku} className={T.row}>
                      <td className={T.td}>
                        <div className="font-bold text-slate-900 text-xs">{r.name}</div>
                        <div className="text-[11px] text-slate-500 font-medium mt-0.5">SKU: {r.sku}</div>
                      </td>

                      {/* times saved is every save this SKU ever carried; the split names where each one landed */}
                      <td className={T.td}>
                        <div className="font-extrabold text-slate-900 text-xs">
                          {r.timesSaved} save{r.timesSaved === 1 ? '' : 's'}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {r.activeSaved} held · {r.converted} bought · {r.dropped} dropped
                        </div>
                      </td>

                      <td className={T.td}>
                        <div className="flex items-center gap-2">
                          <Chip chip={stock.chip} dot={stock.dot}>
                            {stock.label}
                          </Chip>
                          <span className="text-[11px] text-slate-500">{r.stockCount} left</span>
                        </div>
                      </td>

                      {/* "price when saved" is the median of the prices the savers saw, compared to the live price */}
                      <td className={T.td}>
                        {r.savedPrice === null ? (
                          <span className="text-[11px] text-slate-400">No priced saves</span>
                        ) : (
                          <div>
                            <div className="text-xs font-semibold text-slate-700">{lkr(r.savedPrice)}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">→ {lkr(r.currentPrice)}</div>
                          </div>
                        )}
                        {r.call === 'price-drop' && (
                          <div className="text-[10px] font-semibold text-amber-600 mt-1">+{lkr(r.priceGap)} above savers</div>
                        )}
                      </td>

                      <td className={T.td}>
                        <span className="text-xs text-slate-600 whitespace-nowrap">{savedOn(r.lastSavedAt)}</span>
                      </td>

                      <td className={T.tdTrail}>
                        <Chip chip={call.chip} dot={call.dot}>
                          {DEMAND_CALL_LABEL[r.call]}
                        </Chip>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* "N of M" caption counts against the array: resolved SKUs over live catalog rows, off the total entries. */}
        <div className={T.foot}>
          <span className={T.footText}>
            {demand
              ? `${demand.totals.skusWithDemand} of ${demand.totals.catalogSkus} catalog SKUs carry saved demand · derived from ${demand.totals.saves} wishlist entries`
              : 'No wishlist entries resolve to a catalog SKU.'}
          </span>
          <span className="text-[10px] text-slate-400">Read-only · the storefront owns the shopper's list</span>
        </div>
      </div>

      {/* ================= MODAL: DELETE CONFIRMATION ================= */}
      {deletingProduct && (
        <Modal
          title="Delete Catalog Item?"
          sub={`SKU ${deletingProduct.sku} · this console has no archive, so the row is gone for good.`}
          onClose={() => setDeletingProduct(null)}
          width="max-w-md"
        >
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3.5 flex items-start gap-3">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <p className="text-[11px] text-rose-800 leading-relaxed">
              Removing <strong className="font-semibold">"{deletingProduct.name}"</strong> drops it from this catalog: the
              table, the stock pills and every KPI figure above all sum from the rows that remain.
            </p>
          </div>
          <ModalFoot note="Orders already placed against this SKU are untouched.">
            <CancelButton onClick={() => setDeletingProduct(null)} />
            <button
              type="button"
              onClick={() => handleDeleteProduct(deletingProduct.id)}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-xs shadow-xs cursor-pointer transition-colors"
            >
              Delete Product
            </button>
          </ModalFoot>
        </Modal>
      )}
    </div>
  );
}
