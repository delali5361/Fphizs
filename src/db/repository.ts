import crypto from 'node:crypto';
import { asc, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminCredentials,
  deliveryLocations,
  orders,
  payments,
  products,
  smsNotifications,
  users,
  type OrderItemSnapshot,
} from './schema.ts';
import { matchDeliveryLocation } from '../lib/deliveryMatch.ts';
import type {
  CartItem,
  Category,
  DeliveryLocation,
  Order,
  OrderStatus,
  PaymentRecord,
  Product,
} from '../types/atelier.ts';

function mapProductRow(row: typeof products.$inferSelect): Product {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    category: row.category as Category,
    price: row.price,
    originalPrice: row.originalPrice ?? null,
    image: row.image,
    gallery: row.gallery,
    tag: row.tag,
    rating: row.rating,
    reviews: row.reviews,
    stock: row.stock,
    inStock: row.inStock,
    isNew: row.isNew,
    featured: row.featured,
    showroom: row.showroom,
    showroomOrder: row.showroomOrder ?? undefined,
    popularity: row.popularity,
    desc: row.desc,
    fullDesc: row.fullDesc,
    craftsmanship: row.craftsmanship,
    colors: row.colors,
    sizes: row.sizes,
    dressPalette: row.dressPalette,
  };
}

function mapOrderRow(row: typeof orders.$inferSelect): Order {
  return {
    id: row.orderCode,
    placedAt: row.placedAt,
    customerName: row.customerName,
    customerEmail: row.customerEmail,
    deliveryAddress: row.deliveryAddress,
    deliveryLocationName: row.deliveryLocationName || undefined,
    deliveryFee: row.deliveryFee,
    paymentChannel: row.paymentChannel,
    paymentRef: row.paymentRef,
    itemsSummary: row.itemsSummary,
    total: row.total,
    status: row.status as OrderStatus,
    estimatedArrival: row.estimatedArrival,
  };
}

function mapDeliveryLocationRow(
  row: typeof deliveryLocations.$inferSelect
): DeliveryLocation {
  return {
    id: row.id,
    name: row.name,
    region: row.region,
    fee: row.fee,
    estimatedTime: row.estimatedTime,
    active: row.active,
  };
}

function mapPaymentRow(row: typeof payments.$inferSelect): PaymentRecord {
  return {
    reference: row.reference,
    orderId: row.orderCode,
    channel: row.channel,
    amount: row.amount,
    status: row.status as PaymentRecord['status'],
    timestamp: row.timestamp,
  };
}

export async function listProducts(): Promise<Product[]> {
  try {
    const rows = await db.select().from(products).orderBy(desc(products.id));
    return rows.map(mapProductRow);
  } catch (error) {
    console.error('Failed to list products:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function createAdminProductRecord(payload: {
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
}): Promise<Product> {
  try {
    const allExisting = await db.select().from(products).orderBy(desc(products.id));

    const stockVal = Math.max(0, payload.stock ?? 6);
    const includeInShowroom = payload.showroom ?? true;
    const uploadedGallery =
      payload.gallery && payload.gallery.length > 0
        ? payload.gallery
        : payload.image
        ? [payload.image]
        : [];
    const coverImage = payload.image || uploadedGallery[0] || '';
    const primaryColorHex = payload.colors?.[0]?.hex || '#046A38';

    const created = await db.transaction(async (tx) => {
      if (includeInShowroom) {
        for (const row of allExisting) {
          if (!row.showroom) continue;
          await tx
            .update(products)
            .set({
              showroomOrder: (row.showroomOrder ?? 1) + 1,
              updatedAt: new Date(),
            })
            .where(eq(products.id, row.id));
        }
      }

      const uniqueSku =
        payload.sku?.trim() ||
        `FD-${payload.category.slice(0, 2).toUpperCase()}-${Date.now().toString().slice(-5)}`;

      const [inserted] = await tx
        .insert(products)
        .values({
          sku: uniqueSku,
          name: payload.name.trim(),
          category: payload.category,
          price: Math.max(100, Math.round(payload.price)),
          originalPrice: payload.originalPrice ?? null,
          image: coverImage,
          gallery: uploadedGallery,
          tag: payload.tag?.trim() || 'New Arrival',
          rating: 0,
          reviews: 0,
          stock: stockVal,
          inStock: stockVal > 0,
          isNew: payload.isNew ?? true,
          featured: payload.featured ?? true,
          showroom: includeInShowroom,
          showroomOrder: includeInShowroom ? 1 : null,
          popularity: 0,
          desc: payload.desc?.trim() || '',
          fullDesc: payload.fullDesc?.trim() || payload.desc?.trim() || '',
          craftsmanship: payload.craftsmanship?.trim() || '',
          colors:
            payload.colors && payload.colors.length > 0
              ? payload.colors
              : [{ name: 'Emerald Green', hex: '#046A38' }],
          sizes:
            payload.sizes && payload.sizes.length > 0
              ? payload.sizes
              : ['M'],
          dressPalette: {
            primaryHex: primaryColorHex,
            accentHex: '#C5A059',
            silhouette: 'column',
          },
        })
        .returning();

      return inserted;
    });

    return mapProductRow(created);
  } catch (error) {
    console.error('Failed to create product:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function updateAdminProductRecord(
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
): Promise<Product | null> {
  try {
    const existingRows = await db.select().from(products);
    const targetPrev = existingRows.find((p) => p.id === productId);
    if (!targetPrev) return null;

    const becomingShowroom = Boolean(updates.showroom && !targetPrev.showroom);
    const hasUploadedPhoto = Boolean(
      updates.image?.startsWith('data:') || updates.gallery?.some((img) => img.startsWith('data:'))
    );
    const isUploaded = (img: string, gallery: string[], sku: string) =>
      img.startsWith('data:') ||
      gallery.some((g) => g.startsWith('data:')) ||
      sku.startsWith('FD-');

    const hadCustomShowroom = existingRows.some(
      (p) => p.id !== productId && p.showroom && isUploaded(p.image, p.gallery, p.sku)
    );
    const shouldClearStockShowroom =
      (becomingShowroom || (updates.showroom && hasUploadedPhoto)) && !hadCustomShowroom;

    const updated = await db.transaction(async (tx) => {
      for (const row of existingRows) {
        if (row.id === productId || !row.showroom) continue;
        if (shouldClearStockShowroom && !isUploaded(row.image, row.gallery, row.sku)) {
          await tx
            .update(products)
            .set({ showroom: false, showroomOrder: null, updatedAt: new Date() })
            .where(eq(products.id, row.id));
        } else if (becomingShowroom) {
          await tx
            .update(products)
            .set({ showroomOrder: (row.showroomOrder ?? 1) + 1, updatedAt: new Date() })
            .where(eq(products.id, row.id));
        }
      }

      const nextGallery =
        updates.gallery && updates.gallery.length > 0 ? updates.gallery : targetPrev.gallery;
      const nextImage = updates.image || nextGallery[0] || targetPrev.image;
      const nextShowroom = updates.showroom ?? targetPrev.showroom;
      const nextStock = Math.max(0, Math.round(updates.stock));

      const [row] = await tx
        .update(products)
        .set({
          name: updates.name.trim() || targetPrev.name,
          sku: updates.sku?.trim() || targetPrev.sku,
          category: updates.category,
          price: Math.max(100, Math.round(updates.price)),
          originalPrice:
            updates.originalPrice !== undefined ? updates.originalPrice : targetPrev.originalPrice,
          stock: nextStock,
          inStock: nextStock > 0,
          tag: updates.tag.trim() || targetPrev.tag,
          desc: updates.desc.trim() || targetPrev.desc,
          fullDesc: updates.fullDesc?.trim() || updates.desc.trim() || targetPrev.fullDesc,
          craftsmanship: updates.craftsmanship?.trim() || targetPrev.craftsmanship,
          image: nextImage,
          gallery: nextGallery,
          sizes: updates.sizes && updates.sizes.length > 0 ? updates.sizes : targetPrev.sizes,
          colors: updates.colors && updates.colors.length > 0 ? updates.colors : targetPrev.colors,
          isNew: updates.isNew ?? targetPrev.isNew,
          featured: updates.featured ?? targetPrev.featured,
          showroom: nextShowroom,
          showroomOrder: nextShowroom
            ? becomingShowroom
              ? 1
              : targetPrev.showroomOrder ?? 1
            : null,
          dressPalette: {
            ...targetPrev.dressPalette,
            primaryHex: updates.colors?.[0]?.hex || targetPrev.dressPalette.primaryHex,
          },
          updatedAt: new Date(),
        })
        .where(eq(products.id, productId))
        .returning();

      return row;
    });

    return updated ? mapProductRow(updated) : null;
  } catch (error) {
    console.error('Failed to update product:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function deleteAdminProductRecord(productId: number): Promise<boolean> {
  try {
    const deleted = await db.delete(products).where(eq(products.id, productId)).returning({ id: products.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Failed to delete product:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function adjustAdminProductStock(productId: number, delta: number): Promise<Product | null> {
  try {
    const [existing] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
    if (!existing) return null;
    const nextStock = Math.max(0, existing.stock + Math.trunc(delta));
    const [updated] = await db
      .update(products)
      .set({ stock: nextStock, inStock: nextStock > 0, updatedAt: new Date() })
      .where(eq(products.id, productId))
      .returning();
    return updated ? mapProductRow(updated) : null;
  } catch (error) {
    console.error('Failed to adjust product stock:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function toggleProductShowroom(productId: number): Promise<Product | null> {
  try {
    const [existing] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
    if (!existing) return null;
    const nextShowroom = !existing.showroom;
    const [updated] = await db
      .update(products)
      .set({
        showroom: nextShowroom,
        showroomOrder: nextShowroom ? existing.showroomOrder ?? 99 : null,
        updatedAt: new Date(),
      })
      .where(eq(products.id, productId))
      .returning();
    return updated ? mapProductRow(updated) : null;
  } catch (error) {
    console.error('Failed to toggle showroom flag:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function reorderProductShowroom(productId: number, direction: -1 | 1): Promise<Product[]> {
  try {
    const featured = await db
      .select()
      .from(products)
      .where(eq(products.showroom, true))
      .orderBy(asc(products.showroomOrder), desc(products.id));

    const idx = featured.findIndex((p) => p.id === productId);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= featured.length) {
      return listProducts();
    }

    const reordered = [...featured];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);

    await db.transaction(async (tx) => {
      for (let i = 0; i < reordered.length; i += 1) {
        await tx
          .update(products)
          .set({ showroomOrder: i + 1, updatedAt: new Date() })
          .where(eq(products.id, reordered[i].id));
      }
    });

    return listProducts();
  } catch (error) {
    console.error('Failed to reorder showroom products:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function getOrCreateCustomerUser(
  uid: string,
  email: string,
  displayName?: string
) {
  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing[0]) {
      if (email && existing[0].email !== email) {
        const [updated] = await db
          .update(users)
          .set({ email, updatedAt: new Date() })
          .where(eq(users.uid, uid))
          .returning();
        return updated;
      }
      return existing[0];
    }

    const [created] = await db
      .insert(users)
      .values({
        uid,
        email,
        name: displayName?.trim() || 'Private Client',
        phone: '',
        address: '',
        tier: 'Private Client',
        wishlistIds: [],
        cart: [],
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, updatedAt: new Date() },
      })
      .returning();

    return created;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getCustomerUserByUid(uid: string) {
  try {
    const [row] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return row ?? null;
  } catch (error) {
    console.error('Failed to look up customer by UID:', error);
    return null;
  }
}

export async function getCustomerUserByEmail(email: string) {
  try {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return null;
    const [row] = await db
      .select()
      .from(users)
      .where(eq(sql`lower(${users.email})`, cleanEmail))
      .limit(1);
    return row ?? null;
  } catch (error) {
    console.error('Failed to look up customer by email:', error);
    return null;
  }
}

export async function registerCustomerUser(params: {
  name: string;
  email: string;
  passwordSalt: string;
  passwordHash: string;
}) {
  try {
    const cleanEmail = params.email.trim().toLowerCase();
    const cleanName = params.name.trim();
    const existing = await getCustomerUserByEmail(cleanEmail);

    if (existing) {
      if (existing.passwordHash) {
        throw new Error('An account with this email already exists. Please sign in.');
      }
      const [updated] = await db
        .update(users)
        .set({
          name: cleanName,
          email: cleanEmail,
          passwordSalt: params.passwordSalt,
          passwordHash: params.passwordHash,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing.id))
        .returning();
      return updated;
    }

    const uid = `usr_${crypto.randomUUID()}`;
    const [created] = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        name: cleanName,
        passwordSalt: params.passwordSalt,
        passwordHash: params.passwordHash,
        phone: '',
        address: '',
        tier: 'Private Client',
        wishlistIds: [],
        cart: [],
      })
      .returning();

    return created;
  } catch (error) {
    console.error('Customer registration failed:', error);
    if (error instanceof Error && error.message.includes('already exists')) {
      throw error;
    }
    throw new Error('Could not create customer account right now.', { cause: error });
  }
}

export async function updateCustomerUserProfile(
  uid: string,
  email: string,
  payload: { name: string; phone: string; address: string }
) {
  try {
    await getOrCreateCustomerUser(uid, email, payload.name);
    const [updated] = await db
      .update(users)
      .set({
        name: payload.name.trim() || 'Private Client',
        phone: payload.phone.trim(),
        address: payload.address.trim(),
        updatedAt: new Date(),
      })
      .where(eq(users.uid, uid))
      .returning();
    return updated;
  } catch (error) {
    console.error('Failed to update user profile:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function updateCustomerUserWishlist(
  uid: string,
  email: string,
  wishlistIds: number[]
) {
  try {
    await getOrCreateCustomerUser(uid, email);
    const cleanIds = Array.from(
      new Set(wishlistIds.filter((id) => Number.isInteger(id) && id > 0))
    ).slice(0, 100);
    const [updated] = await db
      .update(users)
      .set({ wishlistIds: cleanIds, updatedAt: new Date() })
      .where(eq(users.uid, uid))
      .returning();
    return updated;
  } catch (error) {
    console.error('Failed to update wishlist:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function updateCustomerUserCart(
  uid: string,
  email: string,
  cartItems: CartItem[]
) {
  try {
    await getOrCreateCustomerUser(uid, email);
    const cleanedInput = (Array.isArray(cartItems) ? cartItems : []).slice(0, 50);

    let cleanCart: OrderItemSnapshot[] = [];
    if (cleanedInput.length > 0) {
      const productIds = Array.from(
        new Set(cleanedInput.map((item) => item.productId).filter((id) => Number.isInteger(id) && id > 0))
      );

      if (productIds.length > 0) {
        const dbProducts = await db
          .select()
          .from(products)
          .where(inArray(products.id, productIds));
        const prodMap = new Map(dbProducts.map((p) => [p.id, p]));

        const merged = new Map<string, OrderItemSnapshot>();
        for (const item of cleanedInput) {
          const prod = prodMap.get(item.productId);
          if (!prod) continue;
          const variant =
            typeof item.variant === 'string' && item.variant.trim()
              ? item.variant.trim().slice(0, 120)
              : prod.sizes[0] || 'Standard';
          const qty = Math.max(1, Math.min(20, Math.trunc(Number(item.qty) || 1)));
          const key = `${prod.id}::${variant}`;
          const prev = merged.get(key);
          if (prev) {
            prev.qty = Math.min(20, prev.qty + qty);
          } else {
            merged.set(key, {
              productId: prod.id,
              name: prod.name,
              variant,
              price: prod.price,
              qty,
              image: prod.image,
            });
          }
        }
        cleanCart = Array.from(merged.values());
      }
    }

    const [updated] = await db
      .update(users)
      .set({ cart: cleanCart, updatedAt: new Date() })
      .where(eq(users.uid, uid))
      .returning();
    return updated;
  } catch (error) {
    console.error('Failed to update user cart:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function listOrdersForCustomer(userId: number, email: string): Promise<Order[]> {
  try {
    const cleanEmail = email.trim().toLowerCase();
    const rows = await db
      .select()
      .from(orders)
      .where(
        cleanEmail
          ? or(eq(orders.userId, userId), eq(sql`lower(${orders.customerEmail})`, cleanEmail))
          : eq(orders.userId, userId)
      )
      .orderBy(desc(orders.id))
      .limit(50);
    return rows.map(mapOrderRow);
  } catch (error) {
    console.error('Failed to list customer orders:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listDeliveryLocations(onlyActive = false): Promise<DeliveryLocation[]> {
  try {
    const query = onlyActive
      ? db
          .select()
          .from(deliveryLocations)
          .where(eq(deliveryLocations.active, true))
          .orderBy(asc(deliveryLocations.name), asc(deliveryLocations.id))
      : db
          .select()
          .from(deliveryLocations)
          .orderBy(asc(deliveryLocations.name), asc(deliveryLocations.id));
    const rows = await query;
    return rows.map(mapDeliveryLocationRow);
  } catch (error) {
    console.error('Failed to list delivery locations:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function createDeliveryLocationRecord(payload: {
  name: string;
  region?: string;
  fee: number;
  estimatedTime?: string;
  active?: boolean;
}): Promise<DeliveryLocation> {
  try {
    const cleanName = payload.name.trim();
    const existing = await db
      .select()
      .from(deliveryLocations)
      .where(eq(sql`lower(${deliveryLocations.name})`, cleanName.toLowerCase()))
      .limit(1);
    if (existing[0]) {
      throw new Error('A delivery location with this name already exists.');
    }

    const [created] = await db
      .insert(deliveryLocations)
      .values({
        name: cleanName,
        region: payload.region?.trim() || '',
        fee: Math.max(0, Math.round(payload.fee)),
        estimatedTime: payload.estimatedTime?.trim() || '24 – 48 Hours',
        active: payload.active ?? true,
      })
      .returning();

    return mapDeliveryLocationRow(created);
  } catch (error) {
    console.error('Failed to create delivery location:', error);
    if (error instanceof Error && error.message.includes('already exists')) {
      throw error;
    }
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function updateDeliveryLocationRecord(
  id: number,
  payload: {
    name?: string;
    region?: string;
    fee?: number;
    estimatedTime?: string;
    active?: boolean;
  }
): Promise<DeliveryLocation | null> {
  try {
    const [existing] = await db
      .select()
      .from(deliveryLocations)
      .where(eq(deliveryLocations.id, id))
      .limit(1);
    if (!existing) return null;

    const nextName = payload.name?.trim() || existing.name;
    const [dup] = await db
      .select()
      .from(deliveryLocations)
      .where(eq(sql`lower(${deliveryLocations.name})`, nextName.toLowerCase()))
      .limit(1);
    if (dup && dup.id !== id) {
      throw new Error('Another delivery location already uses this name.');
    }

    const [updated] = await db
      .update(deliveryLocations)
      .set({
        name: nextName,
        region: payload.region !== undefined ? payload.region.trim() : existing.region,
        fee:
          payload.fee !== undefined && Number.isFinite(payload.fee)
            ? Math.max(0, Math.round(payload.fee))
            : existing.fee,
        estimatedTime:
          payload.estimatedTime !== undefined
            ? payload.estimatedTime.trim() || existing.estimatedTime
            : existing.estimatedTime,
        active: payload.active ?? existing.active,
        updatedAt: new Date(),
      })
      .where(eq(deliveryLocations.id, id))
      .returning();

    return updated ? mapDeliveryLocationRow(updated) : null;
  } catch (error) {
    console.error('Failed to update delivery location:', error);
    if (error instanceof Error && error.message.includes('already uses this name')) {
      throw error;
    }
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function deleteDeliveryLocationRecord(id: number): Promise<boolean> {
  try {
    const deleted = await db
      .delete(deliveryLocations)
      .where(eq(deliveryLocations.id, id))
      .returning({ id: deliveryLocations.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Failed to delete delivery location:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function createCheckoutOrderRecord(params: {
  userId?: number | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  deliveryLocation: string;
  deliveryNotes?: string;
  paymentChannel: string;
  cartItems: CartItem[];
}): Promise<{ order: Order; payment: PaymentRecord; computedTotal: number }> {
  try {
    if (!params.cartItems || params.cartItems.length === 0) {
      throw new Error('Cart is empty');
    }

    const typedLocation = params.deliveryLocation.trim();
    if (!typedLocation) {
      throw new Error('Please enter your delivery location.');
    }

    const activeLocations = await listDeliveryLocations(true);
    const locationMatch = matchDeliveryLocation(
      typedLocation,
      params.deliveryAddress,
      activeLocations
    );

    const productIds = Array.from(new Set(params.cartItems.map((i) => i.productId)));
    const dbProducts = await db
      .select()
      .from(products)
      .where(inArray(products.id, productIds));

    const prodMap = new Map(dbProducts.map((p) => [p.id, p]));
    let subtotal = 0;
    const verifiedItems: OrderItemSnapshot[] = [];

    for (const item of params.cartItems) {
      const dbProd = prodMap.get(item.productId);
      if (!dbProd) {
        throw new Error(`Selected product #${item.productId} is no longer available`);
      }
      const qty = Math.max(1, Math.min(20, Math.trunc(item.qty || 1)));
      if (!dbProd.inStock || dbProd.stock < qty) {
        throw new Error(
          dbProd.stock <= 0
            ? `${dbProd.name} is currently out of stock.`
            : `Only ${dbProd.stock} unit(s) of ${dbProd.name} remain in stock.`
        );
      }
      subtotal += dbProd.price * qty;
      verifiedItems.push({
        productId: dbProd.id,
        name: dbProd.name,
        variant: item.variant || dbProd.sizes[0] || 'Standard',
        price: dbProd.price,
        qty,
        image: dbProd.image,
      });
    }

    const delivery = Math.max(0, locationMatch.fee);
    const total = subtotal + delivery;

    const orderNum = Math.floor(1000 + Math.random() * 8999);
    const refRand = Math.floor(100000 + Math.random() * 899999);
    const orderCode = `FD-2026-${orderNum}`;
    const paymentRef = `PSK_FD_${refRand}`;

    const itemsSummary =
      verifiedItems.length === 1
        ? verifiedItems[0].name
        : `${verifiedItems[0].name} & ${verifiedItems.length - 1} More`;

    const placedAt = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });

    const fullAddress = `${typedLocation} — ${params.deliveryAddress.trim()}`;

    const result = await db.transaction(async (tx) => {
      const [insertedOrder] = await tx
        .insert(orders)
        .values({
          orderCode,
          userId: params.userId ?? null,
          placedAt,
          customerName: params.customerName.trim(),
          customerEmail: params.customerEmail.trim(),
          customerPhone: params.customerPhone.trim(),
          deliveryAddress: fullAddress,
          deliveryLocationId: locationMatch.matchedZone?.id ?? null,
          deliveryLocationName: typedLocation,
          deliveryFee: delivery,
          deliveryNotes: params.deliveryNotes?.trim() || '',
          paymentChannel: 'Paystack',
          paymentRef,
          itemsSummary,
          items: verifiedItems,
          total,
          status: 'Pending',
          estimatedArrival: locationMatch.estimatedTime || '24 – 48 Hours',
        })
        .returning();

      const [insertedPayment] = await tx
        .insert(payments)
        .values({
          reference: paymentRef,
          orderCode,
          channel: 'Paystack',
          amount: total,
          status: 'Pending Webhook',
          gatewayResponse: 'Awaiting Paystack confirmation',
          timestamp: 'Just now',
        })
        .returning();

      return { insertedOrder, insertedPayment };
    });

    return {
      order: mapOrderRow(result.insertedOrder),
      payment: mapPaymentRow(result.insertedPayment),
      computedTotal: total,
    };
  } catch (error) {
    console.error('Failed to create checkout order:', error);
    if (
      error instanceof Error &&
      (error.message === 'Cart is empty' ||
        error.message.includes('longer available') ||
        error.message.includes('in stock') ||
        error.message.includes('out of stock') ||
        error.message.includes('delivery location'))
    ) {
      throw error;
    }
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function confirmPaystackPaymentRecord(params: {
  reference: string;
  channel?: string;
  gatewayResponse: string;
}): Promise<{
  alreadyVerified: boolean;
  order: (Order & { customerPhone: string }) | null;
  payment: PaymentRecord | null;
}> {
  try {
    const [existingPay] = await db
      .select()
      .from(payments)
      .where(eq(payments.reference, params.reference))
      .limit(1);

    if (!existingPay) {
      return { alreadyVerified: false, order: null, payment: null };
    }

    if (existingPay.status === 'Verified') {
      const [existingOrd] = await db
        .select()
        .from(orders)
        .where(eq(orders.paymentRef, params.reference))
        .limit(1);
      return {
        alreadyVerified: true,
        order: existingOrd ? { ...mapOrderRow(existingOrd), customerPhone: existingOrd.customerPhone } : null,
        payment: mapPaymentRow(existingPay),
      };
    }

    const updated = await db.transaction(async (tx) => {
      const [updatedPay] = await tx
        .update(payments)
        .set({
          status: 'Verified',
          channel: params.channel || existingPay.channel,
          gatewayResponse: params.gatewayResponse,
          timestamp: 'Verified',
          verifiedAt: new Date(),
        })
        .where(eq(payments.reference, params.reference))
        .returning();

      const [existingOrder] = await tx
        .select()
        .from(orders)
        .where(eq(orders.paymentRef, params.reference))
        .limit(1);

      let updatedOrder = existingOrder;
      if (existingOrder) {
        const nextStatus = existingOrder.status === 'Pending' ? 'Processing' : existingOrder.status;
        const [ord] = await tx
          .update(orders)
          .set({ status: nextStatus, updatedAt: new Date() })
          .where(eq(orders.id, existingOrder.id))
          .returning();
        updatedOrder = ord;

        for (const item of existingOrder.items || []) {
          const [prod] = await tx
            .select()
            .from(products)
            .where(eq(products.id, item.productId))
            .limit(1);
          if (prod) {
            const nextStock = Math.max(0, prod.stock - Math.max(1, item.qty));
            await tx
              .update(products)
              .set({ stock: nextStock, inStock: nextStock > 0, updatedAt: new Date() })
              .where(eq(products.id, prod.id));
          }
        }

        if (existingOrder.userId) {
          await tx
            .update(users)
            .set({ cart: [], updatedAt: new Date() })
            .where(eq(users.id, existingOrder.userId));
        }
      }

      return { updatedPay, updatedOrder };
    });

    return {
      alreadyVerified: false,
      order: updated.updatedOrder
        ? {
            ...mapOrderRow(updated.updatedOrder),
            customerPhone: updated.updatedOrder.customerPhone,
          }
        : null,
      payment: updated.updatedPay ? mapPaymentRow(updated.updatedPay) : null,
    };
  } catch (error) {
    console.error('Failed to confirm payment record:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function listAllOrders(): Promise<Order[]> {
  try {
    const rows = await db.select().from(orders).orderBy(desc(orders.id)).limit(100);
    return rows.map(mapOrderRow);
  } catch (error) {
    console.error('Failed to list orders:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function updateOrderStatusRecord(
  orderCode: string,
  status: OrderStatus
): Promise<(Order & { customerPhone: string }) | null> {
  try {
    const [updated] = await db
      .update(orders)
      .set({ status, updatedAt: new Date() })
      .where(eq(orders.orderCode, orderCode))
      .returning();
    if (!updated) return null;
    return { ...mapOrderRow(updated), customerPhone: updated.customerPhone };
  } catch (error) {
    console.error('Failed to update order status:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function listAllPayments(): Promise<PaymentRecord[]> {
  try {
    const rows = await db.select().from(payments).orderBy(desc(payments.id)).limit(100);
    return rows.map(mapPaymentRow);
  } catch (error) {
    console.error('Failed to list payments:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function updatePaymentStatusRecord(
  reference: string,
  status: PaymentRecord['status']
): Promise<PaymentRecord | null> {
  try {
    if (status === 'Verified') {
      const confirmed = await confirmPaystackPaymentRecord({
        reference,
        gatewayResponse: 'Verified by Admin',
      });
      return confirmed.payment;
    }

    const [updated] = await db
      .update(payments)
      .set({
        status,
        gatewayResponse: status,
        timestamp: status === 'Refunded' ? 'Refunded' : 'Pending Webhook',
      })
      .where(eq(payments.reference, reference))
      .returning();
    return updated ? mapPaymentRow(updated) : null;
  } catch (error) {
    console.error('Failed to update payment status:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function recordSmsLog(entry: {
  orderCode?: string | null;
  recipientPhone: string;
  eventType: string;
  message: string;
  status: 'sent' | 'simulated' | 'failed';
  providerReference?: string | null;
  errorDetail?: string | null;
}) {
  try {
    const [row] = await db
      .insert(smsNotifications)
      .values({
        orderCode: entry.orderCode ?? null,
        recipientPhone: entry.recipientPhone,
        eventType: entry.eventType,
        message: entry.message,
        provider: 'Arkesel',
        status: entry.status,
        providerReference: entry.providerReference ?? null,
        errorDetail: entry.errorDetail ?? null,
      })
      .returning();
    return row;
  } catch (error) {
    console.error('Failed to write SMS notification log:', error);
    return null;
  }
}

export async function listSmsLogs(limitCount = 40) {
  try {
    return await db
      .select()
      .from(smsNotifications)
      .orderBy(desc(smsNotifications.id))
      .limit(limitCount);
  } catch (error) {
    console.error('Failed to list SMS logs:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getDbAdminCredential(): Promise<{
  saltHex: string;
  hashHex: string;
  createdAt: string;
} | null> {
  try {
    const [row] = await db
      .select()
      .from(adminCredentials)
      .where(eq(adminCredentials.key, 'primary'))
      .limit(1);
    if (!row) return null;
    return {
      saltHex: row.saltHex,
      hashHex: row.hashHex,
      createdAt: row.createdAt.toISOString(),
    };
  } catch (error) {
    console.error('Failed to read admin credential from DB:', error);
    return null;
  }
}

export async function saveDbAdminCredential(saltHex: string, hashHex: string): Promise<void> {
  try {
    await db
      .insert(adminCredentials)
      .values({ key: 'primary', saltHex, hashHex })
      .onConflictDoNothing({ target: adminCredentials.key });
  } catch (error) {
    console.error('Failed to persist admin credential to DB:', error);
    throw new Error('Failed to store admin credentials.', { cause: error });
  }
}
