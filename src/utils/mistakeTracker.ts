import { MistakeRecord, ChapterId } from '../types';

export const MISTAKES_STORAGE_KEY = 'math_tutor_user_mistakes_v1';
const ACTIVE_PROFILE_STORAGE_KEY = 'math_tutor_3rd_profile_v4';
const MAX_LOCAL_MISTAKES = 100;

function normalizeMistakeUserId(userId?: string): string {
  if (!userId) return 'guest';
  const cleaned = String(userId).trim().replace(/[^\w+]/g, '');
  if (!cleaned || cleaned === 'default_user' || cleaned === 'guest_student' || cleaned === 'guest') {
    return 'guest';
  }
  return cleaned;
}

export function getMistakesStorageKey(userId?: string): string {
  const scope = normalizeMistakeUserId(userId);
  return `${MISTAKES_STORAGE_KEY}:${scope}`;
}

export function getActiveMistakeUserId(): string {
  try {
    if (typeof localStorage === 'undefined') return 'guest_student';
    const raw = localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY);
    if (!raw) return 'guest_student';
    const parsed = JSON.parse(raw);
    if (parsed?.isLoggedIn && typeof parsed?.phoneNumber === 'string' && parsed.phoneNumber.trim()) {
      return parsed.phoneNumber.trim();
    }
  } catch {
    // ignore malformed profile storage
  }
  return 'guest_student';
}

export function normalizeQuestionKey(question: string): string {
  return String(question || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .toLowerCase();
}

/**
 * Migrates legacy unscoped mistake entries strictly into the guest bucket
 * so old shared browser entries are never leaked into a newly signed-in sibling account.
 */
function migrateLegacyGuestBucketIfNeeded(storageKey: string): void {
  if (typeof localStorage === 'undefined') return;
  const guestKey = getMistakesStorageKey('guest');
  if (storageKey !== guestKey) return;
  try {
    if (localStorage.getItem(guestKey) !== null) return;
    const legacyRaw = localStorage.getItem(MISTAKES_STORAGE_KEY);
    if (!legacyRaw) return;
    const parsed = JSON.parse(legacyRaw);
    if (Array.isArray(parsed)) {
      localStorage.setItem(guestKey, JSON.stringify(parsed.slice(0, MAX_LOCAL_MISTAKES)));
    }
    localStorage.removeItem(MISTAKES_STORAGE_KEY);
  } catch {
    // ignore migration errors
  }
}

export function loadMistakesForUser(userId?: string): MistakeRecord[] {
  if (typeof localStorage === 'undefined') return [];
  const storageKey = getMistakesStorageKey(userId);
  migrateLegacyGuestBucketIfNeeded(storageKey);
  try {
    const saved = localStorage.getItem(storageKey);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMistakesForUser(mistakes: MistakeRecord[], userId?: string): void {
  if (typeof localStorage === 'undefined') return;
  const storageKey = getMistakesStorageKey(userId);
  try {
    localStorage.setItem(storageKey, JSON.stringify(mistakes.slice(0, MAX_LOCAL_MISTAKES)));
  } catch (e) {
    console.error('Error persisting user mistakes:', e);
  }
}

export interface MergedMistakesResult {
  merged: MistakeRecord[];
  idsToResolveOnServer: string[];
  changed: boolean;
}

/**
 * Bidirectionally merges local and remote mistake lists keyed by normalized question text.
 * - Preserves `resolved: true` across devices unless the opposite side has a strictly newer
 *   unresolved re-attempt timestamp.
 * - Adopts the remote record's ID so subsequent resolve calls match server records cleanly.
 * - Returns server IDs that were resolved locally while still unresolved remotely.
 */
export function mergeMistakeRecords(
  localItems: MistakeRecord[],
  remoteRawItems: any[]
): MergedMistakesResult {
  const byQuestion = new Map<string, MistakeRecord>();
  const idsToResolveOnServer: string[] = [];

  for (const item of localItems) {
    if (!item?.question) continue;
    byQuestion.set(normalizeQuestionKey(item.question), item);
  }

  let changed = false;

  for (const rm of remoteRawItems) {
    if (!rm || !rm.question) continue;
    const qKey = normalizeQuestionKey(String(rm.question));
    const remoteTimestamp =
      typeof rm.timestamp === 'number'
        ? rm.timestamp
        : Date.parse(rm.timestamp || '') || 0;
    const remoteId = String(
      rm.id || `mstk_srv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    );
    const remoteResolved = Boolean(rm.resolved);
    const remoteRecord: MistakeRecord = {
      id: remoteId,
      chapterId: (rm.chapterId as ChapterId) || 'patterns',
      question: String(rm.question),
      wrongAnswer: String(rm.wrongAnswer ?? rm.userAnswer ?? ''),
      correctAnswer: String(rm.correctAnswer ?? ''),
      explanation: String(rm.explanation || 'پاسخ نادرست ثبت‌شده؛ برای مرور دوباره حل کن.'),
      timestamp: remoteTimestamp || Date.now(),
      resolved: remoteResolved,
      attempts: typeof rm.attempts === 'number' ? rm.attempts : 1,
      retryCount: typeof rm.retryCount === 'number' ? rm.retryCount : 0,
    };

    const existing = byQuestion.get(qKey);
    if (!existing) {
      byQuestion.set(qKey, remoteRecord);
      changed = true;
      continue;
    }

    const localTs =
      typeof existing.timestamp === 'number'
        ? existing.timestamp
        : Date.parse(String(existing.timestamp || '')) || 0;
    const remoteTs =
      typeof remoteRecord.timestamp === 'number'
        ? remoteRecord.timestamp
        : Date.parse(String(remoteRecord.timestamp || '')) || 0;
    let nextResolved = existing.resolved;

    if (remoteResolved && !existing.resolved) {
      // Respect remote resolution unless student explicitly re-failed this question later on this device
      nextResolved = localTs > remoteTs ? false : true;
    } else if (existing.resolved && !remoteResolved) {
      // Respect local resolution unless remote has a strictly newer re-attempt
      if (remoteTs > localTs) {
        nextResolved = false;
      } else {
        nextResolved = true;
        idsToResolveOnServer.push(remoteId);
      }
    }

    const mergedItem: MistakeRecord = {
      ...existing,
      id: remoteId,
      chapterId:
        existing.chapterId || remoteRecord.chapterId,
      wrongAnswer:
        localTs >= remoteTs
          ? existing.wrongAnswer || remoteRecord.wrongAnswer
          : remoteRecord.wrongAnswer || existing.wrongAnswer,
      correctAnswer: existing.correctAnswer || remoteRecord.correctAnswer,
      explanation:
        rm.explanation && (!existing.explanation || existing.explanation.startsWith('پاسخ نادرست'))
          ? remoteRecord.explanation
          : existing.explanation || remoteRecord.explanation,
      timestamp: Math.max(localTs, remoteTs),
      resolved: nextResolved,
      attempts: Math.max(existing.attempts || 1, remoteRecord.attempts || 1),
      retryCount: Math.max(existing.retryCount || 0, remoteRecord.retryCount || 0),
    };

    if (
      mergedItem.id !== existing.id ||
      mergedItem.resolved !== existing.resolved ||
      mergedItem.attempts !== existing.attempts ||
      mergedItem.retryCount !== existing.retryCount ||
      mergedItem.timestamp !== localTs
    ) {
      changed = true;
    }

    byQuestion.set(qKey, mergedItem);
  }

  const toEpochMs = (ts: string | number | undefined): number => {
    if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
    return Date.parse(String(ts || '')) || 0;
  };

  const merged = Array.from(byQuestion.values())
    .sort((a, b) => toEpochMs(b.timestamp) - toEpochMs(a.timestamp))
    .slice(0, MAX_LOCAL_MISTAKES);

  return { merged, idsToResolveOnServer, changed };
}

export const addMistakeInstant = (
  chapterId: ChapterId | string,
  question: string,
  wrongAnswer: string,
  correctAnswer: string,
  explanation: string = 'پاسخ نادرست در تمرین یا بازی؛ نیاز به مرور مجدد دارد.',
  explicitUserId?: string
) => {
  if (!question) return;
  try {
    const resolvedUserId = explicitUserId ?? getActiveMistakeUserId();
    const storageKey = getMistakesStorageKey(resolvedUserId);
    const list = loadMistakesForUser(resolvedUserId);

    const qKey = normalizeQuestionKey(question);
    const existingIdx = list.findIndex((m) => normalizeQuestionKey(m.question) === qKey);
    if (existingIdx >= 0) {
      list[existingIdx] = {
        ...list[existingIdx],
        wrongAnswer,
        correctAnswer,
        explanation: explanation || list[existingIdx].explanation,
        attempts: (list[existingIdx].attempts || 1) + 1,
        timestamp: Date.now(),
        resolved: false,
      };
    } else {
      const newRecord: MistakeRecord = {
        id: 'mstk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        chapterId: (chapterId as ChapterId) || 'patterns',
        question,
        wrongAnswer,
        correctAnswer,
        explanation,
        timestamp: Date.now(),
        resolved: false,
        attempts: 1,
        retryCount: 0,
      };
      list.unshift(newRecord);
    }

    saveMistakesForUser(list, resolvedUserId);
    if (typeof window !== 'undefined') {
      const event =
        typeof CustomEvent === 'function'
          ? new CustomEvent('mistake-added', { detail: { storageKey } })
          : new Event('mistake-added');
      window.dispatchEvent(event);
    }
  } catch (e) {
    console.error('Error recording instant mistake:', e);
  }
};
