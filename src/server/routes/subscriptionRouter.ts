import crypto from 'crypto';
import express from 'express';
import { DISCOUNT_COUPONS, PRICING_PLANS, findPricingPlanById, findPricingPlanBySku } from '../../data/pricingPlans';
import { paymentStore, PaymentGatewayId, VerifiedTransactionRecord, buildReceiptKey } from '../../services/paymentStore';
import {
  createSignedDeveloperPayload,
  getPaymentGatewayStatus,
  isSandboxBillingAllowed,
  requestZarinpalPayment,
  resolvePlanSku,
  verifyBazaarPurchase,
  verifyMyketPurchase,
  verifySignedDeveloperPayload,
  verifyZarinpalPayment,
} from '../../services/storeVerifier';
import { userStore } from '../../services/userStore';
import { activatePlan } from '../../utils/subscriptionManager';
import {
  ADMIN_SECRET,
  IS_PRODUCTION,
  getOrCreateStoredProfile,
  isValidAdminSecretHeader,
  requireStudentAuth,
} from '../authMiddleware';

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildZarinpalCallbackHtml(params: {
  ok: boolean;
  title: string;
  message: string;
  refId?: string;
  planTitle?: string;
}): string {
  const safeTitle = escapeHtml(params.title);
  const safeMessage = escapeHtml(params.message);
  const safeRef = params.refId ? escapeHtml(params.refId) : '';
  const safePlan = params.planTitle ? escapeHtml(params.planTitle) : '';
  const appReturnUrl = params.ok
    ? 'ir.ostaddana.math3://payment-result?status=success'
    : 'ir.ostaddana.math3://payment-result?status=failed';

  return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    body { font-family: Tahoma, sans-serif; background: #FBF6EC; color: #26354D; margin: 0; padding: 24px; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    .card { max-width: 420px; width: 100%; background: #fff; border-radius: 24px; padding: 28px; box-shadow: 0 12px 32px rgba(38,53,77,0.12); text-align: center; border: 2px solid ${params.ok ? '#34D399' : '#FBBF24'}; }
    .icon { font-size: 48px; margin-bottom: 12px; }
    h1 { font-size: 20px; margin: 0 0 10px; }
    p { font-size: 14px; line-height: 1.8; color: #475569; margin: 0 0 16px; }
    .meta { background: #F8FAFC; border-radius: 12px; padding: 12px; font-size: 12px; color: #334155; margin-bottom: 18px; }
    .btn { display: inline-block; text-decoration: none; background: ${params.ok ? '#059669' : '#D97706'}; color: #fff; padding: 12px 22px; border-radius: 14px; font-weight: bold; font-size: 14px; margin: 4px; }
    .btn-sec { background: #E2E8F0; color: #1E293B; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">${params.ok ? '🌟' : '⚠️'}</div>
    <h1>${safeTitle}</h1>
    <p>${safeMessage}</p>
    ${safeRef || safePlan ? `<div class="meta">${safePlan ? `<div>طرح: <strong>${safePlan}</strong></div>` : ''}${safeRef ? `<div>کد پیگیری: <strong>${safeRef}</strong></div>` : ''}</div>` : ''}
    <div>
      <a class="btn" href="${appReturnUrl}">بازگشت به اپلیکیشن استاد دانا</a>
      <a class="btn btn-sec" href="/">نسخه وب</a>
    </div>
  </div>
</body>
</html>`;
}

async function verifyAndApplyStorePurchase(params: {
  userId: string;
  provider: PaymentGatewayId;
  planId?: string;
  sku?: string;
  purchaseToken?: string;
  authority?: string;
  developerPayload?: string;
  intentId?: string;
  requireDeveloperPayloadOrIntent?: boolean;
}): Promise<{
  ok: boolean;
  statusCode: number;
  error?: string;
  alreadyProcessed?: boolean;
  transaction?: VerifiedTransactionRecord;
  profile?: any;
}> {
  const { userId, provider, requireDeveloperPayloadOrIntent = false } = params;
  let plan = params.planId ? findPricingPlanById(params.planId) : undefined;
  if (!plan && params.sku) {
    plan = findPricingPlanBySku(params.sku);
  }
  if (!plan || plan.id === 'free') {
    return { ok: false, statusCode: 400, error: 'طرح یا شناسه محصول معتبر نیست.' };
  }

  const rawTokenOrRef = (params.purchaseToken || params.authority || '').trim();
  if (!rawTokenOrRef) {
    return { ok: false, statusCode: 400, error: 'توکن یا کد پیگیری تراکنش ارسال نشده است.' };
  }

  // ۱. بررسی ضد تکرار / سرقت رسید پیش از هر چیز (پاسخ 409 برای حساب غیر یا 200 idempotent برای مالک)
  const receiptKey = buildReceiptKey(provider, rawTokenOrRef);
  const existingTx = await paymentStore.getVerifiedByReceiptKey(receiptKey);
  if (existingTx) {
    if (existingTx.userId !== userId) {
      return {
        ok: false,
        statusCode: 409,
        error: 'این رسید خرید قبلاً برای حساب کاربری دیگری ثبت شده است.',
      };
    }
    const existingProfile = await getOrCreateStoredProfile(userId);
    return {
      ok: true,
      statusCode: 200,
      alreadyProcessed: true,
      transaction: existingTx,
      profile: existingProfile,
    };
  }

  const resolvedSku = resolvePlanSku(plan, provider);
  let matchedIntent = params.intentId ? await paymentStore.getIntent(params.intentId) : null;
  let payloadVerified = false;

  if (params.developerPayload) {
    const payloadCheck = verifySignedDeveloperPayload(params.developerPayload, {
      userId,
      planId: plan.id,
      provider,
    });
    if (!payloadCheck.valid) {
      return {
        ok: false,
        statusCode: 403,
        error: 'امضای امنیتی رسید خرید نامعتبر است یا متعلق به این حساب کاربری نیست.',
      };
    }
    payloadVerified = true;
    if (!matchedIntent && payloadCheck.claims?.iid) {
      matchedIntent = await paymentStore.getIntent(payloadCheck.claims.iid);
    }
  }

  if (matchedIntent) {
    if (
      matchedIntent.userId !== userId ||
      matchedIntent.planId !== plan.id ||
      matchedIntent.provider !== provider
    ) {
      return {
        ok: false,
        statusCode: 403,
        error: 'پیش‌فاکتور انتخاب‌شده با حساب کاربری، طرح یا درگاه پرداخت مطابقت ندارد.',
      };
    }
    if (
      matchedIntent.status === 'expired' ||
      (matchedIntent.expiresAt && new Date(matchedIntent.expiresAt).getTime() < Date.now())
    ) {
      return {
        ok: false,
        statusCode: 400,
        error: 'مهلت این پیش‌فاکتور پرداخت به پایان رسیده است. لطفاً مجدداً خرید را آغاز کنید.',
      };
    }
  }

  if (requireDeveloperPayloadOrIntent && !payloadVerified && !matchedIntent) {
    return {
      ok: false,
      statusCode: 400,
      error: 'امضای امنیتی پیش‌فاکتور (developerPayload) یا شناسه سفارش معتبر ارسال نشده است.',
    };
  }

  const expectedAmountRial = matchedIntent?.finalPriceRial || plan.priceRial;
  const expectedAmountToman = matchedIntent?.finalPriceToman || plan.priceToman;

  let verification: {
    valid: boolean;
    mode: 'live' | 'sandbox';
    orderId?: string;
    gatewayRefId?: string;
    consumed?: boolean;
    error?: string;
    statusCode?: number;
  };

  if (provider === 'bazaar') {
    verification = await verifyBazaarPurchase({
      sku: resolvedSku,
      purchaseToken: rawTokenOrRef,
      billingType: plan.billingType,
    });
  } else if (provider === 'myket') {
    verification = await verifyMyketPurchase({
      sku: resolvedSku,
      purchaseToken: rawTokenOrRef,
      billingType: plan.billingType,
    });
  } else if (provider === 'zarinpal') {
    verification = await verifyZarinpalPayment({
      authority: rawTokenOrRef,
      expectedAmountRial,
    });
  } else if (provider === 'manual') {
    if (!isSandboxBillingAllowed()) {
      return {
        ok: false,
        statusCode: 402,
        error: 'فعال‌سازی دستی در نسخه نهایی غیرفعال است. لطفاً از کافه‌بازار، مایکت یا زرین‌پال اقدام کنید.',
      };
    }
    verification = {
      valid: true,
      mode: 'sandbox',
      orderId: `MANUAL-${Date.now()}`,
      gatewayRefId: rawTokenOrRef,
      consumed: true,
    };
  } else {
    return { ok: false, statusCode: 400, error: 'درگاه پرداخت نامعتبر است.' };
  }

  if (!verification.valid) {
    if (matchedIntent) {
      await paymentStore.markIntentStatus(matchedIntent.intentId, 'failed');
    }
    return {
      ok: false,
      statusCode: verification.statusCode || 402,
      error: verification.error || 'تایید تراکنش از سوی سرویس پرداخت ناموفق بود.',
    };
  }

  const stored = await getOrCreateStoredProfile(userId);
  const updatedProfile = activatePlan(stored, plan.id);
  const profileToSave = {
    ...stored,
    ...updatedProfile,
    updatedAt: new Date().toISOString(),
  };
  await userStore.saveProfile(profileToSave);

  const txRecord: VerifiedTransactionRecord = {
    transactionId: `TXN_${Date.now()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    receiptKey,
    intentId: matchedIntent?.intentId,
    provider,
    userId,
    planId: plan.id,
    sku: resolvedSku,
    purchaseToken: provider === 'bazaar' || provider === 'myket' ? rawTokenOrRef : undefined,
    orderId: verification.orderId,
    gatewayRefId: verification.gatewayRefId || rawTokenOrRef,
    amountToman: expectedAmountToman,
    amountRial: expectedAmountRial,
    verifiedAt: new Date().toISOString(),
    consumed: Boolean(verification.consumed || plan.billingType === 'consumable'),
    mode: verification.mode,
  };

  await paymentStore.saveVerifiedTransaction(txRecord);
  if (matchedIntent) {
    await paymentStore.markIntentStatus(matchedIntent.intentId, 'completed');
  }

  return {
    ok: true,
    statusCode: 200,
    alreadyProcessed: false,
    transaction: txRecord,
    profile: profileToSave,
  };
}

export function createSubscriptionRouter() {
  const router = express.Router();

  router.post('/api/subscription/activate-test', async (req, res) => {
    if (!ADMIN_SECRET) {
      return res.status(503).json({ error: 'ADMIN_SECRET در تنظیمات سرور تعریف نشده است.' });
    }
    if (!isValidAdminSecretHeader(req.headers['x-admin-secret'] || req.headers['authorization'])) {
      return res.status(403).json({ error: 'دسترسی غیرمجاز (Admin Secret نامعتبر)' });
    }

    const { userId, planId = 'yearly' } = req.body;
    if (!userId) {
      return res.status(400).json({ error: 'شناسه کاربر (userId یا phone) الزامی است.' });
    }

    try {
      const stored = await getOrCreateStoredProfile(userId);
      const updated = activatePlan(stored, planId);
      await userStore.saveProfile({ ...stored, ...updated });
      return res.json({
        success: true,
        message: 'اشتراک تستی با موفقیت روی سرور فعال شد.',
        profile: updated,
      });
    } catch (err: any) {
      console.error('Error activating test subscription:', err);
      return res.status(500).json({ error: 'خطا در فعال‌سازی اشتراک آزمایشی' });
    }
  });

  router.get('/api/subscription/plans', (req, res) => {
    res.json({
      success: true,
      plans: PRICING_PLANS,
      baseDollarRateToman: 240000,
      activeFestival: 'تخفیف ویژه سال تحصیلی ۱۴۰۴-۱۴۰۵',
      gateways: getPaymentGatewayStatus(),
    });
  });

  router.get('/api/payments/status', (req, res) => {
    res.json({
      success: true,
      ...getPaymentGatewayStatus(),
    });
  });

  router.post('/api/subscription/validate-coupon', (req, res) => {
    const { code, planId } = req.body;
    const cleanCode = (code || '').trim().toUpperCase();
    const coupon = DISCOUNT_COUPONS[cleanCode];

    if (!coupon) {
      return res.status(400).json({ error: 'کد تخفیف وارد شده معتبر نیست یا منقضی شده است.' });
    }

    const plan = findPricingPlanById(planId);
    const basePrice = plan ? plan.priceToman : 0;
    const discountAmount = Math.round((basePrice * coupon.percent) / 100);
    const finalPrice = Math.max(0, basePrice - discountAmount);

    res.json({
      valid: true,
      code: cleanCode,
      percent: coupon.percent,
      label: coupon.label,
      originalPrice: basePrice,
      discountAmount,
      finalPrice,
      finalPriceRial: finalPrice * 10,
    });
  });

  /**
   * گام ۱ پرداخت: ایجاد پیش‌فاکتور امضاشده سمت سرور (Intent + developerPayload / Zarinpal Authority)
   */
  router.post('/api/payments/intent', requireStudentAuth, async (req, res) => {
    try {
      const authenticatedPhone: string = (req as any).authenticatedPhone;
      const { planId, provider = 'bazaar', couponCode } = req.body || {};

      const validProviders: PaymentGatewayId[] = ['bazaar', 'myket', 'zarinpal', 'manual'];
      if (!validProviders.includes(provider)) {
        return res.status(400).json({ error: 'درگاه پرداخت انتخاب‌شده معتبر نیست.' });
      }

      const plan = findPricingPlanById(String(planId || ''));
      if (!plan || plan.id === 'free') {
        return res.status(400).json({ error: 'طرح اشتراک یا بسته سوال انتخاب‌شده معتبر نیست.' });
      }

      const cleanCoupon = typeof couponCode === 'string' ? couponCode.trim().toUpperCase() : '';
      const coupon = cleanCoupon ? DISCOUNT_COUPONS[cleanCoupon] : undefined;
      const originalPriceToman = plan.priceToman;
      const discountToman = coupon ? Math.round((originalPriceToman * coupon.percent) / 100) : 0;
      const finalPriceToman = Math.max(1000, originalPriceToman - discountToman);
      const finalPriceRial = finalPriceToman * 10;

      const intentId = `INT_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
      const sku = resolvePlanSku(plan, provider);
      const developerPayload = createSignedDeveloperPayload({
        intentId,
        userId: authenticatedPhone,
        planId: plan.id,
        provider,
      });

      const now = Date.now();
      const expiresAt = new Date(now + 2 * 60 * 60 * 1000).toISOString();

      let authority: string | undefined;
      let redirectUrl: string | undefined;
      let mode: 'live' | 'sandbox' = 'live';

      if (provider === 'zarinpal') {
        const baseAppUrl =
          (process.env.ZARINPAL_CALLBACK_URL || '').trim() ||
          `${(process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '')}/api/payments/zarinpal/callback`;
        const zpRes = await requestZarinpalPayment({
          amountRial: finalPriceRial,
          description: `خرید ${plan.title} - اپلیکیشن استاد دانا (${authenticatedPhone})`,
          callbackUrl: baseAppUrl,
          mobile: authenticatedPhone,
        });
        if (!zpRes.success || !zpRes.authority) {
          return res.status(503).json({
            error: zpRes.error || 'امکان اتصال به درگاه زرین‌پال وجود ندارد.',
          });
        }
        authority = zpRes.authority;
        redirectUrl = zpRes.redirectUrl;
        mode = zpRes.mode;
      } else if (provider === 'manual' && !isSandboxBillingAllowed()) {
        return res.status(403).json({
          error: 'پرداخت دستی در نسخه نهایی غیرفعال است.',
        });
      }

      await paymentStore.saveIntent({
        intentId,
        userId: authenticatedPhone,
        planId: plan.id,
        billingType: plan.billingType,
        provider,
        sku,
        couponCode: coupon ? cleanCoupon : undefined,
        originalPriceToman,
        discountToman,
        finalPriceToman,
        finalPriceRial,
        developerPayload,
        authority,
        status: 'created',
        createdAt: new Date(now).toISOString(),
        expiresAt,
      });

      return res.json({
        success: true,
        intentId,
        provider,
        planId: plan.id,
        billingType: plan.billingType,
        sku,
        developerPayload,
        authority,
        redirectUrl,
        mode,
        amountToman: finalPriceToman,
        amountRial: finalPriceRial,
        expiresAt,
        gateways: getPaymentGatewayStatus(),
      });
    } catch (err: any) {
      console.error('Error creating payment intent:', err);
      return res.status(500).json({ error: 'خطا در ایجاد پیش‌فاکتور پرداخت' });
    }
  });

  /**
   * گام ۲ پرداخت: تایید رسمی رسید کافه‌بازار، مایکت یا زرین‌پال سمت سرور (ضد تکرار و تقلب)
   */
  router.post('/api/payments/verify', requireStudentAuth, async (req, res) => {
    try {
      const authenticatedPhone: string = (req as any).authenticatedPhone;
      const {
        provider = 'bazaar',
        planId,
        sku,
        purchaseToken,
        authority,
        developerPayload,
        intentId,
      } = req.body || {};

      const result = await verifyAndApplyStorePurchase({
        userId: authenticatedPhone,
        provider,
        planId,
        sku,
        purchaseToken,
        authority,
        developerPayload,
        intentId,
        requireDeveloperPayloadOrIntent: true,
      });

      if (!result.ok) {
        return res.status(result.statusCode).json({ error: result.error });
      }

      return res.json({
        success: true,
        alreadyProcessed: Boolean(result.alreadyProcessed),
        transaction: result.transaction,
        subscription: result.profile?.subscription,
        profile: result.profile,
        message: result.alreadyProcessed
          ? 'این خرید قبلاً تایید و روی حساب شما فعال شده است.'
          : 'تراکنش با موفقیت تایید و اشتراک شما فعال شد! 🌟',
      });
    } catch (err: any) {
      console.error('Error verifying purchase:', err);
      return res.status(500).json({ error: 'خطای سرور در تایید خرید' });
    }
  });

  /**
   * بازیابی خریدهای فعال از کافه‌بازار و مایکت (پس از نصب مجدد یا قطع اینترنت حین تایید)
   */
  router.post('/api/payments/restore', requireStudentAuth, async (req, res) => {
    try {
      const authenticatedPhone: string = (req as any).authenticatedPhone;
      const purchases = Array.isArray(req.body?.purchases) ? req.body.purchases.slice(0, 20) : [];

      if (purchases.length === 0) {
        const currentProfile = await getOrCreateStoredProfile(authenticatedPhone);
        return res.json({
          success: true,
          restoredCount: 0,
          alreadyProcessedCount: 0,
          skippedCount: 0,
          profile: currentProfile,
        });
      }

      let restoredCount = 0;
      let alreadyProcessedCount = 0;
      let skippedCount = 0;
      let latestProfile = await getOrCreateStoredProfile(authenticatedPhone);

      for (const item of purchases) {
        if (!item || !item.purchaseToken || (item.provider !== 'bazaar' && item.provider !== 'myket')) {
          skippedCount++;
          continue;
        }
        const outcome = await verifyAndApplyStorePurchase({
          userId: authenticatedPhone,
          provider: item.provider,
          planId: item.planId,
          sku: item.sku,
          purchaseToken: item.purchaseToken,
          developerPayload: item.developerPayload,
          requireDeveloperPayloadOrIntent: false,
        });

        if (outcome.ok) {
          if (outcome.alreadyProcessed) alreadyProcessedCount++;
          else restoredCount++;
          if (outcome.profile) latestProfile = outcome.profile;
        } else {
          skippedCount++;
        }
      }

      return res.json({
        success: true,
        restoredCount,
        alreadyProcessedCount,
        skippedCount,
        profile: latestProfile,
        subscription: latestProfile.subscription,
      });
    } catch (err: any) {
      console.error('Error restoring store purchases:', err);
      return res.status(500).json({ error: 'خطا در بازیابی خریدهای قبلی' });
    }
  });

  /**
   * تاریخچه تراکنش‌های تاییدشده کاربر احرازشده
   */
  router.get('/api/payments/history', requireStudentAuth, async (req, res) => {
    try {
      const authenticatedPhone: string = (req as any).authenticatedPhone;
      const transactions = await paymentStore.getUserTransactions(authenticatedPhone);
      return res.json({
        success: true,
        transactions: transactions.map((t) => ({
          transactionId: t.transactionId,
          provider: t.provider,
          planId: t.planId,
          sku: t.sku,
          gatewayRefId: t.gatewayRefId,
          amountToman: t.amountToman,
          verifiedAt: t.verifiedAt,
          mode: t.mode,
        })),
      });
    } catch {
      return res.status(500).json({ error: 'خطا در دریافت تاریخچه تراکنش‌ها' });
    }
  });

  /**
   * بازگشت از درگاه وب زرین‌پال (Callback) و تایید خودکار سمت سرور
   */
  router.get('/api/payments/zarinpal/callback', async (req, res) => {
    const authority = typeof req.query.Authority === 'string' ? req.query.Authority.trim() : '';
    const status = typeof req.query.Status === 'string' ? req.query.Status.trim() : '';

    res.setHeader('Content-Type', 'text/html; charset=utf-8');

    if (!authority || status !== 'OK') {
      return res.status(200).send(
        buildZarinpalCallbackHtml({
          ok: false,
          title: 'پرداخت لغو شد',
          message: 'تراکنش توسط کاربر لغو شد یا درگاه بانکی آن را تایید نکرد. هیچ مبلغی از حساب شما کسر نشده است.',
        })
      );
    }

    const intent = await paymentStore.getIntentByAuthority(authority);
    if (!intent) {
      return res.status(404).send(
        buildZarinpalCallbackHtml({
          ok: false,
          title: 'تراکنش یافت نشد',
          message: 'اطلاعات این تراکنش در سرور یافت نشد یا مهلت آن به پایان رسیده است.',
        })
      );
    }

    const result = await verifyAndApplyStorePurchase({
      userId: intent.userId,
      provider: 'zarinpal',
      planId: intent.planId,
      authority,
      intentId: intent.intentId,
    });

    if (!result.ok) {
      return res.status(200).send(
        buildZarinpalCallbackHtml({
          ok: false,
          title: 'خطا در تایید پرداخت',
          message: result.error || 'تایید پرداخت ناموفق بود. در صورت کسر وجه، مبلغ ظرف ۷۲ ساعت به حساب شما بازمی‌گردد.',
        })
      );
    }

    const plan = findPricingPlanById(intent.planId);
    return res.status(200).send(
      buildZarinpalCallbackHtml({
        ok: true,
        title: 'پرداخت با موفقیت انجام شد!',
        message: 'اشتراک طلایی شما فعال شد. اکنون می‌توانید به اپلیکیشن برگردید.',
        refId: result.transaction?.gatewayRefId,
        planTitle: plan?.title,
      })
    );
  });

  /**
   * نقطه پایانی سازگار با نسخه قبلی (با الزام احراز هویت و تایید رسید در نسخه نهایی)
   */
  router.post('/api/subscription/purchase', requireStudentAuth, async (req, res) => {
    try {
      const authenticatedPhone: string = (req as any).authenticatedPhone;
      const { planId, platform = 'manual', gatewayRefId, purchaseToken, developerPayload, intentId } = req.body || {};
      if (!planId) {
        return res.status(400).json({ error: 'طرح اشتراک مشخص نشده است.' });
      }

      const plan = findPricingPlanById(String(planId));
      if (!plan || plan.id === 'free') {
        return res.status(400).json({ error: 'طرح انتخابی معتبر نیست.' });
      }

      const tokenOrRef = (purchaseToken || gatewayRefId || '').trim();
      if (IS_PRODUCTION && !tokenOrRef) {
        return res.status(402).json({
          error: 'فعال‌سازی اشتراک در نسخه نهایی تنها پس از تایید رسمی تراکنش از درگاه پرداخت یا مارکت انجام می‌شود.',
        });
      }

      const provider: PaymentGatewayId =
        platform === 'bazaar' || platform === 'myket' || platform === 'zarinpal' ? platform : 'manual';

      const result = await verifyAndApplyStorePurchase({
        userId: authenticatedPhone,
        provider,
        planId: plan.id,
        purchaseToken: tokenOrRef || `sandbox_manual_${Date.now()}`,
        developerPayload,
        intentId,
        requireDeveloperPayloadOrIntent: !isSandboxBillingAllowed() || provider !== 'manual',
      });

      if (!result.ok) {
        return res.status(result.statusCode).json({ error: result.error });
      }

      return res.json({
        success: true,
        transactionId: result.transaction?.transactionId,
        platform: provider,
        planId: plan.id,
        subscription: result.profile?.subscription,
        profile: result.profile,
        message: 'اشتراک با موفقیت فعال شد. به جمع مشترکین طلایی آموزگار خوش آمدید! 🌟',
      });
    } catch (err: any) {
      console.error('Error processing subscription purchase:', err);
      return res.status(500).json({ error: 'خطا در فعال‌سازی اشتراک' });
    }
  });

  return router;
}
