import React, { useState } from 'react';
import { playSound } from '../../utils/sound';
import { addMistakeInstant } from '../../utils/mistakeTracker';
import { RotateCcw, Trophy, Target, CheckCircle2, Sparkles } from 'lucide-react';
import confetti from 'canvas-confetti';

interface AreaPerimeterGridProps {
  soundEnabled: boolean;
  onAddStars: (count: number) => void;
  onIncrementSolved: () => void;
  onWrongAnswer?: () => void;
  onRecordSubTopic?: (subTopic: 'perimeter' | 'area', isCorrect: boolean) => void;
}

interface GridMission {
  prompt: string;
  targetArea?: number;
  targetPerimeter?: number;
  hint: string;
}

const GRID_MISSIONS: GridMission[] = [
  {
    prompt: 'یک شکل با مساحت دقیقاً ۶ مربع واحد بساز!',
    targetArea: 6,
    hint: '۶ تا از خانه‌های شبکه را روشن کن (مثلاً ۲ ردیف ۳ تایی).',
  },
  {
    prompt: 'یک شکل با محیط دقیقاً ۱۲ واحد طول بساز!',
    targetPerimeter: 12,
    hint: 'یک مربع ۳ در ۳ بساز؛ هر ضلع ۳ واحد است: ۳ + ۳ + ۳ + ۳ = ۱۲.',
  },
  {
    prompt: 'یک شکل با مساحت دقیقاً ۸ مربع واحد و محیط دقیقاً ۱۲ واحد طول بساز!',
    targetArea: 8,
    targetPerimeter: 12,
    hint: 'یک مستطیل ۲ در ۴ بساز: مساحت ۲×۴ = ۸ و محیط ۲+۴+۲+۴ = ۱۲.',
  },
  {
    prompt: 'یک شکل با مساحت دقیقاً ۴ مربع واحد و محیط دقیقاً ۸ واحد طول بساز!',
    targetArea: 4,
    targetPerimeter: 8,
    hint: 'یک مربع ۲ در ۲ بساز.',
  },
  {
    prompt: 'یک شکل با مساحت دقیقاً ۵ مربع واحد و محیط دقیقاً ۱۲ واحد طول بساز!',
    targetArea: 5,
    targetPerimeter: 12,
    hint: 'یک نوار ۱ در ۵ بساز: مساحت ۵ و محیط ۵+۱+۵+۱ = ۱۲.',
  },
  {
    prompt: 'یک شکل با مساحت دقیقاً ۹ مربع واحد بساز!',
    targetArea: 9,
    hint: 'یک مربع ۳ در ۳ بساز تا ۹ مربع واحد پر شود.',
  },
];

const toFa = (n: number) => n.toLocaleString('fa-IR');

export function isOrthogonallyConnected(grid: boolean[][]): boolean {
  const rows = grid.length;
  const cols = grid[0]?.length || 0;
  let totalActive = 0;
  let start: [number, number] | null = null;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c]) {
        totalActive++;
        if (!start) start = [r, c];
      }
    }
  }

  if (totalActive <= 1) return true;
  if (!start) return false;

  const visited = Array.from({ length: rows }, () => Array(cols).fill(false));
  const queue: [number, number][] = [start];
  visited[start[0]][start[1]] = true;
  let reached = 0;

  while (queue.length > 0) {
    const [r, c] = queue.shift()!;
    reached++;
    const neighbors: [number, number][] = [
      [r - 1, c],
      [r + 1, c],
      [r, c - 1],
      [r, c + 1],
    ];
    for (const [nr, nc] of neighbors) {
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr][nc] && !visited[nr][nc]) {
        visited[nr][nc] = true;
        queue.push([nr, nc]);
      }
    }
  }

  return reached === totalActive;
}

export const AreaPerimeterGrid: React.FC<AreaPerimeterGridProps> = ({
  soundEnabled,
  onAddStars,
  onIncrementSolved,
  onWrongAnswer,
  onRecordSubTopic,
}) => {
  const GRID_SIZE = 6;
  const [selectedCells, setSelectedCells] = useState<boolean[][]>(
    Array(GRID_SIZE).fill(false).map(() => Array(GRID_SIZE).fill(false))
  );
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

  const currentMission = GRID_MISSIONS[missionIdx];

  const toggleCell = (r: number, c: number) => {
    playSound('pop', soundEnabled);
    setFeedback(null);
    setSelectedCells((prev) => {
      const next = prev.map((row) => [...row]);
      next[r][c] = !next[r][c];
      return next;
    });
  };

  const handleReset = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    playSound('click', soundEnabled);
    setFeedback(null);
    setSelectedCells(Array(GRID_SIZE).fill(false).map(() => Array(GRID_SIZE).fill(false)));
  };

  let area = 0;
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (selectedCells[r][c]) area++;
    }
  }

  let perimeter = 0;
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (selectedCells[r][c]) {
        if (r === 0 || !selectedCells[r - 1][c]) perimeter++;
        if (r === GRID_SIZE - 1 || !selectedCells[r + 1][c]) perimeter++;
        if (c === 0 || !selectedCells[r][c - 1]) perimeter++;
        if (c === GRID_SIZE - 1 || !selectedCells[r][c + 1]) perimeter++;
      }
    }
  }

  const connected = isOrthogonallyConnected(selectedCells);

  const handleCheckMission = () => {
    if (area > 0 && !connected) {
      playSound('wrong', soundEnabled);
      setFeedback({
        type: 'wrong',
        text: 'شکل باید یک‌پارچه و به هم چسبیده باشد تا محیطش درست شمارش شود! کاشی‌ها را کنار هم بچین.',
      });
      return;
    }

    const areaOk = currentMission.targetArea === undefined || area === currentMission.targetArea;
    const perimOk = currentMission.targetPerimeter === undefined || perimeter === currentMission.targetPerimeter;

    if (area > 0 && areaOk && perimOk) {
      playSound('correct', soundEnabled);
      setScore((s) => s + 10);
      setFeedback({
        type: 'correct',
        text: `آفرین! شکل دقیقاً مطابق مأموریت ساخته شد (مساحت ${toFa(area)}، محیط ${toFa(perimeter)})! +۲ ستاره`,
      });
      onAddStars(2);
      onIncrementSolved();
      const missionSubTopic: 'perimeter' | 'area' =
        currentMission.targetPerimeter !== undefined && currentMission.targetArea === undefined
          ? 'perimeter'
          : 'area';
      onRecordSubTopic?.(missionSubTopic, true);
      confetti({ particleCount: 45, spread: 55, origin: { y: 0.65 } });
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setFeedback(null);
        setMissionIdx((prev) => (prev + 1) % GRID_MISSIONS.length);
        setSelectedCells(Array(GRID_SIZE).fill(false).map(() => Array(GRID_SIZE).fill(false)));
      }, 1700);
    } else {
      playSound('wrong', soundEnabled);
      onWrongAnswer?.();
      const missionSubTopic: 'perimeter' | 'area' =
        currentMission.targetPerimeter !== undefined && currentMission.targetArea === undefined
          ? 'perimeter'
          : 'area';
      onRecordSubTopic?.(missionSubTopic, false);
      const targetDesc = [
        currentMission.targetArea !== undefined ? `مساحت ${toFa(currentMission.targetArea)}` : '',
        currentMission.targetPerimeter !== undefined ? `محیط ${toFa(currentMission.targetPerimeter)}` : '',
      ]
        .filter(Boolean)
        .join(' و ');
      addMistakeInstant(
        'perimeter_area',
        currentMission.prompt,
        `مساحت ${toFa(area)} و محیط ${toFa(perimeter)}`,
        targetDesc,
        currentMission.hint
      );
      setFeedback({
        type: 'wrong',
        text: `الان مساحت ${toFa(area)} و محیط ${toFa(perimeter)} است. راهنما: ${currentMission.hint}`,
      });
    }
  };

  return (
    <div className="clay-card p-4 sm:p-6 max-w-3xl mx-auto space-y-5 dir-rtl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-100/80 pb-4">
        <div>
          <h3 className="font-extrabold text-[#26354D] text-lg sm:text-xl flex items-center gap-2">
            <span>سازنده محیط و مساحت روی شبکه مربع‌ها</span>
          </h3>
          <p className="text-xs text-slate-500">خط ضخیم قرمز دور شکل «محیط» و کاشی‌های زرد داخل «مساحت» را نشان می‌دهد</p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-amber-100/80 text-amber-900 border border-amber-200 font-bold px-2.5 py-1 rounded-xl text-xs sm:text-sm tabular-nums">
            <Trophy className="w-4 h-4 text-amber-600" />
            <span>امتیاز: {toFa(score)}</span>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="clay-soft px-3 py-1.5 hover:bg-white text-[#26354D] font-bold text-xs rounded-xl flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>پاکسازی شبکه</span>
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
        <div className="clay-inset p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-rose-800 bg-white px-2.5 py-0.5 rounded-full border border-rose-200 tabular-nums">
              مأموریت {toFa(missionIdx + 1)} از {toFa(GRID_MISSIONS.length)}
            </span>
            <button
              type="button"
              onClick={() => {
                if (timerRef.current) clearTimeout(timerRef.current);
                playSound('click', soundEnabled);
                setFeedback(null);
                setMissionIdx((prev) => (prev + 1) % GRID_MISSIONS.length);
              }}
              className="text-[11px] font-bold text-[#26354D] hover:text-amber-700 hover:underline cursor-pointer"
            >
              مأموریت بعدی ←
            </button>
          </div>
          <p className="text-sm sm:text-base font-extrabold text-[#26354D]">{currentMission.prompt}</p>
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-center justify-center gap-6 sm:gap-8 py-2">
        {/* Connected-edges Interactive Grid (outer perimeter edges highlighted in rose) */}
        <div
          dir="ltr"
          className="clay-inset p-2.5 sm:p-3 rounded-2xl shadow-inner inline-block"
          role="group"
          aria-label="شبکه ۶ در ۶ محیط و مساحت"
        >
          <div className="grid grid-cols-6 gap-0 bg-white rounded-xl overflow-hidden border border-amber-200">
            {selectedCells.map((row, r) =>
              row.map((active, c) => {
                const topOuter = active && (r === 0 || !selectedCells[r - 1][c]);
                const bottomOuter = active && (r === GRID_SIZE - 1 || !selectedCells[r + 1][c]);
                const leftOuter = active && (c === 0 || !selectedCells[r][c - 1]);
                const rightOuter = active && (c === GRID_SIZE - 1 || !selectedCells[r][c + 1]);

                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    onClick={() => toggleCell(r, c)}
                    aria-pressed={active}
                    aria-label={`خانه ردیف ${toFa(r + 1)} ستون ${toFa(c + 1)}`}
                    className={`w-11 h-11 sm:w-12 sm:h-12 transition-colors cursor-pointer flex items-center justify-center ${
                      active
                        ? 'bg-amber-300/90 hover:bg-amber-300'
                        : 'bg-[#FFFDF8] hover:bg-amber-50 border border-amber-100/80'
                    } ${topOuter ? 'border-t-[3px] border-t-rose-600' : active ? 'border-t border-t-amber-400/35' : ''} ${
                      bottomOuter ? 'border-b-[3px] border-b-rose-600' : active ? 'border-b border-b-amber-400/35' : ''
                    } ${leftOuter ? 'border-l-[3px] border-l-rose-600' : active ? 'border-l border-l-amber-400/35' : ''} ${
                      rightOuter ? 'border-r-[3px] border-r-rose-600' : active ? 'border-r border-r-amber-400/35' : ''
                    }`}
                  />
                );
              })
            )}
          </div>
          {area > 0 && !connected && (
            <p className="text-[11px] font-bold text-rose-700 text-center mt-2">
              نکته: مربع‌ها باید به هم چسبیده باشند تا یک شکل واحد بسازند.
            </p>
          )}
        </div>

        {/* Live Calculation Cards */}
        <div className="space-y-4 min-w-[220px] w-full sm:w-auto">
          <div className="clay-soft bg-amber-50/75 border-amber-200 p-4 text-center space-y-1">
            <span className="text-xs font-bold text-amber-900 block">مساحت شکل (سطح داخل):</span>
            <div className="text-3xl font-extrabold text-amber-600 tabular-nums">{toFa(area)}</div>
            <span className="text-xs text-amber-800 font-bold block">مربع واحد</span>
          </div>

          <div className="clay-soft bg-rose-50/75 border-rose-200 p-4 text-center space-y-1">
            <span className="text-xs font-bold text-rose-900 block">محیط شکل (خط قرمز دور تا دور):</span>
            <div className="text-3xl font-extrabold text-rose-600 tabular-nums">{toFa(perimeter)}</div>
            <span className="text-xs text-rose-800 font-bold block">واحد طول</span>
          </div>
        </div>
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
            <span>بررسی شکل من</span>
          </button>

          {feedback && (
            <div
              className={`rounded-2xl p-3 text-center text-xs sm:text-sm font-bold border ${
                feedback.type === 'correct'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
