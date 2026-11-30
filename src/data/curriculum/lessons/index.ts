import { ChapterId, Lesson } from "../../../types";
import { patternsLessons } from "./patterns";
import { placeValueLessons } from "./placeValue";
import { fractionsLessons } from "./fractions";
import { multiplicationDivisionLessons } from "./multiplicationDivision";
import { perimeterAreaLessons } from "./perimeterArea";
import { regroupingLessons } from "./regrouping";
import { statisticsLessons } from "./statistics";
import { advancedMultiplicationLessons } from "./advancedMultiplication";

export const CHAPTER_LESSONS: Record<ChapterId, Lesson[]> = {
  patterns: patternsLessons,
  place_value: placeValueLessons,
  fractions: fractionsLessons,
  multiplication_division: multiplicationDivisionLessons,
  perimeter_area: perimeterAreaLessons,
  regrouping: regroupingLessons,
  statistics: statisticsLessons,
  advanced_multiplication: advancedMultiplicationLessons,
};
