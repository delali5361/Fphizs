export type Category = 'Apparel' | 'Dresses' | 'Shoes' | 'Watches' | 'Bags' | 'Accessories';

export type AppView =
  | 'home'
  | 'catalogue'
  | 'product'
  | 'checkout'
  | 'account'
  | 'admin';

export interface ProductReview {
  id: string;
  author: string;
  size: string;
  rating: number;
  date: string;
  title: string;
  comment: string;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  category: Category;
  price: number;
  originalPrice: number | null;
  image: string;
  gallery?: string[];
  tag: string;
  rating: number;
  reviews: number;
  stock: number;
  inStock: boolean;
  isNew: boolean;
  featured: boolean;
  showroom: boolean;
  showroomOrder?: number;
  popularity: number;
  desc: string;
  fullDesc: string;
  craftsmanship: string;
  colors: { name: string; hex: string }[];
  sizes: string[];
  dressPalette: {
    primaryHex: string;
    accentHex: string;
    silhouette: 'gown' | 'midi' | 'blazer' | 'cocktail' | 'column';
  };
}

export interface CartItem {
  productId: number;
  name: string;
  variant: string;
  price: number;
  qty: number;
  image: string;
}

export type OrderStatus = 'Pending' | 'Processing' | 'Shipped' | 'Delivered';

export interface DeliveryLocation {
  id: number;
  name: string;
  region: string;
  fee: number;
  estimatedTime: string;
  active: boolean;
}

export type ToastType = 'success' | 'error' | 'info';

export interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}

export interface Order {
  id: string;
  placedAt: string;
  customerName: string;
  customerEmail: string;
  deliveryAddress: string;
  deliveryLocationName?: string;
  deliveryFee?: number;
  paymentChannel: string;
  paymentRef: string;
  itemsSummary: string;
  total: number;
  status: OrderStatus;
  estimatedArrival: string;
}

export interface PaymentRecord {
  reference: string;
  orderId: string;
  channel: string;
  amount: number;
  status: 'Verified' | 'Pending Webhook' | 'Refunded';
  timestamp: string;
}

export interface CustomerProfile {
  name: string;
  email: string;
  phone: string;
  address: string;
  tier: string;
}

export interface SmsNotificationLog {
  id: number;
  orderCode: string | null;
  recipientPhone: string;
  eventType: string;
  message: string;
  provider: string;
  status: string;
  providerReference: string | null;
  errorDetail: string | null;
  createdAt: string;
}

export interface GatewayConfigSummary {
  paystackConfigured: boolean;
  paystackPublicKeyMasked: string;
  arkeselConfigured: boolean;
  arkeselSenderId: string;
  webhookPath: string;
}

