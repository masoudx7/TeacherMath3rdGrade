import { Lesson } from "../../../types";

export const regroupingLessons: Lesson[] = [
  {
    id: 'reg_l1',
    chapterId: 'regrouping',
    title: 'جمع تکنیکی اعداد ۴ رقمی با انتقال',
    lessonNumber: 1,
    shortSummary: 'در جمع تکنیکی، همیشه از ستون یکان شروع می‌کنیم. اگر حاصل جمع ستونی بیشتر از ۹ شد، رقم دهگان آن را به ستون بعدی انتقال می‌دهیم.',
    explanationText: 'ارزش ارقام را زیر هم در یک ستون مرتب می‌نویسیم (یکان زیر یکان، دهگان زیر دهگان و ...). بسته ده‌تایی ساخته‌شده به همسایه سمت چپ منتقل می‌شود.',
    visualExplanation: {
      emoji: '➕',
      diagramTitle: 'انتقال بسته‌های ده‌تایی و صدتایی',
      description: '  ¹  ¹\n  ۳ ۷ ۶ ۵\n+ ۲ ۴ ۸ ۳\n---------\n  ۶ ۲ ۴ ۸',
      formulaOrRule: 'جمع از راست به چپ + انتقال رقم ده‌تایی به ستون بعدی در صورت >= ۱۰'
    },
    examples: [
      {
        title: 'مثال ۱: جمع ۴ رقمی با انتقال',
        problem: 'حاصل جمع ۲۵۸۴ + ۳۷۴۹ را به دست آورید.',
        solution: 'یکان: ۴ + ۹ = ۱۳ (۳ می‌ماند، ۱ منتقل می‌شود)\nدهگان: ۸ + ۴ + ۱ = ۱۳ (۳ می‌ماند، ۱ منتقل می‌شود)\nصدگان: ۵ + ۷ + ۱ = ۱۳ (۳ می‌ماند، ۱ منتقل می‌شود)\nهزارگان: ۲ + ۳ + ۱ = ۶\nحاصل = ۶۳۳۳',
        visualCue: '۲۵۸۴ + ۳۷۴۹ = ۶۳۳۳',
        keyTakeaway: 'همیشه بسته‌های انتقالی (۱ کوچک بالای ستون) را فراموش نکن!'
      }
    ],
    commonMistakes: [
      'فراموش کردن اضافه کردن عدد انتقالی در ستون بعدی',
      'نوشتن دو رقم حاصل در یک ستون بدون انتقال'
    ],
    easyQuestions: [
      {
        id: 'reg_e1',
        chapterId: 'regrouping',
        difficulty: 'easy',
        question: 'حاصل جمع ۳۵۰۰ + ۲۴۰۰ کدام است؟',
        options: ['۵۸۰۰', '۵۹۰۰', '۶۰۰۰', '۵۷۰۰'],
        correctAnswerIndex: 1,
        explanation: '۳۵۰۰ + ۲۴۰۰ = ۵۹۰۰.',
        hint: 'صدگان ۵+۴=۹ و هزارگان ۳+۲=۵.'
      }
    ],
    mediumQuestions: [
      {
        id: 'reg_m1',
        chapterId: 'regrouping',
        difficulty: 'medium',
        question: 'حاصل جمع ۴۸۷۵ + ۲۳۶۸ کدام است؟',
        options: ['۷۲۴۳', '۷۱۴۳', '۷۲۳۳', '۶۲۴۳'],
        correctAnswerIndex: 0,
        explanation: '۴۸۷۵ + ۲۳۶۸ = ۷۲۴۳.',
        hint: 'مرحله به مرحله از یکان جمع بزن و رقم‌های انتقالی را بالا بگذار.'
      }
    ],
    hardQuestions: [
      {
        id: 'reg_h1',
        chapterId: 'regrouping',
        difficulty: 'hard',
        question: 'در تساوی ۴۵۰۰ + ؟ = ۸۲۵۰ عدد مجهول چیست؟',
        options: ['۳۶۵۰', '۳۷۵۰', '۳۸۵۰', '۴۲۵۰'],
        correctAnswerIndex: 1,
        explanation: '۸۲۵۰ - ۴۵۰۰ = ۳۷۵۰.',
        hint: 'از ۸۲۵۰ مقدار ۴۵۰۰ را کم کن.'
      }
    ]
  },
  {
    id: 'reg_l2',
    chapterId: 'regrouping',
    title: 'تفریق تکنیکی با قرض گرفتن از صفرها',
    lessonNumber: 2,
    shortSummary: 'اگر رقم بالایی از پایینی کوچک‌تر باشد، از همسایه سمت چپ ۱ بسته قرض می‌گیریم. وقتی همسایه صفر است، از نزدیک‌ترین مرتبه بزرگ‌تر کمک می‌گیریم.',
    explanationText: 'وقتی از ۱۰۰۰ قرض می‌گیریم، صفرها تبدیل به ۹ می‌شوند و آخرین صفر تبدیل به ۱۰ می‌شود.',
    visualExplanation: {
      emoji: '➖',
      diagramTitle: 'زنجیره قرض گرفتن از صفرها',
      description: '  ۴ ⁹ ⁹ ¹⁰\n  ۵ ۰ ۰ ۰\n- ۲ ۳ ۴ ۵\n---------\n  ۲ ۶ ۵ ۵',
      formulaOrRule: 'قرض گرفتن از همسایه چپ: عدد همسایه ۱ واحد کم و به عدد فعلی ۱۰ واحد اضافه می‌شود'
    },
    examples: [
      {
        title: 'مثال ۱: تفریق از روی صفرها',
        problem: 'حاصل تفریق ۴۰۰۰ - ۱۶۵۰ را حساب کنید.',
        solution: '۴۰۰۰ منهای ۱۰۰۰ می‌شود ۳۰۰۰.\n۳۰۰۰ منهای ۶۵۰ می‌شود ۲۳۵۰.\nپاسخ: ۲۳۵۰.',
        visualCue: '۴۰۰۰ - ۱۶۵۰ = ۲۳۵۰',
        keyTakeaway: 'برای تفریق ذهنی از صفرها، اول هزارتایی‌ها و بعد باقی را کم کن.'
      }
    ],
    commonMistakes: [
      'تفریق کردن رقم کوچک از بزرگ به جای قرض گرفتن (مثلاً گفتن ۰ - ۵ = ۵!)',
      'فراموش کردن تبدیل ۱۰ به ۹ در صفرهای میانی'
    ],
    easyQuestions: [
      {
        id: 'reg_e2',
        chapterId: 'regrouping',
        difficulty: 'easy',
        question: 'حاصل تفریق ۶۰۰۰ - ۲۵۰۰ کدام است؟',
        options: ['۳۰۰۰', '۳۵۰۰', '۴۰۰۰', '۴۵۰۰'],
        correctAnswerIndex: 1,
        explanation: '۶۰۰۰ - ۲۰۰۰ = ۴۰۰۰، منهای ۵۰۰ = ۳۵۰۰.',
        hint: '۶۰۰۰ منهای ۲۵۰۰.'
      }
    ],
    mediumQuestions: [
      {
        id: 'reg_m2',
        chapterId: 'regrouping',
        difficulty: 'medium',
        question: 'حاصل تفریق ۷۲۰۵ - ۳۴۸۰ کدام است؟',
        options: ['۳۷۲۵', '۳۶۲۵', '۳۸۲۵', '۴۷۲۵'],
        correctAnswerIndex: 0,
        explanation: '۷۲۰۵ - ۳۴۸۰ = ۳۷۲۵.',
        hint: 'از ستون یکان شروع کن، برای دهگان از صدگان قرض بگیر.'
      }
    ],
    hardQuestions: [
      {
        id: 'reg_h2',
        chapterId: 'regrouping',
        difficulty: 'hard',
        question: 'اختلاف بزرگ‌ترین عدد ۴ رقمی با کوچک‌ترین عدد ۴ رقمی بدون تکرار ارقام کدام است؟',
        options: ['۸۹۷۶', '۸۸۹۹', '۸۹۵۳', '۸۹۶۵'],
        correctAnswerIndex: 0,
        explanation: 'بزرگ‌ترین ۴ رقمی = ۹۹۹۹. کوچک‌ترین ۴ رقمی بدون تکرار = ۱۰۲۳. اختلاف: ۹۹۹۹ - ۱۰۲۳ = ۸۹۷۶.',
        hint: '۹۹۹۹ منهای ۱۰۲۳.'
      }
    ]
  }
];
