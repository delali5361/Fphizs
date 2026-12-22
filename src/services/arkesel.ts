import { recordSmsLog } from '../db/repository.ts';

export type SmsEventType =
  | 'order_confirmed'
  | 'payment_verified'
  | 'status_update'
  | 'admin_alert'
  | 'admin_manual';

export function getArkeselApiKey(): string | null {
  const val = process.env['ARKESEL_API_KEY']?.trim();
  return val && val.length > 0 ? val : null;
}

export function isArkeselConfigured(): boolean {
  return getArkeselApiKey() !== null;
}

export function getArkeselSenderId(): string {
  const raw = process.env['ARKESEL_SENDER_ID']?.trim() || 'FphizDrip';
  const cleaned = raw.replace(/[^a-zA-Z0-9 ]/g, '').slice(0, 11);
  return cleaned || 'FphizDrip';
}

export function normalizeGhanaPhone(rawPhone: string): string | null {
  const digits = rawPhone.replace(/[^\d]/g, '');
  if (!digits) return null;
  if (digits.startsWith('00')) {
    const stripped = digits.slice(2);
    return stripped.length >= 9 && stripped.length <= 15 ? stripped : null;
  }
  if (digits.startsWith('0') && digits.length === 10) {
    return `233${digits.slice(1)}`;
  }
  if (digits.length >= 9 && digits.length <= 15) {
    return digits;
  }
  return null;
}

export async function sendArkeselSms(params: {
  recipientPhone: string;
  message: string;
  orderCode?: string | null;
  eventType: SmsEventType;
}): Promise<{
  ok: boolean;
  status: 'sent' | 'simulated' | 'failed';
  recipientPhone: string;
  providerReference?: string;
  errorDetail?: string;
}> {
  const normalized = normalizeGhanaPhone(params.recipientPhone);
  const cleanMessage = params.message.trim().slice(0, 480);

  if (!normalized || !cleanMessage) {
    await recordSmsLog({
      orderCode: params.orderCode ?? null,
      recipientPhone: params.recipientPhone || 'invalid',
      eventType: params.eventType,
      message: cleanMessage || '(empty)',
      status: 'failed',
      errorDetail: 'Invalid recipient phone number or empty message.',
    });
    return {
      ok: false,
      status: 'failed',
      recipientPhone: params.recipientPhone,
      errorDetail: 'Invalid recipient phone number.',
    };
  }

  const apiKey = getArkeselApiKey();
  const sender = getArkeselSenderId();

  if (!apiKey) {
    const simRef = `ARK_PREVIEW_${Date.now()}`;
    await recordSmsLog({
      orderCode: params.orderCode ?? null,
      recipientPhone: normalized,
      eventType: params.eventType,
      message: cleanMessage,
      status: 'simulated',
      providerReference: simRef,
      errorDetail: 'ARKESEL_API_KEY not configured yet; queued in preview log.',
    });
    return {
      ok: true,
      status: 'simulated',
      recipientPhone: normalized,
      providerReference: simRef,
    };
  }

  try {
    const res = await fetch('https://sms.arkesel.com/api/v2/sms/send', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender,
        message: cleanMessage,
        recipients: [normalized],
      }),
    });

    const data = (await res.json()) as {
      status?: string;
      message?: string;
      data?: Array<{ id?: string; recipient?: string }>;
    };

    const providerRef = data.data?.[0]?.id ?? undefined;
    const isSuccess = res.ok && (data.status === 'success' || data.status === 'ok');

    if (!isSuccess) {
      const detail = data.message || `Arkesel HTTP ${res.status}`;
      await recordSmsLog({
        orderCode: params.orderCode ?? null,
        recipientPhone: normalized,
        eventType: params.eventType,
        message: cleanMessage,
        status: 'failed',
        providerReference: providerRef ?? null,
        errorDetail: detail,
      });
      return {
        ok: false,
        status: 'failed',
        recipientPhone: normalized,
        errorDetail: detail,
      };
    }

    await recordSmsLog({
      orderCode: params.orderCode ?? null,
      recipientPhone: normalized,
      eventType: params.eventType,
      message: cleanMessage,
      status: 'sent',
      providerReference: providerRef ?? `ARK_${Date.now()}`,
    });

    return {
      ok: true,
      status: 'sent',
      recipientPhone: normalized,
      providerReference: providerRef,
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Network error contacting Arkesel';
    await recordSmsLog({
      orderCode: params.orderCode ?? null,
      recipientPhone: normalized,
      eventType: params.eventType,
      message: cleanMessage,
      status: 'failed',
      errorDetail: detail,
    });
    return {
      ok: false,
      status: 'failed',
      recipientPhone: normalized,
      errorDetail: detail,
    };
  }
}

export async function notifyOrderConfirmedSms(params: {
  orderCode: string;
  customerName: string;
  customerPhone: string;
  total: number;
  estimatedArrival: string;
}): Promise<void> {
  if (!params.customerPhone.trim()) return;
  const firstName = params.customerName.trim().split(/\s+/)[0] || 'Client';
  const msg = `Hi ${firstName}, your Fphiz's Drip order ${params.orderCode} (GHS ${params.total.toLocaleString('en-US')}) is confirmed! Delivery est: ${params.estimatedArrival}.`;

  await sendArkeselSms({
    recipientPhone: params.customerPhone,
    message: msg,
    orderCode: params.orderCode,
    eventType: 'payment_verified',
  });

  const adminPhone = process.env['ADMIN_ALERT_PHONE']?.trim();
  if (adminPhone) {
    await sendArkeselSms({
      recipientPhone: adminPhone,
      message: `Fphiz's Drip New Paid Order ${params.orderCode} from ${params.customerName}: GHS ${params.total.toLocaleString('en-US')}.`,
      orderCode: params.orderCode,
      eventType: 'admin_alert',
    });
  }
}

export async function notifyOrderStatusChangedSms(params: {
  orderCode: string;
  customerName: string;
  customerPhone: string;
  status: string;
}): Promise<void> {
  if (!params.customerPhone.trim()) return;
  const firstName = params.customerName.trim().split(/\s+/)[0] || 'Client';
  const statusCopy =
    params.status === 'Shipped'
      ? `is out for courier delivery`
      : params.status === 'Delivered'
      ? `has been delivered. Thank you for choosing Fphiz's Drip!`
      : params.status === 'Processing'
      ? `is being prepared at our studio`
      : `status is now ${params.status}`;

  await sendArkeselSms({
    recipientPhone: params.customerPhone,
    message: `Hi ${firstName}, your Fphiz's Drip order ${params.orderCode} ${statusCopy}.`,
    orderCode: params.orderCode,
    eventType: 'status_update',
  });
}
