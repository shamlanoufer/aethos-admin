// Edit product screen - rendered by the Products list when a row's edit action opens it, which passes that
// row as initialProduct plus onSave/onCancel/onDelete/showToast callbacks. Every field is local useState
// seeded from initialProduct, falling back to the demo "Aura" tote when there is none, so this same editor
// doubles as a create flow. Saving composes one ProductItem and hands it up through onSave; nothing is persisted.
import React, { useState } from 'react';
import {
  ArrowLeft,
  UploadCloud,
  FileSpreadsheet,
  Check,
  X,
  RefreshCw,
  TrendingUp,
  Store,
  Building,
  Plus,
  Trash2,
  Bookmark,
  ShoppingCart,
  Star,
  Info,
  ImageIcon,
  SlidersHorizontal,
  ExternalLink,
  ChevronDown,
  Layers,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import { EmptyRow, Switch, T } from './ui';
import { useCrumbs } from './Crumbs';

// ------------------------------------------------------------------ saved row shape
/** The catalog row this screen composes and hands to onSave; ProductAdd imports it for its own create flow. */
export interface ProductItem {
  id: string;
  name: string;
  sku: string;
  salesVolume: string;
  category: 'Home & Living' | 'Groceries & Pantry' | 'Fashion & Apparel' | 'Electronics & Wearables' | 'Beauty & Fragrance';
  price: string;
  rawPrice: number;
  compareAtPrice?: number;
  costPrice?: number;
  margin: string;
  stockCount: number;
  stockType: 'out' | 'low' | 'in';
  stockLabel: string;
  status: 'Active' | 'Inactive' | 'Draft';
  img: string;
  subtitle?: string;
  description?: string;
  brand?: string;
  classification?: string;
  rating?: number;
  reviewCount?: number;
  socialProofText?: string;
  barcode?: string;
  tags?: string[];
  collections?: string[];
}

// ------------------------------------------------------------------ screen props
/** Edit-vs-create is driven purely by initialProduct: null/undefined opens the form on demo seed values. */
interface ProductEditProps {
  initialProduct?: ProductItem | null;
  onSave: (product: ProductItem) => void;
  onCancel: () => void;
  onDelete?: (id: string) => void;
  showToast: (msg: string) => void;
}

// ------------------------------------------------------------------ search listing budgets
// the two caps are what Google's own listing UI displays, so the counters measure against them
const META_TITLE_MAX = 60;
const META_DESC_MAX = 155;
// storefront host and /product/:slug route taken from the banner deep-link table, so the path the panel prints is the real one
const STOREFRONT_HOST = 'aethos.lk';

/** Slug the storefront router accepts: lowercase letters, digits and hyphens, no leading or trailing hyphen. */
const slugify = (raw: string) =>
  raw.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export default function ProductEdit({
  initialProduct,
  onSave,
  onCancel,
  onDelete,
  showToast,
}: ProductEditProps) {
  // ------------------------------------------------------------------ edit vs create mode
  // Is editing existing or creating new
  // isEditing is computed here but never read below; seeding and the save path branch on initialProduct?. directly.
  const isEditing = Boolean(initialProduct);

  // ------------------------------------------------------------------ form state
  // Form states
  // each text field seeds from initialProduct when present, else a fixed demo "Aura" value, so edit and create
  // share one set of hooks and even an empty create flow renders a fully populated preview.
  const [productTitle, setProductTitle] = useState(
    initialProduct?.name || 'Aura Minimalist Calfskin Tote'
  );
  const [refCode, setRefCode] = useState(initialProduct?.sku || 'AET-HB-20');
  const [autoBarcode, setAutoBarcode] = useState(true);
  const [subtitle, setSubtitle] = useState(
    initialProduct?.subtitle ||
      'Handcrafted architectural tote bag crafted from full-grain Italian calfskin with micro-suede lining.'
  );
  const [fullDescription, setFullDescription] = useState(
    initialProduct?.description ||
      'Meticulously constructed from full-grain vegetable-tanned Tuscan calfskin leather, the Aura Minimalist Tote combines clean architectural lines with daily functionality. Features hand-painted edge burnishing, custom brushed gold brass hardware, interior zippered slip pockets, and a magnetic tab closure.'
  );

  // ------------------------------------------------------------------ ratings & social proof
  // Ratings & Social proof
  // the two enabled switches only disable their inputs; score, count and badge text are saved regardless.
  const [ratingsEnabled, setRatingsEnabled] = useState(true);
  const [starScore, setStarScore] = useState(initialProduct?.rating?.toString() || '4.8');
  const [verifiedReviews, setVerifiedReviews] = useState(
    initialProduct?.reviewCount?.toString() || '128'
  );
  const [socialProofEnabled, setSocialProofEnabled] = useState(true);
  const [socialProofBadge, setSocialProofBadge] = useState(
    initialProduct?.socialProofText || '1,256+ bought this item'
  );

  // ------------------------------------------------------------------ brand & classification
  // Brand / classification
  const [brand, setBrand] = useState(initialProduct?.brand || 'Aéthos Atelier Leathercraft');
  const [classification, setClassification] = useState(
    initialProduct?.classification || 'Luxury Handbags & Fine Leather Goods'
  );

  // ------------------------------------------------------------------ media
  // Media
  // four Unsplash URLs are hard-seeded regardless of product; slot 0 is the hero the preview and save both read.
  const [images, setImages] = useState<string[]>([
    'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1591561954557-26941169b49e?auto=format&fit=crop&w=600&q=80',
  ]);

  // ------------------------------------------------------------------ pricing & margins
  // Pricing & margins
  // money is held as raw strings so the operator can type freely; parseFloat below turns them back into numbers.
  const [basePrice, setBasePrice] = useState(initialProduct?.rawPrice?.toString() || '85000');
  const [compareAtPrice, setCompareAtPrice] = useState(
    initialProduct?.compareAtPrice?.toString() || '98000'
  );
  const [costPrice, setCostPrice] = useState(
    initialProduct?.costPrice?.toString() || '36500'
  );
  const [chargeVat, setChargeVat] = useState(true);
  const [kokoEnabled, setKokoEnabled] = useState(true);
  const [mintPayEnabled, setMintPayEnabled] = useState(true);

  // ------------------------------------------------------------------ inventory
  // Inventory
  // skuCode mirrors initialProduct.sku but the saved row re-derives sku from refCode, so this field only feeds
  // the delete modal caption; barcode seeds from the row and is saved as-is (autoBarcode never gates it).
  const [skuCode, setSkuCode] = useState(initialProduct?.sku || 'AET-HB-042');
  const [barcode, setBarcode] = useState(initialProduct?.barcode || '8901234567895');
  const [trackInventory, setTrackInventory] = useState(true);
  const [lowStockThreshold, setLowStockThreshold] = useState('10');
  const [reorderThreshold, setReorderThreshold] = useState('10');
  const [backorderPolicy, setBackorderPolicy] = useState('Allow, but notify customer');

  // Multi-location units
  // the two fulfillment nodes are summed by hand; their table inputs feed directly into the saved stockCount.
  const [hubUnits, setHubUnits] = useState(56);
  const [depotUnits, setDepotUnits] = useState(28);
  const totalStock = hubUnits + depotUnits;

  // ------------------------------------------------------------------ discount generator
  // Discount generator
  // only discountPercent feeds the live savings maths; strategy, badge color, promo code and usage limit are
  // preview/decorative state and none of them reach the saved ProductItem.
  const [discountStrategy, setDiscountStrategy] = useState<'percentage' | 'fixed' | 'flash'>(
    'percentage'
  );
  const [discountPercent, setDiscountPercent] = useState('30');
  const [discountTag, setDiscountTag] = useState('-30% OFF');
  const [badgeColor, setBadgeColor] = useState('#0d9488'); // teal
  const [promoCode, setPromoCode] = useState('AETHOS-FLASH30');
  const [maxUsage, setMaxUsage] = useState('First 500 orders (Tier 1 Limited)');

  // ------------------------------------------------------------------ variants matrix
  // Variants Matrix
  // demo rows only; this table is local cosmetic state and is never written back into the saved ProductItem.
  const [variants, setVariants] = useState([
    {
      id: 'v1',
      name: 'Cognac Tan • Standard Medium',
      color: '#8b5a2b',
      sku: 'AET-HB-042-CGN-M',
      price: '85,000.00',
      stock: 32,
      status: 'In Stock',
      statusColor: 'emerald',
    },
    {
      id: 'v2',
      name: 'Noir Black • Standard Medium',
      color: '#1a1a1a',
      sku: 'AET-HB-042-BLK-M',
      price: '85,000.00',
      stock: 28,
      status: 'In Stock',
      statusColor: 'emerald',
    },
    {
      id: 'v3',
      name: 'Olive Green • Standard Medium',
      color: '#556b2f',
      sku: 'AET-HB-042-OLV-M',
      price: '85,000.00',
      stock: 18,
      status: 'Low',
      statusColor: 'amber',
    },
    {
      id: 'v4',
      name: 'Warm Cream • Grand Large',
      color: '#fdfbf7',
      border: true,
      sku: 'AET-HB-042-CRM-L',
      price: '95,000.00',
      stock: 6,
      status: 'In Stock',
      statusColor: 'emerald',
    },
  ]);

  // ------------------------------------------------------------------ live preview controls
  // Live preview controls
  // these five booleans only drive the mockup card; none are persisted onto the saved product.
  const [showNewBadge, setShowNewBadge] = useState(true);
  const [showSocialProofPill, setShowSocialProofPill] = useState(true);
  const [showDiscountTag, setShowDiscountTag] = useState(true);
  const [showBnplLogos, setShowBnplLogos] = useState(true);
  const [simulateOutOfStock, setSimulateOutOfStock] = useState(false);

  // ------------------------------------------------------------------ taxonomy
  // Taxonomy
  // categoryDivision is seeded from the item's category union; collections and tags seed from the row or house demo lists.
  const [categoryDivision, setCategoryDivision] = useState(
    initialProduct?.category || 'Fashion & Apparel'
  );
  const [collections, setCollections] = useState<string[]>(
    initialProduct?.collections || ['Spring 2025 Luxury', 'Signature Totes', 'Italian Leather']
  );
  const [tags, setTags] = useState<string[]>(
    initialProduct?.tags || [
      '#Leather',
      '#Handbag',
      '#ToteBag',
      '#Calfskin',
      '#Luxury',
      '#ItalianCraft',
    ]
  );
  const [newTagInput, setNewTagInput] = useState('');
  const [showAddTag, setShowAddTag] = useState(false);
  const [newCollectionInput, setNewCollectionInput] = useState('');
  const [showAddCollection, setShowAddCollection] = useState(false);

  // ------------------------------------------------------------------ search engine listing fields
  // SEO fields; none of them reach the saved ProductItem row, because the catalog shape has no columns for them
  // the row has no stored meta title, so this opens blank and the snippet shows the fallback it documents
  const [seoMetaTitle, setSeoMetaTitle] = useState('');
  // the description tag seeds from the description this editor already shows, never from invented copy
  const [seoMetaDescription, setSeoMetaDescription] = useState(fullDescription);
  // the slug mirrors the product title until the operator types in this box, which hands ownership to it
  const [seoSlugManual, setSeoSlugManual] = useState('');
  const [seoSlugOwned, setSeoSlugOwned] = useState(false);
  // index + follow versus noindex; the row's own status decides whether this is editable (see seoIsLive below)
  const [seoIndexable, setSeoIndexable] = useState(true);
  // position into this product's own gallery, not a separate asset list
  const [seoShareImage, setSeoShareImage] = useState(0);

  // Danger zone modal
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  // ------------------------------------------------------------------ derived margin maths
  // Calculated values
  // parseFloat falls back to 0 here (not to a seed), so a cleared price collapses everything to zero.
  const retailNum = parseFloat(basePrice) || 0;
  const costNum = parseFloat(costPrice) || 0;
  const compareNum = parseFloat(compareAtPrice) || 0;
  // net profit is floored at 0, so an item costed above its retail never reports a loss
  const netProfit = Math.max(0, retailNum - costNum);
  // margin is profit over retail, guarded against divide-by-zero; toFixed(1) formats it for display only
  const profitMarginPercent = retailNum > 0 ? ((netProfit / retailNum) * 100).toFixed(1) : '0.0';
  // one third of the retail price drives the "3 payments of" copy in both BNPL tiles
  const bnplMonthly = Math.round(retailNum / 3);

  // ------------------------------------------------------------------ discount maths
  // Discount calculations
  // savings and the discounted price key off the base retail price, not the compare-at figure.
  const discountVal = parseFloat(discountPercent) || 0;
  const savingsAmount = (retailNum * (discountVal / 100));
  const discountedSellingPrice = retailNum - savingsAmount;

  // ------------------------------------------------------------------ derived seo values
  // every number and string below is measured off what the operator actually typed, so nothing can drift from the fields
  const derivedSeoSlug = slugify(productTitle);
  // owned means the manual text wins; otherwise the slug keeps tracking the title keystroke by keystroke
  const seoSlug = seoSlugOwned ? seoSlugManual : derivedSeoSlug;
  // the first broken rule wins, so the message always names the real problem with this string
  const slugProblem =
    seoSlug === ''
      ? seoSlugOwned
        ? 'Empty — this box is owned by hand, so it no longer follows the product title.'
        : 'Nothing to route yet — the auto slug mirrors the product title, which has no text.'
      : /\s/.test(seoSlug)
      ? 'Spaces are not allowed — join the words with single hyphens.'
      : seoSlug !== seoSlug.toLowerCase()
      ? 'Lowercase only — a capital letter would be a second URL for the same page.'
      : seoSlug.startsWith('-') || seoSlug.endsWith('-')
      ? 'A hyphen cannot start or end the slug.'
      : /[^a-z0-9-]/.test(seoSlug)
      ? 'Only letters a-z, digits 0-9 and hyphens are allowed.'
      : '';
  // an untouched auto slug is only blank because no title has been typed, which reads as a hint and not a mistake
  const slugError = slugProblem && !(seoSlug === '' && !seoSlugOwned) ? slugProblem : '';
  // live character counts against the display caps; the over-budget warning below fires only once the string truly exceeds it
  const metaTitleLen = seoMetaTitle.length;
  const metaDescLen = seoMetaDescription.length;
  // the snippet headline is the meta title, or the product name exactly as the storefront would fall back
  const previewTitle = seoMetaTitle.trim() || productTitle.trim();
  // clipped at the same budget the counter measures, on the last whole word that still fits
  const descriptionClipped = seoMetaDescription.slice(0, META_DESC_MAX);
  const previewDescription =
    seoMetaDescription.length > META_DESC_MAX
      ? `${descriptionClipped.replace(/\s+\S*$/, '') || descriptionClipped}…`
      : seoMetaDescription;
  // the share card can only offer this product's own gallery, i.e. the media slots the gallery card holds
  const galleryImages = images.filter((imgUrl) => imgUrl !== '');
  // removing gallery slots can leave the stored position past the end, so the pick falls back to the first image
  const shareImageIndex = seoShareImage < galleryImages.length ? seoShareImage : 0;
  const shareImageUrl = galleryImages[shareImageIndex] ?? '';
  // the row's saved status is the only publish truth this editor has — there is no status control here — so the panel reads it
  const seoStatusLabel = initialProduct?.status ?? 'Active';
  const seoIsLive = seoStatusLabel === 'Active';

  // ------------------------------------------------------------------ build/save handler
  // Handle Save
  const handleSave = () => {
    // the trimmed title is the single required field; every other guard below only picks a fallback value
    if (!productTitle.trim()) {
      showToast('Please enter a product title.');
      return;
    }

    // stock bands: 0 or the simulateOutOfStock preview toggle forces 'out', 10 or fewer is 'low', else 'in'.
    // The <=10 cut is hardcoded and ignores the editable lowStockThreshold field, and the preview-only
    // simulateOutOfStock flag leaks into the saved row, so dimming the preview marks the real product sold out.
    let stockType: 'out' | 'low' | 'in' = 'in';
    let stockLabel = `${totalStock} units`;
    if (totalStock === 0 || simulateOutOfStock) {
      stockType = 'out';
      stockLabel = '0 left';
    } else if (totalStock <= 10) {
      stockType = 'low';
      stockLabel = `${totalStock} left`;
    }

    // row composition: id keeps the product's own id when editing and mints a Date.now() id for a new row
    // (the parent list matches on it to update vs prepend); sku comes from the ref code, not the inventory
    // skuCode field; the category cast papers over division labels outside the ProductItem union; img takes
    // hero slot 0 with a canned photo behind it; status carries the old value because no control edits it;
    // rating/review guards keep junk input from saving as 0; the chip arrays ship exactly as built.
    const saved: ProductItem = {
      id: initialProduct?.id || Date.now().toString(),
      name: productTitle.trim(),
      sku: refCode.trim() || 'AET-HB-042',
      salesVolume: initialProduct?.salesVolume || '0 total sales',
      category: (categoryDivision as any) || 'Fashion & Apparel',
      price: `LKR ${retailNum.toLocaleString()}`,
      rawPrice: retailNum,
      compareAtPrice: compareNum,
      costPrice: costNum,
      margin: `${profitMarginPercent}% margin`,
      stockCount: totalStock,
      stockType,
      stockLabel,
      status: initialProduct?.status || 'Active',
      img: images[0] || '/src/assets/images/product_wool_overcoat_1792472408307.jpg',
      subtitle,
      description: fullDescription,
      brand,
      classification,
      rating: parseFloat(starScore) || 4.8,
      reviewCount: parseInt(verifiedReviews, 10) || 128,
      socialProofText: socialProofBadge,
      barcode,
      tags,
      collections,
    };

    // the list owns the catalog array, so this component only hands the finished row up and leaves the screen
    onSave(saved);
  };

  // ------------------------------------------------------------------ pinned crumb trail
  // the Products crumb reuses onCancel, so the trail exits exactly like the Discard button; the leaf shows the
  // immutable initialProduct name instead of the live productTitle, because useCrumbs re-registers whenever a
  // label changes and feeding it the editable title would rewrite the bar on every keystroke.
  useCrumbs([
    { label: 'Products', onClick: onCancel },
    { label: 'Edit product' },
    { label: initialProduct?.name ?? 'New product' },
  ]);

  // ------------------------------------------------------------------ render
  // one flat tree: the left column stacks six editor cards, the right column the preview, taxonomy, search listing
  // and the danger zone; the delete confirmation dialog mounts conditionally at the very end.
  return (
    <div className="space-y-6 pb-16 animate-in fade-in duration-150">
      {/* Top Header matching Edit_257de33b.png — the flow trail lives in the pinned bar above */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
              title="Return to products catalog"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[10px] font-bold text-[#094777] bg-[#094777]/10 border border-[#094777]/20 px-2 py-0.5 rounded uppercase tracking-wider">
                  Edit Product
                </span>
                <span className="text-[11px] font-mono text-slate-400">SKU: {refCode}</span>
              </div>
              {/* the page title falls back to the demo name when the input is cleared, mirroring the seed values */}
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                {productTitle || 'Aura Minimalist Calfskin Tote'}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage catalog items, pricing, inventory stock, and channel availability across Aéthos stores.
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons top right */}
        {/* import is a toast stub, Discard cancels without saving, Save runs the compose-and-hand-over path */}
        <div className="flex items-center gap-2.5 shrink-0 self-start md:self-auto">
          <button
            type="button"
            onClick={() => showToast('Excel import template ready. Select file to proceed.')}
            className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-2xs transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Import Excel</span>
          </button>

          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
          >
            Discard Changes
          </button>

          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 bg-[#094777] hover:bg-[#07385e] text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4 stroke-[2.5]" />
            <span>Save Changes</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ================= LEFT COLUMN (~65% / 8 cols) ================= */}
        <div className="lg:col-span-8 space-y-6">
          {/* ------------------------------------------------------------------ basic product information card */}
          {/* Card 1: BASIC PRODUCT INFORMATION */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-slate-800">
                <span className="w-2 h-2 rounded-xs bg-[#094777]" />
                <h3>Basic Product Information</h3>
              </div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Required Fields *
              </span>
            </div>

            {/* Product Title & Ref Code */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Product Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={productTitle}
                  onChange={(e) => setProductTitle(e.target.value)}
                  placeholder="e.g. Aura Minimalist Calfskin Tote"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777] transition-all"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">Ref / Internal Code</label>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                    <span className="w-1 h-1 rounded-full bg-emerald-500" />
                    Auto-synced
                  </span>
                </div>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    value={refCode}
                    onChange={(e) => setRefCode(e.target.value)}
                    className="w-full pl-3.5 pr-20 py-2.5 rounded-xl border border-slate-200 text-xs font-mono font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777] transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      // random 2-digit tail on the fixed AET-HB- prefix; this ref code is what the saved row ships as sku
                      const newCode = `AET-HB-${Math.floor(10 + Math.random() * 89)}`;
                      setRefCode(newCode);
                      showToast(`Generated internal code: ${newCode}`);
                    }}
                    className="absolute right-1 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-[#094777] hover:bg-slate-100 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Generate</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Prefix Bar */}
            {/* the auto-generate switch is display-only state; the barcode field keeps its typed or seeded value */}
            <div className="bg-slate-50 border border-slate-200/70 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <span className="font-mono font-bold text-slate-700 bg-slate-200/70 px-2 py-0.5 rounded text-[11px]">
                  PREFIX: AET-HB-
                </span>
                <span className="text-slate-500 text-[11px]">
                  Automatic barcode & reference creation on save
                </span>
              </div>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <span className="text-[11px] font-medium text-slate-600">Auto-generate</span>
                <input
                  type="checkbox"
                  checked={autoBarcode}
                  onChange={(e) => setAutoBarcode(e.target.checked)}
                  className="w-4 h-4 rounded text-[#094777] focus:ring-[#094777] cursor-pointer"
                />
              </label>
            </div>

            {/* Short Summary / Subtitle */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Short Summary / Subtitle
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Handcrafted architectural tote bag..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777] transition-all"
              />
            </div>

            {/* Full Description with Rich Text Toolbar */}
            {/* the toolbar buttons are decorative; the textarea below holds plain text only */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-700">Full Description</span>
                  <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200/80">
                    <button
                      type="button"
                      className="px-2 py-0.5 font-bold text-xs hover:bg-white rounded transition-colors text-slate-700 cursor-pointer"
                    >
                      B
                    </button>
                    <button
                      type="button"
                      className="px-2 py-0.5 italic text-xs hover:bg-white rounded transition-colors text-slate-700 cursor-pointer"
                    >
                      I
                    </button>
                    <button
                      type="button"
                      className="px-2 py-0.5 underline text-xs hover:bg-white rounded transition-colors text-slate-700 cursor-pointer"
                    >
                      U
                    </button>
                    <span className="w-px h-3.5 bg-slate-300 mx-0.5" />
                    <button
                      type="button"
                      className="px-1.5 py-0.5 text-xs hover:bg-white rounded transition-colors text-slate-700 cursor-pointer"
                    >
                      ≡
                    </button>
                    <button
                      type="button"
                      className="px-1.5 py-0.5 text-xs hover:bg-white rounded transition-colors text-slate-700 cursor-pointer"
                    >
                      📎
                    </button>
                    <button
                      type="button"
                      className="px-1.5 py-0.5 text-xs hover:bg-white rounded transition-colors text-slate-700 cursor-pointer"
                    >
                      🔗
                    </button>
                  </div>
                </div>
                <span className="text-[11px] font-medium text-slate-400">
                  Markdown & Rich Format Enabled
                </span>
              </div>
              <textarea
                rows={4}
                value={fullDescription}
                onChange={(e) => setFullDescription(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-normal text-slate-700 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777] transition-all"
              />
            </div>

            {/* Ratings & Social Proof Card Boxes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              {/* Ratings Box */}
              <div className="p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">
                    Customer Ratings Score
                  </span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ratingsEnabled}
                      onChange={(e) => setRatingsEnabled(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-8 h-4.5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-[#094777]"></div>
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <span className="text-[10px] text-slate-400 block font-medium mb-1">
                      Star Score (0-5)
                    </span>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="5"
                      disabled={!ratingsEnabled}
                      value={starScore}
                      onChange={(e) => setStarScore(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-medium mb-1">
                      Verified Reviews
                    </span>
                    <input
                      type="number"
                      disabled={!ratingsEnabled}
                      value={verifiedReviews}
                      onChange={(e) => setVerifiedReviews(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 disabled:opacity-50"
                    />
                  </div>
                </div>
              </div>

              {/* Social Proof Box */}
              <div className="p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">
                    Social Proof / Orders Count
                  </span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={socialProofEnabled}
                      onChange={(e) => setSocialProofEnabled(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-8 h-4.5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-[#094777]"></div>
                  </label>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-medium mb-1">
                    Label Badge on Storefront
                  </span>
                  <input
                    type="text"
                    disabled={!socialProofEnabled}
                    value={socialProofBadge}
                    onChange={(e) => setSocialProofBadge(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 disabled:opacity-50"
                  />
                </div>
              </div>
            </div>

            {/* Brand / Lab & Classification */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Brand / Lab
                </label>
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Product Classification
                </label>
                <input
                  type="text"
                  value={classification}
                  onChange={(e) => setClassification(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777]"
                />
              </div>
            </div>
          </div>

          {/* ------------------------------------------------------------------ media & gallery card */}
          {/* Card 2: MEDIA & GALLERY */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-slate-800">
                <span className="w-2 h-2 rounded-xs bg-[#094777]" />
                <h3>Media & Gallery</h3>
              </div>
              <span className="text-[11px] font-semibold text-slate-500">
                {images.length} of 8 Slots Utilized
              </span>
            </div>

            {/* Thumbnails Row */}
            {/* slot labels count from 1 while the array and the hero check count from 0 */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {images.map((imgUrl, idx) => (
                <div
                  key={idx}
                  className="relative group aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
                >
                  <img
                    src={imgUrl}
                    alt={`Product slot ${idx + 1}`}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  {/* index 0 is the hero by convention: the preview card and the saved row both read images[0] */}
                  {idx === 0 && (
                    <span className="absolute top-2 left-2 bg-[#094777] text-white text-[10px] font-bold px-2 py-0.5 rounded shadow-xs">
                      Hero Image
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      // floor of one image, so the hero slot can never be deleted out from under the preview
                      if (images.length === 1) {
                        showToast('Catalog requires at least 1 image.');
                        return;
                      }
                      // drop the clicked slot by index; later slots shift down, so a deleted hero promotes slot 2
                      setImages(images.filter((_, i) => i !== idx));
                      showToast('Image removed.');
                    }}
                    className="absolute top-2 right-2 p-1 bg-black/60 hover:bg-rose-600 text-white rounded-md opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Upload Dropzone */}
            <div
              onClick={() => {
                // styled div with no file input behind it: clicking appends a fixed sample URL until 8 slots fill
                const sampleNewImg =
                  'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=600&q=80';
                if (images.length < 8) {
                  setImages([...images, sampleNewImg]);
                  showToast('Uploaded new asset slot successfully.');
                } else {
                  showToast('Maximum 8 asset slots reached.');
                }
              }}
              className="border-2 border-dashed border-slate-200 hover:border-[#094777]/50 rounded-2xl p-6 text-center cursor-pointer transition-colors bg-slate-50/50 hover:bg-slate-50"
            >
              <div className="w-10 h-10 rounded-full bg-slate-200/60 text-slate-500 mx-auto flex items-center justify-center mb-2">
                <UploadCloud className="w-5 h-5 text-[#094777]" />
              </div>
              <p className="text-xs font-semibold text-slate-700">
                Click to upload or drag and drop high-resolution assets
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                PNG, JPG, or WEBP up to 25MB each. Recommended 2048×2048px square format.
              </p>
            </div>
          </div>

          {/* ------------------------------------------------------------------ pricing & margins card */}
          {/* Card 3: PRICING & MARGINS */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-5">
            <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-slate-800 border-b border-slate-100 pb-3">
              <span className="w-2 h-2 rounded-xs bg-[#094777]" />
              <h3>Pricing & Margins</h3>
            </div>

            {/* 3 Price Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Base Retail Price <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                    LKR
                  </span>
                  <input
                    type="number"
                    value={basePrice}
                    onChange={(e) => setBasePrice(e.target.value)}
                    className="w-full pl-12 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Compare-at (Original)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                    LKR
                  </span>
                  <input
                    type="number"
                    value={compareAtPrice}
                    onChange={(e) => setCompareAtPrice(e.target.value)}
                    className="w-full pl-12 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Cost per Item (COGS)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                    LKR
                  </span>
                  <input
                    type="number"
                    value={costPrice}
                    onChange={(e) => setCostPrice(e.target.value)}
                    className="w-full pl-12 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777]"
                  />
                </div>
              </div>
            </div>

            {/* Margin Analysis Banner */}
            {/* profit and margin here are the live derived figures; the VAT switch feeds no formula at all */}
            <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-emerald-950">Margin Analysis</h4>
                  <p className="text-xs text-emerald-800 font-medium mt-0.5">
                    Profit Margin: <strong className="font-bold">{profitMarginPercent}%</strong> • Net
                    Profit: <strong className="font-bold">LKR {netProfit.toLocaleString()}.00</strong>{' '}
                    per unit
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-auto">
                <span className="text-xs font-semibold text-slate-700">Charge VAT (18%)</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={chargeVat}
                    onChange={(e) => setChargeVat(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-8 h-4.5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-[#094777]"></div>
                </label>
              </div>
            </div>

            {/* BNPL Installments */}
            {/* both tiles print the derived bnplMonthly; the two provider switches save nothing on their own */}
            <div className="pt-2 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Buy Now Pay Later (BNPL) Installments
                </span>
                <span className="text-[11px] font-semibold text-slate-400">
                  3x zero-interest splits
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* koko */}
                <div className="p-3 rounded-xl border border-slate-200/90 bg-white flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-purple-700 tracking-tight">koko</span>
                      <span className="text-[10px] bg-purple-50 text-purple-700 font-semibold px-1.5 py-0.2 rounded">
                        3x Split
                      </span>
                    </div>
                    <span className="text-xs text-slate-600 font-medium mt-0.5 block">
                      3 payments of <strong>LKR {bnplMonthly.toLocaleString()}</strong>
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={kokoEnabled}
                      onChange={(e) => setKokoEnabled(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-8 h-4.5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-[#094777]"></div>
                  </label>
                </div>

                {/* MintPay */}
                <div className="p-3 rounded-xl border border-slate-200/90 bg-white flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-emerald-700 tracking-tight">
                        MintPay
                      </span>
                      <span className="text-[10px] bg-emerald-50 text-emerald-700 font-semibold px-1.5 py-0.2 rounded">
                        0% Fee
                      </span>
                    </div>
                    <span className="text-xs text-slate-600 font-medium mt-0.5 block">
                      3 payments of <strong>LKR {bnplMonthly.toLocaleString()}</strong>
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mintPayEnabled}
                      onChange={(e) => setMintPayEnabled(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-8 h-4.5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-[#094777]"></div>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* ------------------------------------------------------------------ inventory & warehousing card */}
          {/* Card 4: INVENTORY & WAREHOUSING */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-slate-800">
                <span className="w-2 h-2 rounded-xs bg-[#094777]" />
                <h3>Inventory & Warehousing</h3>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                {totalStock} in Stock
              </span>
            </div>

            {/* SKU & Barcode */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  SKU (Stock Keeping Unit)
                </label>
                <input
                  type="text"
                  value={skuCode}
                  onChange={(e) => setSkuCode(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-mono font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Barcode (ISBN / UPC / GTIN)
                </label>
                <input
                  type="text"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-mono font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777]"
                />
              </div>
            </div>

            {/* Controls row */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Track Inventory
                </span>
                <label className="flex items-center gap-2 p-2 border border-slate-200 rounded-xl cursor-pointer bg-slate-50/50">
                  <input
                    type="checkbox"
                    checked={trackInventory}
                    onChange={(e) => setTrackInventory(e.target.checked)}
                    className="w-4 h-4 rounded text-[#094777]"
                  />
                  <span className="text-[11px] font-medium text-slate-700">Auto-decrement stock</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Low Stock Alert Threshold
                </label>
                <input
                  type="number"
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800"
                />
              </div>

              {/* duplicated label: this input edits reorderThreshold, and neither threshold field is ever read */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Low Stock Alert Threshold
                </label>
                <input
                  type="number"
                  value={reorderThreshold}
                  onChange={(e) => setReorderThreshold(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Backorder Policy
                </label>
                <select
                  value={backorderPolicy}
                  onChange={(e) => setBackorderPolicy(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 bg-white"
                >
                  <option>Allow, but notify customer</option>
                  <option>Deny orders when out of stock</option>
                  <option>Allow backorder without notice</option>
                </select>
              </div>
            </div>

            {/* Multi-Location Allocation Table */}
            {/* the two unit cells are the only inventory inputs that reach the saved row, via totalStock;
                a blank or NaN entry falls back to 0 through their parseInt guards */}
            <div className="pt-2 border-t border-slate-100">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-2.5">
                Multi-Location Allocation
              </span>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className={T.scroll}>
                  <table className={`${T.table} min-w-[420px]`}>
                    <thead className={T.thead}>
                      <tr className={T.headRow}>
                        <th className={T.th}>Fulfillment Node</th>
                        <th className={T.th}>Available Units</th>
                        <th className={T.thTrail}>Allocated / Reserved</th>
                      </tr>
                    </thead>
                    <tbody className={T.tbody}>
                      <tr className={T.row}>
                        <td className={`${T.td} font-medium text-slate-800`}>
                          <span className="flex items-center gap-2">
                            <Building className="w-4 h-4 text-slate-400 shrink-0" />
                            <span>Colombo Central Flagship Hub</span>
                          </span>
                        </td>
                        <td className={T.td}>
                          <input
                            type="number"
                            value={hubUnits}
                            onChange={(e) => setHubUnits(parseInt(e.target.value, 10) || 0)}
                            className="w-20 px-2 py-1 rounded-lg border border-slate-200 font-bold text-slate-900"
                          />
                          <span className="ml-1 text-slate-500">units</span>
                        </td>
                        <td className={`${T.tdTrail} text-slate-500`}>8 in open carts</td>
                      </tr>
                      <tr className={T.row}>
                        <td className={`${T.td} font-medium text-slate-800`}>
                          <span className="flex items-center gap-2">
                            <Store className="w-4 h-4 text-slate-400 shrink-0" />
                            <span>Galle Fort Boutique & Depot</span>
                          </span>
                        </td>
                        <td className={T.td}>
                          <input
                            type="number"
                            value={depotUnits}
                            onChange={(e) => setDepotUnits(parseInt(e.target.value, 10) || 0)}
                            className="w-20 px-2 py-1 rounded-lg border border-slate-200 font-bold text-slate-900"
                          />
                          <span className="ml-1 text-slate-500">units</span>
                        </td>
                        <td className={`${T.tdTrail} text-slate-500`}>2 in open carts</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          {/* ------------------------------------------------------------------ discount & promo generator card */}
          {/* Card 5: DISCOUNT & PROMOTIONAL GENERATOR */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-5">
            <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-slate-800 border-b border-slate-100 pb-3">
              <span className="w-2 h-2 rounded-xs bg-[#094777]" />
              <h3>Discount & Promotional Generator</h3>
            </div>

            {/* 1. Strategy Type Radio */}
            {/* the choice is remembered but every figure below stays percentage-based whichever radio is set */}
            <div>
              <span className="text-xs font-semibold text-slate-700 block mb-2">
                1. DISCOUNT STRATEGY TYPE
              </span>
              <div className="flex flex-wrap gap-4 text-xs font-medium text-slate-700">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="strategy"
                    checked={discountStrategy === 'percentage'}
                    onChange={() => setDiscountStrategy('percentage')}
                    className="text-[#094777]"
                  />
                  <span>Percentage (%)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="strategy"
                    checked={discountStrategy === 'fixed'}
                    onChange={() => setDiscountStrategy('fixed')}
                    className="text-[#094777]"
                  />
                  <span>Fixed Amount (LKR)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="strategy"
                    checked={discountStrategy === 'flash'}
                    onChange={() => setDiscountStrategy('flash')}
                    className="text-[#094777]"
                  />
                  <span>⚡ Flash Sale Timer</span>
                </label>
              </div>
            </div>

            {/* Quick Pick Percentage & Badge Style */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Quick-Pick Discount Percentage
                </label>
                <div className="flex items-center gap-2 mb-2">
                  {['10%', '20%', '30%', '50%'].map((pct) => {
                    const isSelected = discountPercent === pct.replace('%', '');
                    return (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => {
                          // strip the % sign for the numeric state, then rewrite the tag label to match
                          const val = pct.replace('%', '');
                          setDiscountPercent(val);
                          setDiscountTag(`-${val}% OFF`);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#094777] text-white shadow-xs'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                      >
                        {pct} {isSelected ? '(Current)' : ''}
                      </button>
                    );
                  })}
                </div>
                <div className="relative">
                  <input
                    type="number"
                    value={discountPercent}
                    onChange={(e) => {
                      // typing a percentage rewrites the tag too, keeping the two fields in lockstep
                      setDiscountPercent(e.target.value);
                      setDiscountTag(`-${e.target.value}% OFF`);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-800"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                    % OFF
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Discount Tag Label & Badge Style
                </label>
                <input
                  type="text"
                  value={discountTag}
                  onChange={(e) => setDiscountTag(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 mb-2"
                />
                {/* the picked hex styles only this card and the preview's discount tag; it is not saved */}
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-slate-500">Badge Color:</span>
                  {[
                    { color: '#0d9488', label: 'Teal' },
                    { color: '#094777', label: 'Navy' },
                    { color: '#991b1b', label: 'Crimson' },
                    { color: '#d97706', label: 'Amber' },
                  ].map((bc) => (
                    <button
                      key={bc.color}
                      type="button"
                      onClick={() => setBadgeColor(bc.color)}
                      style={{ backgroundColor: bc.color }}
                      className={`w-5 h-5 rounded-full transition-transform cursor-pointer ${
                        badgeColor === bc.color ? 'ring-2 ring-offset-2 ring-slate-400 scale-110' : ''
                      }`}
                      title={bc.label}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Promo Code & Max Usage */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Auto Promo / Voucher Code
                </label>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    className="w-full pl-3.5 pr-20 py-2 rounded-xl border border-slate-200 text-xs font-mono font-bold text-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      // random 2-digit tail on the AETHOS-PROMO prefix; promo codes never reach the saved row
                      const generated = `AETHOS-PROMO${Math.floor(10 + Math.random() * 89)}`;
                      setPromoCode(generated);
                      showToast(`Generated promo: ${generated}`);
                    }}
                    className="absolute right-1 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-[#094777] hover:bg-slate-100 rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Generate</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Max Usage / Redemptions Limit
                </label>
                <select
                  value={maxUsage}
                  onChange={(e) => setMaxUsage(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 bg-white"
                >
                  <option>First 500 orders (Tier 1 Limited)</option>
                  <option>Unlimited during active period</option>
                  <option>First 100 VIP members only</option>
                </select>
              </div>
            </div>

            {/* Live Margin & Profit Impact Summary */}
            {/* selling price and savings recompute with the discount; the margin tile stays on the undiscounted figures */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                  Live Margin & Profit Impact Summary
                </span>
                <button
                  type="button"
                  onClick={() => showToast('Margins refreshed with real-time exchange rates.')}
                  className="text-[11px] font-semibold text-[#094777] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Recalculate Margins</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-400 font-semibold uppercase block">
                    Selling Price
                  </span>
                  <span className="text-sm font-bold text-slate-900 block mt-0.5">
                    LKR {discountedSellingPrice.toLocaleString()}.00
                  </span>
                  <span className="text-[11px] text-slate-400 line-through">
                    LKR {compareNum.toLocaleString()}.00
                  </span>
                </div>

                <div className="p-3 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-emerald-600 font-semibold uppercase block">
                    Customer Savings
                  </span>
                  <span className="text-sm font-bold text-emerald-600 block mt-0.5">
                    LKR {savingsAmount.toLocaleString()}.00
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">
                    {discountVal}% total savings
                  </span>
                </div>

                <div className="p-3 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-400 font-semibold uppercase block">
                    Revised Net Margin
                  </span>
                  <span className="text-sm font-bold text-slate-900 block mt-0.5">
                    {profitMarginPercent}%
                  </span>
                  <span className="text-[11px] text-emerald-600 font-medium">
                    + LKR {netProfit.toLocaleString()} / unit
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* ------------------------------------------------------------------ variants & sku matrix card */}
          {/* Card 6: VARIANTS & SKU MATRIX */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-slate-800">
                <span className="w-2 h-2 rounded-xs bg-[#094777]" />
                <h3>Variants & SKU Matrix</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  // id and sku tail both key off the row count, so removing rows lets an id be handed out twice
                  const newVar = {
                    id: `v${variants.length + 1}`,
                    name: 'Sandstone Grey • Standard Medium',
                    color: '#9e9e9e',
                    sku: `AET-HB-042-SND-${variants.length + 1}`,
                    price: '85,000.00',
                    stock: 12,
                    status: 'In Stock',
                    statusColor: 'emerald',
                  };
                  setVariants([...variants, newVar]);
                  showToast('Variant option added.');
                }}
                className="text-xs font-semibold text-[#094777] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Option</span>
              </button>
            </div>

            <div className={T.scroll}>
              <table className={`${T.table} min-w-[640px]`}>
                <thead className={T.thead}>
                  <tr className={T.headRow}>
                    <th className={T.th}>Variant Option</th>
                    <th className={T.th}>SKU</th>
                    <th className={T.th}>Price (LKR)</th>
                    <th className={T.th}>Stock</th>
                    <th className={T.th}>Status</th>
                    <th className={T.thTrail}>Actions</th>
                  </tr>
                </thead>
                <tbody className={T.tbody}>
                  {variants.map((v) => (
                    <tr key={v.id} className={T.row}>
                      <td className={T.td}>
                        <span className="flex items-center gap-2">
                          <span
                            style={{ backgroundColor: v.color }}
                            className={`w-3.5 h-3.5 rounded-full shrink-0 ${
                              v.border ? 'border border-slate-300' : ''
                            }`}
                          />
                          <span className="font-semibold text-slate-800">{v.name}</span>
                        </span>
                      </td>
                      <td className={`${T.td} font-mono text-slate-600`}>{v.sku}</td>
                      <td className={`${T.td} font-semibold text-slate-800`}>{v.price}</td>
                      <td className={`${T.td} font-bold text-slate-900`}>{v.stock}</td>
                      <td className={T.td}>
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            v.statusColor === 'emerald'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          <span
                            className={`w-1 h-1 rounded-full ${
                              v.statusColor === 'emerald' ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                          />
                          {v.status}
                        </span>
                      </td>
                      <td className={T.tdTrail}>
                        <button
                          type="button"
                          onClick={() => {
                            // variants drop by id, unlike the index-keyed tag and collection chips below
                            setVariants(variants.filter((item) => item.id !== v.id));
                            showToast(`Removed variant: ${v.name}`);
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                          title="Remove variant"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {variants.length === 0 && (
                    <EmptyRow
                      colSpan={6}
                      title="No variants yet."
                      hint="Add an option above to generate sellable variants for this product."
                    />
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* ================= RIGHT COLUMN (~35% / 4 cols) ================= */}
        <div className="lg:col-span-4 space-y-6">
          {/* ------------------------------------------------------------------ storefront live preview card */}
          {/* Card 1: STOREFRONT LIVE PREVIEW */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-slate-800">
                <span className="w-2 h-2 rounded-xs bg-[#094777]" />
                <h3>Storefront Live Preview</h3>
              </div>
              <span className="text-[10px] font-bold text-slate-500 bg-slate-100 uppercase tracking-wider px-2 py-0.5 rounded">
                Client View
              </span>
            </div>

            {/* Reactive Product Card Mockup */}
            <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-xs">
              <div className="relative aspect-4/3 bg-slate-100 overflow-hidden">
                {/* the mockup always renders hero slot 0, the same image handleSave stores on the row */}
                <img
                  src={images[0]}
                  alt={productTitle}
                  className="w-full h-full object-cover"
                />

                {/* Bookmark Button */}
                <button
                  type="button"
                  className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-white/90 backdrop-blur-xs flex items-center justify-center text-slate-700 shadow-xs cursor-pointer hover:bg-white"
                >
                  <Bookmark className="w-3.5 h-3.5" />
                </button>

                {/* Show NEW ribbon */}
                {showNewBadge && (
                  <span className="absolute top-2.5 left-2.5 bg-slate-900 text-white text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded shadow-xs">
                    NEW
                  </span>
                )}

                {/* Show 30% OFF tag */}
                {/* tag text and background are the live discountTag/badgeColor state from the promo card */}
                {showDiscountTag && (
                  <span
                    style={{ backgroundColor: badgeColor }}
                    className="absolute bottom-2.5 right-2.5 text-white text-[10px] font-bold px-2 py-0.5 rounded shadow-xs"
                  >
                    {discountTag}
                  </span>
                )}

                {/* Social Proof Pill on image */}
                {/* needs two switches: the preview toggle AND the ratings-card enabled flag both gate it */}
                {showSocialProofPill && socialProofEnabled && (
                  <div className="absolute bottom-2.5 left-2.5 bg-white/95 backdrop-blur-xs border border-slate-200/80 text-[10px] font-semibold text-slate-800 px-2 py-0.5 rounded-full flex items-center gap-1 shadow-xs">
                    <span>🛍</span>
                    <span>{socialProofBadge}</span>
                  </div>
                )}

                {/* Simulate Out of Stock Overlay */}
                {/* preview-only, yet this same flag forces the saved row into stockType 'out' */}
                {simulateOutOfStock && (
                  <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center">
                    <span className="bg-rose-600 text-white font-bold text-xs px-3 py-1 rounded-full uppercase tracking-wider shadow-lg">
                      Out of Stock
                    </span>
                  </div>
                )}
              </div>

              {/* Product Info in Mockup */}
              <div className="p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900 truncate">
                    {productTitle}
                  </h4>
                  {ratingsEnabled && (
                    <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-700 shrink-0">
                      <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                      <span>{starScore}</span>
                      <span className="text-slate-400">({verifiedReviews})</span>
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                  {subtitle}
                </p>

                <div className="pt-2 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-900">
                      LKR {discountedSellingPrice.toLocaleString()}
                    </span>
                    {/* struck figure is the full retail price; the bold one beside it is retail minus savings */}
                    {showDiscountTag && (
                      <span className="text-[10px] text-slate-400 line-through ml-1.5">
                        LKR {retailNum.toLocaleString()}
                      </span>
                    )}
                  </div>

                  {showBnplLogos && (
                    <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400">
                      <span>koko</span>
                      <span>•</span>
                      <span>MintPay</span>
                    </div>
                  )}
                </div>

                <div className="pt-2 flex items-center gap-2">
                  <button
                    type="button"
                    className="p-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    className="flex-1 py-2 bg-[#094777] text-white rounded-xl text-xs font-bold hover:bg-[#07385e] transition-colors cursor-pointer"
                  >
                    Buy Now
                  </button>
                </div>
              </div>
            </div>

            <p className="text-[10px] text-center text-slate-400 italic">
              Real-time reactive render from active studio configuration
            </p>

            {/* Checkbox toggles for Preview */}
            {/* four of these only restyle the mockup; simulateOutOfStock is the odd one that writes into the save */}
            <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
              <p className="text-[11px] text-slate-500 mb-2 font-medium">
                Preview how shoppers view this product across category feeds, search results, and promotions.
              </p>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showNewBadge}
                  onChange={(e) => setShowNewBadge(e.target.checked)}
                  className="w-4 h-4 rounded text-[#094777]"
                />
                <span className="text-slate-700">Show "NEW" Ribbon Badge</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showSocialProofPill}
                  onChange={(e) => setShowSocialProofPill(e.target.checked)}
                  className="w-4 h-4 rounded text-[#094777]"
                />
                <span className="text-slate-700">Show Social Proof Pill</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showDiscountTag}
                  onChange={(e) => setShowDiscountTag(e.target.checked)}
                  className="w-4 h-4 rounded text-[#094777]"
                />
                <span className="text-slate-700">Show 30% OFF Discount Tag</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showBnplLogos}
                  onChange={(e) => setShowBnplLogos(e.target.checked)}
                  className="w-4 h-4 rounded text-[#094777]"
                />
                <span className="text-slate-700">Display Koko / MintPay Logos</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={simulateOutOfStock}
                  onChange={(e) => setSimulateOutOfStock(e.target.checked)}
                  className="w-4 h-4 rounded text-[#094777]"
                />
                <span className="text-slate-700">Simulate Out-Of-Stock State</span>
              </label>
            </div>
          </div>

          {/* ------------------------------------------------------------------ organization & taxonomy card */}
          {/* Card 2: ORGANIZATION & TAXONOMY */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-4">
            <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-slate-800 border-b border-slate-100 pb-3">
              <span className="w-2 h-2 rounded-xs bg-[#094777]" />
              <h3>Organization & Taxonomy</h3>
            </div>

            {/* the picked division is cast straight onto the category union of the saved row */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Category Division
              </label>
              <select
                value={categoryDivision}
                onChange={(e) => setCategoryDivision(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 bg-white"
              >
                <option value="Fashion & Apparel">Fashion</option>
                <option value="Home & Living">Home & Living</option>
                <option value="Groceries & Pantry">Groceries & Pantry</option>
                <option value="Electronics & Wearables">Electronics & Wearables</option>
                <option value="Beauty & Fragrance">Beauty & Fragrance</option>
              </select>
            </div>

            {/* Associated Collections */}
            {/* chips drop by array index; the Enter key and the Add button share the same trimmed append */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Associated Collections
              </label>
              <div className="flex flex-wrap gap-1.5">
                {collections.map((coll, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg"
                  >
                    <span>{coll}</span>
                    <button
                      type="button"
                      onClick={() => setCollections(collections.filter((_, i) => i !== idx))}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
                {showAddCollection ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      autoFocus
                      placeholder="Collection name"
                      value={newCollectionInput}
                      onChange={(e) => setNewCollectionInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && newCollectionInput.trim()) {
                          setCollections([...collections, newCollectionInput.trim()]);
                          setNewCollectionInput('');
                          setShowAddCollection(false);
                        }
                      }}
                      className="px-2 py-0.5 text-xs rounded border border-slate-300 w-28"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (newCollectionInput.trim()) {
                          setCollections([...collections, newCollectionInput.trim()]);
                          setNewCollectionInput('');
                        }
                        setShowAddCollection(false);
                      }}
                      className="text-xs text-[#094777] font-bold"
                    >
                      Add
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAddCollection(true)}
                    className="text-xs font-semibold text-[#094777] hover:underline cursor-pointer"
                  >
                    + Add Collection
                  </button>
                )}
              </div>
            </div>

            {/* Search & Catalog Tags */}
            {/* chips drop by array index; every added tag gains a leading # if the operator left it off */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Search & Catalog Tags
              </label>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tg, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 text-[11px] font-medium bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md"
                  >
                    <span>{tg}</span>
                    <button
                      type="button"
                      onClick={() => setTags(tags.filter((_, i) => i !== idx))}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
                {showAddTag ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      autoFocus
                      placeholder="#tag"
                      value={newTagInput}
                      onChange={(e) => setNewTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && newTagInput.trim()) {
                          // normalize to a leading # whether or not the typed text already has one
                          const formatted = newTagInput.startsWith('#')
                            ? newTagInput.trim()
                            : `#${newTagInput.trim()}`;
                          setTags([...tags, formatted]);
                          setNewTagInput('');
                          setShowAddTag(false);
                        }
                      }}
                      className="px-2 py-0.5 text-xs rounded border border-slate-300 w-20"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (newTagInput.trim()) {
                          const formatted = newTagInput.startsWith('#')
                            ? newTagInput.trim()
                            : `#${newTagInput.trim()}`;
                          setTags([...tags, formatted]);
                          setNewTagInput('');
                        }
                        setShowAddTag(false);
                      }}
                      className="text-xs text-[#094777] font-bold"
                    >
                      Add
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAddTag(true)}
                    className="text-xs font-semibold text-[#094777] hover:underline cursor-pointer"
                  >
                    + Tag
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* ------------------------------------------------------------------ search engine listing card */}
          {/* Card: SEO panel required by the SRS — slug, meta title, meta description, snippet preview, share image, indexing */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-4">
            <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-slate-800 border-b border-slate-100 pb-3">
              <span className="w-2 h-2 rounded-xs bg-[#094777]" />
              <h3>Search Engine Listing</h3>
            </div>

            {/* URL Slug */}
            {/* the box mirrors the product title; typing in it takes ownership and only the reset link hands it back */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-700">URL Slug</label>
                {seoSlugOwned && (
                  <button
                    type="button"
                    onClick={() => {
                      // handing ownership back: the value re-derives from the product title on the next render
                      setSeoSlugOwned(false);
                      setSeoSlugManual('');
                    }}
                    className="flex items-center gap-1 text-[10px] font-semibold text-[#094777] hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Auto from title</span>
                  </button>
                )}
              </div>
              <input
                type="text"
                value={seoSlug}
                onChange={(e) => {
                  setSeoSlugOwned(true);
                  setSeoSlugManual(e.target.value);
                }}
                className={`w-full px-3.5 py-2 rounded-xl border text-xs font-mono font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777] transition-all ${
                  slugError ? 'border-rose-300' : 'border-slate-200'
                }`}
              />
              {/* the storefront path is built from that same live slug, so the route printed is the route being written */}
              <div className="flex items-center gap-1 text-[10px] font-mono text-slate-500 mt-1.5 min-w-0">
                <span className="shrink-0 text-slate-400">https://{STOREFRONT_HOST}/product/</span>
                <span className={`truncate ${slugError ? 'text-rose-600' : 'font-semibold text-[#094777]'}`}>
                  {seoSlug || '—'}
                </span>
              </div>
              {slugError ? (
                <p className="text-[10px] font-semibold text-rose-600 mt-1">{slugError}</p>
              ) : (
                <p className="text-[10px] text-slate-400 mt-1">
                  {seoSlugOwned
                    ? 'Owned by hand — it stops following the product title until Auto from title is clicked.'
                    : 'Auto-derived from the product title. Typing here takes ownership of it.'}
                </p>
              )}
            </div>

            {/* Meta Title */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-700">Meta Title</label>
                {/* the counter is the real length of the string in the box, rose only once that string is over the cap */}
                <span
                  className={`text-[10px] font-semibold ${
                    metaTitleLen > META_TITLE_MAX ? 'text-rose-600' : 'text-slate-400'
                  }`}
                >
                  {metaTitleLen} / {META_TITLE_MAX}
                </span>
              </div>
              <input
                type="text"
                value={seoMetaTitle}
                onChange={(e) => setSeoMetaTitle(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777] transition-all"
              />
              {metaTitleLen > META_TITLE_MAX ? (
                <p className="text-[10px] font-semibold text-rose-600 mt-1">
                  Truncates at {META_TITLE_MAX} characters — {metaTitleLen - META_TITLE_MAX} over budget.
                </p>
              ) : (
                <p className="text-[10px] text-slate-400 mt-1">
                  Left blank, the result headline below falls back to the product title.
                </p>
              )}
            </div>

            {/* Meta Description */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-700">Meta Description</label>
                <span
                  className={`text-[10px] font-semibold ${
                    metaDescLen > META_DESC_MAX ? 'text-rose-600' : 'text-slate-400'
                  }`}
                >
                  {metaDescLen} / {META_DESC_MAX}
                </span>
              </div>
              <textarea
                rows={3}
                value={seoMetaDescription}
                onChange={(e) => setSeoMetaDescription(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-normal text-slate-700 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777] transition-all"
              />
              {metaDescLen > META_DESC_MAX ? (
                <p className="text-[10px] font-semibold text-rose-600 mt-1">
                  Truncates at {META_DESC_MAX} characters — {metaDescLen - META_DESC_MAX} over budget; the snippet clips at
                  the last whole word.
                </p>
              ) : (
                <p className="text-[10px] text-slate-400 mt-1">
                  The result body below uses this text, clipped at the cap above.
                </p>
              )}
            </div>

            {/* Search Snippet Preview */}
            {/* every line mirrors the live fields above: the trail uses the real slug, the headline uses the meta title or the
                product title, and the body clips at the same budget its counter measures */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[10px] text-slate-500 min-w-0">
                <span className="w-4 h-4 rounded-full bg-[#094777] text-white text-[9px] font-bold flex items-center justify-center shrink-0">
                  {STOREFRONT_HOST[0].toUpperCase()}
                </span>
                <span className="shrink-0 font-semibold text-slate-600">{STOREFRONT_HOST}</span>
                <span className="shrink-0 text-slate-400">› product ›</span>
                <span className={`font-mono truncate ${slugError ? 'text-rose-600' : 'text-slate-500'}`}>
                  {seoSlug || '—'}
                </span>
              </div>

              <h4
                className={`text-sm font-semibold leading-snug break-words ${
                  previewTitle ? 'text-[#094777]' : 'text-slate-400 italic font-medium'
                }`}
              >
                {previewTitle || 'No headline until the product has a title'}
              </h4>

              {previewDescription ? (
                <p className="text-[11px] text-slate-600 leading-relaxed break-words">{previewDescription}</p>
              ) : (
                <p className="text-[11px] text-slate-400 italic leading-relaxed">
                  No description written — search results would quote this page's own text instead.
                </p>
              )}

              <p className="text-[10px] text-center text-slate-400 italic pt-0.5">
                Rendered from the values above — nothing here is placeholder copy
              </p>
            </div>

            {/* Social Share Image */}
            {/* only this product's own gallery images are offered, so an empty gallery leaves the picker inert with its reason */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Social Share Image</label>
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-lg border border-slate-200 bg-slate-100 shrink-0 overflow-hidden flex items-center justify-center">
                  {shareImageUrl ? (
                    <img src={shareImageUrl} alt="Selected share image" className="w-full h-full object-cover" />
                  ) : (
                    <ImageIcon className="w-4 h-4 text-slate-400" />
                  )}
                </span>
                <select
                  value={shareImageIndex}
                  onChange={(e) => setSeoShareImage(Number(e.target.value))}
                  disabled={galleryImages.length === 0}
                  title={
                    galleryImages.length === 0
                      ? 'This product has no gallery image yet · add one in Media & Gallery first'
                      : 'Only images already in this product gallery can be shared'
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 bg-white disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {galleryImages.map((_, idx) => (
                    <option key={idx} value={idx}>
                      Gallery image {idx + 1}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                {galleryImages.length === 0
                  ? 'Nothing to pick yet — the share card ships without an image until a gallery slot has one.'
                  : `Shown when the product link is shared · picked from the ${galleryImages.length} image${
                      galleryImages.length === 1 ? '' : 's'
                    } in Media & Gallery.`}
              </p>
            </div>

            {/* Indexing */}
            {/* reads the publish state this screen already owns instead of adding a second draft/published switch */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 text-[11px] font-semibold text-slate-700">
                  Search Indexing
                  <span className="block text-[10px] font-medium text-slate-400 mt-0.5">
                    {seoIndexable
                      ? 'Index, follow links — the page is eligible for search results.'
                      : 'Noindex — crawlers are asked to drop this page from their index.'}
                  </span>
                </span>
                <Switch
                  on={seoIndexable}
                  onClick={() => setSeoIndexable(!seoIndexable)}
                  disabled={!seoIsLive}
                  title={
                    seoIsLive
                      ? seoIndexable
                        ? 'Switch to noindex this product page'
                        : 'Switch this product page back to index, follow'
                      : `Indexing applies to live products only · this row is saved as ${seoStatusLabel}`
                  }
                />
              </div>

              <p className="text-[10px] text-slate-500 flex items-start gap-1.5">
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 mt-1 ${seoIsLive ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                <span>
                  {seoIsLive
                    ? `Saved as ${seoStatusLabel}, so the choice applies to the live product page.`
                    : `Locked while the row is saved as ${seoStatusLabel}; the indexing choice opens once it is Active.`}
                </span>
              </p>
            </div>
          </div>

          {/* ------------------------------------------------------------------ danger zone card */}
          {/* Card 3: DANGER ZONE */}
          {/* this button only opens the confirmation dialog below; nothing is deleted from the card itself */}
          <div className="bg-rose-50/40 rounded-2xl border border-rose-200 p-5 space-y-3">
            <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-rose-700">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              <h3>Danger Zone</h3>
            </div>

            <p className="text-[11px] text-slate-600 leading-relaxed">
              Once deleted, this product will be immediately delisted from all storefronts and terminals. Order history references will retain read-only archived snapshots.
            </p>

            <button
              type="button"
              onClick={() => setDeleteConfirmOpen(true)}
              className="w-full py-2.5 bg-[#ba1a1a] hover:bg-[#991515] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete Product Permanently</span>
            </button>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {/* conditionally mounted overlay; its X and Cancel only close the dialog and keep the edits */}
      {deleteConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-[2px] animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 relative max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto animate-in zoom-in-95 duration-150">
            <button
              onClick={() => setDeleteConfirmOpen(false)}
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
                  Delete Product Permanently?
                </h3>
                <p className="text-xs text-slate-400">SKU: {skuCode}</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed mt-3">
              Are you sure you want to permanently delete{' '}
              <strong className="text-slate-900 font-semibold">"{productTitle}"</strong>?
              This action cannot be undone and will delist this SKU across all online storefronts and POS locations.
            </p>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(false)}
                className="px-4 py-2 border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl font-medium text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmOpen(false);
                  // only an already-saved row goes through onDelete; an unsaved create just cancels back
                  if (initialProduct && onDelete) {
                    onDelete(initialProduct.id);
                  } else {
                    onCancel();
                  }
                  showToast(`Product "${productTitle}" deleted permanently.`);
                }}
                className="px-5 py-2 bg-[#ba1a1a] hover:bg-[#991515] text-white rounded-xl font-bold text-xs shadow-xs cursor-pointer"
              >
                Delete Product Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
