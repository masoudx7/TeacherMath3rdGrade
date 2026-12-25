import React, { useState } from 'react';
import { StudentProfile } from '../types';
import { AVATARS } from '../data/curriculum';
import { playSound } from '../utils/sound';
import {
  Bot,
  Gamepad2,
  BarChart2,
  BookOpen,
  Star,
  Flame,
  Smartphone,
  ShieldCheck,
  Trophy,
  BookMarked,
  Users,
  Crown,
  Volume2,
  VolumeX,
  MoreHorizontal,
  X,
} from 'lucide-react';
import { isUserVip, getRemainingSubscriptionDays } from '../utils/subscriptionManager';
import ostadDanaEmblem from '../assets/images/ostad_dana_emblem_1795466544643.jpg';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  profile: StudentProfile;
  onOpenProfile: () => void;
  onOpenPhoneAuth: () => void;
  onOpenSubscription: () => void;
  onOpenSplash?: () => void;
  soundEnabled: boolean;
  setSoundEnabled: (val: boolean) => void;
}

interface NavTabItem {
  id: string;
  desktopLabel: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PRIMARY_TABS: NavTabItem[] = [
  { id: 'tutor', desktopLabel: 'استاد دانا', shortLabel: 'گفتگو', icon: Bot },
  { id: 'curriculum', desktopLabel: 'فصل‌های کتاب', shortLabel: 'فصل‌ها', icon: BookOpen },
  { id: 'games', desktopLabel: 'تمرین و آزمون', shortLabel: 'تمرین', icon: Gamepad2 },
  { id: 'progress', desktopLabel: 'کارنامه و نشان‌ها', shortLabel: 'کارنامه', icon: BarChart2 },
];

const SECONDARY_TABS: NavTabItem[] = [
  { id: 'mistakes', desktopLabel: 'دفترچه اشتباهات', shortLabel: 'اشتباهات', icon: BookMarked },
  { id: 'parent_report', desktopLabel: 'گزارش اولیا', shortLabel: 'اولیا', icon: Users },
  { id: 'leaderboard', desktopLabel: 'برترین‌ها', shortLabel: 'برترین‌ها', icon: Trophy },
];

const ALL_TABS: NavTabItem[] = [
  ...PRIMARY_TABS,
  ...SECONDARY_TABS,
];

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  profile,
  onOpenProfile,
  onOpenPhoneAuth,
  onOpenSubscription,
  onOpenSplash,
  soundEnabled,
  setSoundEnabled,
}) => {
  const [logoImgError, setLogoImgError] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const selectedAvatar = AVATARS.find((a) => a.id === profile.avatar) || AVATARS[0];
  const isVip = isUserVip(profile);
  const remainingDays = getRemainingSubscriptionDays(profile);
  const isSecondaryActive = SECONDARY_TABS.some((t) => t.id === activeTab);

  const handleTabClick = (tabId: string) => {
    playSound('click', soundEnabled);
    setActiveTab(tabId);
    setMoreMenuOpen(false);
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (next) {
      playSound('click', true);
    }
  };

  return (
    <>
      {/* Warm Soft-Neomorphic Sticky Header */}
      <header className="sticky top-0 z-40 bg-[#FFFDF8]/92 backdrop-blur-md border-b border-amber-200/55 shadow-[0_8px_28px_-14px_rgba(120,82,40,0.16)] w-full pt-[env(safe-area-inset-top)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3">
          {/* Brand Zone: Clickable Ostad Dana Emblem */}
          <button
            type="button"
            onClick={() => {
              playSound('click', soundEnabled);
              if (onOpenSplash) {
                onOpenSplash();
              } else {
                handleTabClick('tutor');
              }
            }}
            className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0 text-right cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-2xl py-1"
            title="بازگشت به صفحه آغازین استاد دانا"
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-[#FFF9E5] rounded-2xl flex items-center justify-center shadow-[0_6px_14px_-6px_rgba(120,82,40,0.28),inset_0_1px_0_#fff] border border-amber-200/80 overflow-hidden shrink-0 group-hover:scale-105 transition-transform">
              {!logoImgError ? (
                <img
                  src={ostadDanaEmblem}
                  alt="لوگو استاد دانا"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoImgError(true)}
                  className="w-full h-full object-cover scale-105"
                />
              ) : (
                <span className="text-lg sm:text-xl" aria-hidden="true">🦉</span>
              )}
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-[#26354D] tracking-tight truncate">
                استاد دانا
              </h1>
              <p className="text-[11px] text-amber-900/55 hidden xl:block font-medium">ریاضی سوم ابتدایی</p>
            </div>
          </button>

          {/* Desktop Inline Soft Navigation */}
          <nav className="hidden lg:flex items-center gap-1 overflow-x-auto no-scrollbar" aria-label="منوی اصلی">
            {ALL_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleTabClick(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    isActive
                      ? 'clay-btn-primary'
                      : 'text-slate-600 hover:text-[#26354D] hover:bg-[#F5EFE3]'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-amber-300' : 'text-amber-700/60'}`} />
                  <span>{tab.desktopLabel}</span>
                </button>
              );
            })}
          </nav>

          {/* Utility Metrics & Account Controls */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Soft Inset Streak & Stars */}
            <div className="clay-inset flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5 text-xs font-bold tabular-nums shrink-0">
              <span className="flex items-center gap-0.5 sm:gap-1 text-orange-700" title="روزهای پیوسته">
                <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-400 shrink-0" />
                <span>{(profile.streakDays || 0).toLocaleString('fa-IR')}</span>
              </span>
              <span className="text-amber-900/20" aria-hidden="true">|</span>
              <span className="flex items-center gap-0.5 sm:gap-1 text-amber-800" title="ستاره‌ها">
                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400 shrink-0" />
                <span>{(profile.stars || 0).toLocaleString('fa-IR')}</span>
              </span>
            </div>

            {/* Sound Mute/Unmute Toggle */}
            <button
              type="button"
              onClick={handleToggleSound}
              aria-label={soundEnabled ? 'قطع صدای افکت‌ها' : 'فعال‌سازی صدای افکت‌ها'}
              aria-pressed={soundEnabled}
              title={soundEnabled ? 'قطع صدا' : 'روشن کردن صدا'}
              className="clay-soft w-9 h-9 rounded-2xl flex items-center justify-center text-[#26354D] hover:bg-white transition-all cursor-pointer shrink-0"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-700" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
            </button>

            {/* Subscription Button */}
            <button
              type="button"
              onClick={() => {
                playSound('click', soundEnabled);
                onOpenSubscription();
              }}
              aria-label={isVip ? 'اشتراک طلایی فعال است' : 'مشاهده اشتراک طلایی'}
              className={`flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-2xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 min-h-[36px] ${
                isVip
                  ? 'clay-btn-warm'
                  : 'clay-soft hover:bg-amber-50 text-amber-900'
              }`}
              title={isVip ? 'اشتراک طلایی فعال است' : 'خرید اشتراک طلایی'}
            >
              <Crown className={`w-3.5 h-3.5 shrink-0 ${isVip ? 'text-[#26354D] fill-[#26354D]' : 'text-amber-600'}`} />
              <span className="hidden sm:inline">طلایی</span>
              {isVip && remainingDays !== null && (
                <span className="text-[11px] opacity-85 tabular-nums">({remainingDays.toLocaleString('fa-IR')}ر)</span>
              )}
            </button>

            {/* Phone Auth Button */}
            <button
              type="button"
              onClick={() => {
                playSound('click', soundEnabled);
                onOpenPhoneAuth();
              }}
              aria-label={profile.isLoggedIn ? 'مدیریت حساب کاربری' : 'ورود با شماره موبایل'}
              className={`flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-2xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 min-h-[36px] ${
                profile.isLoggedIn
                  ? 'bg-emerald-50 border border-emerald-200/80 text-emerald-800 shadow-[0_6px_14px_-8px_rgba(16,185,129,0.3)] hover:bg-emerald-100/70'
                  : 'clay-soft text-[#26354D] hover:bg-white'
              }`}
              title={profile.isLoggedIn ? `ورود فعال: ${profile.phoneNumber}` : 'ورود با شماره موبایل'}
            >
              {profile.isLoggedIn ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span dir="ltr" className="hidden md:inline text-[11px] tabular-nums">{profile.phoneNumber?.slice(-4)}...</span>
                </>
              ) : (
                <>
                  <Smartphone className="w-3.5 h-3.5 text-amber-700/70 shrink-0" />
                  <span className="hidden sm:inline">ورود</span>
                </>
              )}
            </button>

            {/* Student Avatar Button */}
            <button
              type="button"
              onClick={() => {
                playSound('click', soundEnabled);
                onOpenProfile();
              }}
              aria-label="تنظیمات پروفایل و آواتار"
              className="clay-soft flex items-center gap-1.5 pl-1 sm:pl-2.5 pr-1 py-1 hover:bg-white transition-all cursor-pointer min-h-[36px] shrink-0"
              title="پروفایل و آواتار"
            >
              <div className="w-7 h-7 bg-[#FFF3D6] border border-amber-200/70 rounded-xl flex items-center justify-center text-sm shrink-0 shadow-inner">
                {selectedAvatar.icon}
              </div>
              <span className="text-xs font-bold text-[#26354D] hidden xl:inline max-w-[84px] truncate">{profile.name}</span>
            </button>
          </div>
        </div>

        {/* Tablet Secondary Tab Strip (sm to lg) */}
        <nav className="hidden sm:flex lg:hidden border-t border-amber-100/80 bg-[#FBF6EC]/70 px-4 py-1.5 justify-center gap-1.5 overflow-x-auto no-scrollbar" aria-label="منوی تبلت">
          {ALL_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabClick(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  isActive
                    ? 'clay-btn-primary'
                    : 'text-slate-600 hover:text-[#26354D] hover:bg-white/80'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.desktopLabel}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Mobile "More" Drawer Sheet */}
      {moreMenuOpen && (
        <div
          className="fixed inset-0 z-50 sm:hidden bg-slate-900/40 backdrop-blur-[2px] flex items-end animate-fade-in"
          onClick={() => setMoreMenuOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="بخش‌های بیشتر"
        >
          <div
            className="w-full bg-[#FFFDF9] rounded-t-3xl border-t border-amber-200/80 shadow-2xl p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-1">
              <span className="text-sm font-black text-[#26354D]">بخش‌های بیشتر</span>
              <button
                type="button"
                onClick={() => setMoreMenuOpen(false)}
                aria-label="بستن منو"
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {SECONDARY_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleTabClick(tab.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex flex-col items-center justify-center gap-2 p-3.5 rounded-2xl transition-all cursor-pointer min-h-[82px] ${
                      isActive ? 'clay-btn-primary' : 'clay-soft text-[#26354D] hover:bg-amber-50/70'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${isActive ? 'text-amber-300' : 'text-amber-700'}`} />
                    <span className="text-xs font-bold whitespace-nowrap">{tab.desktopLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Spacious 5-Item Mobile Bottom Navigation Dock */}
      <nav
        aria-label="ناوبری موبایل"
        className="fixed bottom-0 left-0 right-0 z-50 bg-[#FFFDF9]/95 backdrop-blur-lg border-t border-amber-200/60 rounded-t-3xl shadow-[0_-10px_28px_-10px_rgba(120,82,40,0.16)] pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] px-2 sm:hidden grid grid-cols-5 items-center"
      >
        {PRIMARY_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabClick(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center py-1 rounded-2xl transition-all cursor-pointer min-h-[48px] ${
                isActive ? 'text-[#26354D] font-extrabold' : 'text-slate-400 font-medium hover:text-slate-600'
              }`}
            >
              <div className={`p-1.5 rounded-xl transition-all ${isActive ? 'clay-btn-primary' : ''}`}>
                <Icon className="w-4 h-4" />
              </div>
              <span className={`text-[11px] mt-0.5 whitespace-nowrap ${isActive ? 'text-[#26354D] font-extrabold' : 'text-slate-500'}`}>
                {tab.shortLabel}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            playSound('click', soundEnabled);
            setMoreMenuOpen((prev) => !prev);
          }}
          aria-expanded={moreMenuOpen}
          aria-label="بخش‌های بیشتر"
          className={`flex flex-col items-center justify-center py-1 rounded-2xl transition-all cursor-pointer min-h-[48px] ${
            isSecondaryActive || moreMenuOpen ? 'text-[#26354D] font-extrabold' : 'text-slate-400 font-medium hover:text-slate-600'
          }`}
        >
          <div className={`p-1.5 rounded-xl transition-all ${isSecondaryActive || moreMenuOpen ? 'clay-btn-primary' : ''}`}>
            <MoreHorizontal className="w-4 h-4" />
          </div>
          <span className={`text-[11px] mt-0.5 whitespace-nowrap ${isSecondaryActive || moreMenuOpen ? 'text-[#26354D] font-extrabold' : 'text-slate-500'}`}>
            بیشتر
          </span>
        </button>
      </nav>
    </>
  );
};
