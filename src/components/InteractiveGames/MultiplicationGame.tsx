import React, { useState, useEffect, useRef } from 'react';
import { playSound } from '../../utils/sound';
import { addMistakeInstant } from '../../utils/mistakeTracker';
import confetti from 'canvas-confetti';
import { Trophy, Flame, Divide, X as MultiplyIcon, Layers, Star } from 'lucide-react';

interface MultiplicationGameProps {
  soundEnabled: boolean;
  onAddStars: (count: number) => void;
  onIncrementSolved: () => void;
  onWrongAnswer?: () => void;
}

type GameMode = 'multiply' | 'divide';

interface DivisionOption {
  id: string;
  quotient: number;
  remainder: number;
  label: string;
  isCorrect: boolean;
}

const toFa = (n: number) => n.toLocaleString('fa-IR');

const formatDivisionLabel = (q: number, r: number): string =>
  r === 0
    ? `خارج‌قسمت: ${toFa(q)} (باقی‌مانده: ۰)`
    : `خارج‌قسمت: ${toFa(q)} و باقی‌مانده: ${toFa(r)}`;

export const MultiplicationGame: React.FC<MultiplicationGameProps> = ({
  soundEnabled,
  onAddStars,
  onIncrementSolved,
  onWrongAnswer,
}) => {
  const [mode, setMode] = useState<GameMode>('multiply');
  const [selectedTable, setSelectedTable] = useState<number>(6);
  const [numA, setNumA] = useState<number>(6);
  const [numB, setNumB] = useState<number>(7);
  const [options, setOptions] = useState<number[]>([]);
  const [countedGroups, setCountedGroups] = useState<number>(0);

  // Division state
  const [dividend, setDividend] = useState<number>(27);
  const [divisor, setDivisor] = useState<number>(4);
  const [quotient, setQuotient] = useState<number>(6);
  const [remainder, setRemainder] = useState<number>(3);
  const [divisionOptions, setDivisionOptions] = useState<DivisionOption[]>([]);
  const [selectedDivOptionId, setSelectedDivOptionId] = useState<string | null>(null);
  const [trialDivGroups, setTrialDivGroups] = useState<number>(0);

  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [feedbackHint, setFeedbackHint] = useState<string | null>(null);
  const [selectedAns, setSelectedAns] = useState<number | null>(null);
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

  const generateMultiplicationQuestion = (tableNum = selectedTable) => {
    const a = tableNum === 0 ? Math.floor(Math.random() * 9) + 2 : tableNum;
    const b = Math.floor(Math.random() * 9) + 2;
    const correctAns = a * b;

    const distractors = new Set<number>();
    distractors.add(correctAns);
    while (distractors.size < 4) {
      const offset = (Math.floor(Math.random() * 5) - 2) * (tableNum || 2);
      const val = correctAns + (offset === 0 ? 3 : offset);
      if (val > 0 && val !== correctAns) {
        distractors.add(val);
      } else {
        distractors.add(correctAns + distractors.size * 2);
      }
    }

    const shuffled = Array.from(distractors).sort(() => Math.random() - 0.5);
    setNumA(a);
    setNumB(b);
    setOptions(shuffled);
    setCountedGroups(0);
    setFeedback(null);
    setFeedbackHint(null);
    setSelectedAns(null);
  };

  const generateDivisionQuestion = (tableNum = selectedTable) => {
    const d = tableNum === 0 ? Math.floor(Math.random() * 8) + 2 : Math.max(2, tableNum);
    const q = Math.floor(Math.random() * 8) + 2;
    const useRemainder = Math.random() < 0.72;
    const r = useRemainder ? Math.floor(Math.random() * (d - 1)) + 1 : 0;
    const total = d * q + r;

    const candidatePairs: Array<{ q: number; r: number }> = [{ q, r }];
    const poolPairs: Array<{ q: number; r: number }> = [
      { q, r: r === 0 ? 1 : r - 1 },
      { q: Math.max(1, q - 1), r: r + 1 },
      { q: q + 1, r },
      { q: Math.max(1, q - 1), r: Math.min(d + 1, r + d) },
      { q: r > 0 ? r : q + 2, r: r > 0 && q < d ? q : (r + 2) % d },
      { q, r: (r + 1) % d },
      { q: q + 2, r: r === 0 ? 1 : 0 },
    ];

    const seen = new Set<string>([`${q}:${r}`]);
    for (const pair of poolPairs) {
      if (candidatePairs.length >= 4) break;
      const key = `${pair.q}:${pair.r}`;
      if (!seen.has(key) && pair.q >= 1 && pair.r >= 0) {
        seen.add(key);
        candidatePairs.push(pair);
      }
    }

    const built: DivisionOption[] = candidatePairs
      .map((pair, idx) => ({
        id: `${pair.q}_${pair.r}_${idx}`,
        quotient: pair.q,
        remainder: pair.r,
        label: formatDivisionLabel(pair.q, pair.r),
        isCorrect: pair.q === q && pair.r === r,
      }))
      .sort(() => Math.random() - 0.5);

    setDivisor(d);
    setQuotient(q);
    setRemainder(r);
    setDividend(total);
    setDivisionOptions(built);
    setTrialDivGroups(0);
    setFeedback(null);
    setFeedbackHint(null);
    setSelectedDivOptionId(null);
  };

  useEffect(() => {
    clearTimer();
    if (mode === 'multiply') {
      generateMultiplicationQuestion(selectedTable);
    } else {
      generateDivisionQuestion(selectedTable);
    }
  }, [selectedTable, mode]);

  const handleSelectMultiplyAnswer = (ans: number) => {
    if (feedback !== null) return;
    setSelectedAns(ans);
    const correct = ans === numA * numB;

    if (correct) {
      setFeedback('correct');
      setFeedbackHint(null);
      playSound('correct', soundEnabled);
      setScore((prev) => prev + 10);
      setStreak((prev) => prev + 1);
      onAddStars(1);
      onIncrementSolved();

      if ((streak + 1) % 5 === 0) {
        confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
        playSound('badge', soundEnabled);
      }

      clearTimer();
      timerRef.current = window.setTimeout(() => {
        generateMultiplicationQuestion();
      }, 1050);
    } else {
      setFeedback('wrong');
      playSound('wrong', soundEnabled);
      setStreak(0);
      onWrongAnswer?.();
      addMistakeInstant(
        'multiplication_division',
        `حاصل ضرب ${toFa(numA)} × ${toFa(numB)} چند است؟`,
        toFa(ans),
        toFa(numA * numB),
        `اشتباه در محاسبه جدول ضرب. ${toFa(numA)} دسته ${toFa(numB)} تایی برابر با ${toFa(numA * numB)} است.`
      );
      clearTimer();
      timerRef.current = window.setTimeout(() => {
        setFeedback(null);
        setSelectedAns(null);
      }, 1200);
    }
  };

  const handleSelectDivisionOption = (opt: DivisionOption) => {
    if (feedback !== null) return;
    setSelectedDivOptionId(opt.id);

    if (opt.isCorrect) {
      setFeedback('correct');
      setFeedbackHint(
        remainder === 0
          ? `عالی! ${toFa(quotient)} × ${toFa(divisor)} = ${toFa(dividend)} (تقسیم بدون باقی‌مانده).`
          : `آفرین! ${toFa(quotient)} × ${toFa(divisor)} = ${toFa(quotient * divisor)} و ${toFa(remainder)} تا هم باقی می‌ماند (باقی‌مانده از ${toFa(divisor)} کوچک‌تر است).`
      );
      playSound('correct', soundEnabled);
      setScore((prev) => prev + 10);
      setStreak((prev) => prev + 1);
      onAddStars(1);
      onIncrementSolved();

      if ((streak + 1) % 5 === 0) {
        confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
        playSound('badge', soundEnabled);
      }

      clearTimer();
      timerRef.current = window.setTimeout(() => {
        generateDivisionQuestion();
      }, 1450);
    } else {
      setFeedback('wrong');
      playSound('wrong', soundEnabled);
      setStreak(0);
      onWrongAnswer?.();
      const explanation =
        opt.remainder >= divisor
          ? `یادت باشد باقی‌مانده همیشه باید از مقسوم‌علیه (${toFa(divisor)}) کوچک‌تر باشد! پاسخ درست: ${formatDivisionLabel(quotient, remainder)}`
          : `چون ${toFa(quotient)} × ${toFa(divisor)} = ${toFa(quotient * divisor)} می‌شود و ${toFa(remainder)} تا باقی می‌ماند، پاسخ درست «${formatDivisionLabel(quotient, remainder)}» است.`;
      setFeedbackHint(explanation);
      addMistakeInstant(
        'multiplication_division',
        `تقسیم ${toFa(dividend)} ÷ ${toFa(divisor)} چه خارج‌قسمت و باقی‌مانده‌ای دارد؟`,
        opt.label,
        formatDivisionLabel(quotient, remainder),
        explanation
      );
      clearTimer();
      timerRef.current = window.setTimeout(() => {
        setFeedback(null);
        setSelectedDivOptionId(null);
        setFeedbackHint(null);
      }, 1850);
    }
  };

  const maxTrialGroups = Math.floor(dividend / divisor);

  return (
    <div className="clay-card p-4 sm:p-6 max-w-3xl mx-auto space-y-4 sm:space-y-5" dir="rtl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-amber-200/70 pb-3 sm:pb-4">
        <div>
          <h3 className="font-extrabold text-[#26354D] text-base sm:text-xl">
            {mode === 'multiply' ? 'مسابقه هوشمند جدول ضرب' : 'مسابقه تقسیم و باقی‌مانده'}
          </h3>
          <p className="text-[11px] sm:text-xs text-[#64748B] font-medium">
            {mode === 'multiply'
              ? 'پایه سوم ابتدایی - شمارش چندتا چندتا و تسلط بر ضرب ۱ تا ۱۰'
              : 'فصل ۴ ریاضی سوم - دسته‌بندی مساوی و قانون باقی‌مانده'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-amber-50 text-amber-900 border border-amber-200 font-bold px-2.5 py-1 rounded-xl text-xs sm:text-sm tabular-nums">
            <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-600" />
            <span>امتیاز: {toFa(score)}</span>
          </div>

          <div className="flex items-center gap-1 bg-orange-50 text-orange-900 border border-orange-200 font-bold px-2.5 py-1 rounded-xl text-xs sm:text-sm tabular-nums">
            <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-orange-600 fill-orange-500" />
            <span>پیاپی درست: {toFa(streak)}</span>
          </div>
        </div>
      </div>

      {/* Mode Switch Tabs */}
      <div className="grid grid-cols-2 gap-2 clay-inset p-1.5 rounded-2xl">
        <button
          type="button"
          onClick={() => {
            playSound('click', soundEnabled);
            setMode('multiply');
          }}
          className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer flex items-center justify-center gap-2 ${
            mode === 'multiply'
              ? 'clay-btn-primary'
              : 'text-[#526582] hover:bg-white/60'
          }`}
        >
          <MultiplyIcon className="w-4 h-4" />
          <span>ضرب جدول ۱ تا ۱۰</span>
        </button>

        <button
          type="button"
          onClick={() => {
            playSound('click', soundEnabled);
            setMode('divide');
          }}
          className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer flex items-center justify-center gap-2 ${
            mode === 'divide'
              ? 'clay-btn-primary'
              : 'text-[#526582] hover:bg-white/60'
          }`}
        >
          <Divide className="w-4 h-4" />
          <span>تقسیم و باقی‌مانده</span>
        </button>
      </div>

      {/* Table / Divisor Selection Tabs */}
      <div className="space-y-1.5">
        <label className="text-xs font-bold text-[#526582]">
          {mode === 'multiply' ? 'انتخاب پایه ضرب:' : 'انتخاب مقسوم‌علیه (بر چه عددی تقسیم شود؟):'}
        </label>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedTable(0)}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer min-h-[36px] ${
              selectedTable === 0
                ? 'clay-btn-warm'
                : 'clay-soft text-[#526582] hover:text-[#26354D]'
            }`}
          >
            مخلوط (همه)
          </button>
          {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
            <button
              type="button"
              key={num}
              onClick={() => setSelectedTable(num)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer min-h-[36px] whitespace-nowrap tabular-nums ${
                selectedTable === num
                  ? 'clay-btn-primary'
                  : 'clay-soft text-[#526582] hover:text-[#26354D]'
              }`}
            >
              {mode === 'multiply' ? `ضرب ${toFa(num)}` : `تقسیم بر ${toFa(num)}`}
            </button>
          ))}
        </div>
      </div>

      {mode === 'multiply' ? (
        <>
          {/* Multiplication Card */}
          <div className="clay-inset p-4 sm:p-6 text-center space-y-4">
            <div className="text-xs sm:text-sm font-bold text-[#526582]">حاصل ضرب زیر کدام است؟</div>

            <div
              dir="ltr"
              className="flex items-center justify-center gap-2 sm:gap-4 text-3xl sm:text-5xl font-extrabold tracking-wider [unicode-bidi:isolate] tabular-nums"
            >
              <span className="clay-soft px-4 py-2 sm:px-6 sm:py-3 rounded-2xl text-[#26354D]">
                {toFa(numA)}
              </span>
              <span className="text-amber-600">×</span>
              <span className="clay-soft px-4 py-2 sm:px-6 sm:py-3 rounded-2xl text-[#26354D]">
                {toFa(numB)}
              </span>
              <span className="text-amber-600">=</span>
              <span className="clay-btn-warm px-4 py-2 sm:px-5 sm:py-3 rounded-2xl">؟</span>
            </div>

            {/* Interactive Skip-Counting Array Scaffold */}
            <div className="clay-soft p-3 sm:p-4 max-w-lg mx-auto space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] sm:text-xs font-bold text-[#526582] flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5 text-amber-600" />
                  <span>روی دسته‌ها بزن تا {toFa(numB)}تا {toFa(numB)}تا بشماریم:</span>
                </span>
                <span className="text-xs font-extrabold text-amber-900 bg-amber-100 border border-amber-200 px-2.5 py-0.5 rounded-lg tabular-nums">
                  {countedGroups > 0
                    ? `${toFa(countedGroups)} دسته = ${toFa(countedGroups * numB)}`
                    : `شمارش پله‌پله`}
                </span>
              </div>

              <div className="flex flex-wrap justify-center gap-1.5">
                {Array.from({ length: Math.min(numA, 10) }).map((_, groupIdx) => {
                  const isActive = groupIdx < countedGroups;
                  return (
                    <button
                      type="button"
                      key={groupIdx}
                      onClick={() => {
                        playSound('pop', soundEnabled);
                        setCountedGroups((prev) => (prev === groupIdx + 1 ? groupIdx : groupIdx + 1));
                      }}
                      className={`p-1.5 rounded-xl border transition-all cursor-pointer flex items-center gap-0.5 ${
                        isActive
                          ? 'bg-amber-100 border-amber-400 shadow-xs'
                          : 'bg-[#FBF6EC] border-amber-200/70 hover:bg-amber-50'
                      }`}
                      title={`شمارش تا دسته ${toFa(groupIdx + 1)}`}
                    >
                      {Array.from({ length: Math.min(numB, 10) }).map((_, dotIdx) => (
                        <Star
                          key={dotIdx}
                          className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${
                            isActive
                              ? 'text-amber-500 fill-amber-400'
                              : 'text-slate-400 fill-slate-300'
                          }`}
                        />
                      ))}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Multiplication Options */}
          <div className="grid grid-cols-2 gap-3">
            {options.map((opt, idx) => {
              let btnStyle = 'clay-soft hover:bg-white text-[#26354D]';
              if (selectedAns === opt) {
                if (feedback === 'correct') {
                  btnStyle = 'bg-emerald-600 text-white border border-emerald-700';
                } else if (feedback === 'wrong') {
                  btnStyle = 'bg-rose-600 text-white border border-rose-700 animate-shake';
                }
              }

              return (
                <button
                  type="button"
                  key={idx}
                  onClick={() => handleSelectMultiplyAnswer(opt)}
                  disabled={feedback !== null}
                  className={`py-3.5 px-4 rounded-2xl font-extrabold text-xl sm:text-2xl transition-all cursor-pointer min-h-[54px] tabular-nums ${btnStyle}`}
                >
                  {toFa(opt)}
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <>
          {/* Division & Remainder Card */}
          <div className="clay-inset p-4 sm:p-6 text-center space-y-4">
            <div className="text-xs sm:text-sm font-bold text-[#26354D]">
              {toFa(dividend)} ستاره را در دسته‌های {toFa(divisor)} تایی قرار بده؛ چند دسته کامل می‌شود و چند تا باقی می‌ماند؟
            </div>

            <div
              dir="ltr"
              className="flex items-center justify-center gap-2 sm:gap-4 text-3xl sm:text-5xl font-extrabold tracking-wider [unicode-bidi:isolate] tabular-nums"
            >
              <span className="clay-soft px-4 py-2 sm:px-6 sm:py-3 rounded-2xl text-[#26354D]">
                {toFa(dividend)}
              </span>
              <span className="text-amber-600">÷</span>
              <span className="clay-soft px-4 py-2 sm:px-6 sm:py-3 rounded-2xl text-[#26354D]">
                {toFa(divisor)}
              </span>
              <span className="text-amber-600">=</span>
              <span className="clay-btn-warm px-4 py-2 sm:px-5 sm:py-3 rounded-2xl">؟</span>
            </div>

            {/* Interactive Grouping Workbench */}
            <div className="clay-soft p-3 sm:p-4 max-w-lg mx-auto space-y-2.5">
              {feedback === null ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] sm:text-xs font-bold text-amber-900">
                      قانون طلایی: باقی‌مانده همیشه از {toFa(divisor)} کوچک‌تر است.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        playSound('pop', soundEnabled);
                        setTrialDivGroups((g) => (g >= maxTrialGroups ? 0 : g + 1));
                      }}
                      className="clay-btn-warm px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer"
                    >
                      {trialDivGroups >= maxTrialGroups
                        ? 'شروع دوباره دسته‌بندی'
                        : `+ جدا کردن یک دسته ${toFa(divisor)} تایی`}
                    </button>
                  </div>

                  <div className="flex flex-wrap justify-center gap-1.5 max-w-md mx-auto">
                    {Array.from({ length: dividend }).map((_, idx) => {
                      const inGroup = idx < trialDivGroups * divisor;
                      return (
                        <Star
                          key={idx}
                          className={`w-3.5 h-3.5 transition-colors ${
                            inGroup
                              ? 'text-emerald-600 fill-emerald-400'
                              : 'text-amber-500 fill-amber-300'
                          }`}
                        />
                      );
                    })}
                  </div>
                  {trialDivGroups > 0 && (
                    <div className="text-[11px] font-bold text-[#526582] tabular-nums">
                      تا الان {toFa(trialDivGroups)} دسته ({toFa(trialDivGroups * divisor)} ستاره) جدا شد؛{' '}
                      {toFa(dividend - trialDivGroups * divisor)} تا مانده است.
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="text-xs font-extrabold text-emerald-900">
                    نتیجه دسته‌بندی: {toFa(quotient)} دسته {toFa(divisor)} تایی
                    {remainder > 0 ? ` + ${toFa(remainder)} تا باقی‌مانده` : ''}
                  </div>
                  <div className="flex flex-wrap justify-center items-center gap-1.5">
                    {Array.from({ length: quotient }).map((_, gIdx) => (
                      <div key={gIdx} className="bg-emerald-50 border border-emerald-200 p-1 rounded-lg flex gap-0.5">
                        {Array.from({ length: divisor }).map((__, dIdx) => (
                          <Star key={dIdx} className="w-3 h-3 text-emerald-600 fill-emerald-400" />
                        ))}
                      </div>
                    ))}
                    {remainder > 0 && (
                      <div className="bg-amber-50 border border-amber-300 p-1 px-2 rounded-lg flex items-center gap-1">
                        <span className="text-[10px] font-bold text-amber-900">باقی‌مانده:</span>
                        {Array.from({ length: remainder }).map((_, rIdx) => (
                          <Star key={rIdx} className="w-3 h-3 text-amber-600 fill-amber-400" />
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Division Options */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {divisionOptions.map((opt) => {
              let btnStyle = 'clay-soft hover:bg-white text-[#26354D]';
              if (feedback !== null) {
                if (opt.isCorrect && (selectedDivOptionId === opt.id || feedback === 'correct' || feedback === 'wrong')) {
                  btnStyle = 'bg-emerald-600 text-white border border-emerald-700';
                } else if (selectedDivOptionId === opt.id && feedback === 'wrong') {
                  btnStyle = 'bg-rose-600 text-white border border-rose-700 animate-shake';
                } else {
                  btnStyle = 'bg-[#F4ECE0] text-[#94A3B8] border border-amber-200/40 opacity-70';
                }
              }

              return (
                <button
                  type="button"
                  key={opt.id}
                  onClick={() => handleSelectDivisionOption(opt)}
                  disabled={feedback !== null}
                  className={`py-3.5 px-4 rounded-2xl font-bold text-sm sm:text-base transition-all cursor-pointer min-h-[52px] tabular-nums ${btnStyle}`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {feedbackHint && (
            <div
              className={`rounded-2xl p-3.5 text-xs sm:text-sm font-bold text-center border ${
                feedback === 'correct'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {feedbackHint}
            </div>
          )}
        </>
      )}
    </div>
  );
};
