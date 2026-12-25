import React, { useState, useEffect } from 'react';
import { playSound } from '../../utils/sound';
import confetti from 'canvas-confetti';
import { PieChart, Scale, CheckCircle2, RefreshCw, Sparkles } from 'lucide-react';
import { addMistakeInstant } from '../../utils/mistakeTracker';

interface FractionVisualizerProps {
  soundEnabled: boolean;
  onAddStars: (count: number) => void;
  onIncrementSolved: () => void;
  onWrongAnswer?: () => void;
  onUpdateMastery?: (chapterId: string, percentage: number) => void;
}

type TabMode = 'equivalent' | 'number_line';

const toFa = (n: number): string => n.toLocaleString('fa-IR');
const formatFrac = (num: number, den: number): string => `${toFa(num)}/${toFa(den)}`;

export const FractionVisualizer: React.FC<FractionVisualizerProps> = ({
  soundEnabled,
  onAddStars,
  onIncrementSolved,
  onWrongAnswer,
  onUpdateMastery,
}) => {
  const [mode, setMode] = useState<TabMode>('equivalent');

  // حالت ۱ و ۲: کسرها و ترازوی معادل
  const [den1, setDen1] = useState<number>(2);
  const [num1, setNum1] = useState<number>(1);
  const [den2, setDen2] = useState<number>(4);
  const [coloredSlices, setColoredSlices] = useState<boolean[]>([false, false, false, false]);

  // چالش کسر معادل هدف
  const [targetTask, setTargetTask] = useState<{ baseNum: number; baseDen: number; targetDen: number }>({
    baseNum: 1,
    baseDen: 2,
    targetDen: 4,
  });

  const [feedback, setFeedback] = useState<{ status: 'idle' | 'correct' | 'wrong'; message: string }>({
    status: 'idle',
    message: '',
  });

  const [streak, setStreak] = useState<number>(0);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const num2 = coloredSlices.filter(Boolean).length;

  const setNum2Count = (updater: (prev: number) => number) => {
    setColoredSlices((prev) => {
      const current = prev.filter(Boolean).length;
      const nextCount = Math.max(0, Math.min(den2, updater(current)));
      return Array.from({ length: den2 }, (_, i) => i < nextCount);
    });
  };

  // تولید یک چالش جدید کسرهای مساوی
  const generateNewChallenge = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    const challenges = [
      { baseNum: 1, baseDen: 2, targetDen: 4 }, // 1/2 = 2/4
      { baseNum: 1, baseDen: 2, targetDen: 6 }, // 1/2 = 3/6
      { baseNum: 1, baseDen: 3, targetDen: 6 }, // 1/3 = 2/6
      { baseNum: 2, baseDen: 3, targetDen: 6 }, // 2/3 = 4/6
      { baseNum: 1, baseDen: 4, targetDen: 8 }, // 1/4 = 2/8
      { baseNum: 3, baseDen: 4, targetDen: 8 }, // 3/4 = 6/8
    ];
    const picked = challenges[Math.floor(Math.random() * challenges.length)];
    setTargetTask(picked);
    setDen1(picked.baseDen);
    setNum1(picked.baseNum);
    setDen2(picked.targetDen);
    setColoredSlices(Array(picked.targetDen).fill(false));
    setFeedback({ status: 'idle', message: '' });
  };

  useEffect(() => {
    generateNewChallenge();
  }, []);

  // بررسی ترازوی تعادل
  const val1 = num1 / den1;
  const val2 = num2 / den2;
  const isBalanced = Math.abs(val1 - val2) < 0.001 && num2 > 0;

  const handleSliceClick = (dishIndex: 1 | 2, sliceIndex: number) => {
    playSound('pop', soundEnabled);
    if (dishIndex === 2) {
      setColoredSlices((prev) => {
        const next = [...prev];
        next[sliceIndex] = !next[sliceIndex];
        return next;
      });
    }
  };

  const handleCheckEquivalence = () => {
    const expectedNum2 = (targetTask.baseNum * targetTask.targetDen) / targetTask.baseDen;

    if (num2 === expectedNum2) {
      playSound('correct', soundEnabled);
      confetti({ particleCount: 50, spread: 60 });
      const newStreak = streak + 1;
      setStreak(newStreak);
      setFeedback({
        status: 'correct',
        message: `آفرین قهرمان! 🍕 کسر ${formatFrac(targetTask.baseNum, targetTask.baseDen)} دقیقاً برابر با ${formatFrac(num2, den2)} است. هر دو به یک اندازه سیر می‌کنند! ⭐`,
      });
      onAddStars(2);
      onIncrementSolved();

      // افزایش تسلط تا سقف ۱۰۰٪
      if (onUpdateMastery) {
        const masteryScore = Math.min(100, newStreak * 20);
        onUpdateMastery('fractions', masteryScore);
      }

      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        generateNewChallenge();
      }, 2500);
    } else {
      playSound('wrong', soundEnabled);
      onWrongAnswer?.();
      setFeedback({
        status: 'wrong',
        message: `کفه ترازو هنوز برابر نشده! در کسر ${formatFrac(num2, den2)} برش‌ها ریزتر هستند؛ چند برش دیگر باید برداری تا مقدار رنگ‌شده با پیتزای سمت راست مساوی شود؟`,
      });

      // ثبت خطا در دفترچه یادداشت اشتباهات
      addMistakeInstant(
        'fractions',
        `کسر مساوی: کسر ${formatFrac(targetTask.baseNum, targetTask.baseDen)} با چه کسری با مخرج ${toFa(targetTask.targetDen)} مساوی است؟`,
        formatFrac(num2, den2),
        formatFrac(expectedNum2, targetTask.targetDen),
        `برای ساخت کسر مساوی با مخرج ${toFa(targetTask.targetDen)}، صورت و مخرج کسر ${formatFrac(targetTask.baseNum, targetTask.baseDen)} را هم‌زمان ضرب می‌کنیم تا به ${formatFrac(expectedNum2, targetTask.targetDen)} برسیم.`
      );
    }
  };

  // تابع رسم دایره پیتزا با SVG
  const renderPizzaSvg = (num: number, den: number, isInteractive: boolean, dish: 1 | 2) => {
    const size = 180;
    const center = size / 2;
    const radius = 70;
    const slices = [];

    for (let i = 0; i < den; i++) {
      const startAngle = (i * 2 * Math.PI) / den - Math.PI / 2;
      const endAngle = ((i + 1) * 2 * Math.PI) / den - Math.PI / 2;
      const x1 = center + radius * Math.cos(startAngle);
      const y1 = center + radius * Math.sin(startAngle);
      const x2 = center + radius * Math.cos(endAngle);
      const y2 = center + radius * Math.sin(endAngle);
      const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
      const pathData = `M ${center} ${center} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`;

      const isColored = dish === 1 ? i < num : Boolean(coloredSlices[i]);
      slices.push(
        <path
          key={i}
          d={pathData}
          fill={isColored ? (dish === 1 ? '#F59E0B' : '#10B981') : '#F1F5F9'}
          stroke="#475569"
          strokeWidth="2.5"
          role={isInteractive ? 'button' : undefined}
          tabIndex={isInteractive ? 0 : undefined}
          aria-label={
            isInteractive
              ? `قاچ ${toFa(i + 1)} از ${toFa(den)} (${isColored ? 'رنگ‌شده' : 'خالی'})`
              : undefined
          }
          aria-pressed={isInteractive ? isColored : undefined}
          className={`${isInteractive ? 'cursor-pointer hover:opacity-80 transition-transform active:scale-95 focus:outline-none focus:stroke-emerald-900' : ''}`}
          onClick={() => isInteractive && handleSliceClick(dish, i)}
          onKeyDown={(e) => {
            if (isInteractive && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              handleSliceClick(dish, i);
            }
          }}
        />
      );
    }

    return (
      <svg
        width={size}
        height={size}
        className="mx-auto filter drop-shadow-md"
        aria-label={`پیتزای ${toFa(den)} تکه‌ای با ${toFa(num)} تکه رنگ‌شده`}
      >
        <circle cx={center} cy={center} r={radius + 4} fill="#FED7AA" stroke="#D97706" strokeWidth="4" />
        {slices}
        <circle cx={center} cy={center} r="6" fill="#78350F" />
      </svg>
    );
  };

  return (
    <div className="clay-card p-5 sm:p-7 max-w-4xl mx-auto space-y-6 dir-rtl">
      {/* هدر کارگاه مفهومی */}
      <div className="flex flex-col sm:flex-row items-center justify-between border-b border-amber-100/80 pb-4 gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-emerald-100 rounded-2xl flex items-center justify-center text-emerald-700 shadow-inner">
            <PieChart className="w-7 h-7" />
          </div>
          <div>
            <h3 className="font-extrabold text-[#26354D] text-lg sm:text-xl">
              کارگاه کشف کسرهای مساوی و ترازوی پیتزا
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              دست‌ورزی و درک عینی برابری کسرها (کتاب ریاضی سوم، فصل ۳)
            </p>
          </div>
        </div>

        {/* نشانگر زنجیره موفقیت */}
        <div className="clay-inset flex items-center gap-2 px-4 py-2">
          <Sparkles className="w-5 h-5 text-amber-500" />
          <span className="text-xs font-bold text-[#26354D]">پاسخ پیاپی:</span>
          <span className="text-base font-extrabold text-emerald-700 tabular-nums">{toFa(streak)}</span>
        </div>
      </div>

      {/* انتخاب حالت کارگاه */}
      <div className="clay-inset flex p-1.5 rounded-2xl gap-2 max-w-md mx-auto">
        <button
          type="button"
          onClick={() => setMode('equivalent')}
          className={`flex-1 py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            mode === 'equivalent' ? 'clay-btn-primary' : 'text-slate-600 hover:bg-white/70'
          }`}
        >
          ترازوی کسرهای مساوی
        </button>
        <button
          type="button"
          onClick={() => setMode('number_line')}
          className={`flex-1 py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            mode === 'number_line' ? 'clay-btn-primary' : 'text-slate-600 hover:bg-white/70'
          }`}
        >
          کسر روی محور اعداد
        </button>
      </div>

      {mode === 'equivalent' ? (
        <div className="space-y-6">
          {/* کارت ماموریت */}
          <div className="bg-amber-50 border-2 border-dashed border-amber-300 rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-3xl">🎯</span>
              <div>
                <h4 className="text-sm sm:text-base font-black text-amber-900">
                  ماموریت تعادل: پیتزای سبز را طوری رنگ کن که با پیتزای زرد برابر شود!
                </h4>
                <p className="text-xs sm:text-sm text-amber-700 mt-1">
                  پیتزای سمت راست دارای {toFa(targetTask.baseDen)} تکه است و {toFa(targetTask.baseNum)} تکه‌اش خورده شده. در پیتزای {toFa(targetTask.targetDen)} تکه‌ای چند برش باید برداری؟
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={generateNewChallenge}
              className="px-3 py-2 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 shadow-xs cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>چالش جدید</span>
            </button>
          </div>

          {/* صفحه آزمایشگاه تعاملی (ترازو و دو پیتزا) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50/80 p-5 rounded-3xl border border-slate-200">
            {/* پیتزای مبنا (سمت راست) */}
            <div className="bg-white rounded-2xl p-4 border-2 border-amber-200 shadow-sm text-center space-y-3">
              <span className="inline-block bg-amber-100 text-amber-900 text-xs font-bold px-3 py-1 rounded-full">
                پیتزای الگو (کسر پایه)
              </span>
              {renderPizzaSvg(num1, den1, false, 1)}
              <div className="text-xl font-black text-amber-600 bg-amber-50 py-2 rounded-xl border border-amber-200">
                {toFa(num1)} از {toFa(den1)} ({formatFrac(num1, den1)})
              </div>
            </div>

            {/* پیتزای قابل تعامل دانش‌آموز (سمت چپ) */}
            <div className="bg-white rounded-2xl p-4 border-2 border-emerald-300 shadow-sm text-center space-y-3">
              <span className="inline-block bg-emerald-100 text-emerald-900 text-xs font-bold px-3 py-1 rounded-full">
                روی قاچ‌ها بزن تا رنگ شوند (کسر معادل)
              </span>
              {renderPizzaSvg(num2, den2, true, 2)}
              <div className="text-xl font-black text-emerald-600 bg-emerald-50 py-2 rounded-xl border border-emerald-200">
                {toFa(num2)} از {toFa(den2)} ({formatFrac(num2, den2)})
              </div>
            </div>
          </div>

          {/* نماد ترازوی بصری */}
          <div className="flex items-center justify-center gap-3 py-2">
            <Scale className={`w-8 h-8 transition-transform duration-500 ${isBalanced ? 'text-emerald-500 scale-110' : 'text-amber-500 rotate-6'}`} />
            <span className="text-xs sm:text-sm font-bold text-slate-600">
              {isBalanced ? 'ترازو کاملاً تراز و کسرها مساوی هستند! ⚖️✨' : 'ترازو هنوز نامتعادل است. روی قاچ‌ها کلیک کن!'}
            </span>
          </div>

          {/* بازخورد هوشمند */}
          {feedback.message && (
            <div
              className={`p-4 rounded-2xl text-xs sm:text-sm font-bold text-center border-2 transition-all ${
                feedback.status === 'correct'
                  ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                  : 'bg-rose-100 text-rose-900 border-rose-300'
              }`}
            >
              {feedback.message}
            </div>
          )}

          {/* دکمه بررسی نتیجه */}
          <button
            type="button"
            onClick={handleCheckEquivalence}
            className="w-full py-3.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white rounded-2xl font-black text-base shadow-lg transition-all active:scale-98 cursor-pointer flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>بررسی تعادل و تایید کسر مساوی 🚀</span>
          </button>
        </div>
      ) : (
        /* حالت محور اعداد */
        <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200 space-y-6 text-center">
          <div className="space-y-1">
            <h4 className="text-base font-black text-slate-800">حرکت کسر روی محور اعداد ۰ تا ۱</h4>
            <p className="text-xs sm:text-sm text-slate-500">
              ببین چطور کسر {formatFrac(num2, den2)} روی خط‌کش ریاضی قرار می‌گیرد (تقسیم به {toFa(den2)} قسمت مساوی):
            </p>
          </div>

          {/* محور اعداد تعاملی با SVG (هم‌تراز دقیق با درصدها) */}
          <div className="relative py-8">
            <svg width="100%" height="90" className="overflow-visible" aria-label={`محور اعداد از صفر تا یک با نشانگر روی ${formatFrac(num2, den2)}`}>
              {/* خط اصلی محور: از ۱۰٪ تا ۹۰٪ */}
              <line x1="10%" y1="44" x2="90%" y2="44" stroke="#334155" strokeWidth="4" strokeLinecap="round" />

              {/* تقسیم‌بندی‌های مساوی مطابق مخرج */}
              {Array.from({ length: den2 + 1 }).map((_, idx) => {
                const pct = 10 + (idx / den2) * 80;
                const isEnd = idx === 0 || idx === den2;
                return (
                  <g key={idx}>
                    <line
                      x1={`${pct}%`}
                      y1={isEnd ? 34 : 38}
                      x2={`${pct}%`}
                      y2={isEnd ? 54 : 50}
                      stroke="#334155"
                      strokeWidth={isEnd ? 3 : 2}
                    />
                    <text
                      x={`${pct}%`}
                      y="74"
                      textAnchor="middle"
                      fontSize={isEnd ? 14 : 11}
                      fontWeight="bold"
                      fill={isEnd ? '#1E293B' : '#64748B'}
                    >
                      {idx === 0 ? '۰' : idx === den2 ? '۱' : formatFrac(idx, den2)}
                    </text>
                  </g>
                );
              })}

              {/* نشانگر قورباغه جهنده کسر */}
              <circle
                cx={`${10 + val2 * 80}%`}
                cy="44"
                r="11"
                fill="#10B981"
                stroke="#065F46"
                strokeWidth="3"
                className="transition-all duration-300"
              />
              <text
                x={`${10 + val2 * 80}%`}
                y="20"
                textAnchor="middle"
                fontSize="13"
                fontWeight="bold"
                fill="#065F46"
              >
                🐸 {formatFrac(num2, den2)}
              </text>
            </svg>
          </div>

          <div className="flex justify-center gap-3">
            <button
              type="button"
              aria-label="یک گام به عقب روی محور اعداد"
              onClick={() => {
                playSound('click', soundEnabled);
                setNum2Count((prev) => Math.max(0, prev - 1));
              }}
              className="px-4 py-2 bg-rose-100 text-rose-700 rounded-xl font-bold text-xs cursor-pointer hover:bg-rose-200"
            >
              یک گام به عقب ⬅️
            </button>
            <button
              type="button"
              aria-label="یک گام به جلو روی محور اعداد"
              onClick={() => {
                playSound('click', soundEnabled);
                setNum2Count((prev) => Math.min(den2, prev + 1));
              }}
              className="px-4 py-2 bg-emerald-100 text-emerald-700 rounded-xl font-bold text-xs cursor-pointer hover:bg-emerald-200"
            >
              یک گام به جلو ➡️
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
