import React, { useEffect, useState } from 'react';
import { StudentProfile, SubscriptionPlanId } from '../types';
import { PRICING_PLANS } from '../data/pricingPlans';
import { formatToman } from '../utils/subscriptionManager';
import {
  getPaymentProvider,
  restoreAndFlushPurchases,
} from '../services/payment/paymentProviders';
import { detectStoreAvailability } from '../services/payment/nativeBillingBridge';
import { PaymentProviderId, StoreGatewayAvailability } from '../services/payment/types';
import { playSound } from '../utils/sound';
import { apiUrl } from '../utils/apiConfig';
import { hasSessionToken } from '../utils/authSession';
import {
  Crown,
  CheckCircle2,
  X,
  ShieldCheck,
  Tag,
  CreditCard,
  Zap,
  HelpCircle,
  Award,
  BookOpen,
  RefreshCw,
  ExternalLink,
  Smartphone,
} from 'lucide-react';

interface SubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: StudentProfile;
  soundEnabled: boolean;
  onPurchaseSuccess: (updatedProfile: StudentProfile) => void;
  onRequestPhoneAuth?: () => void;
  initialSelectedPlan?: SubscriptionPlanId;
}

const PROVIDER_LABELS: Record<PaymentProviderId, string> = {
  bazaar: 'کافه‌بازار',
  myket: 'مایکت',
  zarinpal: 'زرین‌پال (بانکی)',
  manual: 'آزمایشی',
};

export const SubscriptionModal: React.FC<SubscriptionModalProps> = ({
  isOpen,
  onClose,
  profile,
  soundEnabled,
  onPurchaseSuccess,
  onRequestPhoneAuth,
  initialSelectedPlan = 'yearly',
}) => {
  const [selectedPlanId, setSelectedPlanId] = useState<SubscriptionPlanId>(initialSelectedPlan);
  const [couponCode, setCouponCode] = useState<string>('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; percent: number; label: string } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponLoading, setCouponLoading] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isRestoring, setIsRestoring] = useState<boolean>(false);
  const [purchaseSuccess, setPurchaseSuccess] = useState<boolean>(false);
  const [selectedPlatform, setSelectedPlatform] = useState<PaymentProviderId>('bazaar');
  const [availability, setAvailability] = useState<StoreGatewayAvailability | null>(null);
  const [storeNotice, setStoreNotice] = useState<string | null>(null);
  const [suggestedFallback, setSuggestedFallback] = useState<PaymentProviderId | null>(null);
  const [pendingZarinpal, setPendingZarinpal] = useState<{
    redirectUrl: string;
    authority: string;
    intentId?: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    detectStoreAvailability()
      .then((info) => {
        if (!active) return;
        setAvailability(info);
        setSelectedPlatform(info.recommendedProvider);
      })
      .catch(() => {});
    return () => {
      active = false;
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const subscriptionPlans = PRICING_PLANS.filter((p) => p.billingType === 'subscription');
  const packPlans = PRICING_PLANS.filter((p) => p.billingType === 'consumable');
  const selectedPlan = PRICING_PLANS.find((p) => p.id === selectedPlanId) || subscriptionPlans[2];

  const basePrice = selectedPlan.priceToman;
  const couponDiscountAmount = appliedCoupon ? Math.round((basePrice * appliedCoupon.percent) / 100) : 0;
  const finalPrice = Math.max(0, basePrice - couponDiscountAmount);
  const isAuthenticated = Boolean(profile.isLoggedIn && hasSessionToken());

  const handleApplyCoupon = async () => {
    const code = couponCode.trim().toUpperCase();
    if (!code) return;

    setCouponLoading(true);
    setCouponError(null);

    try {
      const res = await fetch(apiUrl('/api/subscription/validate-coupon'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, planId: selectedPlanId }),
      });
      const data = await res.json();
      if (res.ok && data.valid) {
        setAppliedCoupon({ code: data.code, percent: data.percent, label: data.label });
        playSound('correct', soundEnabled);
        setCouponError(null);
      } else {
        setCouponError(data.error || 'کد تخفیف معتبر نیست یا منقضی شده است.');
        playSound('wrong', soundEnabled);
      }
    } catch {
      setCouponError('ارتباط با سرور برای بررسی کد تخفیف برقرار نشد؛ لطفاً دوباره تلاش کنید.');
      playSound('wrong', soundEnabled);
    } finally {
      setCouponLoading(false);
    }
  };

  const runPurchaseWithProvider = async (providerId: PaymentProviderId) => {
    if (!isAuthenticated) {
      setStoreNotice('برای ثبت دائمی اشتراک و بازیابی روی گوشی‌های دیگر، ابتدا با شماره موبایل وارد شوید.');
      playSound('wrong', soundEnabled);
      return;
    }

    setIsProcessing(true);
    setStoreNotice(null);
    setSuggestedFallback(null);
    setPendingZarinpal(null);
    playSound('click', soundEnabled);

    const userId = profile.phoneNumber || 'guest_student';
    const provider = getPaymentProvider(providerId);
    const result = await provider.createPurchase(selectedPlanId, userId, appliedCoupon?.code);

    if (result.status === 'verified' && result.profile) {
      playSound('fanfare', soundEnabled);
      setPurchaseSuccess(true);
      onPurchaseSuccess(result.profile);
      setIsProcessing(false);
      return;
    }

    if (result.status === 'redirect_ready' && result.redirectUrl && result.authority) {
      setPendingZarinpal({
        redirectUrl: result.redirectUrl,
        authority: result.authority,
        intentId: result.intentId,
      });
      setStoreNotice(result.message || 'پیش‌فاکتور آماده شد. روی دکمه انتقال به درگاه بانکی کلیک کنید.');
      setIsProcessing(false);
      return;
    }

    if (result.status === 'fallback_required' || result.status === 'sandbox_ready') {
      setStoreNotice(result.message || 'درگاه انتخاب‌شده در دسترس نیست.');
      if (result.fallbackProvider) {
        setSuggestedFallback(result.fallbackProvider);
      }
      setIsProcessing(false);
      return;
    }

    setStoreNotice(result.message || 'تراکنش تکمیل نشد.');
    setIsProcessing(false);
  };

  const handleVerifyPendingZarinpal = async () => {
    if (!pendingZarinpal) return;
    setIsProcessing(true);
    setStoreNotice(null);
    const provider = getPaymentProvider('zarinpal');
    const verifyRes = await provider.verifyPurchase({
      provider: 'zarinpal',
      planId: selectedPlanId,
      authority: pendingZarinpal.authority,
      intentId: pendingZarinpal.intentId,
    });
    if (verifyRes.success && verifyRes.profile) {
      playSound('fanfare', soundEnabled);
      setPendingZarinpal(null);
      setPurchaseSuccess(true);
      onPurchaseSuccess(verifyRes.profile);
    } else {
      setStoreNotice(verifyRes.error || 'تایید پرداخت هنوز ثبت نشده است. اگر پرداخت را در مرورگر انجام دادید، چند ثانیه بعد دوباره بررسی کنید.');
    }
    setIsProcessing(false);
  };

  const handleRestorePurchases = async () => {
    if (!isAuthenticated) {
      setStoreNotice('برای بازیابی خریدهای قبلی، ابتدا با شماره موبایل وارد حساب کاربری شوید.');
      return;
    }
    setIsRestoring(true);
    setStoreNotice(null);
    playSound('click', soundEnabled);

    const res = await restoreAndFlushPurchases();
    if (res.success && res.profile && (res.restoredCount > 0 || res.alreadyProcessedCount > 0)) {
      playSound('fanfare', soundEnabled);
      onPurchaseSuccess(res.profile);
      setStoreNotice(`✅ ${res.restoredCount + res.alreadyProcessedCount} خرید قبلی بررسی و روی حساب شما همگام‌سازی شد.`);
    } else if (res.success) {
      setStoreNotice('خرید تاییدنشده‌ای در این دستگاه یافت نشد.');
    } else {
      setStoreNotice(`⚠️ ${res.error || 'خطا در بازیابی خریدها'}`);
    }
    setIsRestoring(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-sm animate-fade-in overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="اشتراک طلایی استاد دانا"
    >
      <div
        className="clay-card max-w-4xl w-full max-h-[92vh] overflow-y-auto relative flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Ribbon */}
        <div className="bg-gradient-to-r from-amber-300 via-[#FCD34D] to-orange-300 p-5 sm:p-6 text-[#26354D] text-center relative overflow-hidden shrink-0">
          <button
            type="button"
            onClick={() => {
              playSound('click', soundEnabled);
              onClose();
            }}
            aria-label="بستن پنجره اشتراک"
            className="absolute top-4 left-4 w-9 h-9 rounded-full bg-white/60 hover:bg-white text-[#26354D] flex items-center justify-center transition-all cursor-pointer z-10 shadow-xs"
            title="بستن"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/75 text-amber-950 text-xs font-extrabold mb-2 shadow-xs border border-white">
            <Crown className="w-4 h-4 text-amber-600 fill-amber-400" />
            <span>پکیج طلایی آموزگار هوشمند ریاضی سوم</span>
          </div>

          <h2 className="text-xl sm:text-3xl font-extrabold mb-1 text-[#26354D]">
            بازگشایی تمامی فصل‌ها و معلم هوشمند ۲۴ ساعته
          </h2>
          <p className="text-xs sm:text-sm text-[#26354D]/80 font-semibold max-w-2xl mx-auto">
            با یک‌بار خرید امن از کافه‌بازار، مایکت یا درگاه بانکی، فصل‌های ۳ تا ۸ (فصل‌های ۱ و ۲ رایگانند)، بازی‌های تعاملی، تا ۱۰۰ پرسش روزانه و کارنامه اولیا فعال می‌شود.
          </p>
        </div>

        {/* Purchase Success Overlay */}
        {purchaseSuccess ? (
          <div className="p-8 text-center space-y-5 my-auto animate-scale-in">
            <div className="w-20 h-20 clay-btn-warm rounded-3xl flex items-center justify-center mx-auto text-4xl">
              👑
            </div>
            <div className="space-y-2">
              <h3 className="text-2xl font-black text-slate-800">
                تبریک! خرید با موفقیت تایید و فعال شد 🌟
              </h3>
              <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                اعتبار و دسترسی شما به فصل‌های کتاب ریاضی و معلم سقراطی «استاد دانا» بلافاصله ثبت شد.
              </p>
            </div>
            <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 max-w-md mx-auto text-xs text-amber-900 font-bold space-y-1">
              <p>طرح فعال‌شده: {selectedPlan.title}</p>
              <p>رسید خرید در سرور به شماره موبایل شما متصل و ذخیره شد.</p>
            </div>
            <button
              onClick={() => {
                playSound('click', soundEnabled);
                setPurchaseSuccess(false);
                onClose();
              }}
              className="px-8 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-black text-base shadow-lg hover:shadow-emerald-500/30 hover:scale-105 transition-all cursor-pointer"
            >
              شروع یادگیری 🚀
            </button>
          </div>
        ) : (
          <div className="p-4 sm:p-6 space-y-6">
            {/* Phone Login Gate Prompt for Receipt Safety */}
            {!isAuthenticated && (
              <div className="clay-inset p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 text-xs text-[#26354D] font-bold leading-relaxed">
                  <Smartphone className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    برای اینکه اشتراک خریداری‌شده با تعویض گوشی یا پاک شدن حافظه از بین نرود، ابتدا با شماره موبایل وارد شوید.
                  </span>
                </div>
                {onRequestPhoneAuth && (
                  <button
                    type="button"
                    onClick={onRequestPhoneAuth}
                    className="clay-btn-primary px-4 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer"
                  >
                    ورود سریع با موبایل
                  </button>
                )}
              </div>
            )}

            {/* Payment Gateway Selector */}
            <div className="clay-inset flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5">
              <span className="text-xs font-bold text-[#26354D] flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-amber-600" />
                روش پرداخت امن:
              </span>
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlatform('bazaar');
                    setStoreNotice(null);
                    setSuggestedFallback(null);
                  }}
                  className={`px-3 py-2 rounded-xl border-2 transition-all cursor-pointer ${
                    selectedPlatform === 'bazaar'
                      ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  🛍 کافه‌بازار
                  {availability?.bazaarInstalled ? ' (نصب‌شده)' : ''}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlatform('myket');
                    setStoreNotice(null);
                    setSuggestedFallback(null);
                  }}
                  className={`px-3 py-2 rounded-xl border-2 transition-all cursor-pointer ${
                    selectedPlatform === 'myket'
                      ? 'bg-sky-600 text-white border-sky-700 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  🛒 مایکت
                  {availability?.myketInstalled ? ' (نصب‌شده)' : ''}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlatform('zarinpal');
                    setStoreNotice(null);
                    setSuggestedFallback(null);
                  }}
                  className={`px-3 py-2 rounded-xl border-2 transition-all cursor-pointer ${
                    selectedPlatform === 'zarinpal'
                      ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  💳 درگاه بانکی (زرین‌پال)
                </button>
              </div>
            </div>

            {storeNotice && (
              <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-3.5 text-xs text-amber-950 font-bold space-y-2.5 animate-fade-in">
                <div className="flex items-start justify-between gap-2">
                  <span className="leading-relaxed">{storeNotice}</span>
                  <button
                    type="button"
                    onClick={() => setStoreNotice(null)}
                    className="text-amber-700 hover:text-amber-900 font-black px-2"
                  >
                    ✕
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {suggestedFallback && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = suggestedFallback;
                        setSelectedPlatform(target);
                        setSuggestedFallback(null);
                        setStoreNotice(null);
                        runPurchaseWithProvider(target);
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black text-xs cursor-pointer"
                    >
                      پرداخت با {PROVIDER_LABELS[suggestedFallback]}
                    </button>
                  )}

                  {pendingZarinpal && (
                    <>
                      <a
                        href={pendingZarinpal.redirectUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs"
                      >
                        <span>ورود به صفحه پرداخت بانکی</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={handleVerifyPendingZarinpal}
                        disabled={isProcessing}
                        className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs cursor-pointer disabled:opacity-50"
                      >
                        بررسی و تایید پرداخت
                      </button>
                    </>
                  )}

                  {availability?.sandboxBillingAllowed && isAuthenticated && (
                    <button
                      type="button"
                      onClick={() => runPurchaseWithProvider('manual')}
                      disabled={isProcessing}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs cursor-pointer"
                    >
                      شبیه‌سازی پرداخت موفق (محیط تست)
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Time-based Subscription Plans */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {subscriptionPlans.map((plan) => {
                const isSelected = selectedPlanId === plan.id;
                return (
                  <div
                    key={plan.id}
                    onClick={() => {
                      playSound('pop', soundEnabled);
                      setSelectedPlanId(plan.id);
                    }}
                    className={`rounded-3xl p-5 transition-all cursor-pointer relative flex flex-col justify-between ${
                      isSelected
                        ? 'clay-card bg-amber-50/75 ring-2 ring-amber-400 scale-[1.02]'
                        : 'clay-soft hover:bg-white'
                    }`}
                  >
                    {plan.badge && (
                      <div className="absolute -top-3.5 right-4 bg-gradient-to-r from-red-500 to-amber-500 text-white text-[10px] font-black px-3 py-1 rounded-lg shadow-md">
                        {plan.badge}
                      </div>
                    )}

                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-base sm:text-lg font-black text-slate-800">{plan.title}</h3>
                        <div
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                            isSelected ? 'border-amber-500 bg-amber-500 text-white' : 'border-slate-300'
                          }`}
                        >
                          {isSelected && <CheckCircle2 className="w-4 h-4 fill-white text-amber-500" />}
                        </div>
                      </div>

                      <p className="text-xs text-slate-500 font-medium">{plan.subtitle}</p>

                      <div className="pt-2 border-t border-slate-100">
                        {plan.originalPriceToman && (
                          <span className="text-xs text-slate-400 line-through block">
                            {formatToman(plan.originalPriceToman)}
                          </span>
                        )}
                        <div className="flex items-baseline gap-1">
                          <span className="text-xl sm:text-2xl font-black text-slate-900">
                            {plan.priceToman.toLocaleString('fa-IR')}
                          </span>
                          <span className="text-xs font-bold text-slate-600">تومان</span>
                        </div>
                        {plan.monthlyEquivalentToman && plan.id !== 'monthly' && (
                          <span className="inline-block mt-1 text-[11px] font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-md">
                            معادل {plan.monthlyEquivalentToman.toLocaleString('fa-IR')} ت / ماه
                          </span>
                        )}
                      </div>

                      <ul className="space-y-1.5 pt-3 text-xs text-slate-600 font-medium">
                        {plan.features.map((f, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100">
                      <div
                        className={`w-full py-2 rounded-xl text-center text-xs font-black transition-all ${
                          isSelected
                            ? 'bg-amber-500 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {isSelected ? 'طرح انتخاب‌شده' : 'انتخاب این طرح'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Consumable Question Packs (No Expiry) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs sm:text-sm font-extrabold text-[#26354D]">
                  بسته‌های شارژ سوال هوش مصنوعی (بدون تاریخ انقضا)
                </h4>
                <span className="text-[11px] font-bold text-amber-800">
                  مناسب استفاده همراه با نسخه رایگان
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {packPlans.map((pack) => {
                  const isSelected = selectedPlanId === pack.id;
                  return (
                    <div
                      key={pack.id}
                      onClick={() => {
                        playSound('pop', soundEnabled);
                        setSelectedPlanId(pack.id);
                      }}
                      className={`rounded-2xl p-3.5 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                        isSelected
                          ? 'clay-card ring-2 ring-amber-400 bg-amber-50/60'
                          : 'clay-soft hover:bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-xs font-extrabold text-[#26354D] block">{pack.title}</span>
                          <span className="text-[11px] text-slate-500">{pack.subtitle}</span>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 shrink-0 tabular-nums">
                          +{pack.creditsCount?.toLocaleString('fa-IR')} سوال
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-amber-100/70">
                        <span className="text-sm font-extrabold text-[#26354D] tabular-nums">
                          {formatToman(pack.priceToman)}
                        </span>
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                            isSelected ? 'clay-btn-primary' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {isSelected ? 'انتخاب‌شده' : 'انتخاب'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Coupon Code Section */}
            <div className="bg-[#FFF9E5] border border-[#FFEAA7] rounded-2xl p-4 space-y-2">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative flex-1">
                  <Tag className="w-4 h-4 text-amber-600 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    placeholder="کد تخفیف دارید؟ (مثال: BAZAAR یا MYKET یا OSTAD)"
                    className="w-full pr-9 pl-3 py-2 bg-white border border-amber-300 rounded-xl text-xs font-bold text-[#26354D] focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  disabled={couponLoading || !couponCode.trim()}
                  className="clay-btn-warm px-4 py-2 rounded-xl font-bold text-xs disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {couponLoading ? 'در حال بررسی...' : 'اعمال تخفیف'}
                </button>
              </div>

              {appliedCoupon && (
                <div className="flex items-center justify-between text-xs text-emerald-800 bg-emerald-50 border border-emerald-300 rounded-xl px-3 py-1.5 font-bold">
                  <span>
                    ✅ {appliedCoupon.label} ({appliedCoupon.percent.toLocaleString('fa-IR')}٪ تخفیف)
                  </span>
                  <span className="tabular-nums">-{formatToman(couponDiscountAmount)}</span>
                </div>
              )}

              {couponError && <p className="text-xs text-rose-600 font-bold">{couponError}</p>}
            </div>

            {/* Price Summary & Payment CTA */}
            <div className="bg-gradient-to-br from-[#2B3D5B] to-[#203048] text-[#FFFBF2] rounded-3xl p-5 space-y-4 shadow-md">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-white/15 pb-3">
                <div>
                  <span className="text-xs text-amber-100/75 font-medium">پلن انتخابی شما:</span>
                  <h4 className="text-base font-extrabold text-amber-300">{selectedPlan.title}</h4>
                </div>
                <div className="text-left sm:text-right tabular-nums">
                  {appliedCoupon && (
                    <span className="text-xs text-amber-100/60 line-through block">
                      {formatToman(basePrice)}
                    </span>
                  )}
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl sm:text-3xl font-extrabold text-white">
                      {finalPrice.toLocaleString('fa-IR')}
                    </span>
                    <span className="text-xs text-amber-300 font-bold">تومان</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2 text-[11px] text-amber-50/85 font-medium">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>تایید آنی تراکنش سمت سرور و ضمانت بازگشت وجه تا ۷ روز</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRestorePurchases}
                    disabled={isRestoring}
                    className="inline-flex items-center gap-1.5 text-[11px] text-amber-300 hover:text-amber-200 font-bold w-fit cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRestoring ? 'animate-spin' : ''}`} />
                    <span>{isRestoring ? 'در حال بازیابی خریدها...' : 'بازیابی خریدهای قبلی کافه‌بازار و مایکت'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => runPurchaseWithProvider(selectedPlatform)}
                  disabled={isProcessing}
                  className="clay-btn-warm w-full sm:w-auto px-8 py-3.5 rounded-2xl font-extrabold text-sm sm:text-base cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Crown className="w-5 h-5 fill-[#26354D]" />
                  <span>
                    {isProcessing
                      ? 'در حال اتصال به درگاه...'
                      : `پرداخت با ${PROVIDER_LABELS[selectedPlatform]}`}
                  </span>
                </button>
              </div>
            </div>

            {/* Parent FAQ bullet points */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-500 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-amber-500 shrink-0" />
                <span>بازگشایی فصل‌های ۳ تا ۸ (فصل‌های ۱ و ۲ رایگان هستند)</span>
              </div>
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-500 shrink-0" />
                <span>رفع اشکال و حل مسئله تکالیف با هوش مصنوعی</span>
              </div>
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-500 shrink-0" />
                <span>سازگار با کتاب درسی آموزش و پرورش ۱۴۰۴-۱۴۰۵</span>
              </div>
              <div className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-amber-500 shrink-0" />
                <span>پشتیبانی اولیا و امکان بازیابی اشتراک در دستگاه جدید</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
