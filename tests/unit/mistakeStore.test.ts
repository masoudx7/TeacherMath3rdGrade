import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  saveMistake,
  getMistakes,
  resolveMistake,
  deleteMistakesForUser,
} from '../../src/utils/mistakeStore';
import { addMistakeInstant } from '../../src/utils/mistakeTracker';

describe('mistakeStore — Persistence & Resolution', () => {
  const userId = 'student_09120001122';

  beforeEach(async () => {
    await deleteMistakesForUser(userId);
    delete (globalThis as any).localStorage;
  });

  afterEach(async () => {
    await deleteMistakesForUser(userId);
    delete (globalThis as any).localStorage;
  });

  it('saves, reads, resolves, and deletes mistakes in-memory when KV/localStorage are absent', async () => {
    const saved = await saveMistake(userId, {
      userId,
      question: '۷ × ۸ چند می‌شود؟',
      userAnswer: '۵۴',
      correctAnswer: '۵۶',
    });

    expect(saved.id).toBeTruthy();
    expect(saved.resolved).toBe(false);

    const list = await getMistakes(userId);
    expect(list).toHaveLength(1);
    expect(list[0].question).toBe('۷ × ۸ چند می‌شود؟');

    const resolvedCount = await resolveMistake(userId, saved.id);
    expect(resolvedCount).toBe(1);

    const afterResolve = await getMistakes(userId);
    expect(afterResolve[0].resolved).toBe(true);

    await deleteMistakesForUser(userId);
    expect(await getMistakes(userId)).toHaveLength(0);
  });

  it('caps stored mistakes at 50 entries with newest items first', async () => {
    for (let i = 1; i <= 55; i++) {
      await saveMistake(userId, {
        userId,
        question: `سوال شماره ${i}`,
        userAnswer: '۱',
        correctAnswer: '۲',
      });
    }

    const list = await getMistakes(userId);
    expect(list).toHaveLength(50);
    expect(list[0].question).toBe('سوال شماره ۵۵'.replace('۵۵', '55'));
  });
});

describe('mistakeTracker — Instant Client Recording', () => {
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

  it('deduplicates repeated mistakes by question text and increments attempts counter', () => {
    addMistakeInstant('multiplication_division', '۶ × ۷ = ؟', '۴۰', '۴۲');
    addMistakeInstant('multiplication_division', '۶ × ۷ = ؟', '۴۸', '۴۲');

    const raw = storage.get('math_tutor_user_mistakes_v1:guest');
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].wrongAnswer).toBe('۴۸');
    expect(parsed[0].attempts).toBe(2);
    expect(parsed[0].resolved).toBe(false);
    expect(dispatchMock).toHaveBeenCalledTimes(2);
  });
});
