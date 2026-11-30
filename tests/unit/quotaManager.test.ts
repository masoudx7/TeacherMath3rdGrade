import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  FREE_DAILY_AI_LIMIT,
  isUserVip,
  getRemainingSubscriptionDays,
  canAccessChapter,
  checkAiQuota,
  consumeAiQuota,
  activatePlan,
  getTodayDateString,
  formatToman,
} from '../../src/utils/subscriptionManager';
import { makeStudentProfile } from '../helpers/profileFactory';

describe('subscriptionManager — Quota & Entitlements', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-29T10:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('safely handles null/undefined profiles and unlocks chapters 1–2 only', () => {
    expect(isUserVip(null)).toBe(false);
    expect(getRemainingSubscriptionDays(null)).toBeNull();
    expect(canAccessChapter(null, 1)).toBe(true);
    expect(canAccessChapter(undefined, 2)).toBe(true);
    expect(canAccessChapter(null, 3)).toBe(false);

    const quota = checkAiQuota(null);
    expect(quota.allowed).toBe(true);
    expect(quota.remainingDaily).toBe(FREE_DAILY_AI_LIMIT);
    expect(quota.isVip).toBe(false);
  });

  it('unlocks chapters 1–2 for free users and locks chapters 3–8 unless VIP', () => {
    const freeUser = makeStudentProfile();
    expect(canAccessChapter(freeUser, 1)).toBe(true);
    expect(canAccessChapter(freeUser, 2)).toBe(true);
    expect(canAccessChapter(freeUser, 3)).toBe(false);
    expect(canAccessChapter(freeUser, 8)).toBe(false);

    const vipUser = activatePlan(freeUser, 'monthly');
    expect(canAccessChapter(vipUser, 3)).toBe(true);
    expect(canAccessChapter(vipUser, 8)).toBe(true);
  });

  it('blocks requests once both 7 free daily questions and extra pack are exhausted', () => {
    let profile = makeStudentProfile();
    for (let i = 0; i < FREE_DAILY_AI_LIMIT; i++) {
      profile = consumeAiQuota(profile);
    }

    const exhausted = checkAiQuota(profile);
    expect(exhausted.remainingDaily).toBe(0);
    expect(exhausted.extraQuestions).toBe(0);
    expect(exhausted.totalAvailable).toBe(0);
    expect(exhausted.allowed).toBe(false);

    // Further consumption must not drop counters negative
    const afterExtraConsume = consumeAiQuota(profile);
    expect(afterExtraConsume.subscription?.dailyAiUsed).toBe(FREE_DAILY_AI_LIMIT);
    expect(afterExtraConsume.subscription?.extraAiQuestions).toBe(0);
  });

  it('consumes 7 free daily questions first, then falls back to ai_pack_50', () => {
    let profile = activatePlan(makeStudentProfile(), 'ai_pack_50');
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
    let profile = activatePlan(makeStudentProfile(), 'ai_pack_50');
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
    let profile = activatePlan(makeStudentProfile(), 'monthly');
    expect(isUserVip(profile)).toBe(true);
    expect(getRemainingSubscriptionDays(profile)).toBe(30);

    profile = activatePlan(profile, 'quarterly');
    expect(getRemainingSubscriptionDays(profile)).toBe(120);

    vi.setSystemTime(new Date(Date.now() + 121 * 24 * 60 * 60 * 1000));
    expect(isUserVip(profile)).toBe(false);
    expect(getRemainingSubscriptionDays(profile)).toBeNull();
    expect(canAccessChapter(profile, 4)).toBe(false);
  });

  it('preserves VIP status when purchasing extra ai_pack_50 and bypasses daily quota deduction', () => {
    let vip = activatePlan(makeStudentProfile(), 'yearly');
    vip = activatePlan(vip, 'ai_pack_50');

    expect(isUserVip(vip)).toBe(true);
    expect(vip.subscription?.extraAiQuestions).toBe(50);

    const afterConsume = consumeAiQuota(vip);
    expect(afterConsume.subscription?.dailyAiUsed).toBe(0);
    expect(afterConsume.subscription?.extraAiQuestions).toBe(50);
    expect(checkAiQuota(afterConsume).allowed).toBe(true);
    expect(getTodayDateString()).toBe('2026-11-29');
  });

  it('formats Toman prices cleanly with Persian numerals', () => {
    expect(formatToman(190000)).toContain('تومان');
    expect(formatToman(190000)).toContain('۱۹۰');
  });
});
