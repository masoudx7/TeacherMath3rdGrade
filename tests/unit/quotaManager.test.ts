import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  FREE_DAILY_AI_LIMIT,
  isUserVip,
  canAccessChapter,
  checkAiQuota,
  consumeAiQuota,
  activatePlan,
  getTodayDateString,
} from '../../src/utils/subscriptionManager';
import { StudentProfile } from '../../src/types';

function makeProfile(overrides: Partial<StudentProfile> = {}): StudentProfile {
  return {
    name: 'سارا',
    avatar: 'owl',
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
    ...overrides,
  };
}

describe('subscriptionManager — Quota & Entitlements', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-29T10:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('unlocks chapters 1–2 for free users and locks chapters 3–8 unless VIP', () => {
    const freeUser = makeProfile();
    expect(canAccessChapter(freeUser, 1)).toBe(true);
    expect(canAccessChapter(freeUser, 2)).toBe(true);
    expect(canAccessChapter(freeUser, 3)).toBe(false);
    expect(canAccessChapter(freeUser, 8)).toBe(false);

    const vipUser = activatePlan(freeUser, 'monthly');
    expect(canAccessChapter(vipUser, 3)).toBe(true);
    expect(canAccessChapter(vipUser, 8)).toBe(true);
  });

  it('consumes 7 free daily questions first, then falls back to ai_pack_50', () => {
    let profile = activatePlan(makeProfile(), 'ai_pack_50');
    expect(profile.subscription?.extraAiQuestions).toBe(50);
    expect(isUserVip(profile)).toBe(false);

    for (let i = 0; i < FREE_DAILY_AI_LIMIT; i++) {
      profile = consumeAiQuota(profile);
    }

    let status = checkAiQuota(profile);
    expect(status.remainingDaily).toBe(0);
    expect(status.extraQuestions).toBe(50);
    expect(status.allowed).toBe(true);

    profile = consumeAiQuota(profile);
    status = checkAiQuota(profile);
    expect(status.extraQuestions).toBe(49);
    expect(status.dailyUsed).toBe(FREE_DAILY_AI_LIMIT);
  });

  it('resets dailyAiUsed on a new calendar date while preserving extraAiQuestions', () => {
    let profile = activatePlan(makeProfile(), 'ai_pack_50');
    for (let i = 0; i < FREE_DAILY_AI_LIMIT + 2; i++) {
      profile = consumeAiQuota(profile);
    }
    expect(profile.subscription?.extraAiQuestions).toBe(48);

    vi.setSystemTime(new Date('2026-11-30T10:00:00.000Z'));
    const nextDayStatus = checkAiQuota(profile);
    expect(nextDayStatus.remainingDaily).toBe(FREE_DAILY_AI_LIMIT);
    expect(nextDayStatus.extraQuestions).toBe(48);
    expect(nextDayStatus.totalAvailable).toBe(FREE_DAILY_AI_LIMIT + 48);
  });

  it('treats expired VIP subscriptions as non-VIP and stacks renewals from current expiresAt', () => {
    let profile = activatePlan(makeProfile(), 'monthly');
    expect(isUserVip(profile)).toBe(true);

    profile = activatePlan(profile, 'quarterly');
    const daysOut =
      (new Date(profile.subscription!.expiresAt!).getTime() - Date.now()) /
      (1000 * 60 * 60 * 24);
    expect(Math.round(daysOut)).toBe(120);

    vi.setSystemTime(new Date(Date.now() + 121 * 24 * 60 * 60 * 1000));
    expect(isUserVip(profile)).toBe(false);
    expect(canAccessChapter(profile, 4)).toBe(false);
  });

  it('keeps daily quota unaffected when user is active VIP', () => {
    const vip = activatePlan(makeProfile(), 'yearly');
    const afterConsume = consumeAiQuota(vip);
    expect(afterConsume.subscription?.dailyAiUsed).toBe(0);
    expect(checkAiQuota(afterConsume).allowed).toBe(true);
    expect(getTodayDateString()).toBe('2026-11-29');
  });
});
