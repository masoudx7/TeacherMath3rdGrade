import { describe, it, expect } from 'vitest';
import { patternsLessons } from '../../src/data/curriculum/lessons/patterns';
import { patternsQuizzes } from '../../src/data/curriculum/quizzes/patterns';

describe('P2: Chapter 1 patterns pedagogy cleanliness', () => {
  it('removes جدول ضرب and premature ×/÷ formulas from patterns lessons', () => {
    const patL1 = patternsLessons.find((l) => l.id === 'pat_l1');
    expect(patL1?.mediumQuestions[0].hint).not.toContain('جدول ضرب');
    expect(patL1?.mediumQuestions[0].hint).not.toContain('×');

    const patL3 = patternsLessons.find((l) => l.id === 'pat_l3');
    expect(patL3).toBeDefined();
    expect(patL3?.shortSummary).not.toContain('×');
    expect(patL3?.visualExplanation.description).not.toContain('×');
    expect(patL3?.visualExplanation.description).not.toContain('÷');
    expect(patL3?.visualExplanation.formulaOrRule).not.toContain('×');
    expect(patL3?.visualExplanation.formulaOrRule).not.toContain('÷');
    expect(patL3?.easyQuestions[0].question).not.toContain('ضرب');
    expect(patL3?.hardQuestions[0].explanation).not.toContain('÷');

    const patL4 = patternsLessons.find((l) => l.id === 'pat_l4');
    expect(patL4).toBeDefined();
    expect(patL4?.examples[0].solution).not.toContain('×');
    expect(patL4?.examples[1].solution).not.toContain('×');
    expect(patL4?.examples[1].keyTakeaway).not.toContain('جدول ضرب');
    expect(patL4?.hardQuestions[0].question).not.toContain('×');
    expect(patL4?.hardQuestions[0].explanation).not.toContain('×');
  });

  it('keeps patterns quiz machine questions aligned with Chapter 1 (+, -, doubling)', () => {
    const patM3 = patternsQuizzes.find((q) => q.id === 'pat_m3');
    expect(patM3).toBeDefined();
    expect(patM3?.question).not.toContain('ضرب');
    expect(patM3?.explanation).not.toContain('×');

    const patH5 = patternsQuizzes.find((q) => q.id === 'pat_h5');
    expect(patH5).toBeDefined();
    expect(patH5?.explanation).not.toContain('×');
    expect(patH5?.options.join(' ')).not.toContain('ضرب');
  });
});
