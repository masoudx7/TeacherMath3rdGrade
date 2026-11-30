import { QuizQuestion } from "../../../types";

export const patternsQuizzes: QuizQuestion[] = [
  // --- آسان (Easy) ---
  {
    id: 'pat_e1',
    chapterId: 'patterns',
    difficulty: 'easy',
    question: 'در الگوی عددی ۵، ۱۰، ۱۵، ۲۰، عدد بعدی کدام است؟',
    options: ['۲۲', '۲۵', '۳۰', '۲۴'],
    correctAnswerIndex: 1,
    explanation: 'در این الگو، اعداد ۵ تا ۵ تا زیاد می‌شوند (شمارش پرشی ۵تایی): ۲۰ + ۵ = ۲۵.',
    hint: 'شمارش ۵ تا ۵ تا را یک گام دیگر ادامه بده!',
    visualType: 'grid',
    visualData: { step: 5, sequence: [5, 10, 15, 20, 25] }
  },
  {
    id: 'pat_e2',
    chapterId: 'patterns',
    difficulty: 'easy',
    question: 'عقربه کوچک ساعت روی ۲ و عقربه بزرگ روی ۱۲ قرار دارد. ساعت بعدازظهر چه عددی را نشان می‌دهد؟',
    options: ['۱۲:۰۰', '۱۴:۰۰', '۱۶:۰۰', '۰۲:۰۰'],
    correctAnswerIndex: 1,
    explanation: 'برای به دست آوردن ساعت بعدازظهر، عدد ساعت را با ۱۲ جمع می‌کنیم: ۲ + ۱۲ = ۱۴.',
    hint: 'ساعت ۲ را با ۱۲ جمع کن تا ساعت بعدازظهر به دست بیاید.',
    visualType: 'clock',
    visualData: { hour: 14, minute: 0 }
  },
  {
    id: 'pat_e3',
    chapterId: 'patterns',
    difficulty: 'easy',
    question: 'در الگوی کاهشی ۹۰، ۸۰، ۷۰، ۶۰، عدد بعدی کدام است؟',
    options: ['۴۰', '۵۰', '۵۵', '۴۵'],
    correctAnswerIndex: 1,
    explanation: 'در این الگو، در هر مرحله ۱۰ واحد کم می‌شود: ۶۰ - ۱۰ = ۵۰.',
    hint: '۱۰ تا رو به عقب بشمار.',
    visualType: 'grid',
    visualData: { step: -10, sequence: [90, 80, 70, 60, 50] }
  },
  {
    id: 'pat_e4',
    chapterId: 'patterns',
    difficulty: 'easy',
    question: 'یک ماشین ورودی-خروجی به هر عدد ورودی ۴ واحد اضافه می‌کند (+۴). اگر عدد ۶ وارد شود، چه عددی خارج می‌شود؟',
    options: ['۸', '۹', '۱۰', '۱۲'],
    correctAnswerIndex: 2,
    explanation: 'قانون ماشین +۴ است. پس ۶ + ۴ برابر ۱۰ می‌شود.',
    hint: 'عدد ورودی (۶) را با ۴ جمع کن.'
  },
  {
    id: 'pat_e5',
    chapterId: 'patterns',
    difficulty: 'easy',
    question: 'در الگوی شکلی: 🔺 🟦 🔴 🔺 🟦 ... شکل بعدی کدام است؟',
    options: ['🔺', '🟦', '🔴', '⭐'],
    correctAnswerIndex: 2,
    explanation: 'نظم تکرار شونده این الگو سه‌تایی است: مثلث، مربع، دایره. پس بعد از مربع، نوبت دایره 🔴 است.',
    hint: 'دسته‌های تکراری ۳تایی شکل‌ها را پیدا کن.'
  },

  // --- متوسط (Medium) ---
  {
    id: 'pat_m1',
    chapterId: 'patterns',
    difficulty: 'medium',
    question: 'عقربه کوچک ساعت بین ۴ و ۵ و عقربه بزرگ روی عدد ۶ قرار دارد. ساعت بعدازظهر چند است؟',
    options: ['۱۵:۳۰', '۱۶:۳۰', '۱۷:۳۰', '۰۴:۳۰'],
    correctAnswerIndex: 1,
    explanation: 'عقربه کوچک روی ۴ (در بعدازظهر ۴ + ۱۲ = ۱۶) و عقربه بزرگ روی ۶ یعنی ۳۰ دقیقه: ۱۶:۳۰.',
    hint: '۴ ساعت را با ۱۲ جمع کن و به دقیقه عقربه بزرگ (۳۰ دقیقه) اضافه کن.',
    visualType: 'clock',
    visualData: { hour: 16, minute: 30 }
  },
  {
    id: 'pat_m2',
    chapterId: 'patterns',
    difficulty: 'medium',
    question: 'در الگوی پرشی ۱۲، ۱۸، ۲۴، ۳۰، عدد بعدی کدام است؟',
    options: ['۳۴', '۳۶', '۳۸', '۴۰'],
    correctAnswerIndex: 1,
    explanation: 'فاصله بین اعداد ۶ تا ۶ تا است: ۳۰ + ۶ = ۳۶.',
    hint: 'اختلاف بین دو عدد پشت سر هم (مثلاً ۱۸ منهای ۱۲) را پیدا کن.',
    visualType: 'grid',
    visualData: { step: 6, sequence: [12, 18, 24, 30, 36] }
  },
  {
    id: 'pat_m3',
    chapterId: 'patterns',
    difficulty: 'medium',
    question: 'در یک ماشین دو مرحله‌ای، عدد ورودی ابتدا "ضرب در ۲" و سپس "به علاوه ۵" می‌شود. اگر عدد ۴ وارد شود، خروجی چند است؟',
    options: ['۱۱', '۱۳', '۱۵', '۱۸'],
    correctAnswerIndex: 1,
    explanation: 'مرحله اول: ۴ × ۲ = ۸. مرحله دوم: ۸ + ۵ = ۱۳.',
    hint: 'ابتدا ۴ را دو برابر کن، سپس حاصل را با ۵ جمع کن.'
  },
  {
    id: 'pat_m4',
    chapterId: 'patterns',
    difficulty: 'medium',
    question: 'شکل اول ۳ چوب‌کبریت (یک مثلث)، شکل دوم ۵ چوب‌کبریت (دو مثلث متصل) و شکل سوم ۷ چوب‌کبریت دارد. شکل چهارم چند چوب‌کبریت می‌خواهد؟',
    options: ['۸', '۹', '۱۰', '۱۱'],
    correctAnswerIndex: 1,
    explanation: 'در هر مرحله ۲ چوب‌کبریت اضافه می‌شود: ۳، ۵، ۷، ۹. (یا رابطه: شماره شکل × ۲ + ۱ ➔ ۴ × ۲ + ۱ = ۹).',
    hint: 'به تعداد چوب‌کبریت‌های اضافه شده در هر مرحله دقت کن (۲ تا ۲ تا).'
  },
  {
    id: 'pat_m5',
    chapterId: 'patterns',
    difficulty: 'medium',
    question: 'کدام شکل هندسی هم خط تقارن افقی و هم خط تقارن عمودی دارد (۲ خط تقارن)؟',
    options: ['مثلث معمولی', 'مستطیل', 'ذوزنقه', 'متوازی‌الاضلاع'],
    correctAnswerIndex: 1,
    explanation: 'مستطیل دارای دو خط تقارن است؛ یکی خط افقی که از وسط می‌گذرد و دیگری خط عمودی.',
    hint: 'شکلی را تصور کن که اگر از بالا به پایین یا از چپ به راست تا شود، دقیقاً روی خودش بیفتد.'
  },

  // --- سخت (Hard) ---
  {
    id: 'pat_h1',
    chapterId: 'patterns',
    difficulty: 'hard',
    question: 'یک ماشین ورودی-خروجی هر عدد را "ضرب در ۳" کرده و سپس ۲ واحد اضافه می‌کند. اگر خروجی ماشین ۲۳ باشد، ورودی چه عددی بوده است؟',
    options: ['۵', '۶', '۷', '۸'],
    correctAnswerIndex: 2,
    explanation: 'عملیات را از آخر به اول برعکس انجام می‌دهیم: ۲۳ - ۲ = ۲۱، سپس ۲۱ ÷ ۳ = ۷.',
    hint: 'از خروجی به عقب حرکت کن: اول ۲ واحد کم کن، بعد بر ۳ تقسیم کن.'
  },
  {
    id: 'pat_h2',
    chapterId: 'patterns',
    difficulty: 'hard',
    question: 'در الگوی اعداد مربعی: ۱، ۴، ۹، ۱۶، عدد پنجم الگو کدام است؟',
    options: ['۲۰', '۲۴', '۲۵', '۳۰'],
    correctAnswerIndex: 2,
    explanation: 'هر شکل حاصل ضرب شماره شکل در خودش است: شکل اول ۱×۱=۱، شکل دوم ۲×۲=۴، شکل سوم ۳×۳=۹، شکل چهارم ۴×۴=۱۶ و شکل پنجم ۵×۵=۲۵.',
    hint: 'شماره شکل (۵) را در خودش ضرب کن.',
    visualType: 'grid',
    visualData: { squares: [1, 4, 9, 16, 25] }
  },
  {
    id: 'pat_h3',
    chapterId: 'patterns',
    difficulty: 'hard',
    question: 'برنامه کودک در ساعت ۱۷:۱۵ شروع شد و ۴۰ دقیقه طول کشید. این برنامه در چه ساعتی تمام شده است؟',
    options: ['۱۷:۴۵', '۱۷:۵۵', '۱۸:۰۵', '۱۸:۰۰'],
    correctAnswerIndex: 1,
    explanation: 'دقیقه‌ها را جمع می‌کنیم: ۱۵ دقیقه + ۴۰ دقیقه = ۵۵ دقیقه. پس ساعت پایان ۱۷:۵۵ است.',
    hint: '۱۵ دقیقه را با ۴۰ دقیقه جمع کن.',
    visualType: 'clock',
    visualData: { hour: 17, minute: 55 }
  },
  {
    id: 'pat_h4',
    chapterId: 'patterns',
    difficulty: 'hard',
    question: 'در یک الگوی هندسی، شکل ۱ دارای ۴ مربع، شکل ۲ دارای ۷ مربع و شکل ۳ دارای ۱۰ مربع است. شکل ششم چند مربع دارد؟',
    options: ['۱۶', '۱۸', '۱۹', '۲۱'],
    correctAnswerIndex: 2,
    explanation: 'گام الگو ۳ تا است. رابطه: (شماره شکل × ۳) + ۱. برای شکل ششم: (۶ × ۳) + ۱ = ۱۸ + ۱ = ۱۹.',
    hint: 'تعداد ۳ تا ۳ تا اضافه می‌شود. می‌توانی الگو را تا شکل ششم بنویسی: ۴، ۷، ۱۰، ۱۳، ۱۶، ۱۹.'
  },
  {
    id: 'pat_h5',
    chapterId: 'patterns',
    difficulty: 'hard',
    question: 'در یک ماشین ورودی-خروجی: با ورود ۲ عدد ۷ خارج می‌شود، با ورود ۴ عدد ۱۳ خارج می‌شود و با ورود ۵ عدد ۱۶ خارج می‌شود. قانون این ماشین چیست؟',
    options: ['ضرب در ۲ به اضافه ۳', 'ضرب در ۳ به اضافه ۱', 'ضرب در ۴ منهای ۱', 'به اضافه ۵'],
    correctAnswerIndex: 1,
    explanation: 'قانون ماشین: ورودی × ۳ + ۱. بررسی: (۲×۳)+۱=۷، (۴×۳)+۱=۱۳، (۵×۳)+۱=۱۶.',
    hint: 'امتحان کن ببین هر ورودی در چه عددی ضرب شود و چه عددی به آن اضافه شود تا خروجی ساخته شود.'
  }
];
