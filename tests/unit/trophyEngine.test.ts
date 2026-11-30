import { describe, it, expect } from 'vitest';
import {
  getTrophyProgress,
  isTrophyConditionMet,
  evaluateTrophies,
} from '../../src/utils/trophyEngine';
import { TROPHIES, Trophy } from '../../src/data/playstationTrophies';
import { makeStudentProfile } from '../helpers/profileFactory';

describe('trophyEngine — Progress & Badge Unlocking', () => {
  it('computes clamped progress percentages across solved, stars, streak, level, and chapter mastery', () => {
    const profile = makeStudentProfile({
      solvedCount: 15,
      stars: 200,
      streakDays: 3,
      level: 4,
      chapterMastery: {
        patterns: 90,
        place_value: 85,
        fractions: 40,
        multiplication_division: 0,
        perimeter_area: 0,
        regrouping: 0,
        statistics: 0,
        advanced_multiplication: 0,
      },
    });

    const solvedTrophy: Trophy = {
      id: 't_solved',
      title: 'تمرین‌کار',
      description: '',
      tier: 'bronze',
      rarity: 'common',
      category: 'practice',
      bonusStars: 5,
      howToEarn: '',
      encouragement: '',
      percentUnlock: 50,
      icon: '⭐',
      condition: { type: 'solved', threshold: 10 },
    };
    const solvedProg = getTrophyProgress(solvedTrophy, profile);
    expect(solvedProg.percent).toBe(100);
    expect(isTrophyConditionMet(solvedTrophy, profile)).toBe(true);

    const chapterTrophy: Trophy = {
      ...solvedTrophy,
      id: 't_chapter',
      condition: { type: 'chapter_mastery', chapterId: 'fractions', threshold: 80 },
    };
    const chapterProg = getTrophyProgress(chapterTrophy, profile);
    expect(chapterProg.current).toBe(40);
    expect(chapterProg.target).toBe(80);
    expect(chapterProg.percent).toBe(50);
    expect(isTrophyConditionMet(chapterTrophy, profile)).toBe(false);
  });

  it('handles both single-chapter decimal mastery thresholds and multi-chapter mastery counts', () => {
    const profile = makeStudentProfile({
      chapterMastery: {
        patterns: 92,
        place_value: 85,
        fractions: 81,
        multiplication_division: 50,
        perimeter_area: 0,
        regrouping: 0,
        statistics: 0,
        advanced_multiplication: 0,
      },
    });

    const singleMastery: Trophy = {
      ...TROPHIES[0],
      id: 'm_single',
      condition: { type: 'mastery', threshold: 0.8 },
    };
    expect(getTrophyProgress(singleMastery, profile).target).toBe(80);
    expect(getTrophyProgress(singleMastery, profile).current).toBe(92);
    expect(isTrophyConditionMet(singleMastery, profile)).toBe(true);

    const multiMastery: Trophy = {
      ...TROPHIES[0],
      id: 'm_multi',
      condition: { type: 'mastery', threshold: 4, minMasteryPercent: 80 },
    };
    const prog = getTrophyProgress(multiMastery, profile);
    expect(prog.current).toBe(3);
    expect(prog.target).toBe(4);
    expect(prog.percent).toBe(75);
  });

  it('unlocks only newly earned trophies and skips badges already present in unlockedBadges', () => {
    const initial = makeStudentProfile({
      solvedCount: 5,
      stars: 30,
      streakDays: 2,
      unlockedBadges: [],
    });

    const firstUnlock = evaluateTrophies(initial);
    expect(firstUnlock.length).toBeGreaterThan(0);

    const secondPass = evaluateTrophies({
      ...initial,
      unlockedBadges: firstUnlock,
    });
    expect(secondPass).toEqual([]);
  });
});
