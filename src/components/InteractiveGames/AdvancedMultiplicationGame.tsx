import React, { useEffect, useRef, useState } from 'react';
import { playSound } from '../../utils/sound';
import { addMistakeInstant } from '../../utils/mistakeTracker';
import { Trophy, Flame, CheckCircle2, Zap, Brain, Eye, EyeOff } from 'lucide-react';
import confetti from 'canvas-confetti';
interface AdvancedMultiplicationGameProps {
  soundEnabled: boolean;
  onAddStars: (count: number) => void;
  onIncrementSolved: () => void;
  onWrongAnswer?: () => void;
}

type Mode = 'multiply_zeros' | 'two_by_one' | 'estimation';

const toFa = (n: number) => n.toLocaleString('fa-IR');

export const AdvancedMultiplicationGame: React.FC<AdvancedMultiplicationGameProps> = ({
  soundEnabled,
  onAddStars,
  onIncrementSolved,
  onWrongAnswer,
}) => {
  const [mode, setMode] = useState<Mode>('multiply_zeros');
  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [selectedAns, setSelectedAns] = useState<number | string | null>(null);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [showExpandHelper, setShowExpandHelper] = useState<boolean>(false);
  const timerRef = useRef<number | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearTimer();
  }, []);

  const zeroQuestions = [
    {
      num1: 6,
      num2: 100,
      correct: 600,
      options: [60, 600, 6000, 660],
      rule: 'عدد را ضرب در ۱ کرده و به تعداد صفرها (۲ صفر) جلوی آن قرار می‌دهیم: ۶ × ۱ = ۶ -> ۶۰۰.',
    },
    {
      num1: 4,
      num2: 1000,
      correct: 4000,
      options: [400, 4000, 40000, 40],
      rule: 'ضرب در هزار: ۳ صفر جلوی عدد قرار می‌گیرد (۴۰۰۰).',
    },
    {
      num1: 25,
      num2: 10,
      correct: 250,
      options: [250, 2500, 205, 520],
      rule: 'ضرب در ۱۰: یک صفر جلوی عدد ۲۵ قرار می‌گیرد (۲۵۰).',
    },
  ];

  const twoByOneQuestions = [
    {
      num1: 23,
      num2: 4,
      tens: 20,
      ones: 3,
      correct: 92,
      options: [82, 92, 102, 88],
      stepText: 'گسترده‌نویسی: ۲۳ می‌شود (۲۰ + ۳). حالا ۴ × ۲۰ = ۸۰ و ۴ × ۳ = ۱۲. مجموع: ۸۰ + ۱۲ = ۹۲.',
      hint: 'ابتدا ۴ را در ۳ (یکی‌ها) و سپس ۴ را در ۲۰ (ده‌تایی‌ها) ضرب کن.',
    },
    {
      num1: 35,
      num2: 3,
      tens: 30,
      ones: 5,
      correct: 105,
      options: [95, 105, 115, 100],
      stepText: '۳ × ۳۰ = ۹۰ و ۳ × ۵ = ۱۵. مجموع: ۹۰ + ۱۵ = ۱۰۵.',
      hint: 'ده‌تایی‌ها (۳۰) و یکی‌ها (۵) را جداگانه ضرب کن.',
    },
    {
      num1: 42,
      num2: 5,
      tens: 40,
      ones: 2,
      correct: 210,
      options: [200, 210, 220, 205],
      stepText: '۵ × ۴۰ = ۲۰۰ و ۵ × ۲ = ۱۰. مجموع: ۲۰۰ + ۱۰ = ۲۱۰.',
      hint: '۵ ضرب در ۴۰ می‌شود ۲۰۰، ۵ ضرب در ۲ می‌شود ۱۰.',
    },
  ];

  const estimationQuestions = [
    {
      text: 'اگر قیمت هر دفتر ۴۸٬۰۰۰ تومان باشد، قیمت تقریبی ۴ جلد دفتر حدوداً چقدر است؟ (با گرد کردن به ۵۰٬۰۰۰)',
      correct: '۲۰۰٬۰۰۰ تومان',
      options: ['۱۵۰٬۰۰۰ تومان', '۲۰۰٬۰۰۰ تومان', '۲۵۰٬۰۰۰ تومان', '۱۸۰٬۰۰۰ تومان'],
      explanation: 'عدد ۴۸٬۰۰۰ به ۵۰٬۰۰۰ نزدیک است. حاصل ۴ × ۵۰٬۰۰۰ برابر است با ۲۰۰٬۰۰۰ تومان.',
    },
    {
      text: 'یک کارتن حاوی ۶ جعبه مداد رنگی است و در هر جعبه ۱۲ مداد وجود دارد. تعداد کل مدادها چند تاست؟',
      correct: '۷۲ مداد',
      options: ['۶۰ مداد', '۷۲ مداد', '۸۲ مداد', '۶۶ مداد'],
      explanation: 'ضرب ۶ در ۱۲: ۶ × ۱۰ = ۶۰ و ۶ × ۲ = ۱۲. مجموع ۶۰ + ۱۲ = ۷۲ مداد.',
    },
    {
      text: 'در هر طبقه کتابخانه ۲۹ کتاب چیده شده است. اگر ۳ طبقه داشته باشیم، تقریباً چند کتاب داریم؟ (گرد کردن ۲۹ به ۳۰)',
      correct: '۹۰ کتاب',
      options: ['۶۰ کتاب', '۸۰ کتاب', '۹۰ کتاب', '۱۲۰ کتاب'],
      explanation: '۲۹ تقریباً برابر ۳۰ است؛ پس ۳ × ۳۰ = ۹۰ کتاب.',
    },
    {
      text: 'مریم ۵ بسته شکلات خرید که در هر بسته ۱۴ شکلات بود. او در مجموع چند شکلات دارد؟',
      correct: '۷۰ شکلات',
      options: ['۶۵ شکلات', '۷۰ شکلات', '۷۵ شکلات', '۸۰ شکلات'],
      explanation: '۵ × ۱۰ = ۵۰ و ۵ × ۴ = ۲۰. مجموع: ۵۰ + ۲۰ = ۷۰ شکلات.',
    },
  ];

  const [zeroIdx, setZeroIdx] = useState(0);
  const [twoByOneIdx, setTwoByOneIdx] = useState(0);
  const [estIdx, setEstIdx] = useState(0);

  const currentZero = zeroQuestions[zeroIdx];
  const currentTwo = twoByOneQuestions[twoByOneIdx];
  const currentEst = estimationQuestions[estIdx];

  const switchMode = (nextMode: Mode) => {
    clearTimer();
    playSound('click', soundEnabled);
    setMode(nextMode);
    setFeedback(null);
    setSelectedAns(null);
    setShowExpandHelper(false);
  };

  const handleAnswer = (ans: number | string) => {
    if (feedback !== null) return;
    setSelectedAns(ans);

    let isCorrect = false;
    if (mode === 'multiply_zeros') isCorrect = Number(ans) === currentZero.correct;
    else if (mode === 'two_by_one') isCorrect = Number(ans) === currentTwo.correct;
    else isCorrect = String(ans) === currentEst.correct;

    if (isCorrect) {
      setFeedback('correct');
      playSound('correct', soundEnabled);
      setScore((s) => s + 10);
      setStreak((st) => st + 1);
      onAddStars(2);
      onIncrementSolved();

      if ((streak + 1) % 3 === 0) {
        confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
      }

      clearTimer();
      timerRef.current = window.setTimeout(() => {
        setFeedback(null);
        setSelectedAns(null);
        setShowExpandHelper(false);
        if (mode === 'multiply_zeros') setZeroIdx((prev) => (prev + 1) % zeroQuestions.length);
        else if (mode === 'two_by_one') setTwoByOneIdx((prev) => (prev + 1) % twoByOneQuestions.length);
        else setEstIdx((prev) => (prev + 1) % estimationQuestions.length);
      }, 1550);
    } else {
      setFeedback('wrong');
      playSound('wrong', soundEnabled);
      setStreak(0);
      onWrongAnswer?.();
      if (mode === 'multiply_zeros') {
        addMistakeInstant(
          'advanced_multiplication',
          `حاصل ضرب ${toFa(currentZero.num1)} × ${toFa(currentZero.num2)} چند است؟`,
          toFa(Number(ans)),
          toFa(currentZero.correct),
          currentZero.rule
        );
      } else if (mode === 'two_by_one') {
        addMistakeInstant(
          'advanced_multiplication',
          `حاصل ضرب ${toFa(currentTwo.num1)} × ${toFa(currentTwo.num2)} چند است؟`,
          toFa(Number(ans)),
          toFa(currentTwo.correct),
          currentTwo.stepText
        );
      } else {
        addMistakeInstant(
          'advanced_multiplication',
          currentEst.text,
          String(ans),
          currentEst.correct,
          currentEst.explanation
        );
      }
      clearTimer();
      timerRef.current = window.setTimeout(() => {
        setFeedback(null);
        setSelectedAns(null);
      }, 1300);
    }
  };

  return (
    <div className="clay-card p-4 sm:p-6 max-w-3xl mx-auto space-y-4 sm:space-y-5" dir="rtl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200/70 pb-3 sm:pb-4">
        <div>
          <h3 className="font-extrabold text-[#26354D] text-base sm:text-xl">
            ضرب اعداد بزرگ‌تر (فصل ۸)
          </h3>
          <p className="text-[11px] sm:text-xs text-[#64748B] font-medium">
            ضرب در ۱۰، ۱۰۰، ۱۰۰۰ و ضرب دو رقم در یک رقم
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-amber-50 text-amber-900 border border-amber-200 font-bold px-2.5 py-1 rounded-xl text-xs sm:text-sm tabular-nums">
            <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-600" />
            <span>امتیاز: {toFa(score)}</span>
          </div>
          <div className="flex items-center gap-1 bg-orange-50 text-orange-900 border border-orange-200 font-bold px-2.5 py-1 rounded-xl text-xs sm:text-sm tabular-nums">
            <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-orange-600 fill-orange-500" />
            <span>پیاپی: {toFa(streak)}</span>
          </div>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        <button
          type="button"
          onClick={() => switchMode('multiply_zeros')}
          className={`px-3 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer min-h-[38px] flex items-center gap-1.5 ${
            mode === 'multiply_zeros'
              ? 'clay-btn-primary'
              : 'clay-soft text-[#526582] hover:text-[#26354D]'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          <span>۱. ضرب در ۱۰ و ۱۰۰ و ۱۰۰۰</span>
        </button>

        <button
          type="button"
          onClick={() => switchMode('two_by_one')}
          className={`px-3 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer min-h-[38px] flex items-center gap-1.5 ${
            mode === 'two_by_one'
              ? 'clay-btn-primary'
              : 'clay-soft text-[#526582] hover:text-[#26354D]'
          }`}
        >
          <span>×</span>
          <span>۲. ضرب دو رقم در یک رقم</span>
        </button>

        <button
          type="button"
          onClick={() => switchMode('estimation')}
          className={`px-3 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer min-h-[38px] flex items-center gap-1.5 ${
            mode === 'estimation'
              ? 'clay-btn-primary'
              : 'clay-soft text-[#526582] hover:text-[#26354D]'
          }`}
        >
          <Brain className="w-3.5 h-3.5" />
          <span>۳. تخمین و مسائل ضرب</span>
        </button>
      </div>

      {/* MODE 1: Multiply by Zeros */}
      {mode === 'multiply_zeros' && (
        <div className="space-y-4 animate-fade-in">
          <div className="clay-inset p-4 sm:p-6 text-center space-y-4">
            <span className="text-xs sm:text-sm font-extrabold text-[#26354D] bg-white/80 px-3.5 py-1 rounded-full border border-amber-200/70 inline-block">
              تکنیک سریع صفرها در ضرب
            </span>

            <div
              dir="ltr"
              className="clay-soft p-4 max-w-xs mx-auto text-3xl sm:text-5xl font-extrabold tracking-widest text-[#26354D] tabular-nums"
            >
              {toFa(currentZero.num1)} × {toFa(currentZero.num2)} = ؟
            </div>

            <p className="text-xs font-bold text-[#526582]">
              به تعداد صفرهای ۱۰، ۱۰۰ و ۱۰۰۰ دقت کن!
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {currentZero.options.map((opt, idx) => {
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
                  {toFa(opt)}
                </button>
              );
            })}
          </div>

          {feedback === 'correct' && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-center text-xs sm:text-sm font-bold text-emerald-900 flex items-center justify-center gap-2 animate-scale-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>عالی بود! {currentZero.rule}</span>
            </div>
          )}
        </div>
      )}

      {/* MODE 2: Two-digit by One-digit */}
      {mode === 'two_by_one' && (
        <div className="space-y-4 animate-fade-in">
          <div className="clay-inset p-4 sm:p-6 text-center space-y-4">
            <span className="text-xs sm:text-sm font-extrabold text-[#26354D] bg-white/80 px-3.5 py-1 rounded-full border border-amber-200/70 inline-block">
              ضرب دو رقم در یک رقم (گسترده‌نویسی)
            </span>

            <div
              dir="ltr"
              className="clay-soft p-4 max-w-xs mx-auto text-3xl sm:text-5xl font-extrabold tracking-widest text-[#26354D] tabular-nums"
            >
              {toFa(currentTwo.num1)} × {toFa(currentTwo.num2)} = ؟
            </div>

            <div className="max-w-md mx-auto space-y-2">
              <button
                type="button"
                onClick={() => {
                  playSound('click', soundEnabled);
                  setShowExpandHelper((s) => !s);
                }}
                className="clay-btn-warm px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {showExpandHelper ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showExpandHelper ? 'بستن راهنمای گسترده' : 'نمایش مدل گسترده (ده‌تایی + یکی)'}</span>
              </button>

              {showExpandHelper ? (
                <div className="clay-soft p-3 text-xs sm:text-sm font-bold text-[#26354D] space-y-1">
                  <div>
                    عدد <span className="font-extrabold">{toFa(currentTwo.num1)}</span> را به{' '}
                    <span className="text-amber-800">{toFa(currentTwo.tens)} + {toFa(currentTwo.ones)}</span> باز می‌کنیم:
                  </div>
                  <div className="text-[#526582] tabular-nums">
                    ({toFa(currentTwo.num2)} × {toFa(currentTwo.tens)}) + ({toFa(currentTwo.num2)} × {toFa(currentTwo.ones)})
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#526582] font-bold">{currentTwo.hint}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {currentTwo.options.map((opt, idx) => {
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
                  {toFa(opt)}
                </button>
              );
            })}
          </div>

          {feedback === 'correct' && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-right text-xs sm:text-sm font-bold text-emerald-900 flex items-center justify-center gap-2 animate-scale-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>پاسخ صحیح است! {currentTwo.stepText}</span>
            </div>
          )}
        </div>
      )}

      {/* MODE 3: Estimation and Word Problems */}
      {mode === 'estimation' && (
        <div className="space-y-4 animate-fade-in">
          <div className="clay-inset p-4 sm:p-6 space-y-3">
            <span className="text-xs sm:text-sm font-extrabold text-[#26354D] bg-white/80 px-3.5 py-1 rounded-full border border-amber-200/70 inline-block">
              تخمین و مسائل کلامی فصل ۸
            </span>

            <p className="clay-soft text-sm sm:text-base font-bold leading-relaxed p-4 text-[#26354D]">
              {currentEst.text}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {currentEst.options.map((opt, idx) => {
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
                  className={`py-3 sm:py-4 px-3 rounded-2xl font-extrabold text-sm sm:text-base transition-all cursor-pointer min-h-[50px] tabular-nums ${btnClass}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {feedback === 'correct' && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-center text-xs sm:text-sm font-bold text-emerald-900 flex items-center justify-center gap-2 animate-scale-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{currentEst.explanation}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
