export interface DescriptiveGrade {
  label: 'خیلی خوب' | 'خوب' | 'قابل قبول' | 'نیاز به تلاش بیشتر';
  colorClass: string;
  barClass: string;
}

/**
 * ارزشیابی توصیفی رسمی دوره ابتدایی وزارت آموزش و پرورش ایران
 */
export function getDescriptiveGrade(percent: number): DescriptiveGrade {
  const safe = Math.max(0, Math.min(100, Number(percent) || 0));
  if (safe >= 85) {
    return {
      label: 'خیلی خوب',
      colorClass: 'text-emerald-800 bg-emerald-100 border-emerald-300',
      barClass: 'bg-emerald-500',
    };
  }
  if (safe >= 65) {
    return {
      label: 'خوب',
      colorClass: 'text-blue-800 bg-blue-100 border-blue-300',
      barClass: 'bg-blue-500',
    };
  }
  if (safe >= 40) {
    return {
      label: 'قابل قبول',
      colorClass: 'text-amber-800 bg-amber-100 border-amber-300',
      barClass: 'bg-amber-400',
    };
  }
  return {
    label: 'نیاز به تلاش بیشتر',
    colorClass: 'text-rose-800 bg-rose-100 border-rose-300',
    barClass: 'bg-rose-400',
  };
}
