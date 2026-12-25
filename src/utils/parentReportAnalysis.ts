import { Chapter5SubTopic, ChapterId, StudentProfile } from '../types';
import { CHAPTERS } from '../data/curriculum';

export interface ChapterProgressAnalysis {
  attemptedChaptersCount: number;
  averageAttemptedMastery: number;
  strongChapters: string[];
  developingChapters: string[];
  weakChapters: string[];
  notStartedChapters: string[];
  chapterStates: Record<
    ChapterId,
    {
      mastery: number;
      attempted: boolean;
      status: 'strong' | 'developing' | 'weak' | 'not_started';
    }
  >;
}

/**
 * Distinguishes unstarted chapters from genuinely weak chapters so parents do not see
 * misleading "needs review / weak" warnings for chapters not yet taught in the school year.
 */
export function analyzeChapterProgress(
  chapterMastery: Partial<Record<ChapterId, number>> | undefined,
  history: StudentProfile['history'] | undefined
): ChapterProgressAnalysis {
  const attemptedFromHistory = new Set<string>();
  if (Array.isArray(history)) {
    for (const item of history) {
      if (item?.chapterId) attemptedFromHistory.add(item.chapterId);
    }
  }

  const strongChapters: string[] = [];
  const developingChapters: string[] = [];
  const weakChapters: string[] = [];
  const notStartedChapters: string[] = [];
  const chapterStates = {} as ChapterProgressAnalysis['chapterStates'];

  let attemptedSum = 0;
  let attemptedChaptersCount = 0;

  for (const chapter of CHAPTERS) {
    const id = chapter.id as ChapterId;
    const rawMastery = Number(chapterMastery?.[id] ?? 0);
    const mastery = Number.isFinite(rawMastery) ? Math.max(0, Math.min(100, Math.round(rawMastery))) : 0;
    const attempted = mastery > 0 || attemptedFromHistory.has(id);

    if (!attempted) {
      notStartedChapters.push(chapter.title);
      chapterStates[id] = { mastery: 0, attempted: false, status: 'not_started' };
      continue;
    }

    attemptedChaptersCount += 1;
    attemptedSum += mastery;

    if (mastery >= 70) {
      strongChapters.push(chapter.title);
      chapterStates[id] = { mastery, attempted: true, status: 'strong' };
    } else if (mastery >= 40) {
      developingChapters.push(chapter.title);
      chapterStates[id] = { mastery, attempted: true, status: 'developing' };
    } else {
      weakChapters.push(chapter.title);
      chapterStates[id] = { mastery, attempted: true, status: 'weak' };
    }
  }

  const averageAttemptedMastery =
    attemptedChaptersCount > 0 ? Math.round(attemptedSum / attemptedChaptersCount) : 0;

  return {
    attemptedChaptersCount,
    averageAttemptedMastery,
    strongChapters,
    developingChapters,
    weakChapters,
    notStartedChapters,
    chapterStates,
  };
}

export interface Chapter5SubTopicItem {
  id: Chapter5SubTopic;
  label: string;
  correct: number;
  total: number;
  percent: number | null;
  attempted: boolean;
}

const CHAPTER_5_SUBTOPIC_META: Array<{ id: Chapter5SubTopic; label: string }> = [
  { id: 'perimeter', label: 'محیط شکل‌ها' },
  { id: 'area', label: 'مساحت و شبکه مربع' },
  { id: 'geometry_angles_symmetry', label: 'خط، زاویه و تقارن' },
  { id: 'measurement_units', label: 'اندازه‌گیری طول، جرم و گنجایش' },
];

export function computeChapter5SubTopicBreakdown(
  subTopicMastery: StudentProfile['subTopicMastery'] | undefined,
  history: StudentProfile['history'] | undefined
): Chapter5SubTopicItem[] {
  const counts: Record<Chapter5SubTopic, { correct: number; total: number }> = {
    perimeter: { correct: 0, total: 0 },
    area: { correct: 0, total: 0 },
    geometry_angles_symmetry: { correct: 0, total: 0 },
    measurement_units: { correct: 0, total: 0 },
  };

  let hasAggregatedStore = false;
  if (subTopicMastery && typeof subTopicMastery === 'object') {
    for (const meta of CHAPTER_5_SUBTOPIC_META) {
      const entry = subTopicMastery[meta.id];
      if (entry && typeof entry.total === 'number' && entry.total > 0) {
        hasAggregatedStore = true;
        counts[meta.id] = {
          correct: Math.max(0, Math.min(entry.correct, entry.total)),
          total: entry.total,
        };
      }
    }
  }

  if (!hasAggregatedStore && Array.isArray(history)) {
    for (const item of history) {
      if (item?.chapterId !== 'perimeter_area' || !item.subTopic) continue;
      if (item.subTopic in counts) {
        const key = item.subTopic as Chapter5SubTopic;
        const total = Math.max(1, Number(item.total) || 1);
        const correct = Math.max(0, Math.min(total, Number(item.score) || 0));
        counts[key].correct += correct;
        counts[key].total += total;
      }
    }
  }

  return CHAPTER_5_SUBTOPIC_META.map((meta) => {
    const stat = counts[meta.id];
    const attempted = stat.total > 0;
    return {
      id: meta.id,
      label: meta.label,
      correct: stat.correct,
      total: stat.total,
      percent: attempted ? Math.round((stat.correct / stat.total) * 100) : null,
      attempted,
    };
  });
}
