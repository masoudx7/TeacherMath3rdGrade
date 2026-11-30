import { describe, it, expect } from 'vitest';
import {
  toPersianDigits,
  toEnglishDigits,
  findVerifiedSafeResponse,
  validateAndCorrectTutorResponse,
  extractSimplePromptAnswer,
  SOCRATIC_CHAPTER_FEW_SHOTS,
  inferChapterFromPrompt,
  detectStudentFrustration,
  buildAdaptiveMasteryDirective,
  buildDynamicTutorSystemInstruction,
} from '../../src/utils/safeTutorEngine';
import { CHAPTERS } from '../../src/data/curriculum';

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

describe('safeTutorEngine — Math, Units, Sanitization & Socratic Protection', () => {
  it('returns friendly fallback for empty or whitespace AI output', () => {
    const res = validateAndCorrectTutorResponse('   ');
    expect(res.isValid).toBe(false);
    expect(res.corrected).toBe(true);
    expect(res.cleanText).toContain('قهرمان من');
  });

  it('converts English and Arabic-Indic digits while keeping sanitized SVG attributes intact', () => {
    const input =
      'محیط مربع با ضلع 3 و ٥ میشه 12 <svg width="120" height="120" onload="alert(1)"><rect x="10" y="10" width="50" height="50"/><foreignObject><div>bad</div></foreignObject><script>alert(1)</script><a href="javascript:alert(2)">x</a></svg>';
    const res = validateAndCorrectTutorResponse(input);

    expect(res.corrected).toBe(true);
    expect(res.cleanText).toContain('ضلع ۳ و ۵');
    expect(res.cleanText).toContain('width="120"');
    expect(res.cleanText).toContain('x="10"');
    expect(res.cleanText).not.toContain('<script>');
    expect(res.cleanText).not.toContain('<foreignObject>');
    expect(res.cleanText).not.toContain('onload=');
    expect(res.cleanText).not.toContain('javascript:');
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

  it('validates 3-term addition without corrupting chained suffix sums', () => {
    const wrongTriangle = 'محیط مثلث میشه ۳ + ۴ + ۵ = ۱۴ سانتی‌متر.';
    const res = validateAndCorrectTutorResponse(wrongTriangle);
    expect(res.isValid).toBe(false);
    expect(res.cleanText).toContain('۳ + ۴ + ۵ = ۱۲');

    const validTriangle = 'محیط مثلث میشه ۳ + ۴ + ۵ = ۱۲ سانتی‌متر.';
    const validRes = validateAndCorrectTutorResponse(validTriangle);
    expect(validRes.isValid).toBe(true);
    expect(validRes.cleanText).toContain('۳ + ۴ + ۵ = ۱۲');
  });

  it('validates Iranian 3rd-grade unit conversions (Toman/Rial & Meter/cm)', () => {
    const wrongUnits = '۴۰۰ تومان = ۴۰۰ ریال و ۲ متر = ۲۰ سانتی‌متر میشه.';
    const res = validateAndCorrectTutorResponse(wrongUnits);

    expect(res.isValid).toBe(false);
    expect(res.issues.filter((i) => i.type === 'unit_error')).toHaveLength(2);
    expect(res.cleanText).toContain('۴۰۰ تومان = ۴۰۰۰ ریال');
    expect(res.cleanText).toContain('۲ متر = ۲۰۰ سانتی‌متر');
  });

  it('validates exact division errors while ignoring non-integer division', () => {
    const wrongDiv = 'اگه ۲۴ تا پسته رو بین ۶ نفر تقسیم کنیم میشه ۲۴ ÷ ۶ = ۵ تا.';
    const res = validateAndCorrectTutorResponse(wrongDiv);

    expect(res.isValid).toBe(false);
    expect(res.cleanText).toContain('۲۴ ÷ ۶ = ۴');
  });

  it('validates compound perimeter expressions (a + b) × 2', () => {
    const wrongPerim = 'محیط مستطیل برابر است با (۵ + ۳) × ۲ = ۱۱ متر.';
    const res = validateAndCorrectTutorResponse(wrongPerim);

    expect(res.isValid).toBe(false);
    expect(res.cleanText).toContain('(۵ + ۳) × ۲ = ۱۶');
  });

  it('scrubs direct final answer leaks and bare prompt answer leaks on early turns', () => {
    const leaky = 'ابتدا ۳ را با ۴ جمع می‌کنیم. جواب نهایی برابر است با ۱۲.';
    const turn1 = validateAndCorrectTutorResponse(leaky, { userTurns: 1 });

    expect(turn1.corrected).toBe(true);
    expect(turn1.issues.some((i) => i.type === 'direct_answer_leak')).toBe(true);
    expect(turn1.cleanText).not.toContain('برابر است با ۱۲');
    expect(turn1.cleanText).toContain('چند میشه');

    const bareLeak = validateAndCorrectTutorResponse('حاصل میشه 56 قهرمان!', {
      userTurns: 1,
      studentPrompt: '۷ × ۸ چنده؟',
    });
    expect(bareLeak.corrected).toBe(true);
    expect(bareLeak.cleanText).not.toContain('۵۶');

    const turn3 = validateAndCorrectTutorResponse('آفرین! جواب نهایی برابر است با ۱۲ است.', {
      userTurns: 3,
      allowFinalConfirmation: true,
    });
    expect(turn3.cleanText).toContain('۱۲');
  });

  it('strips [CHECK] scratchpads, simplifies adult jargon, and softens harsh feedback', () => {
    const raw =
      '[CHECK]7*8=56[/CHECK]پاسخ تو غلط است! با روش توزیع‌پذیری این معادله رو حل کن. به نظرت ۵ × ۸ چند میشه؟';
    const res = validateAndCorrectTutorResponse(raw, { userTurns: 1 });
    expect(res.cleanText).not.toContain('[CHECK]');
    expect(res.cleanText).not.toContain('غلط است');
    expect(res.cleanText).not.toContain('توزیع‌پذیری');
    expect(res.cleanText).not.toContain('معادله');
    expect(res.cleanText).toContain('تلاش قشنگی بود قهرمان');
    expect(res.cleanText).toContain('شکستن عدد به دسته‌های راحت‌تر');
  });
});

describe('safeTutorEngine — Few-Shots, Frustration & Adaptive Chapter Mastery', () => {
  it('provides one verified Socratic few-shot example for every one of the 8 curriculum chapters', () => {
    expect(Object.keys(SOCRATIC_CHAPTER_FEW_SHOTS)).toHaveLength(8);
    for (const ch of CHAPTERS) {
      const example = SOCRATIC_CHAPTER_FEW_SHOTS[ch.id];
      expect(example).toBeTruthy();
      expect(example.idealTutorResponse.length).toBeGreaterThan(30);
    }
  });

  it('infers chapter IDs from Persian 3rd-grade math prompts and adapts difficulty by chapterMastery', () => {
    expect(inferChapterFromPrompt('محیط باغچه مستطیلی چند متره؟')).toBe('perimeter_area');
    expect(inferChapterFromPrompt('کسر ۱/۴ از ۱/۲ بزرگ‌تره؟')).toBe('fractions');
    expect(inferChapterFromPrompt('۲۳ × ۴ چند میشه؟')).toBe('advanced_multiplication');

    expect(buildAdaptiveMasteryDirective('fractions', 25).band).toBe('foundational');
    expect(buildAdaptiveMasteryDirective('fractions', 60).band).toBe('developing');
    expect(buildAdaptiveMasteryDirective('fractions', 90).band).toBe('challenge');
  });

  it('detects frustrated or stuck students and embeds supportive + adaptive directives dynamically', () => {
    const frustrated = detectStudentFrustration('خیلی سخته نمی‌فهمم خسته شدم!');
    expect(frustrated.isFrustrated).toBe(true);

    const built = buildDynamicTutorSystemInstruction({
      userTurns: 1,
      prompt: 'خیلی سخته بلد نیستم کسر ۱/۲ یعنی چی؟',
      chapterMastery: { fractions: 20 },
    });

    expect(built.chapterId).toBe('fractions');
    expect(built.difficultyBand).toBe('foundational');
    expect(built.isFrustrated).toBe(true);
    expect(built.systemInstruction).toContain('حالت حمایتی فعال');
    expect(built.systemInstruction).toContain('سطح پایه‌ای');
    expect(built.systemInstruction).toContain('قفل سقراطی فعال است');
    expect(built.systemInstruction).toContain(SOCRATIC_CHAPTER_FEW_SHOTS.fractions.chapterTitle);
  });
});
