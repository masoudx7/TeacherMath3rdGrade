import { StudentProfile } from '../../src/types';

export function makeStudentProfile(overrides: Partial<StudentProfile> = {}): StudentProfile {
  return {
    name: 'سارا',
    avatar: 'owl',
    stars: 0,
    xp: 0,
    level: 1,
    streakDays: 1,
    solvedCount: 0,
    scannedImagesCount: 0,
    unlockedBadges: [],
    chapterMastery: {
      patterns: 0,
      place_value: 0,
      fractions: 0,
      multiplication_division: 0,
      perimeter_area: 0,
      regrouping: 0,
      statistics: 0,
      advanced_multiplication: 0,
    },
    history: [],
    ...overrides,
  };
}
