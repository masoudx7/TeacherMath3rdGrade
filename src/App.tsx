import React, { useState, useEffect, useRef } from 'react';
import { Navbar } from './components/Navbar';
import { AITutorChat } from './components/AITutorChat';
import { GamesHub } from './components/InteractiveGames/GamesHub';
import { ProgressDashboard } from './components/ProgressDashboard';
import { CurriculumGuide } from './components/CurriculumGuide';
import { Leaderboard } from './components/Leaderboard';
import { StudentProfileModal } from './components/StudentProfileModal';
import { PhoneAuthModal } from './components/PhoneAuthModal';
import { InAppReminderBanner } from './components/InAppReminderBanner';
import { SuccessCelebrationModal } from './components/SuccessCelebrationModal';
import { AIDailyTip } from './components/AIDailyTip';
import { MistakeNotebook } from './components/MistakeNotebook';
import { ParentReport } from './components/ParentReport';
import { ParentalConsentModal } from './components/ParentalConsentModal';
import { SubscriptionModal } from './components/SubscriptionModal';
import { OstadDanaSplash } from './components/OstadDanaSplash';
import { DailyPracticeSection } from './components/DailyPracticeSection';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ReportsPage } from './admin/ReportsPage';
import { ChapterId } from './types';
import { syncAndGrowOfflineQuestionBank } from './hooks/useQuestionBank';
import { useStudentProfile } from './hooks/useStudentProfile';
import { useCelebrationQueue } from './hooks/useCelebrationQueue';
import { useAndroidBackNavigation } from './hooks/useAndroidBackNavigation';
import { isUserVip } from './utils/subscriptionManager';
import { getTehranDateKey } from './utils/tehranDate';

const SPLASH_SEEN_KEY = 'ostad_dana_seen_splash_v1';
const DAILY_REWARD_CLAIM_DATE_KEY = 'ostad_dana_daily_reward_claim_date_v1';

export default function App() {
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(SPLASH_SEEN_KEY);
    } catch {
      return false;
    }
  });
  const [activeTab, setActiveTab] = useState<string>('tutor');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [isProfileOpen, setIsProfileOpen] = useState<boolean>(false);
  const [isPhoneAuthOpen, setIsPhoneAuthOpen] = useState<boolean>(false);
  const [isSubscriptionOpen, setIsSubscriptionOpen] = useState<boolean>(false);
  const [isReviewPrivacyOpen, setIsReviewPrivacyOpen] = useState<boolean>(false);
  const [selectedChapterForGames, setSelectedChapterForGames] = useState<ChapterId>('patterns');
  const [gamesHubMode, setGamesHubMode] = useState<'game' | 'quiz'>('game');
  const [gamesNavNonce, setGamesNavNonce] = useState<number>(0);
  const [tutorExternalPrompt, setTutorExternalPrompt] = useState<{ id: string; text: string } | null>(null);
  const [lastDailyRewardDate, setLastDailyRewardDate] = useState<string>(() => {
    try {
      return localStorage.getItem(DAILY_REWARD_CLAIM_DATE_KEY) || '';
    } catch {
      return '';
    }
  });
  const tutorChatContainerRef = useRef<HTMLDivElement>(null);
  const suppressCelebrationRef = useRef<() => void>(() => {});

  const {
    profile,
    setProfile,
    sessionExpired,
    dismissSessionExpired,
    isParentalConsentOpen,
    acceptParentalConsent,
    handleLoginSuccess,
    handleLogout,
    addStars,
    incrementSolved,
    recordHistory,
    updateProfile,
    recordDailyHabitStreak,
  } = useStudentProfile(() => suppressCelebrationRef.current());

  const isVip = isUserVip(profile);

  const {
    currentCelebration,
    hasCelebration,
    suppressNextCelebration,
    enqueueCelebration,
    dismissCelebration,
  } = useCelebrationQueue(profile.level || 1, profile.unlockedBadges || []);

  suppressCelebrationRef.current = suppressNextCelebration;

  useAndroidBackNavigation({
    showSplash,
    activeTab,
    isProfileOpen,
    isPhoneAuthOpen,
    isSubscriptionOpen,
    isReviewPrivacyOpen,
    isParentalConsentOpen,
    hasCelebration,
    onDismissCelebration: dismissCelebration,
    onCloseProfile: () => setIsProfileOpen(false),
    onClosePhoneAuth: () => setIsPhoneAuthOpen(false),
    onCloseSubscription: () => setIsSubscriptionOpen(false),
    onCloseReviewPrivacy: () => setIsReviewPrivacyOpen(false),
    onNavigateHome: () => setActiveTab('tutor'),
  });

  // همگام‌سازی و رشد خودکار بانک سوالات آفلاین (تا ۵۰۰۰ سوال) در هر بار اجرای اپ
  useEffect(() => {
    const timer = setTimeout(() => {
      syncAndGrowOfflineQuestionBank().catch(() => {});
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  const handleEnterOstadDana = () => {
    try {
      localStorage.setItem(SPLASH_SEEN_KEY, '1');
    } catch {
      // ignore storage errors
    }
    setActiveTab('tutor');
    setShowSplash(false);
  };

  if (showSplash) {
    return (
      <OstadDanaSplash
        onEnter={handleEnterOstadDana}
        soundEnabled={soundEnabled}
        studentName={profile.name}
      />
    );
  }

  const handleAskDailyQuestionInTutor = (questionText: string) => {
    setTutorExternalPrompt({
      id: `daily_${Date.now()}`,
      text: questionText,
    });
    tutorChatContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleDailyHabitCompleted = (newHabitStreak: number) => {
    recordDailyHabitStreak(newHabitStreak);
    enqueueCelebration({
      type: 'quiz_perfect',
      title: 'آفرین! هر ۳ تمرین امروز کامل شد!',
      subtitle: `عادت مطالعه روزانه تو عالی پیش می‌ره (${newHabitStreak.toLocaleString('fa-IR')} روز پیوسته). الان می‌تونی ۲۵ ستاره پاداش امروزت رو دریافت کنی!`,
      icon: '🌟',
    });
  };

  return (
    <div className="min-h-screen bg-[#FBF6EC] text-[#26354D] flex flex-col font-sans dir-rtl selection:bg-[#FFEAA7]">
      {/* Navigation Header */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        profile={profile}
        onOpenProfile={() => setIsProfileOpen(true)}
        onOpenPhoneAuth={() => setIsPhoneAuthOpen(true)}
        onOpenSubscription={() => setIsSubscriptionOpen(true)}
        onOpenSplash={() => setShowSplash(true)}
        soundEnabled={soundEnabled}
        setSoundEnabled={setSoundEnabled}
      />

      {/* Main Content Area */}
      <main className={`flex-1 flex flex-col ${activeTab === 'tutor' ? 'py-3 sm:py-5 px-2.5 sm:px-6 pb-24 sm:pb-10 space-y-4' : 'py-4 sm:py-6 px-3 sm:px-6 pb-24 sm:pb-10 space-y-4'} max-w-7xl mx-auto w-full overflow-x-clip box-border`}>
        {/* Notice when an authenticated session ended after page reload */}
        {sessionExpired && !profile.isLoggedIn && (
          <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
            <span>برای ادامه همگام‌سازی ابری و دسترسی به امکانات طلایی، لطفاً دوباره وارد حساب شوید.</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  dismissSessionExpired();
                  setIsPhoneAuthOpen(true);
                }}
                className="clay-btn-warm px-3 py-1 rounded-xl text-xs font-bold cursor-pointer"
              >
                ورود مجدد
              </button>
              <button
                type="button"
                onClick={dismissSessionExpired}
                className="text-amber-800/70 hover:text-amber-950 px-2 py-1 cursor-pointer"
              >
                بستن
              </button>
            </div>
          </div>
        )}

        {/* Dynamic AI Math Tip of the Day - Only show on other tabs so chat has maximum vertical space */}
        {activeTab !== 'tutor' && <AIDailyTip soundEnabled={soundEnabled} />}

        <ErrorBoundary resetKey={activeTab}>
        {activeTab === 'tutor' && (
          <>
            <DailyPracticeSection
              soundEnabled={soundEnabled}
              onAddStars={addStars}
              onIncrementSolved={incrementSolved}
              onAskOstadDana={handleAskDailyQuestionInTutor}
              onDailyHabitCompleted={handleDailyHabitCompleted}
              lastDailyRewardDate={lastDailyRewardDate}
              onClaimDailyReward={(rewardStars) => {
                const todayKey = getTehranDateKey();
                setLastDailyRewardDate(todayKey);
                try {
                  localStorage.setItem(DAILY_REWARD_CLAIM_DATE_KEY, todayKey);
                } catch {}
                addStars(rewardStars);
              }}
              onRecordChapterAttempt={recordHistory}
            />

            <div ref={tutorChatContainerRef} className="w-full">
              <AITutorChat
                soundEnabled={soundEnabled}
                onAddStars={addStars}
                onIncrementSolved={incrementSolved}
                profile={profile}
                onUpdateProfile={(updated) => setProfile(updated)}
                onOpenSubscription={() => setIsSubscriptionOpen(true)}
                externalPrompt={tutorExternalPrompt}
                onExternalPromptConsumed={() => setTutorExternalPrompt(null)}
              />
            </div>
          </>
        )}

        {activeTab === 'games' && (
          <GamesHub
            soundEnabled={soundEnabled}
            targetChapterId={selectedChapterForGames}
            targetMode={gamesHubMode}
            navigationNonce={gamesNavNonce}
            isVip={isVip}
            onOpenSubscription={() => setIsSubscriptionOpen(true)}
            onAddStars={addStars}
            onIncrementSolved={incrementSolved}
            onRecordHistory={recordHistory}
          />
        )}

        {activeTab === 'mistakes' && (
          <MistakeNotebook
            soundEnabled={soundEnabled}
            onAddStars={addStars}
            onRecordHistory={recordHistory}
            userId={profile.phoneNumber || 'guest_student'}
          />
        )}

        {activeTab === 'leaderboard' && (
          <Leaderboard
            currentProfile={profile}
            soundEnabled={soundEnabled}
          />
        )}

        {activeTab === 'curriculum' && (
          <CurriculumGuide
            soundEnabled={soundEnabled}
            isVip={isVip}
            onOpenSubscription={() => setIsSubscriptionOpen(true)}
            onAddStars={addStars}
            onIncrementSolved={incrementSolved}
            onRecordChapterAttempt={recordHistory}
            onSelectChapterForGame={(chapterId) => {
              setSelectedChapterForGames(chapterId as ChapterId);
              setGamesHubMode('game');
              setGamesNavNonce((n) => n + 1);
              setActiveTab('games');
            }}
            onSelectChapterForQuiz={(chapterId) => {
              setSelectedChapterForGames(chapterId as ChapterId);
              setGamesHubMode('quiz');
              setGamesNavNonce((n) => n + 1);
              setActiveTab('games');
            }}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressDashboard
            profile={profile}
            soundEnabled={soundEnabled}
            onFeatureBadge={(badgeId) => updateProfile({ featuredBadgeId: badgeId })}
            onNavigateToPractice={(chapterId) => {
              if (chapterId) {
                setSelectedChapterForGames(chapterId);
                setGamesHubMode('game');
                setGamesNavNonce((n) => n + 1);
                setActiveTab('games');
              } else {
                setActiveTab('tutor');
              }
            }}
          />
        )}

        {activeTab === 'parent_report' && (
          <ParentReport
            profile={profile}
            soundEnabled={soundEnabled}
            onDataWiped={handleLogout}
          />
        )}

        {activeTab === 'admin_reports' && (
          <ReportsPage
            onClose={() => setActiveTab('tutor')}
          />
        )}
        </ErrorBoundary>
      </main>

      {/* Clean Quiet Footer on non-chat views */}
      {activeTab !== 'tutor' && (
        <footer className="bg-[#FFFDF8]/90 border-t border-amber-200/55 py-3.5 px-4 text-center text-xs text-amber-900/65 font-medium mb-16 sm:mb-0 flex flex-col sm:flex-row items-center justify-center gap-2">
          <p>آموزش مفهومی ریاضی پایه سوم ابتدایی</p>
          <span className="hidden sm:inline text-amber-300" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => setIsReviewPrivacyOpen(true)}
            className="text-[#26354D] hover:text-amber-700 underline font-bold transition-colors cursor-pointer"
          >
            حریم خصوصی کودکان و اختیارات اولیا
          </button>
        </footer>
      )}

      {/* مودال اجباری رضایت ولی در بدو ورود (قفل کامل اپلیکیشن تا زمان پذیرش) */}
      <ParentalConsentModal
        isOpen={isParentalConsentOpen}
        isMandatoryGate={true}
        onConsentAccepted={acceptParentalConsent}
        phoneNumber={profile.phoneNumber}
        studentName={profile.name}
        soundEnabled={soundEnabled}
      />

      {/* مودال مرور اختیاری سیاست حریم خصوصی و اختیارات اولیا از فوتر */}
      <ParentalConsentModal
        isOpen={isReviewPrivacyOpen}
        isMandatoryGate={false}
        onClose={() => setIsReviewPrivacyOpen(false)}
        phoneNumber={profile.phoneNumber}
        studentName={profile.name}
        onDataWiped={handleLogout}
        soundEnabled={soundEnabled}
      />

      {/* Profile Edit Modal */}
      {isProfileOpen && (
        <StudentProfileModal
          profile={profile}
          onSave={updateProfile}
          onClose={() => setIsProfileOpen(false)}
          soundEnabled={soundEnabled}
        />
      )}

      {/* Phone OTP Login Modal */}
      <PhoneAuthModal
        isOpen={isPhoneAuthOpen}
        onClose={() => setIsPhoneAuthOpen(false)}
        onLoginSuccess={handleLoginSuccess}
        soundEnabled={soundEnabled}
        currentPhoneNumber={profile.phoneNumber}
        isLoggedIn={profile.isLoggedIn}
        onLogout={handleLogout}
      />

      {/* Subscription Modal */}
      {isSubscriptionOpen && (
        <SubscriptionModal
          isOpen={isSubscriptionOpen}
          onClose={() => setIsSubscriptionOpen(false)}
          profile={profile}
          soundEnabled={soundEnabled}
          onPurchaseSuccess={(updatedProfile) => {
            setProfile(updatedProfile);
          }}
          onRequestPhoneAuth={() => {
            setIsSubscriptionOpen(false);
            setIsPhoneAuthOpen(true);
          }}
        />
      )}

      {/* Friendly In-App Reminder Toast & Time Settings */}
      <InAppReminderBanner
        studentName={profile.name}
        soundEnabled={soundEnabled}
      />

      {/* Encouragement Success & Badge Celebration Modal */}
      <SuccessCelebrationModal
        data={currentCelebration}
        onClose={dismissCelebration}
        soundEnabled={soundEnabled}
      />
    </div>
  );
}
