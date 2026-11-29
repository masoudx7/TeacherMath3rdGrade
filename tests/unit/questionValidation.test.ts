import { describe, it, expect } from 'vitest';
import {
  isValidQuizQuestion,
  normalizeQuestionText,
  generateQuestionHash,
} from '../../src/services/questionBankService';
import { CHAPTERS, SAMPLE_QUIZZES, CHAPTER_LESSONS } from '../../src/data/curriculum';

describe('questionBankService — Schema & Normalization', () => {
  it('accepts valid 4-option Persian quiz question', () => {
    expect(
      isValidQuizQuestion({
        id: 'q1',
        chapterId: 'multiplication_division',
        question: 'حاصل ۶ × ۷ کدام است؟',
        options: ['۳۵', '۴۲', '۴۸', '۴۹'],
        correctAnswerIndex: 1,
        explanation: 'شش هفت تا می‌شود ۴۲ تا.',
        hint: '۵ × ۷ = ۳۵ است؛ یک ۷ تا اضافه کن.',
      })
    ).toBe(true);
  });

  it('rejects duplicate options, out-of-range answer index, or too-short prompt', () => {
    expect(
      isValidQuizQuestion({
        question: '۲+۲؟',
        options: ['۳', '۴', '۵', '۶'],
        correctAnswerIndex: 1,
      })
    ).toBe(false);

    expect(
      isValidQuizQuestion({
        question: 'حاصل ۳ × ۴ چند می‌شود؟',
        options: ['۱۲', '۱۲', '۱۰', '۱۴'],
        correctAnswerIndex: 0,
      })
    ).toBe(false);

    expect(
      isValidQuizQuestion({
        question: 'حاصل ۳ × ۴ چند می‌شود؟',
        options: ['۱۰', '۱۱', '۱۲', '۱۳'],
        correctAnswerIndex: 4,
      })
    ).toBe(false);
  });

  it('produces identical hash for Persian/Arabic/English digits & punctuation variants', () => {
    const a = 'حاصل ۲۵ + ۱۴ چند است؟';
    const b = 'حاصل 25 + 14 چند است!';
    expect(normalizeQuestionText(a)).toBe(normalizeQuestionText(b));
    expect(generateQuestionHash(a)).toBe(generateQuestionHash(b));
  });
});

describe('Curriculum Bundle Integrity (Offline Question Bank)', () => {
  it('has all 8 chapters with non-empty unique-option questions and valid answer indices', () => {
    expect(CHAPTERS).toHaveLength(8);

    for (const ch of CHAPTERS) {
      const questions = SAMPLE_QUIZZES[ch.id] || [];
      expect(questions.length, `Chapter ${ch.id} has no sample quizzes`).toBeGreaterThan(0);

      for (const q of questions) {
        expect(isValidQuizQuestion(q), `Invalid question ${q.id} in ${ch.id}`).toBe(true);
        expect(q.explanation?.trim().length, `Missing explanation on ${q.id}`).toBeGreaterThan(3);
      }
    }
  });

  it('validates all lesson easy/medium/hard embedded questions', () => {
    for (const [chapterId, lessons] of Object.entries(CHAPTER_LESSONS)) {
      for (const lesson of lessons) {
        const allLessonQs = [
          ...lesson.easyQuestions,
          ...lesson.mediumQuestions,
          ...lesson.hardQuestions,
        ];
        for (const q of allLessonQs) {
          expect(
            isValidQuizQuestion(q),
            `Invalid lesson question ${q.id} in ${chapterId}/${lesson.id}`
          ).toBe(true);
        }
      }
    }
  });
});
