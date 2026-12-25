import { QuizQuestion } from "../../../types";

export const advancedMultiplicationQuizzes: QuizQuestion[] = [
  // --- آسان (Easy) ---
  {
    id: 'am_e1',
    chapterId: 'advanced_multiplication',
    difficulty: 'easy',
    question: 'حاصل ضرب ۸ × ۱۰ کدام است؟',
    options: ['۱۸', '۸۰', '۸۰۰', '۸۸'],
    correctAnswerIndex: 1,
    explanation: 'در ضرب اعداد در ۱۰، یک صفر جلوی عدد قرار می‌گیرد: ۸ × ۱۰ = ۸۰.',
    hint: 'یک صفر جلوی عدد ۸ بگذار.'
  },
  {
    id: 'am_e2',
    chapterId: 'advanced_multiplication',
    difficulty: 'easy',
    question: 'حاصل ضرب ۴ × ۱۰۰ کدام است؟',
    options: ['۴۰', '۴۰۰', '۴۰۰۰', '۴۴۰'],
    correctAnswerIndex: 1,
    explanation: 'در ضرب اعداد در ۱۰۰، دو صفر جلوی عدد قرار می‌گیرد: ۴ × ۱۰۰ = ۴۰۰.',
    hint: 'دو صفر جلوی عدد ۴ بگذار.'
  },
  {
    id: 'am_e3',
    chapterId: 'advanced_multiplication',
    difficulty: 'easy',
    question: 'حاصل ضرب ۳ × ۳۰ کدام است؟',
    options: ['۶۰', '۹۰', '۳۳', '۳۰۰'],
    correctAnswerIndex: 1,
    explanation: 'ابتدا ۳ × ۳ = ۹، سپس صفر را جلوی آن قرار می‌دهیم: ۹۰.',
    hint: '۳ را در ۳ ضرب کن، سپس صفر را به آخرش اضافه کن.'
  },
  {
    id: 'am_e4',
    chapterId: 'advanced_multiplication',
    difficulty: 'easy',
    question: 'حاصل ضرب ۵ × ۱۰۰۰ کدام است؟',
    options: ['۵۰۰', '۵۰۰۰', '۵۰،۰۰۰', '۱۵۰۰'],
    correctAnswerIndex: 1,
    explanation: 'در ضرب در ۱۰۰۰، سه صفر جلوی عدد قرار می‌گیرد: ۵ × ۱۰۰۰ = ۵۰۰۰.',
    hint: 'سه صفر جلوی عدد ۵ قرار بده.'
  },
  {
    id: 'am_e5',
    chapterId: 'advanced_multiplication',
    difficulty: 'easy',
    question: 'حاصل ضرب ۱۳ × ۲ بدون انتقال کدام است؟',
    options: ['۲۳', '۲۶', '۳۶', '۱۵'],
    correctAnswerIndex: 1,
    explanation: '۲ × ۳ = ۶ و ۲ × ۱۰ = ۲۰ ➔ ۲۰ + ۶ = ۲۶.',
    hint: '۱۳ را دو برابر کن (۱۳ + ۱۳).'
  },

  // --- متوسط (Medium) ---
  {
    id: 'am_m1',
    chapterId: 'advanced_multiplication',
    difficulty: 'medium',
    question: 'حاصل ضرب ۲۵ × ۳ با روش گسترده‌نویسی و باز کردن عدد ۲۵ به (۲۰ + ۵) کدام است؟',
    options: ['۶۵', '۷۰', '۷۵', '۸۵'],
    correctAnswerIndex: 2,
    explanation: '۳ × ۲۰ = ۶۰ و ۳ × ۵ = ۱۵. مجموع: ۶۰ + ۱۵ = ۷۵.',
    hint: '۳ را ابتدا در ۲۰ و سپس در ۵ ضرب کن و حاصل‌ها را جمع کن.'
  },
  {
    id: 'am_m2',
    chapterId: 'advanced_multiplication',
    difficulty: 'medium',
    question: 'حاصل ضرب ۶ × ۳۰۰ کدام است؟',
    options: ['۱۸۰', '۱۸۰۰', '۱۸۰۰۰', '۳۶۰'],
    correctAnswerIndex: 1,
    explanation: '۶ × ۳ = ۱۸، با اضافه کردن دو صفر می‌شود ۱۸۰۰.',
    hint: '۶ را در ۳ ضرب کن (۱۸)، سپس دو صفر ۳۰۰ را جلوی آن بگذار.'
  },
  {
    id: 'am_m3',
    chapterId: 'advanced_multiplication',
    difficulty: 'medium',
    question: 'حاصل ضرب تکنیکی ۱۴ × ۵ با انتقال در دهگان کدام است؟',
    options: ['۶۰', '۶۵', '۷۰', '۷۵'],
    correctAnswerIndex: 2,
    explanation: '۵ × ۴ = ۲۰ (۰ می‌ماند، ۲ به دهگان). ۵ × ۱ = ۵ + ۲ = ۷ ➔ ۷۰.',
    hint: '۵ ضرب در ۴ می‌شود ۲۰، ۲ رقم نقلی را به حاصل ۵ ضرب در ۱ اضافه کن.'
  },
  {
    id: 'am_m4',
    chapterId: 'advanced_multiplication',
    difficulty: 'medium',
    question: 'حاصل تقریبی ضرب ۴۹ × ۴ با گرد کردن ۴۹ به نزدیک‌ترین ده‌تایی کدام است؟',
    options: ['۱۶۰', '۱۸۰', '۲۰۰', '۲۴۰'],
    correctAnswerIndex: 2,
    explanation: '۴۹ به ۵۰ گرد می‌شود: ۵۰ × ۴ = ۲۰۰.',
    hint: '۴۹ به ۵۰ نزدیک‌تر است یا ۴۰؟ ۵۰ را در ۴ ضرب کن.'
  },
  {
    id: 'am_m5',
    chapterId: 'advanced_multiplication',
    difficulty: 'medium',
    question: 'علی ۴ دفتر نقاشی خرید که قیمت هر دفتر ۱۲٬۰۰۰ تومان بود. او در مجموع چند تومان پرداخت کرد؟',
    options: ['۴۴٬۰۰۰ تومان', '۴۶٬۰۰۰ تومان', '۴۸٬۰۰۰ تومان', '۵۲٬۰۰۰ تومان'],
    correctAnswerIndex: 2,
    explanation: '۴ × ۱۲ = ۴۸؛ پس با سه صفر می‌شود ۴۸٬۰۰۰ تومان.',
    hint: 'اول ۴ را در ۱۲ ضرب کن (۴ × ۱۰ = ۴۰ و ۴ × ۲ = ۸)، بعد سه صفر جلوی آن بگذار.'
  },

  // --- سخت (Hard) ---
  {
    id: 'am_h1',
    chapterId: 'advanced_multiplication',
    difficulty: 'hard',
    question: 'حاصل ضرب ۳۸ × ۷ به روش تکنیکی کدام است؟',
    options: ['۲۵۶', '۲۶۶', '۲۷۶', '۲۸۶'],
    correctAnswerIndex: 1,
    explanation: '۷ × ۸ = ۵۶ (۶ می‌ماند، ۵ انتقال). ۷ × ۳ = ۲۱ + ۵ = ۲۶ ➔ ۲۶۶.',
    hint: '۷ ضرب در ۸ می‌شود ۵۶؛ ۵ را به حاصل ۷ ضرب در ۳ (۲۱) اضافه کن.'
  },
  {
    id: 'am_h2',
    chapterId: 'advanced_multiplication',
    difficulty: 'hard',
    question: 'با راهبرد حدس و آزمایش: حاصل‌ضرب دو عدد متوالی ۴۲ است. آن دو عدد کدامند؟',
    options: ['۵ و ۶', '۶ و ۷', '۷ و ۸', '۸ و ۹'],
    correctAnswerIndex: 1,
    explanation: 'دو عدد پشت سر هم ۶ و ۷ هستند که حاصل ضربشان: ۶ × ۷ = ۴۲ است.',
    hint: 'جدول ضرب را به یاد بیاور: کدام دو عدد پشت‌سرهم در هم ضرب شوند ۴۲ می‌شوند؟'
  },
  {
    id: 'am_h3',
    chapterId: 'advanced_multiplication',
    difficulty: 'hard',
    question: 'یک باغدار ۶ جعبه سیب چید. در هر جعبه ۲۰ سیب قرمز و ۱۰ سیب زرد چیده شده است. در کل چند عدد سیب در جعبه‌ها وجود دارد؟',
    options: ['۱۲۰ سیب', '۱۵۰ سیب', '۱۸۰ سیب', '۲۰۰ سیب'],
    correctAnswerIndex: 2,
    explanation: 'تعداد سیب‌های هر جعبه: ۲۰ + ۱۰ = ۳۰ سیب. تعداد کل: ۶ × ۳۰ = ۱۸۰ سیب.',
    hint: 'ابتدا سیب‌های یک جعبه را جمع کن (۳۰)، سپس در ۶ جعبه ضرب کن.'
  },
  {
    id: 'am_h4',
    chapterId: 'advanced_multiplication',
    difficulty: 'hard',
    question: 'برای محاسبه آسان حاصل ضرب ۲ × ۹ × ۵، بهتر است ابتدا کدام دو عدد را در هم ضرب کنیم؟',
    options: ['۲ × ۹ = ۱۸ بعد ضرب در ۵', '۲ × ۵ = ۱۰ بعد ضرب در ۹', '۹ × ۵ = ۴۵ بعد ضرب در ۲', 'فرقی نمی‌کند کدام ضرب شود'],
    correctAnswerIndex: 1,
    explanation: 'بهتر است اول دو عددی را در هم ضرب کنیم که حاصلشان یک عدد رند (۱۰) می‌شود: ۲ × ۵ = ۱۰. بعد ۱۰ × ۹ = ۹۰ که خیلی سریع و آسان به دست می‌آید!',
    hint: 'کدام دو عدد ضرب شوند حاصل رند (۱۰) به دست می‌آید؟'
  },
  {
    id: 'am_h5',
    chapterId: 'advanced_multiplication',
    difficulty: 'hard',
    question: 'کیان ۴ اسکناس ۱۰٬۰۰۰ تومانی و ۳ اسکناس ۵٬۰۰۰ تومانی دارد. او می‌خواهد کتابی به قیمت ۶۰٬۰۰۰ تومان بخرد. کدام جمله درست است؟',
    options: ['پولش دقیقاً اندازه است', 'پولش ۵٬۰۰۰ تومان اضافه می‌آید', 'پولش ۵٬۰۰۰ تومان کم است', 'او ۱۰٬۰۰۰ تومان کم دارد'],
    correctAnswerIndex: 2,
    explanation: '۴ تا ۱۰٬۰۰۰ تومانی = ۴۰٬۰۰۰ تومان. ۳ تا ۵٬۰۰۰ تومانی = ۱۵٬۰۰۰ تومان. کل پول کیان: ۴۰٬۰۰۰ + ۱۵٬۰۰۰ = ۵۵٬۰۰۰ تومان. قیمت کتاب ۶۰٬۰۰۰ تومان است، پس ۵٬۰۰۰ تومان کم دارد.',
    hint: 'ابتدا کل پول کیان را حساب کن (۴۰٬۰۰۰ + ۱۵٬۰۰۰ = ۵۵٬۰۰۰)، بعد با قیمت کتاب مقایسه کن.'
  }
];
