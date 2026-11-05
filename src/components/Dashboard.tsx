// Aethos admin console shell: sidebar, top nav, sticky header + breadcrumb block, and every routed screen.
// It owns all navigation state; routing between screens is a plain activeNav comparison in the content body.
// Screens render as children selected by activeNav; names with no mapping fall through to the home dashboard.
import React, { useState, useEffect, useSyncExternalStore } from 'react';
import Profile from './Profile';
import Reports from './Reports';
import Products from './Products';
import Categories from './Categories';
import Collections from './Collections';
import Inventory from './Inventory';
import Orders from './Orders';
import Transactions from './Transactions';
import Refunds from './Refunds';
import AbandonedCarts from './AbandonedCarts';
import UsersScreen from './Users';
import Coupons from './Coupons';
import Packages from './Packages';
import Loyalty from './Loyalty';
import Reviews from './Reviews';
import Shipping from './Shipping';
import Banners from './Banners';
import Pages from './Pages';
import Roles from './Roles';
import Notifications from './Notifications';
// The bell reads the same alert store the Notifications screen's Operations Alerts tab reads.
import {
  SEVERITY,
  alertAgo,
  getAlerts,
  markAlertRead,
  openAlerts,
  raiseOrderAlert,
  subscribeAlerts,
  type OpsAlert,
} from './alertsData';
// Local alias: the default export is the Settings screen, and `Settings` is already taken by the sidebar icon.
import SettingsScreen from './Settings';
import { gatedNavs, initialFlags } from './settingsData';
import { NO_AVATAR, OPERATOR } from './operator';
import { CrumbsBar, CrumbsProvider } from './Crumbs';
import { T, useDismiss } from './ui';
import {
  LayoutDashboard,
  BarChart2,
  Package,
  Layers,
  Archive,
  ShoppingBag,
  CreditCard,
  RotateCcw,
  ShoppingCart,
  Users,
  Ticket,
  Gift,
  Star,
  MessageSquare,
  Image as ImageIcon,
  FileText,
  Truck,
  Bell,
  ShieldCheck,
  Settings,
  LogOut,
  Search,
  ChevronDown,
  Info,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  Menu,
  X,
  Plus,
  Minus,
  Check,
  RefreshCw,
  ExternalLink,
  SlidersHorizontal,
} from 'lucide-react';

// ------------------------------------------------------------------ navigation data (paged entries and shell props)
interface DashboardProps {
  onSignOut: () => void;
  initialNav?: string;
}

// Sidebar entries that render a dedicated page instead of a toast/overlay.
const PAGED_NAV: string[] = ['Dashboard', 'Categories', 'Collections', 'Inventory', 'Orders', 'Transactions', 'Refunds', 'Abandoned Carts', 'Users', 'Coupons', 'Packages', 'Loyalty', 'Reviews', 'Shipping', 'Banners', 'Pages', 'Notifications', 'Settings', 'Profile'];

/** App shell: sidebar + sticky header + the routed screen for the selected nav item. */
export default function Dashboard({ onSignOut, initialNav }: DashboardProps) {
  // ------------------------------------------------------------------ state: navigation + UI flags
  // Navigation & UI state
  const [activeNav, setActiveNav] = useState(initialNav || 'Reports');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [timeRange, setTimeRange] = useState<'7D' | '30D' | '1Y'>('30D');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryMonth, setSelectedCategoryMonth] = useState('This Month');
  const [selectedChannel, setSelectedChannel] = useState('All Channels');
  const [selectedProductMonth, setSelectedProductMonth] = useState('This Month');
  
  // Interactive Modals & Drawers
  const [adjustingItem, setAdjustingItem] = useState<{ id: string; name: string; sku: string; left: number } | null>(null);
  const [adjustQty, setAdjustQty] = useState<number>(0);
  const [inventoryDrawerOpen, setInventoryDrawerOpen] = useState(false);
  const [catalogModalOpen, setCatalogModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [clearSessionCache, setClearSessionCache] = useState(false);
  const [liveFeedActive, setLiveFeedActive] = useState(true);
  // Order id handed over by the Transactions ledger when an order ref is clicked.
  const [orderFocus, setOrderFocus] = useState<string | null>(null);
  // An alert id handed to the Notifications screen so it opens its alert tab on that row; cleared once consumed.
  const [alertsFocus, setAlertsFocus] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  // NO_AVATAR acts as the initials sentinel; any other value is an avatar image path.
  const [currentAvatar, setCurrentAvatar] = useState<string>(() => {
    return localStorage.getItem('admin_avatar') || OPERATOR.headshot;
  });

  // Mirrors the chosen avatar into localStorage so a fresh mount restores it in the initialiser above.
  const handleAvatarChange = (newAvatar: string) => {
    setCurrentAvatar(newAvatar);
    try {
      localStorage.setItem('admin_avatar', newAvatar);
    } catch {
      // Local storage quota or security fallback
    }
  };

  // Collapsible sidebar sections (starts collapsed matching Component_44_d820dd5f.png)
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    OVERVIEW: false,
    SALES: false,
    CUSTOMERS: false,
    GROWTH: false,
    OPERATIONS: false,
    SYSTEM: false,
  });

  const toggleSection = (title: string) => {
    setOpenSections((prev) => ({
      ...prev,
      [title]: !prev[title],
    }));
  };

  // Toast lifecycle: each call arms its own 3s dismissal timer, and the timers are untracked.
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // ------------------------------------------------------------------ state: home-screen mock data (alerts, inventory, chart, catalog, orders)
  // Stock alert items
  const [stockAlerts, setStockAlerts] = useState([
    { id: '1', name: 'Whisk Stand', sku: 'SKU: WS-001', left: 0, level: 'critical' },
    { id: '2', name: 'Matcha Powder — Ceremonial', sku: 'SKU: MP-CER-250', left: 3, level: 'warning' },
    { id: '3', name: 'Bamboo Whisk (Chasen)', sku: 'SKU: BW-100', left: 7, level: 'warning' },
    { id: '4', name: 'Hand-thrown Stoneware Mug', sku: 'SKU: HM-250-OAT', left: 8, level: 'warning' },
  ]);

  // Extended inventory for "View All Inventory"
  const [allInventory, setAllInventory] = useState([
    { id: '1', name: 'Whisk Stand', sku: 'WS-001', stock: 0, category: 'Accessories', reorderPoint: 15 },
    { id: '2', name: 'Matcha Powder — Ceremonial 250g', sku: 'MP-CER-250', stock: 3, category: 'Pantry', reorderPoint: 20 },
    { id: '3', name: 'Bamboo Whisk (Chasen)', sku: 'BW-100', stock: 7, category: 'Accessories', reorderPoint: 25 },
    { id: '4', name: 'Hand-thrown Stoneware Mug', sku: 'HM-250-OAT', stock: 8, category: 'Home & Living', reorderPoint: 20 },
    { id: '5', name: 'Thermal Flask 1000ml (Matte)', sku: 'TF-1000-BLK', stock: 0, category: 'Outdoor', reorderPoint: 30 },
    { id: '6', name: 'Aura EDP Travel Spray 15ml', sku: 'EDP-TRV-15', stock: 4, category: 'Fragrances', reorderPoint: 15 },
    { id: '7', name: 'Ceramic Tea Bowl (Chawan)', sku: 'CH-JPN-OAK', stock: 6, category: 'Home & Living', reorderPoint: 12 },
    { id: '8', name: 'Organic Genmaicha 100g', sku: 'TEA-GEN-100', stock: 9, category: 'Pantry', reorderPoint: 20 },
    { id: '9', name: 'Bamboo Tea Scoop (Chashaku)', sku: 'CS-002', stock: 5, category: 'Accessories', reorderPoint: 15 },
    { id: '10', name: 'Linen Tea Towel (Sage)', sku: 'LIN-TOW-SG', stock: 11, category: 'Home & Living', reorderPoint: 25 },
  ]);

  // Time range datasets
  const timeDatasets = {
    '7D': {
      kpi: { revenue: '$38,450.00', revChange: '+14.8%', orders: '68', ordChange: '+9.4%', aov: 'LKR 14,210', aovChange: '+1.5%', cust: '38', custChange: '+12.1%' },
      points: [
        { date: '13 Aug', rev: 4800, orders: 8, x: 20, yRev: 190, yOrd: 210 },
        { date: '14 Aug', rev: 5200, orders: 9, x: 112, yRev: 175, yOrd: 195 },
        { date: '15 Aug', rev: 5900, orders: 11, x: 204, yRev: 150, yOrd: 180 },
        { date: '16 Aug', rev: 6400, orders: 12, x: 296, yRev: 135, yOrd: 165 },
        { date: '17 Aug', rev: 7100, orders: 14, x: 388, yRev: 110, yOrd: 145 },
        { date: '18 Aug', rev: 7800, orders: 15, x: 480, yRev: 90, yOrd: 130 },
        { date: '19 Aug', rev: 8650, orders: 18, x: 575, yRev: 65, yOrd: 110 },
      ],
      defaultHover: '16 Aug',
    },
    '30D': {
      kpi: { revenue: '$142,850.00', revChange: '+12.4%', orders: '245', ordChange: '+8.1%', aov: 'LKR 13,881', aovChange: '-2.3%', cust: '126', custChange: '+18.7%' },
      points: [
        { date: '12 Aug', rev: 10200, orders: 4, x: 20, yRev: 210, yOrd: 240 },
        { date: '13 Aug', rev: 11400, orders: 5, x: 100, yRev: 185, yOrd: 220 },
        { date: '14 Aug', rev: 11900, orders: 6, x: 180, yRev: 170, yOrd: 205 },
        { date: '15 Aug', rev: 12600, orders: 7, x: 260, yRev: 155, yOrd: 190 },
        { date: '16 Aug', rev: 14521, orders: 8, x: 340, yRev: 130, yOrd: 170 },
        { date: '17 Aug', rev: 15800, orders: 9, x: 420, yRev: 115, yOrd: 160 },
        { date: '18 Aug', rev: 17200, orders: 11, x: 500, yRev: 95, yOrd: 145 },
        { date: '19 Aug', rev: 19100, orders: 13, x: 575, yRev: 75, yOrd: 130 },
      ],
      defaultHover: '16 Aug',
    },
    '1Y': {
      kpi: { revenue: '$1,840,200.00', revChange: '+28.6%', orders: '3,120', ordChange: '+22.4%', aov: 'LKR 14,890', aovChange: '+6.2%', cust: '1,420', custChange: '+31.5%' },
      points: [
        { date: 'Jan', rev: 110000, orders: 190, x: 20, yRev: 200, yOrd: 220 },
        { date: 'Mar', rev: 128000, orders: 220, x: 100, yRev: 175, yOrd: 195 },
        { date: 'May', rev: 142000, orders: 245, x: 180, yRev: 160, yOrd: 180 },
        { date: 'Jul', rev: 155000, orders: 260, x: 260, yRev: 140, yOrd: 165 },
        { date: 'Sep', rev: 170000, orders: 290, x: 340, yRev: 120, yOrd: 145 },
        { date: 'Nov', rev: 195000, orders: 340, x: 420, yRev: 95, yOrd: 125 },
        { date: 'Dec', rev: 230000, orders: 410, x: 500, yRev: 70, yOrd: 100 },
        { date: 'Today', rev: 245000, orders: 440, x: 575, yRev: 55, yOrd: 85 },
      ],
      defaultHover: 'Sep',
    },
  };

  const currentDataset = timeDatasets[timeRange];
  const [hoveredPointDate, setHoveredPointDate] = useState<string>(currentDataset.defaultHover);

  // ------------------------------------------------------------------ effects
  // Update hover point when timeRange changes
  useEffect(() => {
    setHoveredPointDate(timeDatasets[timeRange].defaultHover);
  }, [timeRange]);

  // Chart hover fallback: keeps a valid point if the stored date is no longer in the active dataset.
  const activeHoverData =
    currentDataset.points.find((p) => p.date === hoveredPointDate) || currentDataset.points[4] || currentDataset.points[0];

  const [categoryDetailModalOpen, setCategoryDetailModalOpen] = useState(false);
  const [selectedCategoryForModal, setSelectedCategoryForModal] = useState<any | null>(null);

  // Categories breakdown matching image_0cb6b0b7.png
  const [activeCategoryIndex, setActiveCategoryIndex] = useState<number | null>(null);

  const categories = [
    {
      name: 'Electronics & Wearables',
      orders: '210 orders',
      change: '+14.2%',
      changeType: 'positive',
      amount: 'LKR 42,199',
      percent: '38% of total',
      color: '#3525cd', // Royal Deep Indigo
      dotColor: '#3525cd',
      path: 'M 66.43 19.10 A 35 35 0 0 1 74.31 75.18',
    },
    {
      name: 'Beauty & Fragrance',
      orders: '142 orders',
      change: '+8.5%',
      changeType: 'positive',
      amount: 'LKR 24,431',
      percent: '22% of total',
      color: '#4edea3', // Mint Green
      dotColor: '#4edea3',
      path: 'M 70.57 78.32 A 35 35 0 0 1 26.58 76.01',
    },
    {
      name: 'Home & Living',
      orders: '98 orders',
      change: '+4.1%',
      changeType: 'positive',
      amount: 'LKR 17,768',
      percent: '16% of total',
      color: '#f59e0b', // Amber Orange
      dotColor: '#f59e0b',
      path: 'M 23.19 72.50 A 35 35 0 0 1 16.36 40.35',
    },
    {
      name: 'Fashion & Apparel',
      orders: '65 orders',
      change: '0.0%',
      changeType: 'neutral',
      amount: 'LKR 15,547',
      percent: '14% of total',
      color: '#818cf8', // Lavender / Periwinkle
      dotColor: '#c3c0ff',
      path: 'M 18.03 35.76 A 35 35 0 0 1 34.66 18.54',
    },
    {
      name: 'Groceries & Pantry',
      orders: '44 orders',
      change: '-2.3%',
      changeType: 'negative',
      amount: 'LKR 11,105',
      percent: '10% of total',
      color: '#cbd5e1', // Soft Slate Gray
      dotColor: '#c7c4d8',
      path: 'M 39.18 16.71 A 35 35 0 0 1 61.97 17.11',
    },
  ];

  // Top Selling Products
  const [topProducts, setTopProducts] = useState([
    {
      id: '1',
      name: 'Apex Fit Pro Smart Watch',
      totalRevenue: 'LKR 12.05M total',
      category: 'Electronics',
      price: 'LKR 25,000',
      sold: '482',
      stock: '114 in stock',
      stockType: 'success',
      img: '/src/assets/images/product_smart_watch_1792472406675.jpg',
    },
    {
      id: '2',
      name: 'Perfume UNDER SKIN EDP',
      totalRevenue: 'LKR 8.50M total',
      category: 'Fragrances',
      price: 'LKR 25,000',
      sold: '340',
      stock: '42 in stock',
      stockType: 'success',
      img: '/src/assets/images/product_perfume_bottle_1792472406969.jpg',
    },
    {
      id: '3',
      name: 'Thermal Flask 1000ml',
      totalRevenue: 'LKR 2.50M total',
      category: 'Outdoor',
      price: 'LKR 8,500',
      sold: '295',
      stock: 'Out of stock',
      stockType: 'danger',
      img: '/src/assets/images/product_thermal_flask_1792472407419.jpg',
    },
    {
      id: '4',
      name: 'Ceremonial Uji Matcha 250g',
      totalRevenue: 'LKR 2.98M total',
      category: 'Pantry',
      price: 'LKR 14,200',
      sold: '210',
      stock: '3 left',
      stockType: 'warning',
      img: '/src/assets/images/product_matcha_jar_1792472407247.jpg',
    },
    {
      id: '5',
      name: 'Merino Wool Overcoat',
      totalRevenue: 'LKR 5.17M total',
      category: 'Apparel',
      price: 'LKR 45,000',
      sold: '115',
      stock: '38 in stock',
      stockType: 'success',
      img: '/src/assets/images/product_wool_overcoat_1792472408307.jpg',
    },
  ]);

  // Recent Orders
  const [orders, setOrders] = useState([
    {
      id: 'ORD-9842',
      initials: 'MV',
      avatarBg: 'bg-indigo-100 text-indigo-700',
      customer: 'Marcus Vance',
      email: 'm.vance@company.com',
      product: 'Apex Fit Pro Smart Watch (2x)',
      amount: 'LKR 50,000',
      status: 'Paid',
      statusColor: 'bg-emerald-50 text-emerald-700',
      date: '10 mins ago',
      shipping: 'Express Air (Colombo 07)',
    },
    {
      id: 'ORD-9841',
      initials: 'DP',
      avatarBg: 'bg-blue-100 text-blue-700',
      customer: 'Dilshan Perera',
      email: 'dilshan.p@gmail.com',
      product: 'Perfume UNDER SKIN',
      amount: 'LKR 25,000',
      status: 'Processing',
      statusColor: 'bg-blue-50 text-blue-700',
      date: '35 mins ago',
      shipping: 'Standard Ground',
    },
    {
      id: 'ORD-9840',
      initials: 'AC',
      avatarBg: 'bg-amber-100 text-amber-800',
      customer: 'Amanda Clark',
      email: 'amanda.c@designco.org',
      product: 'Ceremonial Matcha + Whisk',
      amount: 'LKR 18,700',
      status: 'Shipped',
      statusColor: 'bg-purple-50 text-purple-700',
      date: '1 hour ago',
      shipping: 'Courier Priority',
    },
    {
      id: 'ORD-9839',
      initials: 'SF',
      avatarBg: 'bg-slate-100 text-slate-700',
      customer: 'Suresh Fernando',
      email: 'suresh@fernandotech.lk',
      product: 'Stoneware Mug Set',
      amount: 'LKR 10,500',
      status: 'Delivered',
      statusColor: 'bg-slate-100 text-slate-700',
      date: '2 hours ago',
      shipping: 'Standard Ground',
    },
  ]);

  // Operations alerts come from the shared store in alertsData: the same array the Operations Alerts tab on the
  // Notifications screen reads, so acknowledging a row there clears the dot here and vice versa.
  const alerts = useSyncExternalStore(subscribeAlerts, getAlerts, getAlerts);
  // The bell previews only what still needs someone; resolved rows stay on the tab for the audit trail.
  const bellAlerts = openAlerts(alerts).slice(0, 5);
  /** Rows the operator cleared from this bell. Clearing is a preview-only dismissal — the queue still holds them open. */
  const [bellCleared, setBellCleared] = useState<string[]>([]);
  const bellVisible = bellAlerts.filter((a) => !bellCleared.includes(a.id));
  const bellClearedRows = openAlerts(alerts).filter((a) => bellCleared.includes(a.id));
  const bellUnread = bellVisible.filter((a) => !a.read).length;
  // Both header panels dismiss on a pointerdown outside them and on Escape.
  const bellRef = useDismiss(notificationsOpen, () => setNotificationsOpen(false));
  const profileRef = useDismiss(profileDropdownOpen, () => setProfileDropdownOpen(false));

  // ------------------------------------------------------------------ handlers: notifications and live-order simulation
  const clearBellAlert = (a: OpsAlert) => {
    setBellCleared((ids) => (ids.includes(a.id) ? ids : [...ids, a.id]));
    showToast(`Cleared from the bell — ${a.refLabel} stays open on Notifications › Operations Alerts.`);
  };

  const restoreBellAlerts = () => {
    showToast(bellClearedRows.length === 0 ? 'Nothing was cleared from this bell.' : `${bellClearedRows.length} row${bellClearedRows.length === 1 ? '' : 's'} back in the bell.`);
    setBellCleared([]);
  };

  const markBellRead = () => {
    const rows = bellVisible.filter((a) => !a.read);
    rows.forEach((a) => markAlertRead(a.id));
    showToast(rows.length === 0 ? 'Every alert shown in this bell was already read.' : `${rows.length} alert${rows.length === 1 ? '' : 's'} marked as read.`);
  };

  /**
   * Jump from a bell row to the screen that owns the alert. The queue's nav names are the sidebar names, so this
   * needs no mapping; an order reference additionally seeds the focus id the Orders screen consumes.
   */
  const openAlertTarget = (a: OpsAlert) => {
    markAlertRead(a.id);
    setNotificationsOpen(false);
    // Each nav name is a sidebar entry, so the jump needs no mapping. An order reference additionally seeds the
    // focus id the Orders screen consumes, and a Notifications alert hands over its id to open on that row.
    if (a.nav === 'Orders' && a.refId) setOrderFocus(a.refId);
    if (a.nav === 'Notifications') setAlertsFocus(a.id);
    setActiveNav(a.nav);
  };

  // Simulate incoming live order
  const handleSimulateNewOrder = () => {
    const randomOrderNum = Math.floor(1000 + Math.random() * 9000);
    const id = `ORD-${randomOrderNum}`;
    const newOrd = {
      id,
      initials: 'JL',
      avatarBg: 'bg-emerald-100 text-emerald-800',
      customer: 'Jessica Liu',
      email: 'jess.liu@pacific.io',
      product: 'Ceremonial Uji Matcha (1x)',
      amount: 'LKR 14,200',
      status: 'Paid',
      statusColor: 'bg-emerald-50 text-emerald-700',
      date: 'Just now',
      shipping: 'Express Priority',
    };
    setOrders((prev) => [newOrd, ...prev.slice(0, 5)]);
    // The order also enters the shared alert queue, which is what lights the bell: the same alert the
    // Notifications tab lists, and its dedupe key is the order id, so repeat clicks cannot stack.
    raiseOrderAlert({ id: `#${id}`, customer: newOrd.customer, product: newOrd.product, amount: newOrd.amount });
    showToast(`New live order #${id} received · flagged in the alert queue.`);
  };

  // ------------------------------------------------------------------ derived: global search filters and the stock-adjust round trip
  // Filter products by search query
  const filteredProducts = topProducts.filter(
    (p) =>
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Filter orders by search query
  const filteredOrders = orders.filter(
    (o) =>
      o.customer.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.product.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Open adjust modal
  const openAdjustModal = (item: { id: string; name: string; sku: string; left: number }) => {
    setAdjustingItem(item);
    setAdjustQty(item.left);
  };

  // Commits the stepper value into stockAlerts only; the drawer's separate allInventory copy is untouched.
  const saveAdjustedStock = () => {
    if (!adjustingItem) return;
    setStockAlerts((prev) =>
      prev.map((i) => (i.id === adjustingItem.id ? { ...i, left: adjustQty } : i))
    );
    showToast(`Stock updated for ${adjustingItem.name} (${adjustQty} units)`);
    setAdjustingItem(null);
  };

  // ------------------------------------------------------------------ navigation data: sidebar groups and their items
  // Module feature flags live here rather than inside Settings because the console's own navigation is what they
  // gate: switching Loyalty off has to remove the Loyalty entry from this list, not just dim a tile elsewhere.
  const [flags, setFlags] = useState<Record<string, boolean>>(initialFlags);
  const gate = gatedNavs();
  const navSections = [
    {
      title: 'OVERVIEW',
      items: [
        { name: 'Dashboard', icon: LayoutDashboard },
        { name: 'Reports', icon: BarChart2 },
      ],
    },
    {
      title: 'SALES',
      items: [
        { name: 'Products', icon: Package },
        { name: 'Categories', icon: Menu },
        { name: 'Collections', icon: Layers },
        { name: 'Inventory', icon: Archive },
        { name: 'Orders', icon: ShoppingBag },
        { name: 'Transactions', icon: CreditCard },
        { name: 'Refunds', icon: RotateCcw },
        { name: 'Abandoned Carts', icon: ShoppingCart },
      ],
    },
    {
      title: 'CUSTOMERS',
      items: [{ name: 'Users', icon: Users }],
    },
    {
      title: 'GROWTH',
      items: [
        { name: 'Coupons', icon: Ticket },
        { name: 'Packages', icon: Gift },
        { name: 'Loyalty', icon: Star },
        { name: 'Reviews', icon: MessageSquare },
      ],
    },
    {
      title: 'OPERATIONS',
      items: [
        { name: 'Banners', icon: ImageIcon },
        { name: 'Pages', icon: FileText },
        { name: 'Shipping', icon: Truck },
        { name: 'Notifications', icon: Bell },
      ],
    },
    {
      title: 'SYSTEM',
      items: [
        { name: 'Roles & Permissions', icon: ShieldCheck },
        { name: 'Settings', icon: Settings },
      ],
    },
  ];

  /** A flag that is off takes its module's destination out of the rail; an emptied group loses its heading too. */
  const visibleNavSections = navSections
    .map((sec) => ({ ...sec, items: sec.items.filter((i) => !(gate[i.name] && !flags[gate[i.name]])) }))
    .filter((sec) => sec.items.length);

  // ------------------------------------------------------------------ render: frame, routed content, then shell overlays
  return (
    <CrumbsProvider>
    {/* Provider wraps the whole tree so any mounted screen can publish its trail to the sticky CrumbsBar. */}
    <div className="min-h-screen bg-[#F5F5F4] text-slate-800 font-['Inter',sans-serif] flex">
      {/* Toast Notification */}
      {/* ------------------------------------------------------------------ toast (fixed pill, cleared by showToast's 3s timer) */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-[100] bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-xl flex items-center gap-2 animate-in fade-in slide-in-from-top-2 border border-slate-700">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Mobile Drawer Overlay */}
      {/* Backdrop: clicking it closes the drawer by clearing mobileMenuOpen */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* ================= SIDEBAR ================= */}
      {/* ------------------------------------------------------------------ sidebar (sticky desktop rail, off-canvas drawer on mobile) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 h-screen w-64 bg-[#094777] text-white flex flex-col justify-between z-50 transition-transform duration-300 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="p-6 pb-6 flex items-center justify-between border-b border-white/10">
          <button
            onClick={() => setActiveNav('Dashboard')}
            className="flex items-center gap-3 text-left cursor-pointer"
          >
            <div className="w-6 h-6 rounded-full bg-[#f49320] shadow-[0_2px_8px_rgba(244,147,32,0.35)] shrink-0" />
            <span className="text-xl font-bold tracking-tight text-white">
              Aéthos
            </span>
          </button>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Collapsible Navigation Sections matching Component_44_d820dd5f.png */}
        <div className="flex-1 overflow-y-auto px-4 py-6 space-y-4 scrollbar-thin scrollbar-thumb-white/10">
          {visibleNavSections.map((sec) => {
            const isOpen = openSections[sec.title];
            return (
              <div key={sec.title} className="space-y-1">
                {/* Accordion Header */}
                <button
                  type="button"
                  onClick={() => toggleSection(sec.title)}
                  className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold tracking-wider text-slate-300/90 hover:text-white uppercase transition-colors rounded-lg hover:bg-white/5 cursor-pointer group select-none"
                >
                  <span className="font-semibold tracking-wider">{sec.title}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400/90 group-hover:text-white transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-white' : 'rotate-0'
                    }`}
                  />
                </button>

                {/* Submenu with animated expansion */}
                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-200 ease-in-out ${
                    isOpen ? 'grid-rows-[1fr] opacity-100 my-1' : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                  }`}
                >
                  <div className="overflow-hidden pl-2 pr-1 space-y-0.5">
                    {sec.items.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeNav === item.name;
                      return (
                        <button
                          key={item.name}
                          onClick={() => {
                            // Routing side effects: names absent from PAGED_NAV only toast instead of navigating.
                            setActiveNav(item.name);
                            setMobileMenuOpen(false);
                            if (item.name === 'Products') {
                              showToast('Opened Products Catalog.');
                            }
                            else if (item.name === 'Reports') {
                              showToast('Opened Reports & Analytics.');
                            }
                            else if (!PAGED_NAV.includes(item.name)) {
                              showToast(`Opened ${item.name} section.`);
                            }
                          }}
                          className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                            isActive
                              ? 'bg-white/15 text-white font-semibold shadow-xs'
                              : 'text-slate-300/85 hover:text-white hover:bg-white/6'
                          }`}
                        >
                          <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                          <span className="truncate">{item.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Profile Lockup matching Component_44_d820dd5f.png */}
        {/* Sidebar footer: the avatar block is a shortcut to Profile, the adjacent icon opens the logout modal */}
        <div className="p-4 border-t border-white/10 bg-[#094777] flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              setActiveNav('Profile');
              setMobileMenuOpen(false);
            }}
            className="flex items-center gap-3 min-w-0 text-left hover:opacity-90 transition-opacity cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-full bg-white text-[#094777] font-bold text-sm flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
              {currentAvatar === NO_AVATAR ? (
                <span className="font-bold text-xs text-[#094777]">{OPERATOR.initials}</span>
              ) : (
                <img
                  src={currentAvatar}
                  alt={OPERATOR.name}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate group-hover:underline">{OPERATOR.name}</div>
              <div className="text-[11px] text-slate-300/80 truncate">{OPERATOR.clearance}</div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setLogoutModalOpen(true)}
            title="Log Out of Aéthos Console"
            className="p-1.5 rounded-lg text-slate-300/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* ================= MAIN CONTENT ================= */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {/* Top Bar Header */}
        {/* Sticky block: the nav bar and the screen's breadcrumb pin together */}
        {/* ------------------------------------------------------------------ sticky block (z-30: below the z-50 overlays, above scrolling content) */}
        <div className="sticky top-0 z-30">
        <header className="bg-white border-b border-slate-200/80 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          {/* Left: Mobile hamburger & Breadcrumb */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <div className="text-[11px] text-slate-400 flex items-center gap-1 font-medium">
                <span>Admin</span>
                <span>›</span>
                {activeNav === 'Profile' || activeNav === 'Settings' ? (
                  <>
                    <span>System</span>
                    <span>›</span>
                    <span className="text-slate-600 font-semibold">{activeNav}</span>
                  </>
                ) : activeNav === 'Products' ? (
                  <>
                    <span>Catelog</span>
                    <span>›</span>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => setActiveNav('Dashboard')}
                      className="hover:text-slate-600 transition-colors cursor-pointer"
                    >
                      Overview
                    </button>
                    <span>›</span>
                  </>
                )}
              </div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight leading-none mt-0.5">
                {activeNav}
              </h1>
            </div>
          </div>

          {/* Center: Live Syncing & Search */}
          <div className="hidden md:flex items-center gap-4">
            <button
              onClick={() => {
                setLiveFeedActive(!liveFeedActive);
                showToast(liveFeedActive ? 'Live syncing paused.' : 'Live syncing active.');
              }}
              className="flex items-center gap-2 text-xs font-medium text-slate-600 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 rounded-full border border-slate-200/60 transition-colors cursor-pointer"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  liveFeedActive ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                }`}
              />
              <span>{liveFeedActive ? 'Live Syncing' : 'Sync Paused'}</span>
            </button>

            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products or orders..."
                className="w-64 pl-3.5 pr-9 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777] transition-all"
              />
              {searchQuery ? (
                <button
                  onClick={() => setSearchQuery('')}
                  className="text-slate-400 hover:text-slate-600 absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              )}
            </div>
          </div>

          {/* Right: Actions & User Avatar */}
          <div className="flex items-center gap-2 sm:gap-4 relative">
            <button
              onClick={() => {
                const el = document.querySelector('input[placeholder*="Search"]');
                if (el instanceof HTMLInputElement) el.focus();
              }}
              title="Focus search"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>

            {/* Notification Bell with Dropdown */}
            <div ref={bellRef} className="relative">
              <button
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                title={
                  bellUnread === 0
                    ? 'No unread operation in this bell'
                    : `${bellUnread} unread operation${bellUnread === 1 ? '' : 's'} need attention`
                }
                className="relative p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {bellUnread > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500 border-2 border-white" />
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-96 bg-white rounded-xl shadow-2xl border border-slate-200 p-4 z-50 text-xs">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <span className="font-bold text-slate-900 text-sm">
                      Operations Alerts
                      {openAlerts(alerts).length > 0 && (
                        <span className="ml-1.5 text-[10px] font-semibold text-slate-400">
                          {openAlerts(alerts).length} open
                          {bellClearedRows.length > 0 && ` · ${bellClearedRows.length} cleared from this bell`}
                        </span>
                      )}
                    </span>
                    <button
                      onClick={markBellRead}
                      disabled={bellUnread === 0}
                      title={bellUnread === 0 ? 'Every alert shown here is already read' : 'Mark every alert shown in this bell as read'}
                      className="text-blue-600 hover:underline disabled:opacity-40 disabled:cursor-not-allowed text-[11px] font-semibold cursor-pointer"
                    >
                      Mark all as read
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto my-1">
                    {bellVisible.length === 0 ? (
                      <p className="py-6 text-center text-[11px] text-slate-500">
                        {bellClearedRows.length > 0
                          ? `Nothing left in this bell — ${bellClearedRows.length} row${bellClearedRows.length === 1 ? '' : 's'} cleared below are still open on the queue.`
                          : 'Nothing is open. Every alert in the queue has been resolved.'}
                      </p>
                    ) : (
                      bellVisible.map((a) => (
                        <div key={a.id} className={`flex items-start gap-1 py-2.5 group ${a.read ? 'opacity-70' : ''}`}>
                          <button
                            onClick={() => openAlertTarget(a)}
                            title={`Open the ${a.nav} screen to work on ${a.refLabel}`}
                            className="flex-1 min-w-0 text-left cursor-pointer"
                          >
                            <div className="flex items-start justify-between gap-2 font-semibold text-slate-800">
                              <span className="flex items-start gap-1.5 min-w-0">
                                <span className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${SEVERITY[a.severity].dot}`} />
                                <span className="group-hover:text-[#094777]">{a.title}</span>
                              </span>
                              <span className="text-[10px] text-slate-400 font-normal shrink-0">{alertAgo(a.firedMinAgo)}</span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5 ml-3 line-clamp-2">{a.detail}</p>
                          </button>
                          <button
                            onClick={() => clearBellAlert(a)}
                            title="Clear this from the bell. The alert stays open on Notifications › Operations Alerts."
                            aria-label={`Clear ${a.title} from the bell`}
                            className="shrink-0 self-center p-1.5 rounded-lg text-slate-300 hover:text-slate-600 hover:bg-slate-100 cursor-pointer transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                  {bellClearedRows.length > 0 && (
                    <button
                      onClick={restoreBellAlerts}
                      title="Put the rows you cleared back into this bell. Nothing was changed on the queue."
                      className="w-full mb-1 py-1 text-center text-[11px] font-semibold text-slate-500 hover:text-[#094777] hover:bg-slate-50 rounded-lg cursor-pointer"
                    >
                      Restore {bellClearedRows.length} cleared row{bellClearedRows.length === 1 ? '' : 's'}
                    </button>
                  )}
                  <button
                    onClick={() => {
                      // The bell previews five rows; the full queue, its filters and the trace live on the Notifications screen.
                      setNotificationsOpen(false);
                      setAlertsFocus(null);
                      setActiveNav('Notifications');
                    }}
                    className="w-full mt-2 py-1.5 text-center text-[#094777] hover:bg-[#094777]/5 rounded-lg font-semibold cursor-pointer"
                  >
                    View the full alert queue, inquiries &amp; logs
                  </button>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div ref={profileRef} className="relative">
              <div className="flex items-center gap-1 pl-2 sm:pl-3 border-l border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setActiveNav('Profile');
                    setProfileDropdownOpen(false);
                  }}
                  className="flex items-center gap-3 cursor-pointer hover:opacity-85 transition-opacity"
                  title="View Administrator Profile"
                >
                  {currentAvatar === NO_AVATAR ? (
                    <div className="w-9 h-9 rounded-full bg-[#094777] text-white font-bold text-xs flex items-center justify-center border border-slate-200 shadow-xs">
                      {OPERATOR.initials}
                    </div>
                  ) : (
                    <img
                      src={currentAvatar}
                      alt={OPERATOR.name}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-full object-cover border border-slate-200 shadow-xs"
                      onError={(e) => {
                        e.currentTarget.src = OPERATOR.headshot;
                      }}
                    />
                  )}
                  <div className="hidden sm:block text-left">
                    <div className="text-xs font-semibold text-slate-800 leading-tight">
                      {OPERATOR.name}
                    </div>
                    <div className="text-[11px] text-slate-400 leading-tight">{OPERATOR.clearance}</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                  className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded transition-colors cursor-pointer hidden sm:block"
                  title="Toggle user menu"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>

              {profileDropdownOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50 text-xs animate-in fade-in zoom-in-95 duration-150">
                  <div className="px-3 py-2 border-b border-slate-100">
                    <div className="font-semibold text-slate-800">{OPERATOR.name}</div>
                    <div className="text-[11px] text-slate-400">{OPERATOR.email}</div>
                  </div>
                  <button
                    onClick={() => {
                      setProfileDropdownOpen(false);
                      setActiveNav('Profile');
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-slate-50 text-slate-700 font-medium cursor-pointer"
                  >
                    Administrator Profile
                  </button>
                  <button
                    onClick={() => {
                      setProfileDropdownOpen(false);
                      setActiveNav('Profile');
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-slate-50 text-slate-700 cursor-pointer"
                  >
                    Account & Avatar Settings
                  </button>
                  <div className="border-t border-slate-100 my-1" />
                  <button
                    onClick={() => {
                      setProfileDropdownOpen(false);
                      setLogoutModalOpen(true);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-red-50 text-red-600 font-medium cursor-pointer flex items-center justify-between"
                  >
                    <span>Sign Out</span>
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
          <CrumbsBar />
        </div>

        {/* Content Body */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1400px] w-full mx-auto space-y-6">
          {/* ------------------------------------------------------------------ screen routing switch (activeNav -> child component) */}
          {/* Each screen gets showToast plus, where relevant, callbacks that move activeNav or hand over an order id. */}
          {activeNav === 'Settings' ? (
            <SettingsScreen
              showToast={showToast}
              // Group panels hand control back to the screen that owns the data they reference.
              onGo={(nav) => setActiveNav(nav)}
              // The shell keeps the module switches so its own sidebar reacts to them.
              flags={flags}
              onFlagChange={(key, next) => setFlags((f) => ({ ...f, [key]: next }))}
            />
          ) : activeNav === 'Profile' ? (
            <Profile
              currentAvatar={currentAvatar}
              onAvatarChange={handleAvatarChange}
              onBackToDashboard={() => setActiveNav('Dashboard')}
              showToast={showToast}
            />
          ) : activeNav === 'Reports' ? (
            <Reports
              onBackToDashboard={() => setActiveNav('Dashboard')}
              showToast={showToast}
            />
          ) : activeNav === 'Products' ? (
            <Products
              onBackToDashboard={() => setActiveNav('Dashboard')}
              showToast={showToast}
            />
          ) : activeNav === 'Categories' ? (
            <Categories showToast={showToast} />
          ) : activeNav === 'Collections' ? (
            <Collections showToast={showToast} />
          ) : activeNav === 'Inventory' ? (
            <Inventory showToast={showToast} />
          ) : activeNav === 'Orders' ? (
            <Orders
              showToast={showToast}
              focusOrderId={orderFocus}
              onFocusHandled={() => setOrderFocus(null)}
            />
          ) : activeNav === 'Transactions' ? (
            <Transactions
              showToast={showToast}
              onOpenOrder={(id) => {
                // Stores the id in orderFocus, then jumps to Orders, which consumes it via focusOrderId.
                setOrderFocus(id);
                setActiveNav('Orders');
              }}
            />
          ) : activeNav === 'Refunds' ? (
            <Refunds
              showToast={showToast}
              onOpenOrder={(id) => {
                setOrderFocus(id);
                setActiveNav('Orders');
              }}
            />
          ) : activeNav === 'Abandoned Carts' ? (
            <AbandonedCarts
              showToast={showToast}
              onOpenOrder={(id) => {
                setOrderFocus(id);
                setActiveNav('Orders');
              }}
            />
          ) : activeNav === 'Users' ? (
            <UsersScreen
              showToast={showToast}
              onOpenOrder={(id) => {
                setOrderFocus(id);
                setActiveNav('Orders');
              }}
            />
          ) : activeNav === 'Coupons' ? (
            <Coupons showToast={showToast} onOpenReports={() => setActiveNav('Reports')} />
          ) : activeNav === 'Packages' ? (
            <Packages showToast={showToast} />
          ) : activeNav === 'Loyalty' ? (
            <Loyalty showToast={showToast} />
          ) : activeNav === 'Reviews' ? (
            <Reviews showToast={showToast} onOpenPackages={() => setActiveNav('Packages')} onOpenUsers={() => setActiveNav('Users')} />
          ) : activeNav === 'Shipping' ? (
            <Shipping showToast={showToast} onOpenOrders={() => setActiveNav('Orders')} />
          ) : activeNav === 'Banners' ? (
            <Banners showToast={showToast} />
          ) : activeNav === 'Pages' ? (
            <Pages showToast={showToast} />
          ) : activeNav === 'Roles & Permissions' ? (
            <Roles showToast={showToast} />
          ) : activeNav === 'Notifications' ? (
            <Notifications
              showToast={showToast}
              onOpenOrder={(id) => {
                // Same hand-off the Transactions and Refunds screens use: an empty id just opens the ledger unfiltered.
                if (id) setOrderFocus(id);
                setActiveNav('Orders');
              }}
              onOpenUsers={() => setActiveNav('Users')}
              onOpenInventory={() => setActiveNav('Inventory')}
              onOpenShipping={() => setActiveNav('Shipping')}
              // Bell hand-off: the id of the alert the operator clicked, consumed once the tab opens it.
              focusAlert={alertsFocus}
              onFocusAlertHandled={() => setAlertsFocus(null)}
              // An alert row that names an order jumps here, reusing the same order-focus channel as the ledger.
              onOpenNav={(nav, id) => {
                if (nav === 'Orders' && id) setOrderFocus(id);
                setActiveNav(nav);
              }}
            />
          ) : (
            <>
              {/* No mapping matched: this inline block is the home Dashboard screen (activeNav 'Dashboard' or unmapped names). */}
              {/* Welcome Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                Welcome back, Marcus
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Here's what is happening with Aéthos Premium US stores today.
              </p>
            </div>

            {/* Quick action: Simulate Live Order */}
            <button
              onClick={handleSimulateNewOrder}
              className="self-start sm:self-auto px-3.5 py-1.5 text-xs font-semibold bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-700 shadow-sm transition-all flex items-center gap-2 cursor-pointer active:scale-95"
            >
              <RefreshCw className="w-3.5 h-3.5 text-blue-600" />
              <span>Simulate New Order</span>
            </button>
          </div>

          {/* ================= ROW 1: 4 METRIC CARDS ================= */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {/* Metric 1 */}
            <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.02)] hover:border-slate-300 transition-colors">
              <div className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                TOTAL REVENUE
              </div>
              <div className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight mt-2 tabular-nums">
                {currentDataset.kpi.revenue}
              </div>
              <div className="flex items-center gap-1 text-xs text-emerald-600 font-medium mt-2">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>{currentDataset.kpi.revChange}</span>
                <span className="text-slate-400 font-normal">vs last period</span>
              </div>
            </div>

            {/* Metric 2 */}
            <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.02)] hover:border-slate-300 transition-colors">
              <div className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                ORDERS {timeRange === '7D' ? 'THIS WEEK' : timeRange === '1Y' ? 'THIS YEAR' : 'TODAY'}
              </div>
              <div className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight mt-2 tabular-nums">
                {currentDataset.kpi.orders}
              </div>
              <div className="flex items-center gap-1 text-xs text-emerald-600 font-medium mt-2">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>{currentDataset.kpi.ordChange}</span>
                <span className="text-slate-400 font-normal">vs prior</span>
              </div>
            </div>

            {/* Metric 3 */}
            <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.02)] hover:border-slate-300 transition-colors">
              <div className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                AVG. ORDER VALUE
              </div>
              <div className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight mt-2 tabular-nums">
                {currentDataset.kpi.aov}
              </div>
              <div className={`flex items-center gap-1 text-xs font-medium mt-2 ${currentDataset.kpi.aovChange.startsWith('-') ? 'text-rose-500' : 'text-emerald-600'}`}>
                {currentDataset.kpi.aovChange.startsWith('-') ? (
                  <TrendingDown className="w-3.5 h-3.5" />
                ) : (
                  <TrendingUp className="w-3.5 h-3.5" />
                )}
                <span>{currentDataset.kpi.aovChange}</span>
                <span className="text-slate-400 font-normal">vs last period</span>
              </div>
            </div>

            {/* Metric 4 */}
            <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.02)] hover:border-slate-300 transition-colors">
              <div className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                NEW CUSTOMERS
              </div>
              <div className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight mt-2 tabular-nums">
                {currentDataset.kpi.cust}
              </div>
              <div className="flex items-center gap-1 text-xs text-emerald-600 font-medium mt-2">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>{currentDataset.kpi.custChange}</span>
                <span className="text-slate-400 font-normal">vs last period</span>
              </div>
            </div>
          </div>

          {/* ================= ROW 2: SALES PERFORMANCE & LOW STOCK ================= */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Sales Performance Chart (8 cols) */}
            <div className="lg:col-span-8 bg-white p-6 rounded-xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex flex-col justify-between">
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 tracking-tight">
                      Sales Performance
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Revenue trend over selected period ({timeRange})
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    {/* Legend */}
                    <div className="flex items-center gap-3 text-xs text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#094777]" />
                        <span>Revenue</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#f59e0b]" />
                        <span>Orders</span>
                      </div>
                    </div>

                    {/* Range Tabs */}
                    <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-xs font-medium">
                      {(['7D', '30D', '1Y'] as const).map((r) => (
                        <button
                          key={r}
                          onClick={() => {
                            setTimeRange(r);
                            showToast(`Filter applied: ${r}`);
                          }}
                          className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                            timeRange === r
                              ? 'bg-white text-slate-900 shadow-sm font-semibold'
                              : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* SVG Line / Area Chart */}
                <div className="relative h-64 w-full">
                  <svg
                    className="w-full h-full overflow-visible"
                    viewBox="0 0 600 260"
                    preserveAspectRatio="none"
                  >
                    <defs>
                      <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#094777" stopOpacity="0.12" />
                        <stop offset="100%" stopColor="#094777" stopOpacity="0.00" />
                      </linearGradient>
                      <linearGradient id="orderFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.08" />
                        <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.00" />
                      </linearGradient>
                    </defs>

                    {/* Horizontal Grid lines */}
                    <line x1="0" y1="50" x2="600" y2="50" stroke="#f1f5f9" strokeDasharray="4 4" />
                    <line x1="0" y1="110" x2="600" y2="110" stroke="#f1f5f9" strokeDasharray="4 4" />
                    <line x1="0" y1="170" x2="600" y2="170" stroke="#f1f5f9" strokeDasharray="4 4" />
                    <line x1="0" y1="230" x2="600" y2="230" stroke="#e2e8f0" />

                    {/* Area fill under revenue */}
                    <path
                      d={`M ${currentDataset.points[0].x},${currentDataset.points[0].yRev} ${currentDataset.points
                        .slice(1)
                        .map((p) => `L ${p.x},${p.yRev}`)
                        .join(' ')} L ${currentDataset.points[currentDataset.points.length - 1].x},230 L ${
                        currentDataset.points[0].x
                      },230 Z`}
                      fill="url(#revenueFill)"
                    />

                    {/* Area fill under orders */}
                    <path
                      d={`M ${currentDataset.points[0].x},${currentDataset.points[0].yOrd} ${currentDataset.points
                        .slice(1)
                        .map((p) => `L ${p.x},${p.yOrd}`)
                        .join(' ')} L ${currentDataset.points[currentDataset.points.length - 1].x},230 L ${
                        currentDataset.points[0].x
                      },230 Z`}
                      fill="url(#orderFill)"
                    />

                    {/* Orders Spline (amber dashed) */}
                    <path
                      d={`M ${currentDataset.points[0].x},${currentDataset.points[0].yOrd} ${currentDataset.points
                        .slice(1)
                        .map((p) => `L ${p.x},${p.yOrd}`)
                        .join(' ')}`}
                      fill="none"
                      stroke="#f59e0b"
                      strokeWidth="2"
                      strokeDasharray="4 4"
                    />

                    {/* Revenue Spline (smooth deep navy) */}
                    <path
                      d={`M ${currentDataset.points[0].x},${currentDataset.points[0].yRev} ${currentDataset.points
                        .slice(1)
                        .map((p) => `L ${p.x},${p.yRev}`)
                        .join(' ')}`}
                      fill="none"
                      stroke="#094777"
                      strokeWidth="2.5"
                    />

                    {/* Active vertical guideline for selected date */}
                    <line
                      x1={activeHoverData.x}
                      y1="50"
                      x2={activeHoverData.x}
                      y2="230"
                      stroke="#94a3b8"
                      strokeWidth="1.5"
                      strokeDasharray="3 3"
                    />

                    {/* Interactive points on revenue curve */}
                    {currentDataset.points.map((p) => (
                      <circle
                        key={p.date}
                        cx={p.x}
                        cy={p.yRev}
                        r={p.date === activeHoverData.date ? 5 : 3.5}
                        fill={p.date === activeHoverData.date ? '#094777' : '#ffffff'}
                        stroke="#094777"
                        strokeWidth="2"
                        className="cursor-pointer transition-all"
                        onMouseEnter={() => setHoveredPointDate(p.date)}
                        onClick={() => setHoveredPointDate(p.date)}
                      />
                    ))}

                    {/* Point circle on orders curve */}
                    <circle
                      cx={activeHoverData.x}
                      cy={activeHoverData.yOrd}
                      r="4"
                      fill="#f59e0b"
                    />
                  </svg>

                  {/* Floating tooltip badge */}
                  {/* Horizontal spot maps the point's x inside the 600-unit viewBox onto a left percentage */}
                  <div
                    className="absolute pointer-events-none -top-2 transform -translate-x-1/2 bg-[#094777] text-white px-3 py-1.5 rounded-lg text-xs font-medium shadow-lg flex items-center gap-1.5 whitespace-nowrap z-10 transition-all duration-150"
                    style={{ left: `${(activeHoverData.x / 600) * 100}%` }}
                  >
                    <span className="w-2 h-2 rounded-full bg-[#f49320]" />
                    <span>
                      {activeHoverData.date}: LKR {activeHoverData.rev.toLocaleString()} ({activeHoverData.orders} orders)
                    </span>
                  </div>
                </div>
              </div>

              {/* X Axis Dates */}
              <div className="flex justify-between text-[11px] text-slate-400 mt-2 font-medium px-2">
                {currentDataset.points.map((p) => (
                  <button
                    key={p.date}
                    onClick={() => setHoveredPointDate(p.date)}
                    onMouseEnter={() => setHoveredPointDate(p.date)}
                    className={`hover:text-slate-800 transition-colors cursor-pointer ${
                      p.date === activeHoverData.date ? 'font-bold text-slate-900' : ''
                    }`}
                  >
                    {p.date}
                  </button>
                ))}
              </div>
            </div>

            {/* Low Stock Alerts (4 cols) */}
            <div className="lg:col-span-4 bg-white p-6 rounded-xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-5">
                  <h3 className="text-base font-bold text-slate-900 tracking-tight">
                    Low Stock Alerts
                  </h3>
                  <button
                    onClick={() => setInventoryDrawerOpen(true)}
                    className="bg-amber-100/70 hover:bg-amber-100 text-amber-800 text-[11px] font-semibold px-2 py-0.5 rounded-full cursor-pointer transition-colors"
                  >
                    {stockAlerts.length} items
                  </button>
                </div>

                {/* Stock Items List */}
                <div className="space-y-4">
                  {stockAlerts.map((item) => (
                    <div key={item.id} className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-slate-800">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {item.sku}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-xs font-semibold tabular-nums ${
                              item.left === 0 ? 'text-rose-600' : 'text-amber-600'
                            }`}
                          >
                            {item.left} left
                          </span>
                          <button
                            type="button"
                            onClick={() => openAdjustModal(item)}
                            className="px-2.5 py-1 rounded border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer active:scale-95"
                          >
                            Adjust
                          </button>
                        </div>
                      </div>

                      {/* Mini stock level bar */}
                      <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            item.left === 0 ? 'w-2 bg-rose-500' : 'bg-amber-500'
                          }`}
                          style={{
                            width: item.left === 0 ? '4%' : `${Math.min(item.left * 10, 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* View all inventory CTA */}
              <button
                type="button"
                onClick={() => setInventoryDrawerOpen(true)}
                className="mt-6 w-full py-2.5 px-3 rounded-lg bg-blue-50/70 hover:bg-blue-100/70 text-blue-700 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer active:scale-98"
              >
                <span>View All Inventory (14 alerts)</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* ================= ROW 3: SALES BY CATEGORY ================= */}
          <div className="bg-white p-6 rounded-xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-base font-bold text-slate-900 tracking-tight">
                    Sales by Category
                  </h3>
                  <button
                    onClick={() =>
                      showToast('Sales by category shows revenue attribution across current store departments.')
                    }
                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Revenue contribution across catalog divisions
                </p>
              </div>

              {/* Filters matching image_0cb6b0b7.png */}
              <div className="flex items-center gap-2">
                <div className="relative">
                  <select
                    value={selectedCategoryMonth}
                    onChange={(e) => {
                      setSelectedCategoryMonth(e.target.value);
                      showToast(`Category period: ${e.target.value}`);
                    }}
                    className="text-xs font-medium text-[#2563eb] bg-[#eff3f9] hover:bg-[#e4ebf5] border border-[#e2eaf5] rounded-lg px-3 py-1.5 pr-6 appearance-none focus:outline-none cursor-pointer transition-colors"
                  >
                    <option>This Month</option>
                    <option>Last Month</option>
                    <option>This Quarter</option>
                    <option>This Year</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#2563eb] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                <div className="relative">
                  <select
                    value={selectedChannel}
                    onChange={(e) => {
                      setSelectedChannel(e.target.value);
                      showToast(`Channel filtered: ${e.target.value}`);
                    }}
                    className="text-xs font-medium text-[#2563eb] bg-[#eff3f9] hover:bg-[#e4ebf5] border border-[#e2eaf5] rounded-lg px-3 py-1.5 pr-6 appearance-none focus:outline-none cursor-pointer transition-colors"
                  >
                    <option>All Channels</option>
                    <option>Direct Storefront</option>
                    <option>Mobile App</option>
                    <option>Wholesale</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#2563eb] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Content: Donut Chart + Category Breakdown matching image_0cb6b0b7.png */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center py-2">
              {/* Left Donut Chart with rounded pill caps */}
              <div className="lg:col-span-5 flex flex-col items-center justify-center">
                <div className="relative w-52 h-52 sm:w-56 sm:h-56 flex items-center justify-center">
                  <svg className="w-full h-full overflow-visible" viewBox="0 0 100 100">
                    {/* Donut Segments with rounded caps */}
                    {categories.map((cat, idx) => {
                      const isHovered = activeCategoryIndex === idx;
                      return (
                        <path
                          key={cat.name}
                          d={cat.path}
                          fill="none"
                          stroke={cat.color}
                          strokeWidth={isHovered ? 12.5 : 10.5}
                          strokeLinecap="round"
                          className="transition-all duration-200 cursor-pointer"
                          onMouseEnter={() => setActiveCategoryIndex(idx)}
                          onMouseLeave={() => setActiveCategoryIndex(null)}
                          onClick={() => {
                            setSelectedCategoryForModal(cat);
                            setCategoryDetailModalOpen(true);
                          }}
                        />
                      );
                    })}
                  </svg>
                  {/* Center Hole Details matching image_0cb6b0b7.png */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none select-none">
                    <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                      {activeCategoryIndex !== null
                        ? categories[activeCategoryIndex].name.split(' ')[0]
                        : 'TOTAL SALES'}
                    </span>
                    <span className="text-xl font-bold text-slate-900 tracking-tight mt-0.5 tabular-nums">
                      {activeCategoryIndex !== null
                        ? categories[activeCategoryIndex].amount
                        : 'LKR 111,050'}
                    </span>
                    <span className="text-xs font-semibold text-[#10b981] mt-0.5">
                      {activeCategoryIndex !== null
                        ? categories[activeCategoryIndex].percent
                        : '5 Categories'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right: Category Table / Cards matching image_0cb6b0b7.png */}
              <div className="lg:col-span-7 space-y-2">
                {categories.map((cat, idx) => {
                  const isHovered = activeCategoryIndex === idx;
                  return (
                    <div
                      key={cat.name}
                      onMouseEnter={() => setActiveCategoryIndex(idx)}
                      onMouseLeave={() => setActiveCategoryIndex(null)}
                      onClick={() => {
                        setSelectedCategoryForModal(cat);
                        setCategoryDetailModalOpen(true);
                      }}
                      className={`p-3 px-4 rounded-xl bg-[#F5F5F4] transition-all flex items-center justify-between gap-4 cursor-pointer ${
                        isHovered ? 'bg-[#ebebeb] shadow-xs' : 'hover:bg-[#eaeae9]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 shadow-2xs"
                          style={{ backgroundColor: cat.dotColor || cat.color }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 truncate">
                            {cat.name}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 font-normal">
                            {cat.orders}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-6 sm:gap-10 shrink-0">
                        <span
                          className={`text-xs font-semibold ${
                            cat.changeType === 'positive'
                              ? 'text-[#10b981]'
                              : cat.changeType === 'neutral'
                              ? 'text-[#3b82f6]'
                              : 'text-[#ef4444]'
                          }`}
                        >
                          {cat.change}
                        </span>
                        <div className="text-right min-w-[90px]">
                          <div className="text-xs font-bold text-slate-900 tabular-nums">
                            {cat.amount}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 font-normal">
                            {cat.percent}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Footer matching image_0cb6b0b7.png */}
            <div className="mt-6 pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-2">
              <span>
                Top channel contributor: <strong className="text-slate-600 font-semibold">Direct Storefront (64%)</strong>
              </span>
              <button
                type="button"
                onClick={() => setCategoryDetailModalOpen(true)}
                className="text-xs font-semibold text-[#4f46e5] hover:text-[#4338ca] flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>View Category Performance</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* ================= ROW 4: TOP SELLING PRODUCTS & RECENT ORDERS ================= */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Top Selling Products (8 cols) */}
            <div className="lg:col-span-8 bg-white p-6 rounded-xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                <div>
                  <h3 className="text-base font-bold text-slate-900 tracking-tight">
                    Top Selling Products
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    High velocity merchandise across all channels
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <select
                    value={selectedProductMonth}
                    onChange={(e) => {
                      setSelectedProductMonth(e.target.value);
                      showToast(`Product timeframe: ${e.target.value}`);
                    }}
                    className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-slate-300 cursor-pointer"
                  >
                    <option>This Month</option>
                    <option>Last Month</option>
                    <option>All Time</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setCatalogModalOpen(true)}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
                  >
                    <span>Catalog</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Products Table */}
              <div className="overflow-x-auto">
                <table className={`${T.table} min-w-[640px]`}>
                  <thead className={T.thead}>
                    <tr className={T.headRow}>
                      <th className={T.th}>Product</th>
                      <th className={T.th}>Category</th>
                      <th className={T.th}>Price</th>
                      <th className={T.th}>Sold</th>
                      <th className={T.th}>Stock</th>
                    </tr>
                  </thead>
                  <tbody className={T.tbody}>
                    {filteredProducts.map((p) => (
                      <tr
                        key={p.id}
                        onClick={() => {
                          showToast(`Selected: ${p.name}`);
                          setCatalogModalOpen(true);
                        }}
                        className={`${T.row} cursor-pointer`}
                      >
                        {/* Product info with image thumbnail */}
                        <td className={T.td}>
                          <div className="flex items-center gap-3">
                            <img
                              src={p.img}
                              alt={p.name}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded-lg object-cover bg-slate-100 border border-slate-200/80 shrink-0 shadow-2xs"
                            />
                            <div>
                              <div className="font-semibold text-slate-800 leading-snug">
                                {p.name}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {p.totalRevenue}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Category */}
                        <td className={`${T.td} font-medium`}>
                          {p.category}
                        </td>

                        {/* Price */}
                        <td className={`${T.td} font-medium text-slate-800 tabular-nums`}>
                          {p.price}
                        </td>

                        {/* Sold count */}
                        <td className={`${T.td} font-medium text-slate-800 tabular-nums`}>
                          {p.sold}
                        </td>

                        {/* Stock badge */}
                        <td className={T.td}>
                          {p.stockType === 'success' ? (
                            <span className="text-[#10b981] font-semibold text-xs">
                              {p.stock}
                            </span>
                          ) : p.stockType === 'warning' ? (
                            <span className="text-[#ea580c] font-semibold text-xs">
                              {p.stock}
                            </span>
                          ) : (
                            <span className="inline-block text-[11px] font-semibold px-2 py-0.5 rounded bg-[#fef2f2] text-[#ef4444]">
                              {p.stock}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent Orders (4 cols) */}
            <div className="lg:col-span-4 bg-white p-6 rounded-xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-5">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 tracking-tight">
                      Recent Orders
                    </h3>
                    <span className="bg-emerald-50 text-emerald-700 text-[10px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Live Feed
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveNav('Orders')}
                    className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    View All
                  </button>
                </div>

                {/* Orders List */}
                <div className="space-y-3.5">
                  {filteredOrders.slice(0, 4).map((ord) => (
                    <div
                      key={ord.id}
                      onClick={() => setSelectedOrder(ord)}
                      className="p-2.5 rounded-lg hover:bg-slate-50 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-full ${ord.avatarBg} font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs`}
                        >
                          {ord.initials}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-800 truncate">
                            {ord.customer}{' '}
                            <span className="text-[11px] font-normal text-slate-400">
                              #{ord.id}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {ord.product}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold text-slate-900 tabular-nums">
                          {ord.amount}
                        </div>
                        <span
                          className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded mt-0.5 ${ord.statusColor}`}
                        >
                          {ord.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Fulfilment Stats Footer */}
              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>
                  Average fulfilment time: <strong className="text-slate-700 font-semibold">2.4 hrs</strong>
                </span>
                <span className="font-semibold text-emerald-600">99.2% on-time dispatch</span>
              </div>
            </div>
          </div>
        </>
      )}
    </main>
      </div>

      {/* ------------------------------------------------------------------ shell overlays: modals and drawers owned by the frame */}
      {/* ================= MODAL: ADJUST INVENTORY ================= */}
      {adjustingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-[2px]">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h4 className="text-base font-bold text-slate-900">Adjust Stock Quantity</h4>
              <button
                onClick={() => setAdjustingItem(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="py-4 space-y-4 text-xs">
              <div>
                <div className="font-semibold text-sm text-slate-800">{adjustingItem.name}</div>
                <div className="text-slate-400 font-mono mt-0.5">{adjustingItem.sku}</div>
              </div>

              {/* Stock Stepper */}
              <div>
                <label className="block text-slate-600 font-medium mb-1.5">
                  Available Warehouse Units
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setAdjustQty((q) => Math.max(0, q - 1))}
                    className="w-10 h-10 rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    value={adjustQty}
                    onChange={(e) => setAdjustQty(Math.max(0, parseInt(e.target.value) || 0))}
                    className="flex-1 text-center font-bold text-base border border-slate-200 rounded-lg py-2 tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => setAdjustQty((q) => q + 1)}
                    className="w-10 h-10 rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Quick Presets */}
              <div>
                <span className="text-[11px] text-slate-400 font-medium">Quick restock:</span>
                <div className="flex gap-2 mt-1.5">
                  {[5, 10, 25, 50].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAdjustQty((q) => q + preset)}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded text-slate-700 font-medium cursor-pointer"
                    >
                      +{preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustingItem(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveAdjustedStock}
                className="px-4 py-2 text-xs font-semibold bg-[#094777] text-white rounded-lg hover:bg-[#07385e] transition-colors cursor-pointer shadow-sm"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= DRAWER: VIEW ALL INVENTORY ================= */}
      {inventoryDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col justify-between animate-in slide-in-from-right duration-200">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Inventory Status & Alerts</h3>
                <p className="text-xs text-slate-400">14 critical and low stock catalog items</p>
              </div>
              <button
                onClick={() => setInventoryDrawerOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 divide-y divide-slate-100 space-y-3">
              {allInventory.map((item) => (
                <div key={item.id} className="pt-3 first:pt-0 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-slate-800">{item.name}</div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      {item.sku} · {item.category}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`font-bold tabular-nums ${
                        item.stock === 0 ? 'text-rose-600' : 'text-amber-600'
                      }`}
                    >
                      {item.stock} in stock
                    </span>
                    <button
                      onClick={() => {
                        // Restocks the drawer's own allInventory copy; the Low Stock card list (stockAlerts) is separate state.
                        setAllInventory((prev) =>
                          prev.map((i) => (i.id === item.id ? { ...i, stock: i.stock + 10 } : i))
                        );
                        showToast(`Restocked +10 units of ${item.name}`);
                      }}
                      className="px-2.5 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 rounded text-slate-700 cursor-pointer"
                    >
                      +10
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-xs text-slate-500">Inventory sync: Auto</span>
              <button
                onClick={() => setInventoryDrawerOpen(false)}
                className="px-4 py-2 text-xs font-semibold bg-[#094777] text-white rounded-lg hover:bg-[#07385e] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: ORDER DETAILS ================= */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-[2px]">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto animate-in zoom-in-95 duration-150 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="font-bold text-base text-slate-900">Order #{selectedOrder.id}</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${selectedOrder.statusColor}`}>
                  {selectedOrder.status}
                </span>
              </div>
              <button
                onClick={() => setSelectedOrder(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-4 space-y-3.5">
              <div className="bg-slate-50 p-3 rounded-lg space-y-1.5">
                <div className="text-slate-400 text-[11px] uppercase tracking-wider font-semibold">Customer</div>
                <div className="font-bold text-slate-800 text-sm">{selectedOrder.customer}</div>
                <div className="text-slate-500">{selectedOrder.email}</div>
              </div>

              <div>
                <div className="text-slate-400 text-[11px] uppercase tracking-wider font-semibold mb-1">Item Details</div>
                <div className="flex justify-between font-medium text-slate-800 py-1 border-b border-slate-100">
                  <span>{selectedOrder.product}</span>
                  <span className="font-bold tabular-nums">{selectedOrder.amount}</span>
                </div>
              </div>

              <div>
                <div className="text-slate-400 text-[11px] uppercase tracking-wider font-semibold mb-1">Shipping Details</div>
                <div className="text-slate-700">{selectedOrder.shipping}</div>
              </div>

              {/* Status Update Buttons */}
              <div className="pt-2">
                <span className="text-[11px] text-slate-400 font-semibold uppercase block mb-1.5">Update Status</span>
                <div className="flex gap-2">
                  {['Paid', 'Processing', 'Shipped', 'Delivered'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        // One click patches both copies: the matching row in orders and the open modal's snapshot.
                        const newColor =
                          st === 'Paid'
                            ? 'bg-emerald-50 text-emerald-700'
                            : st === 'Processing'
                            ? 'bg-blue-50 text-blue-700'
                            : st === 'Shipped'
                            ? 'bg-purple-50 text-purple-700'
                            : 'bg-slate-100 text-slate-700';
                        setOrders((prev) =>
                          prev.map((o) => (o.id === selectedOrder.id ? { ...o, status: st, statusColor: newColor } : o))
                        );
                        setSelectedOrder((prev: any) => ({ ...prev, status: st, statusColor: newColor }));
                        showToast(`Order #${selectedOrder.id} status updated to ${st}.`);
                      }}
                      className={`flex-1 py-1 rounded text-[11px] font-semibold border cursor-pointer transition-colors ${
                        selectedOrder.status === st
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="px-4 py-2 bg-[#094777] text-white font-semibold rounded-lg hover:bg-[#07385e] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: CATALOG ================= */}
      {catalogModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-[2px]">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="shrink-0 flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Store Catalog</h3>
                <p className="text-xs text-slate-400">Featured high velocity inventory items</p>
              </div>
              <button
                onClick={() => setCatalogModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4 my-4 p-1">
              {topProducts.map((p) => (
                <div key={p.id} className="p-3 border border-slate-200 rounded-xl flex gap-3 items-center">
                  <img
                    src={p.img}
                    alt={p.name}
                    className="w-16 h-16 rounded-lg object-cover bg-slate-100 shrink-0 border border-slate-200"
                  />
                  <div className="min-w-0 text-xs flex-1">
                    <div className="font-bold text-slate-900 truncate">{p.name}</div>
                    <div className="text-slate-400">{p.category}</div>
                    <div className="font-semibold text-slate-800 mt-1">{p.price}</div>
                    <div className="text-[11px] text-emerald-600 font-medium">{p.stock}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="shrink-0 pt-3 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setCatalogModalOpen(false)}
                className="px-4 py-2 bg-[#094777] text-white text-xs font-semibold rounded-lg hover:bg-[#07385e] cursor-pointer"
              >
                Close Catalog
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: CATEGORY PERFORMANCE ================= */}
      {categoryDetailModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-[2px]">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <span
                  className="w-3.5 h-3.5 rounded-full shrink-0 shadow-xs"
                  style={{ backgroundColor: selectedCategoryForModal?.dotColor || selectedCategoryForModal?.color || '#3525cd' }}
                />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {selectedCategoryForModal ? selectedCategoryForModal.name : 'Category Performance'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {selectedCategoryForModal ? `${selectedCategoryForModal.orders} • ${selectedCategoryForModal.percent}` : 'Catalog division revenue breakdown'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setCategoryDetailModalOpen(false);
                  setSelectedCategoryForModal(null);
                }}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-4 space-y-4">
              {/* KPI cards in category */}
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-[#F5F5F4] p-3 rounded-xl">
                  <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Revenue</div>
                  <div className="text-base font-bold text-slate-900 mt-1">
                    {selectedCategoryForModal ? selectedCategoryForModal.amount : 'LKR 111,050'}
                  </div>
                  <div className="text-[11px] font-semibold text-[#10b981] mt-0.5">
                    {selectedCategoryForModal ? selectedCategoryForModal.change : '+12.4%'} vs last mo
                  </div>
                </div>

                <div className="bg-[#F5F5F4] p-3 rounded-xl">
                  <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Orders</div>
                  <div className="text-base font-bold text-slate-900 mt-1">
                    {selectedCategoryForModal ? selectedCategoryForModal.orders.split(' ')[0] : '559'}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">99.1% fulfillment</div>
                </div>

                <div className="bg-[#F5F5F4] p-3 rounded-xl">
                  <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Contribution</div>
                  <div className="text-base font-bold text-slate-900 mt-1">
                    {selectedCategoryForModal ? selectedCategoryForModal.percent : '100%'}
                  </div>
                  <div className="text-[11px] text-indigo-600 font-medium mt-0.5">Primary margin</div>
                </div>
              </div>

              {/* Channel Attribution Breakdown */}
              <div className="border border-slate-100 rounded-xl p-3.5 space-y-2.5">
                <div className="text-xs font-bold text-slate-800">Channel Attribution</div>
                <div className="space-y-2 text-xs">
                  <div>
                    <div className="flex justify-between text-slate-600 mb-1">
                      <span>Direct Storefront</span>
                      <span className="font-semibold text-slate-900">64%</span>
                    </div>
                    <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                      <div className="bg-[#094777] h-full rounded-full" style={{ width: '64%' }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-600 mb-1">
                      <span>Mobile App (iOS & Android)</span>
                      <span className="font-semibold text-slate-900">22%</span>
                    </div>
                    <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                      <div className="bg-[#3b82f6] h-full rounded-full" style={{ width: '22%' }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-600 mb-1">
                      <span>Wholesale & B2B Partners</span>
                      <span className="font-semibold text-slate-900">14%</span>
                    </div>
                    <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                      <div className="bg-[#f59e0b] h-full rounded-full" style={{ width: '14%' }} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Sub-categories */}
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-slate-800">Sub-category Breakdown</div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {selectedCategoryForModal?.name === 'Beauty & Fragrance' ? (
                    <>
                      <div className="p-2.5 bg-slate-50 rounded-lg flex justify-between">
                        <span className="text-slate-600">Fine Fragrances (EDP)</span>
                        <span className="font-bold text-slate-900">LKR 16,200</span>
                      </div>
                      <div className="p-2.5 bg-slate-50 rounded-lg flex justify-between">
                        <span className="text-slate-600">Botanical Skincare</span>
                        <span className="font-bold text-slate-900">LKR 8,231</span>
                      </div>
                    </>
                  ) : selectedCategoryForModal?.name === 'Home & Living' ? (
                    <>
                      <div className="p-2.5 bg-slate-50 rounded-lg flex justify-between">
                        <span className="text-slate-600">Artisan Ceramics</span>
                        <span className="font-bold text-slate-900">LKR 11,450</span>
                      </div>
                      <div className="p-2.5 bg-slate-50 rounded-lg flex justify-between">
                        <span className="text-slate-600">Textiles & Decor</span>
                        <span className="font-bold text-slate-900">LKR 6,318</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="p-2.5 bg-slate-50 rounded-lg flex justify-between">
                        <span className="text-slate-600">Smart Wearables</span>
                        <span className="font-bold text-slate-900">LKR 28,400</span>
                      </div>
                      <div className="p-2.5 bg-slate-50 rounded-lg flex justify-between">
                        <span className="text-slate-600">Audio & Peripherals</span>
                        <span className="font-bold text-slate-900">LKR 13,799</span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  showToast('Category report CSV exported.');
                }}
                className="text-xs font-semibold text-[#094777] hover:underline cursor-pointer"
              >
                Export CSV Report
              </button>
              <button
                onClick={() => {
                  setCategoryDetailModalOpen(false);
                  setSelectedCategoryForModal(null);
                }}
                className="px-4 py-2 bg-[#094777] text-white text-xs font-semibold rounded-lg hover:bg-[#07385e] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: LOGOUT CONFIRMATION (Matching Logout_7df3bedd.png) ================= */}
      {logoutModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-[2px] animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-[430px] w-full p-6 shadow-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto border border-slate-100 relative animate-in zoom-in-95 duration-150">
            {/* Close Button X */}
            <button
              onClick={() => setLogoutModalOpen(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header: Soft peach/red icon box + Titles */}
            <div className="flex items-center gap-3.5 pr-6">
              <div className="w-11 h-11 rounded-xl bg-[#fee2e2] text-[#ba1a1a] flex items-center justify-center shrink-0">
                <LogOut className="w-5 h-5 text-[#ba1a1a]" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-snug">
                  Log Out of Aéthos Console
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 font-medium">
                  Sign out confirmation
                </p>
              </div>
            </div>

            {/* Description */}
            <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed mt-4">
              Are you sure you want to end your active session as{' '}
              <strong className="font-semibold text-slate-900">{OPERATOR.name} ({OPERATOR.clearance})</strong>? Any unsaved edits or active draft changes in catalog management will need to be reloaded upon signing back in.
            </p>

            {/* User Session Info Card */}
            {/* Names the same operator every logEvent signs as, so signing out cannot read as someone else's session. */}
            <div className="mt-4 p-3.5 bg-slate-50/90 border border-slate-200/80 rounded-xl flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 border border-slate-200 bg-slate-100 flex items-center justify-center">
                {currentAvatar === NO_AVATAR ? (
                  <div className="w-full h-full bg-[#094777] text-white flex items-center justify-center font-bold text-sm">
                    {OPERATOR.initials}
                  </div>
                ) : (
                  <img
                    src={currentAvatar}
                    alt={OPERATOR.name}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.currentTarget.src = OPERATOR.headshot;
                    }}
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-slate-900 leading-tight">{OPERATOR.name}</div>
                <div className="text-xs text-slate-500 leading-tight mt-0.5">{OPERATOR.email}</div>
                <div className="text-[11px] text-slate-400 mt-1 leading-tight">
                  Active for 3h 42m • IP: {OPERATOR.ip} ({OPERATOR.origin})
                </div>
              </div>
            </div>

            {/* Checkbox */}
            <label className="mt-4 flex items-start gap-2.5 cursor-pointer select-none group">
              <input
                type="checkbox"
                checked={clearSessionCache}
                onChange={(e) => setClearSessionCache(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#ba1a1a] focus:ring-[#ba1a1a] cursor-pointer"
              />
              <span className="text-xs text-slate-600 group-hover:text-slate-800 leading-tight">
                Clear local session cache and remember-me tokens on this workstation
              </span>
            </label>

            {/* Action Buttons */}
            <div className="mt-6 pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setLogoutModalOpen(false)}
                className="w-1/2 sm:w-auto px-6 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer text-center"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  // The shell never clears auth itself; onSignOut hands the decision back up to App.
                  setLogoutModalOpen(false);
                  showToast('Signed out of active session.');
                  onSignOut();
                }}
                className="w-1/2 sm:w-auto px-6 py-2.5 rounded-xl bg-[#ba1a1a] hover:bg-[#9a1515] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer text-center active:scale-98"
              >
                Log Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </CrumbsProvider>
  );
}
