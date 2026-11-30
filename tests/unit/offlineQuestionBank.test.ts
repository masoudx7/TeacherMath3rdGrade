import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  getOfflineQuestions,
  getOfflineBankStats,
  removeOfflineQuestion,
  OFFLINE_BANK_MAX_QUESTIONS,
} from '../../src/utils/offlineQuestionBank';
import { SAMPLE_QUIZZES } from '../../src/data/curriculum';

describe('offlineQuestionBank — Offline Curriculum Fallback & Filtering', () => {
  const storage = new Map<string, string>();
  const dispatchMock = vi.fn();

  beforeEach(() => {
    storage.clear();
    dispatchMock.mockReset();
    (globalThis as any).localStorage = {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
      removeItem: (k: string) => storage.delete(k),
    };
    (globalThis as any).window = {
      dispatchEvent: dispatchMock,
    };
  });

  afterEach(() => {
    delete (globalThis as any).localStorage;
    delete (globalThis as any).window;
  });

  it('loads curriculum fallback questions when IndexedDB is unavailable in Node/offline mode', async () => {
    const all = await getOfflineQuestions();
    expect(all.length).toBeGreaterThan(30);

    const patternsEasy = await getOfflineQuestions('patterns', 'easy');
    expect(patternsEasy.length).toBeGreaterThan(0);
    expect(patternsEasy.every((q) => q.chapterId === 'patterns' && q.difficulty === 'easy')).toBe(true);
  });

  it('excludes flagged questions permanently via localStorage and notifies listeners', async () => {
    const targetQuestion = SAMPLE_QUIZZES.fractions[0];
    expect(targetQuestion).toBeTruthy();

    await removeOfflineQuestion(targetQuestion.id);
    expect(dispatchMock).toHaveBeenCalledTimes(1);

    const fractionsAfter = await getOfflineQuestions('fractions');
    expect(fractionsAfter.some((q) => q.id === targetQuestion.id)).toBe(false);
  });

  it('reports accurate per-chapter totals and max capacity constant', async () => {
    const stats = await getOfflineBankStats();
    expect(stats.maxQuestions).toBe(OFFLINE_BANK_MAX_QUESTIONS);
    expect(stats.total).toBeGreaterThan(30);
    expect(Object.keys(stats.byChapter).length).toBe(8);
  });
});
