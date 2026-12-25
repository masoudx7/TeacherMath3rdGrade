export type ChapterId = 
  | 'patterns'
  | 'place_value'
  | 'fractions'
  | 'multiplication_division'
  | 'perimeter_area'
  | 'regrouping'
  | 'statistics'
  | 'advanced_multiplication';

export interface ChapterInfo {
  id: ChapterId;
  title: string;
  chapterNumber: number;
  iconName: string;
  color: string;
  description: string;
  topics: string[];
  gameId?: string;
  gameTitle?: string;
  gameIcon?: string;
  gameDescription?: string;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'tutor';
  text: string;
  imageUrl?: string;
  timestamp: string;
  stepByStep?: string[];
  practiceQuestion?: QuizQuestion;
  audioText?: string;
  containsNewQuestion?: boolean;
  suggestedQuestion?: string;
}

export type QuestionDifficulty = 'easy' | 'medium' | 'hard';
export type QuestionStatus = 'draft' | 'approved' | 'flagged' | 'rejected';
export type Chapter5SubTopic =
  | 'perimeter'
  | 'area'
  | 'geometry_angles_symmetry'
  | 'measurement_units';

export interface QuizQuestion {
  id: string;
  chapterId: ChapterId;
  subTopic?: Chapter5SubTopic;
  difficulty?: QuestionDifficulty;
  question: string;
  options: string[];
  correctAnswerIndex: number;
  explanation: string;
  hint: string;
  visualType?: 'fraction' | 'grid' | 'clock' | 'blocks' | 'multiplication';
  visualData?: any;
  status?: QuestionStatus;
  timesShown?: number;
  timesCorrect?: number;
  flaggedReason?: string;
  flaggedAt?: string;
  approvedAt?: string;
  createdAt?: string;
}

export interface LessonExample {
  title: string;
  problem: string;
  solution: string;
  visualCue?: string;
  keyTakeaway?: string;
}

export interface Lesson {
  id: string;
  chapterId: ChapterId;
  subTopic?: Chapter5SubTopic;
  title: string;
  lessonNumber: number;
  shortSummary: string;
  explanationText?: string;
  visualExplanation: {
    emoji: string;
    diagramTitle: string;
    description: string;
    formulaOrRule?: string;
  };
  examples?: LessonExample[];
  commonMistakes: string[];
  easyQuestions: QuizQuestion[];
  mediumQuestions: QuizQuestion[];
  hardQuestions: QuizQuestion[];
}

export interface MistakeRecord {
  id: string;
  chapterId: ChapterId;
  topic?: string;
  question: string;
  wrongAnswer: string;
  correctAnswer: string;
  explanation?: string;
  timestamp: string | number;
  resolved: boolean;
  attempts?: number;
  retryCount?: number;
}

export type SubscriptionPlanId =
  | 'free'
  | 'monthly'
  | 'quarterly'
  | 'yearly'
  | 'ai_pack_20'
  | 'ai_pack_50'
  | 'ai_pack_150';

export type BillingType = 'subscription' | 'consumable';

export interface SubscriptionInfo {
  plan: SubscriptionPlanId;
  isVip: boolean;
  expiresAt: string | null; // ISO Date string, or null if free
  startDate?: string;
  extraAiQuestions: number; // additional AI questions bought (e.g. +20 / +50 / +150 pack)
  dailyAiUsed: number;
  lastAiDate: string; // YYYY-MM-DD
}

export interface PricingPlan {
  id: SubscriptionPlanId;
  billingType: BillingType;
  creditsCount?: number;
  title: string;
  subtitle?: string;
  badge?: string;
  priceToman: number;
  priceRial: number;
  originalPriceToman?: number;
  monthlyEquivalentToman?: number;
  durationDays?: number;
  isPopular?: boolean;
  features: string[];
  ctaText: string;
  skuBazaar: string;
  skuMyket: string;
  zarinpalSku: string;
}

export interface StudentProfile {
  phoneNumber?: string;
  publicBoardId?: string;
  isLoggedIn?: boolean;
  name: string;
  avatar: string;
  stars: number;
  xp: number;
  level: number;
  streakDays: number;
  lastActiveDate?: string;
  lastDailyRewardDate?: string;
  solvedCount: number;
  unlockedBadges: string[];
  featuredBadgeId?: string;
  chapterMastery: Record<ChapterId, number>; // 0 to 100 percentage
  subTopicMastery?: Record<string, { correct: number; total: number }>;
  parentalConsentAccepted?: boolean;
  parentalConsentDate?: string;
  mistakes?: MistakeRecord[];
  subscription?: SubscriptionInfo;
  history: {
    date: string;
    chapterId: ChapterId;
    score: number;
    total: number;
    subTopic?: string;
  }[];
}

export interface ParentReportData {
  studentName: string;
  totalStars: number;
  solvedCount: number;
  streakDays: number;
  averageMastery: number;
  strongChapters: { title: string; score: number }[];
  weakChapters: { title: string; score: number }[];
  recurringMistakes: MistakeRecord[];
  teacherRecommendation: string;
  recommendedHomeGames: string[];
}

export type TimeFrame = 'weekly' | 'monthly' | 'yearly';

export interface LeaderboardUser {
  id: string;
  name: string;
  avatar: string;
  phoneNumber?: string;
  stars: number;
  level: number;
  solvedCount: number;
  weeklyStars: number;
  monthlyStars: number;
  yearlyStars: number;
  rank?: number;
  unlockedBadges: string[];
  chapterMastery: Record<string, number>;
  lastActive: string;
}

export type BadgeCategory = 'daily' | 'weekly' | 'monthly';

export interface Badge {
  id: string;
  title: string;
  description: string;
  icon: string;
  category: BadgeCategory;
  requiredStars?: number;
  requiredSolved?: number;
  requiredStreak?: number;
  requiredLevel?: number;
}

export type IssueType = 'wrong_calculation' | 'wrong_method' | 'irrelevant' | 'inappropriate';

export interface ReportAnswerRequest {
  sessionId: string;
  messageId: string;
  question: string;
  aiResponse: string;
  issueType: IssueType;
  explanation?: string;
  userId: string;
  timestamp: number;
}

export interface ReportItem extends ReportAnswerRequest {
  id: string;
  status: 'pending' | 'reviewed';
  reviewedAt?: string;
}

