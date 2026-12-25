import React, { useState, useEffect } from 'react';
import { MistakeRecord, ChapterId } from '../types';
import { CHAPTERS } from '../data/curriculum';
import { playSound } from '../utils/sound';
import { isSpeechSynthesisAvailable, speakPersianText, stopPersianSpeech } from '../utils/speech';
import { apiUrl } from '../utils/apiConfig';
import { getAuthHeaders, hasSessionToken } from '../utils/authSession';
import {
  MISTAKES_STORAGE_KEY,
  getMistakesStorageKey,
  loadMistakesForUser,
  saveMistakesForUser,
  mergeMistakeRecords,
} from '../utils/mistakeTracker';
import { isRetryAnswerCorrect } from '../utils/mistakeAnswerMatch';
import {
  BookMarked,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  AlertCircle,
  Volume2,
  Filter,
  Check,
  Trash2
} from 'lucide-react';

export { MISTAKES_STORAGE_KEY };

interface MistakeNotebookProps {
  soundEnabled: boolean;
  onAddStars: (stars: number) => void;
  onRecordHistory?: (chapterId: ChapterId, score: number, total: number) => void;
  userId?: string;
}

export const MistakeNotebook: React.FC<MistakeNotebookProps> = ({
  soundEnabled,
  onAddStars,
  onRecordHistory,
  userId = 'default_user'
}) => {
  const storageKey = getMistakesStorageKey(userId);
  const loadedKeyRef = React.useRef<string>(storageKey);

  const [mistakes, setMistakes] = useState<MistakeRecord[]>(() =>
    loadMistakesForUser(userId)
  );

  const [filterChapter, setFilterChapter] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'unresolved' | 'resolved'>('all');
  const [activeRetryId, setActiveRetryId] = useState<string | null>(null);
  const [retryAnswer, setRetryAnswer] = useState<string>('');
  const [retryFeedback, setRetryFeedback] = useState<{ isCorrect: boolean; message: string } | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const retryTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, []);

  // Reload isolated bucket when userId switches and listen to real-time additions for THIS user only
  useEffect(() => {
    const loadForCurrentUser = () => {
      loadedKeyRef.current = storageKey;
      setMistakes(loadMistakesForUser(userId));
    };

    loadForCurrentUser();
    setActiveRetryId(null);
    setRetryAnswer('');
    setRetryFeedback(null);

    const handleStorage = (event: Event) => {
      if (event instanceof StorageEvent) {
        if (event.key && event.key !== storageKey) return;
      } else if (event instanceof CustomEvent && event.detail?.storageKey) {
        if (event.detail.storageKey !== storageKey) return;
      }
      loadForCurrentUser();
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('mistake-added', handleStorage);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('mistake-added', handleStorage);
    };
  }, [userId, storageKey]);

  // Persist strictly to the active user's bucket — never write stale previous-user state during switch
  useEffect(() => {
    if (loadedKeyRef.current !== storageKey) return;
    saveMistakesForUser(mistakes, userId);
  }, [mistakes, userId, storageKey]);

  // Bidirectional sync from server API when authenticated with a verified session token
  useEffect(() => {
    if (!userId || userId === 'default_user' || userId === 'guest_student' || !hasSessionToken()) return;
    let cancelled = false;
    fetch(apiUrl(`/api/user/mistakes/${encodeURIComponent(userId)}`), {
      headers: getAuthHeaders(),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data || !Array.isArray(data.mistakes) || data.mistakes.length === 0) return;
        setMistakes((prev) => {
          const { merged, idsToResolveOnServer, changed } = mergeMistakeRecords(prev, data.mistakes);
          if (idsToResolveOnServer.length > 0 && hasSessionToken()) {
            idsToResolveOnServer.forEach((mistakeId) => {
              fetch(apiUrl('/api/user/mistakes/resolve'), {
                method: 'POST',
                headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({ userId, mistakeId }),
              }).catch(() => {});
            });
          }
          return changed ? merged : prev;
        });
      })
      .catch((err) => console.warn('Failed to fetch mistakes from server:', err));
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const handleSpeak = (id: string, text: string) => {
    if (speakingId === id) {
      stopPersianSpeech();
      setSpeakingId(null);
      return;
    }
    setSpeakingId(id);
    speakPersianText(
      text,
      undefined,
      () => setSpeakingId(null),
      () => setSpeakingId(null)
    );
  };

  const handleStartRetry = (m: MistakeRecord) => {
    playSound('click', soundEnabled);
    setActiveRetryId(m.id);
    setRetryAnswer('');
    setRetryFeedback(null);
  };

  const handleSubmitRetry = (m: MistakeRecord) => {
    if (!retryAnswer.trim()) return;

    const isCorrect = isRetryAnswerCorrect(retryAnswer, m.correctAnswer);

    if (isCorrect) {
      const wasUnresolved = !m.resolved;
      playSound('correct', soundEnabled);
      setRetryFeedback({
        isCorrect: true,
        message: wasUnresolved
          ? 'آفرین قهرمان! پاسخ درست است؛ ۳ ستاره پاداش گرفتی و تسلط این فصلت بیشتر شد! 🌟'
          : 'آفرین! مهارتت در این سؤال کاملاً تثبیت شد! 🌟'
      });
      if (wasUnresolved) {
        onAddStars(3);
        onRecordHistory?.(m.chapterId, 1, 1);
      }

      // Mark mistake as resolved
      const updated = mistakes.map(item => {
        if (item.id === m.id) {
          return {
            ...item,
            resolved: true,
            retryCount: (item.retryCount || 0) + 1,
          };
        }
        return item;
      });
      setMistakes(updated);

      // Inform server only when user has an authenticated session
      if (hasSessionToken()) {
        fetch(apiUrl('/api/user/mistakes/resolve'), {
          method: 'POST',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ userId, mistakeId: m.id })
        }).catch(err => console.warn(err));
      }

      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      retryTimerRef.current = setTimeout(() => {
        setActiveRetryId(null);
        setRetryFeedback(null);
      }, 2500);
    } else {
      playSound('wrong', soundEnabled);
      setRetryFeedback({
        isCorrect: false,
        message: 'دوباره دقت کن! به راهنمای حل نگاه کن و دوباره تلاش کن.'
      });
      setMistakes(prev =>
        prev.map(item =>
          item.id === m.id ? { ...item, retryCount: item.retryCount + 1 } : item
        )
      );
    }
  };

  const handleDeleteMistake = (id: string) => {
    playSound('click', soundEnabled);
    setMistakes(prev => prev.filter(m => m.id !== id));
  };

  // Filtered list
  const filteredMistakes = mistakes.filter(m => {
    if (filterChapter !== 'all' && m.chapterId !== filterChapter) return false;
    if (filterStatus === 'unresolved' && m.resolved) return false;
    if (filterStatus === 'resolved' && !m.resolved) return false;
    return true;
  });

  const unresolvedCount = mistakes.filter(m => !m.resolved).length;
  const resolvedCount = mistakes.filter(m => m.resolved).length;

  return (
    <div className="w-full max-w-full overflow-x-hidden px-2 sm:px-4 max-w-5xl mx-auto space-y-6 dir-rtl box-border">
      {/* Header Banner */}
      <div className="clay-card p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 bg-rose-50 text-rose-800 px-3.5 py-1 rounded-full text-xs font-bold border border-rose-200/80">
            <BookMarked className="w-4 h-4 text-rose-600" />
            <span>یادگیری از اشتباهات</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#26354D] tracking-tight">
            دفترچه هوشمند اشتباهات من
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 max-w-xl font-medium leading-relaxed">
            اشتباهات بهترین فرصت برای یادگیری هستند! هر مسئله‌ای که در آزمون‌ها یا تکالیف اشتباه پاسخ داده شده اینجا جمع‌آوری می‌شود تا با راهنمای گام‌به‌گام دوباره حلش کنی و ستاره بگیری.
          </p>
        </div>

        {/* Counter Stats */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="clay-inset px-4 py-3 text-center min-w-[96px]">
            <span className="text-2xl font-extrabold block text-rose-700 tabular-nums">{unresolvedCount.toLocaleString('fa-IR')}</span>
            <span className="text-[11px] text-slate-600 font-bold">نیاز به تمرین</span>
          </div>
          <div className="clay-inset px-4 py-3 text-center min-w-[96px]">
            <span className="text-2xl font-extrabold block text-emerald-700 tabular-nums">{resolvedCount.toLocaleString('fa-IR')}</span>
            <span className="text-[11px] text-slate-600 font-bold">برطرف شده</span>
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="clay-card p-4 flex flex-wrap items-center justify-between gap-3">
        {/* Status Filter */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-bold text-slate-500 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" /> وضعیت:
          </span>
          <button
            onClick={() => setFilterStatus('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer tabular-nums ${
              filterStatus === 'all'
                ? 'clay-btn-primary'
                : 'clay-soft text-slate-600 hover:bg-white'
            }`}
          >
            همه ({mistakes.length.toLocaleString('fa-IR')})
          </button>
          <button
            onClick={() => setFilterStatus('unresolved')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer tabular-nums ${
              filterStatus === 'unresolved'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
            }`}
          >
            نیاز به تمرین ({unresolvedCount.toLocaleString('fa-IR')})
          </button>
          <button
            onClick={() => setFilterStatus('resolved')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer tabular-nums ${
              filterStatus === 'resolved'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
            }`}
          >
            برطرف شده ({resolvedCount.toLocaleString('fa-IR')})
          </button>
        </div>

        {/* Chapter Filter */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-500">فصل کتاب:</span>
          <select
            value={filterChapter}
            onChange={(e) => setFilterChapter(e.target.value)}
            aria-label="فیلتر بر اساس فصل کتاب"
            className="clay-inset text-[#26354D] rounded-xl px-3 py-1.5 text-xs font-bold focus:outline-hidden focus:ring-2 focus:ring-amber-400 cursor-pointer"
          >
            <option value="all">همه فصل‌های کتاب (۸ فصل)</option>
            {CHAPTERS.map(c => (
              <option key={c.id} value={c.id}>
                فصل {c.chapterNumber}: {c.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Mistake Cards List */}
      {filteredMistakes.length === 0 ? (
        <div className="clay-card p-12 text-center space-y-4">
          <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center text-4xl mx-auto shadow-xs">
            🎉
          </div>
          <div className="space-y-1">
            <h3 className="text-xl font-bold text-slate-800">
              {filterStatus === 'unresolved'
                ? 'آفرین! هیچ مسئله حل‌نشده‌ای نداری!'
                : 'هیچ موردی با فیلتر انتخابی یافت نشد.'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
              با شرکت در آزمون‌های فصول و چت با معلم هوشمند، هر زمان در مسئله‌ای نیاز به تمرین بیشتر داشته باشی به طور خودکار به این دفترچه اضافه می‌شود.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredMistakes.map(m => {
            const chapterInfo = CHAPTERS.find(c => c.id === m.chapterId);
            const isRetrying = activeRetryId === m.id;

            return (
              <div
                key={m.id}
                className={`clay-card p-5 sm:p-6 transition-all space-y-4 ${
                  m.resolved ? 'bg-emerald-50/30' : ''
                }`}
              >
                {/* Card Header */}
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold px-3 py-1 rounded-full bg-amber-100/80 text-amber-900 border border-amber-200/70">
                      {chapterInfo ? `فصل ${chapterInfo.chapterNumber}: ${chapterInfo.title}` : 'ریاضی سوم'}
                    </span>
                    {m.resolved ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        برطرف شده و یاد گرفته شد
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200">
                        <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                        نیاز به مرور
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Audio read button */}
                    {isSpeechSynthesisAvailable() && (
                      <button
                        onClick={() => handleSpeak(m.id, `${m.question}. پاسخ درست: ${m.correctAnswer}. توضیح: ${m.explanation}`)}
                        className={`p-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          speakingId === m.id
                            ? 'clay-btn-primary'
                            : 'clay-soft text-slate-600 hover:text-[#26354D]'
                        }`}
                        title="خواندن صوتی متن مسئله و توضیح"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      onClick={() => handleDeleteMistake(m.id)}
                      className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer"
                      title="حذف از دفترچه"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Question Text */}
                <div className="bg-[#FFF9E5] border border-[#FFEAA7] rounded-2xl p-4 space-y-2">
                  <span className="text-xs font-bold text-amber-800 block">صورت مسئله:</span>
                  <p className="text-sm sm:text-base font-bold text-slate-800 leading-relaxed">
                    {m.question}
                  </p>
                </div>

                {/* Comparison Box */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3.5 space-y-1">
                    <span className="font-bold text-rose-700 flex items-center gap-1">
                      ❌ پاسخ قبلی شما:
                    </span>
                    <p className="font-bold text-slate-700 text-sm">{m.wrongAnswer || 'نامشخص'}</p>
                  </div>

                  <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 space-y-1">
                    <span className="font-bold text-emerald-700 flex items-center gap-1">
                      ✅ پاسخ صحیح و منطقی:
                    </span>
                    <p className="font-bold text-emerald-900 text-sm">{m.correctAnswer}</p>
                  </div>
                </div>

                {/* AI Explanation / Diagnosis */}
                <div className="clay-inset p-4 space-y-1.5 text-xs text-[#26354D]">
                  <span className="font-bold text-amber-800 flex items-center gap-1">
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    تحلیل آموزگار هوشمند (راهنمای یادگیری):
                  </span>
                  <p className="leading-relaxed font-medium">{m.explanation}</p>
                </div>

                {/* Retry Section */}
                <div className="pt-2">
                  {!isRetrying ? (
                    <button
                      onClick={() => handleStartRetry(m)}
                      className={`w-full py-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                        m.resolved
                          ? 'clay-soft hover:bg-white text-[#26354D]'
                          : 'clay-btn-primary'
                      }`}
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>{m.resolved ? 'حل دوباره برای تثبیت مهارت' : 'حل مجدد و دریافت ۳ ستاره پاداش'}</span>
                    </button>
                  ) : (
                    <div className="clay-inset p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#26354D] flex items-center gap-1">
                          <RotateCcw className="w-4 h-4 text-amber-600" />
                          پاسخ درست را وارد کن:
                        </span>
                        <button
                          onClick={() => setActiveRetryId(null)}
                          className="text-xs text-slate-500 hover:text-[#26354D] font-bold cursor-pointer"
                        >
                          انصراف
                        </button>
                      </div>

                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={retryAnswer}
                          onChange={(e) => setRetryAnswer(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSubmitRetry(m);
                          }}
                          placeholder="پاسخ خود را اینجا بنویسید..."
                          className="flex-1 bg-white border border-amber-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold text-[#26354D] focus:outline-hidden focus:ring-2 focus:ring-amber-400"
                          autoFocus
                        />
                        <button
                          onClick={() => handleSubmitRetry(m)}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                        >
                          <Check className="w-4 h-4" />
                          <span>ثبت پاسخ</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500 font-medium">
                        راهنما: می‌توانی با عدد فارسی یا انگلیسی، کسر (مثل ۳/۴ یا «سه چهارم») و در تقسیم‌های باقی‌مانده‌دار فقط دو عدد خارج‌قسمت و باقی‌مانده (مثل ۳ و ۱) را بنویسی.
                      </p>

                      {/* Retry Feedback Alert */}
                      {retryFeedback && (
                        <div
                          className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 ${
                            retryFeedback.isCorrect
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : 'bg-rose-100 text-rose-800 border border-rose-300'
                          }`}
                        >
                          <span>{retryFeedback.message}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
