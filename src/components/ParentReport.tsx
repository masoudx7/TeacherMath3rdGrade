import React, { useState } from 'react';
import { StudentProfile, ChapterId } from '../types';
import { CHAPTERS } from '../data/curriculum';
import { playSound } from '../utils/sound';
import { ParentalConsentModal } from './ParentalConsentModal';
import { BADGES } from '../data/playstationTrophies';
import { getDescriptiveGrade } from '../utils/descriptiveGrade';
import { analyzeChapterProgress, computeChapter5SubTopicBreakdown } from '../utils/parentReportAnalysis';
import { 
  Users, 
  Award, 
  TrendingUp, 
  AlertTriangle, 
  CheckCircle2, 
  Share2, 
  Printer, 
  Copy, 
  Sparkles, 
  BookOpen, 
  Star,
  Flame,
  Check,
  ShieldCheck,
  Target,
  HeartHandshake,
  Lightbulb,
  GraduationCap
} from 'lucide-react';

interface ParentReportProps {
  profile: StudentProfile;
  soundEnabled: boolean;
  onDataWiped?: () => void;
}

export const ParentReport: React.FC<ParentReportProps> = ({ profile, soundEnabled, onDataWiped }) => {
  const [copied, setCopied] = useState(false);
  const [isPrivacyModalOpen, setIsPrivacyModalOpen] = useState(false);

  // Compute chapter progress separating unstarted chapters from genuinely weak ones
  const {
    attemptedChaptersCount,
    averageAttemptedMastery: totalMastery,
    strongChapters,
    weakChapters,
    notStartedChapters,
    chapterStates,
  } = analyzeChapterProgress(profile.chapterMastery, profile.history);
  const ch5SubTopics = computeChapter5SubTopicBreakdown(profile.subTopicMastery, profile.history);

  const getAssessmentLabel = (percent: number) => {
    const grade = getDescriptiveGrade(percent);
    return { text: grade.label, color: grade.colorClass, barClass: grade.barClass };
  };

  const overallAssessment =
    attemptedChaptersCount === 0
      ? {
          text: 'هنوز شروع نشده',
          color: 'text-slate-700 bg-slate-100 border-slate-300',
          barClass: 'bg-slate-300',
        }
      : getAssessmentLabel(totalMastery);

  // Unlocked badges objects
  const unlockedBadgesList = BADGES.filter(b => profile.unlockedBadges?.includes(b.id));

  // Share text for SMS/WhatsApp
  const weakSummary =
    weakChapters.length > 0
      ? weakChapters.join('، ')
      : attemptedChaptersCount === 0
        ? 'هنوز فصلی تمرین نشده است'
        : 'تمامی مباحث تمرین‌شده در سطح مطلوب';
  const unstartedSummary =
    notStartedChapters.length > 0
      ? `\n⏳ هنوز شروع نشده: ${notStartedChapters.join('، ')}`
      : '';

  const shareText = `📊 گزارش تحصیلی پیشرفته ریاضی سوم دبستان
نام دانش‌آموز: ${profile.name}
🌟 سطح مهارت: سطح ${profile.level.toLocaleString('fa-IR')} (میانگین تسلط فصول تمرین‌شده: ${totalMastery.toLocaleString('fa-IR')}٪)
⭐ مجموع ستاره‌ها: ${profile.stars.toLocaleString('fa-IR')}
📝 مسائل حل شده: ${profile.solvedCount.toLocaleString('fa-IR')} تمرین
🔥 استمرار یادگیری: ${profile.streakDays.toLocaleString('fa-IR')} روز متوالی

✅ نقاط قوت: ${strongChapters.length > 0 ? strongChapters.join('، ') : 'در حال ارزیابی'}
⚠️ نیازمند مرور: ${weakSummary}${unstartedSummary}

💡 پیام مشاور: فرزند شما با استمرار روزانه می‌تواند به قهرمان ریاضی تبدیل شود. تشویق و همراهی شما بهترین محرک است!
تهیه شده در سامانه آموزگار هوشمند ریاضی سوم ابتدایی 🦉✨`;

  const handleCopyReport = () => {
    playSound('click', soundEnabled);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handlePrint = () => {
    playSound('click', soundEnabled);
    window.print();
  };

  return (
    <div className="w-full max-w-full overflow-x-hidden px-2 sm:px-4 max-w-5xl mx-auto space-y-6 dir-rtl box-border print:p-0 print:m-0">
      {/* Header Banner */}
      <div className="clay-card p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 print:border print:rounded-none">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 bg-amber-100/80 text-amber-900 px-3.5 py-1 rounded-full text-xs font-bold border border-amber-200/70">
            <Users className="w-4 h-4 text-amber-700" />
            <span>گزارش جامع تحلیلی اولیا و مشاوران تحصیلی</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#26354D] tracking-tight">
            کارنامه رشد و تحلیل عملکرد دانش‌آموز
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 font-medium max-w-xl leading-relaxed">
            این گزارش بر اساس فعالیت‌های آموزشی، تمرین‌های حل‌شده و تسلط بر فصل‌های کتاب ریاضی سوم «{profile.name}» به صورت هوشمند آماده شده است.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 print:hidden shrink-0 flex-wrap">
          <button
            onClick={() => setIsPrivacyModalOpen(true)}
            className="clay-soft flex items-center gap-1.5 hover:bg-amber-50 text-amber-900 px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-amber-700" />
            <span>حریم خصوصی اولیا</span>
          </button>
          <button
            onClick={handleCopyReport}
            className="clay-btn-primary flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-bold cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'متن گزارش کپی شد!' : 'کپی متن گزارش برای اولیا'}</span>
          </button>
          <button
            onClick={handlePrint}
            className="clay-soft flex items-center gap-1.5 hover:bg-white text-[#26354D] px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>چاپ / PDF</span>
          </button>
        </div>
      </div>

      {/* Parental Consent & Privacy Modal */}
      <ParentalConsentModal
        isOpen={isPrivacyModalOpen}
        onClose={() => setIsPrivacyModalOpen(false)}
        phoneNumber={profile.phoneNumber}
        studentName={profile.name}
        onDataWiped={onDataWiped}
        soundEnabled={soundEnabled}
      />

      {/* Student Overview Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="clay-soft p-4 space-y-1">
          <span className="text-xs text-slate-500 font-bold block">مجموع ستاره‌های افتخار</span>
          <div className="flex items-center gap-1.5 text-amber-500">
            <span className="text-2xl font-extrabold tabular-nums">{profile.stars.toLocaleString('fa-IR')}</span>
            <Star className="w-5 h-5 fill-amber-400" />
          </div>
        </div>

        <div className="clay-soft p-4 space-y-1">
          <span className="text-xs text-slate-500 font-bold block">مسائل حل شده</span>
          <div className="flex items-center gap-1.5 text-blue-600">
            <span className="text-2xl font-black tabular-nums">{profile.solvedCount.toLocaleString('fa-IR')}</span>
            <span className="text-xs text-slate-400 font-bold">تمرین</span>
          </div>
        </div>

        <div className="clay-soft p-4 space-y-1">
          <span className="text-xs text-slate-500 font-bold block">استمرار یادگیری روزانه</span>
          <div className="flex items-center gap-1.5 text-orange-500">
            <span className="text-2xl font-extrabold tabular-nums">{profile.streakDays.toLocaleString('fa-IR')}</span>
            <Flame className="w-5 h-5 fill-orange-400" />
          </div>
        </div>

        <div className="clay-soft p-4 space-y-1">
          <span className="text-xs text-slate-500 font-bold block">میانگین تسلط فصول فعال</span>
          <div className="flex items-center gap-1.5 text-emerald-600">
            <span className="text-2xl font-extrabold tabular-nums">{totalMastery.toLocaleString('fa-IR')}٪</span>
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Pedagogical Insights Box */}
      <div className="clay-card bg-gradient-to-br from-[#FFFDF7] to-[#FEF3C7]/45 p-6 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h3 className="text-lg font-extrabold text-[#26354D] flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-600" />
            تحلیل هوشمند و توصیه‌های تربیتی برای والدین
          </h3>
          <span className={`text-xs font-bold px-3 py-1 rounded-full border ${overallAssessment.color}`}>
            وضعیت کلی: {overallAssessment.text}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm">
          {/* Strengths */}
          <div className="clay-soft p-4 space-y-2">
            <span className="font-bold text-emerald-700 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              نقاط قوت و تسلط بالا:
            </span>
            {strongChapters.length > 0 ? (
              <p className="text-slate-700 leading-relaxed font-medium">
                دانش‌آموز در مباحث <strong className="text-emerald-800">{strongChapters.join('، ')}</strong> درک مفهومی بسیار خوبی از خود نشان داده است. این نقاط قوت مایه دلگرمی است!
              </p>
            ) : (
              <p className="text-slate-500">با انجام آزمون‌های فصول، مباحث تسلط شناسایی و ثبت خواهد شد.</p>
            )}
          </div>

          {/* Weaknesses / Review Recommendations */}
          <div className="clay-soft p-4 space-y-2">
            <span className="font-bold text-amber-700 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              پیشنهاد مرور و تقویت:
            </span>
            {weakChapters.length > 0 ? (
              <p className="text-slate-700 leading-relaxed font-medium">
                توصیه می‌شود در مباحث تمرین‌شده‌ی <strong className="text-amber-800">{weakChapters.join('، ')}</strong> تمرینات درس‌نامه و دفترچه اشتباهات با آرامش در منزل مرور شود.
              </p>
            ) : attemptedChaptersCount === 0 ? (
              <p className="text-slate-600 leading-relaxed font-medium">
                هنوز هیچ فصلی تمرین نشده است؛ پس ضعف درسی ثبت نشده است. با اولین تمرین‌ها گزارش دقیق‌تر می‌شود.
              </p>
            ) : (
              <p className="text-slate-700 leading-relaxed font-medium">
                تمامی {attemptedChaptersCount.toLocaleString('fa-IR')} فصل تمرین‌شده در حد تعادل و رضایت‌بخش هستند. آفرین!
              </p>
            )}
            {notStartedChapters.length > 0 && (
              <p className="text-[11px] text-slate-500 font-medium pt-1">
                فصول هنوز شروع‌نشده ({notStartedChapters.length.toLocaleString('fa-IR')} فصل): {notStartedChapters.join('، ')}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Practical Action Plan for Parents (New Feature) */}
      <div className="clay-card p-6 space-y-4">
        <h3 className="text-lg font-extrabold text-[#26354D] flex items-center gap-2">
          <GraduationCap className="w-5 h-5 text-amber-600" />
          برنامه عملی پیشنهادی برای والدین در منزل (این هفته)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs sm:text-sm">
          <div className="clay-inset rounded-2xl p-4 space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-[#26354D]">
              <span className="w-6 h-6 rounded-full bg-[#26354D] text-[#FFFDF7] flex items-center justify-center text-xs">۱</span>
              <span>۱۰ دقیقه تمرین روزانه</span>
            </div>
            <p className="text-slate-600 font-medium leading-relaxed">
              هر روز یک سوال چالش‌برانگیز با کمک «استاد دانا» حل کنید تا استمرار یادگیری حفظ شود.
            </p>
          </div>

          <div className="clay-inset rounded-2xl p-4 space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-[#26354D]">
              <span className="w-6 h-6 rounded-full bg-[#26354D] text-[#FFFDF7] flex items-center justify-center text-xs">۲</span>
              <span>استفاده از ابزار ملموس</span>
            </div>
            <p className="text-slate-600 font-medium leading-relaxed">
              برای درک بهتر کسرها و ضرب‌ها، از وسایل خانه (پیتزا، شکلات، تیله) استفاده کنید.
            </p>
          </div>

          <div className="clay-inset rounded-2xl p-4 space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-[#26354D]">
              <span className="w-6 h-6 rounded-full bg-[#26354D] text-[#FFFDF7] flex items-center justify-center text-xs">۳</span>
              <span>تشویق و تقویت مثبت</span>
            </div>
            <p className="text-slate-600 font-medium leading-relaxed">
              به جای سرزنش اشتباهات، از «دفترچه اشتباهات» برای یادگیری از خطاهای ریاضی استفاده کنید.
            </p>
          </div>
        </div>
      </div>

      {/* Unlocked Badges Showcase for Parents */}
      <div className="clay-card p-6 space-y-4">
        <h3 className="text-lg font-extrabold text-[#26354D] flex items-center gap-2">
          <Award className="w-5 h-5 text-amber-500" />
          نشان‌های افتخار و دستاوردهای کسب‌شده توسط دانش‌آموز ({unlockedBadgesList.length.toLocaleString('fa-IR')} نشان)
        </h3>
        {unlockedBadgesList.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {unlockedBadgesList.map(b => (
              <div key={b.id} className="clay-soft flex items-center gap-3 p-3 bg-amber-50/70 rounded-2xl">
                <span className="text-3xl shrink-0">{b.icon}</span>
                <div className="min-w-0">
                  <h4 className="font-bold text-xs text-amber-950 truncate">{b.title}</h4>
                  <p className="text-[11px] text-amber-800 truncate">{b.description}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500 font-medium">هنوز نشان افتخاری باز نشده است. با حل تمرین‌های بیشتر، اولین نشان‌ها را کسب کنید! 🌟</p>
        )}
      </div>

      {/* Chapters Mastery Progress List */}
      <div className="clay-card p-6 space-y-5">
        <h3 className="text-lg font-extrabold text-[#26354D] flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-amber-600" />
          میزان تسلط تفکیکی بر فصول ۸ گانه ریاضی سوم
        </h3>

        <div className="space-y-4">
          {CHAPTERS.map(chapter => {
            const chapterState = chapterStates[chapter.id as ChapterId];
            const mastery = chapterState?.mastery ?? 0;
            const isNotStarted = !chapterState?.attempted;
            const status = isNotStarted
              ? {
                  text: 'هنوز شروع نشده',
                  color: 'text-slate-600 bg-slate-100 border-slate-200',
                  barClass: 'bg-slate-200',
                }
              : getAssessmentLabel(mastery);

            return (
              <div key={chapter.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center text-[11px] font-black">
                      {chapter.chapterNumber.toLocaleString('fa-IR')}
                    </span>
                    <span>{chapter.title}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full border ${status.color}`}>
                      {status.text}
                    </span>
                    <span className="font-black text-slate-800 text-xs w-10 text-left tabular-nums">
                      {isNotStarted ? '—' : `${mastery.toLocaleString('fa-IR')}٪`}
                    </span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ${status.barClass}`}
                    style={{ width: `${isNotStarted ? 0 : Math.max(4, mastery)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Chapter 5 Granular Skill Breakdown */}
      <div className="clay-card p-6 space-y-4">
        <div className="space-y-1">
          <h3 className="text-lg font-extrabold text-[#26354D] flex items-center gap-2">
            <Target className="w-5 h-5 text-amber-600" />
            تحلیل ریزمهارت‌های فصل ۵ (محیط، مساحت، هندسه و اندازه‌گیری)
          </h3>
          <p className="text-xs text-slate-500 font-medium">
            این فصل شامل ۴ مهارت مجزا است؛ تفکیک زیر نشان می‌دهد فرزند شما در کدام بخش قوی‌تر است یا نیاز به تمرین دارد.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {ch5SubTopics.map((item) => {
            const grade = item.attempted && item.percent !== null ? getDescriptiveGrade(item.percent) : null;
            return (
              <div key={item.id} className="clay-soft p-4 space-y-2 rounded-2xl">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-extrabold text-[#26354D]">{item.label}</span>
                  <span className="text-xs font-extrabold text-slate-700 tabular-nums">
                    {item.attempted && item.percent !== null
                      ? `${item.percent.toLocaleString('fa-IR')}٪`
                      : 'شروع نشده'}
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      grade ? grade.barClass : 'bg-slate-200'
                    }`}
                    style={{
                      width: `${item.attempted && item.percent !== null ? Math.max(6, item.percent) : 0}%`,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium tabular-nums">
                  <span>
                    {item.attempted
                      ? `${item.correct.toLocaleString('fa-IR')} پاسخ درست از ${item.total.toLocaleString('fa-IR')}`
                      : 'هنوز تمرینی در این بخش ثبت نشده'}
                  </span>
                  {grade && <span className="font-bold text-slate-700">{grade.label}</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
