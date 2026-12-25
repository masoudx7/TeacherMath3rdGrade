import React from 'react';
import { QuizQuestion } from '../types';

interface QuizVisualProps {
  visualType?: QuizQuestion['visualType'];
  visualData?: any;
}

const toFa = (n: number): string => {
  if (!Number.isFinite(n)) return '۰';
  return Math.trunc(n).toLocaleString('fa-IR');
};

/**
 * نمایش برداری (SVG) سوالات تصویری آزمون (ساعت، کسر، الگوی شبکه‌ای، ارزش مکانی و ضرب)
 */
export const QuizVisual: React.FC<QuizVisualProps> = ({ visualType, visualData }) => {
  if (!visualType || !visualData || typeof visualData !== 'object') return null;

  switch (visualType) {
    case 'clock': {
      const rawHour = Number(visualData.hour);
      const rawMin = Number(visualData.minute);
      if (!Number.isFinite(rawHour) || !Number.isFinite(rawMin)) return null;

      const hour12 = ((rawHour % 12) + 12) % 12 || 12;
      const minute = Math.max(0, Math.min(59, Math.floor(rawMin)));
      const minuteAngle = minute * 6;
      const hourAngle = (hour12 % 12) * 30 + minute * 0.5;
      const isPm = rawHour >= 12;

      return (
        <div className="bg-white rounded-2xl p-4 border-2 border-amber-200 flex flex-col items-center gap-2 shadow-xs">
          <svg width="160" height="160" viewBox="0 0 160 160" aria-label={`ساعت عقربه‌ای ${toFa(hour12)} و ${toFa(minute)} دقیقه`}>
            <circle cx="80" cy="80" r="68" fill="#FFFBEB" stroke="#D97706" strokeWidth="5" />
            {Array.from({ length: 12 }).map((_, i) => {
              const num = i === 0 ? 12 : i;
              const rad = ((i * 30 - 90) * Math.PI) / 180;
              const tx = 80 + 52 * Math.cos(rad);
              const ty = 80 + 52 * Math.sin(rad) + 4;
              const x1 = 80 + 61 * Math.cos(rad);
              const y1 = 80 + 61 * Math.sin(rad);
              const x2 = 80 + 66 * Math.cos(rad);
              const y2 = 80 + 66 * Math.sin(rad);
              return (
                <g key={num}>
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#92400E" strokeWidth="2.5" strokeLinecap="round" />
                  <text x={tx} y={ty} fontSize="11" fontWeight="bold" fill="#1E293B" textAnchor="middle">
                    {toFa(num)}
                  </text>
                </g>
              );
            })}
            {/* Hour hand */}
            <line
              x1="80"
              y1="80"
              x2={80 + 34 * Math.sin((hourAngle * Math.PI) / 180)}
              y2={80 - 34 * Math.cos((hourAngle * Math.PI) / 180)}
              stroke="#1E293B"
              strokeWidth="5"
              strokeLinecap="round"
            />
            {/* Minute hand */}
            <line
              x1="80"
              y1="80"
              x2={80 + 48 * Math.sin((minuteAngle * Math.PI) / 180)}
              y2={80 - 48 * Math.cos((minuteAngle * Math.PI) / 180)}
              stroke="#DC2626"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <circle cx="80" cy="80" r="4.5" fill="#1E293B" />
          </svg>
          <span className="text-xs font-bold text-amber-900 bg-amber-50 px-3 py-1 rounded-full border border-amber-200">
            {isPm ? 'زمان بعدازظهر / عصر' : 'زمان صبح / قبل از ظهر'}
          </span>
        </div>
      );
    }

    case 'fraction': {
      const denominator = Math.max(1, Math.min(16, Math.floor(Number(visualData.denominator) || 4)));
      const numerator = Math.max(0, Math.min(denominator, Math.floor(Number(visualData.numerator) || 0)));
      const segW = Math.min(54, Math.floor(280 / denominator));
      const totalW = segW * denominator + 24;

      return (
        <div className="bg-white rounded-2xl p-4 border-2 border-emerald-200 flex flex-col items-center gap-2 shadow-xs overflow-x-auto">
          <svg
            width={totalW}
            height="68"
            viewBox={`0 0 ${totalW} 68`}
            className="max-w-full h-auto"
            aria-label={`نوار کسر ${toFa(numerator)} از ${toFa(denominator)}`}
          >
            {Array.from({ length: denominator }).map((_, idx) => (
              <rect
                key={idx}
                x={12 + idx * segW}
                y="12"
                width={segW - 3}
                height="40"
                rx="5"
                fill={idx < numerator ? '#10B981' : '#F1F5F9'}
                stroke="#0F172A"
                strokeWidth="2"
              />
            ))}
          </svg>
          <span className="text-xs font-bold text-emerald-800">
            {toFa(numerator)} قسمت رنگی از {toFa(denominator)} قسمت مساوی
          </span>
        </div>
      );
    }

    case 'blocks': {
      const cols = [
        { label: 'هزارتایی', value: Number(visualData.thousands) || 0, bg: '#EDE9FE', border: '#7C3AED', text: '#4C1D95' },
        { label: 'صدتایی', value: Number(visualData.hundreds) || 0, bg: '#DBEAFE', border: '#2563EB', text: '#1E3A8A' },
        { label: 'ده‌تایی', value: Number(visualData.tens) || 0, bg: '#D1FAE5', border: '#059669', text: '#064E3B' },
        { label: 'یکی', value: Number(visualData.ones) || 0, bg: '#FEF3C7', border: '#D97706', text: '#78350F' },
      ];

      return (
        <div className="bg-white rounded-2xl p-4 border-2 border-blue-200 flex justify-center shadow-xs overflow-x-auto">
          <svg width="340" height="92" viewBox="0 0 340 92" className="max-w-full h-auto" aria-label="بسته‌های ارزش مکانی">
            {cols.map((col, idx) => (
              <g key={col.label} transform={`translate(${10 + idx * 82}, 8)`}>
                <rect width="74" height="76" rx="12" fill={col.bg} stroke={col.border} strokeWidth="2" />
                <text x="37" y="22" fontSize="11" fontWeight="bold" fill={col.text} textAnchor="middle">
                  {col.label}
                </text>
                <text x="37" y="54" fontSize="24" fontWeight="bold" fill={col.text} textAnchor="middle">
                  {toFa(Math.max(0, col.value))}
                </text>
              </g>
            ))}
          </svg>
        </div>
      );
    }

    case 'grid': {
      if (Array.isArray(visualData.squares) && visualData.squares.length > 0) {
        const items = visualData.squares.slice(0, 5).map((n: unknown) => Math.max(1, Math.min(25, Number(n) || 1)));
        return (
          <div className="bg-white rounded-2xl p-4 border-2 border-amber-200 flex flex-wrap items-end justify-center gap-4 shadow-xs">
            {items.map((count: number, idx: number) => {
              const side = Math.max(1, Math.round(Math.sqrt(count)));
              const cell = side >= 5 ? 9 : side === 4 ? 11 : 13;
              const size = side * cell + 8;
              return (
                <div key={idx} className="flex flex-col items-center gap-1">
                  <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label={`شکل ${toFa(idx + 1)} با ${toFa(count)} مربع`}>
                    {Array.from({ length: count }).map((_, dotIdx) => {
                      const r = Math.floor(dotIdx / side);
                      const c = dotIdx % side;
                      return (
                        <rect
                          key={dotIdx}
                          x={4 + c * cell}
                          y={4 + r * cell}
                          width={cell - 2}
                          height={cell - 2}
                          rx="2"
                          fill="#F59E0B"
                          stroke="#B45309"
                          strokeWidth="1"
                        />
                      );
                    })}
                  </svg>
                  <span className="text-[11px] font-bold text-slate-600">
                    شکل {toFa(idx + 1)}: {toFa(count)}
                  </span>
                </div>
              );
            })}
          </div>
        );
      }

      if (Array.isArray(visualData.sequence) && visualData.sequence.length > 0) {
        const seq: number[] = visualData.sequence.slice(0, 6).map((v: unknown) => Number(v) || 0);
        const step = Number(visualData.step);
        const spacing = seq.length > 5 ? 56 : 66;
        const width = Math.max(240, (seq.length - 1) * spacing + 72);

        return (
          <div className="bg-white rounded-2xl p-3 border-2 border-amber-200 flex justify-center shadow-xs overflow-x-auto" dir="ltr">
            <svg width={width} height="86" viewBox={`0 0 ${width} 86`} className="max-w-full h-auto" aria-label="الگوی عددی روی محور">
              <line x1="24" y1="54" x2={width - 24} y2="54" stroke="#475569" strokeWidth="3" strokeLinecap="round" />
              {seq.map((num, idx) => {
                const x = 36 + idx * spacing;
                return (
                  <g key={idx}>
                    <circle cx={x} cy="54" r="5" fill="#0EA5E9" />
                    <text x={x} y="76" fontSize="13" fontWeight="bold" fill="#1E293B" textAnchor="middle">
                      {toFa(num)}
                    </text>
                    {idx < seq.length - 1 && (
                      <g>
                        <path
                          d={`M ${x} 49 Q ${x + spacing / 2} 14 ${x + spacing} 49`}
                          fill="none"
                          stroke="#F59E0B"
                          strokeWidth="2.2"
                          strokeDasharray="4 2"
                        />
                        {Number.isFinite(step) && step !== 0 && (
                          <text
                            x={x + spacing / 2}
                            y="24"
                            fontSize="11"
                            fontWeight="bold"
                            fill="#B45309"
                            textAnchor="middle"
                          >
                            {step > 0 ? `+${toFa(step)}` : toFa(step)}
                          </text>
                        )}
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        );
      }
      return null;
    }

    case 'multiplication': {
      const groups = Math.max(1, Math.min(6, Math.floor(Number(visualData.groups) || 1)));
      const perGroup = Math.max(1, Math.min(9, Math.floor(Number(visualData.perGroup) || 1)));
      return (
        <div className="clay-inset p-3 flex flex-wrap items-center justify-center gap-2">
          {Array.from({ length: groups }).map((_, gIdx) => (
            <div key={gIdx} className="clay-soft border border-amber-200 rounded-xl p-2 flex flex-wrap gap-1 w-16 justify-center">
              {Array.from({ length: perGroup }).map((__, iIdx) => (
                <span key={iIdx} className="w-3 h-3 rounded-full bg-amber-500 border border-amber-700/40 inline-block" />
              ))}
            </div>
          ))}
        </div>
      );
    }

    default:
      return null;
  }
};
