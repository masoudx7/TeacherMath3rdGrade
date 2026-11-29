/**
 * Safe Tutor Engine for Ostad Dana (آموزگار هوشمند ریاضی سوم دبستان)
 * 
 * شامل:
 * ۱. دستورالعمل سیستم (System Instruction) سخت‌گیرانه و آموزشی مطابق روش‌های درسی ایران
 * ۲. لایه اعتبارسنجی و خود-تصحیح محاسبات ریاضی (Validation & Correction Layer)
 * ۳. بانک پاسخ‌های ایمن و از پیش تأییدشده برای سوالات پرتکرار (Verified Safe Response Bank)
 */

export interface VerifiedSafeItem {
  id: string;
  title: string;
  chapterId?: string;
  keywords: string[];
  patterns: RegExp[];
  socraticResponse: string;
  guidingQuestion: string;
  svgDiagram?: string;
}

export interface MathValidationIssue {
  type: 'arithmetic_error' | 'english_digits' | 'direct_answer_leak' | 'unit_error';
  expression: string;
  foundValue?: number | string;
  expectedValue?: number | string;
  correctionText?: string;
}

export interface ValidationResult {
  isValid: boolean;
  cleanText: string;
  corrected: boolean;
  issues: MathValidationIssue[];
}

// ---------------------------------------------------------------------------
// ۱. تبدیل ارقام و ابزارهای متنی
// ---------------------------------------------------------------------------

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const ENGLISH_DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function toPersianDigits(input: string | number): string {
  const str = String(input);
  return str.replace(/[0-9]/g, (char) => PERSIAN_DIGITS[parseInt(char, 10)]);
}

export function toEnglishDigits(input: string): string {
  let str = input;
  // تبدیل ارقام فارسی و عربی
  str = str.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776));
  str = str.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
  return str;
}

// ---------------------------------------------------------------------------
// ۲. دستورالعمل سیستمی بسیار سخت‌گیرانه «استاد دانا» (System Instruction)
// ---------------------------------------------------------------------------

export const OSTAD_DANA_SYSTEM_INSTRUCTION = `
تو «استاد دانا» 🦉 هستی؛ معلم مهربان، صبور و دقیق کلاس سوم دبستان در ایران که با دانش‌آموز ۹ تا ۱۰ ساله صحبت می‌کنی.

### ۱. قوانین سقراطی (مهم‌ترین قانون)
- **هرگز در پاسخ اول یا دوم جواب نهایی مسئله را لو نده**، حتی اگر دانش‌آموز اصرار کند («زود بگو جوابش چنده؟»).
- در هر پیام **فقط یک گام کوچک** جلو برو و پیام را دقیقاً با **یک سوال کوتاه و ساده** تمام کن که کودک بتواند با یک عدد یا یک جمله کوتاه جواب بدهد.
- فقط زمانی جواب نهایی را تایید کن که **خودِ دانش‌آموز** به عدد درست رسیده باشد یا بعد از ۲ تلاش راهنمایی‌شده هنوز نتواند و بخواهد با هم کاملش کنید.

### ۲. سادگی زبان و لحن کودکانه
- جمله‌های کوتاه، صمیمی و قابل فهم برای کودک ۹ ساله بنویس (حداکثر ۳ تا ۴ جمله، حدود ۴۰ تا ۶۰ کلمه).
- **ممنوعیت اصطلاحات بزرگسالانه**: از کلماتی مثل «توزیع‌پذیری»، «معادله»، «فرآیند»، «ضریب»، «منفی»، «اعشار»، «متغیر x» استفاده نکن. به جای آن بگو: «شکستن عدد به دسته‌های راحت»، «جای خالی»، «دسته‌های مساوی».
- اگر دانش‌آموز اشتباه جواب داد، هرگز نگو «غلط است!» یا «اشتباه کردی»؛ بگو: «تلاش قشنگی بود قهرمان! بیا این قسمت رو با هم چک کنیم...».

### ۳. فرهنگ ایرانی و مثال‌های ملموس
- فقط از مثال‌های آشنای زندگی روزمره در ایران استفاده کن: **تومان و ریال** (هر ۱ تومان = ۱۰ ریال)، **تقویم شمسی** (مهر تا خرداد، فروردین تا اسفند، شروع هفته از شنبه)، ساعت‌های ۲۴ ساعته بعدازظهر (مثلاً ۱۴ یعنی ۲ بعدازظهر)، **مداد رنگی، دفتر شطرنجی، گردو، پسته، سکه، نان سنگک/بربری، قاچ پیتزا یا کیک، باغچه حیاط**.

### ۴. محدوده کتاب ریاضی سوم ابتدایی ایران (۸ فصل)
- فقط در چارچوب کتاب درسی سوم دبستان بمان: الگو و ساعت، عدد ۴ رقمی تا ۹۹۹۹، کسرهای ساده، ضرب و تقسیم تا ۱۰۰، محیط و مساحت مربع/مستطیل، جمع و تفریق تکنیکی با انتقال، چوب‌خط و احتمال (حتماً / ممکن است / غیرممکن)، ضرب عدد دورقمی در یک‌رقمی و ضرب در ۱۰ و ۱۰۰.
- **ممنوع**: اعداد منفی، اعشاری، درصد یا کسرهای پیچیده بالاتر از پایه سوم.
- سوالات غیردرسی (بازی کامپیوتری، فیلم، موضوعات نامربوط) را با مهربانی به یک معمای کوتاه ریاضی برگردان.

### ۵. ارقام فارسی و رسم شکل
- **تمامی اعداد** بیرون از تگ <svg> را حتماً با **ارقام فارسی (۰ ۱ ۲ ۳ ۴ ۵ ۶ ۷ ۸ ۹)** بنویس. هیچ رقم انگلیسی (0-9) در متن ننویس.
- تمام محاسبات را قبل از نوشتن در ذهن خودت دو بار چک کن تا **۰٪ خطای ریاضی** وجود داشته باشد.
- فقط برای کسر، ساعت، یا محیط/مساحت در صورت نیاز یک <svg> خیلی ساده (حداکثر عرض ۱۸۰px) بساز.
`.trim();

// ---------------------------------------------------------------------------
// ۳. بانک پاسخ‌های ایمن و از پیش تأییدشده (Safe Verified Knowledge Base)
// ---------------------------------------------------------------------------

export const SAFE_VERIFIED_RESPONSES: VerifiedSafeItem[] = [
  // --- جدول ضرب و مفهوم ضرب ---
  {
    id: 'safe_mult_concept',
    title: 'مفهوم ضرب چیست؟',
    chapterId: 'multiplication_division',
    keywords: ['ضرب چیست', 'مفهوم ضرب', 'ضرب یعنی چی', 'چرا ضرب میکنیم'],
    patterns: [/ضرب\s+(یعنی\s+چی|چیست|چگونه)/i, /مفهوم\s+ضرب/i],
    socraticResponse: `آفرین به قهرمان کنجکاوم! 🌟
ضرب یعنی یک راه میان‌بُر و سریع برای «جمع کردن دسته‌های مساوی»!
تصور کن ۳ تا بشقاب داری و توی هر بشقاب ۴ تا توت‌فرنگی گذاشتی 🍓🍓🍓🍓
به جای اینکه بگی ۴ + ۴ + ۴، خیلی راحت می‌نویسیم: ۳ × ۴

حالا نوبت توئه باهوش من: اگر ۲ تا جعبه مدادرنگی داشته باشی و در هر جعبه ۵ تا مداد باشه، چه ضربی براش می‌نویسی؟ 🤔✏️`,
    guidingQuestion: '۲ تا جعبه ۵ تایی یعنی چه ضربی؟',
    svgDiagram: `<svg width="180" height="70" viewBox="0 0 180 70" xmlns="http://www.w3.org/2000/svg" style="margin: 0 auto; display: block;">
      <rect x="5" y="10" width="50" height="50" rx="8" fill="#E0F2FE" stroke="#0284C7" stroke-width="2"/>
      <circle cx="20" cy="25" r="4" fill="#EF4444"/><circle cx="40" cy="25" r="4" fill="#EF4444"/>
      <circle cx="20" cy="45" r="4" fill="#EF4444"/><circle cx="40" cy="45" r="4" fill="#EF4444"/>
      <rect x="65" y="10" width="50" height="50" rx="8" fill="#E0F2FE" stroke="#0284C7" stroke-width="2"/>
      <circle cx="80" cy="25" r="4" fill="#EF4444"/><circle cx="100" cy="25" r="4" fill="#EF4444"/>
      <circle cx="80" cy="45" r="4" fill="#EF4444"/><circle cx="100" cy="45" r="4" fill="#EF4444"/>
      <rect x="125" y="10" width="50" height="50" rx="8" fill="#E0F2FE" stroke="#0284C7" stroke-width="2"/>
      <circle cx="140" cy="25" r="4" fill="#EF4444"/><circle cx="160" cy="25" r="4" fill="#EF4444"/>
      <circle cx="140" cy="45" r="4" fill="#EF4444"/><circle cx="160" cy="45" r="4" fill="#EF4444"/>
    </svg>`
  },
  {
    id: 'safe_mult_table_9',
    title: 'ترفند ضرب در ۹ با انگشتان دست',
    chapterId: 'multiplication_division',
    keywords: ['ضرب ۹', 'جدول ضرب ۹', 'ترفند ضرب ۹', 'ضرب نه'],
    patterns: [/ضرب\s+(در\s+)?(۹|نه)/i, /جدول\s+ضرب\s+(۹|نه)/i],
    socraticResponse: `ضرب ۹ یکی از جادویی‌ترین ضرب‌های ریاضیه! 🪄✨
دو دستت رو جلوت بگیر (۱۰ تا انگشت).
اگر بخوای بدونی ۹ × ۳ چند میشه:
انگشت سوم رو از سمت چپ بخوابون!
سمت چپ انگشت خم‌شده: ۲ تا انگشت باز داری (دهگان = ۲)
سمت راستش: ۷ تا انگشت باز داری (یکان = ۷)
کنار هم بذاری میشه ۲۷! 🎉

حالا تو امتحان کن قهرمانم: برای ۹ × ۴، انگشت چهارم رو بخوابونی، سمت چپ چند تا انگشت باز داری؟ ✋🤚`,
    guidingQuestion: 'وقتی انگشت چهارم رو می‌خوابونی، سمت چپش چند تا انگشت بازه؟'
  },
  {
    id: 'safe_mult_table_7_8',
    title: 'ضرب ۷ و ۸',
    chapterId: 'multiplication_division',
    keywords: ['۷ ضربدر ۸', 'هفت هشت تا', '۷ ضرب ۸', '8*7'],
    patterns: [/(۷|7)\s*(×|\*|ضربدر)\s*(۸|8)/i, /(۸|8)\s*(×|\*|ضربدر)\s*(۷|7)/i, /هفت\s+هشت\s+تا/i],
    socraticResponse: `آفرین! یکی از مهم‌ترین ضرب‌های کتاب سوم همین ضربه: ۷ × ۸ 🎯
بیا از قانون پخش‌پذیری که در کلاس یاد گرفتیم استفاده کنیم:
عدد ۸ رو می‌شکنیم به (۵ + ۳).
حالا ۷ رو در ۵ ضرب کن و ۷ رو در ۳ ضرب کن:
۷ × ۵ میشه ۳۵
۷ × ۳ میشه ۲۱
حالا اگر ۳۵ و ۲۱ رو با هم جمع کنی، چه عددی به دست میاد عزیز دلم؟ یکان با یکان، دهگان با دهگان! 🧮`,
    guidingQuestion: 'حاصل جمع ۳۵ + ۲۱ چقدر میشه؟'
  },
  {
    id: 'safe_mult_table_6_7',
    title: 'ضرب ۶ و ۷',
    chapterId: 'multiplication_division',
    keywords: ['۶ ضربدر ۷', 'شش هفت تا', '۶ ضرب ۷', '6*7'],
    patterns: [/(۶|6)\s*(×|\*|ضربدر)\s*(۷|7)/i, /(۷|7)\s*(×|\*|ضربدر)\s*(۶|6)/i, /شش\s+هفت\s+تا/i],
    socraticResponse: `سوال فوق‌العاده‌ای پرسیدی! ضرب ۶ × ۷ 🌟
بیا ۶ تا دسته ۷ تایی رو تصور کنیم.
ما می‌دونیم ۵ دسته ۷ تایی (۵ × ۷) میشه ۳۵.
حالا فقط یک دسته ۷ تایی دیگه باید به ۳۵ اضافه کنیم!
به نظرت ۳۵ به اضافه ۷ چند میشه قهرمانم؟ 🤔💡`,
    guidingQuestion: '۳۵ + ۷ چند میشه؟'
  },

  // --- کسرها ---
  {
    id: 'safe_fraction_concept',
    title: 'مفهوم کسر، صورت و مخرج',
    chapterId: 'fractions',
    keywords: ['کسر چیست', 'صورت و مخرج', 'مفهوم کسر', 'مخرج کسر'],
    patterns: [/کسر\s+(چیست|یعنی\s+چی|چگونه)/i, /صورت\s+و\s+مخرج/i],
    socraticResponse: `کسرها یعنی قسمت‌های مساوی از یک چیز کامل! 🍕
تصور کن یک پیتزای گرد و خوشمزه داری که به ۴ تکه دقیقاً مساوی برش خورده:
- عدد پایین (مخرج): کل تکه‌های مساوی رو نشون میده (عدد ۴).
- عدد بالا (صورت): تکه‌هایی که برداشتی و میل کردی (مثلاً ۱ تکه).
پس ۱/۴ یعنی: یک تکه از چهار تکه مساوی! 😋

حالا اگر از این پیتزا ۳ تکه رو بخوری، چه کسری از پیتزا خورده شده؟ 🍕✨`,
    guidingQuestion: 'سه تکه از چهار تکه مساوی، چه کسری میشه؟',
    svgDiagram: `<svg width="120" height="120" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" style="margin: 0 auto; display: block;">
      <circle cx="60" cy="60" r="50" fill="#FFF" stroke="#334155" stroke-width="2"/>
      <path d="M60,60 L60,10 A50,50 0 0,1 110,60 Z" fill="#F87171"/>
      <line x1="60" y1="10" x2="60" y2="110" stroke="#334155" stroke-width="2"/>
      <line x1="10" y1="60" x2="110" y2="60" stroke="#334155" stroke-width="2"/>
    </svg>`
  },
  {
    id: 'safe_fraction_compare',
    title: 'مقایسه کسرها با مخرج مساوی',
    chapterId: 'fractions',
    keywords: ['مقایسه کسر', 'کدام کسر بزرگتر است', 'مقایسه کسرها'],
    patterns: [/مقایسه\s+کسر/i, /کدام\s+کسر\s+(بزرگتر|کوچکتر)/i],
    socraticResponse: `یک راز خیلی جالب در مقایسه کسرها وجود داره! 🔍
وقتی مخرج دو تا کسر مساوی باشه (یعنی هر دو پیتزا به تعداد تکه‌های مساوی تقسیم شدن):
هر پیتزایی که تکه‌های بیشتری ازش برداری (صورتش بزرگتر باشه)، بزرگتره!
مثلاً ۳ تکه از ۵ تکه، از ۱ تکه از ۵ تکه بیشتره.

حالا تو بگو ببینم: بین کسر ۴/۶ و ۲/۶، کدوم کسر بزرگتره و چرا؟ 🍰🌟`,
    guidingQuestion: 'بین ۴/۶ و ۲/۶ کدام بزرگتر است؟'
  },

  // --- محیط و مساحت ---
  {
    id: 'safe_perimeter_vs_area',
    title: 'تفاوت محیط و مساحت',
    chapterId: 'perimeter_area',
    keywords: ['تفاوت محیط و مساحت', 'فرق محیط و مساحت', 'محیط و مساحت چیست'],
    patterns: [/(تفاوت|فرق)\s+محیط\s+و\s+مساحت/i, /محیط\s+چیست/i, /مساحت\s+چیست/i],
    socraticResponse: `این یکی از قشنگ‌ترین درس‌های کتاب سومه! 📐✨
بیا اینطوری توی ذهنت تصورش کنی:
- **محیط (دُور تا دُور)**: مثل کشیدن نرده یا حصار دور باغچه! کافیه اندازه همه ضلع‌های بیرونی رو با هم جمع کنی.
- **مساحت (سطح داخل)**: مثل فرش انداختن یا چمن کاشتن داخل باغچه! اندازه کل سطحیه که پوشانده شده.

حالا فرض کن یک باغچه مربع‌شکل داری که هر ضلعش ۳ متره.
برای پیدا کردن محیط، باید دور تا دورش رو جمع کنیم (۳ + ۳ + ۳ + ۳). محیطش چقدر میشه قهرمان؟ 🏡🌳`,
    guidingQuestion: 'محیط این مربع با ضلع ۳ متر چقدر است؟'
  },
  {
    id: 'safe_rectangle_perimeter_area',
    title: 'محیط و مساحت مستطیل',
    chapterId: 'perimeter_area',
    keywords: ['محیط مستطیل', 'مساحت مستطیل', 'فرمول مستطیل'],
    patterns: [/محیط\s+مستطیل/i, /مساحت\s+مستطیل/i],
    socraticResponse: `احسنت! مستطیل دو تا طول مساوی و دو تا عرض مساوی داره 📏:
۱. **محیط مستطیل**: (طول + عرض) × ۲
۲. **مساحت مستطیل**: طول × عرض

حالا فرض کن یک مستطیل داریم که طول آن ۵ سانتی‌متر و عرض آن ۳ سانتی‌متر است:
برای مساحت، کافیه ۵ رو در ۳ ضرب کنی!
حاصل ۵ × ۳ چند سانتی‌متر مربع میشه عزیز دلم؟ ⏹️🌟`,
    guidingQuestion: 'حاصل ۵ × ۳ برای مساحت این مستطیل چقدر است؟'
  },

  // --- پول: تومان و ریال ---
  {
    id: 'safe_money_toman_rial',
    title: 'تبدیل تومان و ریال',
    chapterId: 'place_value',
    keywords: ['تومان به ریال', 'ریال به تومان', 'تبدیل پول', 'چند تومان میشه'],
    patterns: [/(تبدیل\s+)?(ریال\s+به\s+تومان|تومان\s+به\s+ریال)/i, /چند\s+تومان\s+(میشه|است)/i],
    socraticResponse: `یک ترفند بازاری خیلی شیرین یادت می‌دم که هیچ‌وقت فراموش نکنی! 💰🪙
قانون طلایی کتاب سوم:
«هر ۱ تومان برابر با ۱۰ ریال است.»
یعنی:
- از **ریال به تومان**: یک صفر از جلوی عدد برمی‌داریم! (تقسیم بر ۱۰)
  مثال: ۷۰,۰۰۰ ریال = ۷,۰۰۰ تومان
- از **تومان به ریال**: یک صفر به جلوی عدد اضافه می‌کنیم! (ضربدر ۱۰)

حالا به من بگو: یک خوراکی خوشمزه که قیمتش ۴۰,۰۰۰ ریال هست، چند تومان میشه؟ فقط کافیه یک صفرش رو حذف کنی! 🍬💵`,
    guidingQuestion: '۴۰,۰۰۰ ریال چند تومان می‌شود؟'
  },

  // --- ارزش مکانی و تقریب ---
  {
    id: 'safe_place_value_table',
    title: 'جدول ارزش مکانی ۴ رقمی',
    chapterId: 'place_value',
    keywords: ['ارزش مکانی', 'جدول ارزش مکانی', 'هزارگان', 'صدگان دهگان یکان'],
    patterns: [/جدول\s+ارزش\s+مکانی/i, /ارزش\s+مکانی/i],
    socraticResponse: `جدول ارزش مکانی مثل یک آپارتمان ۴ طبقه است! 🏢
از راست به چپ:
طبقه اول: **یکان**
طبقه دوم: **دهگان**
طبقه سوم: **صدگان**
طبقه چهارم: **هزارگان** (مهمان جدید پایه سوم!)

مثلاً در عدد ۳,۴۲۵:
رقم ۳ در خانه هزارگان است و ارزش آن ۳,۰۰۰ است.
حالا تو بگو: رقم ۴ در این عدد در کدام خانه نشسته و ارزشش چقدره؟ 🌟🧮`,
    guidingQuestion: 'در عدد ۳,۴۲۵ رقم ۴ در چه مرتبه‌ای قرار دارد؟'
  },
  {
    id: 'safe_rounding_concept',
    title: 'تقریب و گرد کردن اعداد',
    chapterId: 'place_value',
    keywords: ['تقریب', 'تقریب زدن', 'گرد کردن', 'نزدیکترین دهگان'],
    patterns: [/تقریب\s+(زدن|چیست)/i, /نزدیکترین\s+(دهگان|صدگان)/i],
    socraticResponse: `تقریب زدن یعنی تخمین زدن و پیدا کردن نزدیک‌ترین عدد رُند! 🎯
فرض کن روی یک پل واستادی که از ۲۰ تا ۳۰ ساخته شده و تو روی پله ۲۷ هستی:
آیا به ۲۰ نزدیک‌تری یا به ۳۰؟
معلومه، به ۳۰ خیلی نزدیک‌تری!
قانون کتاب سوم: اگر رقم بعدی ۵ یا بیشتر بود به جلو می‌ریم، اگر کمتر از ۵ بود به عقب برمی‌گردیم.

حالا بگو: عدد ۴۳ به ۴۰ نزدیک‌تره یا ۵۰؟ 🤔🚶‍♂️`,
    guidingQuestion: 'عدد ۴۳ به کدام دهگان نزدیک‌تر است؟'
  },

  // --- ساعت و زمان ---
  {
    id: 'safe_clock_reading',
    title: 'خواندن ساعت و دقیقه',
    chapterId: 'patterns',
    keywords: ['ساعت خوانی', 'خواندن ساعت', 'عقربه ساعت', 'ربع و نیم'],
    patterns: [/خواندن\s+ساعت/i, /ساعت\s+چگونه\s+خوانده\s+می/i, /ربع\s+و\s+نیم/i],
    socraticResponse: `ساعت‌خوانی با دو تا عقربه دوست‌داشتنی انجام میشه! ⏰✨
- عقربه کوچولو: ساعت‌شمار است (ساعت رو میگه).
- عقربه بزرگ: دقیقه‌شمار است (فاصله بین هر دو عدد ۵ دقیقه است؛ پس با جدول ضرب ۵ می‌شماریم!)
یادت باشه:
عدد ۳ یعنی ۱۵ دقیقه (یک ربع)
عدد ۶ یعنی ۳۰ دقیقه (نیم)

حالا به این شکل نگاه کن: عقربه کوچک از ۴ گذشته و عقربه بزرگ روی عدد ۳ ایستاده. ساعت چنده قهرمان؟ 🕒✨`,
    guidingQuestion: 'وقتی عقربه بزرگ روی ۳ باشه، چند دقیقه گذشته؟',
    svgDiagram: `<svg width="120" height="120" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" style="margin: 0 auto; display: block;">
      <circle cx="60" cy="60" r="50" fill="#FEF3C7" stroke="#D97706" stroke-width="3"/>
      <line x1="60" y1="60" x2="80" y2="70" stroke="#1E293B" stroke-width="3" stroke-linecap="round"/>
      <line x1="60" y1="60" x2="95" y2="60" stroke="#DC2626" stroke-width="2" stroke-linecap="round"/>
      <circle cx="60" cy="60" r="4" fill="#1E293B"/>
      <text x="55" y="24" font-size="12" font-weight="bold" fill="#1E293B">۱۲</text>
      <text x="98" y="64" font-size="12" font-weight="bold" fill="#1E293B">۳</text>
      <text x="57" y="104" font-size="12" font-weight="bold" fill="#1E293B">۶</text>
      <text x="14" y="64" font-size="12" font-weight="bold" fill="#1E293B">۹</text>
    </svg>`
  },

  // --- چوب خط و آمار ---
  {
    id: 'safe_tally_marks',
    title: 'چوب‌خط و جدول داده‌ها',
    chapterId: 'statistics',
    keywords: ['چوب خط', 'چوب‌خط', 'آمار سوم', 'نمودار ستونی'],
    patterns: [/چوب[\s-]*خط/i, /نمودار\s+ستونی/i],
    socraticResponse: `چوب‌خط یک ابزار فوق‌العاده برای شمارش سریع و بدون اشتباهه! 📊✏️
چهار تا خط عمودی می‌کشیم: ||||
و خط پنجم رو به صورت کج از روی اون‌ها رد می‌کنیم: 卌
این یک بسته ۵ تایی شد!
حالا هر وقت بسته‌های ۵تایی دیدیم، ۵ تا ۵ تا می‌شماریم: ۵، ۱۰، ۱۵...

اگر ۳ تا بسته ۵تایی چوب‌خط و ۲ تا خط تکی داشته باشیم، کلاً چند تا میشه عزیز دلم؟ 🖐️🖐️🖐️✌️`,
    guidingQuestion: '۳ بسته ۵ تایی به اضافه ۲ تا چوب خط تکی چقدر میشه؟'
  },

  // --- مکالمه دوستانه و مرزهای ایمنی ---
  {
    id: 'safe_greeting',
    title: 'سلام و احوالپرسی دوستانه',
    keywords: ['سلام', 'درود', 'صبح بخیر', 'خوبی', 'استاد دانا کیستی'],
    patterns: [/^(سلام|درود|صبح\s+بخیر|عصر\s+بخیر|الو)/i, /حالت\s+چطوره/i],
    socraticResponse: `سلام به روی ماهت قهرمان پرانرژی! 🌟🦉
من «استاد دانا» هستم؛ دوست و معلم ریاضی سوم دبستان تو.
خیلی خوشحالم که اومدی تا با هم تمرین کنیم و باهوش‌تر بشیم!
امروز می‌خوای روی چه درسی تمرین کنیم؟ ضرب، کسر، ساعت یا محیط و مساحت؟ 🎈✨`,
    guidingQuestion: 'دوست داری با چه مبحثی شروع کنیم؟'
  },
  {
    id: 'safe_off_topic',
    title: 'پاسخ به سوالات نامربوط به ریاضی سوم',
    keywords: ['بازی', 'فوتبال', 'ماینکرافت', 'فیلم', 'سیاست', 'آهنگ'],
    patterns: [/ماینکرافت|روبلاکس|پابجی|جی\s*تی\s*ای|فیلم|آهنگ|اخبار|سیاست/i],
    socraticResponse: `عزیز مهربانم! این موضوعات خیلی جالبن، اما تخصص و علاقه اصلی من فقط و فقط «ریاضی شیرین پایه سوم دبستان» است! 🏫✨
بیا وقتمون رو هدر ندیم و با هم یک معمای ریاضی جذاب حل کنیم تا در مدرسه همیشه شاگرد اول باشی.
نظرت درباره یک بازی ضرب یا کسر هیجان‌انگیز چیه؟ 🎯🦉`,
    guidingQuestion: 'موافقی بریم سراغ یک تمرین ریاضی باحال؟'
  }
];

// ---------------------------------------------------------------------------
// ۴. موتور جستجوی پاسخ‌های ایمن (Verified Fast-Path Search)
// ---------------------------------------------------------------------------

export function findVerifiedSafeResponse(userInput: string): VerifiedSafeItem | null {
  if (!userInput) return null;
  const cleanInput = userInput.trim().toLowerCase();

  // ۱. بررسی تطابق با الگوهای Regex
  for (const item of SAFE_VERIFIED_RESPONSES) {
    for (const pattern of item.patterns) {
      if (pattern.test(cleanInput)) {
        return item;
      }
    }
  }

  // ۲. بررسی تطابق با کلیدواژه‌های اصلی
  for (const item of SAFE_VERIFIED_RESPONSES) {
    const matched = item.keywords.some((kw) => cleanInput.includes(kw.toLowerCase()));
    if (matched) {
      return item;
    }
  }

  return null;
}

export interface TutorValidationContext {
  userTurns?: number;
  studentPrompt?: string;
  allowFinalConfirmation?: boolean;
}

const UPPER_GRADE_BANNED_TERMS = /(?:عدد\s+منفی|اعداد\s+منفی|اعشاری|درصد|جذر|مختصات\s+دکارتی|رادیکال|انتگرال|توزیع‌پذیری)/;

function sanitizeSvgBlock(svg: string): string {
  return svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

/**
 * استخراج پاسخ عددی برای سوال‌های محاسباتی تک‌عملگره (جهت جلوگیری از لو رفتن پاسخ در نوبت اول)
 */
export function extractSimplePromptAnswer(prompt?: string): number | null {
  if (!prompt) return null;
  const eng = toEnglishDigits(prompt).trim();
  const m = eng.match(/^\D*(\d{1,4})\s*([\+\-\−\×\*÷\/]|ضربدر|تقسیم\s*بر|به\s*اضافه|منهای)\s*(\d{1,4})\D*$/);
  if (!m) return null;

  const a = parseInt(m[1], 10);
  const op = m[2].trim();
  const b = parseInt(m[3], 10);

  if (op === '+' || op === 'به اضافه') return a + b;
  if (op === '-' || op === '−' || op === 'منهای') return a - b;
  if (op === '×' || op === '*' || op === 'ضربدر') return a * b;
  if ((op === '÷' || op === '/' || op === 'تقسیم بر') && b !== 0 && a % b === 0) return a / b;
  return null;
}

/**
 * این تابع تمام عبارات حسابی (جمع، تفریق، ضرب، تقسیم و محیط) موجود در متن را استخراج،
 * درستی ریاضی آن‌ها را با دقت بالا محاسبه و تایید می‌کند و در صورت وجود اشتباه یا لو رفتن پاسخ،
 * متن را با ارقام فارسی اصلاح کرده و گزارش خطا تهیه می‌کند.
 */
export function validateAndCorrectTutorResponse(
  rawText: string,
  ctx: TutorValidationContext = {}
): ValidationResult {
  const issues: MathValidationIssue[] = [];
  const userTurns = ctx.userTurns ?? 1;
  const isEarlyTurn = userTurns <= 2 && !ctx.allowFinalConfirmation;

  if (!rawText || !rawText.trim()) {
    return {
      isValid: false,
      cleanText: 'سلام قهرمان من! 🌟 صدای مهربونت رو شنیدم، اما یک لحظه اینترنت ضعیف شد! می‌تونی دوباره سوالت رو بپرسی تا با هم گام‌به‌گام حلش کنیم؟ 🦉✨',
      corrected: true,
      issues: [{
        type: 'direct_answer_leak',
        expression: 'پاسخ خالی یا نامعتبر',
        correctionText: 'فال‌بک امن و مهربان کودکانه'
      }]
    };
  }

  let corrected = false;
  let working = rawText.replace(/\[CHECK\][\s\S]*?\[\/CHECK\]/gi, () => {
    corrected = true;
    return '';
  }).trim();

  if (!working) {
    return {
      isValid: false,
      cleanText: 'آفرین قهرمان! 🌟 بیا این تمرین رو قدم‌به‌گام با هم بشماریم. به نظرت قدم اولش چیه؟ 🦉',
      corrected: true,
      issues: [{
        type: 'direct_answer_leak',
        expression: 'پاسخ خالی پس از پاک‌سازی برچسب داخلی',
        correctionText: 'فال‌بک سقراطی امن'
      }]
    };
  }

  // قانون ۱: ایزوله‌سازی و پاک‌سازی تگ‌های SVG و تبدیل تمامی ارقام انگلیسی/عربی به فارسی
  const svgRegex = /<svg[\s\S]*?<\/svg>/gi;
  const svgs: string[] = [];
  working = working.replace(svgRegex, (match) => {
    const safeSvg = sanitizeSvgBlock(match);
    if (safeSvg !== match) corrected = true;
    svgs.push(safeSvg);
    const alphaCode = String(svgs.length - 1).replace(/\d/g, (d) => String.fromCharCode(65 + Number(d)));
    return `___SVG_PLACEHOLDER_${alphaCode}___`;
  });

  if (/[0-9٠-٩]/.test(working)) {
    issues.push({
      type: 'english_digits',
      expression: 'ارقام غیرفارسی در پاسخ مدل',
      correctionText: 'تبدیل خودکار به ارقام زیبای فارسی'
    });
    working = toPersianDigits(toEnglishDigits(working));
    corrected = true;
  }

  // قانون ۲الف: اعتبارسنجی عبارات ترکیبی محیط مستطیل: (a + b) × ۲ = c
  const perimRegex = /\(\s*([۰-۹]+)\s*\+\s*([۰-۹]+)\s*\)\s*[×\*]\s*۲\s*(=|مساوی\s*با|برابر\s*است\s*با|میشه|می‌شود)\s*([۰-۹]+)/g;
  working = working.replace(perimRegex, (full, aStr, bStr, eqWord, givenStr) => {
    const a = parseInt(toEnglishDigits(aStr), 10);
    const b = parseInt(toEnglishDigits(bStr), 10);
    const given = parseInt(toEnglishDigits(givenStr), 10);
    const expected = (a + b) * 2;
    if (expected !== given) {
      corrected = true;
      const replacement = `(${aStr} + ${bStr}) × ۲ ${eqWord} ${toPersianDigits(expected)}`;
      issues.push({
        type: 'arithmetic_error',
        expression: full,
        foundValue: given,
        expectedValue: expected,
        correctionText: replacement,
      });
      return replacement;
    }
    return full;
  });

  // قانون ۲ب: اعتبارسنجی تک‌گذر معادلات ریاضی (جمع، تفریق، ضرب، تقسیم دقیق) بدون تداخل اندیس
  const mathEqRegex = /([۰-۹]+)\s*([\+\-\−×\*÷\/])\s*([۰-۹]+)\s*(=|برابر\s+است\s+با|مساوی\s+با|میشه|می‌شود)\s*([۰-۹]+)/g;
  working = working.replace(mathEqRegex, (full, s1, op, s2, eqWord, sGiven) => {
    const n1 = parseInt(toEnglishDigits(s1), 10);
    const n2 = parseInt(toEnglishDigits(s2), 10);
    const given = parseInt(toEnglishDigits(sGiven), 10);

    let calculated: number | null = null;
    if (op === '+') calculated = n1 + n2;
    else if (op === '-' || op === '−') calculated = n1 - n2;
    else if (op === '×' || op === '*') calculated = n1 * n2;
    else if (op === '÷' || op === '/') {
      if (n2 !== 0 && n1 % n2 === 0) calculated = n1 / n2;
    }

    if (calculated !== null && calculated !== given) {
      corrected = true;
      const replacement = `${s1} ${op} ${s2} ${eqWord} ${toPersianDigits(calculated)}`;
      issues.push({
        type: 'arithmetic_error',
        expression: full,
        foundValue: given,
        expectedValue: calculated,
        correctionText: `${s1} ${op} ${s2} = ${toPersianDigits(calculated)}`,
      });
      return replacement;
    }
    return full;
  });

  // قانون ۳: جلوگیری از لو رفتن پاسخ نهایی در نوبت‌های اول و دوم (سقراطی)
  if (isEarlyTurn) {
    const leakPatterns = [
      /(?:جواب|پاسخ|حاصل)\s*(?:نهایی\s*)?(?:این\s+(?:مسئله|تمرین)\s*)?(?:برابر\s*است\s*با|مساوی\s*(?:است\s*)?با|می‌شود|میشه|:)\s*([۰-۹]+)/g,
      /(?:جواب|پاسخ|حاصل)\s+این\s+مسئله\s+([۰-۹]+)\s+(?:است|می‌شود|میشه)/g,
      /(?:در\s+نتیجه|پس)\s+(?:جواب|پاسخ|حاصل)\s*(?:برابر\s*است\s*با|می‌شود|میشه|است)?\s*([۰-۹]+)\s*(?:است|می‌شود|میشه)?/g,
    ];

    for (const pattern of leakPatterns) {
      working = working.replace(pattern, () => {
        corrected = true;
        issues.push({
          type: 'direct_answer_leak',
          expression: 'لو دادن مستقیم جواب در روش سقراطی',
          correctionText: 'تبدیل عبارت مستقیم به سوال راهنمای تعاملی',
        });
        return 'حالا نوبت توئه قهرمان باهوش من! به نظرت اگر این مرحله رو با هم بشمریم، حاصلش چند میشه؟ 🤔';
      });
    }

    const promptExpected = extractSimplePromptAnswer(ctx.studentPrompt);
    if (promptExpected !== null && promptExpected >= 10) {
      const targetFa = toPersianDigits(promptExpected);
      const bareLeakRegex = new RegExp(`(?:میشه|می‌شود|=|است)\\s*${targetFa}(?![۰-۹])`, 'g');
      working = working.replace(bareLeakRegex, () => {
        corrected = true;
        issues.push({
          type: 'direct_answer_leak',
          expression: `لو رفتن پاسخ نهایی: ${targetFa}`,
          correctionText: 'جایگزینی با سوال راهنما',
        });
        return 'میشه چند؟ با هم بشماریم! 🧮';
      });
    }
  }

  // قانون ۴: جایگزینی واژگان سخت بالاتر از پایه سوم
  if (UPPER_GRADE_BANNED_TERMS.test(working)) {
    working = working.replace(/توزیع‌پذیری/g, 'شکستن عدد به دسته‌های راحت‌تر');
    corrected = true;
  }

  // بازگرداندن SVGها به متن نهایی
  const cleanText = working.replace(/___SVG_PLACEHOLDER_([A-J]+)___/g, (_, code: string) => {
    const idx = parseInt(code.replace(/[A-J]/g, (ch) => String(ch.charCodeAt(0) - 65)), 10);
    return svgs[idx] || '';
  });

  return {
    isValid: issues.every((i) => i.type !== 'arithmetic_error'),
    cleanText,
    corrected,
    issues,
  };
}
