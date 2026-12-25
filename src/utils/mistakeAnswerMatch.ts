const PERSIAN_FRACTION_WORDS: Array<[RegExp, string]> = [
  [/(?<![آ-ی])سه\s*چهارم(?![آ-ی])/g, '3/4'],
  [/(?<![آ-ی])یک\s*چهارم(?![آ-ی])/g, '1/4'],
  [/(?<![آ-ی])دو\s*چهارم(?![آ-ی])/g, '2/4'],
  [/(?<![آ-ی])چهار\s*چهارم(?![آ-ی])/g, '4/4'],
  [/(?<![آ-ی])یک\s*دوم(?![آ-ی])/g, '1/2'],
  [/(?<![آ-ی])نصف(?![آ-ی])/g, '1/2'],
  [/(?<![آ-ی])ربع(?![آ-ی])/g, '1/4'],
  [/(?<![آ-ی])یک\s*سوم(?![آ-ی])/g, '1/3'],
  [/(?<![آ-ی])دو\s*سوم(?![آ-ی])/g, '2/3'],
  [/(?<![آ-ی])یک\s*پنجم(?![آ-ی])/g, '1/5'],
  [/(?<![آ-ی])دو\s*پنجم(?![آ-ی])/g, '2/5'],
  [/(?<![آ-ی])سه\s*پنجم(?![آ-ی])/g, '3/5'],
  [/(?<![آ-ی])چهار\s*پنجم(?![آ-ی])/g, '4/5'],
  [/(?<![آ-ی])یک\s*ششم(?![آ-ی])/g, '1/6'],
  [/(?<![آ-ی])پنج\s*ششم(?![آ-ی])/g, '5/6'],
  [/(?<![آ-ی])یک\s*هشتم(?![آ-ی])/g, '1/8'],
  [/(?<![آ-ی])سه\s*هشتم(?![آ-ی])/g, '3/8'],
  [/(?<![آ-ی])پنج\s*هشتم(?![آ-ی])/g, '5/8'],
  [/(?<![آ-ی])هفت\s*هشتم(?![آ-ی])/g, '7/8'],
  [/(?<![آ-ی])یک\s*دهم(?![آ-ی])/g, '1/10'],
  [/(?<![آ-ی])سه\s*دهم(?![آ-ی])/g, '3/10'],
];

const SIMPLE_PERSIAN_NUMBERS: Record<string, string> = {
  'صفر': '0',
  'یک': '1',
  'دو': '2',
  'سه': '3',
  'چهار': '4',
  'پنج': '5',
  'شش': '6',
  'هفت': '7',
  'هشت': '8',
  'نه': '9',
  'ده': '10',
  'یازده': '11',
  'دوازده': '12',
  'سیزده': '13',
  'چهارده': '14',
  'پانزده': '15',
  'شانزده': '16',
  'هفده': '17',
  'هجده': '18',
  'نوزده': '19',
  'بیست': '20',
};

function toLatinDigits(str: string): string {
  return str
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
}

export function normalizeMistakeAnswer(raw: string): string {
  let s = toLatinDigits(String(raw || ''))
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u200c\u200f\u200e]/g, ' ')
    .replace(/٫/g, '.')
    .replace(/[٬،,]/g, '')
    .replace(/[⁄÷]/g, '/')
    .trim()
    .toLowerCase();

  // Convert spoken Persian fractions into canonical a/b form before stripping spaces
  for (const [pattern, replacement] of PERSIAN_FRACTION_WORDS) {
    s = s.replace(pattern, ` ${replacement} `);
  }

  // Exact single-word Persian number (e.g., "هشت" -> "8")
  const compactWords = s.replace(/\s+/g, ' ').trim();
  if (SIMPLE_PERSIAN_NUMBERS[compactWords]) {
    return SIMPLE_PERSIAN_NUMBERS[compactWords];
  }

  // Strip common trailing units/polite words repeated in 3rd-grade answers
  s = s
    .replace(/\s+/g, '')
    .replace(
      /(تومان|ریال|سانتیمترمربع|مترمربع|سانتیمتر|میلیمتر|کیلومتر|متر|کیلوگرم|گرم|لیتر|نفر|مداد|کتاب|سیب|گردو|کیسه|کاشی|واحد|مربع|تکه|دانه|بسته|ساعت|دقیقه|روز|هفته|ماه|عدد|تا|جلد|برگ|درخت|پاسخ|جواب)+$/g,
      ''
    )
    .trim();

  return s;
}

function extractRemainderPair(raw: string): [string, string] | null {
  const normalized = toLatinDigits(String(raw || ''))
    .replace(/[\u200c]/g, '')
    .replace(/[٬،,]/g, '')
    .toLowerCase();

  if (!/باقیمانده|باقی/.test(normalized)) return null;
  const nums = normalized.match(/\d+/g);
  if (!nums || nums.length < 2) return null;
  return [nums[0], nums[1]];
}

/**
 * Child-friendly answer matcher for MistakeNotebook retries.
 * Handles Persian/Arabic digits, spoken fractions ("سه چهارم" == "3/4"),
 * trailing units, spacing differences, and division quotient+remainder phrasings.
 */
export function isRetryAnswerCorrect(userInput: string, expectedAnswer: string): boolean {
  const rawUser = String(userInput || '').trim();
  const rawExpected = String(expectedAnswer || '').trim();
  if (!rawUser || !rawExpected) return false;

  const userNorm = normalizeMistakeAnswer(rawUser);
  const expectedNorm = normalizeMistakeAnswer(rawExpected);

  if (userNorm.length > 0 && expectedNorm.length > 0 && userNorm === expectedNorm) {
    return true;
  }

  // Handle division quotient + remainder phrasing variations (e.g. "هر نفر ۳ تا و باقی‌مانده ۱" vs "۳ باقی ۱")
  const expectedPair = extractRemainderPair(rawExpected);
  if (expectedPair) {
    const userNums = toLatinDigits(rawUser).replace(/[٬،,]/g, '').match(/\d+/g);
    if (userNums && userNums.length === 2 && userNums[0] === expectedPair[0] && userNums[1] === expectedPair[1]) {
      return true;
    }
  }

  // Allow numeric equivalence for simple fractions vs canonical simplified spacing (e.g. "3 / 4" vs "3/4")
  const userFrac = userNorm.match(/^(\d+)\/(\d+)$/);
  const expFrac = expectedNorm.match(/^(\d+)\/(\d+)$/);
  if (userFrac && expFrac) {
    return userFrac[1] === expFrac[1] && userFrac[2] === expFrac[2];
  }

  return false;
}
