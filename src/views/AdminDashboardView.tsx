import React, { useMemo, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { formatGHC } from '../data/catalogue';
import { AtelierImage } from '../components/AtelierImage';
import { BrandLogo } from '../components/BrandLogo';
import { BrandWatermark } from '../components/BrandWatermark';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ProductFormModal } from '../components/admin/ProductFormModal';
import type { Category, DeliveryLocation, OrderStatus, Product } from '../types/atelier';

type AdminTab = 'overview' | 'products' | 'orders' | 'delivery' | 'payments' | 'showroom';

const ADMIN_TABS: { id: AdminTab; icon: string; label: string; title: string }[] = [
  { id: 'overview', icon: 'dashboard', label: 'Overview', title: 'Executive Overview' },
  {
    id: 'products',
    icon: 'checkroom',
    label: 'Products & Stock',
    title: 'Product & Inventory Management',
  },
  { id: 'orders', icon: 'receipt_long', label: 'Orders', title: 'Order Management' },
  {
    id: 'delivery',
    icon: 'local_shipping',
    label: 'Delivery Zones',
    title: 'Delivery Locations & Pricing',
  },
  { id: 'payments', icon: 'payments', label: 'Payments', title: 'Paystack Payments' },
  { id: 'showroom', icon: '360', label: '3D Showroom', title: '3D Showroom Curation' },
];

function getRevenueHeightClass(amount: number, maxAmount: number): string {
  if (amount <= 0 || maxAmount <= 0) return 'h-2';
  const ratio = amount / maxAmount;
  if (ratio >= 0.85) return 'h-44';
  if (ratio >= 0.65) return 'h-36';
  if (ratio >= 0.45) return 'h-28';
  if (ratio >= 0.25) return 'h-20';
  return 'h-10';
}

const ORDER_STATUS_FILTERS: (OrderStatus | 'All')[] = [
  'All',
  'Pending',
  'Processing',
  'Shipped',
  'Delivered',
];

const PRODUCT_CATEGORIES: { id: Category; sizeHint: string }[] = [
  { id: 'Apparel', sizeHint: 'Clothing Sizes (XS – XXL)' },
  { id: 'Dresses', sizeHint: 'Dress Sizes (XS – XXL)' },
  { id: 'Shoes', sizeHint: 'Shoe Sizes (EU 36 – 46)' },
  { id: 'Watches', sizeHint: 'Watch Case Sizes (34 – 44mm)' },
  { id: 'Bags', sizeHint: 'Bag Sizes' },
  { id: 'Accessories', sizeHint: 'Accessory Sizes' },
];

export const AdminDashboardView: React.FC = () => {
  const {
    products,
    orders,
    payments,
    smsLogs,
    deliveryLocations,
    adminLoading,
    gatewayConfig,
    navigate,
    logoutAdmin,
    openCatalogueWithDept,
    openProductDetails,
    updateOrderStatus,
    updatePaymentStatus,
    sendAdminSms,
    addDeliveryLocation,
    updateDeliveryLocation,
    deleteDeliveryLocation,
    toggleShowroomFeatured,
    moveShowroomOrder,
    addAdminProduct,
    updateAdminProduct,
    deleteAdminProduct,
    updateAdminStock,
  } = useAtelier();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Product table filters
  const [prodSearch, setProdSearch] = useState('');
  const [prodCategoryFilter, setProdCategoryFilter] = useState<Category | 'All'>('All');

  // Order table filter
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'All'>('All');

  // Arkesel manual SMS form
  const [smsPhoneInput, setSmsPhoneInput] = useState('');
  const [smsMsgInput, setSmsMsgInput] = useState('');
  const [smsSending, setSmsSending] = useState(false);

  // Add / Edit Product modal state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [modalDefaultCategory, setModalDefaultCategory] = useState<Category>('Apparel');
  const [savingProduct, setSavingProduct] = useState(false);

  // Row-level busy trackers for inline spinners
  const [pendingStockId, setPendingStockId] = useState<number | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);
  const [pendingPayRef, setPendingPayRef] = useState<string | null>(null);
  const [pendingShowroomId, setPendingShowroomId] = useState<number | null>(null);

  // Delivery locations CRUD state
  const [editingZoneId, setEditingZoneId] = useState<number | null>(null);
  const [zoneName, setZoneName] = useState('');
  const [zoneRegion, setZoneRegion] = useState('');
  const [zoneFee, setZoneFee] = useState('');
  const [zoneEta, setZoneEta] = useState('24 – 48 Hours');
  const [zoneActive, setZoneActive] = useState(true);
  const [savingDelivery, setSavingDelivery] = useState(false);
  const [pendingZoneId, setPendingZoneId] = useState<number | null>(null);

  const currentTabMeta =
    ADMIN_TABS.find((t) => t.id === activeTab) || ADMIN_TABS[0];

  const showroomFeatured = useMemo(
    () =>
      products
        .filter((p) => p.showroom)
        .sort((a, b) => (a.showroomOrder ?? 99) - (b.showroomOrder ?? 99)),
    [products]
  );

  const nonShowroomProducts = useMemo(
    () => products.filter((p) => !p.showroom),
    [products]
  );

  const filteredAdminProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (prodCategoryFilter !== 'All' && p.category !== prodCategoryFilter) return false;
      if (
        q &&
        !(
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.tag.toLowerCase().includes(q)
        )
      ) {
        return false;
      }
      return true;
    });
  }, [products, prodSearch, prodCategoryFilter]);

  const groupedAdminCategories = useMemo(() => {
    const categoriesToShow =
      prodCategoryFilter === 'All'
        ? PRODUCT_CATEGORIES
        : PRODUCT_CATEGORIES.filter((c) => c.id === prodCategoryFilter);

    return categoriesToShow.map((cat) => ({
      ...cat,
      items: filteredAdminProducts.filter((p) => p.category === cat.id),
    }));
  }, [filteredAdminProducts, prodCategoryFilter]);

  const filteredOrders = useMemo(() => {
    if (orderStatusFilter === 'All') return orders;
    return orders.filter((o) => o.status === orderStatusFilter);
  }, [orders, orderStatusFilter]);

  const lowStockCount = useMemo(
    () => products.filter((p) => p.stock <= 3).length,
    [products]
  );

  const totalRevenue = useMemo(
    () => orders.reduce((sum, o) => sum + o.total, 0),
    [orders]
  );

  const monthlyRevenueBars = useMemo(() => {
    const now = new Date();
    const buckets: { key: string; month: string; total: number; isCurrent: boolean }[] = [];
    for (let offset = 5; offset >= 0; offset -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      buckets.push({
        key: `${d.getFullYear()}-${d.getMonth()}`,
        month: d.toLocaleDateString('en-US', { month: 'short' }),
        total: 0,
        isCurrent: offset === 0,
      });
    }
    for (const ord of orders) {
      const parsed = Date.parse(ord.placedAt);
      if (Number.isNaN(parsed)) continue;
      const dt = new Date(parsed);
      const key = `${dt.getFullYear()}-${dt.getMonth()}`;
      const bucket = buckets.find((b) => b.key === key);
      if (bucket) bucket.total += ord.total;
    }
    const maxTotal = Math.max(...buckets.map((b) => b.total), 0);
    return buckets.map((b) => ({
      month: b.month,
      amount: formatGHC(b.total),
      hasValue: b.total > 0,
      heightClass: getRevenueHeightClass(b.total, maxTotal),
      bgClass: b.total === 0 ? 'bg-outline-variant/40' : b.isCurrent ? 'bg-primary' : 'bg-primary-container',
    }));
  }, [orders]);

  const openAddModal = (cat?: Category) => {
    setEditingProduct(null);
    setModalDefaultCategory(
      cat ?? (prodCategoryFilter !== 'All' ? prodCategoryFilter : 'Apparel')
    );
    setProductModalOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setModalDefaultCategory(product.category);
    setProductModalOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveProduct = async (payload: {
    name: string;
    category: Category;
    price: number;
    stock: number;
    tag: string;
    desc: string;
    fullDesc: string;
    craftsmanship: string;
    image: string;
    gallery: string[];
    sizes: string[];
    colors: { name: string; hex: string }[];
    isNew: boolean;
    featured: boolean;
    showroom: boolean;
  }) => {
    setSavingProduct(true);
    try {
      if (editingProduct) {
        await updateAdminProduct(editingProduct.id, payload);
      } else {
        await addAdminProduct(payload);
        setActiveTab('products');
      }
      setProductModalOpen(false);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleStockAdjust = async (productId: number, delta: number) => {
    setPendingStockId(productId);
    try {
      await updateAdminStock(productId, delta);
    } finally {
      setPendingStockId(null);
    }
  };

  const handleDeleteProduct = async (productId: number) => {
    setPendingDeleteId(productId);
    try {
      await deleteAdminProduct(productId);
    } finally {
      setPendingDeleteId(null);
    }
  };

  const handleOrderStatusChange = async (orderId: string, status: OrderStatus) => {
    setPendingOrderId(orderId);
    try {
      await updateOrderStatus(orderId, status);
    } finally {
      setPendingOrderId(null);
    }
  };

  const handlePaymentStatusChange = async (
    reference: string,
    status: 'Verified' | 'Pending Webhook' | 'Refunded'
  ) => {
    setPendingPayRef(reference);
    try {
      await updatePaymentStatus(reference, status);
    } finally {
      setPendingPayRef(null);
    }
  };

  const handleShowroomToggle = async (productId: number) => {
    setPendingShowroomId(productId);
    try {
      await toggleShowroomFeatured(productId);
    } finally {
      setPendingShowroomId(null);
    }
  };

  const handleShowroomMove = async (productId: number, dir: -1 | 1) => {
    setPendingShowroomId(productId);
    try {
      await moveShowroomOrder(productId, dir);
    } finally {
      setPendingShowroomId(null);
    }
  };

  const resetZoneForm = () => {
    setEditingZoneId(null);
    setZoneName('');
    setZoneRegion('');
    setZoneFee('');
    setZoneEta('24 – 48 Hours');
    setZoneActive(true);
  };

  const startEditZone = (loc: DeliveryLocation) => {
    setEditingZoneId(loc.id);
    setZoneName(loc.name);
    setZoneRegion(loc.region);
    setZoneFee(String(loc.fee));
    setZoneEta(loc.estimatedTime);
    setZoneActive(loc.active);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoneName.trim()) return;
    const numericFee = Math.max(0, Number(zoneFee) || 0);
    setSavingDelivery(true);
    try {
      const ok =
        editingZoneId !== null
          ? await updateDeliveryLocation(editingZoneId, {
              name: zoneName.trim(),
              region: zoneRegion.trim(),
              fee: numericFee,
              estimatedTime: zoneEta.trim() || '24 – 48 Hours',
              active: zoneActive,
            })
          : await addDeliveryLocation({
              name: zoneName.trim(),
              region: zoneRegion.trim(),
              fee: numericFee,
              estimatedTime: zoneEta.trim() || '24 – 48 Hours',
              active: zoneActive,
            });
      if (ok) resetZoneForm();
    } finally {
      setSavingDelivery(false);
    }
  };

  const handleToggleZoneActive = async (loc: DeliveryLocation) => {
    setPendingZoneId(loc.id);
    try {
      await updateDeliveryLocation(loc.id, { active: !loc.active });
    } finally {
      setPendingZoneId(null);
    }
  };

  const handleDeleteZone = async (id: number) => {
    setPendingZoneId(id);
    try {
      await deleteDeliveryLocation(id);
      if (editingZoneId === id) resetZoneForm();
    } finally {
      setPendingZoneId(null);
    }
  };

  const handleSendManualSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smsPhoneInput.trim() || !smsMsgInput.trim()) return;
    setSmsSending(true);
    const ok = await sendAdminSms({
      recipientPhone: smsPhoneInput.trim(),
      message: smsMsgInput.trim(),
    });
    setSmsSending(false);
    if (ok) {
      setSmsMsgInput('');
    }
  };

  const tabCounts: Record<AdminTab, number | null> = {
    overview: null,
    products: products.length,
    orders: orders.length,
    delivery: deliveryLocations.length,
    payments: payments.length,
    showroom: showroomFeatured.length,
  };

  const sidebarContent = (
    <>
      <div>
        <div className="p-gutter-lg border-b border-on-surface-variant flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <BrandLogo size="sm" surface="dark" />
            <span className="font-headline text-title-md uppercase tracking-wide text-surface truncate">
              Fphiz&apos;s Drip
            </span>
          </div>
          <div className="flex items-center gap-gutter-xs shrink-0">
            <span className="font-mono text-mono-sm text-accent uppercase">ADMIN</span>
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              aria-label="Close sidebar"
              className="lg:hidden p-1 text-surface-container-high hover:text-surface"
            >
              <span className="material-symbols-outlined text-title-md">close</span>
            </button>
          </div>
        </div>

        <nav aria-label="Administrator Navigation" className="p-gutter-md flex flex-col gap-gutter-xs">
          {ADMIN_TABS.map((tab) => {
            const active = activeTab === tab.id;
            const count = tabCounts[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setProductModalOpen(false);
                  setMobileSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-gutter-sm px-3.5 py-2.5 font-label text-label-md uppercase tracking-widest text-left transition-colors ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'text-surface-container-high hover:bg-on-surface-variant/30 hover:text-surface'
                }`}
              >
                <span className="flex items-center gap-gutter-sm min-w-0">
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    {tab.icon}
                  </span>
                  <span className="truncate">{tab.label}</span>
                </span>
                {count !== null && (
                  <span
                    className={`font-mono text-mono-sm tabular-nums ${
                      active ? 'text-on-primary' : 'text-accent'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-gutter-lg border-t border-on-surface-variant flex flex-col gap-gutter-xs">
        <p className="font-label text-label-md uppercase text-accent">Signed in as</p>
        <p className="font-body text-body-md text-surface">Fphiz&apos;s Drip · Administrator</p>
        <div className="flex flex-col gap-gutter-xs mt-gutter-sm">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="text-left font-label text-label-md uppercase text-surface-container-high hover:text-surface underline"
          >
            Landing &amp; 3D Salon →
          </button>
          <button
            type="button"
            onClick={() => openCatalogueWithDept('All')}
            className="text-left font-label text-label-md uppercase text-surface-container-high hover:text-surface underline"
          >
            Open Shop Catalogue →
          </button>
          <button
            type="button"
            onClick={() => void logoutAdmin()}
            className="mt-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-on-surface-variant bg-on-surface text-accent hover:border-accent hover:text-surface font-label text-label-md uppercase tracking-widest transition-colors"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              logout
            </span>
            <span>Lock &amp; Sign Out</span>
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="relative min-h-screen flex flex-col lg:flex-row bg-surface-container-low overflow-x-clip">
      <BrandWatermark />

      {/* Persistent Vertical Left Sidebar (lg and above) */}
      <aside className="relative z-20 hidden lg:flex lg:w-64 lg:sticky lg:top-0 lg:h-screen bg-on-surface text-surface flex-col justify-between shrink-0 border-r border-on-surface-variant overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Mobile & Tablet Slide-Over Left Sidebar Drawer (below lg) */}
      {mobileSidebarOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Admin sidebar menu"
          className="lg:hidden fixed inset-0 z-50 flex bg-on-surface/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileSidebarOpen(false);
          }}
        >
          <aside className="w-72 max-w-[85vw] h-full bg-on-surface text-surface flex flex-col justify-between overflow-y-auto shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Admin Workspace */}
      <main className="relative z-10 flex-1 min-w-0 p-gutter-md sm:p-gutter-lg lg:p-gutter-xl">
        {/* Top Bar */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md pb-gutter-md sm:pb-gutter-lg mb-gutter-lg sm:mb-gutter-xl border-b border-outline-variant">
          <div className="flex items-start gap-gutter-sm min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open admin sidebar"
              className="lg:hidden mt-0.5 p-2 border border-outline-variant bg-surface text-on-surface hover:border-primary shrink-0"
            >
              <span className="material-symbols-outlined text-title-md">menu</span>
            </button>
            <div className="min-w-0">
              <span className="font-label text-label-md uppercase text-primary tracking-widest block">
                Protected Management Console
              </span>
              <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface break-words">
                {productModalOpen
                  ? editingProduct
                    ? `Edit Piece · ${editingProduct.name}`
                    : `Add ${modalDefaultCategory} Piece`
                  : currentTabMeta.title}
              </h1>
            </div>
          </div>
          {!productModalOpen && activeTab === 'products' && (
            <div className="flex items-center gap-gutter-sm w-full sm:w-auto">
              <button
                type="button"
                onClick={() => openAddModal()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-xs px-5 py-2.5 bg-primary text-on-primary font-label text-label-md uppercase tracking-widest hover:bg-on-primary-container transition-colors whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  add
                </span>
                <span>Add Product</span>
              </button>
            </div>
          )}
        </header>

        {/* Add / Edit Product Studio (Inline full-page scroll) */}
        {adminLoading && products.length === 0 && orders.length === 0 && deliveryLocations.length === 0 ? (
          <LoadingSpinner fullPanel size="lg" label="Loading management console..." />
        ) : productModalOpen ? (
          <ProductFormModal
            open={productModalOpen}
            editingProduct={editingProduct}
            defaultCategory={modalDefaultCategory}
            saving={savingProduct}
            onClose={() => setProductModalOpen(false)}
            onSave={handleSaveProduct}
          />
        ) : (
          <>
        {/* TAB 1: Executive Overview & Analytics */}
        {activeTab === 'overview' && (
          <section className="flex flex-col gap-gutter-md sm:gap-gutter-xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-sm sm:gap-gutter-lg">
              <article className="bg-surface border border-outline-variant p-gutter-md sm:p-gutter-lg">
                <span className="font-label text-label-md uppercase text-on-surface-variant">
                  Total Revenue
                </span>
                <p className="font-mono text-headline-sm sm:text-headline-md text-primary tabular-nums mt-gutter-xs break-words">
                  {formatGHC(totalRevenue)}
                </p>
                <span className="font-mono text-mono-sm text-primary">
                  {orders.length === 0
                    ? 'No recorded sales yet'
                    : `${orders.length} recorded ${orders.length === 1 ? 'order' : 'orders'}`}
                </span>
              </article>
              <article className="bg-surface border border-outline-variant p-gutter-md sm:p-gutter-lg">
                <span className="font-label text-label-md uppercase text-on-surface-variant">
                  Total Orders
                </span>
                <p className="font-mono text-headline-sm sm:text-headline-md text-on-surface tabular-nums mt-gutter-xs">
                  {orders.length}
                </p>
                <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                  {orders.filter((o) => o.status !== 'Delivered').length} Active ·{' '}
                  {orders.filter((o) => o.status === 'Delivered').length} Completed
                </span>
              </article>
              <article className="bg-surface border border-outline-variant p-gutter-md sm:p-gutter-lg">
                <span className="font-label text-label-md uppercase text-on-surface-variant">
                  Active Catalogue
                </span>
                <p className="font-mono text-headline-sm sm:text-headline-md text-on-surface tabular-nums mt-gutter-xs">
                  {products.length} Pieces
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('products')}
                  className="font-mono text-mono-sm text-secondary tabular-nums hover:underline text-left"
                >
                  {lowStockCount} Low-Stock Alerts →
                </button>
              </article>
              <article className="bg-surface border border-outline-variant p-gutter-md sm:p-gutter-lg">
                <span className="font-label text-label-md uppercase text-on-surface-variant">
                  3D Showroom Lineup
                </span>
                <p className="font-mono text-headline-sm sm:text-headline-md text-on-surface tabular-nums mt-gutter-xs">
                  {showroomFeatured.length} Live Looks
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('showroom')}
                  className="font-mono text-mono-sm text-primary hover:underline text-left"
                >
                  Curate Drip Salon →
                </button>
              </article>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md sm:gap-gutter-xl">
              <div className="lg:col-span-7 bg-surface border border-outline-variant p-gutter-md sm:p-gutter-lg">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-gutter-md sm:mb-gutter-lg">
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Monthly Revenue (GH₵)
                  </h2>
                  <span className="font-mono text-mono-sm text-on-surface-variant">
                    Last 6 Months
                  </span>
                </div>
                <div className="grid grid-cols-6 gap-2 sm:gap-gutter-md items-end h-44 sm:h-52 pt-gutter-md sm:pt-gutter-lg border-b border-outline-variant">
                  {monthlyRevenueBars.map((bar) => (
                    <div
                      key={bar.month}
                      title={bar.amount}
                      className="flex flex-col items-center gap-gutter-xs h-full justify-end min-w-0"
                    >
                      <span className="font-mono text-mono-sm text-on-surface-variant hidden sm:block truncate">
                        {bar.hasValue ? bar.amount.replace('GH₵ ', '') : '0'}
                      </span>
                      <div className={`w-full ${bar.bgClass} ${bar.heightClass}`} />
                      <span className="font-mono text-mono-sm text-on-surface-variant pb-2">
                        {bar.month}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 bg-surface border border-outline-variant p-gutter-md sm:p-gutter-lg flex flex-col justify-between">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-gutter-md">
                    <h2 className="font-headline text-headline-sm text-on-surface">
                      Recent Client Orders
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('orders')}
                      className="font-label text-label-md uppercase text-primary hover:underline"
                    >
                      Manage All
                    </button>
                  </div>
                  {orders.length === 0 ? (
                    <p className="font-body text-body-md text-on-surface-variant py-gutter-lg">
                      No client orders yet. Completed Paystack checkouts will appear here automatically.
                    </p>
                  ) : (
                    <div className="divide-y divide-outline-variant">
                      {orders.slice(0, 4).map((ord) => (
                        <div key={ord.id} className="py-gutter-sm flex items-start justify-between gap-gutter-sm">
                          <div className="min-w-0 flex-1">
                            <p className="font-mono text-mono-sm text-primary tabular-nums truncate">
                              {ord.id} · {ord.status}
                            </p>
                            <p className="font-title text-title-md text-on-surface truncate">
                              {ord.customerName}
                            </p>
                            <p className="font-body text-body-sm text-on-surface-variant truncate">
                              {ord.itemsSummary}
                            </p>
                          </div>
                          <span className="font-mono text-mono-md text-on-surface tabular-nums shrink-0">
                            {formatGHC(ord.total)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB 2: Product & Inventory Management (Organized Under Categories) */}
        {activeTab === 'products' && (
          <section className="flex flex-col gap-gutter-md sm:gap-gutter-lg">
            {/* Search & Category Tabs */}
            <div className="bg-surface border border-outline-variant p-gutter-sm sm:p-gutter-md flex flex-col gap-gutter-sm sm:gap-gutter-md">
              <div className="flex items-center gap-gutter-sm border border-outline-variant px-3 py-2 bg-surface-container-low">
                <span className="material-symbols-outlined text-on-surface-variant text-title-md shrink-0" aria-hidden="true">
                  search
                </span>
                <input
                  type="search"
                  value={prodSearch}
                  onChange={(e) => setProdSearch(e.target.value)}
                  placeholder="Search pieces by name or badge..."
                  className="w-full min-w-0 bg-transparent border-0 focus:outline-none focus:ring-0 font-body text-body-md text-on-surface"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-gutter-xs">
                <button
                  type="button"
                  onClick={() => setProdCategoryFilter('All')}
                  className={`px-2.5 py-1.5 sm:px-3.5 sm:py-2 font-label text-label-md uppercase tracking-wider sm:tracking-widest transition-colors ${
                    prodCategoryFilter === 'All'
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-low border border-outline-variant text-on-surface hover:border-primary'
                  }`}
                >
                  All ({products.length})
                </button>
                {PRODUCT_CATEGORIES.map((cat) => {
                  const count = products.filter((p) => p.category === cat.id).length;
                  const active = prodCategoryFilter === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setProdCategoryFilter(cat.id)}
                      className={`px-2.5 py-1.5 sm:px-3.5 sm:py-2 font-label text-label-md uppercase tracking-wider sm:tracking-widest transition-colors ${
                        active
                          ? 'bg-primary text-on-primary'
                          : 'bg-surface-container-low border border-outline-variant text-on-surface hover:border-primary'
                      }`}
                    >
                      {cat.id} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Category Sections */}
            {groupedAdminCategories.map((group) => (
              <div key={group.id} className="bg-surface border border-outline-variant overflow-hidden">
                <div className="px-gutter-md sm:px-gutter-lg py-gutter-sm sm:py-gutter-md bg-surface-container-low border-b border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      <h2 className="font-headline text-headline-sm text-on-surface">
                        {group.id}
                      </h2>
                      <span className="font-mono text-mono-sm text-primary">
                        {group.items.length} {group.items.length === 1 ? 'piece' : 'pieces'}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      {group.sizeHint}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openAddModal(group.id)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-xs px-4 py-2 border border-primary text-primary hover:bg-primary hover:text-on-primary font-label text-label-md uppercase tracking-widest transition-colors whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      add
                    </span>
                    <span>Add {group.id}</span>
                  </button>
                </div>

                {group.items.length === 0 ? (
                  <div className="p-gutter-lg text-center font-body text-body-md text-on-surface-variant">
                    {products.length === 0
                      ? `No ${group.id.toLowerCase()} pieces added yet.`
                      : `No ${group.id.toLowerCase()} pieces match your search.`}
                  </div>
                ) : (
                  <>
                    {/* Mobile Product Cards */}
                    <div className="md:hidden divide-y divide-outline-variant">
                      {group.items.map((p) => (
                        <article key={`mob-${p.id}`} className="p-gutter-md flex flex-col gap-gutter-sm">
                          <div className="flex items-start gap-gutter-sm">
                            <AtelierImage
                              src={p.image}
                              alt={p.name}
                              className="w-14 h-16 object-cover bg-surface-container-low shrink-0 border border-outline-variant"
                            />
                            <div className="flex-1 min-w-0">
                              <span className="font-label text-label-md uppercase text-primary block">
                                {p.tag}
                              </span>
                              <h3 className="font-title text-title-md text-on-surface truncate">
                                {p.name}
                              </h3>
                              <p className="font-mono text-mono-md text-on-surface tabular-nums">
                                {formatGHC(p.price)}
                              </p>
                            </div>
                          </div>

                          <div className="text-body-sm">
                            <span className="font-mono text-mono-sm text-on-surface-variant block">
                              Sizes: {p.sizes.join(', ')}
                            </span>
                            {p.colors.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                {p.colors.map((c) => (
                                  <span
                                    key={c.name}
                                    className="inline-flex items-center gap-1 font-body text-body-sm text-on-surface-variant"
                                  >
                                    <span
                                      className="w-2.5 h-2.5 rounded-full border border-outline-variant inline-block"
                                      style={{ backgroundColor: c.hex }}
                                      aria-hidden="true"
                                    />
                                    <span className="text-[11px]">{c.name}</span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-outline-variant/60">
                            <div className="flex items-center gap-gutter-xs">
                              <button
                                type="button"
                                disabled={pendingStockId === p.id}
                                onClick={() => void handleStockAdjust(p.id, -1)}
                                aria-label={`Decrease stock for ${p.name}`}
                                className="w-7 h-7 border border-outline-variant text-on-surface hover:border-primary disabled:opacity-40"
                              >
                                -
                              </button>
                              <span
                                className={`font-mono text-mono-sm tabular-nums px-1 inline-flex items-center gap-1 ${
                                  p.stock === 0
                                    ? 'text-error'
                                    : p.stock <= 3
                                    ? 'text-secondary'
                                    : 'text-primary'
                                }`}
                              >
                                {pendingStockId === p.id ? (
                                  <LoadingSpinner size="sm" />
                                ) : p.stock === 0 ? (
                                  'Out'
                                ) : (
                                  `${p.stock} units`
                                )}
                              </span>
                              <button
                                type="button"
                                disabled={pendingStockId === p.id}
                                onClick={() => void handleStockAdjust(p.id, 1)}
                                aria-label={`Increase stock for ${p.name}`}
                                className="w-7 h-7 border border-outline-variant text-on-surface hover:border-primary disabled:opacity-40"
                              >
                                +
                              </button>
                            </div>

                            <label className="inline-flex items-center gap-1.5 font-label text-label-md uppercase text-on-surface-variant">
                              <input
                                type="checkbox"
                                checked={p.showroom}
                                disabled={pendingShowroomId === p.id}
                                onChange={() => void handleShowroomToggle(p.id)}
                                className="text-primary focus:ring-primary accent-primary"
                              />
                              <span>3D Salon</span>
                            </label>
                          </div>

                          <div className="flex items-center gap-gutter-xs sm:gap-gutter-sm pt-1">
                            <button
                              type="button"
                              onClick={() => openProductDetails(p.id)}
                              className="flex-1 py-2 border border-outline-variant font-label text-label-md uppercase text-on-surface-variant hover:border-primary"
                            >
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(p)}
                              className="flex-1 py-2 border border-primary text-primary font-label text-label-md uppercase hover:bg-primary hover:text-on-primary"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={pendingDeleteId === p.id}
                              onClick={() => void handleDeleteProduct(p.id)}
                              className="px-3 py-2 border border-outline-variant font-label text-label-md uppercase text-on-surface-variant hover:text-error disabled:opacity-50 inline-flex items-center justify-center"
                            >
                              {pendingDeleteId === p.id ? <LoadingSpinner size="sm" /> : 'Delete'}
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>

                    {/* Desktop Product Table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-outline-variant bg-surface">
                            <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                              Piece
                            </th>
                            <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                              Sizes
                            </th>
                            <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                              Price
                            </th>
                            <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                              Stock
                            </th>
                            <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                              3D Showroom
                            </th>
                            <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant">
                          {group.items.map((p) => (
                            <tr key={p.id}>
                              <td className="p-gutter-md">
                                <div className="flex items-center gap-gutter-sm">
                                  <AtelierImage
                                    src={p.image}
                                    alt={p.name}
                                    className="w-10 h-12 object-cover bg-surface-container-low shrink-0"
                                  />
                                  <div>
                                    <span className="font-title text-title-md text-on-surface block">
                                      {p.name}
                                    </span>
                                    <span className="font-label text-label-md uppercase text-on-surface-variant">
                                      {p.tag}
                                    </span>
                                  </div>
                                </div>
                              </td>
                              <td className="p-gutter-md">
                                <span className="font-mono text-mono-sm text-on-surface-variant block">
                                  {p.sizes.join(', ')}
                                </span>
                                {p.colors.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                    {p.colors.map((c) => (
                                      <span
                                        key={c.name}
                                        title={c.name}
                                        className="inline-flex items-center gap-1 font-body text-body-sm text-on-surface-variant"
                                      >
                                        <span
                                          className="w-2.5 h-2.5 rounded-full border border-outline-variant inline-block"
                                          style={{ backgroundColor: c.hex }}
                                          aria-hidden="true"
                                        />
                                        <span className="text-[11px]">{c.name}</span>
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </td>
                              <td className="p-gutter-md font-mono text-mono-md tabular-nums">
                                {formatGHC(p.price)}
                              </td>
                              <td className="p-gutter-md">
                                <div className="flex items-center gap-gutter-sm">
                                  <button
                                    type="button"
                                    disabled={pendingStockId === p.id}
                                    onClick={() => void handleStockAdjust(p.id, -1)}
                                    aria-label={`Decrease stock for ${p.name}`}
                                    className="w-6 h-6 border border-outline-variant text-on-surface hover:border-primary disabled:opacity-40"
                                  >
                                    -
                                  </button>
                                  <span
                                    className={`font-mono text-mono-sm tabular-nums min-w-20 inline-flex items-center gap-1 ${
                                      p.stock === 0
                                        ? 'text-error'
                                        : p.stock <= 3
                                        ? 'text-secondary'
                                        : 'text-primary'
                                    }`}
                                  >
                                    {pendingStockId === p.id ? (
                                      <LoadingSpinner size="sm" />
                                    ) : p.stock === 0 ? (
                                      'Out of Stock'
                                    ) : (
                                      `${p.stock} units`
                                    )}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={pendingStockId === p.id}
                                    onClick={() => void handleStockAdjust(p.id, 1)}
                                    aria-label={`Increase stock for ${p.name}`}
                                    className="w-6 h-6 border border-outline-variant text-on-surface hover:border-primary disabled:opacity-40"
                                  >
                                    +
                                  </button>
                                </div>
                              </td>
                              <td className="p-gutter-md">
                                <input
                                  type="checkbox"
                                  checked={p.showroom}
                                  disabled={pendingShowroomId === p.id}
                                  onChange={() => void handleShowroomToggle(p.id)}
                                  aria-label={`Feature ${p.name} in 3D showroom`}
                                  className="text-primary focus:ring-primary accent-primary"
                                />
                              </td>
                              <td className="p-gutter-md">
                                <div className="flex items-center gap-gutter-md">
                                  <button
                                    type="button"
                                    onClick={() => openProductDetails(p.id)}
                                    className="font-label text-label-md uppercase text-on-surface-variant hover:text-primary"
                                  >
                                    View
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(p)}
                                    className="font-label text-label-md uppercase text-primary hover:underline"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    disabled={pendingDeleteId === p.id}
                                    onClick={() => void handleDeleteProduct(p.id)}
                                    className="font-label text-label-md uppercase text-on-surface-variant hover:text-error disabled:opacity-50 inline-flex items-center gap-1"
                                  >
                                    {pendingDeleteId === p.id ? <LoadingSpinner size="sm" /> : 'Delete'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            ))}
          </section>
        )}

        {/* TAB 3: Order Management */}
        {activeTab === 'orders' && (
          <section className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-gutter-sm">
              {ORDER_STATUS_FILTERS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setOrderStatusFilter(st)}
                  className={`px-3 py-1.5 sm:px-4 sm:py-2 font-label text-label-md uppercase tracking-wider sm:tracking-widest transition-colors ${
                    orderStatusFilter === st
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface border border-outline-variant text-on-surface hover:border-primary'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {/* Mobile Order Cards */}
            <div className="md:hidden flex flex-col gap-gutter-sm">
              {filteredOrders.length === 0 ? (
                <div className="bg-surface border border-outline-variant p-gutter-lg text-center font-body text-body-md text-on-surface-variant">
                  {orders.length === 0
                    ? 'No orders placed yet.'
                    : `No ${orderStatusFilter.toLowerCase()} orders found.`}
                </div>
              ) : (
                filteredOrders.map((order) => (
                <article
                  key={`mob-${order.id}`}
                  className="bg-surface border border-outline-variant p-gutter-md flex flex-col gap-gutter-xs"
                >
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="font-mono text-mono-md text-primary tabular-nums">
                      {order.id}
                    </span>
                    <span className="font-mono text-mono-md text-on-surface tabular-nums">
                      {formatGHC(order.total)}
                    </span>
                  </div>
                  <p className="font-title text-title-md text-on-surface break-words">
                    {order.customerName}
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant break-words">
                    {order.itemsSummary} · {order.paymentChannel}
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant break-words">
                    {order.deliveryAddress}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-gutter-xs pt-gutter-xs border-t border-outline-variant mt-gutter-xs">
                    <span className="font-mono text-mono-sm text-on-surface-variant">
                      {order.placedAt}
                    </span>
                    <div className="flex items-center gap-gutter-xs w-full sm:w-auto">
                      {pendingOrderId === order.id && <LoadingSpinner size="sm" />}
                      <select
                        aria-label={`Mobile order status ${order.id}`}
                        value={order.status}
                        disabled={pendingOrderId === order.id}
                        onChange={(e) =>
                          void handleOrderStatusChange(order.id, e.target.value as OrderStatus)
                        }
                        className="w-full sm:w-auto bg-surface border border-outline-variant px-2.5 py-2 font-label text-label-md uppercase focus:border-primary focus:outline-none disabled:opacity-50"
                      >
                        <option value="Pending">Pending</option>
                        <option value="Processing">Processing</option>
                        <option value="Shipped">Shipped</option>
                        <option value="Delivered">Delivered</option>
                      </select>
                    </div>
                  </div>
                </article>
                ))
              )}
            </div>

            {/* Desktop Orders Table */}
            <div className="hidden md:block bg-surface border border-outline-variant overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-container-low">
                    <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                      Order ID
                    </th>
                    <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                      Client &amp; Delivery
                    </th>
                    <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                      Pieces &amp; Payment
                    </th>
                    <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                      Total
                    </th>
                    <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="p-gutter-lg text-center font-body text-body-md text-on-surface-variant"
                      >
                        {orders.length === 0
                          ? 'No orders placed yet.'
                          : `No ${orderStatusFilter.toLowerCase()} orders found.`}
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((order) => (
                    <tr key={order.id}>
                      <td className="p-gutter-md">
                        <span className="font-mono text-mono-md text-primary tabular-nums block">
                          {order.id}
                        </span>
                        <span className="font-mono text-mono-sm text-on-surface-variant">
                          {order.placedAt}
                        </span>
                      </td>
                      <td className="p-gutter-md">
                        <span className="font-body text-body-md text-on-surface block">
                          {order.customerName}
                        </span>
                        <span className="font-body text-body-sm text-on-surface-variant block">
                          {order.deliveryAddress}
                        </span>
                      </td>
                      <td className="p-gutter-md">
                        <span className="font-body text-body-md text-on-surface block">
                          {order.itemsSummary}
                        </span>
                        <span className="font-body text-body-sm text-on-surface-variant">
                          {order.paymentChannel}
                        </span>
                      </td>
                      <td className="p-gutter-md font-mono text-mono-md tabular-nums">
                        {formatGHC(order.total)}
                      </td>
                      <td className="p-gutter-md">
                        <div className="flex items-center gap-gutter-xs">
                          <select
                            aria-label={`Order status ${order.id}`}
                            value={order.status}
                            disabled={pendingOrderId === order.id}
                            onChange={(e) =>
                              void handleOrderStatusChange(order.id, e.target.value as OrderStatus)
                            }
                            className="bg-surface border border-outline-variant px-2 py-1 font-label text-label-md uppercase focus:border-primary focus:outline-none disabled:opacity-50"
                          >
                            <option value="Pending">Pending</option>
                            <option value="Processing">Processing</option>
                            <option value="Shipped">Shipped</option>
                            <option value="Delivered">Delivered</option>
                          </select>
                          {pendingOrderId === order.id && <LoadingSpinner size="sm" />}
                        </div>
                      </td>
                    </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 4: Delivery Locations & Pricing */}
        {activeTab === 'delivery' && (
          <section className="flex flex-col gap-gutter-md sm:gap-gutter-xl">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md sm:gap-gutter-xl items-start">
              {/* Add / Edit Delivery Zone Form */}
              <form
                onSubmit={handleSaveZone}
                className="lg:col-span-5 bg-surface border border-outline-variant p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md"
              >
                <div className="flex items-center justify-between gap-2 border-b border-outline-variant pb-gutter-sm">
                  <div>
                    <span className="font-label text-label-md uppercase text-primary block">
                      {editingZoneId !== null ? 'Edit Delivery Location' : 'New Delivery Location'}
                    </span>
                    <h2 className="font-headline text-headline-sm text-on-surface">
                      {editingZoneId !== null ? 'Update Location & Fee' : 'Add Location & Price'}
                    </h2>
                  </div>
                  {editingZoneId !== null && (
                    <button
                      type="button"
                      onClick={resetZoneForm}
                      className="font-label text-label-md uppercase text-on-surface-variant hover:text-primary"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="zone-name"
                    className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                  >
                    Location / Neighborhood *
                  </label>
                  <input
                    id="zone-name"
                    type="text"
                    required
                    value={zoneName}
                    onChange={(e) => setZoneName(e.target.value)}
                    placeholder="e.g. East Legon / Osu / Kumasi"
                    className="w-full bg-surface border border-outline-variant px-3 py-2 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div>
                    <label
                      htmlFor="zone-region"
                      className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                    >
                      City / Region
                    </label>
                    <input
                      id="zone-region"
                      type="text"
                      value={zoneRegion}
                      onChange={(e) => setZoneRegion(e.target.value)}
                      placeholder="e.g. Greater Accra"
                      className="w-full bg-surface border border-outline-variant px-3 py-2 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="zone-fee"
                      className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                    >
                      Delivery Fee (GH₵) *
                    </label>
                    <input
                      id="zone-fee"
                      type="number"
                      min={0}
                      step="1"
                      required
                      value={zoneFee}
                      onChange={(e) => setZoneFee(e.target.value)}
                      placeholder="e.g. 60"
                      className="w-full bg-surface border border-outline-variant px-3 py-2 font-mono text-mono-md text-on-surface focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="zone-eta"
                    className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                  >
                    Estimated Delivery Window
                  </label>
                  <input
                    id="zone-eta"
                    type="text"
                    value={zoneEta}
                    onChange={(e) => setZoneEta(e.target.value)}
                    placeholder="e.g. Same-day courier or 24 – 48 Hours"
                    className="w-full bg-surface border border-outline-variant px-3 py-2 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>

                <label className="inline-flex items-center gap-gutter-xs cursor-pointer font-body text-body-md">
                  <input
                    type="checkbox"
                    checked={zoneActive}
                    onChange={(e) => setZoneActive(e.target.checked)}
                    className="text-primary focus:ring-primary accent-primary"
                  />
                  <span>Active at Checkout</span>
                </label>

                <button
                  type="submit"
                  disabled={savingDelivery}
                  className="w-full py-3 bg-primary text-on-primary font-label text-label-md uppercase tracking-widest hover:bg-on-primary-container transition-colors disabled:opacity-50 inline-flex items-center justify-center"
                >
                  {savingDelivery ? (
                    <LoadingSpinner size="sm" tone="light" label="Saving Zone..." />
                  ) : editingZoneId !== null ? (
                    'Update Delivery Location'
                  ) : (
                    'Save Delivery Location'
                  )}
                </button>
              </form>

              {/* Configured Delivery Locations List */}
              <div className="lg:col-span-7 bg-surface border border-outline-variant overflow-hidden">
                <div className="px-gutter-md sm:px-gutter-lg py-gutter-md bg-surface-container-low border-b border-outline-variant flex items-center justify-between gap-gutter-sm">
                  <div>
                    <h2 className="font-headline text-headline-sm text-on-surface">
                      Configured Delivery Zones
                    </h2>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Buyers type their own delivery location at checkout. Matching area or region zones (plus an optional &ldquo;Other&rdquo; or &ldquo;Nationwide&rdquo; fallback zone) automatically set the delivery price.
                    </p>
                  </div>
                  <span className="font-mono text-mono-sm text-primary shrink-0">
                    {deliveryLocations.length} Zones
                  </span>
                </div>

                {deliveryLocations.length === 0 ? (
                  <div className="p-gutter-xl text-center">
                    <p className="font-headline text-headline-sm text-on-surface mb-gutter-xs">
                      No delivery pricing rules added yet
                    </p>
                    <p className="font-body text-body-md text-on-surface-variant">
                      Add delivery locations and prices here (e.g. East Legon, Kumasi, or &ldquo;Other&rdquo;) so matching fees apply automatically when buyers enter their location.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Mobile Location Cards */}
                    <div className="md:hidden divide-y divide-outline-variant">
                      {deliveryLocations.map((loc) => (
                        <article key={`mob-zone-${loc.id}`} className="p-gutter-md flex flex-col gap-gutter-xs">
                          <div className="flex items-start justify-between gap-gutter-sm">
                            <div className="min-w-0">
                              <h3 className="font-title text-title-md text-on-surface truncate">
                                {loc.name}
                              </h3>
                              <p className="font-body text-body-sm text-on-surface-variant">
                                {loc.region ? `${loc.region} · ` : ''}
                                {loc.estimatedTime}
                              </p>
                            </div>
                            <span className="font-mono text-mono-md text-primary tabular-nums shrink-0">
                              {loc.fee === 0 ? 'Free' : formatGHC(loc.fee)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-outline-variant/60">
                            <button
                              type="button"
                              disabled={pendingZoneId === loc.id}
                              onClick={() => void handleToggleZoneActive(loc)}
                              className={`font-label text-label-md uppercase ${
                                loc.active ? 'text-primary' : 'text-on-surface-variant'
                              }`}
                            >
                              {pendingZoneId === loc.id ? (
                                <LoadingSpinner size="sm" />
                              ) : loc.active ? (
                                'Active'
                              ) : (
                                'Paused'
                              )}
                            </button>
                            <div className="flex items-center gap-gutter-md">
                              <button
                                type="button"
                                onClick={() => startEditZone(loc)}
                                className="font-label text-label-md uppercase text-primary hover:underline"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={pendingZoneId === loc.id}
                                onClick={() => void handleDeleteZone(loc.id)}
                                className="font-label text-label-md uppercase text-on-surface-variant hover:text-error disabled:opacity-50"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>

                    {/* Desktop Location Table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-outline-variant bg-surface">
                            <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                              Location
                            </th>
                            <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                              Fee
                            </th>
                            <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                              Window
                            </th>
                            <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                              Status
                            </th>
                            <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant">
                          {deliveryLocations.map((loc) => (
                            <tr key={loc.id}>
                              <td className="p-gutter-md">
                                <span className="font-title text-title-md text-on-surface block">
                                  {loc.name}
                                </span>
                                {loc.region && (
                                  <span className="font-body text-body-sm text-on-surface-variant">
                                    {loc.region}
                                  </span>
                                )}
                              </td>
                              <td className="p-gutter-md font-mono text-mono-md text-primary tabular-nums">
                                {loc.fee === 0 ? 'Free' : formatGHC(loc.fee)}
                              </td>
                              <td className="p-gutter-md font-body text-body-sm text-on-surface-variant">
                                {loc.estimatedTime}
                              </td>
                              <td className="p-gutter-md">
                                <button
                                  type="button"
                                  disabled={pendingZoneId === loc.id}
                                  onClick={() => void handleToggleZoneActive(loc)}
                                  className={`font-label text-label-md uppercase hover:underline inline-flex items-center gap-1 ${
                                    loc.active ? 'text-primary' : 'text-on-surface-variant'
                                  }`}
                                >
                                  {pendingZoneId === loc.id ? (
                                    <LoadingSpinner size="sm" />
                                  ) : loc.active ? (
                                    'Active'
                                  ) : (
                                    'Paused'
                                  )}
                                </button>
                              </td>
                              <td className="p-gutter-md">
                                <div className="flex items-center gap-gutter-md">
                                  <button
                                    type="button"
                                    onClick={() => startEditZone(loc)}
                                    className="font-label text-label-md uppercase text-primary hover:underline"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    disabled={pendingZoneId === loc.id}
                                    onClick={() => void handleDeleteZone(loc.id)}
                                    className="font-label text-label-md uppercase text-on-surface-variant hover:text-error disabled:opacity-50"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </div>
          </section>
        )}

        {/* TAB 5: Paystack Payments & Arkesel Notifications */}
        {activeTab === 'payments' && (
          <section className="flex flex-col gap-gutter-md sm:gap-gutter-xl">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm sm:gap-gutter-lg">
              <article className="bg-surface border border-outline-variant p-gutter-md sm:p-gutter-lg">
                <div className="flex items-center justify-between gap-2 mb-gutter-xs">
                  <span className="font-label text-label-md uppercase text-on-surface-variant">
                    Paystack Total Volume
                  </span>
                  <span className="font-label text-label-md uppercase text-primary shrink-0">
                    Paystack Only
                  </span>
                </div>
                <p className="font-mono text-headline-sm text-primary tabular-nums break-words">
                  {formatGHC(totalRevenue)}
                </p>
                <span className="font-body text-body-sm text-on-surface-variant">
                  {payments.filter((p) => p.status === 'Verified').length} Verified Transactions
                </span>
              </article>

              <article className="bg-surface border border-outline-variant p-gutter-md sm:p-gutter-lg">
                <div className="flex items-center justify-between gap-2 mb-gutter-xs">
                  <span className="font-label text-label-md uppercase text-on-surface-variant">
                    Paystack Gateway
                  </span>
                  <span className="font-label text-label-md uppercase text-primary shrink-0">
                    {gatewayConfig?.paystackConfigured ? 'Live' : 'Preview'}
                  </span>
                </div>
                <p className="font-mono text-headline-sm text-on-surface tabular-nums truncate">
                  {gatewayConfig?.paystackConfigured ? 'Live Connected' : 'Ready for Keys'}
                </p>
                <span className="font-body text-body-sm text-on-surface-variant">
                  HMAC-SHA512 Webhook Verified
                </span>
              </article>

              <article className="bg-surface border border-outline-variant p-gutter-md sm:p-gutter-lg">
                <div className="flex items-center justify-between gap-2 mb-gutter-xs">
                  <span className="font-label text-label-md uppercase text-on-surface-variant">
                    Pending Verification
                  </span>
                  <span className="font-label text-label-md uppercase text-secondary tabular-nums shrink-0">
                    {payments.filter((p) => p.status === 'Pending Webhook').length} Held
                  </span>
                </div>
                <p className="font-mono text-headline-sm text-secondary tabular-nums">
                  {formatGHC(
                    payments
                      .filter((p) => p.status === 'Pending Webhook')
                      .reduce((s, p) => s + p.amount, 0)
                  )}
                </p>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Awaiting Paystack Callback
                </span>
              </article>
            </div>

            {/* Mobile Payment Cards */}
            <div className="md:hidden flex flex-col gap-gutter-sm">
              {payments.length === 0 ? (
                <div className="bg-surface border border-outline-variant p-gutter-lg text-center font-body text-body-md text-on-surface-variant">
                  No payment transactions yet.
                </div>
              ) : (
                payments.map((pay) => (
                <article
                  key={`mob-${pay.reference}`}
                  className="bg-surface border border-outline-variant p-gutter-md flex flex-col gap-gutter-xs"
                >
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="font-mono text-mono-md text-primary tabular-nums">
                      {pay.orderId}
                    </span>
                    <span className="font-mono text-mono-md text-on-surface tabular-nums">
                      {formatGHC(pay.amount)}
                    </span>
                  </div>
                  <p className="font-mono text-mono-sm text-on-surface-variant break-all">
                    {pay.reference}
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant">{pay.channel}</p>
                  <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-outline-variant">
                    <span
                      className={`font-label text-label-md uppercase ${
                        pay.status === 'Verified'
                          ? 'text-primary'
                          : pay.status === 'Refunded'
                          ? 'text-error'
                          : 'text-secondary'
                      }`}
                    >
                      {pay.status}
                    </span>
                    {pay.status === 'Pending Webhook' ? (
                      <button
                        type="button"
                        disabled={pendingPayRef === pay.reference}
                        onClick={() => void handlePaymentStatusChange(pay.reference, 'Verified')}
                        className="font-label text-label-md uppercase text-primary hover:underline inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        {pendingPayRef === pay.reference ? <LoadingSpinner size="sm" /> : 'Re-Verify'}
                      </button>
                    ) : pay.status === 'Verified' ? (
                      <button
                        type="button"
                        disabled={pendingPayRef === pay.reference}
                        onClick={() => void handlePaymentStatusChange(pay.reference, 'Refunded')}
                        className="font-label text-label-md uppercase text-on-surface-variant hover:text-error inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        {pendingPayRef === pay.reference ? <LoadingSpinner size="sm" /> : 'Refund'}
                      </button>
                    ) : (
                      <span className="font-mono text-mono-sm text-on-surface-variant">
                        Settled
                      </span>
                    )}
                  </div>
                </article>
                ))
              )}
            </div>

            {/* Desktop Payments Table */}
            <div className="hidden md:block bg-surface border border-outline-variant overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-container-low">
                    <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                      Reference
                    </th>
                    <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                      Order
                    </th>
                    <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                      Channel
                    </th>
                    <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                      Amount
                    </th>
                    <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                      Verification
                    </th>
                    <th className="p-gutter-md font-label text-label-md uppercase text-on-surface-variant">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {payments.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="p-gutter-lg text-center font-body text-body-md text-on-surface-variant"
                      >
                        No payment transactions yet.
                      </td>
                    </tr>
                  ) : (
                    payments.map((pay) => (
                    <tr key={pay.reference}>
                      <td className="p-gutter-md font-mono text-mono-sm text-on-surface tabular-nums">
                        {pay.reference}
                      </td>
                      <td className="p-gutter-md font-mono text-mono-md text-primary tabular-nums">
                        {pay.orderId}
                      </td>
                      <td className="p-gutter-md font-body text-body-md">{pay.channel}</td>
                      <td className="p-gutter-md font-mono text-mono-md tabular-nums">
                        {formatGHC(pay.amount)}
                      </td>
                      <td className="p-gutter-md">
                        <span
                          className={`font-label text-label-md uppercase ${
                            pay.status === 'Verified'
                              ? 'text-primary'
                              : pay.status === 'Refunded'
                              ? 'text-error'
                              : 'text-secondary'
                          }`}
                        >
                          {pay.status}
                        </span>
                      </td>
                      <td className="p-gutter-md">
                        {pay.status === 'Pending Webhook' ? (
                          <button
                            type="button"
                            disabled={pendingPayRef === pay.reference}
                            onClick={() => void handlePaymentStatusChange(pay.reference, 'Verified')}
                            className="font-label text-label-md uppercase text-primary hover:underline inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            {pendingPayRef === pay.reference ? <LoadingSpinner size="sm" /> : 'Re-Verify'}
                          </button>
                        ) : pay.status === 'Verified' ? (
                          <button
                            type="button"
                            disabled={pendingPayRef === pay.reference}
                            onClick={() => void handlePaymentStatusChange(pay.reference, 'Refunded')}
                            className="font-label text-label-md uppercase text-on-surface-variant hover:text-error inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            {pendingPayRef === pay.reference ? <LoadingSpinner size="sm" /> : 'Refund'}
                          </button>
                        ) : (
                          <span className="font-mono text-mono-sm text-on-surface-variant">
                            Settled
                          </span>
                        )}
                      </td>
                    </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Paystack Configuration & Webhook Log */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md sm:gap-gutter-xl">
              <div className="lg:col-span-5 bg-surface border border-outline-variant p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-gutter-sm">
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Paystack Configuration
                  </h2>
                  <span className="font-mono text-mono-sm uppercase text-primary">
                    {gatewayConfig?.paystackConfigured ? 'Live Key Active' : 'Preview Mode'}
                  </span>
                </div>
                <div>
                  <label
                    htmlFor="psk-pub"
                    className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                  >
                    Public Key (Frontend)
                  </label>
                  <input
                    id="psk-pub"
                    type="text"
                    value={gatewayConfig?.paystackPublicKeyMasked || 'Not configured'}
                    readOnly
                    className="w-full bg-surface-container-low border border-outline-variant px-3 py-2 font-mono text-mono-sm text-on-surface truncate"
                  />
                </div>
                <div>
                  <label
                    htmlFor="psk-webhook"
                    className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                  >
                    Server Webhook Endpoint
                  </label>
                  <input
                    id="psk-webhook"
                    type="text"
                    value={gatewayConfig?.webhookPath || '/api/webhooks/paystack'}
                    readOnly
                    className="w-full bg-surface-container-low border border-outline-variant px-3 py-2 font-mono text-mono-sm text-on-surface truncate"
                  />
                </div>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Secret keys remain strictly in server environment variables and are never exposed to the browser.
                </p>
              </div>

              <div className="lg:col-span-7 bg-surface border border-outline-variant p-gutter-md sm:p-gutter-lg">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-gutter-sm mb-gutter-md">
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Webhook Verification Log
                  </h2>
                  <span className="font-mono text-mono-sm text-primary">HMAC-SHA512</span>
                </div>
                <div className="divide-y divide-outline-variant font-mono text-mono-sm">
                  {payments.length === 0 ? (
                    <p className="font-body text-body-sm text-on-surface-variant py-gutter-md">
                      Verified Paystack webhook events will appear here after transactions are processed.
                    </p>
                  ) : (
                    payments.slice(0, 4).map((pay) => (
                      <div
                        key={`log-${pay.reference}`}
                        className="py-gutter-sm flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-1 sm:gap-gutter-sm"
                      >
                        <span
                          className={
                            pay.status === 'Verified'
                              ? 'text-primary'
                              : pay.status === 'Refunded'
                              ? 'text-error'
                              : 'text-secondary'
                          }
                        >
                          {pay.status === 'Verified'
                            ? 'charge.success'
                            : pay.status === 'Refunded'
                            ? 'refund.processed'
                            : 'charge.pending'}
                        </span>
                        <span className="text-on-surface tabular-nums break-all">
                          {pay.reference} · {formatGHC(pay.amount)}
                        </span>
                        <span className="text-on-surface-variant">{pay.timestamp}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Arkesel SMS Notifications & Manual Client Alert */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md sm:gap-gutter-xl">
              <form
                onSubmit={handleSendManualSms}
                className="lg:col-span-5 bg-surface border border-outline-variant p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-gutter-sm">
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Arkesel SMS Dispatch
                  </h2>
                  <span className="font-mono text-mono-sm uppercase text-primary">
                    {gatewayConfig?.arkeselConfigured
                      ? `Sender: ${gatewayConfig.arkeselSenderId}`
                      : 'Preview Queue'}
                  </span>
                </div>
                <div>
                  <label
                    htmlFor="ark-phone"
                    className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                  >
                    Client Phone (Ghana / Int&apos;l)
                  </label>
                  <input
                    id="ark-phone"
                    type="tel"
                    required
                    value={smsPhoneInput}
                    onChange={(e) => setSmsPhoneInput(e.target.value)}
                    placeholder="024 812 9044"
                    className="w-full bg-surface border border-outline-variant px-3 py-2 font-mono text-mono-md text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ark-msg"
                    className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                  >
                    SMS Message
                  </label>
                  <textarea
                    id="ark-msg"
                    rows={3}
                    required
                    value={smsMsgInput}
                    onChange={(e) => setSmsMsgInput(e.target.value)}
                    placeholder="Your Fphiz's Drip piece is ready for dispatch..."
                    className="w-full bg-surface border border-outline-variant px-3 py-2 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={smsSending}
                  className="w-full py-2.5 bg-primary text-on-primary font-label text-label-md uppercase tracking-widest hover:bg-on-primary-container transition-colors disabled:opacity-50 inline-flex items-center justify-center"
                >
                  {smsSending ? (
                    <LoadingSpinner size="sm" tone="light" label="Dispatching SMS..." />
                  ) : (
                    'Send Client SMS via Arkesel'
                  )}
                </button>
              </form>

              <div className="lg:col-span-7 bg-surface border border-outline-variant p-gutter-md sm:p-gutter-lg">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-gutter-sm mb-gutter-md">
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Arkesel SMS History
                  </h2>
                  <span className="font-mono text-mono-sm text-on-surface-variant">
                    {smsLogs.length} Logged
                  </span>
                </div>
                {smsLogs.length === 0 ? (
                  <p className="font-body text-body-sm text-on-surface-variant py-gutter-md">
                    Automatic SMS alerts are logged here whenever an order is paid or an order status is updated.
                  </p>
                ) : (
                  <div className="divide-y divide-outline-variant">
                    {smsLogs.slice(0, 6).map((log) => (
                      <div key={log.id} className="py-gutter-sm flex flex-col gap-1">
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-mono-sm">
                          <span className="text-primary">{log.recipientPhone}</span>
                          <span className="text-on-surface-variant uppercase">{log.eventType}</span>
                          <span
                            className={
                              log.status === 'sent'
                                ? 'text-primary uppercase'
                                : log.status === 'failed'
                                ? 'text-error uppercase'
                                : 'text-secondary uppercase'
                            }
                          >
                            {log.status}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-on-surface break-words">
                          {log.message}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* TAB 5: 3D Showroom Curation */}
        {activeTab === 'showroom' && (
          <section className="flex flex-col gap-gutter-md sm:gap-gutter-xl">
            <div className="bg-surface border border-outline-variant p-gutter-md sm:p-gutter-lg">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md mb-gutter-md sm:mb-gutter-lg">
                <div className="min-w-0">
                  <h2 className="font-headline text-headline-sm sm:text-headline-md text-on-surface">
                    3D Rotating Drip Salon Order
                  </h2>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Reorder or curate your uploaded outfits and pieces displayed in the homepage 3D circular showcase.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigate('home');
                    window.setTimeout(() => {
                      document.getElementById('showroom')?.scrollIntoView({ behavior: 'smooth' });
                    }, 80);
                  }}
                  className="w-full sm:w-auto px-5 py-2.5 bg-primary text-on-primary font-label text-label-md uppercase tracking-widest hover:bg-on-primary-container transition-colors whitespace-nowrap shrink-0 text-center"
                >
                  Preview Live 3D Salon →
                </button>
              </div>
              <div className="flex flex-col gap-gutter-sm">
                {showroomFeatured.length === 0 ? (
                  <p className="font-body text-body-md text-on-surface-variant p-gutter-md bg-surface-container-low border border-outline-variant text-center">
                    No pieces are currently featured in the 3D Showroom. Add products and enable &ldquo;Feature in 3D Showroom&rdquo; to curate the lineup.
                  </p>
                ) : (
                  showroomFeatured.map((p, i) => (
                  <div
                    key={p.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm sm:gap-gutter-md p-gutter-sm sm:p-gutter-md bg-surface-container-low border border-outline-variant"
                  >
                    <div className="flex items-center gap-gutter-sm sm:gap-gutter-md min-w-0">
                      <span className="font-mono text-mono-md text-primary tabular-nums shrink-0">
                        0{i + 1}
                      </span>
                      <AtelierImage
                        src={p.image}
                        alt={p.name}
                        className="w-10 h-12 object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-headline text-title-md text-on-surface truncate">
                          {p.name}
                        </p>
                        <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                          {formatGHC(p.price)} · {p.category}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-gutter-xs sm:gap-gutter-sm shrink-0">
                      <button
                        type="button"
                        disabled={i === 0 || pendingShowroomId === p.id}
                        onClick={() => void handleShowroomMove(p.id, -1)}
                        aria-label={`Move ${p.name} up`}
                        className="px-2.5 py-1.5 border border-outline-variant bg-surface font-mono text-mono-sm hover:border-primary disabled:opacity-40"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={i === showroomFeatured.length - 1 || pendingShowroomId === p.id}
                        onClick={() => void handleShowroomMove(p.id, 1)}
                        aria-label={`Move ${p.name} down`}
                        className="px-2.5 py-1.5 border border-outline-variant bg-surface font-mono text-mono-sm hover:border-primary disabled:opacity-40"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        disabled={pendingShowroomId === p.id}
                        onClick={() => void handleShowroomToggle(p.id)}
                        className="px-3 py-1.5 border border-outline-variant bg-surface font-label text-label-md uppercase text-on-surface-variant hover:text-error disabled:opacity-50 inline-flex items-center justify-center"
                      >
                        {pendingShowroomId === p.id ? <LoadingSpinner size="sm" /> : 'Remove'}
                      </button>
                    </div>
                  </div>
                  ))
                )}
              </div>
            </div>

            {nonShowroomProducts.length > 0 && (
              <div className="bg-surface border border-outline-variant p-gutter-md sm:p-gutter-lg">
                <h3 className="font-headline text-headline-sm text-on-surface mb-gutter-md">
                  Add Other Store Pieces to 3D Carousel
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-gutter-sm sm:gap-gutter-md">
                  {nonShowroomProducts.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-gutter-sm p-gutter-sm border border-outline-variant bg-surface-container-low"
                    >
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <AtelierImage
                          src={p.image}
                          alt={p.name}
                          className="w-10 h-12 object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-title text-body-md text-on-surface truncate">
                            {p.name}
                          </p>
                          <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                            {formatGHC(p.price)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={pendingShowroomId === p.id}
                        onClick={() => void handleShowroomToggle(p.id)}
                        className="px-3 py-1.5 bg-primary text-on-primary font-label text-label-md uppercase whitespace-nowrap shrink-0 hover:bg-on-primary-container disabled:opacity-50 inline-flex items-center justify-center"
                      >
                        {pendingShowroomId === p.id ? (
                          <LoadingSpinner size="sm" tone="light" />
                        ) : (
                          '+ Feature'
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
          </>
        )}
      </main>
    </div>
  );
};
