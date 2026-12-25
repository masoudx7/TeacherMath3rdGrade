import React, { useState } from 'react';
import { playSound } from '../../utils/sound';
import { addMistakeInstant } from '../../utils/mistakeTracker';
import { Coins, Trophy, Target, CheckCircle2, RefreshCw, Sparkles } from 'lucide-react';
import confetti from 'canvas-confetti';

interface PlaceValueBuilderProps {
  soundEnabled: boolean;
  onAddStars: (count: number) => void;
  onIncrementSolved: () => void;
  onWrongAnswer?: () => void;
}

interface Mission {
  target: number;
  prompt: string;
  hint: string;
}

const MISSIONS: Mission[] = [
  { target: 4205, prompt: 'عدد «چهار هزار و دویست و پنج» را بساز!', hint: 'صدگان ۲ و دهگان ۰ است؛ صفرِ دهگان را فراموش نکن.' },
  { target: 6083, prompt: 'عدد «شش هزار و هشتاد و سه» را بساز!', hint: 'در این عدد هیچ صدتایی نداریم (صدگان = ۰).' },
  { target: 3540, prompt: 'مبلغ ۳۵٬۴۰۰ ریال را به تومان در جدول بساز!', hint: 'یک صفر از ریال بردار: ۳٬۵۴۰ تومان.' },
  { target: 7009, prompt: 'عدد «هفت هزار و نه» را بساز!', hint: 'فقط هزارگان (۷) و یکان (۹) داریم.' },
  { target: 5321, prompt: 'عدد گسترده ۵٬۰۰۰ + ۳۰۰ + ۲۰ + ۱ را بساز!', hint: 'هزارتایی ۵، صدتایی ۳، ده‌تایی ۲، یکی ۱.' },
  { target: 8160, prompt: 'عدد «هشت هزار و صد و شصت» را بساز!', hint: 'هزارگان ۸، صدگان ۱، دهگان ۶ و یکان ۰.' },
];

const toFa = (n: number) => n.toLocaleString('fa-IR');

export const PlaceValueBuilder: React.FC<PlaceValueBuilderProps> = ({
  soundEnabled,
  onAddStars,
  onIncrementSolved,
  onWrongAnswer,
}) => {
  const [thousands, setThousands] = useState<number>(3);
  const [hundreds, setHundreds] = useState<number>(4);
  const [tens, setTens] = useState<number>(2);
  const [ones, setOnes] = useState<number>(5);
  const [mode, setMode] = useState<'mission' | 'explore'>('mission');
  const [missionIdx, setMissionIdx] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [feedback, setFeedback] = useState<{ type: 'correct' | 'wrong'; text: string } | null>(null);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const currentMission = MISSIONS[missionIdx];
  const totalNumber = thousands * 1000 + hundreds * 100 + tens * 10 + ones;
  const tomanValue = totalNumber;
  const rialValue = totalNumber * 10;

  const handleUpdate = (type: 'thousands' | 'hundreds' | 'tens' | 'ones', delta: number) => {
    playSound('click', soundEnabled);
    setFeedback(null);
    if (type === 'thousands') setThousands((prev) => Math.max(0, Math.min(9, prev + delta)));
    if (type === 'hundreds') setHundreds((prev) => Math.max(0, Math.min(9, prev + delta)));
    if (type === 'tens') setTens((prev) => Math.max(0, Math.min(9, prev + delta)));
    if (type === 'ones') setOnes((prev) => Math.max(0, Math.min(9, prev + delta)));
  };

  const handleResetDigits = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    playSound('click', soundEnabled);
    setThousands(0);
    setHundreds(0);
    setTens(0);
    setOnes(0);
    setFeedback(null);
  };

  const handleCheckMission = () => {
    if (totalNumber === currentMission.target) {
      playSound('correct', soundEnabled);
      setScore((s) => s + 10);
      setFeedback({
        type: 'correct',
        text: `آفرین! عدد ${toFa(currentMission.target)} را دقیق ساختی! +۲ ستاره`,
      });
      onAddStars(2);
      onIncrementSolved();
      confetti({ particleCount: 45, spread: 55, origin: { y: 0.65 } });
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setFeedback(null);
        setMissionIdx((prev) => (prev + 1) % MISSIONS.length);
      }, 1600);
    } else {
      playSound('wrong', soundEnabled);
      onWrongAnswer?.();
      addMistakeInstant(
        'place_value',
        currentMission.prompt,
        toFa(totalNumber),
        toFa(currentMission.target),
        currentMission.hint
      );
      setFeedback({
        type: 'wrong',
        text: `الان عدد ${toFa(totalNumber)} ساخته شده. دوباره تلاش کن! راهنما: ${currentMission.hint}`,
      });
    }
  };

  const columns = [
    {
      key: 'thousands' as const,
      label: 'هزارتایی',
      value: thousands,
      subtotal: thousands * 1000,
      box: 'bg-blue-50 border-blue-200',
      title: 'text-blue-900',
      digit: 'text-blue-700',
      minus: 'bg-blue-200 hover:bg-blue-300 text-blue-900',
      plus: 'bg-blue-600 hover:bg-blue-700 text-white',
      sub: 'text-blue-600',
    },
    {
      key: 'hundreds' as const,
      label: 'صدتایی',
      value: hundreds,
      subtotal: hundreds * 100,
      box: 'bg-emerald-50 border-emerald-200',
      title: 'text-emerald-900',
      digit: 'text-emerald-700',
      minus: 'bg-emerald-200 hover:bg-emerald-300 text-emerald-900',
      plus: 'bg-emerald-600 hover:bg-emerald-700 text-white',
      sub: 'text-emerald-600',
    },
    {
      key: 'tens' as const,
      label: 'ده‌تایی',
      value: tens,
      subtotal: tens * 10,
      box: 'bg-amber-50 border-amber-200',
      title: 'text-amber-900',
      digit: 'text-amber-700',
      minus: 'bg-amber-200 hover:bg-amber-300 text-amber-900',
      plus: 'bg-amber-500 hover:bg-amber-600 text-white',
      sub: 'text-amber-600',
    },
    {
      key: 'ones' as const,
      label: 'یکی',
      value: ones,
      subtotal: ones,
      box: 'bg-rose-50 border-rose-200',
      title: 'text-rose-900',
      digit: 'text-rose-700',
      minus: 'bg-rose-200 hover:bg-rose-300 text-rose-900',
      plus: 'bg-rose-500 hover:bg-rose-600 text-white',
      sub: 'text-rose-600',
    },
  ];

  return (
    <div className="clay-card p-4 sm:p-6 max-w-3xl mx-auto space-y-5 dir-rtl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-100/80 pb-4">
        <div>
          <h3 className="font-extrabold text-[#26354D] text-lg sm:text-xl flex items-center gap-2">
            <span>جدول ارزش مکانی و واحد پول</span>
          </h3>
          <p className="text-xs text-slate-500">پایه سوم ابتدایی - مأموریت عددسازی ۴ رقمی و تبدیل تومان ↔ ریال</p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-amber-100/80 text-amber-900 border border-amber-200 font-bold px-2.5 py-1 rounded-xl text-xs sm:text-sm tabular-nums">
            <Trophy className="w-4 h-4 text-amber-600" />
            <span>امتیاز: {toFa(score)}</span>
          </div>
          <button
            type="button"
            onClick={handleResetDigits}
            className="clay-soft px-2.5 py-1.5 hover:bg-white text-[#26354D] font-bold text-xs rounded-xl flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>صفر کن</span>
          </button>
        </div>
      </div>

      {/* Mode Switch */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            playSound('click', soundEnabled);
            setMode('mission');
            setFeedback(null);
          }}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
            mode === 'mission'
              ? 'clay-btn-primary'
              : 'clay-soft text-slate-600 hover:bg-white'
          }`}
        >
          <Target className="w-4 h-4" />
          <span>مأموریت‌های امتیازدار</span>
        </button>
        <button
          type="button"
          onClick={() => {
            playSound('click', soundEnabled);
            setMode('explore');
            setFeedback(null);
          }}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
            mode === 'explore'
              ? 'clay-btn-warm font-extrabold'
              : 'clay-soft text-slate-600 hover:bg-white'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>کاوش آزاد</span>
        </button>
      </div>

      {/* Mission Banner */}
      {mode === 'mission' && (
        <div className="clay-inset p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-amber-900 bg-white px-2.5 py-0.5 rounded-full border border-amber-200 tabular-nums">
              مأموریت {toFa(missionIdx + 1)} از {toFa(MISSIONS.length)}
            </span>
            <button
              type="button"
              onClick={() => {
                if (timerRef.current) clearTimeout(timerRef.current);
                playSound('click', soundEnabled);
                setFeedback(null);
                setMissionIdx((prev) => (prev + 1) % MISSIONS.length);
              }}
              className="text-[11px] font-bold text-[#26354D] hover:text-amber-700 hover:underline cursor-pointer"
            >
              مأموریت بعدی ←
            </button>
          </div>
          <p className="text-sm sm:text-base font-extrabold text-[#26354D]">{currentMission.prompt}</p>
        </div>
      )}

      {/* Number Display Card */}
      <div className="bg-gradient-to-br from-[#2B3D5B] to-[#203048] text-[#FFFBF2] rounded-3xl p-5 sm:p-6 text-center shadow-md space-y-3">
        <span className="text-xs font-bold text-amber-100/80">عدد ساخته شده (هم‌راستا با جدول زیر):</span>
        <div className="text-4xl sm:text-5xl font-extrabold tracking-widest text-amber-300 tabular-nums" dir="ltr">
          {toFa(totalNumber)}
        </div>
        <div className="text-xs sm:text-sm font-bold text-amber-50/90 tabular-nums" dir="ltr">
          {toFa(thousands * 1000)} + {toFa(hundreds * 100)} + {toFa(tens * 10)} + {toFa(ones)}
        </div>
      </div>

      {/* Place Value Table Controls — Strictly LTR so Thousands is always Left and Ones is always Right */}
      <div dir="ltr" className="grid grid-cols-4 gap-1.5 sm:gap-4 text-center">
        {columns.map((col) => (
          <div key={col.key} dir="rtl" className={`${col.box} border rounded-2xl p-2 sm:p-3 space-y-1.5 sm:space-y-2 shadow-xs`}>
            <span className={`text-[10px] sm:text-xs font-extrabold ${col.title} block truncate`}>{col.label}</span>
            <div className={`text-xl sm:text-2xl font-extrabold ${col.digit} tabular-nums`}>{toFa(col.value)}</div>
            {/* Visual dot strip showing digit count 0..9 */}
            <div className="flex flex-wrap justify-center gap-0.5 min-h-[10px] px-1" aria-hidden="true">
              {Array.from({ length: col.value }).map((_, idx) => (
                <span key={idx} className={`w-1.5 h-1.5 rounded-full ${col.plus.split(' ')[0]}`} />
              ))}
            </div>
            <div className="flex items-center justify-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={() => handleUpdate(col.key, -1)}
                aria-label={`کم کردن یک ${col.label}`}
                className={`w-7 h-7 sm:w-9 sm:h-9 rounded-xl ${col.minus} font-extrabold cursor-pointer text-sm`}
              >
                −
              </button>
              <button
                type="button"
                onClick={() => handleUpdate(col.key, 1)}
                aria-label={`اضافه کردن یک ${col.label}`}
                className={`w-7 h-7 sm:w-9 sm:h-9 rounded-xl ${col.plus} font-extrabold cursor-pointer text-sm`}
              >
                +
              </button>
            </div>
            <span className={`text-[10px] sm:text-[11px] ${col.sub} font-bold block tabular-nums truncate`}>{toFa(col.subtotal)}</span>
          </div>
        ))}
      </div>

      {/* Check Mission Button & Feedback */}
      {mode === 'mission' && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={handleCheckMission}
            className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>بررسی پاسخ من</span>
          </button>

          {feedback && (
            <div
              className={`rounded-2xl p-3 text-center text-xs sm:text-sm font-bold border-2 ${
                feedback.type === 'correct'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-rose-50 border-rose-300 text-rose-800'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </div>
      )}

      {/* Currency Converter Section */}
      <div className="bg-amber-50 border-2 border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Coins className="w-8 h-8 text-amber-600 shrink-0" />
          <div>
            <h4 className="font-black text-slate-800 text-sm">تبدیل واحد پول (تومان ↔ ریال)</h4>
            <p className="text-xs text-slate-500">هر ۱ تومان برابر با ۱۰ ریال است</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <div className="bg-white px-4 py-2 rounded-xl border border-amber-300 font-black text-amber-900 text-sm tabular-nums">
            {toFa(tomanValue)} تومان
          </div>
          <span className="font-bold text-slate-400">=</span>
          <div className="bg-white px-4 py-2 rounded-xl border border-amber-300 font-black text-amber-900 text-sm tabular-nums">
            {toFa(rialValue)} ریال
          </div>
        </div>
      </div>
    </div>
  );
};
