import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { EMPTY_PROFILE } from '../data/catalogue';
import {
  customerAuthFetch,
  getInMemoryCustomerToken,
  setInMemoryCustomerToken,
  type CustomerAuthUser,
} from '../lib/firebase';
import type {
  AppView,
  CartItem,
  Category,
  CustomerProfile,
  DeliveryLocation,
  GatewayConfigSummary,
  Order,
  OrderStatus,
  PaymentRecord,
  Product,
  SmsNotificationLog,
  ToastItem,
  ToastType,
} from '../types/atelier';

interface LocalCartState {
  cart: CartItem[];
  wishlist: number[];
  recentlyViewed: number[];
  profile: CustomerProfile;
}

const GUEST_PREFS_KEY = 'fphiz_drip_guest_prefs_v1';
const getUserPrefsKey = (uid: string) => `fphiz_drip_user_prefs_${uid}`;

function createEmptyLocalState(): LocalCartState {
  return {
    cart: [],
    wishlist: [],
    recentlyViewed: [],
    profile: EMPTY_PROFILE,
  };
}

function loadScopedPrefs(storageKey: string): LocalCartState {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalCartState>;
      const savedProfile = parsed.profile;
      const isLegacyDummyProfile =
        savedProfile?.email === 'abena.mensah@atelierclient.gh' ||
        savedProfile?.name === 'Abena Mensah-Bonsu';
      return {
        cart: Array.isArray(parsed.cart) ? parsed.cart : [],
        wishlist: Array.isArray(parsed.wishlist) ? parsed.wishlist : [],
        recentlyViewed: Array.isArray(parsed.recentlyViewed) ? parsed.recentlyViewed : [],
        profile: !savedProfile || isLegacyDummyProfile ? EMPTY_PROFILE : savedProfile,
      };
    }
  } catch {
    // Fallback cleanly
  }
  return createEmptyLocalState();
}

function mergeCartItems(base: CartItem[], incoming: CartItem[]): CartItem[] {
  const map = new Map<string, CartItem>();
  for (const item of [...base, ...incoming]) {
    const key = `${item.productId}::${item.variant}`;
    const existing = map.get(key);
    if (existing) {
      map.set(key, {
        ...existing,
        qty: Math.min(20, existing.qty + item.qty),
      });
    } else {
      map.set(key, { ...item });
    }
  }
  return Array.from(map.values());
}

interface AtelierContextValue {
  view: AppView;
  navigate: (nextView: AppView) => void;
  products: Product[];
  productsLoading: boolean;
  deliveryLocations: DeliveryLocation[];
  deliveryLocationsLoading: boolean;
  adminLoading: boolean;
  refreshDeliveryLocations: () => Promise<void>;
  catalogueDept: Category | 'All';
  setCatalogueDept: (cat: Category | 'All') => void;
  openCatalogueWithDept: (cat: Category | 'All') => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  selectedProductId: number;
  openProductDetails: (id: number) => void;
  quickViewProductId: number | null;
  openQuickView: (id: number) => void;
  closeQuickView: () => void;
  cart: CartItem[];
  cartOpen: boolean;
  openCartDrawer: () => void;
  closeCartDrawer: () => void;
  addToCart: (product: Product, opts?: { variant?: string; qty?: number; openDrawer?: boolean }) => void;
  updateCartQty: (index: number, delta: number) => void;
  removeCartItem: (index: number) => void;
  clearCart: () => void;
  wishlist: number[];
  toggleWishlist: (id: number) => void;
  recentlyViewed: number[];
  orders: Order[];
  payments: PaymentRecord[];
  smsLogs: SmsNotificationLog[];
  gatewayConfig: GatewayConfigSummary | null;
  pendingCheckoutRef: string | null;
  clearPendingCheckoutRef: () => void;
  initializeCheckout: (payload: {
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    deliveryLocation: string;
    deliveryAddress: string;
    deliveryNotes: string;
  }) => Promise<{
    order: Order;
    payment: PaymentRecord;
    mode: 'live' | 'preview';
    authorizationUrl: string | null;
    accessCode: string | null;
  }>;
  verifyCheckoutReference: (reference: string) => Promise<{
    verified: boolean;
    order: Order;
    payment: PaymentRecord;
  }>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  updatePaymentStatus: (reference: string, status: PaymentRecord['status']) => Promise<void>;
  sendAdminSms: (payload: {
    recipientPhone: string;
    message: string;
    orderCode?: string;
  }) => Promise<boolean>;
  addDeliveryLocation: (payload: {
    name: string;
    region?: string;
    fee: number;
    estimatedTime?: string;
    active?: boolean;
  }) => Promise<boolean>;
  updateDeliveryLocation: (
    id: number,
    payload: {
      name?: string;
      region?: string;
      fee?: number;
      estimatedTime?: string;
      active?: boolean;
    }
  ) => Promise<boolean>;
  deleteDeliveryLocation: (id: number) => Promise<boolean>;
  toggleShowroomFeatured: (productId: number) => Promise<void>;
  moveShowroomOrder: (productId: number, direction: -1 | 1) => Promise<void>;
  addAdminProduct: (payload: {
    name: string;
    sku?: string;
    category: Category;
    price: number;
    originalPrice?: number | null;
    stock?: number;
    tag?: string;
    desc?: string;
    fullDesc?: string;
    craftsmanship?: string;
    image?: string;
    gallery?: string[];
    sizes?: string[];
    colors?: { name: string; hex: string }[];
    isNew?: boolean;
    featured?: boolean;
    showroom?: boolean;
  }) => Promise<Product | null>;
  updateAdminProduct: (
    productId: number,
    updates: {
      name: string;
      sku?: string;
      category: Category;
      price: number;
      originalPrice?: number | null;
      stock: number;
      tag: string;
      desc: string;
      fullDesc?: string;
      craftsmanship?: string;
      image?: string;
      gallery?: string[];
      sizes?: string[];
      colors?: { name: string; hex: string }[];
      isNew?: boolean;
      featured?: boolean;
      showroom?: boolean;
    }
  ) => Promise<void>;
  deleteAdminProduct: (productId: number) => Promise<void>;
  updateAdminStock: (productId: number, delta: number) => Promise<void>;
  profile: CustomerProfile;
  updateProfile: (next: CustomerProfile) => Promise<void>;
  authUser: CustomerAuthUser | null;
  authReady: boolean;
  registerCustomer: (payload: { name: string; email: string; password: string }) => Promise<void>;
  loginCustomer: (payload: { email: string; password: string }) => Promise<void>;
  signOutCustomer: () => Promise<void>;
  toasts: ToastItem[];
  showToast: (msg: string, type?: ToastType) => void;
  dismissToast: (id: number) => void;
  adminToken: string | null;
  setAdminToken: (token: string | null) => void;
  logoutAdmin: () => Promise<void>;
}

const AtelierContext = createContext<AtelierContextValue | null>(null);

function isAdminPathname(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.replace(/\/+$/, '') === '/admin';
}

function extractCheckoutCallbackRef(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  return params.get('checkout_ref') || params.get('reference') || params.get('trxref');
}

export const AtelierProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefs] = useState<LocalCartState>(() => loadScopedPrefs(GUEST_PREFS_KEY));
  const [pendingCheckoutRef, setPendingCheckoutRef] = useState<string | null>(() =>
    extractCheckoutCallbackRef()
  );

  const [view, setView] = useState<AppView>(() => {
    if (isAdminPathname()) return 'admin';
    if (extractCheckoutCallbackRef()) return 'checkout';
    return 'home';
  });

  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminLoading, setAdminLoading] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [deliveryLocations, setDeliveryLocations] = useState<DeliveryLocation[]>([]);
  const [deliveryLocationsLoading, setDeliveryLocationsLoading] = useState(true);
  const [catalogueDept, setCatalogueDept] = useState<Category | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<number>(0);
  const [quickViewProductId, setQuickViewProductId] = useState<number | null>(null);
  const [cart, setCart] = useState<CartItem[]>(prefs.cart);
  const [cartOpen, setCartOpen] = useState(false);
  const [wishlist, setWishlist] = useState<number[]>(prefs.wishlist);
  const [recentlyViewed, setRecentlyViewed] = useState<number[]>(prefs.recentlyViewed);
  const [orders, setOrders] = useState<Order[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [smsLogs, setSmsLogs] = useState<SmsNotificationLog[]>([]);
  const [gatewayConfig, setGatewayConfig] = useState<GatewayConfigSummary | null>(null);
  const [profile, setProfile] = useState<CustomerProfile>(prefs.profile);
  const [authUser, setAuthUser] = useState<CustomerAuthUser | null>(null);
  const [authReady] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastIdRef = useRef(1);
  const toastTimersRef = useRef<Map<number, number>>(new Map());
  const cartRef = useRef<CartItem[]>(prefs.cart);

  const dismissToast = useCallback((id: number) => {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = 'success') => {
      const id = toastIdRef.current++;
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      const timer = window.setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3400);
      toastTimersRef.current.set(id, timer);
    },
    []
  );

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  useEffect(() => {
    try {
      const storageKey = authUser?.uid ? getUserPrefsKey(authUser.uid) : GUEST_PREFS_KEY;
      const payload: LocalCartState = {
        cart,
        wishlist,
        recentlyViewed,
        profile,
      };
      localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // Ignore storage quota issues
    }
  }, [cart, wishlist, recentlyViewed, profile, authUser?.uid]);

  const refreshProducts = useCallback(async () => {
    try {
      const res = await fetch('/api/products');
      if (!res.ok) return;
      const data = (await res.json()) as { products?: Product[] };
      if (Array.isArray(data.products)) {
        const list = data.products;
        const validIds = new Set(list.map((p) => p.id));
        setProducts(list);
        setSelectedProductId((prev) =>
          list.some((p) => p.id === prev) ? prev : list[0]?.id ?? 0
        );
        setCart((prev) => prev.filter((item) => validIds.has(item.productId)));
        setWishlist((prev) => prev.filter((id) => validIds.has(id)));
        setRecentlyViewed((prev) => prev.filter((id) => validIds.has(id)));
      }
    } catch {
      // Keep current state if unreachable
    } finally {
      setProductsLoading(false);
    }
  }, []);

  const refreshDeliveryLocations = useCallback(async () => {
    try {
      const res = await fetch('/api/delivery-locations');
      if (!res.ok) return;
      const data = (await res.json()) as { deliveryLocations?: DeliveryLocation[] };
      if (Array.isArray(data.deliveryLocations)) {
        setDeliveryLocations(data.deliveryLocations);
      }
    } catch {
      // Keep current state if unreachable
    } finally {
      setDeliveryLocationsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshProducts();
    void refreshDeliveryLocations();
    fetch('/api/payments/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: GatewayConfigSummary | null) => {
        if (cfg) setGatewayConfig(cfg);
      })
      .catch(() => undefined);
  }, [refreshProducts, refreshDeliveryLocations]);

  const syncCartToServer = useCallback((nextCart: CartItem[], explicitToken?: string | null) => {
    const token = explicitToken ?? getInMemoryCustomerToken();
    if (!token) return;
    void customerAuthFetch(
      '/api/account/cart',
      {
        method: 'PUT',
        body: JSON.stringify({ cart: nextCart }),
      },
      token
    ).catch(() => undefined);
  }, []);

  // Admin dashboard sync when authenticated on /admin
  useEffect(() => {
    if (!adminToken) return;
    let cancelled = false;
    setAdminLoading(true);
    fetch('/api/admin/dashboard', {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            products?: Product[];
            orders?: Order[];
            payments?: PaymentRecord[];
            smsLogs?: SmsNotificationLog[];
            deliveryLocations?: DeliveryLocation[];
            gateways?: GatewayConfigSummary;
          } | null
        ) => {
          if (cancelled || !data) return;
          if (Array.isArray(data.products)) setProducts(data.products);
          if (Array.isArray(data.orders)) setOrders(data.orders);
          if (Array.isArray(data.payments)) setPayments(data.payments);
          if (Array.isArray(data.smsLogs)) setSmsLogs(data.smsLogs);
          if (Array.isArray(data.deliveryLocations)) setDeliveryLocations(data.deliveryLocations);
          if (data.gateways) setGatewayConfig(data.gateways);
        }
      )
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setAdminLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [adminToken]);

  useEffect(() => {
    const onPopState = () => {
      if (isAdminPathname()) {
        setView('admin');
      } else {
        setView((prev) => (prev === 'admin' ? 'home' : prev));
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const clearPendingCheckoutRef = useCallback(() => {
    setPendingCheckoutRef(null);
    if (typeof window !== 'undefined' && window.location.search) {
      const url = new URL(window.location.href);
      url.searchParams.delete('checkout_ref');
      url.searchParams.delete('reference');
      url.searchParams.delete('trxref');
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  }, []);

  const navigate = useCallback((nextView: AppView) => {
    setView(nextView);
    setCartOpen(false);
    setQuickViewProductId(null);
    if (typeof window !== 'undefined') {
      if (nextView === 'admin' && !isAdminPathname()) {
        window.history.pushState({ view: 'admin' }, '', '/admin');
      } else if (nextView !== 'admin' && isAdminPathname()) {
        window.history.pushState({ view: nextView }, '', '/');
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const hydrateAuthenticatedSession = useCallback(
    (payload: {
      token: string;
      user: CustomerAuthUser;
      profile: CustomerProfile;
      wishlist: number[];
      cart: CartItem[];
      orders: Order[];
    }) => {
      const pendingGuestCart =
        getInMemoryCustomerToken() === null ? loadScopedPrefs(GUEST_PREFS_KEY).cart : [];

      setInMemoryCustomerToken(payload.token);
      setAuthUser(payload.user);
      setProfile(payload.profile);
      setWishlist(Array.isArray(payload.wishlist) ? payload.wishlist : []);
      setOrders(Array.isArray(payload.orders) ? payload.orders : []);

      const serverCart = Array.isArray(payload.cart) ? payload.cart : [];
      const combinedCart =
        pendingGuestCart.length > 0
          ? mergeCartItems(serverCart, pendingGuestCart)
          : serverCart;

      cartRef.current = combinedCart;
      setCart(combinedCart);

      if (pendingGuestCart.length > 0) {
        try {
          const guestState = loadScopedPrefs(GUEST_PREFS_KEY);
          localStorage.setItem(
            GUEST_PREFS_KEY,
            JSON.stringify({ ...guestState, cart: [] })
          );
        } catch {
          // Ignore
        }
        syncCartToServer(combinedCart, payload.token);
      }
    },
    [syncCartToServer]
  );

  const registerCustomer = useCallback(
    async (payload: { name: string; email: string; password: string }) => {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: CustomerAuthUser;
        profile?: CustomerProfile;
        wishlist?: number[];
        cart?: CartItem[];
        orders?: Order[];
        error?: string;
      };

      if (!res.ok || !data.token || !data.user || !data.profile) {
        throw new Error(data.error || 'Could not create your account.');
      }

      hydrateAuthenticatedSession({
        token: data.token,
        user: data.user,
        profile: data.profile,
        wishlist: data.wishlist ?? [],
        cart: data.cart ?? [],
        orders: data.orders ?? [],
      });
      showToast(`Welcome to Fphiz's Drip, ${data.user.name}`, 'success');
    },
    [hydrateAuthenticatedSession, showToast]
  );

  const loginCustomer = useCallback(
    async (payload: { email: string; password: string }) => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: CustomerAuthUser;
        profile?: CustomerProfile;
        wishlist?: number[];
        cart?: CartItem[];
        orders?: Order[];
        error?: string;
      };

      if (!res.ok || !data.token || !data.user || !data.profile) {
        throw new Error(data.error || 'Invalid email or password.');
      }

      hydrateAuthenticatedSession({
        token: data.token,
        user: data.user,
        profile: data.profile,
        wishlist: data.wishlist ?? [],
        cart: data.cart ?? [],
        orders: data.orders ?? [],
      });
      showToast(`Welcome back, ${data.user.name}`, 'success');
    },
    [hydrateAuthenticatedSession, showToast]
  );

  const signOutCustomer = useCallback(async () => {
    const token = getInMemoryCustomerToken();
    setInMemoryCustomerToken(null);
    setAuthUser(null);
    cartRef.current = [];
    setCart([]);
    setWishlist([]);
    setOrders([]);
    setRecentlyViewed([]);
    setProfile(EMPTY_PROFILE);
    try {
      localStorage.removeItem(GUEST_PREFS_KEY);
    } catch {
      // Ignore
    }

    if (token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Ignore network errors on logout
      }
    }
    showToast('Signed out and cleared local session bag', 'info');
  }, [showToast]);

  const logoutAdmin = useCallback(async () => {
    const token = adminToken;
    setAdminToken(null);
    if (token) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Ignore network errors
      }
    }
    void refreshDeliveryLocations();
    navigate('home');
    showToast("Signed out of Fphiz's Drip admin console", 'info');
  }, [adminToken, navigate, refreshDeliveryLocations, showToast]);

  const openCatalogueWithDept = useCallback(
    (cat: Category | 'All') => {
      setCatalogueDept(cat);
      navigate('catalogue');
    },
    [navigate]
  );

  const recordRecentlyViewed = useCallback((id: number) => {
    setRecentlyViewed((prev) => [id, ...prev.filter((item) => item !== id)].slice(0, 4));
  }, []);

  const openProductDetails = useCallback(
    (id: number) => {
      setSelectedProductId(id);
      recordRecentlyViewed(id);
      navigate('product');
    },
    [navigate, recordRecentlyViewed]
  );

  const openQuickView = useCallback(
    (id: number) => {
      setQuickViewProductId(id);
      recordRecentlyViewed(id);
    },
    [recordRecentlyViewed]
  );

  const closeQuickView = useCallback(() => {
    setQuickViewProductId(null);
  }, []);

  const openCartDrawer = useCallback(() => setCartOpen(true), []);
  const closeCartDrawer = useCallback(() => setCartOpen(false), []);

  const addToCart = useCallback(
    (
      product: Product,
      opts?: { variant?: string; qty?: number; openDrawer?: boolean }
    ) => {
      if (!product.inStock || product.stock <= 0) {
        showToast(`${product.name} is currently out of stock`, 'error');
        return;
      }

      const variant =
        opts?.variant ??
        `${product.sizes[1] || product.sizes[0] || 'Standard'} · ${
          product.colors[0]?.name || product.category
        }`;
      const qtyToAdd = Math.max(1, opts?.qty ?? 1);

      const prev = cartRef.current;
      const idx = prev.findIndex(
        (item) => item.productId === product.id && item.variant === variant
      );
      const currentQty = idx >= 0 ? prev[idx].qty : 0;
      const desiredQty = currentQty + qtyToAdd;

      if (desiredQty > product.stock) {
        showToast(`Only ${product.stock} unit(s) of ${product.name} available`, 'info');
        if (currentQty >= product.stock) return;
      }

      const clampedQty = Math.min(product.stock, desiredQty);
      const nextCart =
        idx >= 0
          ? prev.map((item, i) => (i === idx ? { ...item, qty: clampedQty } : item))
          : [
              ...prev,
              {
                productId: product.id,
                name: product.name,
                variant,
                price: product.price,
                qty: clampedQty,
                image: product.image,
              },
            ];

      cartRef.current = nextCart;
      setCart(nextCart);
      syncCartToServer(nextCart);

      if (opts?.openDrawer) {
        setCartOpen(true);
      }
      showToast(`Added ${product.name} to your bag`, 'success');
    },
    [showToast, syncCartToServer]
  );

  const updateCartQty = useCallback(
    (index: number, delta: number) => {
      const prev = cartRef.current;
      const target = prev[index];
      if (!target) return;

      const newQty = target.qty + delta;
      if (newQty <= 0) {
        const nextCart = prev.filter((_, idx) => idx !== index);
        cartRef.current = nextCart;
        setCart(nextCart);
        syncCartToServer(nextCart);
        showToast(`Removed ${target.name} from your bag`, 'info');
        return;
      }

      const product = products.find((p) => p.id === target.productId);
      if (delta > 0 && product && newQty > product.stock) {
        showToast(`Only ${product.stock} unit(s) of ${target.name} available`, 'info');
        return;
      }

      const nextCart = prev.map((item, idx) =>
        idx === index ? { ...item, qty: newQty } : item
      );
      cartRef.current = nextCart;
      setCart(nextCart);
      syncCartToServer(nextCart);
    },
    [products, showToast, syncCartToServer]
  );

  const removeCartItem = useCallback(
    (index: number) => {
      const prev = cartRef.current;
      const target = prev[index];
      const nextCart = prev.filter((_, idx) => idx !== index);
      cartRef.current = nextCart;
      setCart(nextCart);
      syncCartToServer(nextCart);
      if (target) {
        showToast(`Removed ${target.name} from your bag`, 'info');
      }
    },
    [showToast, syncCartToServer]
  );

  const clearCart = useCallback(() => {
    cartRef.current = [];
    setCart([]);
    syncCartToServer([]);
    showToast('Shopping bag cleared', 'info');
  }, [showToast, syncCartToServer]);

  const toggleWishlist = useCallback(
    (id: number) => {
      setWishlist((prev) => {
        const exists = prev.includes(id);
        const next = exists ? prev.filter((item) => item !== id) : [...prev, id];
        const prod = products.find((p) => p.id === id);
        showToast(
          exists
            ? `Removed ${prod?.name ?? 'piece'} from wishlist`
            : `Saved ${prod?.name ?? 'piece'} to wishlist`,
          exists ? 'info' : 'success'
        );

        if (getInMemoryCustomerToken()) {
          void customerAuthFetch('/api/account/wishlist', {
            method: 'PUT',
            body: JSON.stringify({ wishlist: next }),
          }).catch(() => undefined);
        }
        return next;
      });
    },
    [products, showToast]
  );

  const initializeCheckout = useCallback(
    async (payload: {
      customerName: string;
      customerEmail: string;
      customerPhone: string;
      deliveryLocation: string;
      deliveryAddress: string;
      deliveryNotes: string;
    }) => {
      const bodyStr = JSON.stringify({
        ...payload,
        cartItems: cart,
      });

      const res = getInMemoryCustomerToken()
        ? await customerAuthFetch('/api/checkout/initialize', { method: 'POST', body: bodyStr })
        : await fetch('/api/checkout/initialize', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: bodyStr,
          });

      const data = (await res.json()) as {
        order?: Order;
        payment?: PaymentRecord;
        mode?: 'live' | 'preview';
        authorizationUrl?: string | null;
        accessCode?: string | null;
        error?: string;
      };

      if (!res.ok || !data.order || !data.payment) {
        throw new Error(data.error || 'Could not initialize Paystack checkout.');
      }

      return {
        order: data.order,
        payment: data.payment,
        mode: data.mode ?? 'preview',
        authorizationUrl: data.authorizationUrl ?? null,
        accessCode: data.accessCode ?? null,
      };
    },
    [cart]
  );

  const verifyCheckoutReference = useCallback(
    async (reference: string) => {
      const res = await fetch('/api/checkout/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reference }),
      });
      const data = (await res.json()) as {
        verified?: boolean;
        order?: Order;
        payment?: PaymentRecord;
        error?: string;
      };

      if (!res.ok || !data.verified || !data.order || !data.payment) {
        throw new Error(data.error || 'Payment verification failed.');
      }

      setOrders((prev) => [data.order!, ...prev.filter((o) => o.id !== data.order!.id)]);
      setPayments((prev) => [
        data.payment!,
        ...prev.filter((p) => p.reference !== data.payment!.reference),
      ]);
      cartRef.current = [];
      setCart([]);
      syncCartToServer([]);
      void refreshProducts();
      showToast(`Paystack payment confirmed (${data.order.id})`, 'success');

      return {
        verified: true,
        order: data.order,
        payment: data.payment,
      };
    },
    [refreshProducts, showToast, syncCartToServer]
  );

  const updateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus) => {
      if (!adminToken) return;
      try {
        const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${adminToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ status }),
        });
        const data = (await res.json()) as {
          orders?: Order[];
          smsLogs?: SmsNotificationLog[];
          error?: string;
        };
        if (!res.ok) {
          showToast(data.error || 'Failed to update order status', 'error');
          return;
        }
        if (Array.isArray(data.orders)) setOrders(data.orders);
        if (Array.isArray(data.smsLogs)) setSmsLogs(data.smsLogs);
        showToast(`Order ${orderId} updated to ${status} · Arkesel SMS queued`, 'success');
      } catch {
        showToast('Network error updating order status', 'error');
      }
    },
    [adminToken, showToast]
  );

  const updatePaymentStatus = useCallback(
    async (reference: string, status: PaymentRecord['status']) => {
      if (!adminToken) return;
      try {
        const res = await fetch(`/api/admin/payments/${encodeURIComponent(reference)}/status`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${adminToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ status }),
        });
        const data = (await res.json()) as {
          payments?: PaymentRecord[];
          orders?: Order[];
          error?: string;
        };
        if (!res.ok) {
          showToast(data.error || 'Failed to update payment status', 'error');
          return;
        }
        if (Array.isArray(data.payments)) setPayments(data.payments);
        if (Array.isArray(data.orders)) setOrders(data.orders);
        showToast(`Paystack transaction ${reference} marked ${status}`, 'success');
      } catch {
        showToast('Network error updating transaction', 'error');
      }
    },
    [adminToken, showToast]
  );

  const sendAdminSms = useCallback(
    async (payload: { recipientPhone: string; message: string; orderCode?: string }) => {
      if (!adminToken) return false;
      try {
        const res = await fetch('/api/admin/notifications/sms', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${adminToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          status?: string;
          smsLogs?: SmsNotificationLog[];
          error?: string;
        };
        if (Array.isArray(data.smsLogs)) setSmsLogs(data.smsLogs);
        if (!res.ok || !data.ok) {
          showToast(data.error || 'Arkesel SMS failed', 'error');
          return false;
        }
        showToast(
          data.status === 'sent'
            ? 'SMS sent via Arkesel'
            : 'SMS logged (add ARKESEL_API_KEY for live delivery)',
          data.status === 'sent' ? 'success' : 'info'
        );
        return true;
      } catch {
        showToast('Network error sending SMS', 'error');
        return false;
      }
    },
    [adminToken, showToast]
  );

  const addDeliveryLocation = useCallback(
    async (payload: {
      name: string;
      region?: string;
      fee: number;
      estimatedTime?: string;
      active?: boolean;
    }): Promise<boolean> => {
      if (!adminToken) return false;
      try {
        const res = await fetch('/api/admin/delivery-locations', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${adminToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as {
          deliveryLocations?: DeliveryLocation[];
          error?: string;
        };
        if (!res.ok) {
          showToast(data.error || 'Could not save delivery location', 'error');
          return false;
        }
        if (Array.isArray(data.deliveryLocations)) {
          setDeliveryLocations(data.deliveryLocations);
        }
        showToast(`Added delivery location: ${payload.name}`, 'success');
        return true;
      } catch {
        showToast('Network error adding delivery location', 'error');
        return false;
      }
    },
    [adminToken, showToast]
  );

  const updateDeliveryLocation = useCallback(
    async (
      id: number,
      payload: {
        name?: string;
        region?: string;
        fee?: number;
        estimatedTime?: string;
        active?: boolean;
      }
    ): Promise<boolean> => {
      if (!adminToken) return false;
      try {
        const res = await fetch(`/api/admin/delivery-locations/${id}`, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${adminToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as {
          deliveryLocations?: DeliveryLocation[];
          error?: string;
        };
        if (!res.ok) {
          showToast(data.error || 'Could not update delivery location', 'error');
          return false;
        }
        if (Array.isArray(data.deliveryLocations)) {
          setDeliveryLocations(data.deliveryLocations);
        }
        showToast('Delivery location updated', 'success');
        return true;
      } catch {
        showToast('Network error updating delivery location', 'error');
        return false;
      }
    },
    [adminToken, showToast]
  );

  const deleteDeliveryLocation = useCallback(
    async (id: number): Promise<boolean> => {
      if (!adminToken) return false;
      const target = deliveryLocations.find((loc) => loc.id === id);
      try {
        const res = await fetch(`/api/admin/delivery-locations/${id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        const data = (await res.json()) as {
          deliveryLocations?: DeliveryLocation[];
          error?: string;
        };
        if (!res.ok) {
          showToast(data.error || 'Could not remove delivery location', 'error');
          return false;
        }
        if (Array.isArray(data.deliveryLocations)) {
          setDeliveryLocations(data.deliveryLocations);
        }
        showToast(`Removed ${target?.name ?? 'delivery location'}`, 'info');
        return true;
      } catch {
        showToast('Network error removing delivery location', 'error');
        return false;
      }
    },
    [adminToken, deliveryLocations, showToast]
  );

  const toggleShowroomFeatured = useCallback(
    async (productId: number) => {
      if (!adminToken) return;
      try {
        const res = await fetch(`/api/admin/showroom/${productId}/toggle`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        const data = (await res.json()) as { products?: Product[]; error?: string };
        if (!res.ok) {
          showToast(data.error || 'Could not update 3D showroom', 'error');
          return;
        }
        if (Array.isArray(data.products)) setProducts(data.products);
        showToast('Updated 3D Drip Salon lineup', 'success');
      } catch {
        showToast('Network error updating 3D showroom', 'error');
      }
    },
    [adminToken, showToast]
  );

  const moveShowroomOrder = useCallback(
    async (productId: number, direction: -1 | 1) => {
      if (!adminToken) return;
      try {
        const res = await fetch('/api/admin/showroom/reorder', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${adminToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ productId, direction }),
        });
        const data = (await res.json()) as { products?: Product[]; error?: string };
        if (!res.ok) {
          showToast(data.error || 'Could not reorder showroom', 'error');
          return;
        }
        if (Array.isArray(data.products)) {
          setProducts(data.products);
          showToast('Updated 3D Showroom display order', 'success');
        }
      } catch {
        showToast('Could not reorder showroom', 'error');
      }
    },
    [adminToken, showToast]
  );

  const addAdminProduct = useCallback(
    async (payload: {
      name: string;
      sku?: string;
      category: Category;
      price: number;
      originalPrice?: number | null;
      stock?: number;
      tag?: string;
      desc?: string;
      fullDesc?: string;
      craftsmanship?: string;
      image?: string;
      gallery?: string[];
      sizes?: string[];
      colors?: { name: string; hex: string }[];
      isNew?: boolean;
      featured?: boolean;
      showroom?: boolean;
    }): Promise<Product | null> => {
      if (!adminToken) return null;
      try {
        const res = await fetch('/api/admin/products', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${adminToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as {
          product?: Product;
          products?: Product[];
          error?: string;
        };
        if (!res.ok) {
          showToast(data.error || 'Could not save product', 'error');
          return null;
        }
        if (Array.isArray(data.products)) setProducts(data.products);
        showToast(`Published ${payload.name} to catalogue & 3D Salon`, 'success');
        return data.product ?? null;
      } catch {
        showToast('Network error publishing product', 'error');
        return null;
      }
    },
    [adminToken, showToast]
  );

  const updateAdminProduct = useCallback(
    async (
      productId: number,
      updates: {
        name: string;
        sku?: string;
        category: Category;
        price: number;
        originalPrice?: number | null;
        stock: number;
        tag: string;
        desc: string;
        fullDesc?: string;
        craftsmanship?: string;
        image?: string;
        gallery?: string[];
        sizes?: string[];
        colors?: { name: string; hex: string }[];
        isNew?: boolean;
        featured?: boolean;
        showroom?: boolean;
      }
    ) => {
      if (!adminToken) return;
      try {
        const res = await fetch(`/api/admin/products/${productId}`, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${adminToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(updates),
        });
        const data = (await res.json()) as { products?: Product[]; error?: string };
        if (!res.ok) {
          showToast(data.error || 'Failed to update piece', 'error');
          return;
        }
        if (Array.isArray(data.products)) setProducts(data.products);
        showToast(`Updated ${updates.name}`, 'success');
      } catch {
        showToast('Network error updating piece', 'error');
      }
    },
    [adminToken, showToast]
  );

  const deleteAdminProduct = useCallback(
    async (productId: number) => {
      if (!adminToken) return;
      const target = products.find((p) => p.id === productId);
      try {
        const res = await fetch(`/api/admin/products/${productId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        const data = (await res.json()) as { products?: Product[]; error?: string };
        if (!res.ok) {
          showToast(data.error || 'Could not remove piece', 'error');
          return;
        }
        if (Array.isArray(data.products)) setProducts(data.products);
        setWishlist((prev) => prev.filter((id) => id !== productId));
        setCart((prev) => prev.filter((item) => item.productId !== productId));
        showToast(`Removed ${target?.name ?? 'piece'} from catalogue`, 'info');
      } catch {
        showToast('Network error removing piece', 'error');
      }
    },
    [adminToken, products, showToast]
  );

  const updateAdminStock = useCallback(
    async (productId: number, delta: number) => {
      if (!adminToken) return;
      const target = products.find((p) => p.id === productId);
      try {
        const res = await fetch(`/api/admin/products/${productId}/stock`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${adminToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ delta }),
        });
        const data = (await res.json()) as { products?: Product[]; error?: string };
        if (!res.ok) {
          showToast(data.error || 'Could not update stock', 'error');
          return;
        }
        if (Array.isArray(data.products)) {
          setProducts(data.products);
        }
        showToast(`Updated stock for ${target?.name ?? 'piece'}`, 'success');
      } catch {
        showToast('Could not update stock', 'error');
      }
    },
    [adminToken, products, showToast]
  );

  const updateProfile = useCallback(
    async (next: CustomerProfile) => {
      setProfile(next);
      if (getInMemoryCustomerToken()) {
        try {
          const res = await customerAuthFetch('/api/account/profile', {
            method: 'PUT',
            body: JSON.stringify({
              name: next.name,
              phone: next.phone,
              address: next.address,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as { profile?: CustomerProfile };
            if (data.profile) setProfile(data.profile);
          }
        } catch {
          showToast('Saved locally; sign in again to sync profile', 'info');
          return;
        }
      }
      showToast('Client delivery profile saved', 'success');
    },
    [showToast]
  );

  return (
    <AtelierContext.Provider
      value={{
        view,
        navigate,
        products,
        productsLoading,
        deliveryLocations,
        deliveryLocationsLoading,
        adminLoading,
        refreshDeliveryLocations,
        catalogueDept,
        setCatalogueDept,
        openCatalogueWithDept,
        searchQuery,
        setSearchQuery,
        selectedProductId,
        openProductDetails,
        quickViewProductId,
        openQuickView,
        closeQuickView,
        cart,
        cartOpen,
        openCartDrawer,
        closeCartDrawer,
        addToCart,
        updateCartQty,
        removeCartItem,
        clearCart,
        wishlist,
        toggleWishlist,
        recentlyViewed,
        orders,
        payments,
        smsLogs,
        gatewayConfig,
        pendingCheckoutRef,
        clearPendingCheckoutRef,
        initializeCheckout,
        verifyCheckoutReference,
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
        profile,
        updateProfile,
        authUser,
        authReady,
        registerCustomer,
        loginCustomer,
        signOutCustomer,
        toasts,
        showToast,
        dismissToast,
        adminToken,
        setAdminToken,
        logoutAdmin,
      }}
    >
      {children}
    </AtelierContext.Provider>
  );
};

export function useAtelier() {
  const ctx = useContext(AtelierContext);
  if (!ctx) throw new Error('useAtelier must be used inside AtelierProvider');
  return ctx;
}
