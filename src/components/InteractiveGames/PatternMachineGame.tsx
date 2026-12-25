import React, { useEffect, useRef, useState } from 'react';
import { playSound } from '../../utils/sound';
import { addMistakeInstant } from '../../utils/mistakeTracker';
import {
  Trophy,
  Flame,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Shuffle,
  Shapes,
  Hash,
  Cog,
  ArrowRight,
  HelpCircle,
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface PatternMachineGameProps {
  soundEnabled: boolean;
  onAddStars: (count: number) => void;
  onIncrementSolved: () => void;
  onWrongAnswer?: () => void;
}

type Mode = 'pattern_finder' | 'input_output_machine' | 'geometric_pattern';

const toFa = (n: number | string) =>
  typeof n === 'number' ? n.toLocaleString('fa-IR') : n.replace(/\d+/g, (d) => Number(d).toLocaleString('fa-IR'));

const GeoPatternVisual: React.FC<{ id: string; stepIndex: number; count: number }> = ({
  id,
  stepIndex,
  count,
}) => {
  // Authentic connected SVG constructions for Iranian Grade 3 geometric patterns
  if (id === 'geo_1') {
    // 2, 4, 6 connected 2-high square columns
    const cols = stepIndex + 1;
    const w = cols * 24 + 8;
    return (
      <svg viewBox={`0 0 ${w} 56`} className="h-14 w-auto max-w-full" aria-hidden="true">
        {Array.from({ length: cols }).map((_, c) => (
          <g key={c}>
            <rect x={4 + c * 24} y={4} width={22} height={22} rx={4} fill="#10B981" stroke="#065F46" strokeWidth={2} />
            <rect x={4 + c * 24} y={28} width={22} height={22} rx={4} fill="#34D399" stroke="#065F46" strokeWidth={2} />
          </g>
        ))}
      </svg>
    );
  }

  if (id === 'geo_2') {
    // 1, 3, 5 alternating triangles in a connected strip
    const n = count;
    const w = Math.max(44, n * 18 + 20);
    return (
      <svg viewBox={`0 0 ${w} 50`} className="h-12 w-auto max-w-full" aria-hidden="true">
        {Array.from({ length: n }).map((_, i) => {
          const x = 10 + i * 16;
          const points =
            i % 2 === 0
              ? `${x},42 ${x + 14},10 ${x + 28},42`
              : `${x},10 ${x + 28},10 ${x + 14},42`;
          return (
            <polygon
              key={i}
              points={points}
              fill={i % 2 === 0 ? '#F59E0B' : '#FB923C'}
              stroke="#78350F"
              strokeWidth={2}
              strokeLinejoin="round"
            />
          );
        })}
      </svg>
    );
  }

  if (id === 'geo_3') {
    // Connected matchstick houses: House 1 = 5 sticks, +4 each additional sharing a side wall
    const houses = stepIndex + 1;
    const unit = 32;
    const w = houses * unit + 16;
    return (
      <svg viewBox={`0 0 ${w} 58`} className="h-14 w-auto max-w-full" aria-hidden="true">
        {Array.from({ length: houses }).map((_, h) => {
          const x = 8 + h * unit;
          return (
            <g key={h} strokeLinecap="round">
              {/* Left wall (only for first house; shared for rest) */}
              {h === 0 && <line x1={x} y1={24} x2={x} y2={50} stroke="#92400E" strokeWidth={3.5} />}
              {/* Right wall */}
              <line x1={x + unit} y1={24} x2={x + unit} y2={50} stroke="#92400E" strokeWidth={3.5} />
              {/* Bottom */}
              <line x1={x} y1={50} x2={x + unit} y2={50} stroke="#92400E" strokeWidth={3.5} />
              {/* Left roof */}
              <line x1={x} y1={24} x2={x + unit / 2} y2={8} stroke="#B45309" strokeWidth={3.5} />
              {/* Right roof */}
              <line x1={x + unit / 2} y1={8} x2={x + unit} y2={24} stroke="#B45309" strokeWidth={3.5} />
              {/* Match head tips */}
              <circle cx={x + unit / 2} cy={8} r={3} fill="#DC2626" />
              <circle cx={x + unit} cy={24} r={2.5} fill="#DC2626" />
              {h === 0 && <circle cx={x} cy={24} r={2.5} fill="#DC2626" />}
            </g>
          );
        })}
      </svg>
    );
  }

  if (id === 'geo_8') {
    // 2, 5, 8 cubes in stacked columns
    const cols = 3;
    const heights = stepIndex === 0 ? [1, 1] : stepIndex === 1 ? [2, 2, 1] : [3, 3, 2];
    const w = heights.length * 24 + 12;
    return (
      <svg viewBox={`0 0 ${w} 68`} className="h-16 w-auto max-w-full" aria-hidden="true">
        {heights.slice(0, cols).map((colH, cx) =>
          Array.from({ length: colH }).map((_, cy) => {
            const x = 6 + cx * 22;
            const y = 46 - cy * 18;
            return (
              <g key={`${cx}-${cy}`}>
                <rect x={x} y={y} width={18} height={16} rx={3} fill="#38BDF8" stroke="#0369A1" strokeWidth={1.8} />
                <line x1={x + 3} y1={y + 3} x2={x + 15} y2={y + 3} stroke="#E0F2FE" strokeWidth={1.5} />
              </g>
            );
          })
        )}
      </svg>
    );
  }

  if (id === 'geo_11') {
    // Connected honeycomb edges / cells: 6, 11, 16 segments (each hexagon starts with 6 edges, +5 per attached cell)
    const cells = stepIndex + 1;
    const w = cells * 26 + 20;
    return (
      <svg viewBox={`0 0 ${w} 52`} className="h-13 w-auto max-w-full" aria-hidden="true">
        {Array.from({ length: cells }).map((_, i) => {
          const cx = 20 + i * 26;
          const cy = 26;
          const pts = [
            `${cx - 13},${cy}`,
            `${cx - 6.5},${cy - 12}`,
            `${cx + 6.5},${cy - 12}`,
            `${cx + 13},${cy}`,
            `${cx + 6.5},${cy + 12}`,
            `${cx - 6.5},${cy + 12}`,
          ].join(' ');
          return (
            <polygon
              key={i}
              points={pts}
              fill="#FDE68A"
              stroke="#B45309"
              strokeWidth={2.5}
              strokeLinejoin="round"
            />
          );
        })}
      </svg>
    );
  }

  if (id === 'geo_13') {
    // 1x1, 2x2, 3x3 square grids
    const dim = stepIndex + 1;
    const size = 14;
    const box = dim * size + 8;
    return (
      <svg viewBox={`0 0 ${box} ${box}`} className="h-14 w-auto max-w-full" aria-hidden="true">
        {Array.from({ length: dim }).map((_, r) =>
          Array.from({ length: dim }).map((__, c) => (
            <rect
              key={`${r}-${c}`}
              x={4 + c * size}
              y={4 + r * size}
              width={size - 2}
              height={size - 2}
              rx={2.5}
              fill="#F43F5E"
              stroke="#9F1239"
              strokeWidth={1.5}
            />
          ))
        )}
      </svg>
    );
  }

  if (id === 'geo_15') {
    // 1, 2, 3 train cars with 4 wheels each (4, 8, 12)
    const cars = stepIndex + 1;
    const w = cars * 38 + 10;
    return (
      <svg viewBox={`0 0 ${w} 48`} className="h-12 w-auto max-w-full" aria-hidden="true">
        {Array.from({ length: cars }).map((_, i) => {
          const x = 4 + i * 38;
          return (
            <g key={i}>
              <rect x={x} y={10} width={32} height={20} rx={4} fill="#314563" stroke="#1E293B" strokeWidth={1.8} />
              {i < cars - 1 && <line x1={x + 32} y1={22} x2={x + 38} y2={22} stroke="#475569" strokeWidth={2.5} />}
              {[6, 13, 19, 26].map((wx, wi) => (
                <circle key={wi} cx={x + wx} cy={34} r={3.5} fill="#F59E0B" stroke="#78350F" strokeWidth={1.3} />
              ))}
            </g>
          );
        })}
      </svg>
    );
  }

  // Crisp grouped SVG geometric tokens for all remaining patterns
  const renderToken = (key: number) => {
    switch (id) {
      case 'geo_4': // Gold stars
        return (
          <svg key={key} viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true">
            <polygon
              points="12,2 15,9 22,9.5 16.5,14.5 18,22 12,18 6,22 7.5,14.5 2,9.5 9,9"
              fill="#FBBF24"
              stroke="#B45309"
              strokeWidth={1.6}
              strokeLinejoin="round"
            />
          </svg>
        );
      case 'geo_5': // Blue circles
        return (
          <svg key={key} viewBox="0 0 20 20" className="w-4 h-4 sm:w-4.5 sm:h-4.5" aria-hidden="true">
            <circle cx={10} cy={10} r={7.5} fill="#38BDF8" stroke="#0369A1" strokeWidth={2} />
          </svg>
        );
      case 'geo_6': // Flower petals (show full 5-petal flowers)
        return (
          <svg key={key} viewBox="0 0 28 28" className="w-6 h-6 sm:w-7 sm:h-7" aria-hidden="true">
            {[0, 72, 144, 216, 288].map((deg) => (
              <ellipse
                key={deg}
                cx={14}
                cy={7}
                rx={3.4}
                ry={5.5}
                fill="#FB7185"
                stroke="#BE123C"
                strokeWidth={1.1}
                transform={`rotate(${deg} 14 14)`}
              />
            ))}
            <circle cx={14} cy={14} r={3.5} fill="#FBBF24" stroke="#B45309" strokeWidth={1.1} />
          </svg>
        );
      case 'geo_7': // Diamonds
      case 'geo_14':
        return (
          <svg key={key} viewBox="0 0 20 20" className="w-4 h-4 sm:w-4.5 sm:h-4.5" aria-hidden="true">
            <polygon
              points="10,2 18,10 10,18 2,10"
              fill={id === 'geo_7' ? '#2DD4BF' : '#60A5FA'}
              stroke="#0F766E"
              strokeWidth={1.8}
            />
          </svg>
        );
      case 'geo_9': // Apples
        return (
          <svg key={key} viewBox="0 0 22 22" className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true">
            <circle cx={11} cy={13} r={7} fill="#EF4444" stroke="#991B1B" strokeWidth={1.5} />
            <path d="M11 6 C12 3, 15 3, 15 5" fill="none" stroke="#15803D" strokeWidth={2} strokeLinecap="round" />
          </svg>
        );
      case 'geo_10': // Hearts
        return (
          <svg key={key} viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true">
            <path
              d="M12 20 C12 20 4 14.5 4 9.2 A4.2 4.2 0 0 1 12 7 A4.2 4.2 0 0 1 20 9.2 C20 14.5 12 20 12 20 Z"
              fill="#F43F5E"
              stroke="#9F1239"
              strokeWidth={1.5}
            />
          </svg>
        );
      case 'geo_12': // Balloons
        return (
          <svg key={key} viewBox="0 0 20 26" className="w-4 h-5" aria-hidden="true">
            <ellipse cx={10} cy={9} rx={6.5} ry={8} fill="#F97316" stroke="#9A3412" strokeWidth={1.5} />
            <line x1={10} y1={17} x2={10} y2={24} stroke="#78350F" strokeWidth={1.4} />
          </svg>
        );
      default: // geo_16 mosaic amber tiles
        return (
          <svg key={key} viewBox="0 0 20 20" className="w-4 h-4 sm:w-4.5 sm:h-4.5" aria-hidden="true">
            <rect x={2.5} y={2.5} width={15} height={15} rx={3} fill="#FBBF24" stroke="#B45309" strokeWidth={1.8} />
          </svg>
        );
    }
  };

  if (id === 'geo_6') {
    const flowers = Math.round(count / 5);
    return (
      <div className="flex flex-wrap justify-center gap-1.5 items-center max-w-[150px]">
        {Array.from({ length: flowers }).map((_, i) => renderToken(i))}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap justify-center gap-1 items-center max-w-[150px]">
      {Array.from({ length: Math.min(count, 15) }).map((_, i) => renderToken(i))}
      {count > 15 && (
        <span className="text-[11px] font-extrabold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded-md">
          +{toFa(count - 15)}
        </span>
      )}
    </div>
  );
};

export const PatternMachineGame: React.FC<PatternMachineGameProps> = ({
  soundEnabled,
  onAddStars,
  onIncrementSolved,
  onWrongAnswer,
}) => {
  const [mode, setMode] = useState<Mode>('geometric_pattern');
  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [selectedAns, setSelectedAns] = useState<number | string | null>(null);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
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

  const patternQuestions = [
    {
      sequence: ['۳', '۶', '۹', '؟', '۱۵', '۱۸'],
      options: ['۱۰', '۱۲', '۱۱', '۱۴'],
      correct: '۱۲',
      stepText: 'هر بار ۳ تا اضافه می‌شود (شمارش ۳تا ۳تا)',
      rule: '+۳',
    },
    {
      sequence: ['۵', '۱۰', '۱۵', '۲۰', '؟', '۳۰'],
      options: ['۲۲', '۲۵', '۲۴', '۲۶'],
      correct: '۲۵',
      stepText: 'هر بار ۵ تا اضافه می‌شود (شمارش ۵تا ۵تا)',
      rule: '+۵',
    },
    {
      sequence: ['۴', '۸', '۱۲', '۱۶', '؟', '۲۴'],
      options: ['۱۸', '۲۰', '۱۹', '۲۲'],
      correct: '۲۰',
      stepText: 'هر بار ۴ تا اضافه می‌شود (شمارش ۴تا ۴تا)',
      rule: '+۴',
    },
    {
      sequence: ['۱۰۰', '۲۰۰', '۳۰۰', '؟', '۵۰۰'],
      options: ['۳۵۰', '۴۰۰', '۴۵۰', '۶۰۰'],
      correct: '۴۰۰',
      stepText: 'هر بار ۱۰۰ تا اضافه می‌شود (شمارش ۱۰۰تا ۱۰۰تا)',
      rule: '+۱۰۰',
    },
    {
      sequence: ['۵۰', '۴۵', '۴۰', '؟', '۳۰'],
      options: ['۳۵', '۳۸', '۳۶', '۳۲'],
      correct: '۳۵',
      stepText: 'الگوی کاهشی: هر بار ۵ تا کم می‌شود (-۵)',
      rule: '-۵',
    },
    {
      sequence: ['۱۲', '۱۸', '۲۴', '؟', '۳۶'],
      options: ['۲۸', '۳۰', '۳۲', '۳۴'],
      correct: '۳۰',
      stepText: 'هر بار ۶ تا اضافه می‌شود (شمارش ۶تا ۶تا): ۲۴ + ۶ = ۳۰',
      rule: '+۶',
    },
    {
      sequence: ['۷', '۱۴', '۲۱', '۲۸', '؟', '۴۲'],
      options: ['۳۲', '۳۵', '۳۶', '۴۰'],
      correct: '۳۵',
      stepText: 'شمارش ۷تا ۷تا: هر بار ۷ تا اضافه می‌شود (۲۸ + ۷ = ۳۵)',
      rule: '+۷',
    },
    {
      sequence: ['۹', '۱۸', '۲۷', '؟', '۴۵'],
      options: ['۳۴', '۳۵', '۳۶', '۳۸'],
      correct: '۳۶',
      stepText: 'شمارش ۹تا ۹تا: هر بار ۹ تا اضافه می‌شود (۲۷ + ۹ = ۳۶)',
      rule: '+۹',
    },
    {
      sequence: ['۸۰', '۷۲', '۶۴', '؟', '۴۸'],
      options: ['۵۴', '۵۶', '۵۸', '۶۰'],
      correct: '۵۶',
      stepText: 'الگوی کاهشی ۸تایی: هر بار ۸ تا کم می‌شود (۶۴ - ۸ = ۵۶)',
      rule: '-۸',
    },
    {
      sequence: ['۱۰', '۲۵', '۴۰', '؟', '۷۰'],
      options: ['۵۰', '۵۵', '۶۰', '۶۵'],
      correct: '۵۵',
      stepText: 'الگوی ۱۵تایی افزایشی: ۴۰ + ۱۵ = ۵۵',
      rule: '+۱۵',
    },
    {
      sequence: ['۱', '۳', '۶', '۱۰', '؟'],
      options: ['۱۳', '۱۴', '۱۵', '۱۶'],
      correct: '۱۵',
      stepText: 'فاصله‌ها یکی‌یکی بیشتر می‌شوند (+۲، +۳، +۴، +۵): ۱۰ + ۵ = ۱۵',
      rule: 'افزایش گام‌ها',
    },
    {
      sequence: ['۱۰۰۰', '۲۰۰۰', '۳۰۰۰', '؟', '۵۰۰۰'],
      options: ['۳۵۰۰', '۴۰۰۰', '۴۵۰۰', '۶۰۰۰'],
      correct: '۴۰۰۰',
      stepText: 'شمارش ۱۰۰۰ تا ۱۰۰۰ تا: ۳۰۰۰ + ۱۰۰۰ = ۴۰۰۰',
      rule: '+۱۰۰۰',
    },
  ];

  const machineQuestions = [
    {
      input: 7,
      ruleName: 'افزودن ۴ (+۴)',
      operation: (n: number) => n + 4,
      correctOutput: 11,
      options: [10, 11, 12, 14],
      hint: 'عدد ۷ وارد ماشین می‌شود و ۴ واحد به آن اضافه می‌شود.',
    },
    {
      input: 15,
      ruleName: 'افزودن ۱۰ (+۱۰)',
      operation: (n: number) => n + 10,
      correctOutput: 25,
      options: [20, 24, 25, 30],
      hint: 'یک ده‌تایی به عدد ۱۵ اضافه کن: ۱۵ + ۱۰ = ۲۵.',
    },
    {
      input: 20,
      ruleName: 'کاهش ۶ (-۶)',
      operation: (n: number) => n - 6,
      correctOutput: 14,
      options: [12, 13, 14, 16],
      hint: 'از عدد ۲۰ مقدار ۶ واحد کم کن (۲۰ - ۶).',
    },
    {
      input: 8,
      ruleName: 'جمع با ۵ و سپس جمع با ۳',
      operation: (n: number) => n + 5 + 3,
      correctOutput: 16,
      options: [14, 15, 16, 18],
      hint: 'اول ۸ + ۵ = ۱۳، سپس ۱۳ + ۳ = ۱۶.',
    },
    {
      input: 34,
      ruleName: 'افزودن ۲۰ (+۲۰)',
      operation: (n: number) => n + 20,
      correctOutput: 54,
      options: [44, 52, 54, 64],
      hint: 'دو ده‌تایی به ۳۴ اضافه کن: ۳۴، ۴۴، ۵۴.',
    },
    {
      input: 45,
      ruleName: 'کاهش ۹ (-۹)',
      operation: (n: number) => n - 9,
      correctOutput: 36,
      options: [34, 35, 36, 37],
      hint: 'می‌توانی ۱۰ تا کم کنی (۳۵) و ۱ تا برگردانی (۳۶).',
    },
    {
      input: 19,
      ruleName: 'جمع با ۸ و سپس منهای ۵',
      operation: (n: number) => n + 8 - 5,
      correctOutput: 22,
      options: [21, 22, 23, 24],
      hint: 'ابتدا ۱۹ + ۸ = ۲۷، سپس ۲۷ - ۵ = ۲۲.',
    },
    {
      input: 60,
      ruleName: 'کاهش ۱۵ و سپس افزودن ۵',
      operation: (n: number) => n - 15 + 5,
      correctOutput: 50,
      options: [40, 45, 50, 55],
      hint: 'اول ۶۰ - ۱۵ = ۴۵، سپس ۴۵ + ۵ = ۵۰.',
    },
    {
      input: 12,
      ruleName: 'جمع با خودش و سپس + ۲',
      operation: (n: number) => n + n + 2,
      correctOutput: 26,
      options: [22, 24, 26, 28],
      hint: 'ابتدا ۱۲ + ۱۲ = ۲۴، سپس ۲۴ + ۲ = ۲۶.',
    },
    {
      input: 100,
      ruleName: 'کاهش ۲۵ (-۲۵)',
      operation: (n: number) => n - 25,
      correctOutput: 75,
      options: [65, 70, 75, 85],
      hint: 'از ۱۰۰ بیست‌وپنج تا کم کن: ۱۰۰ - ۲۰ = ۸۰ و ۸۰ - ۵ = ۷۵.',
    },
  ];

  const geoQuestions = [
    {
      id: 'geo_1',
      title: 'الگوی مربع‌های شطرنجی',
      steps: [
        { label: 'شکل ۱', count: 2 },
        { label: 'شکل ۲', count: 4 },
        { label: 'شکل ۳', count: 6 },
      ],
      questionText: 'در شکل ۴ چند مربع وجود دارد؟',
      correct: 8,
      options: [7, 8, 9, 10],
      formulaHint: 'راهنما: هر شکل ۲ مربع بیشتر از شکل قبلی دارد (+۲)',
      explanation: 'تعداد مربع‌ها ۲ تا ۲ تا زیاد می‌شود: ۲، ۴، ۶، ۸. پس در شکل چهارم ۸ مربع داریم.',
    },
    {
      id: 'geo_2',
      title: 'الگوی مثلث‌های رنگی',
      steps: [
        { label: 'شکل ۱', count: 1 },
        { label: 'شکل ۲', count: 3 },
        { label: 'شکل ۳', count: 5 },
      ],
      questionText: 'در شکل ۴ چند مثلث وجود دارد؟',
      correct: 7,
      options: [6, 7, 8, 9],
      formulaHint: 'راهنما: اعداد فرد — هر بار ۲ مثلث اضافه می‌شود (+۲)',
      explanation: 'تعداد مثلث‌ها ۲ تا ۲ تا زیاد می‌شود: ۱، ۳، ۵، ۷. پس در شکل چهارم ۷ مثلث داریم.',
    },
    {
      id: 'geo_3',
      title: 'الگوی چوب‌کبریت‌های خانه‌سازی',
      steps: [
        { label: '۱ خانه', count: 5 },
        { label: '۲ خانه', count: 9 },
        { label: '۳ خانه', count: 13 },
      ],
      questionText: 'برای ساخت شکل ۴ (۴ خانه متصل)، به چند چوب‌کبریت نیاز داریم؟',
      correct: 17,
      options: [15, 16, 17, 18],
      formulaHint: 'راهنما: با هر خانه جدید، ۴ چوب‌کبریت اضافه می‌شود (+۴)',
      explanation: 'خانه اول ۵ چوب‌کبریت دارد و هر خانه بعدی با ۴ چوب‌کبریت اضافه می‌شود: ۱۳ + ۴ = ۱۷.',
    },
    {
      id: 'geo_4',
      title: 'الگوی ستاره‌های طلایی',
      steps: [
        { label: 'شکل ۱', count: 3 },
        { label: 'شکل ۲', count: 6 },
        { label: 'شکل ۳', count: 9 },
      ],
      questionText: 'در شکل ۴ چند ستاره وجود دارد؟',
      correct: 12,
      options: [10, 11, 12, 15],
      formulaHint: 'راهنما: هر بار ۳ ستاره اضافه می‌شود (+۳)',
      explanation: 'ستاره‌ها ۳ تا ۳ تا زیاد می‌شوند: ۳، ۶، ۹ و ۹ + ۳ = ۱۲ ستاره در شکل چهارم.',
    },
    {
      id: 'geo_5',
      title: 'الگوی دایره‌های زنجیره‌ای',
      steps: [
        { label: 'شکل ۱', count: 4 },
        { label: 'شکل ۲', count: 7 },
        { label: 'شکل ۳', count: 10 },
      ],
      questionText: 'در شکل ۴ چند دایره قرار می‌گیرد؟',
      correct: 13,
      options: [12, 13, 14, 15],
      formulaHint: 'راهنما: هر مرحله ۳ دایره بیشتر (+۳)',
      explanation: 'هر شکل ۳ دایره بیشتر از قبلی دارد: ۱۰ + ۳ = ۱۳.',
    },
    {
      id: 'geo_6',
      title: 'الگوی گلبرگ‌های گل بهاری',
      steps: [
        { label: '۱ گل', count: 5 },
        { label: '۲ گل', count: 10 },
        { label: '۳ گل', count: 15 },
      ],
      questionText: 'در شکل ۵ (پنج گل)، مجموعاً چند گلبرگ داریم؟',
      correct: 25,
      options: [20, 22, 25, 30],
      formulaHint: 'راهنما: شمارش ۵ تا ۵ تا (+۵)',
      explanation: 'هر گل ۵ گلبرگ اضافه می‌کند: شکل ۴ می‌شود ۲۰ و شکل ۵ می‌شود ۲۰ + ۵ = ۲۵ گلبرگ.',
    },
    {
      id: 'geo_7',
      title: 'الگوی لوزی‌های فیروزه‌ای',
      steps: [
        { label: 'شکل ۱', count: 1 },
        { label: 'شکل ۲', count: 4 },
        { label: 'شکل ۳', count: 7 },
      ],
      questionText: 'در شکل ۴ چند لوزی وجود خواهد داشت؟',
      correct: 10,
      options: [8, 9, 10, 11],
      formulaHint: 'راهنما: از شکل قبل شروع کن و ۳ لوزی اضافه کن (+۳)',
      explanation: 'هر بار ۳ لوزی اضافه می‌شود: ۱ + ۳ = ۴، ۴ + ۳ = ۷، ۷ + ۳ = ۱۰.',
    },
    {
      id: 'geo_8',
      title: 'الگوی مکعب‌های برجی',
      steps: [
        { label: 'شکل ۱', count: 2 },
        { label: 'شکل ۲', count: 5 },
        { label: 'شکل ۳', count: 8 },
      ],
      questionText: 'در شکل ۴ چند مکعب در برج قرار می‌گیرد؟',
      correct: 11,
      options: [10, 11, 12, 13],
      formulaHint: 'راهنما: هر طبقه ۳ مکعب بیشتر (+۳)',
      explanation: 'اختلاف هر دو شکل متوالی ۳ مکعب است: ۸ + ۳ = ۱۱.',
    },
    {
      id: 'geo_9',
      title: 'الگوی سیب‌های قرمز در سبد',
      steps: [
        { label: 'شکل ۱', count: 4 },
        { label: 'شکل ۲', count: 8 },
        { label: 'شکل ۳', count: 12 },
      ],
      questionText: 'در شکل ۴ چند عدد سیب در سبدها چیده می‌شود؟',
      correct: 16,
      options: [14, 15, 16, 20],
      formulaHint: 'راهنما: شمارش ۴ تا ۴ تا (+۴)',
      explanation: 'سیب‌ها ۴ تا ۴ تا زیاد می‌شوند: ۴، ۸، ۱۲ و ۱۲ + ۴ = ۱۶.',
    },
    {
      id: 'geo_10',
      title: 'الگوی قلب‌های مهر و دوستی',
      steps: [
        { label: 'شکل ۱', count: 3 },
        { label: 'شکل ۲', count: 5 },
        { label: 'شکل ۳', count: 7 },
      ],
      questionText: 'در شکل ۵ چند قلب وجود خواهد داشت؟',
      correct: 11,
      options: [9, 10, 11, 13],
      formulaHint: 'راهنما: هر مرحله ۲ قلب اضافه می‌شود (+۲)',
      explanation: 'شکل ۴ دارای ۹ قلب (۷ + ۲) و شکل ۵ دارای ۱۱ قلب (۹ + ۲) است.',
    },
    {
      id: 'geo_11',
      title: 'الگوی چوب‌خط‌های کندوی شش‌ضلعی',
      steps: [
        { label: '۱ خانه', count: 6 },
        { label: '۲ خانه', count: 11 },
        { label: '۳ خانه', count: 16 },
      ],
      questionText: 'برای ساخت ۴ خانه شش‌ضلعی متصل در کندو، به چند ضلع (چوب) نیاز داریم؟',
      correct: 21,
      options: [19, 20, 21, 22],
      formulaHint: 'راهنما: هر بار ۵ ضلع اضافه می‌شود (+۵)',
      explanation: 'هر بار ۵ ضلع به کندو متصل می‌شود: ۱۶ + ۵ = ۲۱.',
    },
    {
      id: 'geo_12',
      title: 'الگوی بادکنک‌های رنگین جشن',
      steps: [
        { label: 'شکل ۱', count: 2 },
        { label: 'شکل ۲', count: 6 },
        { label: 'شکل ۳', count: 10 },
      ],
      questionText: 'در شکل ۴ چند بادکنک خواهیم داشت؟',
      correct: 14,
      options: [12, 13, 14, 16],
      formulaHint: 'راهنما: هر بار ۴ بادکنک بیشتر (+۴)',
      explanation: 'اختلاف مراحل ۴ بادکنک است: ۱۰ + ۴ = ۱۴.',
    },
    {
      id: 'geo_13',
      title: 'الگوی مربع‌های پله‌ای',
      steps: [
        { label: 'شکل ۱', count: 1 },
        { label: 'شکل ۲', count: 4 },
        { label: 'شکل ۳', count: 9 },
      ],
      questionText: 'در شکل ۴ چند مربع قرار دارد؟',
      correct: 16,
      options: [12, 14, 15, 16],
      formulaHint: 'راهنما: فاصله‌ها با اعداد فرد زیاد می‌شوند (+۳، +۵، +۷)',
      explanation: 'فاصله‌ها به صورت اعداد فرد زیاد می‌شوند: ۱ + ۳ = ۴، ۴ + ۵ = ۹ و ۹ + ۷ = ۱۶ مربع.',
    },
    {
      id: 'geo_14',
      title: 'الگوی الماس‌های درخشان',
      steps: [
        { label: 'شکل ۱', count: 3 },
        { label: 'شکل ۲', count: 7 },
        { label: 'شکل ۳', count: 11 },
      ],
      questionText: 'در شکل ۴ چند الماس چیده می‌شود؟',
      correct: 15,
      options: [13, 14, 15, 16],
      formulaHint: 'راهنما: هر بار ۴ الماس اضافه می‌شود (+۴)',
      explanation: 'هر مرحله ۴ الماس اضافه می‌شود: ۱۱ + ۴ = ۱۵.',
    },
    {
      id: 'geo_15',
      title: 'الگوی چرخ‌های قطار اسباب‌بازی',
      steps: [
        { label: '۱ واگن', count: 4 },
        { label: '۲ واگن', count: 8 },
        { label: '۳ واگن', count: 12 },
      ],
      questionText: 'یک قطار با ۵ واگن (شکل ۵) چند چرخ دارد؟',
      correct: 20,
      options: [16, 18, 20, 24],
      formulaHint: 'راهنما: با هر واگن جدید ۴ چرخ اضافه می‌شود (+۴)',
      explanation: 'شکل ۴ می‌شود ۱۶ چرخ (۱۲ + ۴) و شکل ۵ می‌شود ۲۰ چرخ (۱۶ + ۴).',
    },
    {
      id: 'geo_16',
      title: 'الگوی کاشی‌های هندسی هفت‌رنگ',
      steps: [
        { label: 'شکل ۱', count: 1 },
        { label: 'شکل ۲', count: 5 },
        { label: 'شکل ۳', count: 9 },
      ],
      questionText: 'در شکل ۴ چند کاشی زرد رنگ‌آمیزی می‌شود؟',
      correct: 13,
      options: [11, 12, 13, 14],
      formulaHint: 'راهنما: هر بار ۴ کاشی اضافه می‌شود (+۴)',
      explanation: 'کاشی‌ها ۴ تا ۴ تا زیاد می‌شوند: ۹ + ۴ = ۱۳.',
    },
  ];

  const [patternIdx, setPatternIdx] = useState(0);
  const [machineIdx, setMachineIdx] = useState(0);
  const [geoIdx, setGeoIdx] = useState(0);

  const currentPattern = patternQuestions[patternIdx];
  const currentMachine = machineQuestions[machineIdx];
  const currentGeo = geoQuestions[geoIdx];

  const switchMode = (nextMode: Mode) => {
    clearTimer();
    playSound('click', soundEnabled);
    setMode(nextMode);
    setFeedback(null);
    setSelectedAns(null);
  };

  const handleShuffle = () => {
    clearTimer();
    playSound('pop', soundEnabled);
    setFeedback(null);
    setSelectedAns(null);
    if (mode === 'pattern_finder') {
      setPatternIdx(Math.floor(Math.random() * patternQuestions.length));
    } else if (mode === 'input_output_machine') {
      setMachineIdx(Math.floor(Math.random() * machineQuestions.length));
    } else {
      setGeoIdx(Math.floor(Math.random() * geoQuestions.length));
    }
  };

  const handleNext = () => {
    clearTimer();
    playSound('click', soundEnabled);
    setFeedback(null);
    setSelectedAns(null);
    if (mode === 'pattern_finder') {
      setPatternIdx((prev) => (prev + 1) % patternQuestions.length);
    } else if (mode === 'input_output_machine') {
      setMachineIdx((prev) => (prev + 1) % machineQuestions.length);
    } else {
      setGeoIdx((prev) => (prev + 1) % geoQuestions.length);
    }
  };

  const handlePrev = () => {
    clearTimer();
    playSound('click', soundEnabled);
    setFeedback(null);
    setSelectedAns(null);
    if (mode === 'pattern_finder') {
      setPatternIdx((prev) => (prev - 1 + patternQuestions.length) % patternQuestions.length);
    } else if (mode === 'input_output_machine') {
      setMachineIdx((prev) => (prev - 1 + machineQuestions.length) % machineQuestions.length);
    } else {
      setGeoIdx((prev) => (prev - 1 + geoQuestions.length) % geoQuestions.length);
    }
  };

  const handleSelectAnswer = (ans: number | string) => {
    if (feedback !== null) return;
    setSelectedAns(ans);

    let isCorrect = false;
    if (mode === 'pattern_finder') {
      isCorrect = String(ans) === currentPattern.correct;
    } else if (mode === 'input_output_machine') {
      isCorrect = Number(ans) === currentMachine.correctOutput;
    } else if (mode === 'geometric_pattern') {
      isCorrect = Number(ans) === currentGeo.correct;
    }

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
        if (mode === 'pattern_finder') {
          setPatternIdx((prev) => (prev + 1) % patternQuestions.length);
        } else if (mode === 'input_output_machine') {
          setMachineIdx((prev) => (prev + 1) % machineQuestions.length);
        } else {
          setGeoIdx((prev) => (prev + 1) % geoQuestions.length);
        }
      }, 1500);
    } else {
      setFeedback('wrong');
      playSound('wrong', soundEnabled);
      setStreak(0);
      onWrongAnswer?.();
      if (mode === 'pattern_finder') {
        addMistakeInstant(
          'patterns',
          `الگوی عددی: عدد مجهول (؟) در دنباله [${currentPattern.sequence.join(' ، ')}] کدام است؟`,
          String(ans),
          currentPattern.correct,
          `${currentPattern.stepText} (قانون: ${currentPattern.rule})`
        );
      } else if (mode === 'input_output_machine') {
        addMistakeInstant(
          'patterns',
          `ماشین ریاضی: اگر عدد ${toFa(currentMachine.input)} وارد ماشین با قانون «${currentMachine.ruleName}» شود، خروجی چند است؟`,
          toFa(Number(ans)),
          toFa(currentMachine.correctOutput),
          `ورودی ${toFa(currentMachine.input)} با قانون «${currentMachine.ruleName}» برابر با ${toFa(currentMachine.correctOutput)} می‌شود.`
        );
      } else {
        addMistakeInstant(
          'patterns',
          `${currentGeo.title}: ${currentGeo.questionText}`,
          toFa(Number(ans)),
          toFa(currentGeo.correct),
          `${currentGeo.explanation} (${currentGeo.formulaHint})`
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
    <div className="clay-card p-4 sm:p-6 max-w-4xl mx-auto space-y-4" dir="rtl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/70 pb-3.5">
        <div>
          <h3 className="font-extrabold text-[#26354D] text-sm sm:text-lg">
            الگوها و ماشین ورودی-خروجی (فصل ۱)
          </h3>
          <p className="text-[11px] sm:text-xs text-[#64748B] font-medium">
            یادگیری الگوهای هندسی، شمارش چندتا چندتا و ماشین ریاضی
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

      {/* Mode Select Tabs + Stepper */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => switchMode('geometric_pattern')}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer min-h-[38px] flex items-center gap-1.5 ${
              mode === 'geometric_pattern'
                ? 'clay-btn-primary'
                : 'clay-soft text-[#526582] hover:text-[#26354D]'
            }`}
          >
            <Shapes className="w-3.5 h-3.5" />
            <span>۱. الگوهای هندسی</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold tabular-nums ${mode === 'geometric_pattern' ? 'bg-white/20 text-white' : 'bg-[#F4ECE0] text-[#526582]'}`}>
              ۱۶
            </span>
          </button>

          <button
            type="button"
            onClick={() => switchMode('pattern_finder')}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer min-h-[38px] flex items-center gap-1.5 ${
              mode === 'pattern_finder'
                ? 'clay-btn-primary'
                : 'clay-soft text-[#526582] hover:text-[#26354D]'
            }`}
          >
            <Hash className="w-3.5 h-3.5" />
            <span>۲. الگوهای عددی</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold tabular-nums ${mode === 'pattern_finder' ? 'bg-white/20 text-white' : 'bg-[#F4ECE0] text-[#526582]'}`}>
              ۱۲
            </span>
          </button>

          <button
            type="button"
            onClick={() => switchMode('input_output_machine')}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer min-h-[38px] flex items-center gap-1.5 ${
              mode === 'input_output_machine'
                ? 'clay-btn-primary'
                : 'clay-soft text-[#526582] hover:text-[#26354D]'
            }`}
          >
            <Cog className="w-3.5 h-3.5" />
            <span>۳. ماشین ورودی-خروجی</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold tabular-nums ${mode === 'input_output_machine' ? 'bg-white/20 text-white' : 'bg-[#F4ECE0] text-[#526582]'}`}>
              ۱۰
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1 clay-inset p-1 rounded-xl">
          <button
            type="button"
            onClick={handlePrev}
            className="p-1.5 hover:bg-white/80 rounded-lg text-[#526582] transition-colors cursor-pointer"
            title="سوال قبلی"
            aria-label="سوال قبلی"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <span className="text-xs font-bold px-2 text-[#26354D] whitespace-nowrap tabular-nums">
            {mode === 'geometric_pattern' && `سوال ${toFa(geoIdx + 1)} از ${toFa(geoQuestions.length)}`}
            {mode === 'pattern_finder' && `سوال ${toFa(patternIdx + 1)} از ${toFa(patternQuestions.length)}`}
            {mode === 'input_output_machine' && `سوال ${toFa(machineIdx + 1)} از ${toFa(machineQuestions.length)}`}
          </span>

          <button
            type="button"
            onClick={handleNext}
            className="p-1.5 hover:bg-white/80 rounded-lg text-[#526582] transition-colors cursor-pointer"
            title="سوال بعدی"
            aria-label="سوال بعدی"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleShuffle}
            className="p-1.5 hover:bg-amber-100 text-amber-800 rounded-lg transition-colors cursor-pointer mr-0.5"
            title="سوال تصادفی"
            aria-label="سوال تصادفی"
          >
            <Shuffle className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* MODE 1: Geometric Pattern */}
      {mode === 'geometric_pattern' && (
        <div className="space-y-4 animate-fade-in">
          <div className="clay-inset p-4 sm:p-5 space-y-3.5 text-center">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#26354D] bg-white/80 px-3 py-1 rounded-full border border-amber-200/70">
                {currentGeo.title}
              </span>
              <span className="text-[11px] font-bold text-amber-900 bg-amber-100/90 border border-amber-200 px-2.5 py-1 rounded-xl">
                {currentGeo.formulaHint}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-3 py-1">
              {currentGeo.steps.map((st, idx) => (
                <div
                  key={idx}
                  className="clay-soft p-2.5 sm:p-3.5 flex flex-col items-center justify-between min-h-[108px] sm:min-h-[124px] gap-2"
                >
                  <span className="text-[11px] sm:text-xs font-extrabold text-[#26354D] bg-[#F4ECE0] px-2.5 py-0.5 rounded-lg tabular-nums">
                    {st.label} ({toFa(st.count)})
                  </span>

                  <div className="my-auto flex items-center justify-center w-full">
                    <GeoPatternVisual id={currentGeo.id} stepIndex={idx} count={st.count} />
                  </div>
                </div>
              ))}
            </div>

            <p className="text-xs sm:text-sm font-extrabold text-[#26354D] bg-white/85 px-3.5 py-2.5 rounded-xl border border-amber-200/70">
              {currentGeo.questionText}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {currentGeo.options.map((opt, idx) => {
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
                  onClick={() => handleSelectAnswer(opt)}
                  disabled={feedback !== null}
                  className={`py-3 sm:py-4 px-4 rounded-2xl font-extrabold text-lg sm:text-2xl transition-all cursor-pointer min-h-[52px] tabular-nums ${btnClass}`}
                >
                  {toFa(opt)}
                </button>
              );
            })}
          </div>

          {feedback === 'correct' && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-center text-xs sm:text-sm font-bold text-emerald-900 flex items-center justify-center gap-2 animate-scale-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>عالی بود! {currentGeo.explanation}</span>
            </div>
          )}
        </div>
      )}

      {/* MODE 2: Numerical Pattern Finder */}
      {mode === 'pattern_finder' && (
        <div className="space-y-4 animate-fade-in">
          <div className="clay-inset p-4 sm:p-5 text-center space-y-3.5">
            <span className="text-xs sm:text-sm font-extrabold text-[#26354D] bg-white/80 px-3.5 py-1 rounded-full border border-amber-200/70 inline-block">
              عدد مجهول (؟) در این الگوی عددی کدام است؟
            </span>

            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 py-2">
              {currentPattern.sequence.map((num, idx) => {
                const isQuestion = num === '؟';
                return (
                  <div
                    key={idx}
                    className={`w-12 h-12 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center font-extrabold text-base sm:text-2xl tabular-nums transition-transform ${
                      isQuestion
                        ? 'clay-btn-warm scale-105'
                        : 'clay-soft text-[#26354D]'
                    }`}
                  >
                    {num}
                  </div>
                );
              })}
            </div>

            <p className="text-xs text-[#526582] font-bold">
              به فاصله بین عددها دقت کن تا قانون الگو را پیدا کنی!
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {currentPattern.options.map((opt, idx) => {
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
                  onClick={() => handleSelectAnswer(opt)}
                  disabled={feedback !== null}
                  className={`py-3 sm:py-4 px-4 rounded-2xl font-extrabold text-lg sm:text-2xl transition-all cursor-pointer min-h-[52px] tabular-nums ${btnClass}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {feedback === 'correct' && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-center text-xs sm:text-sm font-bold text-emerald-900 flex items-center justify-center gap-2 animate-scale-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>آفرین! {currentPattern.stepText} (قانون: {currentPattern.rule})</span>
            </div>
          )}
        </div>
      )}

      {/* MODE 3: Input Output Machine */}
      {mode === 'input_output_machine' && (
        <div className="space-y-4 animate-fade-in">
          <div className="clay-inset p-4 sm:p-5 text-center space-y-4">
            <span className="text-xs sm:text-sm font-extrabold text-[#26354D] bg-white/80 px-3.5 py-1 rounded-full border border-amber-200/70 inline-block">
              ماشین ریاضی پایه سوم
            </span>

            <div dir="ltr" className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-4 py-1">
              <div className="flex flex-col items-center gap-1">
                <span className="text-[11px] font-bold text-[#526582]">ورودی</span>
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl clay-btn-warm font-extrabold text-2xl sm:text-3xl flex items-center justify-center tabular-nums">
                  {toFa(currentMachine.input)}
                </div>
              </div>

              <ArrowRight className="w-5 h-5 text-[#526582] shrink-0" />

              <div className="bg-gradient-to-b from-[#314563] to-[#22324A] text-white px-4 py-3 rounded-2xl shadow-md space-y-1 max-w-[210px] border border-slate-700/40">
                <div className="flex items-center justify-center gap-1.5 text-amber-300">
                  <Cog className="w-5 h-5" />
                  <span className="text-xs font-bold">قانون ماشین</span>
                </div>
                <div dir="rtl" className="text-xs sm:text-sm font-extrabold text-white">
                  {currentMachine.ruleName}
                </div>
              </div>

              <ArrowRight className="w-5 h-5 text-[#526582] shrink-0" />

              <div className="flex flex-col items-center gap-1">
                <span className="text-[11px] font-bold text-[#526582]">خروجی</span>
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl clay-soft border border-amber-300 text-[#26354D] font-extrabold text-2xl sm:text-3xl flex items-center justify-center">
                  <HelpCircle className="w-6 h-6 text-amber-600" />
                </div>
              </div>
            </div>

            <p className="text-xs text-[#526582] font-bold">{currentMachine.hint}</p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {currentMachine.options.map((opt, idx) => {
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
                  onClick={() => handleSelectAnswer(opt)}
                  disabled={feedback !== null}
                  className={`py-3 sm:py-4 px-4 rounded-2xl font-extrabold text-lg sm:text-2xl transition-all cursor-pointer min-h-[52px] tabular-nums ${btnClass}`}
                >
                  {toFa(opt)}
                </button>
              );
            })}
          </div>

          {feedback === 'correct' && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-center text-xs sm:text-sm font-bold text-emerald-900 flex items-center justify-center gap-2 animate-scale-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>پاسخ صحیح است! خروجی ماشین عدد {toFa(currentMachine.correctOutput)} است.</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
