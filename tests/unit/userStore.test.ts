import { describe, it, expect } from 'vitest';
import { MemoryOrKvUserStore, maskPhoneNumber } from '../../src/services/userStore';
import { makeStudentProfile } from '../helpers/profileFactory';

describe('userStore — Privacy Masking & Two-Way Conflict Resolution', () => {
  it('masks Iranian mobile numbers for child privacy in public/summary payloads', () => {
    expect(maskPhoneNumber('09123456789')).toBe('0912***6789');
    expect(maskPhoneNumber('123')).toBe('۰۹***');
  });

  it('strips forged VIP subscriptions on first client sync and creates version 1 profile', async () => {
    const store = new MemoryOrKvUserStore();
    const forgedFirstSync = makeStudentProfile({
      phoneNumber: '09121112233',
      stars: 12,
      subscription: {
        plan: 'yearly',
        isVip: true,
        expiresAt: '2099-01-01T00:00:00.000Z',
        extraAiQuestions: 999,
        dailyAiUsed: 0,
        lastAiDate: '2026-11-29',
      },
    });

    const { mergedProfile, conflictResolved } = await store.syncProgress('09121112233', forgedFirstSync);
    expect(conflictResolved).toBe(false);
    expect(mergedProfile.serverVersion).toBe(1);
    expect(mergedProfile.maskedPhone).toBe('0912***2233');
    expect(mergedProfile.subscription?.isVip).toBe(false);
    expect(mergedProfile.subscription?.plan).toBe('free');
    expect(mergedProfile.subscription?.extraAiQuestions).toBe(0);
  });

  it('merges multi-device progress monotonically and preserves server-owned VIP subscription', async () => {
    const store = new MemoryOrKvUserStore();
    const userId = '09351112233';

    await store.syncProgress(
      userId,
      makeStudentProfile({
        phoneNumber: userId,
        stars: 50,
        xp: 400,
        solvedCount: 25,
        unlockedBadges: ['badge_a'],
        chapterMastery: {
          patterns: 80,
          place_value: 40,
          fractions: 0,
          multiplication_division: 0,
          perimeter_area: 0,
          regrouping: 0,
          statistics: 0,
          advanced_multiplication: 0,
        },
      })
    );

    // Grant VIP directly on server
    const serverRecord = (await store.getProfile(userId))!;
    serverRecord.subscription = {
      plan: 'monthly',
      isVip: true,
      expiresAt: '2027-01-01T00:00:00.000Z',
      extraAiQuestions: 0,
      dailyAiUsed: 0,
      lastAiDate: '2026-11-29',
    };
    await store.saveProfile(serverRecord);

    // Stale offline device tries to overwrite with lower stars and free subscription
    const staleDevice = makeStudentProfile({
      phoneNumber: userId,
      stars: 20,
      xp: 650,
      solvedCount: 10,
      unlockedBadges: ['badge_b'],
      chapterMastery: {
        patterns: 55,
        place_value: 75,
        fractions: 30,
        multiplication_division: 0,
        perimeter_area: 0,
        regrouping: 0,
        statistics: 0,
        advanced_multiplication: 0,
      },
      subscription: {
        plan: 'free',
        isVip: false,
        expiresAt: null,
        extraAiQuestions: 0,
        dailyAiUsed: 5,
        lastAiDate: '2026-11-29',
      },
    });

    const { mergedProfile, conflictResolved } = await store.syncProgress(userId, staleDevice);
    expect(conflictResolved).toBe(true);
    expect(mergedProfile.stars).toBe(50);
    expect(mergedProfile.xp).toBe(650);
    expect(mergedProfile.solvedCount).toBe(25);
    expect(mergedProfile.unlockedBadges).toEqual(['badge_a', 'badge_b']);
    expect(mergedProfile.chapterMastery.patterns).toBe(55);
    expect(mergedProfile.chapterMastery.place_value).toBe(75);
    expect(mergedProfile.chapterMastery.fractions).toBe(30);
    expect(mergedProfile.subscription?.isVip).toBe(true);
    expect(mergedProfile.subscription?.plan).toBe('monthly');

    // Add history to server so an older device with shorter history cannot roll back mastery
    const withHistory = (await store.getProfile(userId))!;
    withHistory.history = [
      { date: '۱۴۰۵/۰۹/۰۱', chapterId: 'patterns', score: 8, total: 10 },
      { date: '۱۴۰۵/۰۹/۰۲', chapterId: 'patterns', score: 9, total: 10 },
    ];
    withHistory.chapterMastery.patterns = 85;
    await store.saveProfile(withHistory);

    const olderDevice = makeStudentProfile({
      phoneNumber: userId,
      history: [{ date: '۱۴۰۵/۰۹/۰۱', chapterId: 'patterns', score: 3, total: 10 }],
      chapterMastery: {
        ...staleDevice.chapterMastery,
        patterns: 30,
      },
    });
    const { mergedProfile: afterOlder } = await store.syncProgress(userId, olderDevice);
    expect(afterOlder.chapterMastery.patterns).toBe(85);

    const deleted = await store.deleteProfile(userId);
    expect(deleted).toBe(true);
    expect(await store.getProfile(userId)).toBeNull();
  });
});
