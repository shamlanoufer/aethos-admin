// Add new product screen - the Products list mounts it and passes onSave, onCancel and showToast down as props.
// Every field on the form is local useState; this is a UI mock, so nothing here talks to a backend.
// Saving composes one ProductItem from that state and hands it up through onSave, which prepends it to the catalog.
import React, { useState } from 'react';
import { ProductItem } from './ProductEdit';
import {
  UploadCloud,
  FileSpreadsheet,
  Check,
  X,
  RefreshCw,
  TrendingUp,
  Building,
  Store,
  Plus,
  Trash2,
  Bookmark,
  ShoppingCart,
  Star,
  SlidersHorizontal,
  Layers,
  AlertTriangle,
  ImageIcon,
} from 'lucide-react';
import { CheckRow, Switch, T } from './ui';
import { useCrumbs } from './Crumbs';

// ------------------------------------------------------------------ screen props
/** Callback contract: onSave receives the finished item, onCancel also returns the list to its table view. */
interface ProductAddProps {
  onSave: (product: ProductItem) => void;
  onCancel: () => void;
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

export default function ProductAdd({ onSave, onCancel, showToast }: ProductAddProps) {
  // ------------------------------------------------------------------ form state

  // Active top tab
  const [activeTab, setActiveTab] = useState<'add' | 'import'>('add');

  // Form states
  const [productTitle, setProductTitle] = useState('');
  const [refCode, setRefCode] = useState('');
  // prefix-bar switch only; the save handler emits a fallback barcode whether or not it is ticked
  const [autoBarcode, setAutoBarcode] = useState(true);
  const [subtitle, setSubtitle] = useState('');
  const [fullDescription, setFullDescription] = useState('');

  // Ratings & Social proof
  // the two switches only unlock their inputs; score and badge text are saved regardless
  const [ratingsEnabled, setRatingsEnabled] = useState(false);
  const [starScore, setStarScore] = useState('4.8');
  const [verifiedReviews, setVerifiedReviews] = useState('128');
  const [socialProofEnabled, setSocialProofEnabled] = useState(false);
  const [socialProofBadge, setSocialProofBadge] = useState('1,256+ bought this item');

  // Brand / classification
  const [brand, setBrand] = useState('');
  const [classification, setClassification] = useState('');

  // ------------------------------------------------------------------ media slots
  // Media slots (4 slots initialized to empty hero state matching Add_b05cebeb.png)
  const [slots, setSlots] = useState<{ id: number; img: string | null }[]>([
    { id: 1, img: null },
    { id: 2, img: null },
    { id: 3, img: null },
    { id: 4, img: null },
  ]);

  // ------------------------------------------------------------------ price & inventory fields
  // Pricing & margins
  // money is held as raw strings so the operator can type freely; parseFloat turns them back into numbers
  const [basePrice, setBasePrice] = useState('');
  const [compareAtPrice, setCompareAtPrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [chargeVat, setChargeVat] = useState(true);
  const [kokoEnabled, setKokoEnabled] = useState(true);
  const [mintPayEnabled, setMintPayEnabled] = useState(true);

  // Inventory
  const [skuCode, setSkuCode] = useState('');
  const [barcode, setBarcode] = useState('');
  const [trackInventory, setTrackInventory] = useState(true);
  const [lowStockThreshold, setLowStockThreshold] = useState('10');
  const [backorderPolicy, setBackorderPolicy] = useState('Allow, but notify customer');

  // Multi-location units
  // the node counts have no inputs in this screen, so their setters stay unused
  const [hubUnits, setHubUnits] = useState(56);
  const [depotUnits, setDepotUnits] = useState(28);
  // the two locations add up to the one stock figure the saved row carries
  const totalStock = hubUnits + depotUnits;

  // Discount generator
  // strategy, badge color, promo code and usage limit are stored here but never reach the saved item
  const [discountStrategy, setDiscountStrategy] = useState<'percentage' | 'fixed' | 'flash'>(
    'percentage'
  );
  const [discountPercent, setDiscountPercent] = useState('30');
  const [discountTag, setDiscountTag] = useState('');
  const [badgeColor, setBadgeColor] = useState('#0d9488'); // teal
  const [promoCode, setPromoCode] = useState('');
  const [maxUsage, setMaxUsage] = useState('First 500 orders (Tier 1 Limited)');

  // ------------------------------------------------------------------ variants & options blocks
  // Product Options Builder matching Add_b05cebeb.png
  // seeded swatch list so the builder reads as a filled form; new entries all inherit the slate default
  const [colors, setColors] = useState([
    { name: 'Cognac Tan', color: '#8b5a2b' },
    { name: 'Noir Black', color: '#1a1a1a' },
    { name: 'Olive Green', color: '#556b2f' },
    { name: 'Warm Cream', color: '#fdfbf7', border: true },
  ]);
  const [newColorName, setNewColorName] = useState('');
  const [showAddColor, setShowAddColor] = useState(false);

  const [sizes, setSizes] = useState([
    { name: 'Small (Mini Tote)', selected: false },
    { name: 'Standard Medium', selected: true },
    { name: 'Large Carryall', selected: false },
    { name: 'Grand Large', selected: false },
  ]);
  const [newSizeName, setNewSizeName] = useState('');
  const [showAddSize, setShowAddSize] = useState(false);

  // Variants Matrix Table
  // demo rows only; the matrix is not derived from the color and size chips above it
  const [variants, setVariants] = useState([
    {
      id: 'v1',
      name: 'Cognac Tan • Standard Medium',
      color: '#8b5a2b',
      sku: 'AET-HB-042-CGN-M',
      price: '85,000.00',
      stock: 32,
      checked: true,
      isOrangeStock: false,
    },
    {
      id: 'v2',
      name: 'Noir Black • Standard Medium',
      color: '#1a1a1a',
      sku: 'AET-HB-042-BLK-M',
      price: '85,000.00',
      stock: 28,
      checked: true,
      isOrangeStock: false,
    },
    {
      id: 'v3',
      name: 'Olive Green • Standard Medium',
      color: '#556b2f',
      sku: 'AET-HB-042-OLV-M',
      price: '85,000.00',
      stock: 18,
      checked: true,
      isOrangeStock: true,
    },
    {
      id: 'v4',
      name: 'Warm Cream • Grand Large',
      color: '#fdfbf7',
      border: true,
      sku: 'AET-HB-042-CRM-L',
      price: '95,000.00',
      stock: 6,
      checked: true,
      isOrangeStock: true,
    },
  ]);

  // Live preview controls matching Add_b05cebeb.png
  // the preview card only branches on the social proof pill and the out-of-stock switch below
  const [showNewBadge, setShowNewBadge] = useState(true);
  const [showSocialProofPill, setShowSocialProofPill] = useState(true);
  const [showDiscountTag, setShowDiscountTag] = useState(true);
  const [showBnplLogos, setShowBnplLogos] = useState(true);
  const [simulateOutOfStock, setSimulateOutOfStock] = useState(false);

  // ------------------------------------------------------------------ tags & collections chips
  // Taxonomy
  const [categoryDivision, setCategoryDivision] = useState('Fashion');
  const [collections, setCollections] = useState<string[]>([
    'Spring 2025 Luxury',
    'Signature Totes',
    'Italian Leather',
  ]);
  const [tags, setTags] = useState<string[]>([
    '#Leather',
    '#Handbag',
    '#ToteBag',
    '#Calfskin',
    '#Luxury',
    '#ItalianCraft',
  ]);
  const [showAddTag, setShowAddTag] = useState(false);
  const [newTagInput, setNewTagInput] = useState('');
  const [showAddCollection, setShowAddCollection] = useState(false);
  const [newCollectionInput, setNewCollectionInput] = useState('');

  // ------------------------------------------------------------------ search engine listing fields
  // SEO fields; none of them reach the saved ProductItem row, because the catalog shape has no columns for them
  const [seoMetaTitle, setSeoMetaTitle] = useState('');
  const [seoMetaDescription, setSeoMetaDescription] = useState('');
  // the slug mirrors the product title until the operator types in this box, which hands ownership to it
  const [seoSlugManual, setSeoSlugManual] = useState('');
  const [seoSlugOwned, setSeoSlugOwned] = useState(false);
  // index + follow versus noindex; this screen has no draft path, so the choice always applies (see handleSave)
  const [seoIndexable, setSeoIndexable] = useState(true);
  // position into this product's own gallery, not a separate asset list
  const [seoShareImage, setSeoShareImage] = useState(0);

  // ------------------------------------------------------------------ derived margin maths
  // Calculations
  // every money field parses with a seeded demo fallback, so blanks still yield a saveable row
  const retailNum = parseFloat(basePrice) || 85000;
  const costNum = parseFloat(costPrice) || 36500;
  const compareNum = parseFloat(compareAtPrice) || 98000;
  // floored at zero, so an item whose cost exceeds its retail price still reports no loss
  const netProfit = Math.max(0, retailNum - costNum);
  // retailNum is never zero because blanks fall back above, so this fixed 57.1 only prints for a negative price
  const profitMarginPercent = retailNum > 0 ? ((netProfit / retailNum) * 100).toFixed(1) : '57.1';
  // one third of retail for the 3x split copy; the BNPL tiles print fixed text instead
  const bnplMonthly = Math.round(retailNum / 3);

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
  // the share card can only offer this product's own gallery, i.e. the media slots the gallery card fills
  const galleryImages = slots.map((slot) => slot.img).filter((img): img is string => Boolean(img));
  // removing gallery slots can leave the stored position past the end, so the pick falls back to the first image
  const shareImageIndex = seoShareImage < galleryImages.length ? seoShareImage : 0;
  const shareImageUrl = galleryImages[shareImageIndex] ?? '';
  // the publish state this screen owns is the row handleSave pins to Active, so there is no draft path to gate indexing on
  const seoStatusLabel = 'Active';
  const seoIsLive = seoStatusLabel === 'Active';

  // ------------------------------------------------------------------ build/save handler
  // Handle Save
  const handleSave = () => {
    // the title is the one required field; nothing else can block the save
    if (!productTitle.trim()) {
      showToast('Please enter a product title before saving.');
      return;
    }

    // field-by-field read of the row below: the timestamp id keeps new rows unique without a backend, sku
    // falls back from the ref code to the inventory field and then to a random 2-digit AET-HB- code, the
    // category cast papers over division labels that are not the item's union, price ships as a display
    // string beside rawPrice, the stockType bands (0 out, 10 or fewer low) ignore the editable alert
    // threshold, status is pinned to Active because this screen has no draft path, slot 1 supplies the hero
    // image with a canned photo behind it, copy fields take house defaults, rating and review count clear
    // parseFloat and parseInt guards so junk input cannot save as zero, the barcode fallback emits the
    // 890123 prefix plus seven random digits (a 13 digit EAN shape), and the chip arrays ship as built.
    const created: ProductItem = {
      id: `p-${Date.now()}`,
      name: productTitle.trim(),
      sku: refCode.trim() || skuCode.trim() || `AET-HB-${Math.floor(10 + Math.random() * 89)}`,
      salesVolume: 'New item',
      category: (categoryDivision as any) || 'Fashion & Apparel',
      price: `LKR ${retailNum.toLocaleString()}`,
      rawPrice: retailNum,
      compareAtPrice: compareNum,
      costPrice: costNum,
      margin: `${profitMarginPercent}% margin`,
      stockCount: totalStock,
      stockType: totalStock === 0 ? 'out' : totalStock <= 10 ? 'low' : 'in',
      stockLabel: `${totalStock} units`,
      status: 'Active',
      img: slots[0]?.img || '/src/assets/images/product_wool_overcoat_1792472408307.jpg',
      subtitle: subtitle || 'New product added to catalog.',
      description: fullDescription,
      brand: brand || 'Aéthos Atelier',
      classification: classification || categoryDivision,
      rating: parseFloat(starScore) || 5.0,
      reviewCount: parseInt(verifiedReviews, 10) || 1,
      socialProofText: socialProofBadge,
      barcode: barcode || `890123${Math.floor(1000000 + Math.random() * 8999999)}`,
      tags,
      collections,
    };

    // the list owns the catalog array, so this component only hands the row over and leaves
    onSave(created);
  };

  // ------------------------------------------------------------------ pinned crumb trail
  // the Products crumb reuses onCancel, so the trail leaves the screen exactly like the Discard button
  useCrumbs([{ label: 'Products', onClick: onCancel }, { label: 'Add new product' }]);

  // ------------------------------------------------------------------ render branches
  // one flat tree: left column carries the six editor cards, right column the preview, taxonomy, search listing and danger zone
  return (
    <div className="space-y-6 pb-16 animate-in fade-in duration-150">
      {/* Top Header matching Add_b05cebeb.png — the flow trail lives in the pinned bar above */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Add New Product
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage catalog items, pricing, inventory stock, and channel availability across Aéthos stores.
          </p>
        </div>

        {/* Action Buttons top right */}
        <div className="flex items-center gap-2.5 shrink-0 self-start md:self-auto">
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

      {/* ------------------------------------------------------------------ add / import tabs */}
      {/* Tabs Row matching Add_b05cebeb.png */}
      <div className="flex items-center gap-6 border-b border-slate-200 text-xs font-semibold pb-1">
        <button
          type="button"
          onClick={() => setActiveTab('add')}
          className={`pb-2.5 transition-colors cursor-pointer relative ${
            activeTab === 'add'
              ? 'text-[#094777] font-bold'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <span>Add new Product</span>
          {activeTab === 'add' && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#094777] rounded-full" />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            // the import tab has no panel of its own: it moves the underline and toasts
            setActiveTab('import');
            showToast('Excel template import selected.');
          }}
          className={`pb-2.5 transition-colors cursor-pointer relative ${
            activeTab === 'import'
              ? 'text-[#094777] font-bold'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <span>Import Excel</span>
          {activeTab === 'import' && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#094777] rounded-full" />
          )}
        </button>
      </div>

      {/* Main 2-Column Grid matching Add_b05cebeb.png */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ================= LEFT COLUMN (~65% / 8 cols) ================= */}
        <div className="lg:col-span-8 space-y-6">
          {/* ------------------------------------------------------------------ basic information card */}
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
                  placeholder=""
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
                    placeholder=""
                    className="w-full pl-3.5 pr-20 py-2.5 rounded-xl border border-slate-200 text-xs font-mono font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777] transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      // random 2-digit tail on the fixed AET-HB- prefix; it never touches the barcode field
                      const newCode = `AET-HB-${Math.floor(10 + Math.random() * 89)}`;
                      setRefCode(newCode);
                      showToast(`Generated code: ${newCode}`);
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
                placeholder=""
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777] transition-all"
              />
            </div>

            {/* Full Description with Rich Text Toolbar */}
            {/* the toolbar buttons are decorative; the textarea below holds plain markdown text */}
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
                placeholder=""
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

          {/* ------------------------------------------------------------------ media & upload handling */}
          {/* Card 2: MEDIA & GALLERY matching Add_b05cebeb.png */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-slate-800">
                <span className="w-2 h-2 rounded-xs bg-[#094777]" />
                <h3>Media & Gallery</h3>
              </div>
              {/* fixed capacity copy; the badge does not count the filled slots */}
              <span className="text-[11px] font-semibold text-slate-500">
                4 of 8 Slots Utilized
              </span>
            </div>

            {/* 4 Slots with Hero Image Badge matching Add_b05cebeb.png */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {slots.map((slot, idx) => (
                <div
                  key={slot.id}
                  onClick={() => {
                    // slot 1 gets its own sample asset, slots 2 to 4 share the second one
                    const sampleImg =
                      idx === 0
                        ? 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=600&q=80'
                        : 'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=600&q=80';
                    const newSlots = [...slots];
                    // the spread is shallow, so this write lands on the slot object already in state
                    newSlots[idx].img = newSlots[idx].img ? null : sampleImg;
                    setSlots(newSlots);
                    // the label counts slots from one while the array counts from zero
                    showToast(`Updated image slot ${idx + 1}`);
                  }}
                  className={`relative group aspect-square rounded-2xl flex flex-col items-center justify-center p-3 text-center transition-all cursor-pointer ${
                    idx === 0
                      ? 'border-2 border-[#094777] bg-white shadow-2xs'
                      : 'border-2 border-dashed border-sky-200 bg-sky-50/30 hover:bg-sky-50/60'
                  }`}
                >
                  {/* Hero Image Badge on Slot 1 */}
                  {/* index 0 is the hero by convention; the saved row reads slots[0] for its image */}
                  {idx === 0 && (
                    <span className="absolute top-2 left-2 bg-[#094777] text-white text-[10px] font-bold px-2 py-0.5 rounded shadow-xs">
                      Hero Image
                    </span>
                  )}

                  {slot.img ? (
                    <img
                      src={slot.img}
                      alt="Uploaded slot"
                      className="w-full h-full object-cover rounded-xl"
                    />
                  ) : (
                    <>
                      <div className="w-8 h-8 rounded-full bg-sky-100 text-sky-600 flex items-center justify-center mb-1.5 group-hover:scale-110 transition-transform">
                        <Plus className="w-4 h-4 stroke-[2.5]" />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-700">Primary Hero</span>
                    </>
                  )}
                </div>
              ))}
            </div>

            {/* Upload Dropzone */}
            <div
              onClick={() => {
                // the dropzone is a styled div with no file input behind it
                showToast('Asset dropzone activated. Select files to upload.');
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
          {/* Card 3: PRICING & MARGINS matching Add_b05cebeb.png */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-5">
            <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-slate-800 border-b border-slate-100 pb-3">
              <span className="w-2 h-2 rounded-xs bg-[#094777]" />
              <h3>Pricing & Margins</h3>
            </div>

            {/* 3 Price Inputs with LKR placeholder */}
            {/* free text fields: parseFloat stops at the first non-digit, so "85,000" reads as 85 */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Base Retail Price <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={basePrice}
                  onChange={(e) => setBasePrice(e.target.value)}
                  placeholder="LKR"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Compare-at (Original)
                </label>
                <input
                  type="text"
                  value={compareAtPrice}
                  onChange={(e) => setCompareAtPrice(e.target.value)}
                  placeholder="LKR"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Cost per Item (COGS)
                </label>
                <input
                  type="text"
                  value={costPrice}
                  onChange={(e) => setCostPrice(e.target.value)}
                  placeholder="LKR"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777]"
                />
              </div>
            </div>

            {/* Margin Analysis Banner */}
            {/* the headline margin and net profit here are fixed copy, not the derived figures */}
            <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-emerald-950">Margin Analysis</h4>
                  <p className="text-xs text-emerald-800 font-medium mt-0.5">
                    Profit Margin: <strong className="font-bold">57.1%</strong> • Net
                    Profit: <strong className="font-bold">LKR 48,500.00</strong> per unit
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

            {/* BNPL Installments matching Add_b05cebeb.png */}
            {/* the two provider switches store a preference only; no installment price is rendered */}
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
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-purple-700 tracking-tight">koko</span>
                    <span className="text-[10px] bg-purple-50 text-purple-700 font-semibold px-1.5 py-0.2 rounded">
                      3x Split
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
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-emerald-700 tracking-tight">
                      MintPay
                    </span>
                    <span className="text-[10px] bg-emerald-50 text-emerald-700 font-semibold px-1.5 py-0.2 rounded">
                      0% Fee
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
          {/* Card 4: INVENTORY & WAREHOUSING matching Add_b05cebeb.png */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-slate-800">
                <span className="w-2 h-2 rounded-xs bg-[#094777]" />
                <h3>Inventory & Warehousing</h3>
              </div>
              {/* badge copy equals the seeded hub plus depot total, but is not bound to it */}
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                84 in Stock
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
                  placeholder=""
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
                  placeholder=""
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-mono font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777]"
                />
              </div>
            </div>

            {/* Controls row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Track Inventory
                </span>
                <label className="flex items-center justify-between p-2.5 border border-slate-200 rounded-xl cursor-pointer bg-slate-50/50">
                  <span className="text-[11px] font-medium text-slate-600">Auto-decrement stock</span>
                  <input
                    type="checkbox"
                    checked={trackInventory}
                    onChange={(e) => setTrackInventory(e.target.checked)}
                    className="w-4 h-4 rounded text-[#094777]"
                  />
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
            {/* read-only rows: the two node counts that feed totalStock have no inputs in this card */}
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
                        <td className={`${T.td} text-slate-400`}>—</td>
                        <td className={`${T.tdTrail} text-slate-400`}>—</td>
                      </tr>
                      <tr className={T.row}>
                        <td className={`${T.td} font-medium text-slate-800`}>
                          <span className="flex items-center gap-2">
                            <Store className="w-4 h-4 text-slate-400 shrink-0" />
                            <span>Galle Fort Boutique & Depot</span>
                          </span>
                        </td>
                        <td className={`${T.td} text-slate-400`}>—</td>
                        <td className={`${T.tdTrail} text-slate-400`}>—</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          {/* ------------------------------------------------------------------ discount & promo generator card */}
          {/* Card 5: DISCOUNT & PROMOTIONAL GENERATOR matching Add_b05cebeb.png */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-5">
            <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-slate-800 border-b border-slate-100 pb-3">
              <span className="w-2 h-2 rounded-xs bg-[#094777]" />
              <h3>Discount & Promotional Generator</h3>
            </div>

            {/* 1. Strategy Type Radio */}
            {/* the strategy is stored for the operator's benefit; the blocks below render for all three */}
            <div>
              <span className="text-xs font-semibold text-slate-700 block mb-2">
                1. DISCOUNT STRATEGY TYPE
              </span>
              <div className="flex flex-wrap gap-4 text-xs font-medium text-slate-700">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="strategy_add"
                    checked={discountStrategy === 'percentage'}
                    onChange={() => setDiscountStrategy('percentage')}
                    className="text-[#094777]"
                  />
                  <span>Percentage (%)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="strategy_add"
                    checked={discountStrategy === 'fixed'}
                    onChange={() => setDiscountStrategy('fixed')}
                    className="text-[#094777]"
                  />
                  <span>Fixed Amount (LKR)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="strategy_add"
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
                          // chips store the bare number and rewrite the tag label in the same step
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
                      // typing the percentage rewrites the tag label, so manual label edits are lost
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
                  placeholder=""
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 mb-2"
                />
                {/* the picked hex is stored; the only place it reads back is this row's own ring highlight */}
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
                    placeholder=""
                    className="w-full pl-3.5 pr-20 py-2 rounded-xl border border-slate-200 text-xs font-mono font-bold text-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      // random 2-digit tail on the AETHOS-FLASH prefix; the code is not saved with the product
                      const generated = `AETHOS-FLASH${Math.floor(10 + Math.random() * 89)}`;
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
            {/* every tile in this panel is static copy, not the derived margin maths */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                  Live Margin & Profit Impact Summary
                </span>
                {/* the refresh is a toast only; the maths above already updates on every keystroke */}
                <button
                  type="button"
                  onClick={() => showToast('Margins refreshed.')}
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
                  <span className="text-sm font-bold text-slate-400 line-through block mt-0.5">
                    LKR 121,428.00
                  </span>
                </div>

                <div className="p-3 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-emerald-600 font-semibold uppercase block">
                    Customer Savings
                  </span>
                  <span className="text-sm font-bold text-emerald-600 block mt-0.5">
                    30% total savings
                  </span>
                </div>

                <div className="p-3 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-400 font-semibold uppercase block">
                    Revised Net Margin
                  </span>
                  <span className="text-sm font-bold text-slate-900 block mt-0.5">
                    + LKR 48,500 / unit
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* ------------------------------------------------------------------ variants & sku matrix card */}
          {/* Card 6: VARIANTS & SKU MATRIX WITH PRODUCT OPTIONS BUILDER matching Add_b05cebeb.png */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-slate-800">
                <span className="w-2 h-2 rounded-xs bg-[#094777]" />
                <h3>Variants & SKU Matrix</h3>
              </div>
              <button
                type="button"
                onClick={() => showToast('New option builder opened.')}
                className="text-xs font-semibold text-[#094777] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Option</span>
              </button>
            </div>

            {/* PRODUCT OPTIONS BUILDER Box */}
            <div className="bg-slate-50/60 border border-slate-200/90 rounded-2xl p-4 space-y-4">
              <div className="flex items-center justify-between text-xs border-b border-slate-200/70 pb-2.5">
                <span className="font-bold text-slate-800 tracking-wide">
                  PRODUCT OPTIONS BUILDER
                </span>
                <span className="text-[11px] text-slate-500 font-medium">
                  Configure Colorways, Sizes, and Materials
                </span>
              </div>

              {/* Option 1: Color / Finish */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-800">Option 1: Color / Finish</span>
                    <span className="text-[11px] text-slate-400">({colors.length} values defined)</span>
                  </div>
                  {/* the trash icon only toasts; this option block is fixed markup, not driven by state */}
                  <button
                    type="button"
                    onClick={() => showToast('Option 1 removed.')}
                    className="text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* chips are removed by array index, and the row is keyed by that same index */}
                <div className="flex flex-wrap items-center gap-2">
                  {colors.map((c, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700"
                    >
                      <span
                        style={{ backgroundColor: c.color }}
                        className={`w-3 h-3 rounded-full shrink-0 ${
                          c.border ? 'border border-slate-300' : ''
                        }`}
                      />
                      <span>{c.name}</span>
                      <button
                        type="button"
                        onClick={() => setColors(colors.filter((_, idx) => idx !== i))}
                        className="text-slate-400 hover:text-slate-700 cursor-pointer ml-0.5"
                      >
                        ×
                      </button>
                    </span>
                  ))}

                  {/* Enter and Add share one append path; a typed color always lands on the slate default swatch */}
                  {showAddColor ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        autoFocus
                        placeholder="Color name"
                        value={newColorName}
                        onChange={(e) => setNewColorName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && newColorName.trim()) {
                            setColors([...colors, { name: newColorName.trim(), color: '#64748b' }]);
                            setNewColorName('');
                            setShowAddColor(false);
                          }
                        }}
                        className="px-2 py-0.5 text-xs rounded border border-slate-300 w-24"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (newColorName.trim()) {
                            setColors([...colors, { name: newColorName.trim(), color: '#64748b' }]);
                            setNewColorName('');
                          }
                          setShowAddColor(false);
                        }}
                        className="text-xs text-[#094777] font-bold"
                      >
                        Add
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowAddColor(true)}
                      className="text-xs font-semibold text-[#094777] hover:underline cursor-pointer flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Color</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Option 2: Size / Dimension */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-800">Option 2: Size / Dimension</span>
                    <span className="text-[11px] text-slate-400">({sizes.length} values defined)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => showToast('Option 2 removed.')}
                    className="text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {sizes.map((s, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        // tapping a size makes it the only selected one, so the map rewrites every other chip
                        const newSizes = sizes.map((sz, idx) => ({
                          ...sz,
                          selected: idx === i,
                        }));
                        setSizes(newSizes);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        s.selected
                          ? 'bg-[#094777] text-white shadow-xs'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      <span>{s.name}</span>
                      <span
                        onClick={(e) => {
                          // the remove cross sits inside a chip button, so its tap must not also select the size
                          e.stopPropagation();
                          setSizes(sizes.filter((_, idx) => idx !== i));
                        }}
                        className="hover:text-rose-300 ml-0.5 cursor-pointer"
                      >
                        ×
                      </span>
                    </button>
                  ))}

                  {showAddSize ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        autoFocus
                        placeholder="Size name"
                        value={newSizeName}
                        onChange={(e) => setNewSizeName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && newSizeName.trim()) {
                            setSizes([...sizes, { name: newSizeName.trim(), selected: false }]);
                            setNewSizeName('');
                            setShowAddSize(false);
                          }
                        }}
                        className="px-2 py-0.5 text-xs rounded border border-slate-300 w-24"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (newSizeName.trim()) {
                            setSizes([...sizes, { name: newSizeName.trim(), selected: false }]);
                            setNewSizeName('');
                          }
                          setShowAddSize(false);
                        }}
                        className="text-xs text-[#094777] font-bold"
                      >
                        Add
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowAddSize(true)}
                      className="text-xs font-semibold text-[#094777] hover:underline cursor-pointer flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Size</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Bottom builder actions */}
              {/* every button here answers with a toast; none of them rewrite the rows below */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-200/80">
                <button
                  type="button"
                  onClick={() => showToast('Added custom option: Strap Style')}
                  className="text-xs font-semibold text-slate-700 hover:text-slate-900 flex items-center gap-1 cursor-pointer"
                >
                  <div className="w-4 h-4 rounded-full bg-slate-300 flex items-center justify-center text-slate-700 text-xs">
                    +
                  </div>
                  <span>Add Another Option (e.g. Strap Style, Monogramming)</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => showToast('Bulk price modal ready.')}
                    className="px-3 py-1.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Bulk Edit Price
                  </button>
                  <button
                    type="button"
                    onClick={() => showToast('Bulk inventory modal ready.')}
                    className="px-3 py-1.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Bulk Edit Inventory
                  </button>
                  <button
                    type="button"
                    onClick={() => showToast('Regenerated combinations matrix.')}
                    className="px-3 py-1.5 bg-[#0f172a] hover:bg-[#1e293b] text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer"
                  >
                    Regenerate Combinations
                  </button>
                </div>
              </div>
            </div>

            {/* Generated Variants Table */}
            {/* stock cells turn amber from a per-row flag, not from the low-stock threshold field */}
            <div className={T.scroll}>
              <table className={`${T.table} min-w-[620px]`}>
                <thead className={T.thead}>
                  <tr className={T.headRow}>
                    <th className={T.thLead}>
                      <CheckRow
                        on={variants.length > 0 && variants.every((v) => v.checked)}
                        onClick={() => {
                          // the lead box reads all-checked, so clicking it writes the inverse to every row at once
                          const next = !(variants.length > 0 && variants.every((v) => v.checked));
                          setVariants(variants.map((v) => ({ ...v, checked: next })));
                        }}
                        title="Select all variants"
                      />
                    </th>
                    <th className={T.th}>Variant Option</th>
                    <th className={T.th}>SKU</th>
                    <th className={T.th}>Price (LKR)</th>
                    <th className={T.thTrail}>Stock</th>
                  </tr>
                </thead>
                <tbody className={T.tbody}>
                  {variants.map((v, i) => (
                    <tr key={v.id} className={`${T.row} ${v.checked ? T.rowOn : ''}`}>
                      <td className={T.tdLead}>
                        <CheckRow
                          on={v.checked}
                          onClick={() => {
                            // single row flip; the copy is shallow, so this mutates the row held in state
                            const newVariants = [...variants];
                            newVariants[i].checked = !newVariants[i].checked;
                            setVariants(newVariants);
                          }}
                        />
                      </td>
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
                      <td className={`${T.td} font-mono text-slate-500`}>{v.sku}</td>
                      <td className={`${T.td} font-bold text-slate-900`}>{v.price}</td>
                      <td
                        className={`${T.tdTrail} font-bold ${
                          v.isOrangeStock ? 'text-amber-600' : 'text-slate-900'
                        }`}
                      >
                        {v.stock}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Matrix Footer */}
            {/* the permutation count is fixed copy; the table is never multiplied out from the chips */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100 text-xs">
              <span className="text-slate-500 font-medium">
                Displaying 4 active combinations out of 16 potential matrix permutations
              </span>
              <button
                type="button"
                onClick={() => {
                  // id and sku both key off the row count, so removing rows lets an id be handed out twice
                  const newVar = {
                    id: `v${variants.length + 1}`,
                    name: 'Custom Atelier Edition',
                    color: '#6366f1',
                    sku: `AET-HB-042-CUS-${variants.length + 1}`,
                    price: '95,000.00',
                    stock: 10,
                    checked: true,
                    isOrangeStock: false,
                  };
                  setVariants([...variants, newVar]);
                  showToast('Custom variant added.');
                }}
                className="px-3 py-1.5 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 font-semibold cursor-pointer"
              >
                + Add Custom Variant
              </button>
            </div>
          </div>
        </div>

        {/* ================= RIGHT COLUMN (~35% / 4 cols) ================= */}
        <div className="lg:col-span-4 space-y-6">
          {/* ------------------------------------------------------------------ storefront live preview */}
          {/* Card 1: STOREFRONT LIVE PREVIEW matching Add_b05cebeb.png */}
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

            {/* Reactive Product Card Mockup with Picture Wireframe */}
            {/* only the hero slot, title, subtitle and retail price are mirrored from the form */}
            <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-xs">
              <div className="relative aspect-4/3 bg-slate-200/70 overflow-hidden flex items-center justify-center">
                {/* the preview reads slot 1 only; the other three assets are not surfaced here */}
                {slots[0]?.img ? (
                  <img
                    src={slots[0].img}
                    alt="Preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-slate-400 flex flex-col items-center justify-center">
                    <ImageIcon className="w-16 h-16 stroke-[1.2]" />
                  </div>
                )}

                {/* Bookmark Button */}
                {/* decoration only; no state sits behind it and it saves nothing */}
                <button
                  type="button"
                  className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-white/90 backdrop-blur-xs flex items-center justify-center text-slate-700 shadow-xs cursor-pointer hover:bg-white"
                >
                  <Bookmark className="w-3.5 h-3.5" />
                </button>

                {/* Social Proof Pill on image */}
                {/* prints fixed copy; the badge input above edits socialProofText, which is only saved */}
                {showSocialProofPill && (
                  <div className="absolute bottom-2.5 left-2.5 bg-white/95 backdrop-blur-xs border border-slate-200/80 text-[10px] font-semibold text-slate-800 px-2 py-0.5 rounded-full flex items-center gap-1 shadow-xs">
                    <span>🛍</span>
                    <span>1,256+ bought this item</span>
                  </div>
                )}

                {/* Simulate Out of Stock Overlay */}
                {/* preview-only dimmer; the stock count that gets saved is untouched by it */}
                {simulateOutOfStock && (
                  <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center">
                    <span className="bg-rose-600 text-white font-bold text-xs px-3 py-1 rounded-full uppercase tracking-wider shadow-lg">
                      Out of Stock
                    </span>
                  </div>
                )}
              </div>

              {/* Product Info in Mockup */}
              {/* title and subtitle print demo copy until the form fields carry text */}
              <div className="p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900 truncate">
                    {productTitle || 'Perfume UNDER SKIN'}
                  </h4>
                  {/* score and review count are hardcoded here, unlike the rating inputs in the form */}
                  <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-700 shrink-0">
                    <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                    <span>4.5</span>
                    <span className="text-slate-400">(128)</span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                  {subtitle || 'The bright tobacco-smokey perfume with a light beady, sweet base and...'}
                </p>

                <div className="pt-2 flex items-center justify-between">
                  <div>
                    {/* blank retail prints the canned 25,000; typed text goes straight through parseFloat */}
                    <span className="text-xs font-bold text-slate-900">
                      LKR {basePrice ? parseFloat(basePrice).toLocaleString() : '25,000'}
                    </span>
                  </div>
                </div>

                {/* inert storefront chrome inside the preview card: no handler behind cart or buy-now */}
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
            {/* only the social proof pill and the out-of-stock dimmer have render branches in the card above */}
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
          {/* Card 2: ORGANIZATION & TAXONOMY matching Add_b05cebeb.png */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-4">
            <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-slate-800 border-b border-slate-100 pb-3">
              <span className="w-2 h-2 rounded-xs bg-[#094777]" />
              <h3>Organization & Taxonomy</h3>
            </div>

            {/* the division drives the saved category and back-fills classification when that field is blank */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Category Division
              </label>
              <select
                value={categoryDivision}
                onChange={(e) => setCategoryDivision(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 bg-white"
              >
                <option value="Fashion">Fashion</option>
                <option value="Home & Living">Home & Living</option>
                <option value="Groceries & Pantry">Groceries & Pantry</option>
                <option value="Electronics & Wearables">Electronics & Wearables</option>
                <option value="Beauty & Fragrance">Beauty & Fragrance</option>
              </select>
            </div>

            {/* Associated Collections */}
            {/* chips are removed by array index; Enter and Add share the same trimmed append */}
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
            {/* every tag is normalized to a leading # before it joins the chip row */}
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

          {/* ------------------------------------------------------------------ danger zone */}
          {/* Card 3: DANGER ZONE matching Add_b05cebeb.png */}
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
              onClick={() => {
                // nothing was inserted yet, so a delete here is just the leave-screen path with a scarier label
                onCancel();
                showToast('Draft product discarded.');
              }}
              className="w-full py-2.5 bg-[#ba1a1a] hover:bg-[#991515] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete Product Permanently</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
