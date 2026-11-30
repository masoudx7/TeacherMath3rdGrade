import { useState, useEffect, useCallback } from 'react';
import { StudentProfile, ChapterId } from '../types';
import { BADGES } from '../data/playstationTrophies';
import { evaluateTrophies } from '../utils/trophyEngine';
import { fetchServerProfile, syncProgressToServer } from '../utils/syncManager';
import { getLocalDateKey } from '../utils/dailyExercises';
import { setSessionToken, clearSessionToken, getAuthHeaders, hasSessionToken } from '../utils/authSession';
import { apiUrl } from '../utils/apiConfig';

const STORAGE_KEY = 'math_tutor_3rd_profile_v4';
const ACCOUNTS_STORAGE_KEY = 'math_tutor_accounts_map_v1';
const PARENTAL_CONSENT_KEY = 'math_tutor_parental_consent_v1';

export const DEFAULT_PROFILE: StudentProfile = {
  phoneNumber: '',
  isLoggedIn: false,
  name: 'دانش‌آموز مهمان',
  avatar: 'fox',
  stars: 0,
  xp: 0,
  level: 1,
  streakDays: 1,
  solvedCount: 0,
  scannedImagesCount: 0,
  unlockedBadges: [],
  chapterMastery: {
    patterns: 0,
    place_value: 0,
    fractions: 0,
    multiplication_division: 0,
    perimeter_area: 0,
    regrouping: 0,
    statistics: 0,
    advanced_multiplication: 0,
  },
  history: [],
};

export const getSavedAccountsMap = (): Record<string, StudentProfile> => {
  try {
    const data = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    return data ? JSON.parse(data) : {};
  } catch (e) {
    console.error('Error reading accounts map:', e);
    return {};
  }
};

export const saveAccountToStore = (userProfile: StudentProfile) => {
  if (!userProfile.phoneNumber || !userProfile.isLoggedIn) return;
  try {
    const map = getSavedAccountsMap();
    map[userProfile.phoneNumber] = userProfile;
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(map));
  } catch (e) {
    console.error('Error saving user account:', e);
  }
};

export const finalizeProfileWithBadges = (prof: StudentProfile): StudentProfile => {
  let working: StudentProfile = {
    ...prof,
    unlockedBadges: Array.isArray(prof.unlockedBadges) ? [...prof.unlockedBadges] : [],
  };

  for (let pass = 0; pass < 2; pass++) {
    const newlyUnlockedIds = evaluateTrophies(working);
    if (newlyUnlockedIds.length === 0) break;

    const bonusStars = newlyUnlockedIds.reduce((sum, id) => {
      const badge = BADGES.find((b) => b.id === id);
      return sum + (badge?.bonusStars || 2);
    }, 0);

    const nextStars = (working.stars || 0) + bonusStars;
    const nextXp = (working.xp || 0) + bonusStars * 10;
    const nextLevel = Math.floor(nextXp / 100) + 1;

    working = {
      ...working,
      stars: nextStars,
      xp: nextXp,
      level: Math.max(working.level || 1, nextLevel),
      unlockedBadges: Array.from(new Set([...working.unlockedBadges, ...newlyUnlockedIds])),
    };
  }

  return working;
};

export const calculateUnlockedBadges = (prof: StudentProfile): string[] => {
  const existingUnlocked = prof.unlockedBadges || [];
  const newlyUnlocked = evaluateTrophies(prof);
  return Array.from(new Set([...existingUnlocked, ...newlyUnlocked]));
};

export function useStudentProfile(onSuppressNextCelebration?: () => void) {
  const [isParentalConsentOpen, setIsParentalConsentOpen] = useState<boolean>(() => {
    try {
      const consent = localStorage.getItem(PARENTAL_CONSENT_KEY);
      return !consent;
    } catch {
      return true;
    }
  });

  const [profile, setProfile] = useState<StudentProfile>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return finalizeProfileWithBadges({ ...DEFAULT_PROFILE, ...parsed });
      }
    } catch (e) {
      console.error(e);
    }
    return finalizeProfileWithBadges({ ...DEFAULT_PROFILE });
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
      if (profile.isLoggedIn && profile.phoneNumber) {
        saveAccountToStore(profile);
        syncProgressToServer(profile);
      }
    } catch (e) {
      console.error(e);
    }
  }, [profile]);

  const acceptParentalConsent = useCallback(() => {
    try {
      localStorage.setItem(
        PARENTAL_CONSENT_KEY,
        JSON.stringify({
          accepted: true,
          timestamp: new Date().toISOString(),
          version: '1.0',
        })
      );
    } catch (e) {
      console.error('Error saving consent to localStorage:', e);
    }

    setIsParentalConsentOpen(false);
    setProfile((prev) => {
      const updated: StudentProfile = {
        ...prev,
        parentalConsentAccepted: true,
        parentalConsentDate: new Date().toISOString(),
      };
      saveAccountToStore(updated);
      if (updated.phoneNumber && updated.isLoggedIn) {
        syncProgressToServer(updated).catch(() => {});
      }
      return updated;
    });
  }, []);

  const handleLoginSuccess = useCallback(
    async (phoneNumber: string, name?: string, serverProfile?: any, token?: string) => {
      if (token) {
        setSessionToken(token);
      }

      const syncConsentFromRemote = (remoteData?: any) => {
        if (remoteData?.parentalConsentAccepted) {
          try {
            localStorage.setItem(
              PARENTAL_CONSENT_KEY,
              JSON.stringify({
                accepted: true,
                timestamp: remoteData.parentalConsentDate || new Date().toISOString(),
                version: '1.0',
              })
            );
          } catch {}
          setIsParentalConsentOpen(false);
        }
      };

      const applyRestored = (source: any) => {
        const restoredProfile = finalizeProfileWithBadges({
          ...DEFAULT_PROFILE,
          ...source,
          phoneNumber,
          isLoggedIn: true,
          name: name && name.trim() ? name.trim() : source?.name || 'دانش‌آموز کوشا',
        });
        onSuppressNextCelebration?.();
        setProfile(restoredProfile);
        saveAccountToStore(restoredProfile);
      };

      if (serverProfile) {
        syncConsentFromRemote(serverProfile);
        applyRestored(serverProfile);
        return;
      }

      try {
        const remote = await fetchServerProfile(phoneNumber);
        if (remote) {
          syncConsentFromRemote(remote);
          applyRestored(remote);
          return;
        }
      } catch (e) {
        console.warn('Could not fetch server profile on login:', e);
      }

      const accounts = getSavedAccountsMap();
      const existingAccount = accounts[phoneNumber];
      applyRestored(existingAccount || DEFAULT_PROFILE);
    },
    [onSuppressNextCelebration]
  );

  const handleLogout = useCallback(() => {
    const authHeaders = getAuthHeaders();
    const shouldRevokeRemote = hasSessionToken();
    const shouldSyncRemote = Boolean(profile.phoneNumber && profile.isLoggedIn);
    const snapshot = { ...profile };

    if (shouldSyncRemote) {
      saveAccountToStore(snapshot);
    }

    const resetProfile: StudentProfile = {
      ...DEFAULT_PROFILE,
      name: 'دانش‌آموز مهمان',
      isLoggedIn: false,
      phoneNumber: '',
      unlockedBadges: [],
    };
    onSuppressNextCelebration?.();
    setProfile(resetProfile);
    clearSessionToken();

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(resetProfile));
    } catch (e) {
      console.error(e);
    }

    if (shouldRevokeRemote) {
      void (async () => {
        try {
          if (shouldSyncRemote) {
            await syncProgressToServer(snapshot);
          }
        } catch {
          // ignore best-effort sync errors during logout
        }
        try {
          await fetch(apiUrl('/api/auth/logout'), {
            method: 'POST',
            headers: authHeaders,
          });
        } catch {
          // ignore network errors when revoking session
        }
      })();
    }
  }, [profile, onSuppressNextCelebration]);

  const addStars = useCallback((count: number) => {
    setProfile((prev) => {
      const newStars = prev.stars + count;
      const newXp = prev.xp + count * 10;
      const newLevel = Math.floor(newXp / 100) + 1;
      return finalizeProfileWithBadges({
        ...prev,
        stars: newStars,
        xp: newXp,
        level: Math.max(prev.level || 1, newLevel),
      });
    });
  }, []);

  const incrementSolved = useCallback(() => {
    setProfile((prev) =>
      finalizeProfileWithBadges({
        ...prev,
        solvedCount: (prev.solvedCount || 0) + 1,
      })
    );
  }, []);

  const incrementScanned = useCallback(() => {
    setProfile((prev) =>
      finalizeProfileWithBadges({
        ...prev,
        scannedImagesCount: (prev.scannedImagesCount || 0) + 1,
      })
    );
  }, []);

  const recordHistory = useCallback((chapterId: ChapterId, score: number, total: number) => {
    setProfile((prev) => {
      const newMastery = { ...prev.chapterMastery };
      const currentVal = newMastery[chapterId] || 50;
      const perfPercent = Math.round((score / Math.max(1, total)) * 100);
      newMastery[chapterId] = Math.min(100, Math.round((currentVal + perfPercent) / 2));

      return finalizeProfileWithBadges({
        ...prev,
        chapterMastery: newMastery,
        history: [
          ...prev.history,
          {
            date: new Date().toLocaleDateString('fa-IR'),
            chapterId,
            score,
            total,
          },
        ],
      });
    });
  }, []);

  const updateProfile = useCallback((updated: Partial<StudentProfile>) => {
    setProfile((prev) => finalizeProfileWithBadges({ ...prev, ...updated }));
  }, []);

  const recordDailyHabitStreak = useCallback((newHabitStreak: number) => {
    const todayKey = getLocalDateKey();
    setProfile((prev) =>
      finalizeProfileWithBadges({
        ...prev,
        streakDays: Math.max(prev.streakDays || 1, newHabitStreak),
        lastActiveDate: todayKey,
      })
    );
  }, []);

  return {
    profile,
    setProfile,
    isParentalConsentOpen,
    acceptParentalConsent,
    handleLoginSuccess,
    handleLogout,
    addStars,
    incrementSolved,
    incrementScanned,
    recordHistory,
    updateProfile,
    recordDailyHabitStreak,
  };
}
