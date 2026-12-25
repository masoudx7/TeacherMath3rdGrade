import React, { useEffect } from 'react';
import { Award, Star, Trophy, CheckCircle, X, Shield, Sparkles } from 'lucide-react';
import { LeaderboardUser } from '../types';
import { CHAPTERS, BADGES } from '../data/curriculum';
import { playSound } from '../utils/sound';

interface PublicReportCardModalProps {
  user: LeaderboardUser | null;
  isOpen: boolean;
  onClose: () => void;
  soundEnabled: boolean;
}

const AVATARS: Record<string, string> = {
  fox: '🦊',
  bear: '🐻',
  owl: '🦉',
  rabbit: '🐰',
  lion: '🦁',
  panda: '🐼',
};

export const PublicReportCardModal: React.FC<PublicReportCardModalProps> = ({
  user,
  isOpen,
  onClose,
  soundEnabled,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !user) return null;

  const userAvatarEmoji = AVATARS[user.avatar] || '🦊';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in dir-rtl"
      role="dialog"
      aria-modal="true"
      aria-label={`کارنامه عمومی ${user.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="clay-card w-full max-w-lg p-5 sm:p-7 shadow-2xl relative max-h-[90vh] overflow-y-auto">
        {/* Close Button */}
        <button
          type="button"
          aria-label="بستن کارنامه"
          onClick={() => {
            playSound('click', soundEnabled);
            onClose();
          }}
          className="absolute top-4 left-4 w-9 h-9 rounded-full clay-soft hover:bg-white flex items-center justify-center text-slate-600 font-bold transition-all cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Banner Header */}
        <div className="bg-gradient-to-br from-amber-300 via-[#FCD34D] to-orange-300 rounded-2xl p-4 sm:p-6 text-[#26354D] text-center relative overflow-hidden shadow-sm mb-6">
          <div className="absolute top-2 right-2 text-white/40">
            <Sparkles className="w-16 h-16" />
          </div>

          <div className="w-20 h-20 bg-white/60 backdrop-blur-md rounded-2xl border border-white flex items-center justify-center text-4xl mx-auto mb-3 shadow-xs">
            {userAvatarEmoji}
          </div>

          <h2 className="text-2xl font-extrabold">{user.name}</h2>
          <div className="inline-flex items-center gap-1 bg-white/65 px-3 py-1 rounded-full text-xs font-bold mt-2 border border-white/70">
            <Shield className="w-4 h-4 text-amber-700" />
            <span>سطح {user.level.toLocaleString('fa-IR')} • ریاضی پایه سوم دبستان</span>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-3 gap-3 mb-6">
          <div className="clay-soft bg-amber-50/70 p-3 text-center">
            <Star className="w-6 h-6 text-amber-500 mx-auto mb-1 fill-amber-400" />
            <div className="text-xl font-extrabold text-amber-950">{user.stars.toLocaleString('fa-IR')}</div>
            <div className="text-[11px] font-bold text-amber-700">کل ستاره‌ها</div>
          </div>

          <div className="clay-soft bg-emerald-50/70 p-3 text-center">
            <CheckCircle className="w-6 h-6 text-emerald-500 mx-auto mb-1" />
            <div className="text-xl font-extrabold text-emerald-950">{user.solvedCount.toLocaleString('fa-IR')}</div>
            <div className="text-[11px] font-bold text-emerald-700">مسئله حل‌شده</div>
          </div>

          <div className="clay-soft bg-sky-50/70 p-3 text-center">
            <Trophy className="w-6 h-6 text-sky-600 mx-auto mb-1" />
            <div className="text-xl font-extrabold text-[#26354D]">
              {user.rank ? `#${user.rank.toLocaleString('fa-IR')}` : '-'}
            </div>
            <div className="text-[11px] font-bold text-slate-600">رتبه جدول</div>
          </div>
        </div>

        {/* Chapter Progress List */}
        <div className="mb-6">
          <h3 className="text-sm font-black text-slate-800 mb-3 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-500"></span>
            <span>میزان تسلط بر فصل‌های کتاب ریاضی</span>
          </h3>

          <div className="space-y-2.5">
            {CHAPTERS.map((ch) => {
              const score = user.chapterMastery?.[ch.id] || 0;
              return (
                <div key={ch.id} className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                  <div className="flex items-center justify-between text-xs font-bold mb-1">
                    <span className="text-slate-700">{ch.chapterNumber.toLocaleString('fa-IR')}. {ch.title}</span>
                    <span className="text-amber-600 font-bold">{score.toLocaleString('fa-IR')}٪</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-400 to-amber-500 rounded-full transition-all duration-500"
                      style={{ width: `${score > 0 ? Math.max(4, Math.min(100, score)) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Badges Earned */}
        <div>
          <h3 className="text-sm font-black text-slate-800 mb-3 flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-600" />
            <span>نشان‌های افتخار کسب‌شده ({(user.unlockedBadges?.length || 0).toLocaleString('fa-IR')})</span>
          </h3>

          <div className="grid grid-cols-2 gap-2">
            {BADGES.map((badge) => {
              const isUnlocked = user.unlockedBadges?.includes(badge.id);
              return (
                <div
                  key={badge.id}
                  className={`p-2.5 rounded-xl border flex items-center gap-2.5 ${
                    isUnlocked
                      ? 'clay-soft bg-amber-50/75 border-amber-200 text-amber-950'
                      : 'bg-slate-50 border-slate-200 opacity-40 grayscale'
                  }`}
                >
                  <span className="text-2xl shrink-0">{badge.icon}</span>
                  <div>
                    <div className="text-xs font-bold">{badge.title}</div>
                    <div className="text-[10px] text-slate-500">{badge.description}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
