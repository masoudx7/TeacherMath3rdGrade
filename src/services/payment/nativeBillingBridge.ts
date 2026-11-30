import { Capacitor, registerPlugin } from '@capacitor/core';
import { apiUrl } from '../../utils/apiConfig';
import { BillingType, SubscriptionPlanId } from '../../types';
import {
  PaymentProviderId,
  PendingPurchaseReceipt,
  StoreGatewayAvailability,
} from './types';

interface StoreBillingNativePlugin {
  isMarketAvailable(): Promise<{
    bazaarInstalled: boolean;
    myketInstalled: boolean;
    bazaarBillingSupported: boolean;
    myketBillingSupported: boolean;
  }>;
  purchase(options: {
    market: 'bazaar' | 'myket';
    sku: string;
    itemType: 'inapp' | 'subs';
    developerPayload: string;
  }): Promise<{
    market: 'bazaar' | 'myket';
    sku: string;
    purchaseToken: string;
    orderId: string;
    developerPayload: string;
    purchaseTime: number;
    rawPurchaseData: string;
    signature: string;
  }>;
  getPurchases(options: { market: 'bazaar' | 'myket' }): Promise<{
    purchases: Array<{
      provider: 'bazaar' | 'myket';
      sku: string;
      purchaseToken: string;
      orderId?: string;
      developerPayload?: string;
      signature?: string;
    }>;
  }>;
  consumePurchase(options: {
    market: 'bazaar' | 'myket';
    purchaseToken: string;
  }): Promise<{ consumed: boolean; responseCode: number }>;
}

const StoreBilling = registerPlugin<StoreBillingNativePlugin>('StoreBilling');

const PENDING_RECEIPTS_KEY = 'ostad_dana_pending_purchases_v1';

export function getPendingReceipts(): PendingPurchaseReceipt[] {
  try {
    const raw = localStorage.getItem(PENDING_RECEIPTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePendingReceipt(receipt: PendingPurchaseReceipt): void {
  try {
    const existing = getPendingReceipts().filter((r) => r.purchaseToken !== receipt.purchaseToken);
    existing.unshift(receipt);
    localStorage.setItem(PENDING_RECEIPTS_KEY, JSON.stringify(existing.slice(0, 20)));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function removePendingReceipt(purchaseToken: string): void {
  try {
    const filtered = getPendingReceipts().filter((r) => r.purchaseToken !== purchaseToken);
    localStorage.setItem(PENDING_RECEIPTS_KEY, JSON.stringify(filtered));
  } catch {
    // Ignore storage errors
  }
}

export async function detectStoreAvailability(): Promise<StoreGatewayAvailability> {
  const isNativeAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

  let nativeInfo = {
    bazaarInstalled: false,
    bazaarBillingSupported: false,
    myketInstalled: false,
    myketBillingSupported: false,
  };

  if (isNativeAndroid) {
    try {
      nativeInfo = await StoreBilling.isMarketAvailable();
    } catch {
      // Plugin unavailable in custom build; degrade gracefully
    }
  }

  let serverInfo = {
    bazaarConfigured: false,
    myketConfigured: false,
    zarinpalConfigured: false,
    sandboxBillingAllowed: false,
  };

  try {
    const res = await fetch(apiUrl('/api/payments/status'));
    if (res.ok) {
      const json = await res.json();
      serverInfo = {
        bazaarConfigured: Boolean(json.bazaarConfigured),
        myketConfigured: Boolean(json.myketConfigured),
        zarinpalConfigured: Boolean(json.zarinpalConfigured),
        sandboxBillingAllowed: Boolean(json.sandboxBillingAllowed),
      };
    }
  } catch {
    // Offline fallback
  }

  let recommendedProvider: PaymentProviderId = 'zarinpal';
  if (nativeInfo.bazaarInstalled && nativeInfo.bazaarBillingSupported) {
    recommendedProvider = 'bazaar';
  } else if (nativeInfo.myketInstalled && nativeInfo.myketBillingSupported) {
    recommendedProvider = 'myket';
  } else if (!isNativeAndroid) {
    recommendedProvider = serverInfo.zarinpalConfigured || serverInfo.sandboxBillingAllowed ? 'zarinpal' : 'bazaar';
  }

  return {
    isNativeAndroid,
    bazaarInstalled: nativeInfo.bazaarInstalled,
    bazaarBillingSupported: nativeInfo.bazaarBillingSupported,
    myketInstalled: nativeInfo.myketInstalled,
    myketBillingSupported: nativeInfo.myketBillingSupported,
    bazaarServerConfigured: serverInfo.bazaarConfigured,
    myketServerConfigured: serverInfo.myketConfigured,
    zarinpalServerConfigured: serverInfo.zarinpalConfigured,
    sandboxBillingAllowed: serverInfo.sandboxBillingAllowed,
    recommendedProvider,
  };
}

export async function launchNativeStorePurchase(params: {
  market: 'bazaar' | 'myket';
  sku: string;
  planId: SubscriptionPlanId;
  billingType: BillingType;
  developerPayload: string;
}) {
  if (!Capacitor.isNativePlatform()) {
    const err = new Error('پرداخت مستقیم مارکت فقط در اپلیکیشن اندروید فعال است.');
    (err as any).code = 'WEB_ENVIRONMENT';
    throw err;
  }

  // Note: Cafe Bazaar & Myket commonly manage time-based SKUs as 'inapp' unless subscription billing is enabled
  const itemType: 'inapp' | 'subs' = params.billingType === 'subscription' ? 'subs' : 'inapp';
  const result = await StoreBilling.purchase({
    market: params.market,
    sku: params.sku,
    itemType,
    developerPayload: params.developerPayload,
  });

  savePendingReceipt({
    id: `pend_${Date.now()}`,
    provider: params.market,
    planId: params.planId,
    sku: result.sku || params.sku,
    purchaseToken: result.purchaseToken,
    orderId: result.orderId,
    developerPayload: result.developerPayload || params.developerPayload,
    billingType: params.billingType,
    createdAt: new Date().toISOString(),
  });

  return result;
}

export async function consumeNativePurchaseSafe(
  market: 'bazaar' | 'myket',
  purchaseToken: string
): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const res = await StoreBilling.consumePurchase({ market, purchaseToken });
    return Boolean(res?.consumed);
  } catch {
    return false;
  }
}

export async function queryAllNativePurchases(): Promise<
  Array<{
    provider: 'bazaar' | 'myket';
    sku: string;
    purchaseToken: string;
    orderId?: string;
    developerPayload?: string;
  }>
> {
  if (!Capacitor.isNativePlatform()) return [];
  const collected: Array<{
    provider: 'bazaar' | 'myket';
    sku: string;
    purchaseToken: string;
    orderId?: string;
    developerPayload?: string;
  }> = [];

  for (const market of ['bazaar', 'myket'] as const) {
    try {
      const res = await StoreBilling.getPurchases({ market });
      if (Array.isArray(res?.purchases)) {
        collected.push(...res.purchases);
      }
    } catch {
      // Skip market if not installed
    }
  }

  return collected;
}
