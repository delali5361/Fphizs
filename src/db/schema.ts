import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface ProductColorRow {
  name: string;
  hex: string;
}

export interface DressPaletteRow {
  primaryHex: string;
  accentHex: string;
  silhouette: 'gown' | 'midi' | 'blazer' | 'cocktail' | 'column';
}

export interface OrderItemSnapshot {
  productId: number;
  name: string;
  variant: string;
  price: number;
  qty: number;
  image: string;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  name: text('name').notNull().default('Private Client'),
  passwordSalt: text('password_salt'),
  passwordHash: text('password_hash'),
  phone: text('phone').notNull().default(''),
  address: text('address').notNull().default(''),
  tier: text('tier').notNull().default('Private Client'),
  wishlistIds: jsonb('wishlist_ids').$type<number[]>().notNull().default([]),
  cart: jsonb('cart').$type<OrderItemSnapshot[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  sku: text('sku').notNull().unique(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  price: integer('price').notNull(),
  originalPrice: integer('original_price'),
  image: text('image').notNull(),
  gallery: jsonb('gallery').$type<string[]>().notNull().default([]),
  tag: text('tag').notNull().default('New Arrival'),
  rating: doublePrecision('rating').notNull().default(5.0),
  reviews: integer('reviews').notNull().default(1),
  stock: integer('stock').notNull().default(6),
  inStock: boolean('in_stock').notNull().default(true),
  isNew: boolean('is_new').notNull().default(true),
  featured: boolean('featured').notNull().default(true),
  showroom: boolean('showroom').notNull().default(false),
  showroomOrder: integer('showroom_order'),
  popularity: integer('popularity').notNull().default(85),
  desc: text('desc').notNull().default(''),
  fullDesc: text('full_desc').notNull().default(''),
  craftsmanship: text('craftsmanship').notNull().default(''),
  colors: jsonb('colors').$type<ProductColorRow[]>().notNull().default([]),
  sizes: jsonb('sizes').$type<string[]>().notNull().default([]),
  dressPalette: jsonb('dress_palette').$type<DressPaletteRow>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const deliveryLocations = pgTable('delivery_locations', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  region: text('region').notNull().default(''),
  fee: integer('fee').notNull().default(0),
  estimatedTime: text('estimated_time').notNull().default('24 – 48 Hours'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  orderCode: text('order_code').notNull().unique(),
  userId: integer('user_id').references(() => users.id),
  placedAt: text('placed_at').notNull(),
  customerName: text('customer_name').notNull(),
  customerEmail: text('customer_email').notNull(),
  customerPhone: text('customer_phone').notNull().default(''),
  deliveryAddress: text('delivery_address').notNull(),
  deliveryLocationId: integer('delivery_location_id').references(() => deliveryLocations.id, {
    onDelete: 'set null',
  }),
  deliveryLocationName: text('delivery_location_name').notNull().default(''),
  deliveryFee: integer('delivery_fee').notNull().default(0),
  deliveryNotes: text('delivery_notes').notNull().default(''),
  paymentChannel: text('payment_channel').notNull(),
  paymentRef: text('payment_ref').notNull().unique(),
  itemsSummary: text('items_summary').notNull(),
  items: jsonb('items').$type<OrderItemSnapshot[]>().notNull().default([]),
  total: integer('total').notNull(),
  status: text('status').notNull().default('Pending'),
  estimatedArrival: text('estimated_arrival').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  reference: text('reference').notNull().unique(),
  orderCode: text('order_code').notNull(),
  channel: text('channel').notNull(),
  amount: integer('amount').notNull(),
  status: text('status').notNull().default('Pending Webhook'),
  gatewayResponse: text('gateway_response').notNull().default('initialized'),
  timestamp: text('timestamp').notNull(),
  verifiedAt: timestamp('verified_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const smsNotifications = pgTable('sms_notifications', {
  id: serial('id').primaryKey(),
  orderCode: text('order_code'),
  recipientPhone: text('recipient_phone').notNull(),
  eventType: text('event_type').notNull(),
  message: text('message').notNull(),
  provider: text('provider').notNull().default('Arkesel'),
  status: text('status').notNull().default('sent'),
  providerReference: text('provider_reference'),
  errorDetail: text('error_detail'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const adminCredentials = pgTable('admin_credentials', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  saltHex: text('salt_hex').notNull(),
  hashHex: text('hash_hex').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  orders: many(orders),
}));

export const ordersRelations = relations(orders, ({ one }) => ({
  customer: one(users, {
    fields: [orders.userId],
    references: [users.id],
  }),
}));
