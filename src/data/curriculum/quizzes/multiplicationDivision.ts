import { QuizQuestion } from "../../../types";

export const multiplicationDivisionQuizzes: QuizQuestion[] = [
  // --- آسان (Easy) ---
  {
    id: 'md_e1',
    chapterId: 'multiplication_division',
    difficulty: 'easy',
    question: 'عبارت جمع تکراری ۴ + ۴ + ۴ + ۴ + ۴ برابر با کدام عبارت ضرب است؟',
    options: ['۴ × ۴', '۵ × ۴', '۵ × ۵', '۴ + ۵'],
    correctAnswerIndex: 1,
    explanation: 'عدد ۴ به تعداد ۵ بار تکرار شده است، بنابراین ضرب آن ۵ × ۴ = ۲۰ است.',
    hint: 'بشمار چند تا عدد ۴ داریم؟ ۵ تا ۴ تایی!'
  },
  {
    id: 'md_e2',
    chapterId: 'multiplication_division',
    difficulty: 'easy',
    question: 'حاصل ضرب ۶ × ۷ کدام است؟',
    options: ['۳۶', '۴۰', '۴۲', '۴۸'],
    correctAnswerIndex: 2,
    explanation: 'از جدول ضرب می‌دانیم که ۶ × ۷ = ۴۲ است.',
    hint: '۶ دسته ۷ تایی برابر ۴۲ است.'
  },
  {
    id: 'md_e3',
    chapterId: 'multiplication_division',
    difficulty: 'easy',
    question: 'حاصل ضرب ۹ × ۰ و ۸ × ۱ به ترتیب کدام است؟',
    options: ['۹ و ۸', '۰ و ۸', '۰ و ۱', '۹ و ۰'],
    correctAnswerIndex: 1,
    explanation: 'هر عدد ضرب در صفر برابر صفر می‌شود (۹ × ۰ = ۰) و هر عدد ضرب در یک برابر خودش می‌شود (۸ × ۱ = ۸).',
    hint: 'ضرب در صفر عدد را صفر می‌کند و ضرب در یک خود عدد را برمی‌گرداند.'
  },
  {
    id: 'md_e4',
    chapterId: 'multiplication_division',
    difficulty: 'easy',
    question: '۱۸ سیب را بین ۳ کودک به طور مساوی تقسیم می‌کنیم. به هر کودک چند سیب می‌رسد؟',
    options: ['۵', '۶', '۷', '۹'],
    correctAnswerIndex: 1,
    explanation: '۱۸ ÷ ۳ = ۶، زیرا ۶ × ۳ = ۱۸ است.',
    hint: 'فکر کن چه عددی ضرب در ۳ می‌شود ۱۸؟'
  },
  {
    id: 'md_e5',
    chapterId: 'multiplication_division',
    difficulty: 'easy',
    question: 'با توجه به خاصیت جابه‌جایی در ضرب، اگر ۵ × ۹ = ۴۵ باشد، حاصل ۹ × ۵ چیست؟',
    options: ['۴۰', '۴۵', '۵۰', '۵۴'],
    correctAnswerIndex: 1,
    explanation: 'در ضرب جابه‌جا کردن عددها حاصل را تغییر نمی‌دهد: ۵ × ۹ = ۹ × ۵ = ۴۵.',
    hint: 'خاصیت جابه‌جایی: ترتیب ضرب عددها حاصل را عوض نمی‌کند.'
  },

  // --- متوسط (Medium) ---
  {
    id: 'md_m1',
    chapterId: 'multiplication_division',
    difficulty: 'medium',
    question: 'حاصل ضرب ۷ × ۸ کدام است؟',
    options: ['۵۴', '۵۶', '۵۸', '۶۴'],
    correctAnswerIndex: 1,
    explanation: '۷ ضرب در ۸ برابر ۵۶ است.',
    hint: '۷ دسته ۸ تایی برابر ۵۶ می‌شود.'
  },
  {
    id: 'md_m2',
    chapterId: 'multiplication_division',
    difficulty: 'medium',
    question: 'از عبارت ضرب ۶ × ۴ = ۲۴ کدام عبارت تقسیم زیر نتیجه می‌شود؟',
    options: ['۲۴ ÷ ۳ = ۸', '۲۴ ÷ ۶ = ۴', '۲۴ ÷ ۲ = ۱۲', '۶ ÷ ۴ = ۲'],
    correctAnswerIndex: 1,
    explanation: 'هر ضرب دو تقسیم متناظر دارد: ۲۴ ÷ ۶ = ۴ و ۲۴ ÷ ۴ = ۶.',
    hint: 'کل (۲۴) تقسیم بر یکی از عامل‌های ضرب باید عامل دیگر را بدهد.'
  },
  {
    id: 'md_m3',
    chapterId: 'multiplication_division',
    difficulty: 'medium',
    question: 'مریم ۴ بسته مداد رنگی ۶ تایی خرید. او در مجموع چند مداد رنگی دارد؟',
    options: ['۲۰', '۲۲', '۲۴', '۲۶'],
    correctAnswerIndex: 2,
    explanation: '۴ بسته ۶ تایی یعنی ۴ × ۶ = ۲۴ مداد رنگی.',
    hint: 'تعداد بسته‌ها (۴) را در تعداد هر بسته (۶) ضرب کن.'
  },
  {
    id: 'md_m4',
    chapterId: 'multiplication_division',
    difficulty: 'medium',
    question: 'یک باغبان می‌خواهد ۳۵ شاخه گل رز را در دسته‌های ۵ تایی بسته‌بندی کند. او چند دسته گل درست می‌کند؟',
    options: ['۶ دسته', '۷ دسته', '۸ دسته', '۹ دسته'],
    correctAnswerIndex: 1,
    explanation: '۳۵ ÷ ۵ = ۷ دسته، زیرا ۷ × ۵ = ۳۵.',
    hint: 'چه عددی ضرب در ۵ می‌شود ۳۵؟'
  },
  {
    id: 'md_m5',
    chapterId: 'multiplication_division',
    difficulty: 'medium',
    question: 'یک خرگوش روی محور اعداد از نقطه ۰ شروع کرده و ۴ پرشِ ۳تایی به سمت جلو انجام می‌دهد. او روی چه عددی قرار می‌گیرد؟',
    options: ['۷', '۱۰', '۱۲', '۱۴'],
    correctAnswerIndex: 2,
    explanation: '۴ پرش ۳تایی یعنی ۴ × ۳ = ۱۲.',
    hint: '۴ بار ۳ تا ۳ تا جلو برو: ۳، ۶، ۹، ۱۲.'
  },

  // --- سخت (Hard) ---
  {
    id: 'md_h1',
    chapterId: 'multiplication_division',
    difficulty: 'hard',
    question: 'در جدول ضرب عدد ۹ (از ۹ × ۱ تا ۹ × ۱۰)، مجموع ارقام حاصل‌ضرب‌ها (مثلاً ۱۸، ۲۷، ۳۶، ...) همیشه برابر با چه عددی است؟',
    options: ['۸', '۹', '۱۰', '۱۲'],
    correctAnswerIndex: 1,
    explanation: 'ویژگی شگفت‌انگیز جدول ضرب ۹ (به جز ۹ × ۰ = ۰): در تمام حاصل‌ضرب‌های ۹ × ۱ تا ۹ × ۱۰، مجموع ارقام دقیقاً برابر با ۹ است (۱+۸=۹، ۲+۷=۹، ۳+۶=۹، ۴+۵=۹ و...).',
    hint: 'ارقام حاصل ۱۸ (۱+۸) یا ۲۷ (۲+۷) را با هم جمع کن.'
  },
  {
    id: 'md_h2',
    chapterId: 'multiplication_division',
    difficulty: 'hard',
    question: 'حاصل ضرب ۶ × ۷ را می‌توان به صورت (۶ × ۵) + (۶ × ۲) خرد کرد و نوشت. حاصل جمع این دو بخش کدام است؟',
    options: ['۳۶', '۴۰', '۴۲', '۴۴'],
    correctAnswerIndex: 2,
    explanation: '۶ × ۵ = ۳۰ و ۶ × ۲ = ۱۲. مجموع: ۳۰ + ۱۲ = ۴۲.',
    hint: 'شکستن عدد به بخش‌های ساده‌تر: ۶ × ۵ = ۳۰ و ۶ × ۲ = ۱۲؛ حالا ۳۰ را با ۱۲ جمع کن.'
  },
  {
    id: 'md_h3',
    chapterId: 'multiplication_division',
    difficulty: 'hard',
    question: 'علی ۳ بسته خودکار ۴ تایی و ۲ بسته خودکار ۵ تایی دارد. او در مجموع چند خودکار دارد؟',
    options: ['۱۹', '۲۰', '۲۲', '۲۴'],
    correctAnswerIndex: 2,
    explanation: 'بسته‌های اول: ۳ × ۴ = ۱۲ خودکار. بسته‌های دوم: ۲ × ۵ = ۱۰ خودکار. مجموع: ۱۲ + ۱۰ = ۲۲ خودکار.',
    hint: 'اول هر دسته را جداگانه ضرب کن و سپس دو حاصل ضرب را جمع کن.'
  },
  {
    id: 'md_h4',
    chapterId: 'multiplication_division',
    difficulty: 'hard',
    question: 'در عبارت روبه‌رو عدد داخل مربع کدام است؟  □ × ۸ = ۷۲',
    options: ['۷', '۸', '۹', '۱۰'],
    correctAnswerIndex: 2,
    explanation: '۷۲ ÷ ۸ = ۹، زیرا ۹ × ۸ = ۷۲.',
    hint: 'جدول ضرب ۸ را مرور کن: ۸ ضرب در چه عددی برابر ۷۲ می‌شود؟'
  },
  {
    id: 'md_h5',
    chapterId: 'multiplication_division',
    difficulty: 'hard',
    question: 'کدام عبارت زیر مقدار بزرگ‌تری دارد؟',
    options: ['۵ دسته ۶ تایی', '۴ دسته ۸ تایی', '۶ دسته ۵ تایی', '۷ دسته ۴ تایی'],
    correctAnswerIndex: 1,
    explanation: '۵×۶=۳۰، ۴×۸=۳۲، ۶×۵=۳۰، ۷×۴=۲۸. بزرگ‌ترین مقدار ۳۲ متعلق به ۴ دسته ۸ تایی است.',
    hint: 'حاصل ضرب هر گزینه را حساب کن: ۳۰، ۳۲، ۳۰، ۲۸.'
  },
  {
    id: 'md_m6',
    chapterId: 'multiplication_division',
    difficulty: 'medium',
    question: '۱۳ شکلات را می‌خواهیم بین ۴ دوست به طور مساوی تقسیم کنیم. به هر نفر چند شکلات می‌رسد و چند شکلات باقی می‌ماند؟',
    options: ['هر نفر ۲ تا، باقی‌مانده ۵', 'هر نفر ۳ تا، باقی‌مانده ۱', 'هر نفر ۴ تا، باقی‌مانده ۱', 'هر نفر ۳ تا، باقی‌مانده ۰'],
    correctAnswerIndex: 1,
    explanation: 'هر نفر ۳ شکلات می‌گیرد: ۴ × ۳ = ۱۲. از ۱۳ شکلات، ۱ شکلات باقی می‌ماند (۱۳ - ۱۲ = ۱). پس باقی‌مانده کمتر از ۴ است و تقسیم درست انجام شده است.',
    hint: 'نزدیک‌ترین حاصل ضرب ۴ که از ۱۳ بیشتر نشود کدام است؟ (۴ × ۳ = ۱۲).'
  },
  {
    id: 'md_h6',
    chapterId: 'multiplication_division',
    difficulty: 'hard',
    question: 'در بسته‌بندی مهره‌ها به دسته‌های ۶ تایی، بیشترین تعداد مهره‌ای که ممکن است بیرون دسته باقی بماند چند تا است؟',
    options: ['۴ مهره', '۵ مهره', '۶ مهره', '۷ مهره'],
    correctAnswerIndex: 1,
    explanation: 'در تقسیم با باقی‌مانده، باقی‌مانده همیشه باید از اندازه دسته (مقسوم‌علیه) کوچک‌تر باشد. چون اگر ۶ مهره باقی بماند، می‌توانیم یک دسته ۶ تایی جدید درست کنیم! پس بیشترین باقی‌مانده ممکن ۵ است.',
    hint: 'اگر ۶ مهره یا بیشتر باقی بماند، آیا می‌توانی یک دسته ۶ تایی دیگر بسازی؟'
  }
];
