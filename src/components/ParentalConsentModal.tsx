import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Lock, 
  Trash2, 
  CheckCircle2, 
  X, 
  AlertTriangle, 
  FileText,
  ChevronDown,
  ChevronUp,
  Heart,
  Info,
  Sparkles,
  ExternalLink,
  Smartphone,
  MicOff,
  UserCheck
} from 'lucide-react';
import { PRIVACY_POLICY_DATA } from '../data/privacyPolicy';
import { playSound } from '../utils/sound';
import { apiUrl } from '../utils/apiConfig';
import { getAuthHeaders, clearSessionToken } from '../utils/authSession';

export interface ParentalConsentModalProps {
  isOpen: boolean;
  onClose?: () => void;
  onConsentAccepted?: () => void;
  isMandatoryGate?: boolean;
  phoneNumber?: string;
  studentName?: string;
  onDataWiped?: () => void;
  soundEnabled: boolean;
}

export const ParentalConsentModal: React.FC<ParentalConsentModalProps> = ({
  isOpen,
  onClose,
  onConsentAccepted,
  isMandatoryGate = false,
  phoneNumber,
  studentName,
  onDataWiped,
  soundEnabled,
}) => {
  // وضعیت‌های چک‌باکس‌های الزامی رضایت‌نامه
  const [isParentConfirmed, setIsParentConfirmed] = useState(false);
  const [isPolicyConfirmed, setIsPolicyConfirmed] = useState(false);
  const [showFullPolicy, setShowFullPolicy] = useState(false);

  // گیت احراز هویت والد برای حالت تنظیمات غیرضروری (Parent Report)
  const [isUnlocked, setIsUnlocked] = useState(!isMandatoryGate);
  const [challenge, setChallenge] = useState<{ n1: number; n2: number; ans: number }>({ n1: 24, n2: 35, ans: 59 });
  const [userAnswer, setUserAnswer] = useState('');
  const [challengeError, setChallengeError] = useState<string | null>(null);

  // وضعیت‌های تنظیمات اختیاری
  const [allowCloudBackup, setAllowCloudBackup] = useState(true);
  const [allowLeaderboard, setAllowLeaderboard] = useState(false);
  const [confirmWipeStep, setConfirmWipeStep] = useState(false);
  const [wipeError, setWipeError] = useState<string | null>(null);
  const [isWiping, setIsWiping] = useState(false);
  const [wipeSuccess, setWipeSuccess] = useState(false);

  const generateNewChallenge = () => {
    const n1 = Math.floor(Math.random() * 12) + 12; // 12..23 (beyond 3rd grade 1-digit multiplication)
    const n2 = Math.floor(Math.random() * 5) + 4;   // 4..8
    setChallenge({ n1, n2, ans: n1 * n2 });
    setUserAnswer('');
    setChallengeError(null);
  };

  useEffect(() => {
    if (isOpen) {
      if (!isMandatoryGate) {
        setIsUnlocked(false);
        generateNewChallenge();
      } else {
        setIsUnlocked(true);
      }
      setWipeSuccess(false);
    }
  }, [isOpen, isMandatoryGate]);

  if (!isOpen) return null;

  // تأیید گیت ریاضی در حالت تنظیمات والدین
  const handleVerifyParentChallenge = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(userAnswer.trim().replace(/[۰-۹]/g, (d) => (d.charCodeAt(0) - 1776).toString()), 10);
    if (parsed === challenge.ans) {
      setIsUnlocked(true);
      playSound('correct', soundEnabled);
      setChallengeError(null);
    } else {
      playSound('wrong', soundEnabled);
      setChallengeError('پاسخ اشتباه است. لطفاً مجدداً محاسبه فرمایید.');
      generateNewChallenge();
    }
  };

  // تأیید رضایت الزامی ولی و باز کردن برنامه
  const handleConfirmConsent = () => {
    if (!isParentConfirmed || !isPolicyConfirmed) return;

    playSound('star', soundEnabled);
    if (onConsentAccepted) {
      onConsentAccepted();
    }
    if (onClose) {
      onClose();
    }
  };

  // پاک‌سازی کامل داده‌ها (Right to Erasure)
  const handleWipeData = async () => {
    setWipeError(null);
    setIsWiping(true);
    try {
      if (phoneNumber) {
        const res = await fetch(apiUrl('/api/user/data'), {
          method: 'DELETE',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ phoneNumber }),
        });
        if (!res.ok && res.status !== 401) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || 'خطا در پاک‌سازی اطلاعات سرور');
        }
      }

      clearSessionToken();
      const keysToRemove = [
        'math_tutor_3rd_profile_v4',
        'math_tutor_3rd_profile_v3',
        'math_tutor_accounts_map_v1',
        'math_tutor_parental_consent_v1',
        'ostad_dana_chat_history_v2',
        'ostad_mistakes_v1',
        'math_tutor_user_mistakes_v1',
        'ostad_dana_pending_purchases_v1',
        'ostad_dana_daily_habit_v1',
        'ostad_dana_daily_tip_v1',
        'math_app_last_visit_timestamp',
        'math_app_reminder_settings',
        'offline_flagged_questions_v1',
      ];
      keysToRemove.forEach((key) => localStorage.removeItem(key));

      // Remove any scoped mistake or report cooldown cache keys stored for this device
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && (key.startsWith('local_') || key.startsWith('report_cooldown_'))) {
          localStorage.removeItem(key);
        }
      }

      setConfirmWipeStep(false);
      setWipeSuccess(true);
      playSound('star', soundEnabled);
      setTimeout(() => {
        onDataWiped?.();
        onClose?.();
      }, 2000);
    } catch (err: any) {
      console.error(err);
      setWipeError(err?.message || 'خطا در پاک‌سازی اطلاعات');
    } finally {
      setIsWiping(false);
    }
  };

  return (
    <div 
      className={`fixed inset-0 flex items-center justify-center p-3 sm:p-5 dir-rtl ${
        isMandatoryGate 
          ? 'z-[100] bg-slate-950/85 backdrop-blur-md' 
          : 'z-50 bg-slate-900/60 backdrop-blur-xs'
      }`}
      role="dialog"
      aria-modal="true"
    >
      <div className="clay-card w-full max-w-2xl max-h-[90dvh] overflow-y-auto touch-pan-y p-5 sm:p-7 shadow-2xl relative">
        {/* دکمه بستن فقط در حالت غیراجباری فعال است */}
        {!isMandatoryGate && onClose && (
          <button
            onClick={onClose}
            className="absolute top-4 left-4 p-2 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
            title="بستن"
          >
            <X className="w-6 h-6" />
          </button>
        )}

        {/* هدر مدال با نشان حریم خصوصی کودکان */}
        <div className="flex items-start sm:items-center gap-3.5 mb-5 border-b border-slate-100 pb-4">
          <div className="w-12 h-12 bg-[#1E293B] rounded-2xl flex items-center justify-center text-amber-400 shadow-xs shrink-0">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div>
            <p className="text-xs font-bold text-amber-700">
              {isMandatoryGate ? 'ورود نخست · تأیید ولی الزامی است' : 'تنظیمات اولیا و حریم خصوصی'}
            </p>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#1E293B] mt-0.5">
              {isMandatoryGate 
                ? 'رضایت ولی و سیاست حفظ حریم خصوصی کودکان' 
                : 'بخش ویژه اولیا و حریم خصوصی کودکان'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
              سامانه هوشمند آموزش ریاضی سوم ابتدایی · منطبق بر اصول حفاظت از اطلاعات کودکان
            </p>
          </div>
        </div>

        {/* ======================================================== */}
        {/* حالت ۱: گیت احراز هویت والد برای بخش تنظیمات (نه گیت اجباری) */}
        {/* ======================================================== */}
        {!isUnlocked && !isMandatoryGate ? (
          <div className="bg-amber-50/70 border-2 border-dashed border-amber-300 rounded-2xl p-5 text-center my-4">
            <div className="w-12 h-12 bg-amber-200 text-amber-800 rounded-full flex items-center justify-center mx-auto mb-3">
              <Lock className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-800 mb-1">
              تأیید حضور والد یا سرپرست قانونی
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mb-4 max-w-md mx-auto">
              جهت اطمینان از اینکه تنظیمات توسط والد مدیریت می‌شود و نه کودک ۹ ساله، لطفاً حاصل ضرب زیر را وارد فرمایید:
            </p>

            <form onSubmit={handleVerifyParentChallenge} className="max-w-xs mx-auto space-y-3">
              <div className="bg-white px-4 py-3 rounded-xl border border-amber-200 text-lg font-black text-amber-900 tracking-wider">
                {challenge.n1} × {challenge.n2} = ؟
              </div>
              <input
                type="text"
                value={userAnswer}
                onChange={(e) => setUserAnswer(e.target.value)}
                placeholder="پاسخ را بنویسید"
                className="w-full text-center py-2.5 px-4 rounded-xl border-2 border-slate-300 focus:border-amber-500 focus:outline-none text-base font-bold"
                autoFocus
              />
              {challengeError && (
                <p className="text-xs text-rose-600 font-bold">{challengeError}</p>
              )}
              <button
                type="submit"
                className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold shadow-md transition-all cursor-pointer"
              >
                تأیید و ورود به بخش والدین 🔓
              </button>
            </form>
          </div>
        ) : (
          /* ======================================================== */
          /* محتوای اصلی شفافیت و فرم رضایت ولی */
          /* ======================================================== */
          <div className="space-y-5 animate-fade-in">
            {/* پیام خوش‌آمدگویی و صمیمانه برای والد */}
            <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-3.5 sm:p-4 text-xs sm:text-sm text-amber-950 flex items-start gap-3">
              <Heart className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-black">والد گرامی، سلام و درود!</span>
                <p className="mt-1 text-slate-700 leading-relaxed font-medium">
                  این سامانه برای یادگیری شاداب و مفهومی ریاضی پایه سوم فرزند شما ساخته شده است. برای امنیت خاطر شما، تمام تدابیر حفاظتی طبق استانداردهای بین‌المللی حقوق کودکان (مانند COPPA) در این برنامه لحاظ شده است.
                </p>
              </div>
            </div>

            {/* کارت‌های شفاف و تفکیک‌شده: چه چیزی ذخیره می‌شود و چه چیزی نمی‌شود */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* چه چیزهایی ذخیره می‌شود */}
              <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>چه داده‌هایی ذخیره می‌شوند؟</span>
                </div>
                <ul className="text-[12px] sm:text-xs text-emerald-950 space-y-1.5 leading-relaxed font-medium">
                  <li className="flex items-start gap-1.5">
                    <span className="text-emerald-600 font-bold">•</span>
                    <span><strong>پیشرفت تحصیلی:</strong> ستاره‌ها، امتیازها، مدال‌ها و درصد یادگیری هر فصل ریاضی.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <span className="text-emerald-600 font-bold">•</span>
                    <span><strong>دفترچه اشتباهات:</strong> سوالاتی که کودک اشتباه پاسخ داده تا معلم هوشمند دوباره با او تمرین کند.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <span className="text-emerald-600 font-bold">•</span>
                    <span><strong>شماره موبایل ولی (اختیاری):</strong> فقط در صورت ورود با پیامک OTP جهت حفظ ستاره‌ها در تعویض گوشی.</span>
                  </li>
                </ul>
              </div>

              {/* چه چیزهایی هرگز ذخیره نمی‌شوند (خط قرمز ما) */}
              <div className="bg-rose-50/60 border border-rose-200 rounded-2xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-rose-800 font-black text-sm">
                  <MicOff className="w-5 h-5 text-rose-600 shrink-0" />
                  <span>چه چیزهایی هرگز ذخیره نمی‌شوند؟</span>
                </div>
                <ul className="text-[12px] sm:text-xs text-rose-950 space-y-1.5 leading-relaxed font-medium">
                  <li className="flex items-start gap-1.5">
                    <span className="text-rose-600 font-bold">•</span>
                    <span><strong>صدای کودک:</strong> فایل‌های صوتی ضبط یا بایگانی نمی‌شوند؛ تبدیل گفتار آنی انجام و فوراً حذف می‌شود.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <span className="text-rose-600 font-bold">•</span>
                    <span><strong>موقعیت مکانی و هویت:</strong> هیچ‌گونه دسترسی GPS، کدملی، شناسنامه یا نشانی گرفته نمی‌شود.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <span className="text-rose-600 font-bold">•</span>
                    <span><strong>تبلیغات:</strong> برنامه ۱۰۰٪ بدون تبلیغات تجاری یا ردیاب‌های بازرگانی است.</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* کارت حق فراموشی و حذف حساب */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-slate-200 flex items-center justify-center text-slate-700 shrink-0">
                  <Trash2 className="w-5 h-5 text-rose-600" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-bold text-slate-800">
                    حق فراموشی و حذف دائمی اطلاعات (Right to Erasure)
                  </h4>
                  <p className="text-[11px] text-slate-500 font-medium">
                    شما در هر زمان می‌توانید با یک کلیک در بخش کارنامه والدین، کل سوابق فرزندتان را به طور کامل پاک کنید.
                  </p>
                </div>
              </div>
            </div>

            {/* آکاردئون / لینک به متن کامل سیاست حفظ حریم خصوصی */}
            <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white">
              <button
                type="button"
                onClick={() => setShowFullPolicy(!showFullPolicy)}
                className="w-full p-3.5 text-right flex items-center justify-between text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-amber-600" />
                  مشاهده متن کامل اصول ۵‌گانه حریم خصوصی و زمان نگهداری داده‌ها (کلیک کنید)
                </span>
                {showFullPolicy ? (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </button>

              {showFullPolicy && (
                <div className="p-4 border-t border-slate-200 bg-slate-50/60 space-y-3.5 max-h-60 overflow-y-auto">
                  {PRIVACY_POLICY_DATA.map((sec) => (
                    <div key={sec.id} className="bg-white p-3 rounded-xl border border-slate-200 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-base">{sec.icon}</span>
                        <h5 className="text-xs font-bold text-slate-800">{sec.title}</h5>
                      </div>
                      <p className="text-[11px] text-slate-600 font-medium">{sec.summary}</p>
                      <ul className="list-disc list-inside text-[10px] text-slate-500 space-y-0.5 pr-2">
                        {sec.details.map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* در حالت تنظیمات والدین: دکمه حذف سوابق با تایید دومرحله‌ای درون‌صفحه */}
            {!isMandatoryGate && (
              <div className="border border-rose-200 bg-rose-50/50 rounded-2xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-right">
                    <AlertTriangle className="w-7 h-7 text-rose-600 shrink-0" />
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-rose-900">
                        پاک‌سازی فوری همه اطلاعات فرزندم
                      </h4>
                      <p className="text-[11px] sm:text-xs text-rose-700">
                        تمامی ستاره‌ها، امتیازها و حساب کاربری برای همیشه پاک خواهد شد.
                      </p>
                    </div>
                  </div>

                  {!confirmWipeStep ? (
                    <button
                      type="button"
                      onClick={() => setConfirmWipeStep(true)}
                      disabled={isWiping}
                      className="w-full sm:w-auto px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" />
                      حذف همه داده‌ها
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                      <button
                        type="button"
                        onClick={() => setConfirmWipeStep(false)}
                        disabled={isWiping}
                        className="px-3 py-2 bg-white border border-slate-300 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        انصراف
                      </button>
                      <button
                        type="button"
                        onClick={handleWipeData}
                        disabled={isWiping}
                        className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {isWiping ? 'در حال پاک‌سازی...' : 'تایید حذف دائمی'}
                      </button>
                    </div>
                  )}
                </div>

                {wipeError && (
                  <p className="text-xs text-rose-700 font-bold text-center">{wipeError}</p>
                )}
              </div>
            )}

            {/* ======================================================== */}
            {/* بخش چک‌باکس‌های اجباری و دکمه تایید نهایی برای گیت ورود */}
            {/* ======================================================== */}
            {isMandatoryGate && (
              <div className="bg-[#FFF9E5]/80 border border-amber-200 rounded-2xl p-4 sm:p-5 space-y-3.5">
                <h4 className="text-xs sm:text-sm font-extrabold text-[#1E293B] flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-amber-600" />
                  تأییدیه قانونی ولی دانش‌آموز (الزامی برای ادامه)
                </h4>

                {/* چک‌باکس اول: اثبات هویت ولی */}
                <label className="flex items-start gap-3 cursor-pointer select-none group">
                  <input
                    type="checkbox"
                    checked={isParentConfirmed}
                    onChange={(e) => setIsParentConfirmed(e.target.checked)}
                    className="w-5 h-5 mt-0.5 rounded-md border border-slate-300 text-[#1E293B] focus:ring-amber-500 cursor-pointer shrink-0 accent-[#1E293B]"
                  />
                  <span className="text-xs sm:text-sm font-semibold text-slate-700 group-hover:text-[#1E293B] transition-colors leading-relaxed">
                    من ولی یا سرپرست قانونی دانش‌آموز هستم و با استفاده فرزندم از این برنامه آموزشی موافقم.
                  </span>
                </label>

                {/* چک‌باکس دوم: پذیرش سیاست حریم خصوصی */}
                <label className="flex items-start gap-3 cursor-pointer select-none group">
                  <input
                    type="checkbox"
                    checked={isPolicyConfirmed}
                    onChange={(e) => setIsPolicyConfirmed(e.target.checked)}
                    className="w-5 h-5 mt-0.5 rounded-md border border-slate-300 text-[#1E293B] focus:ring-amber-500 cursor-pointer shrink-0 accent-[#1E293B]"
                  />
                  <span className="text-xs sm:text-sm font-semibold text-slate-700 group-hover:text-[#1E293B] transition-colors leading-relaxed">
                    سیاست حفظ حریم خصوصی کودکان و شرایط استفاده را مطالعه کرده و می‌پذیرم.
                  </span>
                </label>

                {/* دکمه تایید نهایی که فقط با فعال بودن هر دو چک‌باکس فعال می‌شود */}
                <button
                  type="button"
                  onClick={handleConfirmConsent}
                  disabled={!isParentConfirmed || !isPolicyConfirmed}
                  className={`w-full py-3.5 px-6 rounded-2xl font-bold text-sm sm:text-base transition-all flex items-center justify-center gap-2 ${
                    isParentConfirmed && isPolicyConfirmed
                      ? 'clay-btn-primary cursor-pointer'
                      : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <span>تأیید رضایت ولی و ورود به کلاس استاد دانا</span>
                </button>

                {(!isParentConfirmed || !isPolicyConfirmed) && (
                  <p className="text-[11px] text-center text-slate-500 font-medium">
                    لطفاً هر دو گزینه بالا را برای ورود به برنامه علامت بزنید.
                  </p>
                )}
              </div>
            )}

            {wipeSuccess && (
              <div className="p-3 bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs sm:text-sm rounded-xl font-bold text-center">
                اطلاعات با موفقیت به صورت کامل پاک‌سازی شد.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
