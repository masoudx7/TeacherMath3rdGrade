import { apiUrl } from '../../utils/apiConfig';
import { getAuthHeaders } from '../../utils/authSession';
import { findPricingPlanById } from '../../data/pricingPlans';
import { BillingType, StudentProfile, SubscriptionPlanId } from '../../types';
import {
  consumeNativePurchaseSafe,
  detectStoreAvailability,
  getPendingReceipts,
  launchNativeStorePurchase,
  queryAllNativePurchases,
  removePendingReceipt,
} from './nativeBillingBridge';
import {
  CreatePurchaseResult,
  PaymentProvider,
  PaymentProviderId,
  VerifyPurchasePayload,
  VerifyPurchaseResult,
} from './types';

async function createServerPaymentIntent(
  planId: SubscriptionPlanId,
  provider: PaymentProviderId,
  couponCode?: string
) {
  const res = await fetch(apiUrl('/api/payments/intent'), {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ planId, provider, couponCode }),
  });
  const data = await res.json();
  return { ok: res.ok, status: res.status, data };
}

async function verifyOnServer(payload: VerifyPurchasePayload): Promise<VerifyPurchaseResult> {
  try {
    const res = await fetch(apiUrl('/api/payments/verify'), {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      return { success: false, error: data?.error || 'تایید خرید توسط سرور انجام نشد.' };
    }
    return {
      success: true,
      alreadyProcessed: Boolean(data.alreadyProcessed),
      planId: data.transaction?.planId || payload.planId,
      profile: data.profile,
    };
  } catch {
    return {
      success: false,
      error: 'اتصال اینترنت برقرار نشد. رسید خرید شما ذخیره شده و با اتصال مجدد قابل بازیابی است.',
    };
  }
}

class StoreInAppBillingProvider implements PaymentProvider {
  id: 'bazaar' | 'myket';

  constructor(market: 'bazaar' | 'myket') {
    this.id = market;
  }

  private getMarketTitle(): string {
    return this.id === 'bazaar' ? 'کافه‌بازار' : 'مایکت';
  }

  private getAltMarket(): 'bazaar' | 'myket' {
    return this.id === 'bazaar' ? 'myket' : 'bazaar';
  }

  async createPurchase(
    planId: SubscriptionPlanId,
    _userId: string,
    couponCode?: string
  ): Promise<CreatePurchaseResult> {
    const plan = findPricingPlanById(planId);
    const billingType: BillingType = plan?.billingType || 'subscription';
    const availability = await detectStoreAvailability();
    const isInstalled =
      this.id === 'bazaar' ? availability.bazaarInstalled : availability.myketInstalled;
    const isAltInstalled =
      this.id === 'bazaar' ? availability.myketInstalled : availability.bazaarInstalled;

    // 1. Create server-authoritative signed intent
    const intentRes = await createServerPaymentIntent(planId, this.id, couponCode);
    if (!intentRes.ok) {
      if (intentRes.status === 401) {
        return {
          status: 'error',
          provider: this.id,
          errorCode: 'AUTH_REQUIRED',
          message: 'برای حفظ دائمی اشتراک، ابتدا با شماره موبایل وارد حساب کاربری شوید.',
        };
      }
      return {
        status: 'error',
        provider: this.id,
        message: intentRes.data?.error || 'خطا در آماده‌سازی پیش‌فاکتور پرداخت.',
      };
    }

    const { intentId, sku, developerPayload } = intentRes.data;

    // 2. If running on web or selected store isn't installed on Android, propose clean fallback
    if (!availability.isNativeAndroid || !isInstalled) {
      if (availability.sandboxBillingAllowed && !availability.isNativeAndroid) {
        return {
          status: 'sandbox_ready',
          provider: this.id,
          sku,
          intentId,
          message: `${this.getMarketTitle()} در نسخه وب فعال نیست؛ می‌توانید پرداخت آزمایشی یا درگاه زرین‌پال را انتخاب کنید.`,
          fallbackProvider: 'zarinpal',
        };
      }

      const altMarket = this.getAltMarket();
      const suggested: PaymentProviderId = isAltInstalled ? altMarket : 'zarinpal';
      return {
        status: 'fallback_required',
        provider: this.id,
        sku,
        intentId,
        fallbackProvider: suggested,
        errorCode: availability.isNativeAndroid ? 'MARKET_NOT_INSTALLED' : 'WEB_ENVIRONMENT',
        message: availability.isNativeAndroid
          ? `اپلیکیشن ${this.getMarketTitle()} روی گوشی نصب نیست. می‌توانید از ${
              suggested === 'zarinpal' ? 'درگاه بانکی زرین‌پال' : 'مایکت/کافه‌بازار'
            } استفاده کنید.`
          : `پرداخت درون‌برنامه‌ای ${this.getMarketTitle()} مخصوص نسخه اندروید است. در مرورگر از درگاه زرین‌پال استفاده کنید.`,
      };
    }

    // 3. Launch native Cafe Bazaar / Myket billing sheet
    try {
      const nativeReceipt = await launchNativeStorePurchase({
        market: this.id,
        sku,
        planId,
        billingType,
        developerPayload,
      });

      const verifyRes = await verifyOnServer({
        provider: this.id,
        planId,
        sku: nativeReceipt.sku || sku,
        purchaseToken: nativeReceipt.purchaseToken,
        developerPayload: nativeReceipt.developerPayload || developerPayload,
        intentId,
      });

      if (!verifyRes.success) {
        return {
          status: 'error',
          provider: this.id,
          sku,
          intentId,
          message:
            verifyRes.error ||
            'خرید انجام شد اما تایید با سرور با خطا مواجه شد. از دکمه «بازیابی خریدهای قبلی» استفاده کنید.',
        };
      }

      if (billingType === 'consumable') {
        await consumeNativePurchaseSafe(this.id, nativeReceipt.purchaseToken);
      }
      removePendingReceipt(nativeReceipt.purchaseToken);

      return {
        status: 'verified',
        provider: this.id,
        sku,
        intentId,
        profile: verifyRes.profile,
        message: 'پرداخت با موفقیت تایید شد و حساب شما ارتقا یافت! 🌟',
      };
    } catch (err: any) {
      const code = err?.code || 'PURCHASE_FAILED';
      if (code === 'USER_CANCELED') {
        return {
          status: 'canceled',
          provider: this.id,
          sku,
          errorCode: code,
          message: 'پرداخت توسط شما لغو شد. هیچ مبلغی کسر نشده است.',
        };
      }
      if (code === 'ITEM_ALREADY_OWNED') {
        return {
          status: 'fallback_required',
          provider: this.id,
          sku,
          errorCode: code,
          message: 'این اشتراک قبلاً در حساب مارکت شما خریداری شده است. دکمه «بازیابی خریدهای قبلی» را بزنید.',
        };
      }
      return {
        status: 'fallback_required',
        provider: this.id,
        sku,
        fallbackProvider: isAltInstalled ? this.getAltMarket() : 'zarinpal',
        errorCode: code,
        message:
          err?.message ||
          `درگاه ${this.getMarketTitle()} در دسترس نیست. می‌توانید از درگاه جایگزین زرین‌پال استفاده کنید.`,
      };
    }
  }

  async verifyPurchase(payload: VerifyPurchasePayload): Promise<VerifyPurchaseResult> {
    return verifyOnServer({ ...payload, provider: this.id });
  }
}

export class BazaarPaymentProvider extends StoreInAppBillingProvider {
  constructor() {
    super('bazaar');
  }
}

export class MyketPaymentProvider extends StoreInAppBillingProvider {
  constructor() {
    super('myket');
  }
}

export class ZarinpalPaymentProvider implements PaymentProvider {
  id: PaymentProviderId = 'zarinpal';

  async createPurchase(
    planId: SubscriptionPlanId,
    _userId: string,
    couponCode?: string
  ): Promise<CreatePurchaseResult> {
    const intentRes = await createServerPaymentIntent(planId, 'zarinpal', couponCode);
    if (!intentRes.ok) {
      if (intentRes.status === 401) {
        return {
          status: 'error',
          provider: 'zarinpal',
          errorCode: 'AUTH_REQUIRED',
          message: 'برای خرید از درگاه بانکی، ابتدا با شماره موبایل خود وارد شوید.',
        };
      }
      return {
        status: 'fallback_required',
        provider: 'zarinpal',
        message:
          intentRes.data?.error ||
          'درگاه زرین‌پال در حال حاضر در دسترس نیست. می‌توانید از کافه‌بازار یا مایکت اقدام کنید.',
      };
    }

    return {
      status: 'redirect_ready',
      provider: 'zarinpal',
      sku: intentRes.data.sku,
      intentId: intentRes.data.intentId,
      authority: intentRes.data.authority,
      redirectUrl: intentRes.data.redirectUrl,
      message: 'پیش‌فاکتور آماده شد. برای تکمیل پرداخت به درگاه امن بانکی منتقل شوید.',
    };
  }

  async verifyPurchase(payload: VerifyPurchasePayload): Promise<VerifyPurchaseResult> {
    return verifyOnServer({ ...payload, provider: 'zarinpal' });
  }
}

export class ManualPaymentProvider implements PaymentProvider {
  id: PaymentProviderId = 'manual';

  async createPurchase(
    planId: SubscriptionPlanId,
    _userId: string,
    couponCode?: string
  ): Promise<CreatePurchaseResult> {
    const intentRes = await createServerPaymentIntent(planId, 'manual', couponCode);
    if (!intentRes.ok) {
      return {
        status: 'error',
        provider: 'manual',
        message: intentRes.data?.error || 'حالت پرداخت آزمایشی غیرفعال است.',
      };
    }

    const verifyRes = await verifyOnServer({
      provider: 'manual',
      planId,
      sku: intentRes.data.sku,
      purchaseToken: `sandbox_manual_${Date.now()}`,
      developerPayload: intentRes.data.developerPayload,
      intentId: intentRes.data.intentId,
    });

    if (!verifyRes.success) {
      return {
        status: 'error',
        provider: 'manual',
        message: verifyRes.error,
      };
    }

    return {
      status: 'verified',
      provider: 'manual',
      sku: intentRes.data.sku,
      intentId: intentRes.data.intentId,
      profile: verifyRes.profile,
      message: 'تراکنش آزمایشی با موفقیت ثبت و اشتراک فعال شد.',
    };
  }

  async verifyPurchase(payload: VerifyPurchasePayload): Promise<VerifyPurchaseResult> {
    return verifyOnServer({ ...payload, provider: 'manual' });
  }
}

export async function restoreAndFlushPurchases(): Promise<{
  success: boolean;
  restoredCount: number;
  alreadyProcessedCount: number;
  profile?: StudentProfile;
  error?: string;
}> {
  const pending = getPendingReceipts();
  const nativePurchases = await queryAllNativePurchases();

  const mergedMap = new Map<
    string,
    {
      provider: 'bazaar' | 'myket';
      planId?: SubscriptionPlanId;
      sku: string;
      purchaseToken: string;
      developerPayload?: string;
      billingType?: BillingType;
    }
  >();

  for (const item of pending) {
    mergedMap.set(`${item.provider}:${item.purchaseToken}`, {
      provider: item.provider,
      planId: item.planId,
      sku: item.sku,
      purchaseToken: item.purchaseToken,
      developerPayload: item.developerPayload,
      billingType: item.billingType,
    });
  }

  for (const item of nativePurchases) {
    const key = `${item.provider}:${item.purchaseToken}`;
    if (!mergedMap.has(key)) {
      mergedMap.set(key, {
        provider: item.provider,
        sku: item.sku,
        purchaseToken: item.purchaseToken,
        developerPayload: item.developerPayload,
      });
    }
  }

  const purchases = Array.from(mergedMap.values());
  if (purchases.length === 0) {
    return { success: true, restoredCount: 0, alreadyProcessedCount: 0 };
  }

  try {
    const res = await fetch(apiUrl('/api/payments/restore'), {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ purchases }),
    });
    const data = await res.json();
    if (!res.ok) {
      return {
        success: false,
        restoredCount: 0,
        alreadyProcessedCount: 0,
        error: data?.error || 'خطا در بازیابی خریدهای قبلی',
      };
    }

    for (const p of purchases) {
      if (p.billingType === 'consumable') {
        await consumeNativePurchaseSafe(p.provider, p.purchaseToken);
      }
      removePendingReceipt(p.purchaseToken);
    }

    return {
      success: true,
      restoredCount: data.restoredCount || 0,
      alreadyProcessedCount: data.alreadyProcessedCount || 0,
      profile: data.profile,
    };
  } catch {
    return {
      success: false,
      restoredCount: 0,
      alreadyProcessedCount: 0,
      error: 'عدم دسترسی به اینترنت برای بازیابی خریدها',
    };
  }
}

export function getPaymentProvider(providerId: PaymentProviderId): PaymentProvider {
  switch (providerId) {
    case 'bazaar':
      return new BazaarPaymentProvider();
    case 'myket':
      return new MyketPaymentProvider();
    case 'zarinpal':
      return new ZarinpalPaymentProvider();
    case 'manual':
    default:
      return new ManualPaymentProvider();
  }
}
