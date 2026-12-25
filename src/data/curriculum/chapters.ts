import { ChapterInfo } from "../../types";

export const CHAPTERS: ChapterInfo[] = [
  {
    id: 'patterns',
    title: 'الگوها و شمارش',
    chapterNumber: 1,
    iconName: 'Shapes',
    color: 'from-amber-400 to-orange-500',
    description: 'الگویابی، شمارش چندتاچندتا، ساعت و تقویم شمسی، ماشین ورودی-خروجی و راهبردهای حل مسئله',
    topics: ['شمارش چندتا چندتا', 'الگوهای عددی و هندسی', 'ساعت و دقیقه (۲۴ ساعته)', 'تقویم شمسی و زمان سپری‌شده', 'ماشین ورودی-خروجی', 'راهبردهای حل مسئله'],
    gameId: 'pattern',
    gameTitle: 'ماشین شگفت‌انگیز الگوها و ساعت',
    gameIcon: '⚙️',
    gameDescription: 'کشف قانون الگوها، تنظیم ساعت عقربه‌ای و بازی ماشین ورودی-خروجی'
  },
  {
    id: 'place_value',
    title: 'عددنویسی و ارزش مکانی',
    chapterNumber: 2,
    iconName: 'Calculator',
    color: 'from-blue-400 to-indigo-600',
    description: 'معرفی عدد هزار، گسترده‌نویسی، مقایسه اعداد و واحد پول (ریال و تومان)',
    topics: ['معرفی عدد ۴ رقمی', 'جدول ارزش مکانی (یکی، ده تایی، صدتایی، هزارتایی)', 'واحد پول تومان و ریال', 'تقریب زدن اعداد'],
    gameId: 'place_value',
    gameTitle: 'آزمایشگاه ارزش مکانی و بانک پول',
    gameIcon: '🏦',
    gameDescription: 'ساخت اعداد ۴ رقمی با چرتکه و بلوک‌ها و تبدیل پول‌های ریال و تومان'
  },
  {
    id: 'fractions',
    title: 'کسرها',
    chapterNumber: 3,
    iconName: 'PieChart',
    color: 'from-emerald-400 to-teal-600',
    description: 'مفهوم کسر، صورت و مخرج، مقایسه کسرها و کسر روی محور اعداد',
    topics: ['مفهوم صورت و مخرج کسر', 'نمایش تصویری کسرها', 'مقایسه کسرها با مخرج یا صورت مساوی', 'کسرهای مساوی'],
    gameId: 'fraction',
    gameTitle: 'کارگاه پیتزای کسرها و محور',
    gameIcon: '🍕',
    gameDescription: 'برش زدن پیتزا، رنگ‌آمیزی اشکال هندسی و مقایسه تصویری کسرها'
  },
  {
    id: 'multiplication_division',
    title: 'ضرب و تقسیم',
    chapterNumber: 4,
    iconName: 'Grid',
    color: 'from-purple-400 to-pink-500',
    description: 'مفهوم دسته و تعداد، جدول ضرب، خاصیت جابه‌جایی و تقسیم',
    topics: ['مفهوم ضرب (دسته‌ها و عضوها)', 'جدول ضرب ۱ تا ۱۰', 'خاصیت جابه‌جایی ضرب', 'مفهوم تقسیم و دسته‌بندی'],
    gameId: 'multiplication',
    gameTitle: 'ماتریس جادویی جدول ضرب و تقسیم',
    gameIcon: '✖️',
    gameDescription: 'تمرین ریتمیک جدول ضرب، دسته‌بندی مهره‌ها و حل معماهای تقسیم'
  },
  {
    id: 'perimeter_area',
    title: 'محیط، مساحت و هندسه',
    chapterNumber: 5,
    iconName: 'Square',
    color: 'from-rose-400 to-red-500',
    description: 'محیط و مساحت، خط و زاویه، تقارن و اندازه‌گیری طول، جرم و گنجایش',
    topics: ['محاسبه محیط مربع و مستطیل', 'مفهوم مساحت با مربع‌های واحد', 'خط، نیم‌خط و پاره‌خط', 'زاویه (راست، تند، باز) و خط تقارن', 'اندازه‌گیری طول، جرم و گنجایش (کیلوگرم، گرم، لیتر)'],
    gameId: 'perimeter',
    gameTitle: 'صفحه شطرنجی محیط و مساحت',
    gameIcon: '📐',
    gameDescription: 'کشیدن ریسه دور شکل‌ها (محیط) و فرش کردن زمین با کاشی‌های رنگی (مساحت)'
  },
  {
    id: 'regrouping',
    title: 'جمع و تفریق تکنیکی',
    chapterNumber: 6,
    iconName: 'PlusCircle',
    color: 'from-cyan-400 to-blue-500',
    description: 'جمع و تفریق اعداد ۴ رقمی به روش تکنیکی (انتقال) و روش فرآیندی',
    topics: ['جمع تکنیکی با جدول ارزش مکانی', 'تفریق تکنیکی (قرض گرفتن)', 'روش فرآیندی جمع و تفریق', 'جمع و تفریق ذهنی و مسائل کاربردی'],
    gameId: 'regrouping',
    gameTitle: 'ماشین انتقال و قرض‌گرفتن تکنیکی',
    gameIcon: '➕',
    gameDescription: 'حل پله‌پله جمع و تفریق ۴ رقمی با فرستادن بسته‌های ده‌تایی و صدتایی به همسایه'
  },
  {
    id: 'statistics',
    title: 'آمار و احتمال',
    chapterNumber: 7,
    iconName: 'BarChart3',
    color: 'from-violet-400 to-purple-600',
    description: 'چوب‌خط، جدول داده‌ها، نمودار تصویری و ستونی و احتمال وقوع اتفاقات',
    topics: ['چوب‌خط و شمارش داده‌ها', 'نمودار تصویری و ستونی', 'مفهوم احتمال (حتماً، ممکن، غیرممکن)', 'چرخنده شانس'],
    gameId: 'statistics',
    gameTitle: 'آزمایشگاه چوب‌خط و چرخنده شانس',
    gameIcon: '📊',
    gameDescription: 'بسته‌بندی ۵تایی چوب‌خط‌ها، ساخت نمودار ستونی و چرخش چرخنده احتمال'
  },
  {
    id: 'advanced_multiplication',
    title: 'ضرب اعداد بزرگ‌تر',
    chapterNumber: 8,
    iconName: 'Zap',
    color: 'from-yellow-400 to-amber-600',
    description: 'ضرب در ۱۰، ۱۰۰، ۱۰۰۰ و ضرب دو رقم در یک رقم و راهبردهای حل مسئله',
    topics: ['ضرب در ۱۰ و ۱۰۰ و ۱۰۰۰', 'ضرب دو رقم در یک رقم', 'تخمین ضرب', 'راهبرد زیرمسئله و جدول حدس و آزمایش'],
    gameId: 'advanced_multiplication',
    gameTitle: 'کارخانه ضرب‌های بزرگ و سریع',
    gameIcon: '⚡',
    gameDescription: 'شعبده‌بازی با صفرهای ضرب ۱۰ و ۱۰۰ و ضرب‌های ذهنی دو رقمی'
  }
];
