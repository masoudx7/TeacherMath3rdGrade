/**
 * Server-Side Payment Gateway & Iranian Store Receipt Verification
 * اعتبارسنجی سمت سرور کافه‌بازار (Developer API v2)، مایکت (Store API) و زرین‌پال (REST v4)
 */

import crypto from 'crypto';
import { BillingType, PricingPlan } from '../types';
import { IS_PRODUCTION, SESSION_JWT_SECRET } from '../server/authMiddleware';
import { PaymentGatewayId } from './paymentStore';

const PAYLOAD_HMAC_SECRET =
  (process.env.PAYMENT_PAYLOAD_SECRET || '').trim() || SESSION_JWT_SECRET;

export interface DeveloperPayloadClaims {
  iid: string;
  uid: string;
  pid: string;
  prv: PaymentGatewayId;
  nonce: string;
  exp: number;
}

export interface StoreVerifyResult {
  valid: boolean;
  mode: 'live' | 'sandbox';
  orderId?: string;
  gatewayRefId?: string;
  purchaseTimeMillis?: number;
  consumed?: boolean;
  error?: string;
  statusCode?: number;
}

let bazaarAccessTokenCache: { token: string; expiresAtMs: number } | null = null;

export function createSignedDeveloperPayload(params: {
  intentId: string;
  userId: string;
  planId: string;
  provider: PaymentGatewayId;
  ttlSeconds?: number;
}): string {
  const claims: DeveloperPayloadClaims = {
    iid: params.intentId,
    uid: params.userId,
    pid: params.planId,
    prv: params.provider,
    nonce: crypto.randomBytes(8).toString('hex'),
    exp: Math.floor(Date.now() / 1000) + (params.ttlSeconds || 7200),
  };
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', PAYLOAD_HMAC_SECRET)
    .update(body)
    .digest('base64url');
  return `od1.${body}.${sig}`;
}

export function verifySignedDeveloperPayload(
  payload: string | undefined | null,
  expected?: { userId?: string; planId?: string; provider?: PaymentGatewayId }
): { valid: boolean; claims?: DeveloperPayloadClaims; reason?: string } {
  if (!payload || typeof payload !== 'string') {
    return { valid: false, reason: 'missing_payload' };
  }
  const parts = payload.trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'od1') {
    return { valid: false, reason: 'malformed_payload' };
  }
  const [, body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', PAYLOAD_HMAC_SECRET)
    .update(body)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, reason: 'invalid_signature' };
  }

  try {
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as DeveloperPayloadClaims;
    if (!claims?.iid || !claims?.uid || !claims?.pid || typeof claims.exp !== 'number') {
      return { valid: false, reason: 'incomplete_claims' };
    }
    if (Math.floor(Date.now() / 1000) > claims.exp) {
      return { valid: false, reason: 'expired_payload' };
    }
    if (expected?.userId && claims.uid !== expected.userId) {
      return { valid: false, reason: 'user_mismatch' };
    }
    if (expected?.planId && claims.pid !== expected.planId) {
      return { valid: false, reason: 'plan_mismatch' };
    }
    if (expected?.provider && claims.prv !== expected.provider) {
      return { valid: false, reason: 'provider_mismatch' };
    }
    return { valid: true, claims };
  } catch {
    return { valid: false, reason: 'decode_error' };
  }
}

export function isSandboxBillingAllowed(): boolean {
  if (process.env.ALLOW_SANDBOX_BILLING === 'true') return true;
  if (process.env.ALLOW_SANDBOX_BILLING === 'false') return false;
  return !IS_PRODUCTION;
}

export function getPaymentGatewayStatus() {
  const bazaarConfigured = Boolean(
    (process.env.BAZAAR_CLIENT_ID || '').trim() &&
      (process.env.BAZAAR_CLIENT_SECRET || '').trim() &&
      (process.env.BAZAAR_REFRESH_TOKEN || '').trim()
  );
  const myketConfigured = Boolean((process.env.MYKET_ACCESS_TOKEN || '').trim());
  const zarinpalConfigured = Boolean((process.env.ZARINPAL_MERCHANT_ID || '').trim());
  const zarinpalSandbox = process.env.ZARINPAL_SANDBOX === 'true' || !IS_PRODUCTION;

  return {
    bazaarConfigured,
    myketConfigured,
    zarinpalConfigured,
    zarinpalSandbox,
    sandboxBillingAllowed: isSandboxBillingAllowed(),
    packageName: (process.env.BAZAAR_PACKAGE_NAME || 'ir.ostaddana.math3').trim(),
  };
}

async function getBazaarAccessToken(): Promise<string> {
  if (bazaarAccessTokenCache && Date.now() < bazaarAccessTokenCache.expiresAtMs - 30_000) {
    return bazaarAccessTokenCache.token;
  }

  const clientId = (process.env.BAZAAR_CLIENT_ID || '').trim();
  const clientSecret = (process.env.BAZAAR_CLIENT_SECRET || '').trim();
  const refreshToken = (process.env.BAZAAR_REFRESH_TOKEN || '').trim();

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error('BAZAAR_NOT_CONFIGURED');
  }

  const form = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
  });

  const res = await fetch('https://pardakht.cafebazaar.ir/devapi/v2/auth/token/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });

  const data = await res.json();
  if (!res.ok || !data?.access_token) {
    throw new Error(data?.error_description || 'خطا در دریافت توکن دسترسی از سرور کافه‌بازار');
  }

  const expiresInSec = Number(data.expires_in) || 3600;
  bazaarAccessTokenCache = {
    token: data.access_token,
    expiresAtMs: Date.now() + expiresInSec * 1000,
  };
  return data.access_token;
}

export async function verifyBazaarPurchase(params: {
  sku: string;
  purchaseToken: string;
  billingType: BillingType;
}): Promise<StoreVerifyResult> {
  const status = getPaymentGatewayStatus();
  const token = params.purchaseToken.trim();

  if (!status.bazaarConfigured) {
    if (isSandboxBillingAllowed() && token.startsWith('sandbox_bazaar_')) {
      return {
        valid: true,
        mode: 'sandbox',
        orderId: `BZ-SANDBOX-${Date.now()}`,
        gatewayRefId: token,
        consumed: params.billingType === 'consumable',
      };
    }
    return {
      valid: false,
      mode: 'live',
      statusCode: 503,
      error: 'احراز هویت سرور کافه‌بازار هنوز در تنظیمات محیطی فعال نشده است.',
    };
  }

  try {
    const accessToken = await getBazaarAccessToken();
    const pkg = (process.env.BAZAAR_PACKAGE_NAME || 'ir.ostaddana.math3').trim();
    const encodedSku = encodeURIComponent(params.sku);
    const encodedTok = encodeURIComponent(token);

    const url =
      params.billingType === 'subscription'
        ? `https://pardakht.cafebazaar.ir/devapi/v2/api/applications/${pkg}/subscriptions/${encodedSku}/purchases/${encodedTok}/?access_token=${encodeURIComponent(accessToken)}`
        : `https://pardakht.cafebazaar.ir/devapi/v2/api/validate/${pkg}/inapp/${encodedSku}/purchases/${encodedTok}/?access_token=${encodeURIComponent(accessToken)}`;

    const res = await fetch(url, { method: 'GET' });
    const data = await res.json();

    if (!res.ok) {
      return {
        valid: false,
        mode: 'live',
        statusCode: res.status === 404 ? 400 : 502,
        error: data?.error_description || data?.error || 'رسید خرید در سرور کافه‌بازار تایید نشد.',
      };
    }

    // Cafe Bazaar: purchaseState === 0 means purchased (1 = refunded/canceled)
    if (typeof data.purchaseState === 'number' && data.purchaseState !== 0) {
      return {
        valid: false,
        mode: 'live',
        statusCode: 402,
        error: 'این تراکنش در کافه‌بازار لغو یا بازپرداخت شده است.',
      };
    }

    // Subscription expiry check when Cafe Bazaar returns validUntilTimestampMsec
    if (data.validUntilTimestampMsec && Number(data.validUntilTimestampMsec) < Date.now()) {
      return {
        valid: false,
        mode: 'live',
        statusCode: 402,
        error: 'مهلت این اشتراک در کافه‌بازار به پایان رسیده است.',
      };
    }

    return {
      valid: true,
      mode: 'live',
      orderId: data.orderId || `BZ-${token.slice(0, 12)}`,
      gatewayRefId: token,
      purchaseTimeMillis: Number(data.purchaseTime) || Date.now(),
      consumed: data.consumptionState === 0,
    };
  } catch (err: any) {
    return {
      valid: false,
      mode: 'live',
      statusCode: 502,
      error: err?.message || 'خطا در ارتباط با وب‌سرویس کافه‌بازار',
    };
  }
}

export async function verifyMyketPurchase(params: {
  sku: string;
  purchaseToken: string;
  billingType: BillingType;
}): Promise<StoreVerifyResult> {
  const status = getPaymentGatewayStatus();
  const token = params.purchaseToken.trim();

  if (!status.myketConfigured) {
    if (isSandboxBillingAllowed() && token.startsWith('sandbox_myket_')) {
      return {
        valid: true,
        mode: 'sandbox',
        orderId: `MK-SANDBOX-${Date.now()}`,
        gatewayRefId: token,
        consumed: params.billingType === 'consumable',
      };
    }
    return {
      valid: false,
      mode: 'live',
      statusCode: 503,
      error: 'توکن وب‌سرویس مایکت (MYKET_ACCESS_TOKEN) در سرور تنظیم نشده است.',
    };
  }

  try {
    const pkg = (process.env.MYKET_PACKAGE_NAME || 'ir.ostaddana.math3').trim();
    const myketToken = (process.env.MYKET_ACCESS_TOKEN || '').trim();
    const resourceType = params.billingType === 'subscription' ? 'subscriptions' : 'products';
    const url = `https://developer.myket.ir/api/applications/${pkg}/purchases/${resourceType}/${encodeURIComponent(
      params.sku
    )}/tokens/${encodeURIComponent(token)}`;

    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'X-Access-Token': myketToken,
        Accept: 'application/json',
      },
    });
    const data = await res.json();

    if (!res.ok) {
      return {
        valid: false,
        mode: 'live',
        statusCode: res.status === 404 ? 400 : 502,
        error: data?.message || 'رسید خرید از سوی سرور مایکت تایید نشد.',
      };
    }

    if (typeof data.purchaseState === 'number' && data.purchaseState !== 0) {
      return {
        valid: false,
        mode: 'live',
        statusCode: 402,
        error: 'این سفارش در مایکت لغو یا مسترد شده است.',
      };
    }

    return {
      valid: true,
      mode: 'live',
      orderId: data.orderId || `MK-${token.slice(0, 12)}`,
      gatewayRefId: token,
      purchaseTimeMillis: Number(data.purchaseTime) || Date.now(),
      consumed: data.consumptionState === 0,
    };
  } catch (err: any) {
    return {
      valid: false,
      mode: 'live',
      statusCode: 502,
      error: err?.message || 'خطا در ارتباط با سرور مایکت',
    };
  }
}

export async function requestZarinpalPayment(params: {
  amountRial: number;
  description: string;
  callbackUrl: string;
  mobile?: string;
}): Promise<{ success: boolean; authority?: string; redirectUrl?: string; mode: 'live' | 'sandbox'; error?: string }> {
  const status = getPaymentGatewayStatus();

  if (!status.zarinpalConfigured) {
    if (isSandboxBillingAllowed()) {
      const mockAuthority = `A000000000000000000000000000${Date.now().toString().slice(-8)}`;
      const sep = params.callbackUrl.includes('?') ? '&' : '?';
      return {
        success: true,
        mode: 'sandbox',
        authority: mockAuthority,
        redirectUrl: `${params.callbackUrl}${sep}Authority=${encodeURIComponent(mockAuthority)}&Status=OK&sandbox=1`,
      };
    }
    return {
      success: false,
      mode: 'live',
      error: 'شناسه پذیرنده زرین‌پال (ZARINPAL_MERCHANT_ID) در سرور تنظیم نشده است.',
    };
  }

  const host = status.zarinpalSandbox ? 'https://sandbox.zarinpal.com' : 'https://api.zarinpal.com';
  const startPayHost = status.zarinpalSandbox
    ? 'https://sandbox.zarinpal.com/pg/StartPay'
    : 'https://www.zarinpal.com/pg/StartPay';

  try {
    const res = await fetch(`${host}/pg/v4/payment/request.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        merchant_id: (process.env.ZARINPAL_MERCHANT_ID || '').trim(),
        amount: params.amountRial,
        callback_url: params.callbackUrl,
        description: params.description,
        metadata: params.mobile ? { mobile: params.mobile } : undefined,
      }),
    });

    const data = await res.json();
    const authority = data?.data?.authority;
    if (res.ok && data?.data?.code === 100 && authority) {
      return {
        success: true,
        mode: status.zarinpalSandbox ? 'sandbox' : 'live',
        authority,
        redirectUrl: `${startPayHost}/${authority}`,
      };
    }

    return {
      success: false,
      mode: status.zarinpalSandbox ? 'sandbox' : 'live',
      error: data?.errors?.message || 'ایجاد تراکنش در درگاه زرین‌پال ناموفق بود.',
    };
  } catch (err: any) {
    return {
      success: false,
      mode: status.zarinpalSandbox ? 'sandbox' : 'live',
      error: err?.message || 'خطا در اتصال به درگاه زرین‌پال',
    };
  }
}

export async function verifyZarinpalPayment(params: {
  authority: string;
  expectedAmountRial: number;
}): Promise<StoreVerifyResult> {
  const status = getPaymentGatewayStatus();

  if (!status.zarinpalConfigured) {
    if (isSandboxBillingAllowed() && params.authority.startsWith('A000')) {
      return {
        valid: true,
        mode: 'sandbox',
        gatewayRefId: `ZP-SANDBOX-${Date.now().toString().slice(-6)}`,
        orderId: params.authority,
      };
    }
    return {
      valid: false,
      mode: 'live',
      statusCode: 503,
      error: 'درگاه زرین‌پال روی سرور پیکربندی نشده است.',
    };
  }

  const host = status.zarinpalSandbox ? 'https://sandbox.zarinpal.com' : 'https://api.zarinpal.com';
  try {
    const res = await fetch(`${host}/pg/v4/payment/verify.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        merchant_id: (process.env.ZARINPAL_MERCHANT_ID || '').trim(),
        amount: params.expectedAmountRial,
        authority: params.authority.trim(),
      }),
    });

    const data = await res.json();
    const code = data?.data?.code;
    if (res.ok && (code === 100 || code === 101)) {
      return {
        valid: true,
        mode: status.zarinpalSandbox ? 'sandbox' : 'live',
        gatewayRefId: String(data.data.ref_id || params.authority),
        orderId: params.authority,
      };
    }

    return {
      valid: false,
      mode: status.zarinpalSandbox ? 'sandbox' : 'live',
      statusCode: 402,
      error: data?.errors?.message || 'تایید تراکنش توسط زرین‌پال انجام نشد.',
    };
  } catch (err: any) {
    return {
      valid: false,
      mode: status.zarinpalSandbox ? 'sandbox' : 'live',
      statusCode: 502,
      error: err?.message || 'خطا در استعلام وضعیت تراکنش از زرین‌پال',
    };
  }
}

export function resolvePlanSku(plan: PricingPlan, provider: PaymentGatewayId): string {
  switch (provider) {
    case 'bazaar':
      return plan.skuBazaar;
    case 'myket':
      return plan.skuMyket;
    case 'zarinpal':
      return plan.zarinpalSku;
    default:
      return plan.id;
  }
}
