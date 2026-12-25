import React, { useState, useEffect } from 'react';
import { ChapterId, QuizQuestion } from '../../types';
import { CHAPTERS, SAMPLE_QUIZZES } from '../../data/curriculum';
import { playSound } from '../../utils/sound';
import { useQuestionBank } from '../../hooks/useQuestionBank';
import { addMistakeInstant } from '../../utils/mistakeTracker';
import { removeOfflineQuestion } from '../../utils/offlineQuestionBank';
import confetti from 'canvas-confetti';
import { Sparkles, HelpCircle, CheckCircle2, XCircle, RefreshCw, Lightbulb, Star, Flag, Database, Lock } from 'lucide-react';
import { ReportQuestionModal } from '../ReportQuestionModal';
import { QuizVisual } from '../QuizVisual';
import { MathText } from '../MathText';
import { getDescriptiveGrade } from '../../utils/descriptiveGrade';

interface AIQuizGeneratorProps {
  soundEnabled: boolean;
  initialChapterId?: ChapterId;
  isVip?: boolean;
  onOpenSubscription?: () => void;
  onAddStars: (count: number) => void;
  onIncrementSolved: () => void;
  onRecordHistory: (
    chapterId: ChapterId,
    score: number,
    total: number,
    subTopic?: string,
    subTopicBreakdown?: Record<string, { correct: number; total: number }>
  ) => void;
}

export const AIQuizGenerator: React.FC<AIQuizGeneratorProps> = ({
  soundEnabled,
  initialChapterId = 'patterns',
  isVip = false,
  onOpenSubscription,
  onAddStars,
  onIncrementSolved,
  onRecordHistory,
}) => {
  const safeInitialChapter: ChapterId = (() => {
    const ch = CHAPTERS.find((c) => c.id === initialChapterId);
    if (!ch || (ch.chapterNumber > 2 && !isVip)) return 'patterns';
    return ch.id;
  })();
  const [selectedChapter, setSelectedChapter] = useState<ChapterId>(safeInitialChapter);

  // بانک سوالات هوشمند با پر کردن خودکار در پس‌زمینه و ذخیره در دیتابیس تا سقف ۵۰۰۰ سوال (۶۲۵ سوال در هر فصل)
  const {
    questions: bankQuestions,
    offlineBankTotal,
    maxQuestions,
    isGenerating,
    generateMore,
  } = useQuestionBank({
    chapterId: selectedChapter,
    autoRefillThreshold: 625,
    enableAutoRefill: false,
  });

  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [isAnswered, setIsAnswered] = useState<boolean>(false);
  const [score, setScore] = useState<number>(0);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [quizCompleted, setQuizCompleted] = useState<boolean>(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState<boolean>(false);
  const [subTopicStats, setSubTopicStats] = useState<Record<string, { correct: number; total: number }>>({});

  const handleQuestionFlagged = (flaggedId: string) => {
    // حذف فوری سوال پرچم‌گذاری شده از صفحه و حافظه آفلاین دستگاه
    removeOfflineQuestion(flaggedId).catch(() => {});
    setQuestions((prev) => prev.filter((q) => q.id !== flaggedId));
    setIsAnswered(false);
    setSelectedOpt(null);
    setShowHint(false);
  };

  // هماهنگی لیست سوالات کوئیز با سوالات بانک
  useEffect(() => {
    if (bankQuestions.length > 0) {
      setQuestions(bankQuestions);
    } else {
      setQuestions(SAMPLE_QUIZZES[selectedChapter] || SAMPLE_QUIZZES['patterns'] || []);
    }
  }, [bankQuestions, selectedChapter]);

  const currentQ = questions[currentIndex] || questions[0];

  const resetQuizState = () => {
    setQuizCompleted(false);
    setCurrentIndex(0);
    setScore(0);
    setSelectedOpt(null);
    setIsAnswered(false);
    setShowHint(false);
    setSubTopicStats({});
  };

  const handleGenerateAIQuiz = async (chapterIdToUse: ChapterId = selectedChapter) => {
    playSound('click', soundEnabled);
    resetQuizState();

    // درخواست سوالات جدید دقیقاً برای فصل انتخاب‌شده
    await generateMore(undefined, chapterIdToUse);
  };

  const handleSelectOption = (index: number) => {
    if (isAnswered || !currentQ) return;
    setSelectedOpt(index);
    setIsAnswered(true);

    const isCorrect = index === currentQ.correctAnswerIndex;
    if (currentQ.subTopic) {
      const subTopicKey = currentQ.subTopic;
      setSubTopicStats((prev) => {
        const cur = prev[subTopicKey] || { correct: 0, total: 0 };
        return {
          ...prev,
          [subTopicKey]: {
            correct: cur.correct + (isCorrect ? 1 : 0),
            total: cur.total + 1,
          },
        };
      });
    }
    if (isCorrect) {
      playSound('correct', soundEnabled);
      setScore(prev => prev + 1);
      onAddStars(2);
      onIncrementSolved();
    } else {
      playSound('wrong', soundEnabled);
      // ثبت خودکار در دفترچه اشتباهات جهت مرور هوشمند بعدی
      addMistakeInstant(
        selectedChapter,
        currentQ.question,
        currentQ.options[index] || '',
        currentQ.options[currentQ.correctAnswerIndex] || '',
        currentQ.explanation || 'پاسخ نادرست در آزمون فصلی'
      );
    }
  };

  const handleNextQuestion = () => {
    playSound('click', soundEnabled);
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex(prev => prev + 1);
      setSelectedOpt(null);
      setIsAnswered(false);
      setShowHint(false);
    } else {
      // Quiz completed! (score was already incremented in handleSelectOption)
      setQuizCompleted(true);
      const totalQuestions = Math.max(1, questions.length);
      const percent = Math.round((score / totalQuestions) * 100);
      if (percent >= 65) {
        playSound('badge', soundEnabled);
        confetti({ particleCount: 70, spread: 80, origin: { y: 0.6 } });
      } else {
        playSound('click', soundEnabled);
      }
      const hasSubTopics = Object.keys(subTopicStats).length > 0;
      onRecordHistory(
        selectedChapter,
        score,
        questions.length,
        undefined,
        hasSubTopics ? subTopicStats : undefined
      );
    }
  };

  return (
    <div className="clay-card p-5 sm:p-6 max-w-3xl mx-auto space-y-6 dir-rtl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-amber-100/80 pb-4">
        <div>
          <h3 className="font-extrabold text-[#26354D] text-lg sm:text-xl flex items-center gap-2 flex-wrap">
            <span>آزمون هوشمند فصلی</span>
            <span className="text-xs bg-amber-100/80 text-amber-900 border border-amber-200/80 px-2.5 py-0.5 rounded-full font-bold">
              تولید شده توسط معلم هوشمند
            </span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">ارزیابی هوشمند یادگیری فصل‌های مختلف کتاب ریاضی پایه سوم</p>
          <div className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full tabular-nums">
            <Database className="w-3.5 h-3.5 text-emerald-600" />
            <span>بانک آفلاین ذخیره‌شده: {offlineBankTotal.toLocaleString('fa-IR')} از {maxQuestions.toLocaleString('fa-IR')} سوال</span>
          </div>
        </div>

        <button
          onClick={() => handleGenerateAIQuiz(selectedChapter)}
          disabled={isGenerating || offlineBankTotal >= maxQuestions}
          className="clay-btn-warm font-bold px-4 py-2 rounded-2xl text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${isGenerating ? 'animate-spin' : ''}`} />
          <span>{isGenerating ? 'در حال طراحی سوالات...' : 'تولید سوالات جدید'}</span>
        </button>
      </div>

      {/* Chapter Selection */}
      <div className="space-y-1.5">
        <label className="text-xs font-bold text-slate-600">انتخاب فصل کتاب:</label>
        <div className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar">
          {CHAPTERS.map((ch) => {
            const locked = ch.chapterNumber > 2 && !isVip;
            return (
              <button
                key={ch.id}
                onClick={() => {
                  if (locked) {
                    playSound('wrong', soundEnabled);
                    onOpenSubscription?.();
                    return;
                  }
                  if (ch.id === selectedChapter) return;
                  playSound('click', soundEnabled);
                  setSelectedChapter(ch.id);
                  resetQuizState();
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1 ${
                  selectedChapter === ch.id
                    ? 'clay-btn-primary'
                    : locked
                    ? 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                    : 'clay-soft text-[#26354D] hover:bg-white'
                }`}
              >
                {locked && <Lock className="w-3 h-3 text-amber-700 shrink-0" />}
                <span>فصل {ch.chapterNumber.toLocaleString('fa-IR')}: {ch.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Loading state */}
      {isGenerating && questions.length === 0 ? (
        <div className="py-12 text-center space-y-3">
          <div className="w-12 h-12 border-4 border-amber-400 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-sm font-bold text-slate-700">معلم هوشمند در حال طراحی سوالات آزمون این فصل است... 🤖✨</p>
        </div>
      ) : quizCompleted ? (
        /* Completion Screen */
        (() => {
          const total = Math.max(1, questions.length);
          const percent = Math.round((score / total) * 100);
          const grade = getDescriptiveGrade(percent);
          const heading =
            percent >= 85
              ? 'آفرین قهرمان! درخشیدی! 🎉'
              : percent >= 65
              ? 'خیلی عالی تلاش کردی! 👏'
              : percent >= 40
              ? 'تلاش خوبی بود! با کمی مرور عالی‌تر می‌شی 😊'
              : 'عیبی نداره قهرمان! با تمرین دوباره یاد می‌گیری 💪';
          const badgeIcon = percent >= 85 ? '🏆' : percent >= 65 ? '🌟' : percent >= 40 ? '📘' : '💪';
          return (
            <div className="bg-gradient-to-tr from-amber-100 via-orange-100 to-amber-50 rounded-3xl p-8 text-center space-y-4 border-2 border-amber-300">
              <div className="w-20 h-20 rounded-full bg-amber-400 border-4 border-white flex items-center justify-center text-4xl mx-auto shadow-md">
                {badgeIcon}
              </div>
              <h4 className="text-2xl font-black text-slate-900">{heading}</h4>
              <div className="flex justify-center">
                <span className={`inline-flex items-center px-4 py-1.5 rounded-full border-2 text-sm font-black ${grade.colorClass}`}>
                  ارزشیابی توصیفی: {grade.label}
                </span>
              </div>
              <p className="text-sm font-bold text-slate-700">
                تو به <span className="text-emerald-700 font-black text-xl">{score.toLocaleString('fa-IR')}</span> از{' '}
                <span className="text-xl font-black text-slate-900">{questions.length.toLocaleString('fa-IR')}</span> سوال پاسخ درست دادی!
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <button
                  onClick={() => {
                    playSound('click', soundEnabled);
                    resetQuizState();
                  }}
                  className="clay-soft hover:bg-white text-[#26354D] font-bold px-5 py-3 rounded-2xl cursor-pointer transition-all"
                >
                  تکرار همین آزمون
                </button>
                <button
                  onClick={() => handleGenerateAIQuiz(selectedChapter)}
                  className="clay-btn-warm font-extrabold px-6 py-3 rounded-2xl cursor-pointer"
                >
                  شروع یک آزمون جدید
                </button>
              </div>
            </div>
          );
        })()
      ) : currentQ ? (
        /* Quiz Question Display */
        <div className="space-y-6">
          {/* Progress Indicator */}
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>سوال {(currentIndex + 1).toLocaleString('fa-IR')} از {questions.length.toLocaleString('fa-IR')}</span>
            <div className="flex items-center gap-1">
              <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
              <span>پاسخ درست = ۲ ستاره!</span>
            </div>
          </div>

          {/* Question Text & Optional Visual */}
          <div className="clay-inset rounded-3xl p-5 sm:p-6 text-[#26354D] text-base sm:text-lg font-bold leading-relaxed space-y-4">
            <p><MathText text={currentQ.question} /></p>
            <QuizVisual visualType={currentQ.visualType} visualData={currentQ.visualData} />
          </div>

          {/* Hint & Report Action Row */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowHint(!showHint)}
              className="clay-soft text-xs hover:bg-amber-50 text-amber-900 px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Lightbulb className="w-4 h-4 text-amber-600" />
              <span>{showHint ? 'پنهان کردن راهنمایی' : 'راهنمایی کوچک معلم'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsReportModalOpen(true)}
              className="text-xs text-slate-500 hover:text-rose-700 hover:bg-rose-50 px-2.5 py-1.5 rounded-xl border border-transparent hover:border-rose-200 transition-all flex items-center gap-1.5 font-bold cursor-pointer"
              title="گزارش اشکال یا خطا در سوال"
            >
              <Flag className="w-3.5 h-3.5 text-rose-500" />
              <span>گزارش سوال</span>
            </button>
          </div>

          {showHint && (
            <div className="mt-2 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl p-3 text-xs font-bold animate-fadeIn">
              💡 <MathText text={currentQ.hint} />
            </div>
          )}

          {/* Options */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {currentQ.options.map((optionText, idx) => {
              let btnStyle = 'clay-soft hover:bg-white text-[#26354D]';
              if (isAnswered) {
                if (idx === currentQ.correctAnswerIndex) {
                  btnStyle = 'bg-emerald-600 text-white border border-emerald-700 shadow-sm';
                } else if (selectedOpt === idx) {
                  btnStyle = 'bg-rose-600 text-white border border-rose-700';
                } else {
                  btnStyle = 'bg-slate-100 text-slate-400 border border-slate-200 opacity-60';
                }
              }

              return (
                <button
                  key={idx}
                  onClick={() => handleSelectOption(idx)}
                  disabled={isAnswered}
                  className={`p-4 rounded-2xl text-right font-bold text-sm sm:text-base transition-all cursor-pointer flex items-center justify-between ${btnStyle}`}
                >
                  <span><MathText text={optionText} /></span>
                  {isAnswered && idx === currentQ.correctAnswerIndex && <CheckCircle2 className="w-5 h-5 text-white shrink-0" />}
                  {isAnswered && selectedOpt === idx && idx !== currentQ.correctAnswerIndex && <XCircle className="w-5 h-5 text-white shrink-0" />}
                </button>
              );
            })}
          </div>

          {/* Explanation & Next */}
          {isAnswered && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-5 space-y-3 animate-fadeIn">
              <div className="font-bold text-emerald-900 text-sm flex items-center gap-1.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <span>توضیح کامل معلم:</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-800 font-medium leading-relaxed">
                <MathText text={currentQ.explanation} />
              </p>

              <button
                onClick={handleNextQuestion}
                className="clay-btn-primary w-full font-bold py-3.5 rounded-2xl text-sm cursor-pointer"
              >
                {currentIndex + 1 < questions.length ? 'سوال بعدی ←' : 'مشاهده نتیجه آزمون'}
              </button>
            </div>
          )}
        </div>
      ) : null}

      {/* Report Question Modal */}
      {currentQ && (
        <ReportQuestionModal
          isOpen={isReportModalOpen}
          questionId={currentQ.id}
          questionText={currentQ.question}
          onClose={() => setIsReportModalOpen(false)}
          onFlagged={handleQuestionFlagged}
          soundEnabled={soundEnabled}
        />
      )}
    </div>
  );
};
