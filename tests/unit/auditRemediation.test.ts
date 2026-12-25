import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import {
  getTehranDateKey,
  getTehranYesterdayDateKey,
  getTehranMonthKey,
  getTehranWeekKey,
} from '../../src/utils/tehranDate';
import {
  toPublicBoardId,
  isAllowedCorsOrigin,
} from '../../src/server/authMiddleware';
import { MemoryOrKvUserStore } from '../../src/services/userStore';
import {
  buildUpdatedLeaderboardEntry,
  normalizeLeaderboardEntryForDisplay,
} from '../../src/server/routes/userRouter';
import { computeChapter5SubTopicBreakdown } from '../../src/utils/parentReportAnalysis';
import { splitMathSegments } from '../../src/components/MathText';
import { CHAPTER_LESSONS, SAMPLE_QUIZZES } from '../../src/data/curriculum';
import { canAccessChapter } from '../../src/utils/subscriptionManager';
import { makeStudentProfile } from '../helpers/profileFactory';

describe('Audit Remediation — Engineering & Pedagogy Verification', () => {
  it('computes Asia/Tehran date keys accurately across UTC midnight boundaries', () => {
    // 2026-06-15T21:00:00Z is 00:30 on 2026-06-16 in Asia/Tehran (+03:30)
    const afterTehranMidnight = new Date('2026-06-15T21:00:00.000Z');
    expect(getTehranDateKey(afterTehranMidnight)).toBe('2026-06-16');
    expect(getTehranYesterdayDateKey(afterTehranMidnight)).toBe('2026-06-15');
    expect(getTehranMonthKey(afterTehranMidnight)).toBe('2026-06');
    expect(getTehranWeekKey(afterTehranMidnight)).toMatch(/^2026-W\d{2}$/);
  });

  it('derives HMAC public board IDs rather than unsalted SHA-256 and enforces strict CORS origins', () => {
    const phone = '09123456789';
    const boardId = toPublicBoardId(phone);
    const rawSha256Prefix = 'stu_' + crypto.createHash('sha256').update(phone).digest('hex').slice(0, 12);
    expect(boardId).toMatch(/^stu_[a-f0-9]{12}$/);
    expect(boardId).not.toBe(rawSha256Prefix);
    expect(toPublicBoardId(phone)).toBe(boardId);

    expect(isAllowedCorsOrigin('http://localhost:3000')).toBe(true);
    expect(isAllowedCorsOrigin('capacitor://localhost')).toBe(true);
    expect(isAllowedCorsOrigin('https://evil-attacker.example.com')).toBe(false);
  });

  it('caps cheated progress deltas per sync, derives minimum level from XP, and merges histories monotonically', async () => {
    const store = new MemoryOrKvUserStore();
    const userId = '09129998877';

    await store.syncProgress(
      userId,
      makeStudentProfile({
        phoneNumber: userId,
        stars: 20,
        xp: 200,
        level: 3,
        solvedCount: 10,
        history: [
          { date: '۱۴۰۵/۰۸/۰۱', chapterId: 'patterns', score: 8, total: 10 },
        ],
      })
    );

    // Attempt tampered sync: +10,000 stars, level downgraded to 1 while xp rises
    const { mergedProfile } = await store.syncProgress(
      userId,
      makeStudentProfile({
        phoneNumber: userId,
        stars: 10020,
        xp: 9000,
        level: 1,
        solvedCount: 5000,
        history: [
          { date: '۱۴۰۵/۰۸/۰۲', chapterId: 'perimeter_area', score: 4, total: 5, subTopic: 'perimeter' },
        ],
        subTopicMastery: {
          perimeter: { correct: 4, total: 5 },
        },
      })
    );

    // Stars capped at +250 per sync (20 -> 270)
    expect(mergedProfile.stars).toBe(270);
    // XP capped at +2500 per sync (200 -> 2700), so level floor is 28
    expect(mergedProfile.xp).toBe(2700);
    expect(mergedProfile.level).toBe(28);
    expect(mergedProfile.solvedCount).toBeLessThanOrEqual(210);
    // History union preserves both entries
    expect(mergedProfile.history).toHaveLength(2);
    expect(mergedProfile.subTopicMastery?.perimeter).toEqual({ correct: 4, total: 5 });
    expect((mergedProfile as any).hashedPhone).toBeUndefined();
    expect(mergedProfile.maskedPhone).toBe('0912***8877');
  });

  it('resets stale weeklyStars and monthlyStars on period rollover in leaderboard helpers', () => {
    const updated = buildUpdatedLeaderboardEntry(
      {
        id: 'stu_abc',
        name: 'سارا',
        avatar: 'owl',
        stars: 100,
        weeklyStars: 40,
        monthlyStars: 80,
        yearlyStars: 100,
        weekKey: '2026-W01',
        monthKey: '2026-01',
        level: 2,
        solvedCount: 15,
        unlockedBadges: [],
        chapterMastery: {},
        lastActive: '2026-01-05T10:00:00.000Z',
      },
      { name: 'سارا', avatar: 'owl', stars: 125, level: 3, solvedCount: 20 },
      'stu_abc',
      '2026-W20',
      '2026-05'
    );

    // Because both weekKey and monthKey changed, old weekly/monthly counts reset and only +25 delta counts
    expect(updated.stars).toBe(125);
    expect(updated.weeklyStars).toBe(25);
    expect(updated.monthlyStars).toBe(25);

    const displayedNextMonth = normalizeLeaderboardEntryForDisplay(updated, '2026-W21', '2026-06');
    expect(displayedNextMonth.weeklyStars).toBe(0);
    expect(displayedNextMonth.monthlyStars).toBe(0);
    expect(displayedNextMonth.stars).toBe(125);
  });

  it('meets Grade 3 math textbook completeness, sub-topic tagging, and ambiguity fixes', () => {
    // B1: st_h1 probability question unambiguous
    const stH1 = SAMPLE_QUIZZES.statistics.find((q) => q.id === 'st_h1');
    expect(stH1).toBeDefined();
    expect(stH1?.options).toContain('۲/۱۰');
    expect(stH1?.options).not.toContain('۲/۵');

    // B2: Missing lessons added cleanly
    expect(CHAPTER_LESSONS.fractions.map((l) => l.id)).toEqual(['frc_l1', 'frc_l2', 'frc_l3', 'frc_l4']);
    expect(CHAPTER_LESSONS.statistics.map((l) => [l.id, l.lessonNumber])).toEqual([
      ['sta_l1', 1],
      ['sta_l3', 2],
      ['sta_l2', 3],
    ]);
    const staL2 = CHAPTER_LESSONS.statistics.find((l) => l.id === 'sta_l2')!;
    for (const term of ['حتمی', 'به احتمال زیاد', 'شانس برابر', 'ممکن', 'به احتمال کم', 'غیرممکن']) {
      expect(staL2.shortSummary + staL2.explanationText + staL2.visualExplanation.description).toContain(term);
    }
    expect(CHAPTER_LESSONS.advanced_multiplication.map((l) => l.id)).toContain('amul_l3');

    // B3 & B5: No premature × in fractions/perimeter units & no "فرمول استاندارد" claim
    const frH5 = SAMPLE_QUIZZES.fractions.find((q) => q.id === 'fr_h5')!;
    expect(frH5.explanation).not.toContain('×');
    const paH4 = SAMPLE_QUIZZES.perimeter_area.find((q) => q.id === 'pa_h4')!;
    expect(paH4.explanation).not.toContain('×');
    const paM1 = SAMPLE_QUIZZES.perimeter_area.find((q) => q.id === 'pa_m1')!;
    expect(paM1.question).not.toContain('فرمول استاندارد');
    const mdH1 = SAMPLE_QUIZZES.multiplication_division.find((q) => q.id === 'md_h1')!;
    expect(mdH1.question).toContain('۹ × ۱ تا ۹ × ۱۰');

    // B6: Every Chapter 5 quiz question carries a subTopic tag and breakdown helper works
    for (const q of SAMPLE_QUIZZES.perimeter_area) {
      expect(q.subTopic).toBeDefined();
    }
    const breakdown = computeChapter5SubTopicBreakdown(
      {
        perimeter: { correct: 3, total: 4 },
        area: { correct: 5, total: 5 },
      },
      undefined
    );
    expect(breakdown.find((b) => b.id === 'perimeter')?.percent).toBe(75);
    expect(breakdown.find((b) => b.id === 'area')?.percent).toBe(100);
    expect(breakdown.find((b) => b.id === 'geometry_angles_symmetry')?.attempted).toBe(false);

    // Chapter access helper still restricts free users on Ch3..8
    const freeUser = makeStudentProfile({ phoneNumber: '09120001111' });
    expect(canAccessChapter(freeUser, 2)).toBe(true);
    expect(canAccessChapter(freeUser, 3)).toBe(false);
  });

  it('isolates inline RTL math equations and fractions without corrupting plain Persian separators', () => {
    const eqSegs = splitMathSegments('حاصل ۲□۴۵ + ۱۳۲۸ = ۳۸۷۳ کدام است؟');
    expect(eqSegs.some((s) => s.type === 'math' && s.value === '۲□۴۵ + ۱۳۲۸ = ۳۸۷۳')).toBe(true);

    const fracSegs = splitMathSegments('کسر مساوی: ۲/۵ = ؟/۱۰');
    expect(fracSegs.some((s) => s.type === 'math' && s.value === '۲/۵ = ؟/۱۰')).toBe(true);

    const blankMultSegs = splitMathSegments('جای خالی را پر کن: □ × ۸ = ۷۲');
    expect(blankMultSegs.some((s) => s.type === 'math' && s.value === '□ × ۸ = ۷۲')).toBe(true);

    const nonMathSegs = splitMathSegments('سطح داخل - دور تا دور');
    expect(nonMathSegs.every((s) => s.type === 'text')).toBe(true);
  });
});
