/**
 * تاریخ و ساعت رسمی ایران (Asia/Tehran — UTC+03:30)
 * برای هماهنگی کامل بین مرورگر دانش‌آموز و سرور (سهمیه روزانه، تمرین روزانه، جدول برترین‌ها و پاداش)
 */

const TEHRAN_TIMEZONE = 'Asia/Tehran';
const TEHRAN_OFFSET_MS = (3 * 60 + 30) * 60 * 1000;

export function getTehranDateKey(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: TEHRAN_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);

    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;

    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fallback to fixed +03:30 offset if Intl timezone data is unavailable
  }

  const shifted = new Date(date.getTime() + TEHRAN_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTehranYesterdayDateKey(date: Date = new Date()): string {
  const prev = new Date(date.getTime() - 24 * 60 * 60 * 1000);
  return getTehranDateKey(prev);
}

export function getTehranMonthKey(date: Date = new Date()): string {
  return getTehranDateKey(date).slice(0, 7); // YYYY-MM
}

export function getTehranWeekKey(date: Date = new Date()): string {
  const [yStr, mStr, dStr] = getTehranDateKey(date).split('-');
  const utcDate = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr)));
  const dayNum = utcDate.getUTCDay() || 7; // ISO Monday=1 .. Sunday=7
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utcDate.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utcDate.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getTehranNextMidnightIso(date: Date = new Date()): string {
  const shiftedMs = date.getTime() + TEHRAN_OFFSET_MS;
  const shifted = new Date(shiftedMs);
  const nextMidnightShiftedUtcMs = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate() + 1,
    0,
    0,
    0,
    0
  );
  return new Date(nextMidnightShiftedUtcMs - TEHRAN_OFFSET_MS).toISOString();
}
