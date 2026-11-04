// Site content module: the storefront's static pages (policies, FAQ, About, Contact) and their blocks.
// Everything the operator edits here lives in React state; this file is the seed and the pure helpers only.

/** Page family drives the list filter and the preview chrome: legal text, plain content, Q&A, or contact details. */
export type PageKind = 'policy' | 'content' | 'faq' | 'contact';

/** A page is live on the storefront only when published; drafts are invisible to shoppers but keep their slug. */
export type PageStatus = 'published' | 'draft';

/** Block families the editor can place. Each renders one storefront element in the preview column. */
export type BlockType = 'heading' | 'paragraph' | 'list' | 'steps' | 'qa' | 'cta';

/**
 * One authored block. `text` carries the prose for heading/paragraph/cta; `items` carries the bullets, numbered
 * steps or question/answer pairs for the list, steps and qa families. A block always uses one or the other.
 */
export interface PageBlock {
  id: string;
  type: BlockType;
  text: string;
  items: { q: string; a: string }[];
}

/** One stored revision. Saves append to the front so the editor can show who changed what and when. */
export interface PageRevision {
  at: string;
  by: string;
  note: string;
}

export interface StaticPage {
  id: string;
  title: string;
  /** Storefront path segment. Built from the title, editable, validated on the way to publish. */
  slug: string;
  kind: PageKind;
  status: PageStatus;
  /** Footer linkage: a page that is linked from the storefront footer cannot simply vanish while published. */
  inFooter: boolean;
  blocks: PageBlock[];
  revisions: PageRevision[];
}

/** Frozen clock for this module; stamps read "Today, hh:mm UTC" so chained edits inside one session stay ordered. */
export const PAGES_NOW = Date.UTC(2026, 9, 24, 9, 5);

/** One minute, used to advance each revision stamp past the last so two saves never collide on the same minute. */
const MIN = 60_000;

/** Renders the module clock as an operator-readable stamp `offsetMin` minutes after it. */
export const pagesStamp = (offsetMin: number) => {
  const d = new Date(PAGES_NOW + offsetMin * MIN);
  return `Today, ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
};

/**
 * Lower-case URL slug. Keeps the charset honest by dropping everything a path segment cannot hold, then collapsing
 * runs of hyphens so "T && C" cannot produce a double dash the storefront router would not resolve.
 */
export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** Block metadata: the label the editor lists and the accent used in both columns. */
export const BLOCK_META: Record<BlockType, { label: string; hint: string; usesText: boolean; usesItems: boolean }> = {
  heading: { label: 'Section heading', hint: 'One line shoppers scan for', usesText: true, usesItems: false },
  paragraph: { label: 'Paragraph', hint: 'Plain prose, no markup', usesText: true, usesItems: false },
  list: { label: 'Bullet list', hint: 'Short items, one per line', usesText: false, usesItems: true },
  steps: { label: 'Numbered steps', hint: 'Order matters - a process the shopper follows', usesText: false, usesItems: true },
  qa: { label: 'Question & answer', hint: 'Accordion item on the FAQ page', usesText: false, usesItems: true },
  cta: { label: 'Call to action', hint: 'The line that points at support or checkout', usesText: true, usesItems: false },
};

// ------------------------------------------------------------------ seed pages

/** Shorthand so the seeds below stay readable: an id, a family, and its authored content. */
const blk = (id: string, type: BlockType, text = '', items: { q: string; a: string }[] = []): PageBlock => ({
  id,
  type,
  text,
  items,
});

/** The seven pages a launch storefront actually needs. Copy is written for a Sri Lankan cart: LKR, PayHere, COD. */
export const initialPages = (): StaticPage[] => [
  {
    id: 'pg-return',
    title: 'Return & Refund Policy',
    slug: 'return-policy',
    kind: 'policy',
    status: 'published',
    inFooter: true,
    blocks: [
      blk('rb-1', 'paragraph', 'Items may be returned within 14 days of delivery provided they are unused, in the original packaging, and with the invoice. personalised and final-sale items are excluded and are labelled on the product page.'),
      blk('rb-2', 'heading', 'How to raise a return'),
      blk('rb-3', 'steps', '', [
        { q: 'Open the order', a: 'Sign in, go to My Orders and choose Return item on the order that arrived.' },
        { q: 'Tell us why', a: 'Pick the reason and add a photo if the item arrived damaged. This is what lets us approve it the same day.' },
        { q: 'Hand it over', a: 'Our courier collects within two working days on island-wide routes, or drop it at any Aethos pickup point.' },
        { q: 'Get credited', a: 'Refunds are released to the original payment method once the item is inspected at the warehouse.' },
      ]),
      blk('rb-4', 'heading', 'What we cannot take back'),
      blk('rb-5', 'list', '', [
        { q: 'Inner packaging torn off a hygiene item', a: '' },
        { q: 'Items worn, washed or altered after delivery', a: '' },
        { q: 'Sale-coded clearance lines marked final sale', a: '' },
      ]),
      blk('rb-6', 'paragraph', 'Cash-on-delivery orders are credited back through the bank or wallet you used at checkout; we never re-disburse COD cash to a different account.'),
      blk('rb-7', 'cta', 'Return window closed or the item is faulty? Message support with your order number and we will tell you within one working day.'),
    ],
    revisions: [
      { at: pagesStamp(0), by: 'Marcus George (Super Admin)', note: 'Clarified the hygiene-item exclusion after two disputes.' },
      { at: '21 Oct, 10:12 UTC', by: 'Priya Weerasinghe (Ops Manager)', note: 'Added the COD credit route.' },
    ],
  },
  {
    id: 'pg-delivery',
    title: 'Delivery Policy',
    slug: 'delivery-policy',
    kind: 'policy',
    status: 'published',
    inFooter: true,
    blocks: [
      blk('db-1', 'paragraph', 'Orders are dispatched from Colombo Central once payment is cleared. Delivery timeframes below start from dispatch, not from checkout.'),
      blk('db-2', 'heading', 'Timeframes and fees'),
      blk('db-3', 'list', '', [
        { q: 'Colombo metro — next working day', a: 'Free above LKR 7,500, otherwise LKR 390.' },
        { q: 'Island-wide provincial — 2 to 4 working days', a: 'Free above LKR 12,000, otherwise LKR 590.' },
        { q: 'Remote routes (Trincomalee, Mullaitivu, Vavuniya district interiors) — 4 to 6 working days', a: 'LKR 890 flat.' },
        { q: 'Cash on delivery anywhere on the island', a: 'Adds LKR 250 handling, collected at the door.' },
      ]),
      blk('db-4', 'paragraph', 'Two delivery attempts are made as standard. If both fail the parcel returns to the hub and you can re-book it from My Orders without paying again.'),
      blk('db-5', 'heading', 'Fulfilment promises we can keep'),
      blk('db-6', 'list', '', [
        { q: 'Orders placed before 14:00 dispatch the same working day', a: '' },
        { q: 'Live tracking on every shipment, emailed at dispatch', a: '' },
        { q: 'Wet-weather and strike delays are announced on the order itself', a: '' },
      ]),
    ],
    revisions: [{ at: '18 Oct, 14:40 UTC', by: 'Ruwan Jayasuriya (Warehouse Lead)', note: 'Raised the free-shipping threshold to LKR 7,500.' }],
  },
  {
    id: 'pg-terms',
    title: 'Terms & Conditions',
    slug: 'terms',
    kind: 'policy',
    status: 'published',
    inFooter: true,
    blocks: [
      blk('tb-1', 'paragraph', 'These terms govern purchases made through the Aethos storefront and the merchant accounts that serve them. Prices, stock and delivery windows are confirmed only when an order is accepted at checkout.'),
      blk('tb-2', 'heading', 'Pricing and payment'),
      blk('tb-3', 'paragraph', 'All prices include applicable taxes unless stated otherwise. Card payments are processed by PayHere; Aethos stores no card number or verification value on its own systems.'),
      blk('tb-4', 'heading', 'Accounts'),
      blk('tb-5', 'paragraph', 'You are responsible for activity under your credentials. Report an unauthorised sign-in the same day and we will suspend the sessions before the next payment window closes.'),
    ],
    revisions: [{ at: '02 Oct, 09:05 UTC', by: 'Marcus George (Super Admin)', note: 'Named the gateway processor instead of "our payment partner".' }],
  },
  {
    id: 'pg-faq',
    title: 'Frequently Asked Questions',
    slug: 'faq',
    kind: 'faq',
    status: 'published',
    inFooter: true,
    blocks: [
      blk('fb-1', 'qa', '', [
        { q: 'Can I pay cash when the parcel arrives?', a: 'Yes. Cash on delivery is available island-wide and adds LKR 250 at checkout.' },
        { q: 'How do I change an address after ordering?', a: 'Open the order and choose Edit delivery while the status is still Processing. Once a courier label prints, the change has to go through support.' },
        { q: 'Do you deliver on Sundays?', a: 'Colombo metro only, for orders placed before Friday 14:00.' },
        { q: 'Where do I find my invoice?', a: 'Every delivered order carries a downloadable invoice in My Orders, valid for company expense claims.' },
      ]),
    ],
    revisions: [{ at: pagesStamp(4), by: 'Marcus George (Super Admin)', note: 'Added the invoice question — asked 40 times last month.' }],
  },
  {
    id: 'pg-about',
    title: 'About Aethos',
    slug: 'about',
    kind: 'content',
    status: 'published',
    inFooter: false,
    blocks: [
      blk('ab-1', 'paragraph', 'Aethos began as a two-shelf store in Nugegoda and sells the same lines online today. Everything shown here is held in our own Colombo warehouse, which is why we can promise dispatch the same day.'),
      blk('ab-2', 'heading', 'How we pick stock'),
      blk('ab-3', 'paragraph', 'Buyers visit the makers rather than the catalogue. Each line is held by one supplier and re-ordered in small runs, so a sold-out item usually returns in four to six weeks rather than vanishing.'),
    ],
    revisions: [{ at: '12 Sep, 08:30 UTC', by: 'Dilani Perera (Content)', note: 'Rewrote the origin paragraph; the old one read like boilerplate.' }],
  },
  {
    id: 'pg-contact',
    title: 'Contact Us',
    slug: 'contact',
    kind: 'contact',
    status: 'published',
    inFooter: true,
    blocks: [
      blk('cb-1', 'paragraph', 'Support answers from 08:30 to 20:00 Sri Lanka time, every day including weekends.'),
      blk('cb-2', 'list', '', [
        { q: 'Phone — +94 11 224 7788', a: 'Fastest for anything already dispatched.' },
        { q: 'Email — help@aethos.lk', a: 'Replies within one working day.' },
        { q: 'Showroom — 214 Kandy Road, Nugegoda', a: 'Walk-ins welcome; stock can be held for two days.' },
      ]),
    ],
    revisions: [{ at: '20 Oct, 16:20 UTC', by: 'Marcus George (Super Admin)', note: 'Extended weekend support hours.' }],
  },
  {
    id: 'pg-warranty',
    title: 'Warranty & Service Claims',
    slug: 'warranty',
    kind: 'policy',
    status: 'draft',
    inFooter: false,
    blocks: [
      blk('wb-1', 'heading', 'Draft — awaiting the supplier terms'),
      blk('wb-2', 'paragraph', 'Electronics warranty length is not confirmed yet. Do not publish until each supplier line carries a stated period; a promise we cannot honour is worse than no page at all.'),
    ],
    revisions: [{ at: pagesStamp(9), by: 'Marcus George (Super Admin)', note: 'Opened the page and blocked it pending supplier confirmation.' }],
  },
];

// ------------------------------------------------------------------ derived views

/** Counts the editor and the filter pills both read, so neither can drift from the pages array. */
export const countBy = (pages: StaticPage[], test: (p: StaticPage) => boolean) => pages.filter(test).length;

/** Total authored blocks across every page - the honest size of the content estate. */
export const blockCount = (pages: StaticPage[]) => pages.reduce((n, p) => n + p.blocks.length, 0);

/** Question/answer pairs a shopper can expand, counted from the qa blocks that actually hold one. */
export const qaCount = (pages: StaticPage[]) =>
  pages.reduce((n, p) => n + p.blocks.filter((b) => b.type === 'qa').reduce((m, b) => m + b.items.length, 0), 0);

/** Pages whose newest revision is by the current operator - what "edited by you" means without a backend. */
export const editedBy = (pages: StaticPage[], who: string) => countBy(pages, (p) => p.revisions[0]?.by === who);

/**
 * Everything that stops a page going live, as operator-English sentences. An empty array is the publish permission.
 */
export const publishBlockers = (p: StaticPage): string[] => {
  const out: string[] = [];
  if (!p.title.trim()) out.push('the page has no title');
  if (!p.slug.trim()) out.push('the URL path is empty');
  if (p.blocks.length === 0) out.push('no content blocks have been written');
  // A page of empty blocks passes a block count but shows a shopper a blank lawfully-published page.
  if (p.blocks.length > 0 && p.blocks.every((b) => (BLOCK_META[b.type].usesItems ? b.items.length === 0 : !b.text.trim())))
    out.push('every block is still empty');
  if (p.kind === 'faq' && p.blocks.filter((b) => b.type === 'qa').every((b) => b.items.length === 0))
    out.push('the FAQ has no question answered yet');
  return out;
};

/** True when the block carries authored content; drives the "empty block" marker in the editor. */
export const blockIsEmpty = (b: PageBlock) => (BLOCK_META[b.type].usesItems ? b.items.length === 0 : !b.text.trim());

/** Fresh block id that will not collide with a seeded one in the same page. */
export const nextBlockId = (page: StaticPage, type: BlockType) => `${page.id}-${type}-${page.blocks.length + 1}`;
