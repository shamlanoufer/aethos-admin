// bannerData.ts is the single source of truth for the Banners studio (Banners.tsx): the page list,
// size presets, per-page default banners, section builders and the asset-key scheme all live here.
// Contract: only the Homepage ships a fixed slot grid - every other page opens with one hero band
// whose banner count and sizes the operator changes freely, bounded by MIN_BANNER/MAX_BANNER px and MAX_PAGE_BANNERS.
import bagsHero from '../assets/images/cat_bags_hero.png';
import blackFriday from '../assets/images/col_black_friday.png';
import fallLuxury from '../assets/images/col_fall_luxury.png';
import holidayPreview from '../assets/images/col_holiday_preview.png';
import lunarNewYear from '../assets/images/col_lunar_new_year.png';
import midsummer from '../assets/images/col_midsummer_horizon.png';
import navratri from '../assets/images/col_navratri.png';
import springLuxe from '../assets/images/col_spring_luxe.png';
import summerClearance from '../assets/images/col_summer_clearance.png';
import winterSolstice from '../assets/images/col_winter_solstice.png';
import crossbody from '../assets/images/prod_crossbody_pouch.png';
import satchel from '../assets/images/prod_satchel_bag.png';
import tote from '../assets/images/prod_tote_bag.png';
import weekender from '../assets/images/prod_weekender_bag.png';
import matcha from '../assets/images/product_matcha_jar_1792472407247.jpg';
import perfume from '../assets/images/product_perfume_bottle_1792472406969.jpg';
import flask from '../assets/images/product_thermal_flask_1792472407419.jpg';
import smartWatch from '../assets/images/product_smart_watch_1792472406675.jpg';
import overcoat from '../assets/images/product_wool_overcoat_1792472408307.jpg';

// ------------------------------------------------------------------ studio constants and formatters

/** Mock 'just now' clock stamped onto every freshly staged upload's timestamp. */
export const BANNER_NOW = '14:22';

/** Which device layout a banner is being authored or previewed for. */
export type Variant = 'desktop' | 'mobile';

/** Hard upload ceiling for a single banner image, in bytes (8 MB). */
export const MAX_BYTES = 8 * 1024 * 1024;

/** Human byte size: MB to one decimal at or above 1 MiB, otherwise whole KB (never rounds to 0 KB). */
export const fmtBytes = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

// ------------------------------------------------------------------ slot model

/** Advertisement rotation a slot drives: caption, number of slides and the optional link label beneath them. */
export interface Showcase {
  label: string;
  items: number;
  link?: string;
  /** Where the slides sit relative to the slot's own image; the studio falls back to 'after the lead banner'. */
  note?: string;
}

/** Action bar under a vertical tower: either a targeting-rules filter or a cache-control readout, chosen by `kind`. */
export interface SlotFooter {
  kind: 'rules' | 'cache';
  label: string;
  chip: string;
  statLabel: string;
  statValue: string;
  action: string;
}

/** One banner frame in the studio grid: its identity, copy and drop-zone text, plus the decorations (focal point, rotation, footer) it may carry. */
export interface Slot {
  key: string;
  title: string;
  note?: string;
  hint?: string;
  size: string;
  drop: string;
  tall?: boolean;
  compact?: boolean;
  /** Width ÷ height of the frame, so hand-sized banners draw their own aspect ratio in the studio. */
  aspect?: number;
  focal?: boolean;
  showcase?: Showcase;
  tiles?: number;
  footer?: SlotFooter;
}

/** The five grid shapes the homepage reference layout is assembled from. */
export type SectionKind = 'single' | 'pair' | 'masonry' | 'strip' | 'verticals';

/** A horizontal band of the studio: one grid shape plus the slots that fill it. */
export interface Section {
  key: string;
  kind: SectionKind;
  slots: Slot[];
}

/** A storefront page the studio designs banners for, shown as a card on the landing grid. */
export interface BannerPage {
  key: string;
  name: string;
  photo: string;
  path: string;
  blurb: string;
}

// Shared display strings reused across the reference grid: desktop (1600x500) and mobile (750x1334) size labels, plus the two drop-zone captions.
const D = '1600 × 500 px';
const M = '750 × 1334 px';
const DROP_D = 'Drop desktop hero asset here';
const DROP_M = 'Drop mobile asset here';

// The hero is a carousel like every other rotatable slot, but it ships with no extra slides: the dropped
// hero image plays alone until the operator appends creatives beneath it, so `items` starts at 0.
const HERO_ROTATION: Showcase = { label: 'Hero carousel slides', items: 0, note: 'rotate after the hero image' };

// ------------------------------------------------------------------ homepage (reference layout)

// The fixed desktop homepage grid: hero, promo pair, 5-tile category bento (tiles 6 and 7 render compact), package strip, two vertical towers.
const HOME_DESKTOP: Section[] = [
  {
    key: 'hero',
    kind: 'single',
    slots: [
      {
        key: 'primary-hero',
        title: 'Primary Hero Banner',
        hint: 'Storefront Top Hero Carousel • Default 1600 × 500 px aspect ratio',
        size: D,
        drop: DROP_D,
        focal: true,
        showcase: HERO_ROTATION,
      },
    ],
  },
  {
    key: 'features',
    kind: 'pair',
    slots: [
      {
        key: 'main-feature',
        title: 'Main Feature Hero',
        size: D,
        drop: DROP_D,
        showcase: { label: 'Advertisement rotation', items: 6, link: 'Select Collection' },
      },
      {
        key: 'curated-capsule',
        title: 'Curated Capsule',
        size: D,
        drop: DROP_D,
        showcase: { label: 'Capsule ad rotation', items: 4 },
      },
    ],
  },
  {
    key: 'categories',
    kind: 'masonry',
    slots: [4, 5, 6, 7, 8].map((n) => ({
      key: `category-${n}`,
      title: 'Category',
      size: D,
      drop: DROP_D,
      compact: n === 6 || n === 7,
    })),
  },
  {
    key: 'packages',
    kind: 'strip',
    slots: [
      {
        key: 'packages-hero',
        title: 'Packages',
        hint: 'Storefront Top Hero Carousel • Default 1600 × 500 px aspect ratio',
        size: D,
        drop: DROP_D,
        tiles: 10,
      },
    ],
  },
  {
    key: 'verticals',
    kind: 'verticals',
    slots: [
      {
        key: 'trending-now',
        title: 'Trending Now',
        note: ', thoughtfully grouped.',
        hint: 'Vertical editorial anchor card • Left column tower',
        size: D,
        drop: DROP_D,
        tall: true,
        footer: {
          kind: 'rules',
          label: 'Target filter tag',
          chip: '#AutumnTrendline',
          statLabel: 'Live products filtered',
          statValue: '38 items',
          action: 'Change Rules',
        },
      },
      {
        key: 'new-arrivals',
        title: 'New Arrivals',
        hint: 'Right-aligned launch highlight vertical slot',
        size: D,
        drop: DROP_D,
        tall: true,
        footer: {
          kind: 'cache',
          label: 'Target collection',
          chip: 'Arrivals • Fall drop #2',
          statLabel: 'Cache expiry',
          statValue: '24 hrs',
          action: 'Clear Edge Cache',
        },
      },
    ],
  },
];

// Mobile homepage: hero and feature collapse to single bands, the category bento reuses HOME_DESKTOP's tiles, and the two desktop towers become separate trending/discounted ad bands.
const HOME_MOBILE: Section[] = [
  {
    key: 'm-hero',
    kind: 'single',
    slots: [
      {
        key: 'primary-hero',
        title: 'Primary Hero Banner',
        hint: 'Vertical editorial anchor card • Left column tower',
        size: M,
        drop: DROP_M,
        tall: true,
        showcase: HERO_ROTATION,
      },
    ],
  },
  {
    key: 'm-feature',
    kind: 'single',
    slots: [
      {
        key: 'main-feature',
        title: 'Main Feature Hero',
        size: M,
        drop: DROP_M,
        showcase: { label: 'Advertisement rotation', items: 6, link: 'Select Collection' },
      },
    ],
  },
  {
    key: 'm-categories',
    kind: 'masonry',
    slots: HOME_DESKTOP[2].slots.map((s) => ({ ...s, size: M, drop: DROP_M, compact: false })),
  },
  {
    key: 'm-packages',
    kind: 'single',
    slots: [
      { key: 'packages-hero', title: 'Packages', size: M, drop: DROP_M, showcase: { label: 'Package ad rotation', items: 4, link: 'Select Collection' } },
    ],
  },
  {
    key: 'm-trending',
    kind: 'single',
    slots: [
      {
        key: 'trending-items',
        title: 'Trending Items',
        size: M,
        drop: DROP_M,
        showcase: { label: 'Trending ad rotation', items: 4, link: 'Select Collection' },
      },
    ],
  },
  {
    key: 'm-discounted',
    kind: 'single',
    slots: [
      {
        key: 'discounted-items',
        title: 'Discounted Items',
        size: M,
        drop: DROP_M,
        showcase: { label: 'Markdown ad rotation', items: 4, link: 'Select Collection' },
      },
    ],
  },
];

// ------------------------------------------------------------------ banner sizing model

/** A banner's pixel width and height for one variant. */
export interface BannerSize {
  w: number;
  h: number;
}

/** A banner the operator owns: one asset key, a desktop size and a mobile size. */
export interface BannerCfg {
  key: string;
  title: string;
  band: string;
  d: BannerSize;
  m: BannerSize;
}

/** Banner size as display text with US thousands grouping, e.g. '1,600 × 500 px'. */
export const fmtSize = (s: BannerSize) => `${s.w.toLocaleString('en-US')} × ${s.h.toLocaleString('en-US')} px`;

/** Sizes the studio offers when a banner is placed. Anything else is typed in as a custom pair. */
export const SIZE_PRESETS: { label: string; d: BannerSize; m: BannerSize }[] = [
  { label: 'Hero takeover', d: { w: 1600, h: 500 }, m: { w: 750, h: 1334 } },
  { label: 'Slim band', d: { w: 1600, h: 300 }, m: { w: 750, h: 320 } },
  { label: 'Square feature', d: { w: 900, h: 900 }, m: { w: 750, h: 750 } },
  { label: 'Tall tower', d: { w: 700, h: 1000 }, m: { w: 750, h: 1100 } },
  { label: 'Wide strip', d: { w: 1600, h: 700 }, m: { w: 750, h: 900 } },
];

/** Smallest side the studio accepts for a banner, in px (also the fallback for a blank/NaN size field). */
export const MIN_BANNER = 240;
/** Largest side the studio accepts for a banner, in px; resizeBanner clamps both width and height to it. */
export const MAX_BANNER = 2400;
/** Ceiling on how many banners an operator can place on a single page. */
export const MAX_PAGE_BANNERS = 8;

/** Listing pages open with exactly one hero band — only the homepage ships a full grid. */
const PAGE_BAND: Record<string, string> = {
  product: 'Product detail top band',
  categories: 'Category landing hero',
  'sub-category': 'Sub-category landing hero',
  collections: 'Collection index takeover',
  'sub-collection': 'Collection landing takeover',
  packages: 'Packages index hero',
  cart: 'Cart and checkout announcement band',
};

/** True for the Homepage, the only page whose slots come from the fixed reference grid instead of operator-placed banners. */
export const isHomepage = (pageKey: string) => pageKey === 'home';

/** The single default hero a listing page opens with, or [] for the Homepage which is built from the fixed grid. */
export function defaultBanners(pageKey: string): BannerCfg[] {
  const band = PAGE_BAND[pageKey];
  // 'home' has no PAGE_BAND entry, so it returns [] here and is drawn from HOME_DESKTOP/HOME_MOBILE instead.
  if (!band) return [];
  return [{ key: 'primary-hero', title: 'Primary Hero Banner', band, d: { w: 1600, h: 500 }, m: { w: 750, h: 1334 } }];
}

/** A freshly placed banner: a slim band until the operator restyles it. */
export function newBanner(pageKey: string, ordinal: number): BannerCfg {
  // Key and title are positional: the caller passes ordinal = current banner count + 1.
  return {
    key: `${pageKey}-band-${ordinal}`,
    title: `Banner ${ordinal}`,
    band: PAGE_BAND[pageKey] ?? 'Page banner',
    d: { w: 1600, h: 300 },
    m: { w: 750, h: 320 },
  };
}

/** Every placed banner is its own single-slot section, drawn at the size the operator chose. */
export function bannerSections(cfgs: BannerCfg[], variant: Variant): Section[] {
  return cfgs.map((c, i) => {
    // Read the size for the active variant (d = desktop, m = mobile) once and reuse it for the label and aspect.
    const size = variant === 'desktop' ? c.d : c.m;
    // The lead band keeps the generic hero drop caption; bands below it name the banner they belong to.
    return {
      key: `band-${c.key}`,
      kind: 'single' as SectionKind,
      slots: [
        {
          key: c.key,
          title: c.title,
          hint: `${c.band} • ${fmtSize(size)} aspect ratio`,
          size: fmtSize(size),
          drop: i === 0 ? (variant === 'desktop' ? DROP_D : DROP_M) : `Drop ${variant} asset for ${c.title} here`,
          focal: true,
          aspect: size.w / size.h,
          // Only the band that opens the page is the hero carousel; campaign bands below it stay single-shot.
          showcase: i === 0 ? HERO_ROTATION : undefined,
        },
      ],
    };
  });
}

// ------------------------------------------------------------------ pages

/** The storefront pages offered as cards on the studio landing grid, each with a representative photo and its route path. */
export const PAGES: BannerPage[] = [
  {
    key: 'home',
    name: 'Homepage',
    photo: bagsHero,
    path: '/',
    blurb: 'Main above-the-fold carousel showcasing seasonal drops, sitewide discounts, and featured collections.',
  },
  {
    key: 'product',
    name: 'Product Page',
    photo: matcha,
    path: '/product/:slug',
    blurb: 'One hero band opens every product detail page. Place more below it at whatever size the campaign needs.',
  },
  {
    key: 'categories',
    name: 'Categories Page',
    photo: navratri,
    path: '/categories',
    blurb: 'The department index hero, plus any campaign bands the merchandiser adds above the category grid.',
  },
  {
    key: 'sub-category',
    name: 'Sub-Category Page',
    photo: summerClearance,
    path: '/categories/:slug',
    blurb: 'The hero band that opens a single department browse page, sized per campaign.',
  },
  {
    key: 'collections',
    name: 'Collections Page',
    photo: fallLuxury,
    path: '/collections',
    blurb: 'The collection index takeover, plus any campaign bands the merchandiser adds above the collection grid.',
  },
  {
    key: 'sub-collection',
    name: 'Sub-Collection Page',
    photo: midsummer,
    path: '/collections/:slug',
    blurb: 'The hero band that opens a single collection page, sized per campaign.',
  },
  {
    key: 'packages',
    name: 'Packages Page',
    photo: holidayPreview,
    path: '/packages',
    blurb: 'The packages index hero plus any gifting bands placed above or below the capsule grid.',
  },
  {
    key: 'cart',
    name: 'Cart & Checkout Page',
    photo: winterSolstice,
    path: '/cart',
    blurb: 'The announcement band above the cart lines, plus any trust or shipping nudges placed below it.',
  },
];

/** Towers advertise like the promo pair: the lead banner opens the rotation and the frames behind it follow. */
const withRotation = (s: Slot): Slot =>
  s.showcase || s.tiles ? s : { ...s, showcase: { label: `${s.title} ad rotation`, items: 4, link: 'Select Collection' } };

/** The homepage ships the full reference grid; every other page opens with its single default hero. */
export function sectionsFor(pageKey: string, variant: Variant): Section[] {
  if (!isHomepage(pageKey)) return bannerSections(defaultBanners(pageKey), variant);
  const sections = variant === 'desktop' ? HOME_DESKTOP : HOME_MOBILE;
  // Only the vertical towers get ad rotations grafted on; every other section renders exactly as authored.
  return sections.map((sec) => (sec.kind === 'verticals' ? { ...sec, slots: sec.slots.map(withRotation) } : sec));
}


// ------------------------------------------------------------------ focal + collections

/** Named focal points offered for a banner; the '(W% H%)' in each label is what focalCss extracts. */
export const FOCAL_OPTIONS = [
  'Center (50% 50%)',
  'Top left (0% 0%)',
  'Top center (50% 0%)',
  'Top right (100% 0%)',
  'Center left (0% 50%)',
  'Center right (100% 50%)',
  'Bottom left (0% 100%)',
  'Bottom center (50% 100%)',
];

/** Pull a '(W% H%)' pair out of a FOCAL_OPTIONS label as a CSS object-position value. */
export const focalCss = (label: string) => {
  // Matches the first percentage pair in the label; a label without one falls back to centered below.
  const m = label.match(/\((\d+)% (\d+)%\)/);
  return m ? `${m[1]}% ${m[2]}%` : '50% 50%';
};

/** A collection a slot's ad rotation can be bound to: display name, code line, item count and thumbnail. */
export interface CollectionPick {
  name: string;
  sub: string;
  items: number;
  image: string;
}

/** Pickable collections shown in the 'Select Collection' modal that binds a slot's advertisement rotation. */
export const COLLECTION_PICKS: CollectionPick[] = [
  { name: 'Fall Luxury Curation', sub: 'COL-9102-VAL • Split takeover editorial', items: 58, image: fallLuxury },
  { name: 'Navratri Festive Specials', sub: 'COL-7740-DIW • Curated rail carousel', items: 76, image: navratri },
  { name: 'Cyber Monday Flash', sub: 'COL-8824-CYBER • Takeover flash grid', items: 142, image: blackFriday },
  { name: 'Midsummer Horizon', sub: 'COL-3311-SUM • Seasonal hero rail', items: 34, image: midsummer },
  { name: 'Holiday Preview Edit', sub: 'COL-5590-HOL • Gifting takeover', items: 41, image: holidayPreview },
  { name: 'Winter Solstice Flash', sub: 'COL-6552-SUM • High velocity banner rail', items: 24, image: winterSolstice },
];

// ------------------------------------------------------------------ assets

/** One uploaded banner image and its provenance: source url, filename, byte size, natural px and upload timestamp. */
export interface BannerAsset {
  key: string;
  src: string;
  name: string;
  bytes: number;
  w: number;
  h: number;
  at: string;
}

/** The key an asset is stored under, composed from page, slot and variant as 'page|slot|variant'. */
export const assetKey = (page: string, slot: string, variant: Variant) => `${page}|${slot}|${variant}`;

/** How many advertisement slides a slot rotates through by default. The studio lets an operator append more. */
export const slideBase = (slot: Slot) => slot.tiles ?? slot.showcase?.items ?? 0;

/** Assets already deployed on the storefront — the phone and storefront previews render these until a draft replaces them. */
export function initialLive(): Record<string, BannerAsset> {
  // Factory for a seeded asset; note it stamps the asset's own key field as the desktop variant.
  const live = (page: string, slot: string, src: string, name: string, w: number, h: number, at: string): BannerAsset => ({
    key: assetKey(page, slot, 'desktop'),
    src,
    name,
    bytes: Math.round(1.2 * 1024 * 1024),
    w,
    h,
    at,
  });
  // Map keys are the mobile lookups, so the phone preview shows seeded creatives before any upload.
  return {
    [assetKey('home', 'primary-hero', 'mobile')]: live('home', 'primary-hero', bagsHero, 'nov-winter-hero-desktop.png', 1600, 500, '24 Oct, 09:12'),
    [assetKey('home', 'category-4', 'mobile')]: live('home', 'category-4', holidayPreview, 'cat-gifting.png', 750, 1334, '24 Oct, 09:12'),
    [assetKey('home', 'category-5', 'mobile')]: live('home', 'category-5', smartWatch, 'cat-tech.png', 750, 1334, '24 Oct, 09:12'),
    [assetKey('home', 'category-6', 'mobile')]: live('home', 'category-6', midsummer, 'cat-home.png', 750, 1334, '24 Oct, 09:12'),
    [assetKey('home', 'category-7', 'mobile')]: live('home', 'category-7', overcoat, 'cat-fashion.png', 750, 1334, '24 Oct, 09:12'),
    [assetKey('home', 'main-feature', 'mobile')]: live('home', 'main-feature', perfume, 'capsule-perfume.png', 750, 1334, '22 Oct, 17:40'),
    [assetKey('product', 'primary-hero', 'mobile')]: live('product', 'primary-hero', matcha, 'product-hero.png', 750, 1334, '21 Oct, 11:04'),
    [assetKey('packages', 'primary-hero', 'mobile')]: live('packages', 'primary-hero', holidayPreview, 'packages-hero.png', 750, 1334, '20 Oct, 08:55'),
  };
}

// ------------------------------------------------------------------ storefront chrome (static storefront data)

/** Storefront top-bar tab labels rendered by the site preview. */
export const STORE_NAV = ['Home', 'Categories', 'Collections', 'Packages', 'Profile'];

/** Category filter chips shown above the storefront product grid. */
export const STORE_CHIPS = ['All', 'Electronics', 'Home & Living', 'Beauty & Wellness', 'Fashion'];

/** A mock storefront product: price/was in LKR (was is the struck-through original), rating out of 5, reviews/buyers as counts, wallet flagging the savings badge. */
export interface StoreProduct {
  name: string;
  blurb: string;
  price: number;
  was?: number;
  rating: number;
  reviews: number;
  img: string;
  buyers: number;
  wallet?: boolean;
}

/** Seeded storefront products; the preview slices these into its trending, discounted and grid bands. */
export const STORE_PRODUCTS: StoreProduct[] = [
  { name: 'Ceremonial Matcha Tin', blurb: 'Stone-ground first-harvest matcha with delicate earthy notes, velvety texture and a naturally sweet finish.', price: 25000, rating: 4.5, reviews: 128, img: matcha, buyers: 1256, wallet: true },
  { name: 'Amber Oud Eau de Parfum', blurb: 'A warm amber-oud base layered with smoked vanilla — the house scent of the autumn fragrance wall.', price: 18500, rating: 4.5, reviews: 96, img: perfume, buyers: 980 },
  { name: 'Pulse Smartwatch Series 7', blurb: 'AMOLED always-on display, 14-day battery and island-wide delivery on every colourway.', price: 96000, was: 112000, rating: 4.5, reviews: 214, img: smartWatch, buyers: 2410, wallet: true },
  { name: 'AURA Vacuum Flask 750 ml', blurb: 'Double-walled steel that holds heat for 12 hours — the desk companion that never sweats.', price: 8900, rating: 4.5, reviews: 63, img: flask, buyers: 740 },
  { name: 'Wool Blend Overcoat', blurb: 'A tailored grey wool blend cut for layering over knitwear through the hill-country season.', price: 42000, was: 58000, rating: 4.5, reviews: 37, img: overcoat, buyers: 512, wallet: true },
  { name: 'Maroon Leather Satchel', blurb: 'Full-grain vegetable-tanned satchel with a brass clasp and a hand-burnished edge.', price: 34500, rating: 4.5, reviews: 148, img: satchel, buyers: 1120 },
  { name: 'Structured Tote in Black', blurb: 'Holds a 14-inch laptop and still stands up on its own. Lined, reinforced, quietly capacious.', price: 29900, was: 34000, rating: 4.5, reviews: 89, img: tote, buyers: 860, wallet: true },
  { name: 'Olive Weekender Bag', blurb: 'A two-night bag in waxed olive canvas with a separate shoe compartment.', price: 38000, was: 44000, rating: 4.5, reviews: 52, img: weekender, buyers: 430 },
  { name: 'Cream Crossbody Pouch', blurb: 'The everyday pouch — card slots, a zip coin pocket and a strap that adjusts one-handed.', price: 15750, was: 18500, rating: 4.5, reviews: 74, img: crossbody, buyers: 690 },
  { name: 'Fall Luxury Gift Set', blurb: 'Maroon ribbon, gold-foiled cartons and four considered minis in one ready-to-give box.', price: 21000, rating: 4.5, reviews: 41, img: fallLuxury, buyers: 380, wallet: true },
  { name: 'Winter Solstice Brew Can', blurb: 'Small-batch cold brew canned at peak — six to a sleeve, no bitterness on day three.', price: 4200, rating: 4.5, reviews: 168, img: winterSolstice, buyers: 1980 },
  { name: 'Spring Luxe Skincare Duo', blurb: 'The SPF and the serum that sell out together, bundled for the clear-sky months.', price: 16400, was: 19000, rating: 4.5, reviews: 122, img: springLuxe, buyers: 1450 },
];

/** A category tile: display label plus its thumbnail image. */
export interface StoreCategory {
  label: string;
  img: string;
}

/** Category tiles rendered across the storefront category grid and the Featured Collections bento. */
export const STORE_CATEGORIES: StoreCategory[] = [
  { label: 'All Categories', img: holidayPreview },
  { label: 'Electronics', img: blackFriday },
  { label: 'Home & Living', img: midsummer },
  { label: 'Fashion', img: bagsHero },
  { label: 'Beauty & Wellness', img: springLuxe },
  { label: 'Sports & Outdoor', img: weekender },
  { label: 'Kids & Baby', img: navratri },
  { label: 'Combo & Gift Sets', img: fallLuxury },
  { label: 'Groceries & Essentials', img: summerClearance },
  { label: 'Books & Stationery', img: lunarNewYear },
];

/** A bundle card: price/was in LKR, imgs stacked with `extra` counting the items hidden behind them, badge marking 'new' or 'out' of stock. */
export interface StorePackage {
  name: string;
  story: string;
  price: number;
  was: number;
  imgs: string[];
  extra: number;
  badge?: 'new' | 'out';
}

/** Seeded bundle offers shown in the storefront Packages band. */
export const STORE_PACKAGES: StorePackage[] = [
  { name: 'The Everyday Matcha Ritual', story: 'The refined ceremonial matcha with delicate earthy notes, velvety texture and a naturally sweet finish.', price: 25000, was: 29500, imgs: [matcha, flask, winterSolstice], extra: 2, badge: 'new' },
  { name: 'Weekend Escape Kit', story: 'Two nights packed properly — the weekender, a crossbody pouch and the flask that keeps up.', price: 46500, was: 52000, imgs: [weekender, crossbody, midsummer], extra: 3 },
  { name: 'Desk Reset Bundle', story: 'The watch, the flask and the cable set that turn a cluttered desk into a working one.', price: 33000, was: 37500, imgs: [smartWatch, flask, blackFriday], extra: 1, badge: 'out' },
  { name: 'Festive Gifting Crate', story: 'A full shelf of festive minis, ribboned and boxed — ready for the first handover of the season.', price: 27900, was: 34000, imgs: [fallLuxury, holidayPreview, navratri], extra: 4 },
];

/** Link columns rendered in the storefront footer. */
export const FOOTER_COLS = [
  { title: 'Shop', links: ['Products', 'Categories', 'Collections', 'Packages', 'New Arrivals', 'Clearance'] },
  { title: 'Customer Care', links: ['Track My Order', 'Help Centre', 'Shopping', 'Returns', 'Contact Us'] },
  { title: 'Company', links: ['About Aethos', 'All Products', 'Careers', 'Privacy', 'Terms'] },
];

/** Editorial fallbacks so the storefront reads as a live page before any banner is uploaded. */
export const STORE_FALLBACK = {
  hero: bagsHero,
  feature: overcoat,
  capsule: perfume,
  categories: [midsummer, fallLuxury, springLuxe, crossbody, smartWatch],
  strip: winterSolstice,
  trending: matcha,
  arrivals: summerClearance,
  cta: lunarNewYear,
};
