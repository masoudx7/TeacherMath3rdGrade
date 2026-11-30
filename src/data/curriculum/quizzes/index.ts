import { QuizQuestion } from "../../../types";
import { patternsQuizzes } from "./patterns";
import { placeValueQuizzes } from "./placeValue";
import { fractionsQuizzes } from "./fractions";
import { multiplicationDivisionQuizzes } from "./multiplicationDivision";
import { perimeterAreaQuizzes } from "./perimeterArea";
import { regroupingQuizzes } from "./regrouping";
import { statisticsQuizzes } from "./statistics";
import { advancedMultiplicationQuizzes } from "./advancedMultiplication";

export const SAMPLE_QUIZZES: Record<string, QuizQuestion[]> = {
  patterns: patternsQuizzes,
  place_value: placeValueQuizzes,
  fractions: fractionsQuizzes,
  multiplication_division: multiplicationDivisionQuizzes,
  perimeter_area: perimeterAreaQuizzes,
  regrouping: regroupingQuizzes,
  statistics: statisticsQuizzes,
  advanced_multiplication: advancedMultiplicationQuizzes,
};
