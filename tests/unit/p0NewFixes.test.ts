import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  MISTAKES_STORAGE_KEY,
  getMistakesStorageKey,
  addMistakeInstant,
  loadMistakesForUser,
  mergeMistakeRecords,
} from '../../src/utils/mistakeTracker';
import { analyzeChapterProgress } from '../../src/utils/parentReportAnalysis';
import { getPersistenceStatus } from '../../src/services/localPersistence';

describe('New P0 Fixes — MistakeNotebook Isolation & Sync', () => {
  const storage = new Map<string, string>();
  const dispatchMock = vi.fn();

  beforeEach(() => {
    storage.clear();
    dispatchMock.mockReset();
    (globalThis as any).localStorage = {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
      removeItem: (k: string) => storage.delete(k),
      key: (i: number) => Array.from(storage.keys())[i] ?? null,
      get length() {
        return storage.size;
      },
    };
    (globalThis as any).window = {
      dispatchEvent: dispatchMock,
    };
  });

  afterEach(() => {
    delete (globalThis as any).localStorage;
    delete (globalThis as any).window;
  });

  it('isolates mistakes strictly per student phone on a shared browser', () => {
    addMistakeInstant('fractions', 'یک دوم + یک دوم؟', '۱/۴', '۱', 'مخرج مشترک است.', '09121111111');
    addMistakeInstant('patterns', '۲، ۴، ۶، ؟', '۷', '۸', 'دوتا دوتا اضافه می‌شود.', '09122222222');

    const childA = loadMistakesForUser('09121111111');
    const childB = loadMistakesForUser('09122222222');
    const guest = loadMistakesForUser('guest_student');

    expect(childA).toHaveLength(1);
    expect(childA[0].chapterId).toBe('fractions');
    expect(childB).toHaveLength(1);
    expect(childB[0].chapterId).toBe('patterns');
    expect(guest).toHaveLength(0);
    expect(getMistakesStorageKey('09121111111')).not.toBe(getMistakesStorageKey('09122222222'));
  });

  it('migrates legacy unscoped mistakes strictly into guest bucket without leaking to signed-in users', () => {
    storage.set(
      MISTAKES_STORAGE_KEY,
      JSON.stringify([
        {
          id: 'legacy_1',
          chapterId: 'place_value',
          question: '۱۰۰۰ چند تا صدتایی است؟',
          wrongAnswer: '۱۰۰',
          correctAnswer: '۱۰',
          explanation: 'هر هزار یک ده صدتایی است.',
          timestamp: 1000,
          resolved: false,
          attempts: 1,
          retryCount: 0,
        },
      ])
    );

    const signedIn = loadMistakesForUser('09129998877');
    expect(signedIn).toHaveLength(0);
    // Legacy key should still be safely migrated only when guest bucket loads
    const guest = loadMistakesForUser('guest_student');
    expect(guest).toHaveLength(1);
    expect(guest[0].id).toBe('legacy_1');
    expect(storage.has(MISTAKES_STORAGE_KEY)).toBe(false);
  });

  it('bidirectionally merges resolved status between local and server records', () => {
    const local = [
      {
        id: 'local_1',
        chapterId: 'patterns' as const,
        question: '۵، ۱۰، ۱۵، ؟',
        wrongAnswer: '۱۸',
        correctAnswer: '۲۰',
        explanation: 'پنج‌تا پنج‌تا',
        timestamp: 2000,
        resolved: false,
        attempts: 1,
        retryCount: 0,
      },
      {
        id: 'local_2',
        chapterId: 'fractions' as const,
        question: 'کدام کسر بزرگ‌تر است: ۱/۲ یا ۱/۴؟',
        wrongAnswer: '۱/۴',
        correctAnswer: '۱/۲',
        explanation: 'مخرج کوچک‌تر مقدار بزرگ‌تر می‌دهد',
        timestamp: 5000,
        resolved: true,
        attempts: 1,
        retryCount: 1,
      },
    ];

    const remote = [
      {
        id: 'srv_1',
        question: '۵، ۱۰، ۱۵، ؟',
        userAnswer: '۱۸',
        correctAnswer: '۲۰',
        timestamp: 3000,
        resolved: true,
      },
      {
        id: 'srv_2',
        question: 'کدام کسر بزرگ‌تر است: ۱/۲ یا ۱/۴؟',
        userAnswer: '۱/۴',
        correctAnswer: '۱/۲',
        timestamp: 4000,
        resolved: false,
      },
    ];

    const { merged, idsToResolveOnServer, changed } = mergeMistakeRecords(local, remote);
    expect(changed).toBe(true);

    const q1 = merged.find((m) => m.question === '۵، ۱۰، ۱۵، ؟');
    const q2 = merged.find((m) => m.question === 'کدام کسر بزرگ‌تر است: ۱/۲ یا ۱/۴؟');

    expect(q1?.id).toBe('srv_1');
    expect(q1?.resolved).toBe(true);
    expect(q2?.id).toBe('srv_2');
    expect(q2?.resolved).toBe(true);
    expect(idsToResolveOnServer).toEqual(['srv_2']);
  });
});

describe('New P0 Fixes — ParentReport Progress Analysis', () => {
  it('separates unstarted chapters from weak chapters and averages only attempted chapters', () => {
    const analysis = analyzeChapterProgress(
      {
        patterns: 80,
        place_value: 30,
        fractions: 0,
        multiplication_division: 0,
        perimeter_area: 0,
        regrouping: 0,
        statistics: 0,
        advanced_multiplication: 0,
      },
      [
        { date: '۱۴۰۵/۰۷/۱۰', chapterId: 'patterns', score: 4, total: 5 },
        { date: '۱۴۰۵/۰۷/۱۲', chapterId: 'place_value', score: 1, total: 3 },
      ]
    );

    expect(analysis.attemptedChaptersCount).toBe(2);
    expect(analysis.averageAttemptedMastery).toBe(55);
    expect(analysis.strongChapters).toHaveLength(1);
    expect(analysis.weakChapters).toHaveLength(1);
    expect(analysis.notStartedChapters).toHaveLength(6);
    expect(analysis.chapterStates.fractions.status).toBe('not_started');
    expect(analysis.chapterStates.place_value.status).toBe('weak');
    expect(analysis.chapterStates.patterns.status).toBe('strong');
  });

  it('marks a chapter with 0% mastery as weak if the student actually attempted it', () => {
    const analysis = analyzeChapterProgress(
      { patterns: 0 },
      [{ date: '۱۴۰۵/۰۷/۱۰', chapterId: 'patterns', score: 0, total: 5 }]
    );

    expect(analysis.attemptedChaptersCount).toBe(1);
    expect(analysis.weakChapters).toHaveLength(1);
    expect(analysis.notStartedChapters).toHaveLength(7);
  });
});

describe('New P0 Fixes — Persistence Durability Status', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('reports durable kv mode when KV credentials are present', () => {
    process.env.KV_REST_API_URL = 'https://example-kv.upstash.io';
    process.env.KV_REST_API_TOKEN = 'test-token';

    const status = getPersistenceStatus();
    expect(status.mode).toBe('kv');
    expect(status.durableInProduction).toBe(true);
    expect(status.warning).toBeNull();
  });

  it('warns in production when KV is not configured', () => {
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
    process.env.NODE_ENV = 'production';
    process.env.VERCEL = '1';

    const status = getPersistenceStatus();
    expect(status.mode).toBe('ephemeral_memory');
    expect(status.durableInProduction).toBe(false);
    expect(status.warning).toBeTruthy();
  });
});
