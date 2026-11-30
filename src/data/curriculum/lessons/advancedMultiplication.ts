import { Lesson } from "../../../types";

export const advancedMultiplicationLessons: Lesson[] = [
  {
    id: 'amul_l1',
    chapterId: 'advanced_multiplication',
    title: 'ضرب در ۱۰، ۱۰۰، ۱۰۰۰ و خواص صفرها',
    lessonNumber: 1,
    shortSummary: 'برای ضرب هر عدد در ۱۰، ۱۰۰ یا ۱۰۰۰، عدد را در ۱ ضرب کرده و به تعداد صفرهای آن، صفر در سمت راست عدد قرار می‌دهیم.',
    explanationText: 'این قاعده جادوی صفرهاست: در ضرب ۵ × ۳۰، ابتدا ۵ × ۳ = ۱۵ را حساب می‌کنیم و سپس یک صفر جلوی آن می‌گذاریم: ۱۵۰.',
    visualExplanation: {
      emoji: '⚡',
      diagramTitle: 'شعبده‌بازی سریع با صفرها',
      description: '۷ × ۱۰ = ۷۰ | ۷ × ۱۰۰ = ۷۰۰ | ۷ × ۱۰۰۰ = ۷۰۰۰\n۶۰ × ۴۰ = (۶ × ۴) و دو تا صفر = ۲۴۰۰',
      formulaOrRule: 'ضرب در مضارب ۱۰ = ضرب اعداد غیر صفر + قرار دادن مجموع صفرها در انتها'
    },
    examples: [
      {
        title: 'مثال ۱: ضرب دو عدد دارای صفر',
        problem: 'حاصل ضرب ۵۰ × ۶۰ را پیدا کنید.',
        solution: 'مرحله ۱: اعداد غیر صفر را در هم ضرب می‌کنیم: ۵ × ۶ = ۳۰\nمرحله ۲: تعداد کل صفرها (۲ صفر) را جلوی ۳۰ قرار می‌دهیم.\nحاصل = ۳۰۰۰.',
        visualCue: '۵[۰] × ۶[۰] ➔ ۳۰ + ۰۰ ➔ ۳۰۰۰',
        keyTakeaway: 'دقت کن که صفر خود عدد ۳۰ جدا از دو صفر دیگر است!'
      }
    ],
    commonMistakes: [
      'گم کردن یکی از صفرها در اعدادی که حاصل ضربشان خودش صفر دارد (مثل ۵ × ۶ = ۳۰)',
      'جمع کردن صفرها با عدد به جای قرار دادن در انتهای آن'
    ],
    easyQuestions: [
      {
        id: 'amul_e1',
        chapterId: 'advanced_multiplication',
        difficulty: 'easy',
        question: 'حاصل ضرب ۸ × ۱۰۰ کدام است؟',
        options: ['۸۰', '۸۰۰', '۸۰۰۰', '۸۸'],
        correctAnswerIndex: 1,
        explanation: '۸ × ۱۰۰ = ۸۰۰.',
        hint: 'دو تا صفر جلوی ۸ بگذار.'
      }
    ],
    mediumQuestions: [
      {
        id: 'amul_m1',
        chapterId: 'advanced_multiplication',
        difficulty: 'medium',
        question: 'حاصل ضرب ۴۰ × ۷۰ کدام است؟',
        options: ['۲۸۰', '۲۸۰۰', '۲۸۰۰۰', '۱۱۰۰'],
        correctAnswerIndex: 1,
        explanation: '۴ × ۷ = ۲۸ به همراه دو صفر ➔ ۲۸۰۰.',
        hint: '۴ را در ۷ ضرب کن (۲۸) و دو تا صفر اضافه کن.'
      }
    ],
    hardQuestions: [
      {
        id: 'amul_h1',
        chapterId: 'advanced_multiplication',
        difficulty: 'hard',
        question: 'یک جعبه ۵۰ بسته مداد ۱۲ تایی دارد. این جعبه در مجموع چند مداد دارد؟',
        options: ['۵۰۰', '۵۵۰', '۶۰۰', '۶۵۰'],
        correctAnswerIndex: 2,
        explanation: '۵۰ × ۱۲ = (۵ × ۱۲) با یک صفر = ۶۰ با یک صفر = ۶۰۰ مداد.',
        hint: '۵ را در ۱۲ ضرب کن (۶۰)، سپس صفر ۵۰ را جلوی آن بگذار.'
      }
    ]
  },
  {
    id: 'amul_l2',
    chapterId: 'advanced_multiplication',
    title: 'ضرب دو رقم در یک رقم و راهبردهای گسترده‌نویسی',
    lessonNumber: 2,
    shortSummary: 'برای ضرب دو رقم در یک رقم (مثلاً ۲۴ × ۳)، عدد دو رقمی را به دهگان و یکان گسترده می‌کنیم: (۲۰ × ۳) + (۴ × ۳).',
    explanationText: 'روش گسترده‌نویسی و مساحتی به ما کمک می‌کند بدون حفظ کردن فرمول‌های پیچیده، ضرب‌های بزرگ را به صورت ذهنی و مطمئن حل کنیم.',
    visualExplanation: {
      emoji: '🧠',
      diagramTitle: 'مستطیل گسترده‌نویسی ضرب',
      description: '  ۳۴ × ۳ = (۳۰ × ۳) + (۴ × ۳)\n  ۹۰ + ۱۲ = ۱۰۲',
      formulaOrRule: '(دهگان × عدد) + (یکان × عدد) = حاصل کل'
    },
    examples: [
      {
        title: 'مثال ۱: ضرب دو رقمی با گسترده‌نویسی',
        problem: 'حاصل ضرب ۴۳ × ۵ را به روش گسترده به دست آورید.',
        solution: '۴۳ = ۴۰ + ۳\n۵ × ۴۰ = ۲۰۰\n۵ × ۳ = ۱۵\nمجموع: ۲۰۰ + ۱۵ = ۲۱۵.',
        visualCue: '۵ × (۴۰ + ۳) = ۲۰۰ + ۱۵ = ۲۱۵',
        keyTakeaway: 'اول دهگان را ضرب کن، بعد یکان را، و در نهایت حاصل را جمع کن.'
      }
    ],
    commonMistakes: [
      'فراموش کردن ضرب کردن دهگان',
      'اشتباه در جمع نهایی بخش‌های ضرب'
    ],
    easyQuestions: [
      {
        id: 'amul_e2',
        chapterId: 'advanced_multiplication',
        difficulty: 'easy',
        question: 'حاصل ضرب ۲۱ × ۴ کدام است؟',
        options: ['۸۱', '۸۲', '۸۴', '۸۸'],
        correctAnswerIndex: 2,
        explanation: '۲۰ × ۴ = ۸۰ و ۱ × ۴ = ۴ ➔ ۸۰ + ۴ = ۸۴.',
        hint: '۲۰ × ۴ = ۸۰، سپس ۴ تا اضافه کن.'
      }
    ],
    mediumQuestions: [
      {
        id: 'amul_m2',
        chapterId: 'advanced_multiplication',
        difficulty: 'medium',
        question: 'حاصل ضرب ۵۶ × ۳ کدام است؟',
        options: ['۱۵۸', '۱۶۸', '۱۷۸', '۱۴۸'],
        correctAnswerIndex: 1,
        explanation: '۵۰ × ۳ = ۱۵۰ و ۶ × ۳ = ۱۸ ➔ ۱۵۰ + ۱۸ = ۱۶۸.',
        hint: '۵۰ × ۳ = ۱۵۰، ۶ × ۳ = ۱۸. ۱۵۰ + ۱۸.'
      }
    ],
    hardQuestions: [
      {
        id: 'amul_h2',
        chapterId: 'advanced_multiplication',
        difficulty: 'hard',
        question: 'یک سالن نمایش ۴ ردیف صندلی دارد و در هر ردیف ۲۸ صندلی چیده شده است. کل صندلی‌ها چند عدد است؟',
        options: ['۱۰۲', '۱۱۲', '۱۲۲', '۱۱۸'],
        correctAnswerIndex: 1,
        explanation: '۴ × ۲۰ = ۸۰ و ۴ × ۸ = ۳۲ ➔ ۸۰ + ۳۲ = ۱۱۲ صندلی.',
        hint: '۴ تا ۲۵ تایی می‌شود ۱۰۰، ۴ تا ۳ تایی هم ۱۲ ➔ ۱۱۲!'
      }
    ]
  }
];
