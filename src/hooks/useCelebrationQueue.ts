import { useState, useEffect, useRef, useCallback } from 'react';
import { CelebrationData } from '../components/SuccessCelebrationModal';
import { BADGES } from '../data/playstationTrophies';

export function useCelebrationQueue(level: number, unlockedBadges: string[]) {
  const [celebrationQueue, setCelebrationQueue] = useState<CelebrationData[]>([]);
  const prevLevelRef = useRef<number>(level || 1);
  const prevBadgesRef = useRef<string[]>(unlockedBadges || []);
  const suppressNextRef = useRef<boolean>(false);

  useEffect(() => {
    const currentBadges = unlockedBadges || [];
    if (suppressNextRef.current) {
      suppressNextRef.current = false;
      prevLevelRef.current = level || 1;
      prevBadgesRef.current = currentBadges;
      return;
    }

    const queued: CelebrationData[] = [];

    if ((level || 1) > prevLevelRef.current) {
      queued.push({
        type: 'level_up',
        title: `تبریک! به سطح ${level} رسیدی! 👑`,
        subtitle: 'آفرین! تلاش و تمرین پیوسته‌ات باعث شد یک پله بزرگ بالا بروی!',
        icon: '🏆',
        starsEarned: 10,
      });
    }

    const newlyUnlockedIds = currentBadges.filter((id) => !prevBadgesRef.current.includes(id));
    newlyUnlockedIds.forEach((id) => {
      const badgeObj = BADGES.find((b) => b.id === id);
      if (badgeObj) {
        queued.push({
          type: 'badge',
          title: `نشان افتخار «${badgeObj.title}» باز شد!`,
          subtitle: badgeObj.encouragement || badgeObj.description,
          icon: badgeObj.icon,
          starsEarned: badgeObj.bonusStars || 3,
        });
      }
    });

    prevLevelRef.current = level || 1;
    prevBadgesRef.current = currentBadges;

    if (queued.length > 0) {
      const timer = setTimeout(() => {
        setCelebrationQueue((prev) => [...prev, ...queued]);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [level, unlockedBadges]);

  const suppressNextCelebration = useCallback(() => {
    suppressNextRef.current = true;
  }, []);

  const enqueueCelebration = useCallback((item: CelebrationData) => {
    setCelebrationQueue((prev) => [...prev, item]);
  }, []);

  const dismissCelebration = useCallback(() => {
    setCelebrationQueue((prev) => prev.slice(1));
  }, []);

  return {
    currentCelebration: celebrationQueue[0] || null,
    hasCelebration: celebrationQueue.length > 0,
    suppressNextCelebration,
    enqueueCelebration,
    dismissCelebration,
  };
}
