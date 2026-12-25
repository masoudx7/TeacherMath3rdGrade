import React, { useEffect, useRef, useState } from 'react';
import { playSound } from '../../utils/sound';
import { addMistakeInstant } from '../../utils/mistakeTracker';
import { Trophy, Flame, CheckCircle2, BarChart2, Image as ImageIcon, Disc, Hash } from 'lucide-react';
import confetti from 'canvas-confetti';
import { TallyVisual } from '../CurriculumVisual';

interface StatisticsGameProps {
  soundEnabled: boolean;
  onAddStars: (count: number) => void;
  onIncrementSolved: () => void;
  onWrongAnswer?: () => void;
}

type Mode = 'tally' | 'barchart' | 'pictograph' | 'probability';
type PictoKind = 'apple' | 'flower' | 'book' | 'bike';

const toFa = (n: number) => n.toLocaleString('fa-IR');

const PictographSymbol: React.FC<{ kind: PictoKind; half?: boolean; size?: 'sm' | 'md' }> = ({
  kind,
  half = false,
  size = 'md',
}) => {
  const dim = size === 'sm' ? 'w-5 h-5' : 'w-7 h-7 sm:w-8 sm:h-8';
  const clipId = `half-clip-${kind}-${size}`;

  const renderShape = () => {
    switch (kind) {
      case 'apple':
        return (
          <g>
            <circle cx={14} cy={16} r={9} fill="#EF4444" stroke="#991B1B" strokeWidth={1.6} />
            <path d="M14 7 C15 3.5, 19 3.5, 18.5 6" fill="none" stroke="#15803D" strokeWidth={2.2} strokeLinecap="round" />
            <circle cx={11} cy={13} r={1.8} fill="#FCA5A5" opacity={0.7} />
          </g>
        );
      case 'flower':
        return (
          <g>
            {[0, 72, 144, 216, 288].map((deg) => (
              <ellipse
                key={deg}
                cx={14}
                cy={7}
                rx={3.6}
                ry={5.6}
                fill="#FB7185"
                stroke="#BE123C"
                strokeWidth={1.2}
                transform={`rotate(${deg} 14 14)`}
              />
            ))}
            <circle cx={14} cy={14} r={3.6} fill="#FBBF24" stroke="#B45309" strokeWidth={1.2} />
          </g>
        );
      case 'book':
        return (
          <g>
            <rect x={4} y={5} width={20} height={18} rx={3} fill="#2563EB" stroke="#1E3A8A" strokeWidth={1.6} />
            <line x1={14} y1={5} x2={14} y2={23} stroke="#DBEAFE" strokeWidth={2} />
            <rect x={7} y={9} width={5} height={2.5} rx={1} fill="#BFDBFE" />
            <rect x={16} y={9} width={5} height={2.5} rx={1} fill="#BFDBFE" />
          </g>
        );
      case 'bike':
        return (
          <g fill="none" stroke="#0F766E" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <circle cx={7.5} cy={19} r={4.5} fill="#CCFBF1" />
            <circle cx={20.5} cy={19} r={4.5} fill="#CCFBF1" />
            <path d="M7.5 19 L13 12 L18.5 19 M13 12 L11 8.5 M18.5 19 L17 9.5 L19.5 9.5" />
          </g>
        );
    }
  };

  if (!half) {
    return (
      <svg viewBox="0 0 28 28" className={`${dim} shrink-0`} aria-hidden="true">
        {renderShape()}
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 28 28" className={`${dim} shrink-0`} role="img" aria-label="نصف شکل">
      <defs>
        <clipPath id={clipId}>
          <rect x={0} y={0} width={14} height={28} />
        </clipPath>
      </defs>
      <g opacity={0.18}>{renderShape()}</g>
      <g clipPath={`url(#${clipId})`}>{renderShape()}</g>
      <line x1={14} y1={3} x2={14} y2={25} stroke="#64748B" strokeWidth={1.3} strokeDasharray="2 2" />
    </svg>
  );
};

export const StatisticsGame: React.FC<StatisticsGameProps> = ({
  soundEnabled,
  onAddStars,
  onIncrementSolved,
  onWrongAnswer,
}) => {
  const [mode, setMode] = useState<Mode>('tally');
  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [selectedAns, setSelectedAns] = useState<number | string | null>(null);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [inspectedBarIdx, setInspectedBarIdx] = useState<number | null>(null);
  const [countedBundles, setCountedBundles] = useState<number>(0);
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

  const tallyQuestions = [
    {
      title: 'تعداد میوه‌های خریده شده',
      tallyText: '۲ بسته ۵تایی چوب‌خط + ۳ چوب‌خط تکی',
      question: 'تعداد کل چوب‌خط‌ها چقدر است؟',
      correct: 13,
      options: [12, 13, 14, 15],
      hint: 'هر دسته کامل چوب‌خط برابر با ۵ است. دسته‌ها را ۵تا ۵تا بشمار!',
    },
    {
      title: 'تعداد کتاب‌های مطالعه شده',
      tallyText: '۳ بسته ۵تایی چوب‌خط + ۱ چوب‌خط تکی',
      question: 'این چوب‌خط نشان‌دهنده چه عددی است؟',
      correct: 16,
      options: [15, 16, 17, 18],
      hint: '۳ تا دسته ۵تایی می‌شود ۱۵. ۱ واحد هم اضافه شده است.',
    },
    {
      title: 'تعداد مدادهای رنگی کلاس',
      tallyText: '۴ بسته ۵تایی چوب‌خط + ۲ چوب‌خط تکی',
      question: 'مجموع چوب‌خط‌ها کدام عدد است؟',
      correct: 22,
      options: [18, 20, 22, 24],
      hint: '۴ تا دسته ۵تایی می‌شود ۲۰ و ۲ چوب‌خط تکی اضافه می‌شود.',
    },
    {
      title: 'امتیاز تیم سبز در مسابقه',
      tallyText: '۳ بسته ۵تایی چوب‌خط + ۴ چوب‌خط تکی',
      question: 'تیم سبز چند امتیاز گرفته است؟',
      correct: 19,
      options: [17, 18, 19, 20],
      hint: '۱۵ + ۴ = ۱۹.',
    },
    {
      title: 'تعداد دانش‌آموزانی که امروز کتاب آوردند',
      tallyText: '۵ بسته ۵تایی چوب‌خط کامل',
      question: 'این ۵ دسته چوب‌خط چه عددی را نشان می‌دهند؟',
      correct: 25,
      options: [20, 24, 25, 30],
      hint: 'پنج تا پنج‌تایی بشمار: ۵، ۱۰، ۱۵، ۲۰، ۲۵.',
    },
  ];

  const barChartQuestions = [
    {
      title: 'نمودار علاقه دانش‌آموزان به ورزش‌ها',
      maxVal: 10,
      bars: [
        { name: 'فوتبال', count: 8, color: 'bg-[#314563]' },
        { name: 'والیبال', count: 5, color: 'bg-amber-500' },
        { name: 'شنا', count: 7, color: 'bg-teal-600' },
        { name: 'بسکتبال', count: 4, color: 'bg-rose-500' },
      ],
      question: 'کدام ورزش بیشترین طرفدار را دارد و چند نفر هستند؟',
      correct: 'فوتبال - ۸ نفر',
      options: ['فوتبال - ۸ نفر', 'شنا - ۷ نفر', 'والیبال - ۵ نفر', 'بسکتبال - ۴ نفر'],
      explanation: 'بلندترین ستون مربوط به فوتبال با ارتفاع ۸ واحد است.',
    },
    {
      title: 'نمودار تعداد گل‌های فروخته‌شده در گل‌فروشی',
      maxVal: 16,
      bars: [
        { name: 'رز', count: 12, color: 'bg-rose-500' },
        { name: 'مریم', count: 9, color: 'bg-emerald-600' },
        { name: 'لاله', count: 15, color: 'bg-amber-500' },
      ],
      question: 'تعداد گل‌های لاله چند تا از گل‌های مریم بیشتر است؟',
      correct: '۶ تا',
      options: ['۳ تا', '۶ تا', '۵ تا', '۹ تا'],
      explanation: 'لاله ۱۵ تا و مریم ۹ تا است: ۱۵ - ۹ = ۶ تا بیشتر.',
    },
    {
      title: 'نمودار میوه‌های چیده‌شده از باغ',
      maxVal: 15,
      bars: [
        { name: 'سیب', count: 10, color: 'bg-rose-500' },
        { name: 'پرتقال', count: 14, color: 'bg-amber-500' },
        { name: 'موز', count: 6, color: 'bg-emerald-600' },
        { name: 'انار', count: 12, color: 'bg-[#314563]' },
      ],
      question: 'کدام میوه کمترین تعداد چیده‌شده را دارد؟',
      correct: 'موز - ۶ تا',
      options: ['سیب - ۱۰ تا', 'پرتقال - ۱۴ تا', 'موز - ۶ تا', 'انار - ۱۲ تا'],
      explanation: 'کوتاه‌ترین ستون مربوط به موز با ۶ عدد است.',
    },
    {
      title: 'نمودار کتاب‌های امانت‌گرفته‌شده در هفته',
      maxVal: 12,
      bars: [
        { name: 'داستان', count: 11, color: 'bg-[#314563]' },
        { name: 'علمی', count: 6, color: 'bg-teal-600' },
        { name: 'شعر', count: 4, color: 'bg-amber-500' },
      ],
      question: 'مجموع کتاب‌های داستان و شعر چند جلد است؟',
      correct: '۱۵ جلد',
      options: ['۱۰ جلد', '۱۳ جلد', '۱۵ جلد', '۲۱ جلد'],
      explanation: 'داستان ۱۱ جلد و شعر ۴ جلد است: ۱۱ + ۴ = ۱۵ جلد.',
    },
    {
      title: 'نمودار تعداد دانش‌آموزان در کلاس‌های سوم',
      maxVal: 30,
      bars: [
        { name: 'سوم الف', count: 24, color: 'bg-[#314563]' },
        { name: 'سوم ب', count: 20, color: 'bg-emerald-600' },
        { name: 'سوم ج', count: 26, color: 'bg-amber-500' },
      ],
      question: 'کلاس سوم ج چند دانش‌آموز بیشتر از سوم ب دارد؟',
      correct: '۶ نفر',
      options: ['۲ نفر', '۴ نفر', '۶ نفر', '۸ نفر'],
      explanation: 'سوم ج ۲۶ نفر و سوم ب ۲۰ نفر دارد: ۲۶ - ۲۰ = ۶ نفر بیشتر.',
    },
  ];

  const pictographQuestions: Array<{
    title: string;
    kind: PictoKind;
    unitValue: number;
    legendText: string;
    rows: Array<{ label: string; count: number; half: boolean }>;
    question: string;
    correct: number;
    options: number[];
    explanation: string;
  }> = [
    {
      title: 'نمودار تصویری سیب‌های فروخته‌شده',
      kind: 'apple',
      unitValue: 2,
      legendText: 'راهنمای نمودار: هر شکل کامل نشان‌دهنده ۲ عدد سیب است',
      rows: [
        { label: 'شنبه', count: 3, half: false },
        { label: 'یکشنبه', count: 4, half: true },
        { label: 'دوشنبه', count: 2, half: false },
      ],
      question: 'روز یکشنبه چند عدد سیب فروخته شده است؟',
      correct: 9,
      options: [4, 5, 8, 9],
      explanation: 'روز یکشنبه ۴ سیب کامل (۴ × ۲ = ۸) و نصف یک سیب (۱) داریم: ۸ + ۱ = ۹ عدد سیب.',
    },
    {
      title: 'نمودار تصویری گل‌های باغچه مدرسه',
      kind: 'flower',
      unitValue: 5,
      legendText: 'راهنمای نمودار: هر شکل کامل نشان‌دهنده ۵ شاخه گل است',
      rows: [
        { label: 'کلاس اول', count: 2, half: false },
        { label: 'کلاس دوم', count: 3, half: false },
        { label: 'کلاس سوم', count: 4, half: false },
      ],
      question: 'کلاس سوم چند شاخه گل در باغچه کاشته است؟',
      correct: 20,
      options: [4, 9, 15, 20],
      explanation: 'کلاس سوم ۴ شکل گل دارد و هر شکل ۵ شاخه است: ۴ × ۵ = ۲۰ شاخه گل.',
    },
    {
      title: 'نمودار تصویری کتاب‌های خوانده‌شده در تابستان',
      kind: 'book',
      unitValue: 4,
      legendText: 'راهنمای نمودار: هر شکل کامل نشان‌دهنده ۴ جلد کتاب است',
      rows: [
        { label: 'امیر', count: 2, half: false },
        { label: 'سارا', count: 3, half: false },
        { label: 'رها', count: 1, half: true },
      ],
      question: 'رها در تابستان چند جلد کتاب خوانده است؟',
      correct: 6,
      options: [2, 4, 6, 8],
      explanation: 'یک کتاب کامل (۴) به اضافه نصف کتاب (۲): ۴ + ۲ = ۶ جلد کتاب.',
    },
    {
      title: 'نمودار تصویری تعداد دوچرخه‌ها در پارک',
      kind: 'bike',
      unitValue: 3,
      legendText: 'راهنمای نمودار: هر شکل کامل نشان‌دهنده ۳ دوچرخه است',
      rows: [
        { label: 'صبح', count: 2, half: false },
        { label: 'عصر', count: 5, half: false },
      ],
      question: 'عصر چند دوچرخه بیشتر از صبح در پارک بوده است؟',
      correct: 9,
      options: [3, 6, 9, 15],
      explanation: 'عصر ۳ شکل بیشتر از صبح دارد (۵ - ۲ = ۳ شکل). هر شکل ۳ دوچرخه است: ۳ × ۳ = ۹ دوچرخه.',
    },
  ];

  const probabilityQuestions = [
    {
      title: 'چرخنده شانس دو رنگ',
      slices: [
        { color: 'قرمز', count: 5, hex: '#e11d48', bg: 'bg-rose-600' },
        { color: 'آبی', count: 1, hex: '#0284c7', bg: 'bg-sky-600' },
      ],
      question: 'اگر چرخنده شانس را بچرخانیم، شانس ایستادن روی کدام رنگ «بیشتر» است؟',
      correct: 'قرمز',
      options: ['قرمز', 'آبی', 'هر دو برابرند', 'غیرممکن است'],
      explanation: 'چون بخش قرمز ۵ قسمت از ۶ قسمت را تشکیل داده، شانس ایستادن روی قرمز بسیار بیشتر است.',
    },
    {
      title: 'چرخنده شانس ۴ تکه',
      slices: [
        { color: 'سبز', count: 2, hex: '#059669', bg: 'bg-emerald-600' },
        { color: 'زرد', count: 2, hex: '#f59e0b', bg: 'bg-amber-500' },
      ],
      question: 'احتمال ایستادن چرخنده روی رنگ‌های سبز و زرد چگونه است؟',
      correct: 'برابر است',
      options: ['سبز بیشتر است', 'زرد بیشتر است', 'برابر است', 'غیرممکن است'],
      explanation: 'چون ۲ بخش سبز و ۲ بخش زرد وجود دارد (تعداد برابر)، احتمال ایستادن روی هر دو یکسان است.',
    },
    {
      title: 'چرخنده تک رنگ',
      slices: [{ color: 'سبز', count: 4, hex: '#059669', bg: 'bg-emerald-600' }],
      question: 'احتمال ایستادن چرخنده روی رنگ «بنفش» چگونه است؟',
      correct: 'غیرممکن',
      options: ['حتماً', 'احتمال زیاد', 'غیرممکن', 'ممکن'],
      explanation: 'چون هیچ بخش بنفشی روی چرخنده وجود ندارد، ایستادن روی بنفش کاملاً غیرممکن است!',
    },
  ];

  const [tallyIdx, setTallyIdx] = useState(0);
  const [chartIdx, setChartIdx] = useState(0);
  const [pictoIdx, setPictoIdx] = useState(0);
  const [probIdx, setProbIdx] = useState(0);

  const currentTally = tallyQuestions[tallyIdx];
  const currentChart = barChartQuestions[chartIdx];
  const currentPicto = pictographQuestions[pictoIdx];
  const currentProb = probabilityQuestions[probIdx];

  const switchMode = (nextMode: Mode) => {
    clearTimer();
    playSound('click', soundEnabled);
    setMode(nextMode);
    setFeedback(null);
    setSelectedAns(null);
    setInspectedBarIdx(null);
    setCountedBundles(0);
  };

  const handleAnswer = (ans: number | string) => {
    if (feedback !== null) return;
    setSelectedAns(ans);

    let isCorrect = false;
    if (mode === 'tally') isCorrect = Number(ans) === currentTally.correct;
    else if (mode === 'barchart') isCorrect = String(ans) === currentChart.correct;
    else if (mode === 'pictograph') isCorrect = Number(ans) === currentPicto.correct;
    else isCorrect = String(ans) === currentProb.correct;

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
        setInspectedBarIdx(null);
        setCountedBundles(0);
        if (mode === 'tally') setTallyIdx((prev) => (prev + 1) % tallyQuestions.length);
        else if (mode === 'barchart') setChartIdx((prev) => (prev + 1) % barChartQuestions.length);
        else if (mode === 'pictograph') setPictoIdx((prev) => (prev + 1) % pictographQuestions.length);
        else setProbIdx((prev) => (prev + 1) % probabilityQuestions.length);
      }, 1550);
    } else {
      setFeedback('wrong');
      playSound('wrong', soundEnabled);
      setStreak(0);
      onWrongAnswer?.();
      if (mode === 'tally') {
        addMistakeInstant(
          'statistics',
          `${currentTally.title} (${currentTally.tallyText}): ${currentTally.question}`,
          toFa(Number(ans)),
          toFa(currentTally.correct),
          `${currentTally.hint} (پاسخ درست: ${toFa(currentTally.correct)})`
        );
      } else if (mode === 'barchart') {
        addMistakeInstant(
          'statistics',
          `${currentChart.title}: ${currentChart.question}`,
          String(ans),
          currentChart.correct,
          currentChart.explanation
        );
      } else if (mode === 'pictograph') {
        addMistakeInstant(
          'statistics',
          `${currentPicto.title} (${currentPicto.legendText}): ${currentPicto.question}`,
          toFa(Number(ans)),
          toFa(currentPicto.correct),
          currentPicto.explanation
        );
      } else {
        addMistakeInstant(
          'statistics',
          `${currentProb.title}: ${currentProb.question}`,
          String(ans),
          currentProb.correct,
          currentProb.explanation
        );
      }
      clearTimer();
      timerRef.current = window.setTimeout(() => {
        setFeedback(null);
        setSelectedAns(null);
      }, 1300);
    }
  };

  const fullBundles = Math.floor(currentTally.correct / 5);

  return (
    <div className="clay-card p-4 sm:p-6 max-w-3xl mx-auto space-y-4 sm:space-y-5" dir="rtl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200/70 pb-3 sm:pb-4">
        <div>
          <h3 className="font-extrabold text-[#26354D] text-base sm:text-xl">
            آمار و احتمال (فصل ۷)
          </h3>
          <p className="text-[11px] sm:text-xs text-[#64748B] font-medium">
            چوب‌خط، نمودار ستونی، نمودار تصویری و چرخنده احتمال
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
          onClick={() => switchMode('tally')}
          className={`px-3 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer min-h-[38px] flex items-center gap-1.5 ${
            mode === 'tally' ? 'clay-btn-primary' : 'clay-soft text-[#526582] hover:text-[#26354D]'
          }`}
        >
          <Hash className="w-3.5 h-3.5" />
          <span>۱. چوب‌خط</span>
        </button>

        <button
          type="button"
          onClick={() => switchMode('barchart')}
          className={`px-3 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer min-h-[38px] flex items-center gap-1.5 ${
            mode === 'barchart' ? 'clay-btn-primary' : 'clay-soft text-[#526582] hover:text-[#26354D]'
          }`}
        >
          <BarChart2 className="w-3.5 h-3.5" />
          <span>۲. نمودار ستونی</span>
        </button>

        <button
          type="button"
          onClick={() => switchMode('pictograph')}
          className={`px-3 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer min-h-[38px] flex items-center gap-1.5 ${
            mode === 'pictograph' ? 'clay-btn-primary' : 'clay-soft text-[#526582] hover:text-[#26354D]'
          }`}
        >
          <ImageIcon className="w-3.5 h-3.5" />
          <span>۳. نمودار تصویری</span>
        </button>

        <button
          type="button"
          onClick={() => switchMode('probability')}
          className={`px-3 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer min-h-[38px] flex items-center gap-1.5 ${
            mode === 'probability' ? 'clay-btn-primary' : 'clay-soft text-[#526582] hover:text-[#26354D]'
          }`}
        >
          <Disc className="w-3.5 h-3.5" />
          <span>۴. چرخنده احتمال</span>
        </button>
      </div>

      {/* MODE 1: Tally */}
      {mode === 'tally' && (
        <div className="space-y-4 animate-fade-in">
          <div className="clay-inset p-4 sm:p-6 text-center space-y-4">
            <h4 className="text-sm sm:text-base font-extrabold text-[#26354D]">{currentTally.title}</h4>

            <div className="clay-soft p-4 max-w-sm mx-auto space-y-3">
              <div className="flex justify-center py-1">
                <TallyVisual count={currentTally.correct} strokeColor="#26354D" slashColor="#DC2626" size="lg" />
              </div>
              <div className="text-xs text-[#526582] font-bold">{currentTally.tallyText}</div>

              {/* Interactive 5-bundle skip counter */}
              <div className="pt-2 border-t border-amber-200/70 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    playSound('pop', soundEnabled);
                    setCountedBundles((c) => (c >= fullBundles ? 0 : c + 1));
                  }}
                  className="clay-btn-warm px-3 py-1 rounded-xl text-[11px] font-extrabold cursor-pointer"
                >
                  {countedBundles >= fullBundles
                    ? 'شمارش دوباره بسته‌های ۵تایی'
                    : `شمارش بسته بعدی (+۵)`}
                </button>
                {countedBundles > 0 && (
                  <span className="text-xs font-extrabold text-amber-900 bg-amber-100 border border-amber-200 px-2.5 py-1 rounded-xl tabular-nums">
                    {toFa(countedBundles)} بسته = {toFa(countedBundles * 5)}
                  </span>
                )}
              </div>
            </div>

            <p className="text-xs sm:text-sm font-extrabold text-[#26354D] bg-white/85 px-3.5 py-2.5 rounded-xl border border-amber-200/70">
              {currentTally.question}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {currentTally.options.map((opt, idx) => {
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
              <span>آفرین! تعداد چوب‌خط‌ها درست محاسبه شد.</span>
            </div>
          )}
        </div>
      )}

      {/* MODE 2: Bar Chart */}
      {mode === 'barchart' && (
        <div className="space-y-4 animate-fade-in">
          <div className="clay-inset p-4 sm:p-6 text-center space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm sm:text-base font-extrabold text-[#26354D]">{currentChart.title}</h4>
              <span className="text-[11px] font-bold text-[#526582]">
                روی هر ستون بزن تا خط‌کش مقدارش را ببینی
              </span>
            </div>

            <div className="clay-soft p-3 sm:p-5 max-w-lg mx-auto space-y-2">
              <div className="relative h-48 sm:h-56 flex items-end justify-between px-3 sm:px-6 pt-6 pb-2 border-b-2 border-[#26354D]/30">
                {[1, 0.75, 0.5, 0.25].map((ratio, rIdx) => (
                  <div
                    key={rIdx}
                    style={{ top: `${(1 - ratio) * 100}%` }}
                    className="absolute inset-x-0 border-b border-dashed border-amber-300/60 text-[10px] font-bold text-[#64748B] text-left pl-1 tabular-nums pointer-events-none"
                  >
                    {toFa(Math.round(currentChart.maxVal * ratio))}
                  </div>
                ))}

                {/* Interactive dashed ruler line for inspected bar */}
                {inspectedBarIdx !== null && (
                  <div
                    style={{
                      bottom: `${Math.min(100, Math.max(8, (currentChart.bars[inspectedBarIdx].count / currentChart.maxVal) * 100))}%`,
                    }}
                    className="absolute inset-x-0 border-b-2 border-dashed border-amber-600 pointer-events-none z-20"
                  />
                )}

                {currentChart.bars.map((bar, idx) => {
                  const heightPercent = Math.min(100, Math.max(8, (bar.count / currentChart.maxVal) * 100));
                  const isInspected = inspectedBarIdx === idx;
                  return (
                    <button
                      type="button"
                      key={idx}
                      onClick={() => {
                        playSound('pop', soundEnabled);
                        setInspectedBarIdx((prev) => (prev === idx ? null : idx));
                      }}
                      className="flex flex-col items-center h-full justify-end flex-1 max-w-[82px] px-1 relative z-10 cursor-pointer group"
                    >
                      <span
                        className={`text-xs sm:text-sm font-extrabold px-2 py-0.5 rounded-lg mb-1 tabular-nums transition-all ${
                          isInspected
                            ? 'clay-btn-warm scale-110'
                            : 'bg-[#F4ECE0] text-[#26354D] border border-amber-200'
                        }`}
                      >
                        {toFa(bar.count)}
                      </span>
                      <div
                        style={{ height: `${heightPercent}%` }}
                        className={`w-full rounded-t-xl transition-all duration-500 shadow-sm ${bar.color} ${
                          isInspected ? 'ring-2 ring-amber-400 ring-offset-2' : 'group-hover:opacity-90'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="flex justify-between px-3 sm:px-6 pt-1">
                {currentChart.bars.map((bar, idx) => (
                  <div key={idx} className="flex-1 max-w-[82px] text-center px-0.5">
                    <span className="text-xs sm:text-sm font-extrabold text-[#26354D] block truncate">
                      {bar.name}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <p className="text-xs sm:text-sm font-extrabold text-[#26354D] bg-white/85 px-3.5 py-2.5 rounded-xl border border-amber-200/70">
              {currentChart.question}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {currentChart.options.map((opt, idx) => {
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
                  className={`py-3 sm:py-4 px-3 rounded-2xl font-extrabold text-sm sm:text-base transition-all cursor-pointer min-h-[50px] ${btnClass}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {feedback === 'correct' && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-center text-xs sm:text-sm font-bold text-emerald-900 flex items-center justify-center gap-2 animate-scale-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>پاسخ صحیح است! {currentChart.explanation}</span>
            </div>
          )}
        </div>
      )}

      {/* MODE 3: Pictograph */}
      {mode === 'pictograph' && (
        <div className="space-y-4 animate-fade-in">
          <div className="clay-inset p-4 sm:p-6 text-center space-y-4">
            <h4 className="text-sm sm:text-base font-extrabold text-[#26354D]">{currentPicto.title}</h4>

            <div className="inline-flex items-center gap-2 bg-amber-50 border border-amber-200 px-3.5 py-1.5 rounded-xl text-xs font-extrabold text-amber-950">
              <PictographSymbol kind={currentPicto.kind} size="sm" />
              <span>{currentPicto.legendText}</span>
            </div>

            <div className="clay-soft p-3 sm:p-4 max-w-lg mx-auto space-y-2.5 text-right">
              {currentPicto.rows.map((row, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-3 bg-[#FBF6EC] border border-amber-200/70 rounded-xl px-3 py-2"
                >
                  <span className="text-xs sm:text-sm font-extrabold text-[#26354D] min-w-[78px]">
                    {row.label}
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap justify-start flex-1">
                    {Array.from({ length: row.count }).map((_, i) => (
                      <PictographSymbol key={i} kind={currentPicto.kind} />
                    ))}
                    {row.half && <PictographSymbol kind={currentPicto.kind} half />}
                  </div>
                </div>
              ))}
            </div>

            <p className="text-xs sm:text-sm font-extrabold text-[#26354D] bg-white/85 px-3.5 py-2.5 rounded-xl border border-amber-200/70">
              {currentPicto.question}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {currentPicto.options.map((opt, idx) => {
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
              <span>آفرین! {currentPicto.explanation}</span>
            </div>
          )}
        </div>
      )}

      {/* MODE 4: Probability Spinner */}
      {mode === 'probability' && (() => {
        const totalCount = currentProb.slices.reduce((acc, s) => acc + s.count, 0) || 1;
        let currentDeg = 0;
        const gradientStops = currentProb.slices
          .map((s) => {
            const startDeg = currentDeg;
            const sliceDeg = (s.count / totalCount) * 360;
            currentDeg += sliceDeg;
            return `${s.hex} ${startDeg}deg ${currentDeg}deg`;
          })
          .join(', ');
        const conicBg = `conic-gradient(${gradientStops})`;

        return (
          <div className="space-y-4 animate-fade-in">
            <div className="clay-inset p-4 sm:p-6 text-center space-y-4">
              <span className="text-xs sm:text-sm font-extrabold text-[#26354D] bg-white/80 px-3.5 py-1 rounded-full border border-amber-200/70 inline-block">
                {currentProb.title}
              </span>

              <div className="clay-soft p-4 max-w-sm mx-auto space-y-3">
                <div className="relative w-32 h-32 sm:w-40 sm:h-40 mx-auto">
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-20 text-[#26354D] font-extrabold text-lg">
                    ▼
                  </div>

                  <div
                    style={{ background: conicBg }}
                    className="w-full h-full rounded-full border-4 border-[#FBF6EC] shadow-md relative overflow-hidden flex items-center justify-center ring-2 ring-amber-300/70"
                  >
                    <div className="w-8 h-8 rounded-full bg-white border-2 border-[#26354D] shadow-sm z-10 flex items-center justify-center font-bold text-amber-600 text-xs">
                      ★
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  {currentProb.slices.map((sp, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-1.5 bg-[#FBF6EC] px-2.5 py-1 rounded-lg border border-amber-200/70 text-xs font-bold text-[#26354D] tabular-nums"
                    >
                      <span className={`w-3 h-3 rounded-full ${sp.bg}`} />
                      <span>
                        {sp.color}: {toFa(sp.count)} بخش
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <p className="text-xs sm:text-sm font-extrabold text-[#26354D] bg-white/85 px-3.5 py-2.5 rounded-xl border border-amber-200/70">
                {currentProb.question}
              </p>
            </div>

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
                    className={`py-3 sm:py-4 px-4 rounded-2xl font-extrabold text-base sm:text-xl transition-all cursor-pointer min-h-[50px] ${btnClass}`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            {feedback === 'correct' && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-center text-xs sm:text-sm font-bold text-emerald-900 flex items-center justify-center gap-2 animate-scale-in">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>درست پاسخ دادی! {currentProb.explanation}</span>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
};
