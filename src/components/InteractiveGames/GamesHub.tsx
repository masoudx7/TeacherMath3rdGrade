import React, { useState, useEffect } from 'react';
import { MultiplicationGame } from './MultiplicationGame';
import { FractionVisualizer } from './FractionVisualizer';
import { PlaceValueBuilder } from './PlaceValueBuilder';
import { ClockTool } from './ClockTool';
import { AreaPerimeterGrid } from './AreaPerimeterGrid';
import { PatternMachineGame } from './PatternMachineGame';
import { RegroupingGame } from './RegroupingGame';
import { StatisticsGame } from './StatisticsGame';
import { AdvancedMultiplicationGame } from './AdvancedMultiplicationGame';
import { AIQuizGenerator } from './AIQuizGenerator';
import { ChapterId } from '../../types';
import { playSound } from '../../utils/sound';
import { Grid, PieChart, Calculator, Clock, Square, Sparkles, Shapes, PlusCircle, BarChart3, Zap, Lock, Crown } from 'lucide-react';

interface GamesHubProps {
  soundEnabled: boolean;
  targetChapterId?: ChapterId;
  targetMode?: 'game' | 'quiz';
  navigationNonce?: number;
  onAddStars: (count: number) => void;
  onIncrementSolved: () => void;
  onRecordHistory: (
    chapterId: ChapterId,
    score: number,
    total: number,
    subTopic?: string,
    subTopicBreakdown?: Record<string, { correct: number; total: number }>
  ) => void;
  isVip?: boolean;
  onOpenSubscription?: () => void;
}

type ActiveGame =
  | 'pattern'
  | 'place_value'
  | 'fraction'
  | 'multiplication'
  | 'perimeter'
  | 'regrouping'
  | 'statistics'
  | 'advanced_multiplication'
  | 'clock'
  | 'ai_quiz';

const LOCKED_GAME_IDS = new Set<string>([
  'fraction',
  'multiplication',
  'perimeter',
  'regrouping',
  'statistics',
  'advanced_multiplication',
]);

const FREE_PREVIEW_LIMIT = 3;

export const GamesHub: React.FC<GamesHubProps> = ({
  soundEnabled,
  targetChapterId,
  targetMode,
  navigationNonce = 0,
  onAddStars,
  onIncrementSolved,
  onRecordHistory,
  isVip = false,
  onOpenSubscription,
}) => {
  const safeMode: 'game' | 'quiz' = targetMode === 'quiz' ? 'quiz' : 'game';
  const resolveGameForChapter = (chapterId?: ChapterId, mode: 'game' | 'quiz' = 'game'): ActiveGame => {
    if (mode === 'quiz') return 'ai_quiz';
    if (chapterId === 'patterns') return 'pattern';
    if (chapterId === 'place_value') return 'place_value';
    if (chapterId === 'fractions') return 'fraction';
    if (chapterId === 'multiplication_division') return 'multiplication';
    if (chapterId === 'perimeter_area') return 'perimeter';
    if (chapterId === 'regrouping') return 'regrouping';
    if (chapterId === 'statistics') return 'statistics';
    if (chapterId === 'advanced_multiplication') return 'advanced_multiplication';
    if (chapterId) return 'ai_quiz';
    return 'pattern';
  };

  const [activeGame, setActiveGame] = useState<ActiveGame>(() =>
    resolveGameForChapter(targetChapterId, safeMode)
  );
  const [previewCounts, setPreviewCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    setActiveGame(resolveGameForChapter(targetChapterId, safeMode));
  }, [targetChapterId, safeMode, navigationNonce]);

  const games = [
    { id: 'pattern', title: 'فصل ۱: الگوها', icon: Shapes, color: 'from-amber-400 to-orange-500', desc: 'الگویابی و ماشین' },
    { id: 'place_value', title: 'فصل ۲: ارزش مکانی', icon: Calculator, color: 'from-sky-500 to-blue-600', desc: 'اعداد ۴ رقمی و پول' },
    { id: 'fraction', title: 'فصل ۳: کسرها', icon: PieChart, color: 'from-emerald-500 to-teal-600', desc: 'ساخت و مقایسه کسر' },
    { id: 'multiplication', title: 'فصل ۴: جدول ضرب و تقسیم', icon: Grid, color: 'from-[#26354D] to-[#3B5275]', desc: 'ضرب و تقسیم ۱ تا ۱۰' },
    { id: 'perimeter', title: 'فصل ۵: محیط و مساحت', icon: Square, color: 'from-rose-500 to-red-600', desc: 'محیط، مساحت و هندسه' },
    { id: 'regrouping', title: 'فصل ۶: جمع و تفریق', icon: PlusCircle, color: 'from-cyan-500 to-teal-600', desc: 'روش تکنیکی ۴ رقمی' },
    { id: 'statistics', title: 'فصل ۷: آمار و احتمال', icon: BarChart3, color: 'from-orange-500 to-amber-600', desc: 'چوب‌خط و چرخنده' },
    { id: 'advanced_multiplication', title: 'فصل ۸: ضرب بزرگ‌تر', icon: Zap, color: 'from-amber-500 to-orange-600', desc: 'ضرب ۱۰، ۱۰۰ و ۲ رقمی' },
    { id: 'clock', title: 'ساعت‌خوانی', icon: Clock, color: 'from-rose-400 to-orange-500', desc: 'عقربه‌های زمان' },
    { id: 'ai_quiz', title: 'آزمون هوشمند', icon: Sparkles, color: 'from-amber-500 to-orange-500', desc: 'آزمون و پاسخ تشریحی' },
  ];

  const isGameLocked = (gameId: string) => LOCKED_GAME_IDS.has(gameId) && !isVip;

  const isActivePreview = isGameLocked(activeGame);
  const usedPreviewSolves = previewCounts[activeGame] || 0;
  const remainingPreviewSolves = Math.max(0, FREE_PREVIEW_LIMIT - usedPreviewSolves);
  const isPreviewExhausted = isActivePreview && remainingPreviewSolves <= 0;

  const handleGameSelect = (gameId: ActiveGame) => {
    playSound('click', soundEnabled);
    setActiveGame(gameId);
  };

  const trackSolveForActivePreview = () => {
    if (isActivePreview) {
      setPreviewCounts((prev) => ({
        ...prev,
        [activeGame]: (prev[activeGame] || 0) + 1,
      }));
    }
    onIncrementSolved();
  };

  return (
    <div className="w-full max-w-full overflow-x-hidden px-2 sm:px-4 max-w-6xl mx-auto space-y-4 sm:space-y-6 dir-rtl box-border">
      {/* Game Selector Grid: 2 balanced rows of 5 on desktop for readable Persian titles */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3">
        {games.map((game) => {
          const Icon = game.icon;
          const isActive = activeGame === game.id;
          const locked = isGameLocked(game.id);

          return (
            <button
              key={game.id}
              type="button"
              onClick={() => handleGameSelect(game.id as ActiveGame)}
              aria-pressed={isActive}
              className={`p-3.5 rounded-2xl transition-all cursor-pointer text-right flex flex-col justify-between gap-2.5 min-h-[100px] relative ${
                isActive
                  ? 'clay-btn-primary scale-[1.01]'
                  : locked
                  ? 'clay-soft opacity-95 hover:bg-amber-50/70 text-[#26354D]'
                  : 'clay-soft hover:-translate-y-0.5 text-[#26354D]'
              }`}
            >
              {locked && (
                <div className="absolute -top-1.5 -left-1.5 bg-amber-500 text-white rounded-full p-1 shadow-sm z-10" title="نمونه رایگان ۳ تمرینی / اشتراک طلایی">
                  <Lock className="w-2.5 h-2.5" />
                </div>
              )}

              <div className="flex items-center justify-between">
                <div className={`w-8 h-8 rounded-xl bg-gradient-to-tr ${game.color} flex items-center justify-center text-white shadow-xs shrink-0`}>
                  <Icon className="w-4 h-4" />
                </div>
                {locked && (
                  <span className="text-[10px] font-bold text-amber-900 bg-amber-100 px-1.5 py-0.5 rounded-lg">
                    نمونه رایگان
                  </span>
                )}
              </div>
              <div>
                <h4 className="font-bold text-xs leading-snug truncate">{game.title}</h4>
                <p className={`text-[11px] font-medium truncate mt-0.5 ${isActive ? 'text-amber-200/90' : 'text-slate-500'}`}>{game.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Free Sample Preview Banner for Locked Chapters 3-8 */}
      {isActivePreview && !isPreviewExhausted && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-bold text-amber-950">
          <span className="tabular-nums">
            پیش‌نمایش رایگان این فصل برای آشنایی دانش‌آموز: {remainingPreviewSolves.toLocaleString('fa-IR')} از {FREE_PREVIEW_LIMIT.toLocaleString('fa-IR')} تمرین نمونه باقی‌مانده
          </span>
          <button
            type="button"
            onClick={() => onOpenSubscription?.()}
            className="clay-btn-warm px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Crown className="w-3.5 h-3.5 fill-[#26354D]" />
            <span>بازگشایی نامحدود (طلایی)</span>
          </button>
        </div>
      )}

      {/* Render Selected Active Game or Preview Exhaustion Paywall */}
      <div className="animate-fadeIn">
        {isPreviewExhausted ? (
          <div className="clay-card max-w-2xl mx-auto p-6 sm:p-8 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-amber-100 border border-amber-200 flex items-center justify-center text-3xl mx-auto">
              👑
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-[#26354D]">
              هر ۳ تمرین نمونه این فصل را حل کردی!
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 font-medium leading-relaxed max-w-md mx-auto">
              برای ادامه بازی‌های تعاملی، درس‌نامه‌ها و آزمون‌های فصل‌های ۳ تا ۸، اشتراک طلایی تهیه کنید یا به بازی‌های رایگان فصل ۱ و ۲ برگردید.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onOpenSubscription?.()}
                className="clay-btn-warm px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Crown className="w-4 h-4 fill-[#26354D]" />
                <span>تهیه اشتراک طلایی</span>
              </button>
              <button
                type="button"
                onClick={() => handleGameSelect('pattern')}
                className="clay-soft px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold text-[#26354D] hover:bg-white cursor-pointer"
              >
                برگشت به فصل ۱ رایگان
              </button>
            </div>
          </div>
        ) : (
          <>
            {activeGame === 'pattern' && (
              <PatternMachineGame
                soundEnabled={soundEnabled}
                onAddStars={onAddStars}
                onIncrementSolved={() => {
                  onIncrementSolved();
                  onRecordHistory('patterns', 1, 1);
                }}
                onWrongAnswer={() => onRecordHistory('patterns', 0, 1)}
              />
            )}
            {activeGame === 'place_value' && (
              <PlaceValueBuilder
                soundEnabled={soundEnabled}
                onAddStars={onAddStars}
                onIncrementSolved={() => {
                  onIncrementSolved();
                  onRecordHistory('place_value', 1, 1);
                }}
                onWrongAnswer={() => onRecordHistory('place_value', 0, 1)}
              />
            )}
            {activeGame === 'fraction' && (
              <FractionVisualizer
                soundEnabled={soundEnabled}
                onAddStars={onAddStars}
                onIncrementSolved={() => {
                  trackSolveForActivePreview();
                  onRecordHistory('fractions', 1, 1);
                }}
                onWrongAnswer={() => onRecordHistory('fractions', 0, 1)}
              />
            )}
            {activeGame === 'multiplication' && (
              <MultiplicationGame
                soundEnabled={soundEnabled}
                onAddStars={onAddStars}
                onIncrementSolved={() => {
                  trackSolveForActivePreview();
                  onRecordHistory('multiplication_division', 1, 1);
                }}
                onWrongAnswer={() => onRecordHistory('multiplication_division', 0, 1)}
              />
            )}
            {activeGame === 'perimeter' && (
              <AreaPerimeterGrid
                soundEnabled={soundEnabled}
                onAddStars={onAddStars}
                onIncrementSolved={trackSolveForActivePreview}
                onRecordSubTopic={(subTopic, isCorrect) =>
                  onRecordHistory('perimeter_area', isCorrect ? 1 : 0, 1, subTopic)
                }
                onWrongAnswer={() => {}}
              />
            )}
            {activeGame === 'regrouping' && (
              <RegroupingGame
                soundEnabled={soundEnabled}
                onAddStars={onAddStars}
                onIncrementSolved={() => {
                  trackSolveForActivePreview();
                  onRecordHistory('regrouping', 1, 1);
                }}
                onWrongAnswer={() => onRecordHistory('regrouping', 0, 1)}
              />
            )}
            {activeGame === 'statistics' && (
              <StatisticsGame
                soundEnabled={soundEnabled}
                onAddStars={onAddStars}
                onIncrementSolved={() => {
                  trackSolveForActivePreview();
                  onRecordHistory('statistics', 1, 1);
                }}
                onWrongAnswer={() => onRecordHistory('statistics', 0, 1)}
              />
            )}
            {activeGame === 'advanced_multiplication' && (
              <AdvancedMultiplicationGame
                soundEnabled={soundEnabled}
                onAddStars={onAddStars}
                onIncrementSolved={() => {
                  trackSolveForActivePreview();
                  onRecordHistory('advanced_multiplication', 1, 1);
                }}
                onWrongAnswer={() => onRecordHistory('advanced_multiplication', 0, 1)}
              />
            )}
            {activeGame === 'clock' && (
              <ClockTool
                soundEnabled={soundEnabled}
                onAddStars={onAddStars}
                onIncrementSolved={() => {
                  onIncrementSolved();
                  onRecordHistory('patterns', 1, 1);
                }}
                onWrongAnswer={() => onRecordHistory('patterns', 0, 1)}
              />
            )}
            {activeGame === 'ai_quiz' && (
              <AIQuizGenerator
                soundEnabled={soundEnabled}
                initialChapterId={targetChapterId || 'patterns'}
                isVip={isVip}
                onOpenSubscription={onOpenSubscription}
                onAddStars={onAddStars}
                onIncrementSolved={onIncrementSolved}
                onRecordHistory={onRecordHistory}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
};
