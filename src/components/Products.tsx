// Products catalogue screen of the Aethos admin console, rendered by the Dashboard shell
// (activeNav === 'Products'): a filterable table with KPI cards, bulk checkboxes and a CSV export,
// seeded from a hard-coded array in local state (no backend). 'Add New Product' and the row pencil
// swap in the ProductAdd / ProductEdit sub-views, whose saved record returns via handleSaveProduct.
import React, { useState, useMemo } from 'react';
import ProductEdit, { ProductItem } from './ProductEdit';
import ProductAdd from './ProductAdd';
import { CheckRow, EmptyRow, Modal, T } from './ui';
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
} from 'lucide-react';

// ------------------------------------------------------------------ screen props, view mode and seed catalogue

// Props from the Dashboard shell: onBackToDashboard is accepted but never called here, because the
// list view is this component's own root state rather than a child screen.
interface ProductsProps {
  onBackToDashboard: () => void;
  showToast: (msg: string) => void;
}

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
  // Channel selector is rendered in the filter bar but no filter predicate below ever reads it.
  const [selectedChannelFilter, setSelectedChannelFilter] = useState('All Channels');
  const [activeTab, setActiveTab] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock' | 'drafts'>('all');

  // Checkbox selection state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Delete modal state
  const [deletingProduct, setDeletingProduct] = useState<ProductItem | null>(null);

  // Add Product modal state
  // Quick-add path is unreachable today: nothing calls setAddProductModalOpen(true), so the header
  // button routes to the ProductAdd sub-view and this form + handleCreateProduct sit unused.
  const [addProductModalOpen, setAddProductModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSku, setNewSku] = useState('');
  const [newCategory, setNewCategory] = useState<'Home & Living' | 'Groceries & Pantry' | 'Fashion & Apparel' | 'Electronics & Wearables' | 'Beauty & Fragrance'>('Home & Living');
  const [newPrice, setNewPrice] = useState('12500');
  const [newStock, setNewStock] = useState('25');
  const [newStatus, setNewStatus] = useState<'Active' | 'Inactive' | 'Draft'>('Active');

  // ------------------------------------------------------------------ derived rows: filter predicates
  // Filter products based on search, category, status, and tab
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      // Search filter
      // Free-text OR match over name, SKU, category and tags; the input advertises barcode but the
      // predicate never reads p.barcode. Comparison is case-insensitive on both sides.
      const matchesSearch =
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.tags && p.tags.some((t) => t.toLowerCase().includes(searchQuery.toLowerCase())));

      if (!matchesSearch) return false;

      // Category filter
      // The three dropdowns are equality narrowing: the sentinel option means "do not filter".
      if (selectedCategoryFilter !== 'All Categories' && p.category !== selectedCategoryFilter) {
        return false;
      }

      // Status filter
      if (selectedStatusFilter !== 'All Statuses' && p.status !== selectedStatusFilter) {
        return false;
      }

      // Tab filter
      // The stock pills test the precomputed stockType bucket, while the Drafts pill alone reads
      // status - no seed row is a Draft, so it only matches records saved in by the editors.
      if (activeTab === 'in_stock' && p.stockType !== 'in') return false;
      if (activeTab === 'low_stock' && p.stockType !== 'low') return false;
      if (activeTab === 'out_of_stock' && p.stockType !== 'out') return false;
      if (activeTab === 'drafts' && p.status !== 'Draft') return false;

      return true;
    });
  }, [products, searchQuery, selectedCategoryFilter, selectedStatusFilter, activeTab]);

  // Rows stay in seed-array order: the footer labels a 'Highest Velocity' default sort but no comparator runs.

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

  // Handle Add Product submit
  // Backs the unreachable quick-add modal; the visible flow is ProductAdd saving through
  // handleSaveProduct instead.
  const handleCreateProduct = (openInEditor: boolean = false) => {
    if (!newTitle.trim()) {
      showToast('Please enter a product title.');
      return;
    }

    // Empty or non-numeric price falls back to the flask's 8,500; stock defaults to 0.
    const priceNum = parseFloat(newPrice) || 8500;
    const stockNum = parseInt(newStock, 10) || 0;

    // Same buckets the row badge uses: 0 units = out, 1-10 = low, above that = in.
    let stockType: 'out' | 'low' | 'in' = 'in';
    let stockLabel = `${stockNum} units`;
    if (stockNum === 0) {
      stockType = 'out';
      stockLabel = '0 left';
    } else if (stockNum <= 10) {
      stockType = 'low';
      stockLabel = `${stockNum} left`;
    }

    // Synthetic catalog record: the id is a millisecond timestamp, the SKU and barcode fall back to
    // random digits, compare-at price is +20% and cost price 50% of retail, while the margin text
    // stays a fixed '50% margin' string no matter what those two numbers work out to.
    const created: ProductItem = {
      id: `p-${Date.now()}`,
      name: newTitle.trim(),
      sku: newSku.trim() || `AET-${Math.floor(100 + Math.random() * 899)}`,
      salesVolume: 'New product',
      category: newCategory,
      price: `LKR ${priceNum.toLocaleString()}`,
      rawPrice: priceNum,
      compareAtPrice: Math.round(priceNum * 1.2),
      costPrice: Math.round(priceNum * 0.5),
      margin: '50% margin',
      stockCount: stockNum,
      stockType,
      stockLabel,
      status: newStatus,
      img: '/src/assets/images/product_thermal_flask_1792472407419.jpg',
      subtitle: `${newTitle.trim()} premium catalog release.`,
      brand: 'Aéthos Catalog',
      classification: newCategory,
      rating: 5.0,
      reviewCount: 1,
      barcode: `890123${Math.floor(1000000 + Math.random() * 8999999)}`,
    };

    // Prepends so the fresh row is visible on the first screen without any sorting.
    setProducts([created, ...products]);
    setAddProductModalOpen(false);
    setNewTitle('');
    setNewSku('');

    // 'Create & Open Editor' chains straight into ProductEdit with the new row staged for it.
    if (openInEditor) {
      setSelectedProductForEdit(created);
      setViewMode('edit');
      showToast(`Product "${created.name}" created. Opening in Product Editor.`);
    } else {
      showToast(`Product "${created.name}" added to catalog.`);
    }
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

      {/* ------------------------------------------------------------------ KPI cards: fixed copy from the mock design */}
      {/* Nothing here is derived from products or filteredProducts - the four figures are literal text. */}
      {/* 4 Top KPI Cards matching Products_53a648c0.png */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: TOTAL ACTIVE PRODUCTS */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Total Active Products
          </span>
          <div className="my-2.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              1,420
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-600">
            <span>↑ +12.4%</span>
            <span className="text-slate-500">Across 12 global categories</span>
          </div>
        </div>

        {/* Card 2: LOW STOCK ALERT */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Low Stock Alert
          </span>
          <div className="my-2.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              211 Items
            </span>
          </div>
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
              158 Items
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
            <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
            <span>Suppliers contacted for restocking</span>
          </div>
        </div>

        {/* Card 4: CATALOG VALUATION */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Catalog Valuation
          </span>
          <div className="my-2.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              LKR 48.6M
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span>Weighted avg margin 38.6%</span>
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

          {/* Category / Status feed the predicate directly; the Channels value is stored but unread */}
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
          <div className="relative shrink-0">
            <select
              value={selectedChannelFilter}
              onChange={(e) => setSelectedChannelFilter(e.target.value)}
              className="appearance-none bg-white border border-slate-200/90 rounded-xl px-3.5 py-2 pr-8 text-xs font-medium text-slate-700 hover:border-slate-300 focus:outline-none cursor-pointer"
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
            {/* Labels ship with the design's fixed counts; a click only rewrites activeTab, never the rows */}
            {[
              { id: 'all', label: 'All (1,420)' },
              { id: 'in_stock', label: 'In Stock (1,403)' },
              { id: 'low_stock', label: 'Low Stock (14)' },
              { id: 'out_of_stock', label: 'Out of Stock (3)' },
              { id: 'drafts', label: 'Drafts (8)' },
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
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Presentational only: no comparator runs, so 'Highest Velocity' is just label text */}
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
            <span>
              Showing default sort: <strong className="font-semibold text-slate-700">Highest Velocity</strong>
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
                    // Reset returns every selector to its sentinel, including the channel one that never filters.
                    setSearchQuery('');
                    setSelectedCategoryFilter('All Categories');
                    setSelectedStatusFilter('All Statuses');
                    setSelectedChannelFilter('All Channels');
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

      {/* ================= MODAL: ADD PRODUCT ================= */}
      {addProductModalOpen && (
        <Modal
          title="Add New Product"
          sub="Enter basic catalog information. You can also open the full product studio editor to customize variants, imagery, and promotions."
          onClose={() => setAddProductModalOpen(false)}
          width="max-w-lg"
        >
            <div className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Product Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Kyoto Artisan Ceramic Teapot"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    SKU Code
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. AET-POT-01"
                    value={newSku}
                    onChange={(e) => setNewSku(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 bg-white cursor-pointer"
                  >
                    <option>Home & Living</option>
                    <option>Groceries & Pantry</option>
                    <option>Fashion & Apparel</option>
                    <option>Electronics & Wearables</option>
                    <option>Beauty & Fragrance</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Retail Price (LKR)
                  </label>
                  <input
                    type="number"
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Initial Stock Units
                  </label>
                  <input
                    type="number"
                    value={newStock}
                    onChange={(e) => setNewStock(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Catalog Status
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Active', 'Inactive', 'Draft'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setNewStatus(st)}
                      className={`py-2 rounded-xl font-semibold text-center transition-colors cursor-pointer text-xs ${
                        newStatus === st
                          ? 'bg-[#094777] text-white shadow-xs'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => setAddProductModalOpen(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCreateProduct(true)}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-semibold cursor-pointer transition-colors"
                  >
                    Create & Open Editor
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCreateProduct(false)}
                    className="px-4 py-2 bg-[#094777] text-white rounded-xl font-bold hover:bg-[#07385e] shadow-xs cursor-pointer transition-colors"
                  >
                    Create Product
                  </button>
                </div>
              </div>
            </div>
        </Modal>
      )}

      {/* ================= MODAL: DELETE CONFIRMATION ================= */}
      {deletingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-[2px] animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 relative max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto animate-in zoom-in-95 duration-150">
            <button
              onClick={() => setDeletingProduct(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  Delete Catalog Item?
                </h3>
                <p className="text-xs text-slate-400">SKU: {deletingProduct.sku}</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed mt-3">
              Are you sure you want to remove{' '}
              <strong className="text-slate-900 font-semibold">
                "{deletingProduct.name}"
              </strong>{' '}
              from the active catalog? This will unpublish the SKU from all storefront channels.
            </p>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingProduct(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl font-medium text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteProduct(deletingProduct.id)}
                className="px-5 py-2 bg-[#ba1a1a] hover:bg-[#991515] text-white rounded-xl font-semibold text-xs shadow-xs cursor-pointer"
              >
                Delete Product
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
