import React, { useState } from 'react';
import { playSound } from '../../utils/sound';
import { addMistakeInstant } from '../../utils/mistakeTracker';
import { Trophy, Flame, CheckCircle2, RefreshCw, Calculator, DollarSign } from 'lucide-react';
import confetti from 'canvas-confetti';

interface RegroupingGameProps {
  soundEnabled: boolean;
  onAddStars: (count: number) => void;
  onIncrementSolved: () => void;
  onWrongAnswer?: () => void;
}

type Mode = 'addition' | 'subtraction' | 'process_method' | 'word_problems';

export const RegroupingGame: React.FC<RegroupingGameProps> = ({
  soundEnabled,
  onAddStars,
  onIncrementSolved,
  onWrongAnswer,
}) => {
  const [mode, setMode] = useState<Mode>('addition');
  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [selectedAns, setSelectedAns] = useState<number | string | null>(null);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [revealedStep, setRevealedStep] = useState<number>(0);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  // Questions data
  const additionQuestions = [
    {
      num1: 3458,
      num2: 2367,
      correct: 5825,
      options: [5825, 5715, 5815, 5925],
      hint: 'ابتدا مرتبه یکی‌ها (۸ + ۷ = ۱۵)، ۵ را می‌نویسیم و ۱ ده تایی را منتقل می‌کنیم.',
      breakdown: {
        ones: '۸ + ۷ = ۱۵ (۵ در یکی، ۱ منتقل به ده تایی)',
        tens: '۵ + ۶ + ۱ = ۱۲ (۲ در ده تایی، ۱ منتقل به صدتایی)',
        hundreds: '۴ + ۳ + ۱ = ۸',
        thousands: '۳ + ۲ = ۵'
      }
    },
    {
      num1: 4572,
      num2: 1849,
      correct: 6421,
      options: [6421, 6321, 6411, 6521],
      hint: 'جمع مرتبه‌به‌مرتبه از راست به چپ با انتقال یکی و ده تایی.',
      breakdown: {
        ones: '۲ + ۹ = ۱۱ (۱ در یکی، ۱ منتقل)',
        tens: '۷ + ۴ + ۱ = ۱۲ (۲ در ده تایی، ۱ منتقل)',
        hundreds: '۵ + ۸ + ۱ = ۱۴ (۴ در صدتایی، ۱ منتقل)',
        thousands: '۴ + ۱ + ۱ = ۶'
      }
    },
    {
      num1: 2835,
      num2: 3165,
      correct: 6000,
      options: [6000, 5900, 6100, 5000],
      hint: 'انتقال‌های پیاپی: ۵+۵=۱۰، ۳+۶+۱=۱۰، ۸+۱+۱=۱۰، ۲+۳+۱=۶.',
      breakdown: {
        ones: '۵ + ۵ = ۱۰ (۰ در یکی، ۱ منتقل)',
        tens: '۳ + ۶ + ۱ = ۱۰ (۰ در ده تایی، ۱ منتقل)',
        hundreds: '۸ + ۱ + ۱ = ۱۰ (۰ در صدتایی، ۱ منتقل)',
        thousands: '۲ + ۳ + ۱ = ۶'
      }
    }
  ];

  const subtractionQuestions = [
    {
      num1: 5432,
      num2: 2165,
      correct: 3267,
      options: [3267, 3277, 3367, 3167],
      hint: 'از مرتبه ده تایی قرض بگیرید: ۲ یکی تبدیل به ۱۲ می‌شود.',
      breakdown: {
        ones: '۱۲ - ۵ = ۷ (از ده تایی ۱ واحد قرض گرفتیم)',
        tens: '۱۲ - ۶ = ۶ (از صدتایی ۱ واحد قرض گرفتیم)',
        hundreds: '۳ - ۱ = ۲',
        thousands: '۵ - ۲ = ۳'
      }
    },
    {
      num1: 7000,
      num2: 3425,
      correct: 3575,
      options: [3575, 3675, 3475, 4575],
      hint: 'تفریق با صفرهای متوالی: هزارتایی تبدیل به ۶ شده و یکی‌ها ۱۰ می‌شوند.',
      breakdown: {
        ones: '۱۰ - ۵ = ۵',
        tens: '۹ - ۲ = ۷',
        hundreds: '۹ - ۴ = ۵',
        thousands: '۶ - ۳ = ۳'
      }
    },
    {
      num1: 6240,
      num2: 1825,
      correct: 4415,
      options: [4415, 4315, 4425, 4515],
      hint: 'قرض گرفتن ده تایی برای یکی‌ها: ۰ می‌شود ۱۰ و ۴ می‌شود ۳.',
      breakdown: {
        ones: '۱۰ - ۵ = ۵',
        tens: '۳ - ۲ = ۱',
        hundreds: '۱۲ - ۸ = ۴ (قرض از هزارتایی)',
        thousands: '۵ - ۱ = ۴'
      }
    }
  ];

  const processQuestions = [
    {
      expression: '۵۳۴ + ۲۴۸',
      steps: 'ابتدا صدتایی: ۵۰۰ + ۲۰۰ = ۷۰۰ | سپس ده‌تایی: ۳۰ + ۴۰ = ۷۰ | سپس یکی: ۴ + ۸ = ۱۲',
      correct: 782,
      options: [782, 792, 794, 802],
      explanation: 'در روش فرآیندی از چپ به راست جمع می‌کنیم: ۷۰۰ + ۷۰ = ۷۷۰ و ۷۷۰ + ۱۲ = ۷۸۲.'
    },
    {
      expression: '۴٬۳۲۰ + ۲٬۱۵۰',
      steps: 'هزارتایی: ۴٬۰۰۰ + ۲٬۰۰۰ = ۶٬۰۰۰ | صدتایی: ۳۰۰ + ۱۰۰ = ۴۰۰ | ده‌تایی: ۲۰ + ۵۰ = ۷۰',
      correct: 6470,
      options: [6370, 6460, 6470, 6570],
      explanation: 'با جمع مرتبه‌ها از چپ به راست: ۶٬۰۰۰ + ۴۰۰ + ۷۰ = ۶٬۴۷۰.'
    },
    {
      expression: '۶۸۵ - ۲۴۰',
      steps: 'ابتدا صدتایی‌ها را کم کن: ۶۸۵ - ۲۰۰ = ۴۸۵ | سپس ده‌تایی‌ها را کم کن: ۴۸۵ - ۴۰',
      correct: 445,
      options: [435, 445, 455, 485],
      explanation: 'در تفریق فرآیندی از چپ به راست کم می‌کنیم: ۶۸۵ - ۲۰۰ = ۴۸۵ و ۴۸۵ - ۴۰ = ۴۴۵.'
    },
    {
      expression: '۸٬۵۴۰ - ۳٬۲۰۵',
      steps: '۸٬۵۴۰ - ۳٬۰۰۰ = ۵٬۵۴۰ | ۵٬۵۴۰ - ۲۰۰ = ۵٬۳۴۰ | ۵٬۳۴۰ - ۵',
      correct: 5335,
      options: [5335, 5345, 5235, 5435],
      explanation: 'از چپ به راست: ۵٬۵۴۰ → ۵٬۳۴۰ → ۵٬۳۳۵.'
    }
  ];

  const problemQuestions = [
    {
      text: 'رضا ۳٬۵۰۰ سکه امتیاز داشت. علی ۲٬۴۵۰ سکه دیگر به او داد و رضا یک جایزه به ارزش ۴٬۲۰۰ سکه گرفت. چند سکه برای رضا باقی ماند؟',
      unit: 'سکه',
      correct: 1750,
      options: [1750, 1850, 1650, 2750],
      explanation: 'ابتدا جمع: ۳٬۵۰۰ + ۲٬۴۵۰ = ۵٬۹۵۰. سپس تفریق: ۵٬۹۵۰ - ۴٬۲۰۰ = ۱٬۷۵۰ سکه.'
    },
    {
      text: 'در یک کتابخانه ۴٬۲۸۰ جلد کتاب داستان و ۳٬۱۵۰ جلد کتاب علمی وجود دارد. مجموع کتاب‌های کتابخانه چقدر است؟',
      unit: 'جلد کتاب',
      correct: 7430,
      options: [7430, 7330, 7530, 7420],
      explanation: 'جمع دو عدد: ۴٬۲۸۰ + ۳٬۱۵۰ = ۷٬۴۳۰ جلد کتاب.'
    },
    {
      text: 'در کیف پول مادر ۸۵٬۰۰۰ تومان بود. او برای خرید دفتر ۳۲٬۰۰۰ تومان و برای مدادرنگی ۲۵٬۰۰۰ تومان پرداخت کرد. چقدر باقی ماند؟',
      unit: 'تومان',
      correct: 28000,
      options: [26000, 28000, 30000, 32000],
      explanation: 'کل خرید: ۳۲٬۰۰۰ + ۲۵٬۰۰۰ = ۵۷٬۰۰۰ تومان. باقی‌مانده: ۸۵٬۰۰۰ - ۵۷٬۰۰۰ = ۲۸٬۰۰۰ تومان.'
    },
    {
      text: 'نانوایی در صبح ۱٬۶۴۰ عدد نان و در عصر ۱٬۳۸۵ عدد نان پخت. در کل چند نان پخته شده است؟',
      unit: 'عدد نان',
      correct: 3025,
      options: [2925, 3015, 3025, 3125],
      explanation: '۱٬۶۴۰ + ۱٬۳۸۵ = ۳٬۰۲۵ عدد نان.'
    },
    {
      text: 'مخزن آب مدرسه ۵٬۰۰۰ لیتر آب داشت. پس از آبیاری باغچه ۲٬۳۶۰ لیتر آن مصرف شد. چند لیتر آب در مخزن مانده است؟',
      unit: 'لیتر',
      correct: 2640,
      options: [2640, 2740, 2540, 3640],
      explanation: '۵٬۰۰۰ - ۲٬۳۶۰ = ۲٬۶۴۰ لیتر آب باقی می‌ماند.'
    }
  ];

  const [addIdx, setAddIdx] = useState(0);
  const [subIdx, setSubIdx] = useState(0);
  const [procIdx, setProcIdx] = useState(0);
  const [probIdx, setProbIdx] = useState(0);

  const currentAdd = additionQuestions[addIdx];
  const currentSub = subtractionQuestions[subIdx];
  const currentProc = processQuestions[procIdx];
  const currentProb = problemQuestions[probIdx];

  const handleAnswer = (ans: number) => {
    if (feedback !== null) return;
    setSelectedAns(ans);

    let isCorrect = false;
    if (mode === 'addition') isCorrect = ans === currentAdd.correct;
    else if (mode === 'subtraction') isCorrect = ans === currentSub.correct;
    else if (mode === 'process_method') isCorrect = ans === currentProc.correct;
    else isCorrect = ans === currentProb.correct;

    if (isCorrect) {
      setFeedback('correct');
      playSound('correct', soundEnabled);
      setScore(s => s + 10);
      setStreak(st => st + 1);
      onAddStars(2);
      onIncrementSolved();

      if ((streak + 1) % 3 === 0) {
        confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
      }

      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setFeedback(null);
        setSelectedAns(null);
        setRevealedStep(0);
        if (mode === 'addition') setAddIdx(prev => (prev + 1) % additionQuestions.length);
        else if (mode === 'subtraction') setSubIdx(prev => (prev + 1) % subtractionQuestions.length);
        else if (mode === 'process_method') setProcIdx(prev => (prev + 1) % processQuestions.length);
        else setProbIdx(prev => (prev + 1) % problemQuestions.length);
      }, 1600);
    } else {
      setFeedback('wrong');
      playSound('wrong', soundEnabled);
      setStreak(0);
      onWrongAnswer?.();
      if (mode === 'addition') {
        addMistakeInstant(
          'regrouping',
          `حاصل جمع ${currentAdd.num1.toLocaleString('fa-IR')} + ${currentAdd.num2.toLocaleString('fa-IR')} چند است؟`,
          ans.toLocaleString('fa-IR'),
          currentAdd.correct.toLocaleString('fa-IR'),
          `${currentAdd.hint} (پاسخ درست: ${currentAdd.correct.toLocaleString('fa-IR')})`
        );
      } else if (mode === 'subtraction') {
        addMistakeInstant(
          'regrouping',
          `حاصل تفریق ${currentSub.num1.toLocaleString('fa-IR')} - ${currentSub.num2.toLocaleString('fa-IR')} چند است؟`,
          ans.toLocaleString('fa-IR'),
          currentSub.correct.toLocaleString('fa-IR'),
          `${currentSub.hint} (پاسخ درست: ${currentSub.correct.toLocaleString('fa-IR')})`
        );
      } else if (mode === 'process_method') {
        addMistakeInstant(
          'regrouping',
          `روش فرآیندی: حاصل ${currentProc.expression} چند است؟`,
          ans.toLocaleString('fa-IR'),
          currentProc.correct.toLocaleString('fa-IR'),
          currentProc.explanation
        );
      } else {
        addMistakeInstant(
          'regrouping',
          `مسئله کلامی: ${currentProb.text}`,
          `${ans.toLocaleString('fa-IR')} ${currentProb.unit}`,
          `${currentProb.correct.toLocaleString('fa-IR')} ${currentProb.unit}`,
          currentProb.explanation
        );
      }
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setFeedback(null);
        setSelectedAns(null);
      }, 1400);
    }
  };

  const switchMode = (nextMode: Mode) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    playSound('click', soundEnabled);
    setMode(nextMode);
    setFeedback(null);
    setSelectedAns(null);
    setRevealedStep(0);
  };

  return (
    <div className="clay-card p-4 sm:p-6 max-w-3xl mx-auto space-y-4 sm:space-y-6 dir-rtl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-100/80 pb-3 sm:pb-4">
        <div>
          <h3 className="font-extrabold text-[#26354D] text-base sm:text-xl flex items-center gap-2">
            <span>جمع و تفریق تکنیکی ۴ رقمی (فصل ۶)</span>
          </h3>
          <p className="text-[11px] sm:text-xs text-slate-500">روش فرآیندی (چپ به راست)، تکنیکی ۴ رقمی و مسائل کاربردی</p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-amber-100/80 text-amber-900 border border-amber-200 font-bold px-2.5 py-1 rounded-xl text-xs sm:text-sm tabular-nums">
            <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-600" />
            <span>امتیاز: {score.toLocaleString('fa-IR')}</span>
          </div>
          <div className="flex items-center gap-1 bg-orange-100/80 text-orange-900 border border-orange-200 font-bold px-2.5 py-1 rounded-xl text-xs sm:text-sm tabular-nums">
            <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-orange-600 fill-orange-500" />
            <span>پیاپی: {streak.toLocaleString('fa-IR')}</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        <button
          onClick={() => switchMode('addition')}
          className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer min-h-[38px] ${
            mode === 'addition' ? 'clay-btn-primary' : 'clay-soft text-slate-600 hover:bg-white'
          }`}
        >
          ۱. جمع با انتقال (تکنیکی)
        </button>

        <button
          onClick={() => switchMode('subtraction')}
          className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer min-h-[38px] ${
            mode === 'subtraction' ? 'bg-rose-600 text-white shadow-xs' : 'clay-soft text-slate-600 hover:bg-white'
          }`}
        >
          ۲. تفریق با قرض گرفتن
        </button>

        <button
          onClick={() => switchMode('process_method')}
          className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer min-h-[38px] ${
            mode === 'process_method' ? 'clay-btn-warm font-extrabold' : 'clay-soft text-slate-600 hover:bg-white'
          }`}
        >
          ۳. روش فرآیندی (چپ به راست)
        </button>

        <button
          onClick={() => switchMode('word_problems')}
          className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer min-h-[38px] ${
            mode === 'word_problems' ? 'bg-emerald-600 text-white shadow-xs' : 'clay-soft text-slate-600 hover:bg-white'
          }`}
        >
          ۴. مسائل کاربردی و مالی
        </button>
      </div>

      {/* MODE 1: Addition */}
      {mode === 'addition' && (
        <div className="space-y-4">
          <div className="bg-gradient-to-br from-[#2B3D5B] to-[#203048] rounded-2xl sm:rounded-3xl p-4 sm:p-6 text-[#FFFBF2] text-center shadow-md space-y-4">
            <span className="text-xs sm:text-sm font-bold bg-white/15 px-3 py-1 rounded-full border border-white/25">
              حاصل جمع دو عدد ۴ رقمی زیر کدام است؟
            </span>

            {/* Vertical Math Display */}
            <div className="bg-white/10 backdrop-blur-xs rounded-2xl p-4 max-w-xs mx-auto border border-white/25 space-y-1 text-2xl sm:text-4xl font-extrabold font-mono tracking-widest text-amber-300 tabular-nums" dir="ltr">
              <div>{currentAdd.num1.toLocaleString('fa-IR')}</div>
              <div className="flex justify-between items-center border-b-2 border-white/40 pb-1">
                <span>+</span>
                <span>{currentAdd.num2.toLocaleString('fa-IR')}</span>
              </div>
              <div className="text-white pt-1">؟</div>
            </div>

            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  playSound('click', soundEnabled);
                  setRevealedStep((prev) => (prev >= 4 ? 0 : prev + 1));
                }}
                className="bg-amber-400/90 hover:bg-amber-300 text-[#26354D] px-3.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors"
              >
                {revealedStep === 0
                  ? 'کمک‌یار پله‌پله (از یکی شروع کن)'
                  : revealedStep < 4
                  ? `نمایش مرتبه بعدی (${revealedStep.toLocaleString('fa-IR')} از ۴)`
                  : 'بستن کمک‌یار مرتبه‌ها'}
              </button>
              {revealedStep > 0 && (
                <div className="bg-black/25 rounded-2xl p-3 text-right text-[11px] sm:text-xs text-amber-50 space-y-1 w-full max-w-md border border-white/15">
                  {revealedStep >= 1 && <div>• یکی‌ها: {currentAdd.breakdown.ones}</div>}
                  {revealedStep >= 2 && <div>• ده‌تایی‌ها: {currentAdd.breakdown.tens}</div>}
                  {revealedStep >= 3 && <div>• صدتایی‌ها: {currentAdd.breakdown.hundreds}</div>}
                  {revealedStep >= 4 && <div>• هزارتایی‌ها: {currentAdd.breakdown.thousands}</div>}
                </div>
              )}
            </div>
          </div>

          {/* Options */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {currentAdd.options.map((opt, idx) => {
              const isSelected = selectedAns === opt;
              let btnClass = 'clay-soft hover:bg-white text-[#26354D]';
              if (isSelected && feedback === 'correct') {
                btnClass = 'bg-emerald-600 text-white border border-emerald-700';
              } else if (isSelected && feedback === 'wrong') {
                btnClass = 'bg-rose-600 text-white border border-rose-700 animate-shake';
              }

              return (
                <button
                  key={idx}
                  onClick={() => handleAnswer(opt)}
                  disabled={feedback !== null}
                  className={`py-3 sm:py-4 px-4 rounded-2xl font-extrabold text-lg sm:text-2xl transition-all cursor-pointer min-h-[50px] tabular-nums ${btnClass}`}
                >
                  {opt.toLocaleString('fa-IR')}
                </button>
              );
            })}
          </div>

          {feedback === 'correct' && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-right text-xs sm:text-sm font-bold text-emerald-800 space-y-1">
              <div className="flex items-center gap-1.5 font-extrabold text-emerald-900">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>آفرین! پاسخ صحیح است: {currentAdd.correct.toLocaleString('fa-IR')}</span>
              </div>
              <div className="text-[11px] text-emerald-700 pr-6">
                • یکی‌ها: {currentAdd.breakdown.ones}<br />
                • ده تایی‌ها: {currentAdd.breakdown.tens}<br />
                • صدتایی‌ها: {currentAdd.breakdown.hundreds}<br />
                • هزارتایی‌ها: {currentAdd.breakdown.thousands}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODE 2: Subtraction */}
      {mode === 'subtraction' && (
        <div className="space-y-4">
          <div className="bg-gradient-to-br from-[#881337] to-[#9F1239] rounded-2xl sm:rounded-3xl p-4 sm:p-6 text-[#FFFBF2] text-center shadow-md space-y-4">
            <span className="text-xs sm:text-sm font-bold bg-white/15 px-3 py-1 rounded-full border border-white/25">
              حاصل تفریق تکنیکی با قرض گرفتن کدام است؟
            </span>

            {/* Vertical Math Display */}
            <div className="bg-white/10 backdrop-blur-xs rounded-2xl p-4 max-w-xs mx-auto border border-white/25 space-y-1 text-2xl sm:text-4xl font-extrabold font-mono tracking-widest text-amber-200 tabular-nums" dir="ltr">
              <div>{currentSub.num1.toLocaleString('fa-IR')}</div>
              <div className="flex justify-between items-center border-b-2 border-white/40 pb-1">
                <span>−</span>
                <span>{currentSub.num2.toLocaleString('fa-IR')}</span>
              </div>
              <div className="text-white pt-1">؟</div>
            </div>

            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  playSound('click', soundEnabled);
                  setRevealedStep((prev) => (prev >= 4 ? 0 : prev + 1));
                }}
                className="bg-amber-300 hover:bg-amber-200 text-[#26354D] px-3.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors"
              >
                {revealedStep === 0
                  ? 'کمک‌یار قرض گرفتن (از یکی شروع کن)'
                  : revealedStep < 4
                  ? `نمایش مرتبه بعدی (${revealedStep.toLocaleString('fa-IR')} از ۴)`
                  : 'بستن کمک‌یار مرتبه‌ها'}
              </button>
              {revealedStep > 0 && (
                <div className="bg-black/25 rounded-2xl p-3 text-right text-[11px] sm:text-xs text-rose-50 space-y-1 w-full max-w-md border border-white/15">
                  {revealedStep >= 1 && <div>• یکی‌ها: {currentSub.breakdown.ones}</div>}
                  {revealedStep >= 2 && <div>• ده‌تایی‌ها: {currentSub.breakdown.tens}</div>}
                  {revealedStep >= 3 && <div>• صدتایی‌ها: {currentSub.breakdown.hundreds}</div>}
                  {revealedStep >= 4 && <div>• هزارتایی‌ها: {currentSub.breakdown.thousands}</div>}
                </div>
              )}
            </div>
          </div>

          {/* Options */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {currentSub.options.map((opt, idx) => {
              const isSelected = selectedAns === opt;
              let btnClass = 'clay-soft hover:bg-white text-[#26354D]';
              if (isSelected && feedback === 'correct') {
                btnClass = 'bg-emerald-600 text-white border border-emerald-700';
              } else if (isSelected && feedback === 'wrong') {
                btnClass = 'bg-rose-600 text-white border border-rose-700 animate-shake';
              }

              return (
                <button
                  key={idx}
                  onClick={() => handleAnswer(opt)}
                  disabled={feedback !== null}
                  className={`py-3 sm:py-4 px-4 rounded-2xl font-extrabold text-lg sm:text-2xl transition-all cursor-pointer min-h-[50px] tabular-nums ${btnClass}`}
                >
                  {opt.toLocaleString('fa-IR')}
                </button>
              );
            })}
          </div>

          {feedback === 'correct' && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-right text-xs sm:text-sm font-bold text-emerald-800 space-y-1">
              <div className="flex items-center gap-1.5 font-extrabold text-emerald-900">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>عالی بود! پاسخ {currentSub.correct.toLocaleString('fa-IR')} صحیح است.</span>
              </div>
              <div className="text-[11px] text-emerald-700 pr-6">
                • یکی‌ها: {currentSub.breakdown.ones}<br />
                • ده تایی‌ها: {currentSub.breakdown.tens}<br />
                • صدتایی‌ها: {currentSub.breakdown.hundreds}<br />
                • هزارتایی‌ها: {currentSub.breakdown.thousands}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODE 3: Process Method (Left to Right) */}
      {mode === 'process_method' && (
        <div className="space-y-4">
          <div className="clay-inset p-4 sm:p-6 text-center space-y-3">
            <span className="text-xs sm:text-sm font-extrabold text-[#26354D] bg-white/80 px-3.5 py-1 rounded-full border border-amber-200/70 inline-block">
              روش فرآیندی (شروع از چپ به راست)
            </span>
            <div dir="ltr" className="text-3xl sm:text-4xl font-extrabold tracking-wide py-2 text-[#26354D] tabular-nums">
              {currentProc.expression}
            </div>
            <p className="clay-soft text-xs sm:text-sm font-bold p-3 leading-relaxed text-[#526582]">
              {currentProc.steps}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {currentProc.options.map((opt, idx) => {
              const isSelected = selectedAns === opt;
              let btnClass = 'clay-soft hover:bg-white text-[#26354D]';
              if (isSelected && feedback === 'correct') {
                btnClass = 'bg-emerald-600 text-white border border-emerald-700';
              } else if (isSelected && feedback === 'wrong') {
                btnClass = 'bg-rose-600 text-white border border-rose-700 animate-shake';
              }

              return (
                <button
                  type="button"
                  key={idx}
                  onClick={() => handleAnswer(opt)}
                  disabled={feedback !== null}
                  className={`py-3 sm:py-4 px-4 rounded-2xl font-extrabold text-lg sm:text-2xl transition-all cursor-pointer min-h-[50px] tabular-nums ${btnClass}`}
                >
                  {opt.toLocaleString('fa-IR')}
                </button>
              );
            })}
          </div>

          {feedback === 'correct' && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-center text-xs sm:text-sm font-bold text-emerald-900 flex items-center justify-center gap-2 animate-scale-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{currentProc.explanation}</span>
            </div>
          )}
        </div>
      )}

      {/* MODE 4: Word Problems */}
      {mode === 'word_problems' && (
        <div className="space-y-4">
          <div className="clay-inset p-4 sm:p-6 space-y-3">
            <span className="text-xs sm:text-sm font-extrabold text-[#26354D] bg-white/80 px-3.5 py-1 rounded-full border border-amber-200/70 inline-block">
              مسئله کلامی و کاربردی
            </span>

            <p className="clay-soft text-sm sm:text-base font-bold leading-relaxed p-4 text-[#26354D]">
              {currentProb.text}
            </p>
          </div>

          {/* Options */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {currentProb.options.map((opt, idx) => {
              const isSelected = selectedAns === opt;
              let btnClass = 'clay-soft hover:bg-white text-[#26354D]';
              if (isSelected && feedback === 'correct') {
                btnClass = 'bg-emerald-600 text-white border border-emerald-700';
              } else if (isSelected && feedback === 'wrong') {
                btnClass = 'bg-rose-600 text-white border border-rose-700 animate-shake';
              }

              return (
                <button
                  type="button"
                  key={idx}
                  onClick={() => handleAnswer(opt)}
                  disabled={feedback !== null}
                  className={`py-3 sm:py-4 px-4 rounded-2xl font-extrabold text-base sm:text-xl transition-all cursor-pointer min-h-[50px] tabular-nums ${btnClass}`}
                >
                  {opt.toLocaleString('fa-IR')} {currentProb.unit}
                </button>
              );
            })}
          </div>

          {feedback === 'correct' && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-center text-xs sm:text-sm font-bold text-emerald-900 flex items-center justify-center gap-2 animate-scale-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{currentProb.explanation}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
