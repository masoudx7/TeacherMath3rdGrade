import React, { useEffect, useRef, useState } from 'react';
import { playSound } from '../../utils/sound';
import { addMistakeInstant } from '../../utils/mistakeTracker';
import confetti from 'canvas-confetti';
import { CheckCircle2, Trophy, Sun, Moon } from 'lucide-react';

interface ClockToolProps {
  soundEnabled: boolean;
  onAddStars: (count: number) => void;
  onIncrementSolved: () => void;
  onWrongAnswer?: () => void;
}

const toFaDigits = (value: number | string): string =>
  String(value).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

const formatClockTime = (hour: number, minute: number, isPersian = true): string => {
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  const raw = `${hh}:${mm}`;
  return isPersian ? toFaDigits(raw) : raw;
};

export const ClockTool: React.FC<ClockToolProps> = ({
  soundEnabled,
  onAddStars,
  onIncrementSolved,
  onWrongAnswer,
}) => {
  const [mode24h, setMode24h] = useState<boolean>(false);
  const [hours, setHours] = useState<number>(4);
  const [minutes, setMinutes] = useState<number>(30);
  const [targetHour, setTargetHour] = useState<number>(7);
  const [targetMin, setTargetMin] = useState<number>(15);
  const [score, setScore] = useState<number>(0);
  const [message, setMessage] = useState<{ status: 'correct' | 'wrong'; text: string } | null>(null);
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

  const pickNextTarget = (use24h: boolean) => {
    const newH = use24h
      ? Math.floor(Math.random() * 11) + 13
      : Math.floor(Math.random() * 12) + 1;
    const newM = [0, 5, 10, 15, 20, 30, 45, 50][Math.floor(Math.random() * 8)];
    setTargetHour(newH);
    setTargetMin(newM);
  };

  const handleToggleMode = (use24h: boolean) => {
    clearTimer();
    playSound('click', soundEnabled);
    setMode24h(use24h);
    setMessage(null);
    pickNextTarget(use24h);
  };

  const handleHourChange = (delta: number) => {
    playSound('click', soundEnabled);
    setHours((prev) => {
      let next = prev + delta;
      if (next > 12) next = 1;
      if (next < 1) next = 12;
      return next;
    });
  };

  const handleMinuteChange = (delta: number) => {
    playSound('click', soundEnabled);
    setMinutes((prev) => {
      let next = prev + delta;
      if (next >= 60) next = 0;
      if (next < 0) next = 55;
      return next;
    });
  };

  const normalizedTargetHour12 = targetHour > 12 ? targetHour - 12 : targetHour;

  const handleCheckClock = () => {
    const isMatch = hours === normalizedTargetHour12 && minutes === targetMin;

    if (isMatch) {
      playSound('correct', soundEnabled);
      confetti({ particleCount: 40, spread: 50 });
      setScore((prev) => prev + 10);
      setMessage({
        status: 'correct',
        text: mode24h
          ? `آفرین! ساعت ${formatClockTime(targetHour, targetMin)} بعدازظهر دقیقاً با عقربه روی ${formatClockTime(normalizedTargetHour12, targetMin)} یکی است.`
          : 'آفرین! عقربه‌ها دقیقاً زمان هدف را نشان می‌دهند.',
      });
      onAddStars(1);
      onIncrementSolved();
      clearTimer();
      timerRef.current = window.setTimeout(() => {
        pickNextTarget(mode24h);
        setMessage(null);
      }, 1650);
    } else {
      playSound('wrong', soundEnabled);
      onWrongAnswer?.();
      const targetFa = formatClockTime(targetHour, targetMin);
      const chosenFa = formatClockTime(hours, minutes);
      setMessage({
        status: 'wrong',
        text: mode24h
          ? `دقت کن! ساعت ${targetFa} در زمان ۲۴ ساعته یعنی ${toFaDigits(targetHour)} - ۱۲ = ${toFaDigits(normalizedTargetHour12)}، پس عقربه کوچک باید روی ${toFaDigits(normalizedTargetHour12)} و دقیقه‌شمار روی دقیقه ${toFaDigits(String(targetMin).padStart(2, '0'))} باشد.`
          : `دقت کن! زمان هدف ${targetFa} است اما تو ${chosenFa} ساختی.`,
      });
      const minuteHandNumber = targetMin === 0 ? 12 : targetMin / 5;
      addMistakeInstant(
        'patterns',
        mode24h
          ? `تنظیم ساعت عقربه‌ای برای زمان ۲۴ ساعته ${targetFa}`
          : `تنظیم ساعت عقربه‌ای روی زمان ${targetFa}`,
        chosenFa,
        targetFa,
        mode24h
          ? `برای تبدیل ساعت بعدازظهر ${targetFa}، عدد ۱۲ را از ساعت کم می‌کنیم (${toFaDigits(normalizedTargetHour12)}). دقیقه‌شمار باید روی عدد ${toFaDigits(minuteHandNumber)} (${toFaDigits(String(targetMin).padStart(2, '0'))} دقیقه) باشد.`
          : `عقربه کوچک (ساعت‌شمار) باید روی ${toFaDigits(normalizedTargetHour12)} و عقربه بزرگ (دقیقه‌شمار) باید روی عدد ${toFaDigits(minuteHandNumber)} (${toFaDigits(String(targetMin).padStart(2, '0'))} دقیقه) قرار بگیرد.`
      );
    }
  };

  const minuteAngle = minutes * 6;
  const hourAngle = (hours % 12) * 30 + minutes * 0.5;

  return (
    <div className="clay-card p-4 sm:p-6 max-w-3xl mx-auto space-y-5 sm:space-y-6" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200/70 pb-4">
        <div>
          <h3 className="font-extrabold text-[#26354D] text-lg sm:text-xl">
            ساعت و زمان‌خوانی
          </h3>
          <p className="text-xs text-[#64748B] font-medium">
            پایه سوم ابتدایی - ساعت ۱۲ ساعته و تبدیل به ۲۴ ساعته
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold px-3 py-1.5 rounded-xl text-xs sm:text-sm tabular-nums">
            <Trophy className="w-4 h-4 text-emerald-600" />
            <span>امتیاز: {score.toLocaleString('fa-IR')}</span>
          </div>
          <div className="bg-amber-50 border border-amber-200 text-amber-950 font-bold px-3.5 py-1.5 rounded-xl text-xs sm:text-sm tabular-nums">
            ساعت هدف:{' '}
            <span dir="ltr" className="text-base sm:text-lg font-extrabold text-[#26354D] inline-block">
              {formatClockTime(targetHour, targetMin)}
            </span>
          </div>
        </div>
      </div>

      {/* Mode Switch */}
      <div className="flex clay-inset p-1.5 rounded-2xl gap-1.5 max-w-md mx-auto">
        <button
          type="button"
          onClick={() => handleToggleMode(false)}
          className={`flex-1 py-2 px-3 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
            !mode24h ? 'clay-btn-warm' : 'text-[#526582] hover:bg-white/60'
          }`}
        >
          <Sun className="w-3.5 h-3.5" />
          <span>ساعت معمولی (۱۲ ساعته)</span>
        </button>
        <button
          type="button"
          onClick={() => handleToggleMode(true)}
          className={`flex-1 py-2 px-3 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
            mode24h ? 'clay-btn-primary' : 'text-[#526582] hover:bg-white/60'
          }`}
        >
          <Moon className="w-3.5 h-3.5" />
          <span>بعدازظهر (۲۴ ساعته)</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-6 sm:gap-10 py-2">
        {/* Accessible SVG Analog Clock */}
        <svg
          viewBox="0 0 220 220"
          className="w-56 h-56 drop-shadow-sm shrink-0"
          role="img"
          aria-label={`ساعت عقربه‌ای نشان‌دهنده ${formatClockTime(hours, minutes)}`}
        >
          <circle cx={110} cy={110} r={104} fill="#FFFDF8" stroke="#314563" strokeWidth={7} />
          <circle cx={110} cy={110} r={96} fill="#FBF6EC" stroke="#E2D2B8" strokeWidth={1.5} />

          {/* 60 minute ticks & 12 hour ticks */}
          {Array.from({ length: 60 }).map((_, i) => {
            const rad = ((i * 6 - 90) * Math.PI) / 180;
            const isHour = i % 5 === 0;
            const r1 = isHour ? 86 : 91;
            const r2 = 95;
            return (
              <line
                key={i}
                x1={110 + r1 * Math.cos(rad)}
                y1={110 + r1 * Math.sin(rad)}
                x2={110 + r2 * Math.cos(rad)}
                y2={110 + r2 * Math.sin(rad)}
                stroke={isHour ? '#26354D' : '#94A3B8'}
                strokeWidth={isHour ? 2.5 : 1.2}
                strokeLinecap="round"
              />
            );
          })}

          {/* Clock Numbers 1 to 12 */}
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((num) => {
            const angle = ((num * 30 - 90) * Math.PI) / 180;
            const x = 110 + 72 * Math.cos(angle);
            const y = 110 + 72 * Math.sin(angle);
            return (
              <text
                key={num}
                x={x}
                y={y}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#26354D"
                fontSize="16"
                fontWeight="800"
              >
                {toFaDigits(num)}
              </text>
            );
          })}

          {/* Hour Hand (Rose, shorter & thicker) */}
          <line
            x1={110}
            y1={110}
            x2={110}
            y2={56}
            stroke="#E11D48"
            strokeWidth={6}
            strokeLinecap="round"
            transform={`rotate(${hourAngle} 110 110)`}
            style={{ transition: 'transform 250ms ease-out' }}
          />

          {/* Minute Hand (Navy/Sky, longer & thinner) */}
          <line
            x1={110}
            y1={110}
            x2={110}
            y2={34}
            stroke="#0284C7"
            strokeWidth={4}
            strokeLinecap="round"
            transform={`rotate(${minuteAngle} 110 110)`}
            style={{ transition: 'transform 250ms ease-out' }}
          />

          {/* Center Pin */}
          <circle cx={110} cy={110} r={6.5} fill="#26354D" stroke="#FFFDF8" strokeWidth={2.5} />
        </svg>

        {/* Digital Clock Display & Controls */}
        <div className="space-y-4 text-center">
          <div
            dir="ltr"
            className="bg-[#22324A] text-amber-300 font-mono text-4xl font-extrabold px-6 py-3 rounded-2xl border-2 border-[#314563] shadow-md tabular-nums"
          >
            {formatClockTime(hours, minutes)}
          </div>
          {mode24h && (
            <p className="text-[11px] font-bold text-[#26354D] clay-soft px-3 py-1.5 rounded-xl">
              راهنما: برای بعدازظهر، ۱۲ تا از ساعت هدف کم کن!
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            {/* Hour controls */}
            <div className="bg-rose-50/90 border border-rose-200 rounded-2xl p-2.5 space-y-1.5">
              <span className="text-xs font-extrabold text-rose-900 block">ساعت‌شمار</span>
              <div className="flex items-center justify-center gap-1.5">
                <button
                  type="button"
                  aria-label="کم کردن یک ساعت"
                  onClick={() => handleHourChange(-1)}
                  className="px-3 py-1.5 bg-rose-100 hover:bg-rose-200 text-rose-900 font-extrabold rounded-xl text-sm cursor-pointer min-w-[40px] min-h-[38px]"
                >
                  −
                </button>
                <button
                  type="button"
                  aria-label="اضافه کردن یک ساعت"
                  onClick={() => handleHourChange(1)}
                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-extrabold rounded-xl text-sm cursor-pointer min-w-[40px] min-h-[38px]"
                >
                  +
                </button>
              </div>
            </div>

            {/* Minute controls */}
            <div className="bg-sky-50/90 border border-sky-200 rounded-2xl p-2.5 space-y-1.5">
              <span className="text-xs font-extrabold text-sky-900 block">دقیقه‌شمار</span>
              <div className="flex items-center justify-center gap-1.5">
                <button
                  type="button"
                  aria-label="کم کردن پنج دقیقه"
                  onClick={() => handleMinuteChange(-5)}
                  className="px-3 py-1.5 bg-sky-100 hover:bg-sky-200 text-sky-900 font-extrabold rounded-xl text-sm cursor-pointer min-w-[44px] min-h-[38px]"
                >
                  −۵
                </button>
                <button
                  type="button"
                  aria-label="اضافه کردن پنج دقیقه"
                  onClick={() => handleMinuteChange(5)}
                  className="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white font-extrabold rounded-xl text-sm cursor-pointer min-w-[44px] min-h-[38px]"
                >
                  +۵
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <button
          type="button"
          onClick={handleCheckClock}
          className="w-full clay-btn-primary font-extrabold py-3.5 rounded-2xl text-base cursor-pointer flex items-center justify-center gap-2 min-h-[48px]"
        >
          <CheckCircle2 className="w-5 h-5" />
          <span>تایید ساعت تنظیم شده</span>
        </button>

        {message && (
          <div
            className={`p-3.5 rounded-2xl text-center font-bold text-sm border animate-scale-in ${
              message.status === 'correct'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            {message.text}
          </div>
        )}
      </div>
    </div>
  );
};
