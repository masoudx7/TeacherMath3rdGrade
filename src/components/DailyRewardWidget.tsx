import React from 'react';
import { Sparkles, CheckCircle2, Lock } from 'lucide-react';
import { playSound } from '../utils/sound';
import { getTehranDateKey } from '../utils/tehranDate';
import confetti from 'canvas-confetti';

interface DailyRewardWidgetProps {
  lastClaimDate?: string;
  dailySolvedCount?: number;
  onClaimReward: (rewardStars: number) => void;
  soundEnabled: boolean;
}

const REQUIRED_DAILY_SOLVES = 3;

export const DailyRewardWidget: React.FC<DailyRewardWidgetProps> = ({
  lastClaimDate,
  dailySolvedCount = 0,
  onClaimReward,
  soundEnabled,
}) => {
  const todayStr = getTehranDateKey();
  const isClaimedToday = lastClaimDate === todayStr;
  const clampedSolved = Math.max(0, Math.min(REQUIRED_DAILY_SOLVES, dailySolvedCount));
  const isUnlocked = clampedSolved >= REQUIRED_DAILY_SOLVES;

  const handleClaim = () => {
    if (isClaimedToday || !isUnlocked) return;
    playSound('victory', soundEnabled);
    confetti({ particleCount: 70, spread: 80, origin: { y: 0.5 } });
    onClaimReward(25);
  };

  return (
    <div className="w-full max-w-4xl mx-auto bg-gradient-to-br from-[#FDE68A] via-[#FCD34D] to-[#FDBA74] rounded-[1.5rem] p-3.5 sm:p-4 text-[#26354D] border border-amber-200/80 shadow-[0_12px_28px_-12px_rgba(217,119,6,0.25),inset_0_2px_0_rgba(255,255,255,0.65)] flex flex-col sm:flex-row items-center justify-between gap-3 dir-rtl shrink-0">
      <div className="flex items-center gap-3 text-center sm:text-right">
        <div className="w-11 h-11 bg-white/85 rounded-2xl shadow-[0_6px_14px_-6px_rgba(120,82,40,0.22),inset_0_1px_0_#fff] flex items-center justify-center text-xl shrink-0">
          🎁
        </div>
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 justify-center sm:justify-start flex-wrap">
            <h3 className="font-extrabold text-sm sm:text-base text-[#26354D]">پاداش تکمیل ۳ تمرین امروز</h3>
            <span className="text-[11px] font-extrabold text-amber-950/75 tabular-nums">
              · پیشرفت امروز: {clampedSolved.toLocaleString('fa-IR')} از {REQUIRED_DAILY_SOLVES.toLocaleString('fa-IR')}
            </span>
          </div>
          <p className="text-xs text-amber-950/80 font-medium">
            {isClaimedToday
              ? 'پاداش ۲۵ ستاره‌ای امروزت را گرفتی! فردا با ۳ تمرین تازه دوباره برگرد قهرمان!'
              : isUnlocked
              ? 'آفرین! هر ۳ تمرین امروز را حل کردی؛ حالا ۲۵ ستاره پاداش تلاش خودت را بگیر!'
              : 'برای باز شدن صندوقچه ۲۵ ستاره، ابتدا هر ۳ تمرین کوتاه امروز را در بخش بالا حل کن.'}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={handleClaim}
        disabled={isClaimedToday || !isUnlocked}
        className={`px-5 py-2.5 rounded-2xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2 shrink-0 whitespace-nowrap ${
          isClaimedToday || !isUnlocked
            ? 'bg-white/50 text-amber-950/65 cursor-not-allowed border border-white/60'
            : 'clay-btn-primary cursor-pointer'
        }`}
      >
        {isClaimedToday ? (
          <>
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
            <span>دریافت شده امروز</span>
          </>
        ) : !isUnlocked ? (
          <>
            <Lock className="w-4 h-4 text-amber-800" />
            <span>قفل ({clampedSolved.toLocaleString('fa-IR')} از ۳)</span>
          </>
        ) : (
          <>
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span>دریافت ۲۵ ستاره پاداش</span>
          </>
        )}
      </button>
    </div>
  );
};
