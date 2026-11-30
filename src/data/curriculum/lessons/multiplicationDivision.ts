import { Lesson } from "../../../types";

export const multiplicationDivisionLessons: Lesson[] = [
  {
    id: 'mul_l1',
    chapterId: 'multiplication_division',
    title: 'مفهوم ضرب، دسته‌ها و عضوها',
    lessonNumber: 1,
    shortSummary: 'ضرب یعنی جمع سریع دسته‌های مساوی. عبارت ۴ × ۳ یعنی ۴ دسته که در هر دسته ۳ شیء وجود دارد.',
    explanationText: 'به جای اینکه بگوییم ۳ + ۳ + ۳ + ۳ = ۱۲، خیلی سریع می‌نویسیم ۴ × ۳ = ۱۲. عدد اول تعداد دسته‌ها و عدد دوم تعداد اعضای هر دسته است.',
    visualExplanation: {
      emoji: '🧺',
      diagramTitle: 'سبدهای میوه مساوی',
      description: '۳ سبد سیب که در هر سبد ۵ سیب است ➔ ۳ × ۵ = ۱۵ سیب',
      formulaOrRule: 'تعداد کل = تعداد دسته‌ها × تعداد عضوهای هر دسته'
    },
    examples: [
      {
        title: 'مثال ۱: تبدیل جمع تکراری به ضرب',
        problem: 'عبارت جمع ۶ + ۶ + ۶ + ۶ را به صورت یک ضرب بنویسید و حاصل را حساب کنید.',
        solution: 'تعداد دفعات تکرار = ۴ بار\nعدد تکرارشونده = ۶\nضرب: ۴ × ۶ = ۲۴',
        visualCue: '۶ + ۶ + ۶ + ۶ ➔ ۴ × ۶ = ۲۴',
        keyTakeaway: 'ضرب یک راه سریع و راحت برای نجات از جمع‌های طولانی است!'
      },
      {
        title: 'مثال ۲: خاصیت جابه‌جایی در ضرب',
        problem: 'آیا حاصل ۴ × ۵ با ۵ × ۴ برابر است؟ چرا؟',
        solution: 'بله، ۴ × ۵ = ۲۰ و ۵ × ۴ = ۲۰. در ضرب اگر جای دو عدد را عوض کنیم حاصل ضرب هیچ تغییری نمی‌کند (خاصیت جابه‌جایی).',
        visualCue: '۴ × ۵ = ۵ × ۴ = ۲۰',
        keyTakeaway: 'جابه‌جایی در ضرب مثل این است که یک شکلات مستطیلی را بچرخانی؛ تعداد خانه‌هایش عوض نمی‌شود.'
      }
    ],
    commonMistakes: [
      'اشتباه گرفتن ضرب با جمع (مثلاً گفتن ۳ × ۳ = ۶ به جای ۹)',
      'اشتباه در ضرب‌های شامل عدد صفر (حاصل ضرب هر عدد در صفر همیشه صفر است!)'
    ],
    easyQuestions: [
      {
        id: 'mul_e1',
        chapterId: 'multiplication_division',
        difficulty: 'easy',
        question: 'حاصل ضرب ۵ × ۷ کدام است؟',
        options: ['۳۰', '۳۵', '۴۰', '۲۵'],
        correctAnswerIndex: 1,
        explanation: '۵ × ۷ = ۳۵.',
        hint: 'شمارش ۵ تا ۵ تا تا هفتمین عدد: ۵، ۱۰، ۱۵، ۲۰، ۲۵، ۳۰، ۳۵.'
      }
    ],
    mediumQuestions: [
      {
        id: 'mul_m1',
        chapterId: 'multiplication_division',
        difficulty: 'medium',
        question: 'حاصل عبارت (۰ × ۹) + (۱ × ۸) کدام است؟',
        options: ['۰', '۸', '۹', '۱۷'],
        correctAnswerIndex: 1,
        explanation: '۰ × ۹ = ۰ و ۱ × ۸ = ۸. حاصل: ۰ + ۸ = ۸.',
        hint: 'هر عدد ضرب در صفر می‌شود صفر، و ضرب در یک خودش می‌شود.'
      }
    ],
    hardQuestions: [
      {
        id: 'mul_h1',
        chapterId: 'multiplication_division',
        difficulty: 'hard',
        question: 'در یک پارکینگ ۷ ردیف خودرو پارک شده است. اگر در هر ردیف ۶ خودرو و در کنار پارکینگ ۴ خودروی دیگر باشد، کل خودروها چندتاست؟',
        options: ['۴۲', '۴۴', '۴۶', '۴۸'],
        correctAnswerIndex: 2,
        explanation: '۷ × ۶ = ۴۲ خودرو در ردیف‌ها + ۴ خودروی کنار = ۴۶ خودرو.',
        hint: 'اول حاصل ضرب ۷ در ۶ را حساب کن، بعد ۴ تا اضافه کن.'
      }
    ]
  },
  {
    id: 'mul_l2',
    chapterId: 'multiplication_division',
    title: 'مفهوم تقسیم و دسته‌بندی مساوی',
    lessonNumber: 2,
    shortSummary: 'تقسیم یعنی تقسیم کردن یک تعداد کل به دسته‌های مساوی یا پیدا کردن تعداد عضوهای هر دسته.',
    explanationText: 'تقسیم عملیات برعکس ضرب است. برای حل ۲۰ ÷ ۴ از خودمان می‌پرسیم: «چه عددی ضرب در ۴ می‌شود ۲۰؟» پاسخ ۵ است.',
    visualExplanation: {
      emoji: '➗',
      diagramTitle: 'توزیع مساوی بین دوستان',
      description: '۱۸ شکلات بین ۳ نفر به طور مساوی ➔ ۱۸ ÷ ۳ = ۶ شکلات به هر نفر',
      formulaOrRule: 'مقسوم ÷ مقسوم‌علیه = خارج قسمت (حاصل تقسیم)'
    },
    examples: [
      {
        title: 'مثال ۱: حل مسئله تقسیم با ضرب',
        problem: 'حاصل تقسیم ۳۶ ÷ ۶ را با کمک جدول ضرب پیدا کنید.',
        solution: 'از خود می‌پرسیم ۶ ضرب در چه عددی برابر ۳۶ می‌شود؟\n۶ × ۶ = ۳۶\nپس ۳۶ ÷ ۶ = ۶.',
        visualCue: '۳۶ ÷ ۶ = ؟ ➔ ۶ × [۶] = ۳۶',
        keyTakeaway: 'برای استاد شدن در تقسیم، کافی است جدول ضرب را خوب بلد باشی!'
      },
      {
        title: 'مثال ۲: دسته‌بندی با باقیمانده صفر',
        problem: 'مادری می‌خواهد ۲۸ گردو را در کیسه‌های ۴تایی بسته‌بندی کند. او به چند کیسه نیاز دارد؟',
        solution: '۲۸ ÷ ۴ = ۷ کیسه.\nبررسی: ۷ کیسه ۴ تایی = ۲۸ گردو.',
        visualCue: '۲۸ ÷ ۴ = ۷',
        keyTakeaway: 'تعداد کل تقسیم بر اندازه هر دسته، تعداد دسته‌ها را می‌دهد.'
      }
    ],
    commonMistakes: [
      'تقسیم عدد بر صفر (تقسیم بر صفر در ریاضی تعریف‌نشده است!)',
      'اشتباه در نوشتن جای مقسوم و مقسوم‌علیه'
    ],
    easyQuestions: [
      {
        id: 'mul_e2',
        chapterId: 'multiplication_division',
        difficulty: 'easy',
        question: 'حاصل تقسیم ۱۵ ÷ ۳ کدام است؟',
        options: ['۳', '۴', '۵', '۶'],
        correctAnswerIndex: 2,
        explanation: 'چون ۵ × ۳ = ۱۵ می‌شود، حاصل ۵ است.',
        hint: 'چه عددی ضرب در ۳ می‌شود ۱۵؟'
      }
    ],
    mediumQuestions: [
      {
        id: 'mul_m2',
        chapterId: 'multiplication_division',
        difficulty: 'medium',
        question: 'اگر ۴۰ مداد را بین ۸ دانش‌آموز مساوی تقسیم کنیم، به هر نفر چند مداد می‌رسد؟',
        options: ['۴', '۵', '۶', '۸'],
        correctAnswerIndex: 1,
        explanation: '۴۰ ÷ ۸ = ۵ مداد.',
        hint: '۵ × ۸ = ۴۰.'
      }
    ],
    hardQuestions: [
      {
        id: 'mul_h2',
        chapterId: 'multiplication_division',
        difficulty: 'hard',
        question: 'حاصل عبارت (۶ × ۸) ÷ ۲ کدام است؟',
        options: ['۲۴', '۲۸', '۳۲', '۴۸'],
        correctAnswerIndex: 0,
        explanation: '۶ × ۸ = ۴۸، سپس ۴۸ ÷ ۲ = ۲۴ (نصف ۴۸).',
        hint: 'ابتدا ۶ × ۸ را حساب کن (۴۸)، سپس حاصل را نصف کن.'
      }
    ]
  }
];
