// Category Management & Taxonomy - the 'Categories' screen of the admin console, rendered by the
// Dashboard shell when activeNav === 'Categories': taxonomy tree, per-node config panel, assigned
// products and add/edit/delete modals. No backend - the tree and product rows are seeded inline
// below (initialTree / initialProducts) and mutated through local useState only.
import React, { useState, useMemo, useEffect } from 'react';
import {
  FolderTree,
  Plus,
  Search,
  ChevronRight,
  ChevronDown,
  GripVertical,
  Pencil,
  SlidersHorizontal,
  MoveVertical,
  ChevronsDownUp,
  ListTree,
  Package,
  Award,
  X,
  Check,
  Link2,
  ArrowUpDown,
  ListOrdered,
  AlertTriangle,
  FolderOpen,
  ChevronLeft,
} from 'lucide-react';
import heroBags from '../assets/images/cat_bags_hero.png';
import prodTote from '../assets/images/prod_tote_bag.png';
import prodSatchel from '../assets/images/prod_satchel_bag.png';
import prodPouch from '../assets/images/prod_crossbody_pouch.png';
import prodWeekender from '../assets/images/prod_weekender_bag.png';
import prodWatch from '../assets/images/product_smart_watch_1792472406675.jpg';
import prodPerfume from '../assets/images/product_perfume_bottle_1792472406969.jpg';
import prodFlask from '../assets/images/product_thermal_flask_1792472407419.jpg';
import prodMatcha from '../assets/images/product_matcha_jar_1792472407247.jpg';
import prodCoat from '../assets/images/product_wool_overcoat_1792472408307.jpg';
import { CancelButton, EmptyRow, Modal, ModalFoot, Pager, T, fmtInt } from './ui';

// ============================= DATA MODEL =============================

/** One node in the category taxonomy; `children` recurse to form the tree (heroImage is the storefront cover asset). */
interface CategoryNode {
  id: string;
  name: string;
  slug: string;
  count: number;
  description: string;
  heroImage: string | null;
  heroFileName: string;
  activeOnStore: boolean;
  megamenu: boolean;
  homepageShelf: boolean;
  children: CategoryNode[];
}

/** A catalog product row shown in the assigned-products table; `subTier` names the leaf category it belongs to. */
interface Product {
  id: string;
  name: string;
  sku: string;
  subTier: string;
  price: string;
  inventory: number;
  image: string;
}

// Lowercase, map '&' to 'and', collapse every run of non-alphanumerics into one hyphen, trim edge hyphens.
const slugify = (s: string) =>
  s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// Fresh taxonomy node id, e.g. 'cat-ab12cd3'; collisions are effectively ignored in this mock.
const nextId = () => `cat-${Math.random().toString(36).slice(2, 9)}`;

// ---- tree helpers (immutable) ----
/** Depth-first search for the node with `id`; returns null when absent. */
function findNode(nodes: CategoryNode[], id: string): CategoryNode | null {
  for (const n of nodes) {
    if (n.id === id) return n;
    const f = findNode(n.children, id);
    if (f) return f;
  }
  return null;
}

/** The children array that directly holds the node with `id` (its parent's sibling list). */
function findParentList(nodes: CategoryNode[], id: string): CategoryNode[] | null {
  for (const n of nodes) {
    if (n.id === id) return nodes;
    const f = findParentList(n.children, id);
    if (f) return f;
  }
  return null;
}

/** True when a node with `id` sits anywhere below `node`'s own subtree. */
function isDescendant(node: CategoryNode, id: string): boolean {
  return node.children.some((c) => c.id === id || isDescendant(c, id));
}

/** Deepest nesting level reached in `nodes`; a leaf branch reports its entry `depth` (roots start at 1). */
function treeDepth(nodes: CategoryNode[], depth = 1): number {
  return nodes.reduce(
    (max, n) => (n.children.length > 0 ? Math.max(max, treeDepth(n.children, depth + 1)) : Math.max(max, depth)),
    depth
  );
}

/** Return a fresh tree with the node's fields patched; untouched branches keep their identity. */
function updateTree(nodes: CategoryNode[], id: string, patch: Partial<CategoryNode>): CategoryNode[] {
  return nodes.map((n) =>
    n.id === id ? { ...n, ...patch } : { ...n, children: updateTree(n.children, id, patch) }
  );
}

/** Detach the node with `id` (and its whole subtree) from the tree. */
function removeFromTree(nodes: CategoryNode[], id: string): CategoryNode[] {
  return nodes
    .filter((n) => n.id !== id)
    .map((n) => ({ ...n, children: removeFromTree(n.children, id) }));
}

/** Append `node` to parentId's children (or to the root list when parentId is null) at `index`, defaulting to the end. */
function insertIntoTree(
  nodes: CategoryNode[],
  parentId: string | null,
  node: CategoryNode,
  index?: number
): CategoryNode[] {
  if (parentId === null) {
    const copy = [...nodes];
    copy.splice(index ?? copy.length, 0, node);
    return copy;
  }
  return nodes.map((n) => {
    if (n.id === parentId) {
      const copy = [...n.children];
      copy.splice(index ?? copy.length, 0, node);
      return { ...n, children: copy };
    }
    return { ...n, children: insertIntoTree(n.children, parentId, node, index) };
  });
}

/** Every name in these nodes and in everything nested under them. */
function subtreeNames(nodes: CategoryNode[]): Set<string> {
  const names = new Set<string>();
  const walk = (list: CategoryNode[]) =>
    list.forEach((n) => {
      names.add(n.name);
      walk(n.children);
    });
  walk(nodes);
  return names;
}

/** How many nodes in the tree - parents and children alike - have this storefront flag switched on. */
function countFlag(nodes: CategoryNode[], flag: 'activeOnStore' | 'megamenu' | 'homepageShelf'): number {
  return nodes.reduce((s, n) => s + (n[flag] ? 1 : 0) + countFlag(n.children, flag), 0);
}

/** Relocate `dragId` next to `targetId`: as a before/after sibling, or as its first child when mode === 'child'. */
function moveInTree(
  nodes: CategoryNode[],
  dragId: string,
  targetId: string,
  mode: 'before' | 'after' | 'child'
): CategoryNode[] {
  if (dragId === targetId) return nodes;
  const dragNode = findNode(nodes, dragId);
  const targetNode = findNode(nodes, targetId);
  if (!dragNode || !targetNode) return nodes;
  if (isDescendant(dragNode, targetId)) return nodes; // cannot drop into own subtree

  if (mode === 'child') {
    // Unhook the dragged node, then re-insert it as the target's first child (index 0).
    const without = removeFromTree(nodes, dragId);
    return insertIntoTree(without, targetId, dragNode, 0);
  }
  // Sibling reorder: detach first, then splice back into the target's parent list.
  const without = removeFromTree(nodes, dragId);
  const parentList = findParentList(without, targetId);
  if (!parentList) return nodes;
  const idx = parentList.findIndex((n) => n.id === targetId);
  parentList.splice(mode === 'before' ? idx : idx + 1, 0, dragNode);
  return without;
}

// ---- seed data ----
// Static taxonomy snapshot: fashion > bags > {tote, crossbody, duffels} is a full 3-tier branch,
// while beauty and home are single-level roots. heroImage points at a bundled asset; heroFileName is its label.
// Counts add up: a parent's is the sum of its children's (bags 34 = 11 + 13 + 10, fashion 84 = 34 + 26 + 24),
// and a leaf's equals the rows initialProducts below lists under that sub-tier name.
const initialTree: CategoryNode[] = [
  {
    id: 'fashion',
    name: 'Fashion & Apparel',
    slug: 'fashion',
    count: 84,
    description:
      'Premium apparel and accessories curated for the modern wardrobe. Italian fabrics, considered silhouettes, and timeless palette-driven design across seasonal drops.',
    heroImage: prodCoat,
    heroFileName: 'fashion-apparel-hero-2025.webp',
    activeOnStore: true,
    megamenu: true,
    homepageShelf: true,
    children: [
      {
        id: 'bags',
        name: 'Bags & Luggage',
        slug: 'bags-luggage',
        count: 34,
        description:
          'Curated Italian full-grain calfskin leather, structured work satchels, and lightweight weekend canvas travel carry-ons. Hand-stitched with durable brass finishings.',
        heroImage: heroBags,
        heroFileName: 'bags-luggage-hero-2025.webp',
        activeOnStore: true,
        megamenu: true,
        homepageShelf: false,
        children: [
          {
            id: 'tote',
            name: 'Tote Bags',
            slug: 'tote-bags',
            count: 11,
            description: 'Structured and soft totes in calfskin and canvas for daily carry.',
            heroImage: prodTote,
            heroFileName: 'tote-bags-hero.webp',
            activeOnStore: true,
            megamenu: false,
            homepageShelf: false,
            children: [],
          },
          {
            id: 'crossbody',
            name: 'Crossbody & Clutches',
            slug: 'crossbody-clutches',
            count: 13,
            description: 'Compact silhouettes, evening clutches and hands-free crossbodies.',
            heroImage: prodPouch,
            heroFileName: 'crossbody-clutches-hero.webp',
            activeOnStore: true,
            megamenu: false,
            homepageShelf: false,
            children: [],
          },
          {
            id: 'duffels',
            name: 'Travel Duffels',
            slug: 'travel-duffels',
            count: 10,
            description: 'Weekender duffels and cabin-ready carry-ons in waxed canvas.',
            heroImage: prodWeekender,
            heroFileName: 'travel-duffels-hero.webp',
            activeOnStore: true,
            megamenu: false,
            homepageShelf: false,
            children: [],
          },
        ],
      },
      {
        id: 'footwear',
        name: 'Footwear & Shoes',
        slug: 'footwear-shoes',
        count: 26,
        description: 'Hand-finished leather loafers, sneakers and seasonal boots.',
        heroImage: prodWatch,
        heroFileName: 'footwear-shoes-hero.webp',
        activeOnStore: true,
        megamenu: false,
        homepageShelf: false,
        children: [],
      },
      {
        id: 'accessories',
        name: 'Accessories & Belts',
        slug: 'accessories-belts',
        count: 24,
        description: 'Full-grain belts, wallets and small leather goods.',
        heroImage: prodFlask,
        heroFileName: 'accessories-belts-hero.webp',
        activeOnStore: true,
        megamenu: false,
        homepageShelf: false,
        children: [],
      },
    ],
  },
  {
    id: 'beauty',
    name: 'Beauty & Fragrance',
    slug: 'beauty-fragrance',
    count: 42,
    description: 'Eau de parfums, skincare rituals and artisan fragrance objects.',
    heroImage: prodPerfume,
    heroFileName: 'beauty-fragrance-hero.webp',
    activeOnStore: true,
    megamenu: true,
    homepageShelf: true,
    children: [],
  },
  {
    id: 'home',
    name: 'Home Living & Decor',
    slug: 'home-living-decor',
    count: 19,
    description: 'Considered objects for slow living — ceramics, textiles and scent.',
    heroImage: prodMatcha,
    heroFileName: 'home-living-hero.webp',
    activeOnStore: true,
    megamenu: true,
    homepageShelf: false,
    children: [],
  },
];

const seedBagsProducts: Product[] = [
  { id: 'p1', name: 'Aura Minimalist Calfskin Tote', sku: 'AET-HB-042', subTier: 'Tote Bags', price: '85,000', inventory: 84, image: prodTote },
  { id: 'p2', name: 'Saffiano Leather Structured Satchel', sku: 'AET-HB-018', subTier: 'Crossbody & Clutches', price: '110,000', inventory: 42, image: prodSatchel },
  { id: 'p3', name: 'Nappa Crossbody Mini Pouch', sku: 'AET-HB-077', subTier: 'Crossbody & Clutches', price: '48,000', inventory: 15, image: prodPouch },
  { id: 'p4', name: 'Artisan Canvas Weekender', sku: 'AET-HB-005', subTier: 'Travel Duffels', price: '92,000', inventory: 9, image: prodWeekender },
];

// [display name, sub-tier, product image] tuples, expanded into mock rows by initialProducts below.
const extraNames = [
  ['Milano Soft Grain Tote', 'Tote Bags', prodTote],
  ['Structured Office Carryall', 'Tote Bags', prodTote],
  ['Petite Leather Shopper', 'Tote Bags', prodTote],
  ['Oversized Canvas Work Tote', 'Tote Bags', prodTote],
  ['Saffiano Zip Tote', 'Tote Bags', prodSatchel],
  ['Weekday Leather Tote', 'Tote Bags', prodTote],
  ['Voyager Carry-On Tote', 'Tote Bags', prodWeekender],
  ['Belted Leather Tote', 'Tote Bags', prodSatchel],
  ['Envelope Chain Clutch', 'Crossbody & Clutches', prodPouch],
  ['Quilted Evening Clutch', 'Crossbody & Clutches', prodPouch],
  ['Saffiano Chain Crossbody', 'Crossbody & Clutches', prodSatchel],
  ['Mini Nappa Shoulder Bag', 'Crossbody & Clutches', prodPouch],
  ['Convertible Belt Bag', 'Crossbody & Clutches', prodPouch],
  ['Boxy Top-Handle Clutch', 'Crossbody & Clutches', prodSatchel],
  ['Woven Leather Crossbody', 'Crossbody & Clutches', prodPouch],
  ['Slim Cardholder Clutch', 'Crossbody & Clutches', prodPouch],
  ['Raffia Summer Crossbody', 'Crossbody & Clutches', prodPouch],
  ['Vintage Brass Clasp Clutch', 'Crossbody & Clutches', prodSatchel],
  ['Weekender Duffel 52L', 'Travel Duffels', prodWeekender],
  ['Cabin Canvas Duffel', 'Travel Duffels', prodWeekender],
  ['Waxed Canvas Roll Bag', 'Travel Duffels', prodWeekender],
  ['Leather Trim Duffel', 'Travel Duffels', prodWeekender],
  ['Garment Weekender Hybrid', 'Travel Duffels', prodWeekender],
  ['Expedition Duffel 68L', 'Travel Duffels', prodWeekender],
  ['Compact Gym-to-Office Duffel', 'Travel Duffels', prodWeekender],
  ['Heritage Canvas Duffel', 'Travel Duffels', prodWeekender],
  ['Trolley Sleeve Duffel', 'Travel Duffels', prodWeekender],
  ['Riviera Canvas Tote', 'Tote Bags', prodTote],
  ['Grained Leather Satchel', 'Crossbody & Clutches', prodSatchel],
  ['Nomad Travel Tote', 'Tote Bags', prodWeekender],
] as const;

// The assigned-products table: 4 curated seed rows plus 30 generated ones. SKU, price and inventory
// are derived deterministically from the row index, so the list is stable across reloads.
const initialProducts: Product[] = [
  ...seedBagsProducts,
  ...extraNames.map(([name, subTier, img], i) => ({
    id: `px${i + 5}`,
    name,
    sku: `AET-HB-${String(100 + i * 7).padStart(3, '0')}`,
    subTier,
    price: (38000 + ((i * 13777) % 92000)).toLocaleString('en-US'),
    inventory: 4 + ((i * 23) % 110),
    image: img as string,
  })),
];

/** Chart palette cycled per root branch (index % length) to color the share bar and count bars. */
const BRANCH_COLORS = ['#1d3a8f', '#818cf8', '#14b8a6', '#f59e0b', '#94a3b8', '#c026d3'];

// ============================= COMPONENT =============================

export default function Categories({ showToast }: { showToast: (msg: string) => void }) {
  // ------------------------------------------------------------- state
  const [tree, setTree] = useState<CategoryNode[]>(initialTree);
  const [selectedId, setSelectedId] = useState<string>('bags');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    fashion: true,
    bags: true,
    beauty: true,
    home: true,
  });
  const [search, setSearch] = useState('');
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropHint, setDropHint] = useState<{ id: string; mode: 'before' | 'after' | 'child' } | null>(null);
  // Bumped on 'reset order' to remount <TreeLevel> via its React key, discarding any in-progress drag state.
  const [resetNonce, setResetNonce] = useState(0);

  // products
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [prodPage, setProdPage] = useState(1);
  const [prodFilter, setProdFilter] = useState('');
  const [prodSort, setProdSort] = useState<'manual' | 'name' | 'price'>('manual');
  const [prodDragId, setProdDragId] = useState<string | null>(null);
  const [prodDropId, setProdDropId] = useState<string | null>(null);
  const PER_PAGE = 4;

  // modals
  const [modal, setModal] = useState<
    | { mode: 'add-root' }
    | { mode: 'add-child'; parentId: string }
    | { mode: 'edit'; id: string }
    | { mode: 'delete'; id: string }
    | null
  >(null);

  // ------------------------------------------------------------- derived selection, breadcrumb path and counts
  // Resolved node for the config panel; falls back to the first root if selectedId was just deleted.
  const selected = useMemo(() => findNode(tree, selectedId) || tree[0], [tree, selectedId]);
  // Ancestor-name trail from the root down to selectedId, used for the breadcrumb and the URL slug prefix.
  const parentPath = useMemo(() => {
    const path: string[] = [];
    const walk = (nodes: CategoryNode[], trail: string[]): boolean => {
      for (const n of nodes) {
        if (n.id === selectedId) {
          path.push(...trail);
          return true;
        }
        if (walk(n.children, [...trail, n.name])) return true;
      }
      return false;
    };
    walk(tree, []);
    return path;
  }, [tree, selectedId]);

  // Single traversal producing the header metrics: node total, active count and max depth.
  const stats = useMemo(() => {
    let total = 0;
    let active = 0;
    const walk = (nodes: CategoryNode[]) =>
      nodes.forEach((n) => {
        total++;
        if (n.activeOnStore) active++;
        walk(n.children);
      });
    walk(tree);
    return { total, active, maxDepth: treeDepth(tree) };
  }, [tree]);

  // SKUs the taxonomy accounts for. A parent's count already contains its children's (Fashion 84 = Bags 34 +
  // Footwear 26 + Accessories 24), so the catalog figure is the sum of the ROOT branches alone; adding every
  // node together would bill each SKU once per ancestor.
  const rootTotal = useMemo(() => tree.reduce((s, n) => s + n.count, 0), [tree]);

  // Busiest root branch - the one 'TOP SHARE' is measured against.
  const topBranch = useMemo(
    () => tree.reduce<CategoryNode | undefined>((best, n) => (!best || n.count > best.count ? n : best), undefined),
    [tree]
  );

  // The backlog this screen can actually see: listed SKUs whose sub-tier no longer names a live node. Deleting
  // or renaming a branch orphans its rows, which is exactly what the delete dialog promises the operator.
  const unmapped = useMemo(() => {
    const names = subtreeNames(tree);
    return products.filter((p) => !names.has(p.subTier)).length;
  }, [tree, products]);

  // Both figures are real per-node flags that the config panel toggles.
  const megamenuBranches = useMemo(() => countFlag(tree, 'megamenu'), [tree]);
  const shelfBranches = useMemo(() => countFlag(tree, 'homepageShelf'), [tree]);

  // Listed rows sitting anywhere inside a branch. The node's own `count` is the branch's declared catalog size,
  // which this screen cannot verify; this number is the part the operator can actually see orphaned.
  const listedUnder = (node: CategoryNode) => {
    const names = subtreeNames([node]);
    return products.filter((p) => names.has(p.subTier)).length;
  };

  // Chart rows: one bar per root branch, plus two hard-coded tier-2 rows when the 'bags' branch exists.
  const branchRows = useMemo(() => {
    const rows = tree.map((n, i) => ({
      name: n.name,
      count: n.count,
      color: BRANCH_COLORS[i % BRANCH_COLORS.length],
      tier: 'Root',
    }));
    const bags = findNode(tree, 'bags');
    if (bags) {
      rows.push({ name: 'Footwear & Shoes', count: findNode(tree, 'footwear')?.count ?? 26, color: '#14b8a6', tier: 'Tier 2' });
      rows.push({ name: 'Accessories & Belts', count: findNode(tree, 'accessories')?.count ?? 24, color: '#f59e0b', tier: 'Tier 2' });
    }
    return rows;
  }, [tree]);

  // Widest bar in that list, so the chart and its 'Max:' caption read off one number instead of two.
  const branchMax = branchRows.length > 0 ? Math.max(...branchRows.map((b) => b.count)) : 0;

  // ---------- tree ops ----------
  const handleDrop = (targetId: string, mode: 'before' | 'after' | 'child') => {
    if (!dragId || dragId === targetId) return;
    const dragNode = findNode(tree, dragId);
    if (!dragNode) return;
    if (mode === 'child') {
      // Refuse to nest under a branch that already fills all 3 tiers.
      const target = findNode(tree, targetId);
      if (target && treeDepth([target]) >= 3) {
        showToast('Maximum taxonomy depth (3) reached for this branch.');
        return;
      }
    }
    setTree((t) => moveInTree(t, dragId, targetId, mode));
    setDragId(null);
    setDropHint(null);
    showToast(
      mode === 'child'
        ? `"${dragNode.name}" nested under "${findNode(tree, targetId)?.name}".`
        : `"${dragNode.name}" re-ranked.`
    );
  };

  const openAddChild = (parentId: string) => {
    // Expand the parent first so the child the operator adds will be visible on submit.
    setExpanded((e) => ({ ...e, [parentId]: true }));
    setModal({ mode: 'add-child', parentId });
  };

  // Handles every CategoryModal submit; `modal.mode` decides which tree mutation to apply.
  const submitModal = (data: { name: string; slug: string; activeOnStore: boolean; megamenu: boolean; homepageShelf: boolean }) => {
    if (!modal) return;
    // New root: appended to the top-level list; the hero asset filename is derived from the slug.
    if (modal.mode === 'add-root') {
      const node: CategoryNode = {
        id: nextId(),
        name: data.name,
        slug: data.slug,
        count: 0,
        description: '',
        heroImage: null,
        heroFileName: `${data.slug}-hero.webp`,
        activeOnStore: data.activeOnStore,
        megamenu: data.megamenu,
        homepageShelf: data.homepageShelf,
        children: [],
      };
      setTree((t) => insertIntoTree(t, null, node));
      setSelectedId(node.id);
      showToast(`Root category "${data.name}" created.`);
    } else if (modal.mode === 'add-child') {
      const parent = findNode(tree, modal.parentId);
      const parentList = findParentList(tree, modal.parentId);
      if (!parent || !parentList) return;
      // Child's tier = parent's own subtree depth + 1; reject anything past tier 3.
      const depth = treeDepth([parent]) + 1;
      if (depth > 3) {
        showToast('Maximum taxonomy depth (3) reached for this branch.');
        return;
      }
      const node: CategoryNode = {
        id: nextId(),
        name: data.name,
        slug: data.slug,
        count: 0,
        description: '',
        heroImage: null,
        heroFileName: `${data.slug}-hero.webp`,
        activeOnStore: data.activeOnStore,
        megamenu: data.megamenu,
        homepageShelf: data.homepageShelf,
        children: [],
      };
      setTree((t) => insertIntoTree(t, modal.parentId, node));
      setSelectedId(node.id);
      showToast(`Sub-tier "${data.name}" added under "${parent.name}".`);
    } else if (modal.mode === 'edit') {
      setTree((t) => updateTree(t, modal.id, { name: data.name, slug: data.slug, activeOnStore: data.activeOnStore, megamenu: data.megamenu, homepageShelf: data.homepageShelf }));
      showToast(`Category "${data.name}" updated.`);
    }
    setModal(null);
  };

  // Deleting a node detaches its whole subtree (no child guard). Listed SKUs in that subtree lose their node, so
  // the toast counts the rows it just orphaned rather than quoting the branch's declared SKU count.
  const confirmDelete = () => {
    if (!modal || modal.mode !== 'delete') return;
    const node = findNode(tree, modal.id);
    if (!node) return;
    const names = subtreeNames([node]);
    const orphaned = products.filter((p) => names.has(p.subTier)).length;
    setTree((t) => removeFromTree(t, modal.id));
    // If the deleted subtree held the current selection, jump back to a stable root node.
    if (selectedId === modal.id || isDescendant(node, selectedId)) setSelectedId('fashion');
    showToast(`Category "${node.name}" deleted · ${orphaned} listed SKU${orphaned === 1 ? '' : 's'} now uncategorized.`);
    setModal(null);
  };

  // Merge the config panel edits onto the currently selected node.
  const saveNodeConfig = (patch: Partial<CategoryNode>) => {
    setTree((t) => updateTree(t, selectedId, patch));
    showToast(`Node configuration saved for "${selected.name}".`);
  };

  // ---------- products ----------
  const filteredProducts = useMemo(() => {
    let list = [...products];
    if (prodFilter.trim()) {
      const q = prodFilter.toLowerCase();
      list = list.filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.subTier.toLowerCase().includes(q));
    }
    if (prodSort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    // Price sort: strip the thousands separators to compare numerically, descending.
    if (prodSort === 'price') list.sort((a, b) => parseInt(b.price.replace(/,/g, '')) - parseInt(a.price.replace(/,/g, '')));
    return list;
  }, [products, prodFilter, prodSort]);

  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / PER_PAGE));
  // Clamp the requested page so a narrowed filter never lands past the last page.
  const safePage = Math.min(prodPage, pageCount);
  const pageRows = filteredProducts.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);

  // Drag-and-drop re-rank within the flat product list; `to` indexes the pre-removal array.
  const moveProduct = (targetId: string) => {
    if (!prodDragId || prodDragId === targetId) return;
    const from = products.findIndex((p) => p.id === prodDragId);
    const to = products.findIndex((p) => p.id === targetId);
    if (from < 0 || to < 0) return;
    const copy = [...products];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    setProducts(copy);
    setProdDragId(null);
    setProdDropId(null);
    showToast(`"${moved.name}" re-ranked to #${String(to + 1).padStart(2, '0')}.`);
  };

  // Four summary cards above the split. Every figure is summed from `tree` or `products`, so no card can
  // disagree with the taxonomy sitting next to it - and no growth arrow claims a prior period this mock lacks.
  const kpis = [
    { label: 'TOTAL CATEGORIES', value: `${stats.active} Active`, sub: `${tree.length} Root Nodes  ${stats.total - tree.length} Subcategories`, icon: FolderTree, iconBg: 'bg-blue-50 text-blue-600' },
    { label: 'CATALOG SKUs', value: `${rootTotal} Assigned`, sub: `Summed from the ${tree.length} root branches`, icon: Package, iconBg: 'bg-emerald-50 text-emerald-600' },
    { label: 'TAXONOMY BACKLOG', value: `${unmapped} Items Pending`, sub: unmapped > 0 ? 'Sub-tier no longer exists · reassign these SKUs' : 'Every listed SKU maps to a live node', icon: AlertTriangle, iconBg: 'bg-red-50 text-red-500', red: true },
    { label: 'STOREFRONT SYNC', value: `${tree.length} Nav Headers`, sub: `${megamenuBranches} on the megamenu · ${shelfBranches} on a homepage shelf`, icon: Award, iconBg: 'bg-amber-50 text-amber-500' },
  ];

  // The branch the confirm dialog is about, resolved from the live tree so the dialog cannot describe a stale node.
  const deleteTarget = modal?.mode === 'delete' ? findNode(tree, modal.id) : undefined;

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-150">
      {/* ================= HEADER ================= */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Category Management & Taxonomy</h2>
          <p className="text-xs text-slate-500 mt-1 max-w-xl">
            Manage catalog hierarchy, organize taxonomy trees, and assign SKU inventories across omni-channels.
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          <button
            onClick={() => setModal({ mode: 'add-root' })}
            className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-2xs hover:bg-slate-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Root Category</span>
          </button>
          <button
            onClick={() => showToast('New collection initialized in draft mode.')}
            className="px-4 py-2 bg-[#0b3d66] text-white rounded-xl text-xs font-semibold flex items-center gap-2 shadow-xs hover:bg-[#082f50] cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Add New Collection</span>
          </button>
        </div>
      </div>

      {/* ================= KPI CARDS ================= */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi, i) => (
          <div key={i} className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between">
              <span className={`text-[10px] font-bold tracking-wider ${kpi.red ? 'text-red-500' : 'text-slate-400'}`}>{kpi.label}</span>
              <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${kpi.iconBg}`}>
                <kpi.icon className="w-4 h-4" />
              </span>
            </div>
            <div className="text-xl font-extrabold text-slate-900 mt-1">{kpi.value}</div>
            <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
              <span>{kpi.sub}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-12 gap-6">
        {/* ================= TAXONOMY TREE ================= */}
        <div className="col-span-12 xl:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-sm text-slate-900 tracking-wide">TAXONOMY TREE</h3>
            {/* toolbar: collapse-all, clear-expanded, and reset (remounts the tree via resetNonce) */}
            <div className="flex items-center text-slate-400 gap-1">
              <button title="Expand / collapse" onClick={() => setExpanded(Object.fromEntries(flatIds(tree).map((id) => [id, false])))} className="p-1.5 hover:text-[#094777] cursor-pointer">
                <MoveVertical className="w-4 h-4" />
              </button>
              <button title="Collapse all" onClick={() => setExpanded({})} className="p-1.5 hover:text-[#094777] cursor-pointer">
                <ChevronsDownUp className="w-4 h-4" />
              </button>
              <button
                title="Reset order"
                onClick={() => {
                  setTree(initialTree);
                  setExpanded({ fashion: true, bags: true, beauty: true, home: true });
                  setResetNonce((n) => n + 1);
                  setSelectedId('bags');
                  showToast('Taxonomy tree reset to default order.');
                }}
                className="p-1.5 hover:text-[#094777] cursor-pointer"
              >
                <ListTree className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="text-[11px] text-slate-500 flex items-center gap-2 mb-3 flex-wrap">
            <span className="font-semibold text-slate-600">{stats.total} Total</span>
            <span className="text-slate-300">•</span>
            <span className="text-emerald-600 font-medium">{stats.active} Active</span>
            <span className="text-slate-300">•</span>
            <span>{stats.maxDepth} Max Depth</span>
            <span className="text-slate-300">•</span>
            <span className="flex items-center gap-1"><ArrowUpDown className="w-3 h-3" /> Drag on</span>
          </div>

          <div className="relative mb-3">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search node, slug or SKU..."
              className="w-full pl-9 pr-9 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777] focus:bg-white"
            />
            <SlidersHorizontal className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          </div>

          <div className="flex-1 min-h-[320px]">
            <TreeLevel
              key={resetNonce}
              nodes={tree}
              depth={0}
              search={search.toLowerCase()}
              selectedId={selectedId}
              expanded={expanded}
              onToggle={(id) => setExpanded((e) => ({ ...e, [id]: !e[id] }))}
              onSelect={setSelectedId}
              dragId={dragId}
              dropHint={dropHint}
              setDragId={setDragId}
              setDropHint={setDropHint}
              onDrop={handleDrop}
              onAddChild={openAddChild}
              onEdit={(id) => setModal({ mode: 'edit', id })}
            />
          </div>

          <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-100">
            <span className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <ArrowUpDown className="w-3.5 h-3.5" /> Drag nodes horizontally to nest, vertically to rank.
            </span>
            <button
              onClick={() => {
                setTree(initialTree);
                setResetNonce((n) => n + 1);
                showToast('Taxonomy order reset.');
              }}
              className="text-[11px] font-semibold text-[#094777] hover:underline cursor-pointer"
            >
              Reset Order
            </button>
          </div>
        </div>

        {/* ================= NODE CONFIGURATION ================= */}
        <NodeConfig
          key={selected.id}
          node={selected}
          parentPath={parentPath}
          onSave={saveNodeConfig}
          onReplaceAsset={() => showToast('Asset library opened. Select a new hero image.')}
        />
      </div>

      <div className="grid grid-cols-12 gap-6">
        {/* ================= CATALOG PRODUCT VOLUME ================= */}
        <div className="col-span-12 xl:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="font-bold text-sm text-slate-900">Catalog Product Volume</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">SKU distribution across category branches</p>
            </div>
            <button
              onClick={() => showToast('Category volume report exported.')}
              className="text-[10px] font-bold text-slate-500 border border-slate-200 rounded-lg px-2.5 py-1 hover:border-slate-300 cursor-pointer"
            >
              Report
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4 mt-4">
            <div className="flex items-start gap-3">
              <Package className="w-5 h-5 text-blue-600 mt-0.5" />
              <div>
                <div className="text-[10px] font-bold text-slate-400 tracking-wide">TOTAL CATALOG</div>
                <div className="text-lg font-extrabold text-slate-900">{rootTotal}</div>
                <div className="text-[10px] text-slate-400">Products across {stats.total} nodes</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Award className="w-5 h-5 text-amber-500 mt-0.5" />
              <div>
                <div className="text-[10px] font-bold text-slate-400 tracking-wide">TOP SHARE</div>
                {/* The busiest root branch against the catalog total it is a part of. */}
                <div className="text-lg font-extrabold text-slate-900">
                  {topBranch ? ((topBranch.count / Math.max(1, rootTotal)) * 100).toFixed(1) : '0.0'}%{' '}
                  <span className="text-[11px] font-semibold text-slate-500 align-middle">{topBranch ? topBranch.name : 'No branches'}</span>
                </div>
                <div className="text-[10px] text-slate-400">{topBranch ? topBranch.count : 0} SKUs in root branch</div>
              </div>
            </div>
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-slate-600">Branch Share Proportion</span>
              {/* Every SKU belongs to exactly one root branch, so these segments fill the track by construction. */}
              <span className="text-[10px] text-emerald-600 font-semibold">100% Allocated</span>
            </div>
            <div className="h-2.5 w-full rounded-full overflow-hidden flex">
              {/* one segment per root branch; width = its share of the catalog total */}
              {tree.map((n, i) => (
                <div key={n.id} style={{ width: `${(n.count / Math.max(1, rootTotal)) * 100}%`, backgroundColor: BRANCH_COLORS[i % BRANCH_COLORS.length] }} />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 mt-3">
              {tree.map((n, i) => (
                <div key={n.id} className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 text-slate-600">
                    <span className="w-2 h-2 rounded-sm" style={{ backgroundColor: BRANCH_COLORS[i % BRANCH_COLORS.length] }} />
                    {n.name}
                  </span>
                  <span className="font-bold text-slate-800">{n.count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5"><ListOrdered className="w-3.5 h-3.5" /> PRODUCT COUNT BY CATEGORY</span>
              <span className="text-[10px] text-slate-400">Max: {branchMax} SKUs</span>
            </div>
            <div className="space-y-2.5">
              {branchRows.map((r, i) => (
                  <div key={`${r.name}-${i}`} className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: r.color }} />
                    <span className="text-[11px] text-slate-600 w-32 truncate">{r.name}</span>
                    <span className="text-[9px] text-slate-400 border border-slate-200 rounded px-1">{r.tier}</span>
                    <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${(r.count / Math.max(1, branchMax)) * 100}%`, backgroundColor: r.color }} />
                    </div>
                    <span className="text-[11px] font-bold text-slate-700 w-12 text-right">{r.count} <span className="text-slate-400 font-medium">items</span></span>
                  </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between mt-5 pt-3 border-t border-slate-100">
            <span className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${unmapped > 0 ? 'bg-rose-500' : 'bg-emerald-500'}`} /> {unmapped} Uncategorized SKU{unmapped === 1 ? '' : 's'}
            </span>
            <button onClick={() => showToast('Opening full catalog...')} className="text-[11px] font-semibold text-[#094777] hover:underline cursor-pointer flex items-center gap-0.5">
              Manage Catalog <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* ================= ASSIGNED PRODUCTS ================= */}
        <div className="col-span-12 xl:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h3 className="font-bold text-sm text-slate-900">ASSIGNED PRODUCTS ({products.length})</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Products directly categorized or inherited by sub-tiers. Adjust display sort ranking.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => showToast('Rank mode: drag the grip handle on any row to re-order.')}
                className="px-3 py-1.5 text-[11px] font-semibold border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowUpDown className="w-3.5 h-3.5" /> Reorder Rank
              </button>
              <button
                onClick={() => showToast('Product picker opened. Select SKUs to assign to this category.')}
                className="px-3 py-1.5 text-[11px] font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Assign Products
              </button>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-3 mt-4">
            <div className="col-span-12 sm:col-span-8 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={prodFilter}
                onChange={(e) => {
                  setProdFilter(e.target.value);
                  setProdPage(1);
                }}
                placeholder="Filter assigned items..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777] focus:bg-white"
              />
            </div>
            <div className="col-span-12 sm:col-span-4">
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400 shrink-0">Sort:</span>
                <select
                  value={prodSort}
                  onChange={(e) => setProdSort(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]"
                >
                  <option value="manual">Manual Rank Order</option>
                  <option value="name">Product Name (A–Z)</option>
                  <option value="price">Price (High → Low)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-slate-200 overflow-hidden">
            <div className={T.scroll}>
            <table className={`${T.table} min-w-[560px]`}>
              <thead className={T.thead}>
                <tr className={T.headRow}>
                  <th className={`${T.th} w-10`}>Rank</th>
                  <th className={T.th}>Product Name &amp; SKU</th>
                  <th className={`${T.th} w-24`}>Sub-tier</th>
                  <th className={`${T.th} w-20`}>Price</th>
                  <th className={`${T.th} w-20`}>Inventory</th>
                </tr>
              </thead>
              <tbody className={T.tbody}>
                {pageRows.length === 0 ? (
                  <EmptyRow colSpan={5} title="No assigned products match this filter." hint="Clear the product search to see the full assignment." onReset={() => setProdFilter('')} />
                ) : (
                  pageRows.map((p) => {
                    // Rank shown is the row's position in the master list, not its index on this page.
                    const globalRank = products.findIndex((x) => x.id === p.id) + 1;
                    return (
                      <tr
                        key={p.id}
                        onDragOver={(e) => {
                          if (prodDragId && prodDragId !== p.id) {
                            e.preventDefault();
                            setProdDropId(p.id);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          moveProduct(p.id);
                        }}
                        className={`${T.row} ${
                          prodDropId === p.id && prodDragId !== p.id ? 'bg-[#094777]/5' : ''
                        } ${prodDragId === p.id ? 'opacity-40' : ''}`}
                      >
                        <td className={T.td}>
                          <div className="flex items-center gap-1.5">
                            <span
                              draggable
                              onDragStart={(e) => {
                                setProdDragId(p.id);
                                e.dataTransfer.effectAllowed = 'move';
                              }}
                              onDragEnd={() => {
                                setProdDragId(null);
                                setProdDropId(null);
                              }}
                              className="cursor-grab active:cursor-grabbing text-slate-300 hover:text-[#094777]"
                              title="Drag to re-rank"
                            >
                              <GripVertical className="w-4 h-4" />
                            </span>
                            <span className="font-semibold text-slate-500">{String(globalRank).padStart(2, '0')}</span>
                          </div>
                        </td>
                        <td className={T.td}>
                          <div className="flex items-center gap-3">
                            <img src={p.image} alt={p.name} className="w-9 h-9 rounded-lg object-cover border border-slate-100 bg-slate-50" />
                            <div>
                              <div className="font-bold text-slate-800">{p.name}</div>
                              <div className="text-[10px] text-slate-400">SKU: {p.sku}</div>
                            </div>
                          </div>
                        </td>
                        <td className={T.td}>
                          <span className="inline-block text-[10px] font-medium text-slate-500 bg-slate-100 rounded px-1.5 py-0.5">{p.subTier}</span>
                        </td>
                        <td className={T.td}>
                          <div className="text-[10px] text-slate-400">LKR</div>
                          <div className="font-bold text-slate-800">{p.price}</div>
                        </td>
                        <td className={T.td}>
                          <span className={`font-semibold ${p.inventory < 10 ? 'text-amber-600' : 'text-slate-700'}`}>
                            {p.inventory} units{p.inventory < 10 ? ' (Low)' : ''}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            </div>
            <div className={T.foot}>
              <span className={T.footText}>
                Showing {filteredProducts.length === 0 ? 0 : (safePage - 1) * PER_PAGE + 1} –{' '}
                {Math.min(safePage * PER_PAGE, filteredProducts.length)} of {fmtInt(filteredProducts.length)} assigned catalog products
              </span>
              <Pager page={safePage} pages={pageCount} onChange={setProdPage} variant="chevrons" />
            </div>
          </div>

          {/* ================= DANGER ZONE ================= */}
          <div className="mt-6 border-t border-slate-100 pt-5">
            <h4 className="text-xs font-extrabold text-red-600 flex items-center gap-1.5 tracking-wide">
              <AlertTriangle className="w-4 h-4" /> DANGER ZONE
            </h4>
            <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed max-w-2xl">
              Deleting <span className="font-semibold text-slate-700">"{selected.name}"</span> takes it out of the taxonomy along with its
              declared <span className="font-semibold text-slate-700">{selected.count}</span> SKU(s)
              {selected.children.length > 0 && (
                <>
                  {' '}and archives its {selected.children.length} child sub-tier
                  {selected.children.length === 1 ? '' : 's'} ({selected.children.map((c) => c.name).join(', ')})
                </>
              )}
              . {listedUnder(selected)} of the {products.length} SKUs listed on this screen sit inside it and will read as
              uncategorized.
            </p>
            <button
              onClick={() => setModal({ mode: 'delete', id: selected.id })}
              className="mt-4 w-full py-3 rounded-xl bg-gradient-to-r from-red-600 to-red-700 text-white text-xs font-bold shadow-sm hover:from-red-700 hover:to-red-800 transition-all cursor-pointer active:scale-[0.99]"
            >
              Delete "{selected.name}" Category Permanently
            </button>
          </div>
        </div>
      </div>

      {/* ================= ADD / EDIT MODAL ================= */}
      {modal && (modal.mode === 'add-root' || modal.mode === 'add-child' || modal.mode === 'edit') && (
        <CategoryModal
          mode={modal.mode}
          tree={tree}
          parentId={modal.mode === 'add-child' ? modal.parentId : null}
          editNode={modal.mode === 'edit' ? findNode(tree, modal.id) : null}
          onClose={() => setModal(null)}
          onSubmit={submitModal}
        />
      )}

      {/* ================= DELETE CONFIRM MODAL ================= */}
      {deleteTarget && (
        <Modal
          title={`Delete "${deleteTarget.name}"?`}
          sub="A branch takes everything nested under it out of the taxonomy. This action cannot be undone."
          onClose={() => setModal(null)}
          width="max-w-md"
        >
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3.5 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <p className="text-[11px] text-rose-800 leading-relaxed">
              {listedUnder(deleteTarget)} of the {products.length} SKUs listed on this screen sit in{' '}
              {deleteTarget.children.length > 0
                ? `this branch or its sub-tiers (${deleteTarget.children.map((c) => c.name).join(', ')}). `
                : 'this branch. '}
              They will read as uncategorized once the node is gone.
            </p>
          </div>
          <ModalFoot note={`The branch declares ${deleteTarget.count} SKU(s) catalog-wide; only listed rows can be checked here.`}>
            <CancelButton onClick={() => setModal(null)} />
            <button
              onClick={confirmDelete}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-xs shadow-xs cursor-pointer transition-colors"
            >
              Yes, Delete Permanently
            </button>
          </ModalFoot>
        </Modal>
      )}
    </div>
  );
}

// ============================= TREE =============================

/** Every node id flattened out, so callers can expand or collapse the whole tree in one map. */
function flatIds(nodes: CategoryNode[]): string[] {
  return nodes.flatMap((n) => [n.id, ...flatIds(n.children)]);
}

/** Props threaded into each tree row: view state, the live drag/drop hint and the row action callbacks. */
interface TreeLevelProps {
  nodes: CategoryNode[];
  depth: number;
  search: string;
  selectedId: string;
  expanded: Record<string, boolean>;
  onToggle: (id: string) => void;
  onSelect: (id: string) => void;
  dragId: string | null;
  dropHint: { id: string; mode: 'before' | 'after' | 'child' } | null;
  setDragId: (id: string | null) => void;
  setDropHint: (h: { id: string; mode: 'before' | 'after' | 'child' } | null) => void;
  onDrop: (targetId: string, mode: 'before' | 'after' | 'child') => void;
  onAddChild: (parentId: string) => void;
  onEdit: (id: string) => void;
}

/** A node matches when its own name/slug hit `q`, or any descendant does (so ancestors stay on screen). */
function matchesSearch(node: CategoryNode, q: string): boolean {
  if (!q) return true;
  if (node.name.toLowerCase().includes(q) || node.slug.includes(q)) return true;
  return node.children.some((c) => matchesSearch(c, q));
}

/** Recursive sibling list: filters each level by search, then renders one draggable row per visible node. */
function TreeLevel(props: TreeLevelProps) {
  const { nodes, search } = props;
  const visible = nodes.filter((n) => matchesSearch(n, search));
  return (
    <div className={props.depth > 0 ? 'ml-5 border-l border-slate-100 pl-2' : ''}>
      {visible.map((node) => (
        <TreeNodeItem key={node.id} node={node} {...props} />
      ))}
    </div>
  );
}

/** A single draggable tree row: expand chevron, folder icon, count badge, and hover add/edit actions. */
function TreeNodeItem({
  node,
  depth,
  search,
  selectedId,
  expanded,
  onToggle,
  onSelect,
  dragId,
  dropHint,
  setDragId,
  setDropHint,
  onDrop,
  onAddChild,
  onEdit,
}: TreeLevelProps & { node: CategoryNode }) {
  const isOpen = expanded[node.id] ?? false;
  const isActive = selectedId === node.id;
  const hint = dropHint?.id === node.id ? dropHint.mode : null;

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!dragId || dragId === node.id) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    // Hit-zone math: the left ~22% of a row nests as a child, otherwise the top/bottom half ranks before/after.
    let mode: 'before' | 'after' | 'child';
    if (x < rect.width * 0.22) mode = 'child';
    else mode = y < rect.height / 2 ? 'before' : 'after';
    if (dropHint?.id !== node.id || dropHint.mode !== mode) setDropHint({ id: node.id, mode });
  };

  return (
    <div>
      {/* row indent grows with depth; the three absolute spans are the before / after / child drop guides */}
      <div
        draggable
        onDragStart={(e) => {
          setDragId(node.id);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragEnd={() => {
          setDragId(null);
          setDropHint(null);
        }}
        onDragOver={handleDragOver}
        onDragLeave={() => {
          if (dropHint?.id === node.id) setDropHint(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (hint) onDrop(node.id, hint);
        }}
        onClick={() => onSelect(node.id)}
        style={{ paddingLeft: `${8 + depth * 2}px` }}
        className={`group relative flex items-center gap-1.5 py-2 pr-2 rounded-lg cursor-pointer select-none transition-colors ${
          isActive ? 'bg-[#094777]/8' : 'hover:bg-slate-50'
        } ${dragId === node.id ? 'opacity-40' : ''}`}
      >
        {hint === 'before' && <span className="absolute -top-px left-2 right-2 h-0.5 rounded bg-[#094777]" />}
        {hint === 'after' && <span className="absolute -bottom-px left-2 right-2 h-0.5 rounded bg-[#094777]" />}
        {hint === 'child' && <span className="absolute inset-y-1 left-0 w-0.5 rounded bg-[#094777]" />}
        <span className="text-slate-300 group-hover:text-[#094777] shrink-0 cursor-grab active:cursor-grabbing" title="Drag to re-rank or nest">
          <GripVertical className="w-3.5 h-3.5" />
        </span>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggle(node.id);
          }}
          className="shrink-0 cursor-pointer"
        >
          {node.children.length > 0 ? (
            isOpen ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          ) : (
            <span className="block w-3.5" />
          )}
        </button>
        {isOpen && node.children.length > 0 ? (
          <FolderOpen className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#094777]' : 'text-slate-400'}`} />
        ) : (
          <FolderTree className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#094777]' : 'text-slate-400'}`} />
        )}
        <span className={`text-xs font-medium flex-1 truncate ${isActive ? 'text-[#094777] font-semibold' : 'text-slate-700'}`}>{node.name}</span>
        <span className={`text-[10px] px-1.5 py-0.5 rounded shrink-0 ${isActive ? 'bg-[#094777]/10 text-[#094777] font-semibold' : 'text-slate-400'}`}>
          {node.count}
        </span>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onAddChild(node.id);
          }}
          title="Add sub-tier"
          className={`shrink-0 p-1 rounded cursor-pointer ${isActive ? 'text-[#094777]' : 'text-slate-300 hover:text-[#094777] opacity-0 group-hover:opacity-100'} transition-opacity`}
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onEdit(node.id);
          }}
          title="Edit node"
          className={`shrink-0 p-1 rounded cursor-pointer ${isActive ? 'text-[#094777]' : 'text-slate-300 hover:text-[#094777] opacity-0 group-hover:opacity-100'} transition-opacity`}
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* recurse one level deeper for each expanded branch, threading the same props down */}
      {node.children.length > 0 && isOpen && <TreeLevel {...{ nodes: node.children, depth: depth + 1, search, selectedId, expanded, onToggle, onSelect, dragId, dropHint, setDragId, setDropHint, onDrop, onAddChild, onEdit }} />}

      {isActive && (
        <div style={{ paddingLeft: `${20 + depth * 10}px` }} className="mt-0.5 mb-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onAddChild(node.id);
            }}
            className="text-[11px] font-semibold text-[#094777] hover:underline cursor-pointer"
          >
            + Add Sub-tier under {node.name.split(' ')[0]}
          </button>
        </div>
      )}
    </div>
  );
}

// ============================= NODE CONFIG =============================

/** Right-hand editor for the selected node: identity, canonical slug, hero media preview and exposure toggles. */
function NodeConfig({
  node,
  parentPath,
  onSave,
  onReplaceAsset,
}: {
  node: CategoryNode;
  parentPath: string[];
  onSave: (patch: Partial<CategoryNode>) => void;
  onReplaceAsset: () => void;
}) {
  const [name, setName] = useState(node.name);
  const [slug, setSlug] = useState(node.slug);
  const [description, setDescription] = useState(node.description);
  const [activeOnStore, setActiveOnStore] = useState(node.activeOnStore);
  const [megamenu, setMegamenu] = useState(node.megamenu);
  const [homepageShelf, setHomepageShelf] = useState(node.homepageShelf);
  const [slugChecked, setSlugChecked] = useState<'idle' | 'ok' | 'taken'>('idle');

  // Re-seed the local form fields whenever the selected node's stored values change (e.g. a new node is picked).
  useEffect(() => {
    setName(node.name);
    setSlug(node.slug);
    setDescription(node.description);
    setActiveOnStore(node.activeOnStore);
    setMegamenu(node.megamenu);
    setHomepageShelf(node.homepageShelf);
    setSlugChecked('idle');
  }, [node.name, node.slug, node.description, node.activeOnStore, node.megamenu, node.homepageShelf]);

  // Read-only URL prefix built by slugifying the ancestor chain; the editable field supplies the last segment.
  const slugPrefix = `/catalog/${parentPath.map(slugify).join('/') ? parentPath.map(slugify).join('/') + '/' : ''}`;

  // Storefront exposure flags rendered as toggle cards; `set` wires each back to its own useState setter.
  const exposure = [
    { label: 'Active on Store', sub: 'Live to shoppers', value: activeOnStore, set: setActiveOnStore },
    { label: 'Megamenu Nav', sub: 'Top bar header link', value: megamenu, set: setMegamenu },
    { label: 'Homepage Shelf', sub: 'Featured carousel', value: homepageShelf, set: setHomepageShelf },
  ];

  return (
    <div className="col-span-12 xl:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
      <div className="flex items-center justify-between mb-5">
        <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2 tracking-wide">
          <span className="w-2.5 h-2.5 rounded-full bg-[#094777]" /> NODE CONFIGURATION
        </h3>
        <span className="text-[10px] font-bold text-slate-400 tracking-wide">REQUIRED FIELDS *</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Category Name *</label>
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              // Auto-derive the slug from the name only at the root level; child slugs stay manual.
              if (!parentPath.length) setSlug(slugify(e.target.value));
            }}
            className="w-full px-3.5 py-2.5 text-xs border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777] focus:bg-white"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Parent Category Hierarchy *</label>
          <div className="w-full px-3.5 py-2.5 text-xs border border-slate-200 rounded-xl bg-slate-100/70 text-slate-500 flex items-center gap-1 overflow-hidden whitespace-nowrap">
            {parentPath.length ? parentPath.join('  ›  ') : 'Root Level'}
            {parentPath.length > 0 && <span className="text-slate-400">(Root Tier 1)</span>}
          </div>
        </div>
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-xs font-semibold text-slate-700">Canonical URL Slug *</label>
          <span className="text-[10px] text-slate-400">https://aethos.store{slugPrefix}{slug}</span>
        </div>
        <div className="flex gap-2">
          <div className="flex-1 flex items-center px-3.5 border border-slate-200 rounded-xl bg-slate-50/50 focus-within:ring-2 focus-within:ring-[#094777]/15 focus-within:border-[#094777] focus-within:bg-white">
            <span className="text-xs text-slate-400 whitespace-nowrap">{slugPrefix}</span>
            <input
              value={slug}
              onChange={(e) => {
                setSlug(slugify(e.target.value));
                setSlugChecked('idle');
              }}
              className="w-full py-2.5 px-1 text-xs focus:outline-none bg-transparent"
            />
          </div>
          {/* mock slug availability check: only the literal 'taken-slug' reports taken, everything else is 'ok' */}
          <button
            onClick={() => setSlugChecked(slug === 'taken-slug' ? 'taken' : 'ok')}
            className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" /> Check
          </button>
        </div>
        {slugChecked === 'ok' && <p className="text-[10px] text-emerald-600 mt-1 flex items-center gap-1"><Check className="w-3 h-3" /> Slug is available and SEO-safe.</p>}
        {slugChecked === 'taken' && <p className="text-[10px] text-red-500 mt-1">Slug already in use — try another variation.</p>}
      </div>

      <div className="mt-5">
        <label className="block text-xs font-semibold text-slate-700 mb-1.5">Category Hero Media & Icon Preview</label>
        <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-100 flex items-center gap-4">
          <div className="w-20 h-14 rounded-lg bg-slate-200 overflow-hidden border border-slate-200 shrink-0">
            {node.heroImage && <img src={node.heroImage} alt={node.name} className="w-full h-full object-cover" />}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold flex items-center gap-2 flex-wrap">
              <span className="truncate">{node.heroFileName}</span>
              <span className="text-[10px] font-semibold text-slate-400">1200×800</span>
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">Used in multi-column flyout megamenu and storefront taxonomy collection covers.</div>
            <div className="flex gap-3 mt-1.5">
              <button onClick={onReplaceAsset} className="text-[11px] font-semibold text-[#094777] hover:underline cursor-pointer">Replace Asset</button>
              <button onClick={() => onSave({ heroImage: null })} className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer">Remove</button>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5">
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-xs font-semibold text-slate-700">Category Narrative Description</label>
          <span className="text-[10px] text-slate-400">Supports Markdown & HTML</span>
        </div>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          className="w-full px-3.5 py-2.5 text-xs border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777] focus:bg-white resize-none leading-relaxed"
        />
      </div>

      <div className="mt-5">
        <label className="block text-[10px] font-bold text-slate-400 tracking-wide mb-2.5">STOREFRONT EXPOSURE & NAVIGATION RULES</label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {exposure.map((ex) => (
            <button
              key={ex.label}
              onClick={() => ex.set(!ex.value)}
              className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                ex.value ? 'border-[#094777]/30 bg-[#094777]/[0.03]' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">{ex.label}</span>
                <span className={`w-[18px] h-[18px] rounded flex items-center justify-center ${ex.value ? 'bg-[#2563eb]' : 'border-2 border-slate-300'}`}>
                  {ex.value && <Check className="w-3 h-3 text-white" strokeWidth={3.5} />}
                </span>
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">{ex.sub}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 mt-6">
        <button
          onClick={() => {
            setName(node.name);
            setSlug(node.slug);
            setDescription(node.description);
            setActiveOnStore(node.activeOnStore);
            setMegamenu(node.megamenu);
            setHomepageShelf(node.homepageShelf);
          }}
          className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
        >
          Discard
        </button>
        <button
          onClick={() => {
            if (!name.trim()) return;
            // Save the trimmed fields; an empty slug falls back to slugifying the name.
            onSave({ name: name.trim(), slug: slug || slugify(name), description, activeOnStore, megamenu, homepageShelf });
          }}
          className="px-5 py-2.5 rounded-xl bg-[#094777] text-xs font-bold text-white hover:bg-[#07385e] cursor-pointer shadow-sm"
        >
          Save Node Configuration
        </button>
      </div>
    </div>
  );
}

// ============================= CATEGORY MODAL =============================

/** Add / edit form dialog. `mode` picks the title and seed values; on submit it emits trimmed fields to onSubmit. */
function CategoryModal({
  mode,
  tree,
  parentId,
  editNode,
  onClose,
  onSubmit,
}: {
  mode: 'add-root' | 'add-child' | 'edit';
  tree: CategoryNode[];
  parentId: string | null;
  editNode: CategoryNode | null;
  onClose: () => void;
  onSubmit: (data: { name: string; slug: string; activeOnStore: boolean; megamenu: boolean; homepageShelf: boolean }) => void;
}) {
  const parent = parentId ? findNode(tree, parentId) : null;
  const [name, setName] = useState(editNode?.name ?? '');
  // Stops the name field from overwriting a hand-typed slug once edited; edit mode starts already touched.
  const [slugTouched, setSlugTouched] = useState(!!editNode);
  const [slug, setSlug] = useState(editNode?.slug ?? '');
  const [activeOnStore, setActiveOnStore] = useState(editNode?.activeOnStore ?? true);
  const [megamenu, setMegamenu] = useState(editNode?.megamenu ?? false);
  const [homepageShelf, setHomepageShelf] = useState(editNode?.homepageShelf ?? false);

  const title = mode === 'add-root' ? 'Add Root Category' : mode === 'add-child' ? `Add Sub-tier under "${parent?.name}"` : `Edit "${editNode?.name}"`;

  return (
    <Modal
      title={title}
      sub={
        mode === 'add-root'
          ? 'Create a new top-level taxonomy branch. Root nodes appear as storefront nav headers.'
          : mode === 'add-child'
          ? 'Add a child tier to this branch. Sub-tiers inherit parent exposure rules by default.'
          : 'Update category identity, slug and exposure rules.'
      }
      onClose={onClose}
      width="max-w-lg"
    >
        <div className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Category Name <span className="text-rose-500">*</span>
            </label>
            <input
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                // Mirror the typed name into the slug until the slug field is touched.
                if (!slugTouched) setSlug(slugify(e.target.value));
              }}
              placeholder="e.g. Activewear & Fitness"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777]"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Canonical URL Slug <span className="text-rose-500">*</span>
            </label>
            <input
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(slugify(e.target.value));
              }}
              placeholder="e.g. activewear-fitness"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-mono font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777]"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'Active on Store', value: activeOnStore, set: setActiveOnStore },
              { label: 'Megamenu Nav', value: megamenu, set: setMegamenu },
              { label: 'Homepage Shelf', value: homepageShelf, set: setHomepageShelf },
            ].map((t) => (
              <button
                key={t.label}
                onClick={() => t.set(!t.value)}
                className={`px-2 py-2 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer ${
                  t.value ? 'border-[#094777]/40 bg-[#094777]/5 text-[#094777]' : 'border-slate-200 text-slate-500 hover:border-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <ModalFoot>
          <CancelButton onClick={onClose} />
          <button
            onClick={() => {
              if (!name.trim()) return;
              onSubmit({ name: name.trim(), slug: slug || slugify(name), activeOnStore, megamenu, homepageShelf });
            }}
            disabled={!name.trim()}
            className="px-5 py-2.5 rounded-xl bg-[#094777] text-xs font-bold text-white hover:bg-[#07385e] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            {mode === 'edit' ? 'Save Changes' : 'Create Category'}
          </button>
        </ModalFoot>
    </Modal>
  );
}
