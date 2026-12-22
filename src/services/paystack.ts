import crypto from 'node:crypto';

export interface PaystackInitInput {
  email: string;
  amountGhs: number;
  reference: string;
  callbackUrl: string;
  channels?: ('card' | 'mobile_money' | 'bank_transfer')[];
  metadata?: Record<string, unknown>;
}

export interface PaystackInitResult {
  mode: 'live' | 'preview';
  reference: string;
  authorizationUrl: string | null;
  accessCode: string | null;
}

export interface PaystackVerifyResult {
  mode: 'live' | 'preview';
  verified: boolean;
  reference: string;
  amountGhs?: number;
  channel?: string;
  gatewayResponse: string;
  paidAt?: string;
}

export function getPaystackSecretKey(): string | null {
  const val = process.env['PAYSTACK_SECRET_KEY']?.trim();
  return val && val.length > 0 ? val : null;
}

export function getPaystackPublicKeyMasked(): string {
  const pub = process.env['PAYSTACK_PUBLIC_KEY']?.trim();
  if (!pub) return 'Not configured (Add PAYSTACK_PUBLIC_KEY)';
  if (pub.length <= 12) return `${pub.slice(0, 4)}••••••••`;
  return `${pub.slice(0, 10)}••••••••••••${pub.slice(-4)}`;
}

export function isPaystackConfigured(): boolean {
  return getPaystackSecretKey() !== null;
}

export async function initializePaystackTransaction(
  input: PaystackInitInput
): Promise<PaystackInitResult> {
  const secretKey = getPaystackSecretKey();
  if (!secretKey) {
    return {
      mode: 'preview',
      reference: input.reference,
      authorizationUrl: null,
      accessCode: null,
    };
  }

  const amountPesewas = Math.round(Math.max(100, input.amountGhs * 100));
  const res = await fetch('https://api.paystack.co/transaction/initialize', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: input.email,
      amount: amountPesewas,
      currency: 'GHS',
      reference: input.reference,
      callback_url: input.callbackUrl,
      channels: input.channels ?? ['mobile_money', 'card'],
      metadata: input.metadata ?? {},
    }),
  });

  const payload = (await res.json()) as {
    status?: boolean;
    message?: string;
    data?: {
      authorization_url?: string;
      access_code?: string;
      reference?: string;
    };
  };

  if (!res.ok || !payload.status || !payload.data?.authorization_url) {
    throw new Error(payload.message || 'Paystack transaction initialization failed.');
  }

  return {
    mode: 'live',
    reference: payload.data.reference || input.reference,
    authorizationUrl: payload.data.authorization_url,
    accessCode: payload.data.access_code ?? null,
  };
}

export async function verifyPaystackTransaction(
  reference: string
): Promise<PaystackVerifyResult> {
  const secretKey = getPaystackSecretKey();
  if (!secretKey) {
    return {
      mode: 'preview',
      verified: true,
      reference,
      gatewayResponse: 'Preview mode verification (configure PAYSTACK_SECRET_KEY for live verification)',
    };
  }

  const res = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secretKey}`,
      },
    }
  );

  const payload = (await res.json()) as {
    status?: boolean;
    message?: string;
    data?: {
      status?: string;
      reference?: string;
      amount?: number;
      channel?: string;
      gateway_response?: string;
      paid_at?: string;
    };
  };

  if (!res.ok || !payload.status || !payload.data) {
    return {
      mode: 'live',
      verified: false,
      reference,
      gatewayResponse: payload.message || 'Paystack verification failed',
    };
  }

  const isSuccess = payload.data.status === 'success';
  return {
    mode: 'live',
    verified: isSuccess,
    reference: payload.data.reference || reference,
    amountGhs:
      typeof payload.data.amount === 'number' ? Math.round(payload.data.amount / 100) : undefined,
    channel: payload.data.channel,
    gatewayResponse: payload.data.gateway_response || payload.data.status || 'unknown',
    paidAt: payload.data.paid_at,
  };
}

export function verifyPaystackWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined
): boolean {
  const secretKey = getPaystackSecretKey();
  if (!secretKey || !signatureHeader) return false;
  const computedHex = crypto
    .createHmac('sha512', secretKey)
    .update(rawBody)
    .digest('hex');

  try {
    const a = Buffer.from(signatureHeader.trim(), 'hex');
    const b = Buffer.from(computedHex, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
