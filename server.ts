import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  adjustAdminProductStock,
  confirmPaystackPaymentRecord,
  createAdminProductRecord,
  createCheckoutOrderRecord,
  createDeliveryLocationRecord,
  deleteAdminProductRecord,
  deleteDeliveryLocationRecord,
  getCustomerUserByEmail,
  getDbAdminCredential,
  getOrCreateCustomerUser,
  listAllOrders,
  listAllPayments,
  listDeliveryLocations,
  listOrdersForCustomer,
  listProducts,
  listSmsLogs,
  registerCustomerUser,
  reorderProductShowroom,
  saveDbAdminCredential,
  toggleProductShowroom,
  updateAdminProductRecord,
  updateCustomerUserCart,
  updateCustomerUserProfile,
  updateCustomerUserWishlist,
  updateDeliveryLocationRecord,
  updateOrderStatusRecord,
  updatePaymentStatusRecord,
} from './src/db/repository.ts';
import {
  hashCustomerPassword,
  issueCustomerToken,
  revokeCustomerToken,
  verifyCustomerPassword,
} from './src/lib/customerAuth.ts';
import { SESSION_SIGNING_SECRET } from './src/lib/sessionSecret.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  getArkeselSenderId,
  isArkeselConfigured,
  notifyOrderConfirmedSms,
  notifyOrderStatusChangedSms,
  sendArkeselSms,
} from './src/services/arkesel.ts';
import {
  getPaystackPublicKeyMasked,
  initializePaystackTransaction,
  isPaystackConfigured,
  verifyPaystackTransaction,
  verifyPaystackWebhookSignature,
} from './src/services/paystack.ts';
import type { CartItem, Category, OrderStatus, PaymentRecord } from './src/types/atelier.ts';

interface RequestWithRawBody extends Request {
  rawBody?: Buffer;
}

const app = express();
app.set('trust proxy', 1);
app.use(
  express.json({
    limit: '10mb',
    verify: (req, _res, buf) => {
      (req as RequestWithRawBody).rawBody = buf;
    },
  })
);

const PORT = Number(process.env['PORT']) || 3000;
const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_MAX_ATTEMPTS = 10;

const DATA_DIR = path.resolve(process.cwd(), '.data');
const CREDENTIAL_FILE = path.resolve(DATA_DIR, 'admin-auth.json');

if (!CREDENTIAL_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid credential storage path configuration');
}

interface StoredAdminCredential {
  saltHex: string;
  hashHex: string;
  createdAt: string;
}

interface SessionRecord {
  expiresAt: number;
}

const activeSessions = new Map<string, SessionRecord>();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const customerLoginAttempts = new Map<string, { count: number; resetAt: number }>();

function getEnvPasscode(): string | null {
  const val = process.env['ADMIN_PASSCODE']?.trim();
  return val && val.length > 0 ? val : null;
}

function readLocalCredential(): StoredAdminCredential | null {
  try {
    if (!fs.existsSync(CREDENTIAL_FILE)) return null;
    const raw = fs.readFileSync(CREDENTIAL_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredAdminCredential>;
    if (
      typeof parsed.saltHex === 'string' &&
      typeof parsed.hashHex === 'string' &&
      parsed.saltHex.length > 0 &&
      parsed.hashHex.length > 0
    ) {
      return {
        saltHex: parsed.saltHex,
        hashHex: parsed.hashHex,
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function readStoredCredential(): Promise<StoredAdminCredential | null> {
  const fromDb = await getDbAdminCredential();
  if (fromDb) return fromDb;
  return readLocalCredential();
}

async function writeStoredCredential(passcode: string): Promise<void> {
  const saltHex = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(passcode, Buffer.from(saltHex, 'hex'), 64);
  const hashHex = derivedKey.toString('hex');

  try {
    await saveDbAdminCredential(saltHex, hashHex);
  } catch {
    // Also mirror locally if DB write is unavailable
  }

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
  const record: StoredAdminCredential = {
    saltHex,
    hashHex,
    createdAt: new Date().toISOString(),
  };
  fs.writeFileSync(CREDENTIAL_FILE, JSON.stringify(record, null, 2), { mode: 0o600 });
}

async function verifyPasscode(candidate: string): Promise<boolean> {
  const envPasscode = getEnvPasscode();
  if (envPasscode !== null) {
    const a = crypto.createHash('sha256').update(candidate).digest();
    const b = crypto.createHash('sha256').update(envPasscode).digest();
    return crypto.timingSafeEqual(a, b);
  }

  const stored = await readStoredCredential();
  if (!stored) return false;

  try {
    const salt = Buffer.from(stored.saltHex, 'hex');
    const expected = Buffer.from(stored.hashHex, 'hex');
    const derived = crypto.scryptSync(candidate, salt, 64);
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function issueAdminToken(): { token: string; expiresAt: number } {
  const tokenId = crypto.randomBytes(24).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload = `${tokenId}.${expiresAt}`;
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payload)
    .digest('hex');
  const token = `${payload}.${sig}`;
  activeSessions.set(tokenId, { expiresAt });
  return { token, expiresAt };
}

function validateBearerToken(authHeader: string | undefined): { valid: boolean; tokenId?: string } {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { valid: false };
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return { valid: false };
  const [tokenId, expStr, sigHex] = parts;
  if (!tokenId || !expStr || !sigHex) return { valid: false };

  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) {
    activeSessions.delete(tokenId);
    return { valid: false };
  }

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(`${tokenId}.${expStr}`)
    .digest('hex');

  try {
    const a = Buffer.from(sigHex, 'hex');
    const b = Buffer.from(expectedSig, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false };
    }
  } catch {
    return { valid: false };
  }

  const session = activeSessions.get(tokenId);
  if (!session || Date.now() > session.expiresAt) {
    activeSessions.delete(tokenId);
    return { valid: false };
  }

  return { valid: true, tokenId };
}

function getClientKey(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function isRateLimited(clientKey: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(clientKey);
  if (!entry) return false;
  if (now > entry.resetAt) {
    loginAttempts.delete(clientKey);
    return false;
  }
  return entry.count >= RATE_LIMIT_MAX_ATTEMPTS;
}

function recordFailedAttempt(clientKey: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(clientKey);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(clientKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearAttempts(clientKey: string): void {
  loginAttempts.delete(clientKey);
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const check = validateBearerToken(req.headers.authorization);
  if (!check.valid) {
    res.status(401).json({ error: 'Unauthorized: Valid administrator sign-in required.' });
    return;
  }
  next();
}

function getGatewaySummary() {
  return {
    paystackConfigured: isPaystackConfigured(),
    paystackPublicKeyMasked: getPaystackPublicKeyMasked(),
    arkeselConfigured: isArkeselConfigured(),
    arkeselSenderId: getArkeselSenderId(),
    webhookPath: '/api/webhooks/paystack',
  };
}

function getRequestOrigin(req: Request): string {
  const configuredAppUrl = process.env['APP_URL']?.trim();
  if (configuredAppUrl && configuredAppUrl !== 'MY_APP_URL') {
    return configuredAppUrl.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
  const host = req.get('x-forwarded-host') || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

/* -------------------------------------------------------------------------- */
/*                               Admin Auth API                               */
/* -------------------------------------------------------------------------- */

app.get('/api/admin/status', async (req: Request, res: Response) => {
  try {
    const envConfigured = getEnvPasscode() !== null;
    const storedConfigured = (await readStoredCredential()) !== null;
    const setupRequired = !envConfigured && !storedConfigured;
    const check = validateBearerToken(req.headers.authorization);
    res.json({
      setupRequired,
      authenticated: check.valid,
    });
  } catch {
    res.status(500).json({ error: 'Failed to inspect administrator status.' });
  }
});

app.post('/api/admin/claim', async (req: Request, res: Response) => {
  try {
    const envConfigured = getEnvPasscode() !== null;
    const storedConfigured = (await readStoredCredential()) !== null;
    if (envConfigured || storedConfigured) {
      res.status(409).json({ error: 'Admin passcode is already configured.' });
      return;
    }

    const body = req.body as { passcode?: unknown };
    const passcode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';
    if (passcode.length < 8 || passcode.length > 128) {
      res.status(400).json({ error: 'Admin passcode must be between 8 and 128 characters.' });
      return;
    }

    await writeStoredCredential(passcode);
    const { token, expiresAt } = issueAdminToken();
    res.status(201).json({ token, expiresAt });
  } catch {
    res.status(500).json({ error: 'Could not save administrator passcode.' });
  }
});

app.post('/api/admin/login', async (req: Request, res: Response) => {
  try {
    const clientKey = getClientKey(req);
    if (isRateLimited(clientKey)) {
      res.status(429).json({ error: 'Too many failed attempts. Please try again in 15 minutes.' });
      return;
    }

    const envConfigured = getEnvPasscode() !== null;
    const storedConfigured = (await readStoredCredential()) !== null;
    if (!envConfigured && !storedConfigured) {
      res.status(409).json({ error: 'Admin setup is required before signing in.' });
      return;
    }

    const body = req.body as { passcode?: unknown };
    const passcode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';
    if (!passcode || passcode.length > 128) {
      recordFailedAttempt(clientKey);
      res.status(401).json({ error: 'Invalid administrator passcode.' });
      return;
    }

    if (!(await verifyPasscode(passcode))) {
      recordFailedAttempt(clientKey);
      res.status(401).json({ error: 'Invalid administrator passcode.' });
      return;
    }

    clearAttempts(clientKey);
    const { token, expiresAt } = issueAdminToken();
    res.json({ token, expiresAt });
  } catch {
    res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

app.post('/api/admin/logout', (req: Request, res: Response) => {
  const check = validateBearerToken(req.headers.authorization);
  if (check.tokenId) {
    activeSessions.delete(check.tokenId);
  }
  res.json({ ok: true });
});

app.get('/api/admin/verify', requireAdminAuth, (_req: Request, res: Response) => {
  res.json({ authenticated: true, business: "Fphiz's Drip" });
});

/* -------------------------------------------------------------------------- */
/*                         Public Storefront Endpoints                        */
/* -------------------------------------------------------------------------- */

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: "Fphiz's Drip API" });
});

app.get('/api/products', async (_req: Request, res: Response) => {
  try {
    const items = await listProducts();
    res.json({ products: items });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load products';
    res.status(500).json({ error: message });
  }
});

app.get('/api/payments/config', (_req: Request, res: Response) => {
  res.json(getGatewaySummary());
});

app.get('/api/delivery-locations', async (_req: Request, res: Response) => {
  try {
    const locations = await listDeliveryLocations(true);
    res.json({ deliveryLocations: locations });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load delivery locations';
    res.status(500).json({ error: message });
  }
});

/* -------------------------------------------------------------------------- */
/*                      Customer Email & Password Auth API                    */
/* -------------------------------------------------------------------------- */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isCustomerRateLimited(clientKey: string): boolean {
  const now = Date.now();
  const entry = customerLoginAttempts.get(clientKey);
  if (!entry) return false;
  if (now > entry.resetAt) {
    customerLoginAttempts.delete(clientKey);
    return false;
  }
  return entry.count >= RATE_LIMIT_MAX_ATTEMPTS;
}

function recordCustomerAttempt(clientKey: string): void {
  const now = Date.now();
  const entry = customerLoginAttempts.get(clientKey);
  if (!entry || now > entry.resetAt) {
    customerLoginAttempts.set(clientKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

app.post('/api/auth/register', async (req: Request, res: Response) => {
  try {
    const clientKey = getClientKey(req);
    if (isCustomerRateLimited(clientKey)) {
      res.status(429).json({ error: 'Too many attempts. Please try again in 15 minutes.' });
      return;
    }

    const body = req.body as { name?: unknown; email?: unknown; password?: unknown };
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (name.length < 2 || name.length > 100) {
      res.status(400).json({ error: 'Please enter your full name (2 to 100 characters).' });
      return;
    }
    if (!email || email.length > 160 || !EMAIL_PATTERN.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    const { saltHex, hashHex } = hashCustomerPassword(password);
    const userRow = await registerCustomerUser({
      name,
      email,
      passwordSalt: saltHex,
      passwordHash: hashHex,
    });

    customerLoginAttempts.delete(clientKey);
    const { token, expiresAt } = issueCustomerToken(userRow.uid);
    const customerOrders = await listOrdersForCustomer(userRow.id, userRow.email);

    res.status(201).json({
      token,
      expiresAt,
      user: {
        uid: userRow.uid,
        name: userRow.name,
        email: userRow.email,
      },
      profile: {
        name: userRow.name,
        email: userRow.email,
        phone: userRow.phone,
        address: userRow.address,
        tier: userRow.tier,
      },
      wishlist: userRow.wishlistIds,
      cart: userRow.cart ?? [],
      orders: customerOrders,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Registration failed.';
    const status = message.includes('already exists') ? 409 : 400;
    res.status(status).json({ error: message });
  }
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  try {
    const clientKey = getClientKey(req);
    if (isCustomerRateLimited(clientKey)) {
      res.status(429).json({ error: 'Too many failed sign-in attempts. Try again in 15 minutes.' });
      return;
    }

    const body = req.body as { email?: unknown; password?: unknown };
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!email || !password || password.length > 128) {
      recordCustomerAttempt(clientKey);
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const userRow = await getCustomerUserByEmail(email);
    if (
      !userRow ||
      !userRow.passwordSalt ||
      !userRow.passwordHash ||
      !verifyCustomerPassword(password, userRow.passwordSalt, userRow.passwordHash)
    ) {
      recordCustomerAttempt(clientKey);
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    customerLoginAttempts.delete(clientKey);
    const { token, expiresAt } = issueCustomerToken(userRow.uid);
    const customerOrders = await listOrdersForCustomer(userRow.id, userRow.email);

    res.json({
      token,
      expiresAt,
      user: {
        uid: userRow.uid,
        name: userRow.name,
        email: userRow.email,
      },
      profile: {
        name: userRow.name,
        email: userRow.email,
        phone: userRow.phone,
        address: userRow.address,
        tier: userRow.tier,
      },
      wishlist: userRow.wishlistIds,
      cart: userRow.cart ?? [],
      orders: customerOrders,
    });
  } catch {
    res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      revokeCustomerToken(token);
    }
  }
  res.json({ ok: true });
});

/* -------------------------------------------------------------------------- */
/*                      Authenticated Customer Account API                    */
/* -------------------------------------------------------------------------- */

app.get('/api/account/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName = typeof req.user!.name === 'string' ? req.user!.name : undefined;
    const userRow = await getOrCreateCustomerUser(uid, email, displayName);
    const customerOrders = await listOrdersForCustomer(userRow.id, email);
    res.json({
      profile: {
        name: userRow.name,
        email: userRow.email,
        phone: userRow.phone,
        address: userRow.address,
        tier: userRow.tier,
      },
      wishlist: userRow.wishlistIds,
      cart: userRow.cart ?? [],
      orders: customerOrders,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch account';
    res.status(500).json({ error: message });
  }
});

app.put('/api/account/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const body = req.body as { name?: unknown; phone?: unknown; address?: unknown };
    const name = typeof body?.name === 'string' ? body.name : 'Private Client';
    const phone = typeof body?.phone === 'string' ? body.phone : '';
    const address = typeof body?.address === 'string' ? body.address : '';

    const updated = await updateCustomerUserProfile(uid, email, { name, phone, address });
    res.json({
      profile: {
        name: updated.name,
        email: updated.email,
        phone: updated.phone,
        address: updated.address,
        tier: updated.tier,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to save profile';
    res.status(500).json({ error: message });
  }
});

app.put('/api/account/wishlist', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const body = req.body as { wishlist?: unknown };
    const wishlistIds = Array.isArray(body?.wishlist)
      ? body.wishlist.filter((id): id is number => typeof id === 'number')
      : [];

    const updated = await updateCustomerUserWishlist(uid, email, wishlistIds);
    res.json({ wishlist: updated.wishlistIds });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to save wishlist';
    res.status(500).json({ error: message });
  }
});

app.put('/api/account/cart', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const body = req.body as { cart?: unknown };
    const rawItems = Array.isArray(body?.cart) ? body.cart : [];
    const sanitized: CartItem[] = [];

    for (const raw of rawItems) {
      const item = raw as Partial<CartItem>;
      if (typeof item?.productId !== 'number' || !Number.isInteger(item.productId)) continue;
      sanitized.push({
        productId: item.productId,
        name: typeof item.name === 'string' ? item.name : '',
        variant: typeof item.variant === 'string' ? item.variant : 'Standard',
        price: typeof item.price === 'number' ? item.price : 0,
        qty: typeof item.qty === 'number' && item.qty > 0 ? Math.trunc(item.qty) : 1,
        image: typeof item.image === 'string' ? item.image : '',
      });
    }

    const updated = await updateCustomerUserCart(uid, email, sanitized);
    res.json({ cart: updated.cart ?? [] });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to save shopping cart';
    res.status(500).json({ error: message });
  }
});

/* -------------------------------------------------------------------------- */
/*                      Checkout, Paystack & Webhook APIs                     */
/* -------------------------------------------------------------------------- */

app.post('/api/checkout/initialize', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const body = req.body as {
      customerName?: unknown;
      customerEmail?: unknown;
      customerPhone?: unknown;
      deliveryAddress?: unknown;
      deliveryLocation?: unknown;
      deliveryNotes?: unknown;
      cartItems?: unknown;
    };

    const customerName = typeof body?.customerName === 'string' ? body.customerName.trim() : '';
    const customerEmail = typeof body?.customerEmail === 'string' ? body.customerEmail.trim() : '';
    const customerPhone = typeof body?.customerPhone === 'string' ? body.customerPhone.trim() : '';
    const deliveryAddress =
      typeof body?.deliveryAddress === 'string' ? body.deliveryAddress.trim() : '';
    const deliveryLocation =
      typeof body?.deliveryLocation === 'string'
        ? body.deliveryLocation.trim().slice(0, 140)
        : '';
    const deliveryNotes = typeof body?.deliveryNotes === 'string' ? body.deliveryNotes.trim() : '';

    if (!customerName || !customerEmail || !customerPhone || !deliveryAddress) {
      res.status(400).json({
        error: 'Name, email, phone number, and delivery address are required.',
      });
      return;
    }

    if (!deliveryLocation || deliveryLocation.length < 2) {
      res.status(400).json({
        error: 'Please enter your delivery location (city or area).',
      });
      return;
    }

    if (!Array.isArray(body?.cartItems) || body.cartItems.length === 0) {
      res.status(400).json({ error: 'Your shopping bag is empty.' });
      return;
    }

    const sanitizedCart: CartItem[] = [];
    for (const raw of body.cartItems) {
      const item = raw as Partial<CartItem>;
      if (typeof item?.productId !== 'number' || !Number.isInteger(item.productId)) {
        res.status(400).json({ error: 'Invalid item in shopping bag.' });
        return;
      }
      sanitizedCart.push({
        productId: item.productId,
        name: typeof item.name === 'string' ? item.name : '',
        variant: typeof item.variant === 'string' ? item.variant : 'Standard',
        price: typeof item.price === 'number' ? item.price : 0,
        qty: typeof item.qty === 'number' && item.qty > 0 ? Math.trunc(item.qty) : 1,
        image: typeof item.image === 'string' ? item.image : '',
      });
    }

    let dbUserId: number | null = null;
    if (req.user?.uid) {
      const userRow = await getOrCreateCustomerUser(
        req.user.uid,
        req.user.email ?? customerEmail,
        customerName
      );
      dbUserId = userRow.id;
    }

    const { order, payment, computedTotal } = await createCheckoutOrderRecord({
      userId: dbUserId,
      customerName,
      customerEmail,
      customerPhone,
      deliveryAddress,
      deliveryLocation,
      deliveryNotes,
      paymentChannel: 'Paystack',
      cartItems: sanitizedCart,
    });

    const callbackUrl = `${getRequestOrigin(req)}/?checkout_ref=${encodeURIComponent(
      payment.reference
    )}`;

    const paystackInit = await initializePaystackTransaction({
      email: customerEmail,
      amountGhs: computedTotal,
      reference: payment.reference,
      callbackUrl,
      channels: ['card', 'mobile_money', 'bank_transfer'],
      metadata: {
        orderCode: order.id,
        customerName,
        customerPhone,
        deliveryLocation: order.deliveryLocationName || '',
        deliveryFee: order.deliveryFee ?? 0,
      },
    });

    res.status(201).json({
      order,
      payment,
      mode: paystackInit.mode,
      authorizationUrl: paystackInit.authorizationUrl,
      accessCode: paystackInit.accessCode,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Checkout initialization failed.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/checkout/verify', async (req: Request, res: Response) => {
  try {
    const body = req.body as { reference?: unknown };
    const reference = typeof body?.reference === 'string' ? body.reference.trim() : '';
    if (!reference) {
      res.status(400).json({ error: 'Payment reference is required.' });
      return;
    }

    const verifyResult = await verifyPaystackTransaction(reference);
    if (!verifyResult.verified) {
      res.status(402).json({
        verified: false,
        error: verifyResult.gatewayResponse || 'Payment could not be verified with Paystack.',
      });
      return;
    }

    const confirmed = await confirmPaystackPaymentRecord({
      reference,
      channel: verifyResult.channel || undefined,
      gatewayResponse: verifyResult.gatewayResponse,
    });

    if (!confirmed.order || !confirmed.payment) {
      res.status(404).json({ error: 'Order record not found for payment reference.' });
      return;
    }

    if (!confirmed.alreadyVerified && confirmed.order.customerPhone) {
      await notifyOrderConfirmedSms({
        orderCode: confirmed.order.id,
        customerName: confirmed.order.customerName,
        customerPhone: confirmed.order.customerPhone,
        total: confirmed.order.total,
        estimatedArrival: confirmed.order.estimatedArrival,
      });
    }

    res.json({
      verified: true,
      mode: verifyResult.mode,
      order: {
        id: confirmed.order.id,
        placedAt: confirmed.order.placedAt,
        customerName: confirmed.order.customerName,
        customerEmail: confirmed.order.customerEmail,
        deliveryAddress: confirmed.order.deliveryAddress,
        deliveryLocationName: confirmed.order.deliveryLocationName,
        deliveryFee: confirmed.order.deliveryFee,
        paymentChannel: confirmed.order.paymentChannel,
        paymentRef: confirmed.order.paymentRef,
        itemsSummary: confirmed.order.itemsSummary,
        total: confirmed.order.total,
        status: confirmed.order.status,
        estimatedArrival: confirmed.order.estimatedArrival,
      },
      payment: confirmed.payment,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Verification failed.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/webhooks/paystack', async (req: RequestWithRawBody, res: Response) => {
  try {
    const signature = req.headers['x-paystack-signature'];
    const sigStr = Array.isArray(signature) ? signature[0] : signature;
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body || {}));

    if (!verifyPaystackWebhookSignature(rawBody, sigStr)) {
      res.status(401).json({ error: 'Invalid Paystack webhook signature.' });
      return;
    }

    const event = req.body as {
      event?: string;
      data?: {
        reference?: string;
        channel?: string;
        gateway_response?: string;
        status?: string;
      };
    };

    if (event.event === 'charge.success' && event.data?.reference) {
      const confirmed = await confirmPaystackPaymentRecord({
        reference: event.data.reference,
        channel: event.data.channel,
        gatewayResponse: event.data.gateway_response || 'charge.success',
      });

      if (!confirmed.alreadyVerified && confirmed.order?.customerPhone) {
        await notifyOrderConfirmedSms({
          orderCode: confirmed.order.id,
          customerName: confirmed.order.customerName,
          customerPhone: confirmed.order.customerPhone,
          total: confirmed.order.total,
          estimatedArrival: confirmed.order.estimatedArrival,
        });
      }
    }

    res.json({ received: true });
  } catch (error) {
    console.error('Paystack webhook processing error:', error);
    res.status(500).json({ error: 'Webhook processing error.' });
  }
});

/* -------------------------------------------------------------------------- */
/*                       Protected Admin Management APIs                      */
/* -------------------------------------------------------------------------- */

app.get('/api/admin/dashboard', requireAdminAuth, async (_req: Request, res: Response) => {
  try {
    const [allProducts, allOrders, allPayments, smsLogs, allLocations] = await Promise.all([
      listProducts(),
      listAllOrders(),
      listAllPayments(),
      listSmsLogs(40),
      listDeliveryLocations(false),
    ]);
    res.json({
      products: allProducts,
      orders: allOrders,
      payments: allPayments,
      smsLogs,
      deliveryLocations: allLocations,
      gateways: getGatewaySummary(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load admin data.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/admin/delivery-locations', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      name?: unknown;
      region?: unknown;
      fee?: unknown;
      estimatedTime?: unknown;
      active?: unknown;
    };
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const region = typeof body?.region === 'string' ? body.region.trim() : '';
    const fee = Number(body?.fee);
    const estimatedTime =
      typeof body?.estimatedTime === 'string' && body.estimatedTime.trim()
        ? body.estimatedTime.trim()
        : '24 – 48 Hours';
    const active = typeof body?.active === 'boolean' ? body.active : true;

    if (!name) {
      res.status(400).json({ error: 'Delivery location name is required.' });
      return;
    }
    if (!Number.isFinite(fee) || fee < 0) {
      res.status(400).json({ error: 'Delivery price must be 0 or greater.' });
      return;
    }

    const created = await createDeliveryLocationRecord({
      name,
      region,
      fee,
      estimatedTime,
      active,
    });
    const deliveryLocations = await listDeliveryLocations(false);
    res.status(201).json({ deliveryLocation: created, deliveryLocations });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create delivery location.';
    res.status(400).json({ error: message });
  }
});

app.put('/api/admin/delivery-locations/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid delivery location ID.' });
      return;
    }

    const body = req.body as {
      name?: unknown;
      region?: unknown;
      fee?: unknown;
      estimatedTime?: unknown;
      active?: unknown;
    };

    const name = typeof body?.name === 'string' ? body.name.trim() : undefined;
    const region = typeof body?.region === 'string' ? body.region.trim() : undefined;
    const fee = body?.fee !== undefined ? Number(body.fee) : undefined;
    const estimatedTime =
      typeof body?.estimatedTime === 'string' ? body.estimatedTime.trim() : undefined;
    const active = typeof body?.active === 'boolean' ? body.active : undefined;

    if (fee !== undefined && (!Number.isFinite(fee) || fee < 0)) {
      res.status(400).json({ error: 'Delivery price must be 0 or greater.' });
      return;
    }

    const updated = await updateDeliveryLocationRecord(id, {
      name,
      region,
      fee,
      estimatedTime,
      active,
    });
    if (!updated) {
      res.status(404).json({ error: 'Delivery location not found.' });
      return;
    }

    const deliveryLocations = await listDeliveryLocations(false);
    res.json({ deliveryLocation: updated, deliveryLocations });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update delivery location.';
    res.status(400).json({ error: message });
  }
});

app.delete('/api/admin/delivery-locations/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid delivery location ID.' });
      return;
    }

    const ok = await deleteDeliveryLocationRecord(id);
    if (!ok) {
      res.status(404).json({ error: 'Delivery location not found.' });
      return;
    }

    const deliveryLocations = await listDeliveryLocations(false);
    res.json({ ok: true, deliveryLocations });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to delete delivery location.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/admin/products', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      name?: unknown;
      category?: unknown;
      price?: unknown;
      stock?: unknown;
      tag?: unknown;
      desc?: unknown;
      fullDesc?: unknown;
      craftsmanship?: unknown;
      image?: unknown;
      gallery?: unknown;
      sizes?: unknown;
      colors?: unknown;
      isNew?: unknown;
      featured?: unknown;
      showroom?: unknown;
    };

    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const category = typeof body?.category === 'string' ? (body.category as Category) : 'Apparel';
    const price = Number(body?.price);

    if (!name || !Number.isFinite(price) || price < 100) {
      res.status(400).json({ error: 'Valid product name and price (>= 100) are required.' });
      return;
    }

    const created = await createAdminProductRecord({
      name,
      category,
      price,
      stock: Number.isFinite(Number(body?.stock)) ? Number(body.stock) : 6,
      tag: typeof body?.tag === 'string' ? body.tag : 'New Arrival',
      desc: typeof body?.desc === 'string' ? body.desc : '',
      fullDesc: typeof body?.fullDesc === 'string' ? body.fullDesc : '',
      craftsmanship: typeof body?.craftsmanship === 'string' ? body.craftsmanship : '',
      image: typeof body?.image === 'string' ? body.image : '',
      gallery: Array.isArray(body?.gallery)
        ? body.gallery.filter((x): x is string => typeof x === 'string')
        : undefined,
      sizes: Array.isArray(body?.sizes)
        ? body.sizes.filter((x): x is string => typeof x === 'string')
        : undefined,
      colors: Array.isArray(body?.colors)
        ? (body.colors as { name: string; hex: string }[])
        : undefined,
      isNew: typeof body?.isNew === 'boolean' ? body.isNew : true,
      featured: typeof body?.featured === 'boolean' ? body.featured : true,
      showroom: typeof body?.showroom === 'boolean' ? body.showroom : true,
    });

    const productsList = await listProducts();
    res.status(201).json({ product: created, products: productsList });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create product.';
    res.status(500).json({ error: message });
  }
});

app.put('/api/admin/products/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const price = Number(body?.price);
    if (!name || !Number.isFinite(price) || price < 100) {
      res.status(400).json({ error: 'Valid product name and price are required.' });
      return;
    }

    const updated = await updateAdminProductRecord(id, {
      name,
      category: (typeof body?.category === 'string' ? body.category : 'Apparel') as Category,
      price,
      stock: Number.isFinite(Number(body?.stock)) ? Number(body.stock) : 0,
      tag: typeof body?.tag === 'string' ? body.tag : 'New Arrival',
      desc: typeof body?.desc === 'string' ? body.desc : '',
      fullDesc: typeof body?.fullDesc === 'string' ? body.fullDesc : '',
      craftsmanship: typeof body?.craftsmanship === 'string' ? body.craftsmanship : '',
      image: typeof body?.image === 'string' ? body.image : undefined,
      gallery: Array.isArray(body?.gallery)
        ? body.gallery.filter((x): x is string => typeof x === 'string')
        : undefined,
      sizes: Array.isArray(body?.sizes)
        ? body.sizes.filter((x): x is string => typeof x === 'string')
        : undefined,
      colors: Array.isArray(body?.colors)
        ? (body.colors as { name: string; hex: string }[])
        : undefined,
      isNew: typeof body?.isNew === 'boolean' ? body.isNew : undefined,
      featured: typeof body?.featured === 'boolean' ? body.featured : undefined,
      showroom: typeof body?.showroom === 'boolean' ? body.showroom : undefined,
    });

    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const productsList = await listProducts();
    res.json({ product: updated, products: productsList });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update product.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/admin/products/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const ok = await deleteAdminProductRecord(id);
    if (!ok) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const productsList = await listProducts();
    res.json({ ok: true, products: productsList });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to delete product.';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/admin/products/:id/stock', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const delta = Number((req.body as { delta?: unknown })?.delta);
    if (!Number.isInteger(id) || !Number.isFinite(delta)) {
      res.status(400).json({ error: 'Invalid product ID or stock adjustment.' });
      return;
    }
    const updated = await adjustAdminProductStock(id, delta);
    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const productsList = await listProducts();
    res.json({ product: updated, products: productsList });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update stock.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/admin/showroom/:id/toggle', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const updated = await toggleProductShowroom(id);
    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const productsList = await listProducts();
    res.json({ products: productsList });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update showroom.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/admin/showroom/reorder', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const body = req.body as { productId?: unknown; direction?: unknown };
    const productId = Number(body?.productId);
    const direction = body?.direction === -1 ? -1 : 1;
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const productsList = await reorderProductShowroom(productId, direction);
    res.json({ products: productsList });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to reorder showroom.';
    res.status(500).json({ error: message });
  }
});

app.patch(
  '/api/admin/orders/:orderCode/status',
  requireAdminAuth,
  async (req: Request, res: Response) => {
    try {
      const { orderCode } = req.params;
      const status = (req.body as { status?: unknown })?.status as OrderStatus;
      if (!['Pending', 'Processing', 'Shipped', 'Delivered'].includes(status)) {
        res.status(400).json({ error: 'Invalid order status.' });
        return;
      }
      const updated = await updateOrderStatusRecord(orderCode, status);
      if (!updated) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      if (updated.customerPhone) {
        await notifyOrderStatusChangedSms({
          orderCode: updated.id,
          customerName: updated.customerName,
          customerPhone: updated.customerPhone,
          status: updated.status,
        });
      }

      const [ordersList, smsLogs] = await Promise.all([listAllOrders(), listSmsLogs(40)]);
      res.json({ orders: ordersList, smsLogs });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to update order status.';
      res.status(500).json({ error: message });
    }
  }
);

app.patch(
  '/api/admin/payments/:reference/status',
  requireAdminAuth,
  async (req: Request, res: Response) => {
    try {
      const { reference } = req.params;
      const status = (req.body as { status?: unknown })?.status as PaymentRecord['status'];
      if (!['Verified', 'Pending Webhook', 'Refunded'].includes(status)) {
        res.status(400).json({ error: 'Invalid payment status.' });
        return;
      }
      const updated = await updatePaymentStatusRecord(reference, status);
      if (!updated) {
        res.status(404).json({ error: 'Payment transaction not found.' });
        return;
      }
      const [paymentsList, ordersList] = await Promise.all([listAllPayments(), listAllOrders()]);
      res.json({ payments: paymentsList, orders: ordersList });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to update payment status.';
      res.status(500).json({ error: message });
    }
  }
);

app.post('/api/admin/notifications/sms', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      recipientPhone?: unknown;
      message?: unknown;
      orderCode?: unknown;
    };
    const recipientPhone =
      typeof body?.recipientPhone === 'string' ? body.recipientPhone.trim() : '';
    const message = typeof body?.message === 'string' ? body.message.trim() : '';
    const orderCode = typeof body?.orderCode === 'string' ? body.orderCode.trim() : null;

    if (!recipientPhone || !message) {
      res.status(400).json({ error: 'Recipient phone number and SMS message are required.' });
      return;
    }

    const result = await sendArkeselSms({
      recipientPhone,
      message,
      orderCode,
      eventType: 'admin_manual',
    });

    const smsLogs = await listSmsLogs(40);
    res.status(result.ok ? 200 : 400).json({ ...result, smsLogs });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to send Arkesel SMS.';
    res.status(500).json({ error: message });
  }
});

/* -------------------------------------------------------------------------- */
/*                               Server Startup                               */
/* -------------------------------------------------------------------------- */

async function startServer() {
  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndex = path.resolve(distDir, 'index.html');
  const isProd =
    process.env['NODE_ENV'] === 'production' ||
    (process.env['NODE_ENV'] !== 'development' && fs.existsSync(distIndex));

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(distIndex);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Fphiz's Drip server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
