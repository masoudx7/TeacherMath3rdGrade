import { describe, it, expect } from 'vitest';
import {
  toPersianDigits,
  toEnglishDigits,
  findVerifiedSafeResponse,
  validateAndCorrectTutorResponse,
  extractSimplePromptAnswer,
} from '../../src/utils/safeTutorEngine';

describe('safeTutorEngine — Digit & Safe Fast-Path', () => {
  it('converts ASCII digits to Persian digits and reverses Persian/Arabic digits', () => {
    expect(toPersianDigits('7 * 8 = 56')).toBe('۷ * ۸ = ۵۶');
    expect(toEnglishDigits('۴۵ + ٦٧')).toBe('45 + 67');
  });

  it('matches high-frequency 3rd grade queries via zero-token safe fast-path', () => {
    const mult = findVerifiedSafeResponse('مفهوم ضرب یعنی چی؟');
    expect(mult?.id).toBe('safe_mult_concept');

    const money = findVerifiedSafeResponse('۴۰۰۰۰ ریال چند تومان میشه؟');
    expect(money?.id).toBe('safe_money_toman_rial');

    const offTopic = findVerifiedSafeResponse('بازی ماینکرافت چطوره؟');
    expect(offTopic?.id).toBe('safe_off_topic');
  });

  it('extracts expected answer only for direct single-operation prompts', () => {
    expect(extractSimplePromptAnswer('۷ × ۸ چنده؟')).toBe(56);
    expect(extractSimplePromptAnswer('40 ÷ 5')).toBe(8);
    expect(extractSimplePromptAnswer('۷ ÷ ۲')).toBeNull();
    expect(extractSimplePromptAnswer('محیط مستطیل چیست؟')).toBeNull();
  });
});

describe('safeTutorEngine — Math Validation & Socratic Protection', () => {
  it('returns friendly fallback for empty or whitespace AI output', () => {
    const res = validateAndCorrectTutorResponse('   ');
    expect(res.isValid).toBe(false);
    expect(res.corrected).toBe(true);
    expect(res.cleanText).toContain('قهرمان من');
  });

  it('converts English digits in text while keeping sanitized SVG attributes intact', () => {
    const input =
      'محیط مربع با ضلع 3 میشه 12 <svg width="120" height="120"><rect x="10" y="10" width="50" height="50"/><script>alert(1)</script></svg>';
    const res = validateAndCorrectTutorResponse(input);

    expect(res.corrected).toBe(true);
    expect(res.cleanText).toContain('ضلع ۳');
    expect(res.cleanText).toContain('width="120"');
    expect(res.cleanText).toContain('x="10"');
    expect(res.cleanText).not.toContain('<script>');
  });

  it('detects and self-corrects multiple arithmetic errors in a single response without index drift', () => {
    const wrongMulti = 'ببین قهرمان، ۷ × ۸ = ۵۴ و بعد ۴ × ۵ = ۲۵ میشه.';
    const res = validateAndCorrectTutorResponse(wrongMulti);

    expect(res.isValid).toBe(false);
    expect(res.corrected).toBe(true);
    expect(res.issues.filter((i) => i.type === 'arithmetic_error')).toHaveLength(2);
    expect(res.cleanText).toContain('۷ × ۸ = ۵۶');
    expect(res.cleanText).toContain('۴ × ۵ = ۲۰');
  });

  it('validates compound perimeter expressions (a + b) × 2', () => {
    const wrongPerim = 'محیط مستطیل برابر است با (۵ + ۳) × ۲ = ۱۱ متر.';
    const res = validateAndCorrectTutorResponse(wrongPerim);

    expect(res.isValid).toBe(false);
    expect(res.cleanText).toContain('(۵ + ۳) × ۲ = ۱۶');
  });

  it('scrubs direct final answer leaks on early turns while allowing confirmation on turn 3+', () => {
    const leaky = 'ابتدا ۳ را با ۴ جمع می‌کنیم. جواب نهایی برابر است با ۱۲.';
    const turn1 = validateAndCorrectTutorResponse(leaky, { userTurns: 1 });

    expect(turn1.corrected).toBe(true);
    expect(turn1.issues.some((i) => i.type === 'direct_answer_leak')).toBe(true);
    expect(turn1.cleanText).not.toContain('برابر است با ۱۲');
    expect(turn1.cleanText).toContain('چند میشه');

    const turn3 = validateAndCorrectTutorResponse('آفرین! جواب نهایی برابر است با ۱۲ است.', {
      userTurns: 3,
      allowFinalConfirmation: true,
    });
    expect(turn3.cleanText).toContain('۱۲');
  });

  it('strips internal [CHECK] scratchpad blocks before returning to child', () => {
    const withCheck = '[CHECK]7*8=56[/CHECK]آفرین! ۷ تا بسته ۸ تایی داریم. به نظرت ۵ × ۸ چند میشه؟';
    const res = validateAndCorrectTutorResponse(withCheck, { userTurns: 1 });
    expect(res.cleanText).not.toContain('[CHECK]');
    expect(res.cleanText).not.toContain('۵۶');
  });
});
