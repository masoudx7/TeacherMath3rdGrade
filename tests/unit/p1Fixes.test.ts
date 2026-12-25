import { describe, it, expect } from 'vitest';
import { isRetryAnswerCorrect, normalizeMistakeAnswer } from '../../src/utils/mistakeAnswerMatch';
import { placeValueLessons } from '../../src/data/curriculum/lessons/placeValue';
import { multiplicationDivisionLessons } from '../../src/data/curriculum/lessons/multiplicationDivision';
import { perimeterAreaLessons } from '../../src/data/curriculum/lessons/perimeterArea';

describe('P1: mistakeAnswerMatch', () => {
  it('normalizes Persian/Arabic digits, separators, and trailing units', () => {
    expect(normalizeMistakeAnswer('۸۵٬۰۰۰ تومان')).toBe('85000');
    expect(normalizeMistakeAnswer('٢٤ سانتی‌متر')).toBe('24');
    expect(normalizeMistakeAnswer('۱۲ متر مربع')).toBe('12');
    expect(normalizeMistakeAnswer('هشت')).toBe('8');
  });

  it('accepts spoken Persian fractions matching canonical numeric form', () => {
    expect(isRetryAnswerCorrect('سه چهارم', '۳/۴')).toBe(true);
    expect(isRetryAnswerCorrect('نصف', '1/2')).toBe(true);
    expect(isRetryAnswerCorrect('ربع', '۱/۴')).toBe(true);
    expect(isRetryAnswerCorrect('3 / 4', 'سه چهارم')).toBe(true);
    expect(isRetryAnswerCorrect('دو سوم', '۳/۴')).toBe(false);
  });

  it('accepts flexible division quotient and remainder phrasings', () => {
    const expected = 'هر نفر ۳ تا و باقی‌مانده ۱';
    expect(isRetryAnswerCorrect('۳ و ۱', expected)).toBe(true);
    expect(isRetryAnswerCorrect('3 باقی 1', expected)).toBe(true);
    expect(isRetryAnswerCorrect('۳ تا باقی‌مانده ۱', expected)).toBe(true);
    expect(isRetryAnswerCorrect('۳ و ۲', expected)).toBe(false);
    expect(isRetryAnswerCorrect('۴ و ۱', expected)).toBe(false);
  });

  it('accepts single-word Persian numbers and rejects empty or wrong answers', () => {
    expect(isRetryAnswerCorrect('هفت', '۷')).toBe(true);
    expect(isRetryAnswerCorrect('بیست', '20 سانتی‌متر')).toBe(true);
    expect(isRetryAnswerCorrect('', '۵')).toBe(false);
    expect(isRetryAnswerCorrect('۹', '۸')).toBe(false);
  });
});

describe('P1: Curriculum pedagogy regressions', () => {
  it('removes premature division symbol and outdated prices in place value lesson 2', () => {
    const pvL2 = placeValueLessons.find((l) => l.id === 'pv_l2');
    expect(pvL2).toBeDefined();
    expect(pvL2?.visualExplanation.formulaOrRule).not.toContain('÷');
    expect(pvL2?.examples[0].solution).not.toContain('÷');
    expect(pvL2?.examples[0].problem).toContain('۸۵٬۰۰۰ ریال');
    expect(pvL2?.hardQuestions[0].question).toContain('۶۵٬۰۰۰ تومان');
  });

  it('clarifies remainder takeaway and replaces parenthesized mul_h2 expression', () => {
    const mulL2 = multiplicationDivisionLessons.find((l) => l.id === 'mul_l2');
    expect(mulL2).toBeDefined();
    expect(mulL2?.examples[2].keyTakeaway).toContain('اندازه هر دسته');

    const mulH2 = mulL2?.hardQuestions.find((q) => q.id === 'mul_h2');
    expect(mulH2).toBeDefined();
    expect(mulH2?.question).not.toContain('(۶ × ۸) ÷ ۲');
    expect(mulH2?.explanation).toContain('مرحله اول');
    expect(mulH2?.explanation).toContain('مرحله دوم');
  });

  it('introduces rectangle perimeter by summing all four sides before shortcut', () => {
    const paL1 = perimeterAreaLessons.find((l) => l.id === 'pa_l1');
    expect(paL1).toBeDefined();
    expect(paL1?.examples[1].solution).toContain('۸ + ۵ + ۸ + ۵ = ۲۶');
  });
});
