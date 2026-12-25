/**
 * Server-Side User & Progress Store with Conflict Resolution
 * سازگار با Vercel KV / Redis / Express Server
 */

import { StudentProfile } from '../types';
import { getTehranDateKey } from '../utils/tehranDate';
import { loadLocalStore, saveLocalStore } from './localPersistence';

const MAX_INIT_STARS = 500;
const MAX_INIT_XP = 5000;
const MAX_INIT_SOLVED = 300;
const MAX_INIT_STREAK = 30;

const MAX_STARS_DELTA_PER_SYNC = 250;
const MAX_XP_DELTA_PER_SYNC = 2500;
const MAX_SOLVED_DELTA_PER_SYNC = 150;
const MAX_STREAK_DELTA_PER_SYNC = 30;
const MAX_HISTORY_ITEMS = 200;

export interface SyncDelta {
  stars?: number;
  xp?: number;
  level?: number;
  streakDays?: number;
  solvedCount?: number;
  unlockedBadges?: string[];
  chapterMastery?: Record<string, number>;
  clientTimestamp?: number;
}

export interface StoredUserProfile extends StudentProfile {
  userId: string;
  maskedPhone: string;
  createdAt: string;
  updatedAt: string;
  serverVersion: number;
}

export interface IUserStore {
  getProfile(userId: string): Promise<StoredUserProfile | null>;
  saveProfile(profile: StoredUserProfile): Promise<StoredUserProfile>;
  deleteProfile(userId: string): Promise<boolean>;
  syncProgress(userId: string, clientProfile: StudentProfile): Promise<{ mergedProfile: StoredUserProfile; conflictResolved: boolean }>;
}

/**
 * کلید ماسک کردن شماره تلفن برای حفظ حریم خصوصی کودک در گزارش‌های عمومی
 */
export function maskPhoneNumber(phone: string): string {
  if (!phone || phone.length < 11) return '۰۹***';
  return phone.slice(0, 4) + '***' + phone.slice(phone.length - 4);
}

function toSafeInt(val: unknown, fallback = 0, min = 0): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, n);
}

function mergeHistoryLists(
  existingHistory: StudentProfile['history'],
  clientHistory: StudentProfile['history']
): StudentProfile['history'] {
  const combined = [...existingHistory, ...clientHistory];
  const seen = new Set<string>();
  const deduped: StudentProfile['history'] = [];

  for (const item of combined) {
    if (!item || !item.chapterId) continue;
    const score = toSafeInt(item.score, 0, 0);
    const total = Math.max(1, toSafeInt(item.total, 1, 1));
    const date = String(item.date || '').trim().slice(0, 32);
    const subTopic = item.subTopic ? String(item.subTopic).trim().slice(0, 48) : undefined;
    const key = `${date}|${item.chapterId}|${score}|${total}|${subTopic || ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push({
      date,
      chapterId: item.chapterId,
      score: Math.min(score, total),
      total,
      ...(subTopic ? { subTopic } : {}),
    });
  }

  return deduped.slice(-MAX_HISTORY_ITEMS);
}

function mergeSubTopicMastery(
  existingMap?: Record<string, { correct: number; total: number }>,
  clientMap?: Record<string, { correct: number; total: number }>
): Record<string, { correct: number; total: number }> | undefined {
  if (!existingMap && !clientMap) return undefined;
  const merged: Record<string, { correct: number; total: number }> = {};
  const keys = new Set([
    ...Object.keys(existingMap || {}),
    ...Object.keys(clientMap || {}),
  ]);

  for (const key of keys) {
    const cleanKey = String(key).trim().slice(0, 48);
    if (!cleanKey) continue;
    const a = existingMap?.[key];
    const b = clientMap?.[key];
    const total = Math.max(toSafeInt(a?.total, 0), toSafeInt(b?.total, 0));
    const correct = Math.min(total, Math.max(toSafeInt(a?.correct, 0), toSafeInt(b?.correct, 0)));
    merged[cleanKey] = { correct, total };
  }

  return Object.keys(merged).length > 0 ? merged : undefined;
}

/**
 * پیاده‌سازی ذخیره‌سازی ابری و محلی با استراتژی تطبیق و حل تعارض (Conflict Resolution)
 * قوانین حل تعارض برای دانش‌آموز:
 * ۱. ستاره‌ها، امتیاز و سوالات حل‌شده: ماکزیمم با سقف جهش مجاز در هر همگام‌سازی (ضدتقلب).
 * ۲. مدال‌های بازشده: اجتماع دو مجموعه (Union Set).
 * ۳. تسلط بر فصل‌ها (Mastery): به‌روزرسانی با آخرین وضعیت واقعی تاریخچه دانش‌آموز.
 * ۴. روزهای پیاپی (Streak): صعودی با سقف ایمن.
 */
export class MemoryOrKvUserStore implements IUserStore {
  private inMemoryDb = new Map<string, StoredUserProfile>(
    loadLocalStore<[string, StoredUserProfile][]>('users', [])
  );

  private persistUsers(): void {
    saveLocalStore('users', Array.from(this.inMemoryDb.entries()));
  }

  private isKvAvailable(): boolean {
    return Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);
  }

  async getProfile(userId: string): Promise<StoredUserProfile | null> {
    const cleanId = userId.trim();

    if (this.isKvAvailable()) {
      try {
        const res = await fetch(`${process.env.KV_REST_API_URL}/get/user:profile:${cleanId}`, {
          headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}` }
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.result) {
            const parsed = typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
            // Normalize legacy hashedPhone -> maskedPhone transparently
            if (parsed && !parsed.maskedPhone && parsed.hashedPhone) {
              parsed.maskedPhone = parsed.hashedPhone;
              delete parsed.hashedPhone;
            }
            return parsed;
          }
        }
      } catch (err) {
        console.warn('[Vercel KV] Error fetching profile, falling back to memory:', err);
      }
    }

    const mem = this.inMemoryDb.get(cleanId) || null;
    if (mem && !mem.maskedPhone && (mem as any).hashedPhone) {
      mem.maskedPhone = (mem as any).hashedPhone;
      delete (mem as any).hashedPhone;
    }
    return mem;
  }

  async saveProfile(profile: StoredUserProfile): Promise<StoredUserProfile> {
    const cleanId = profile.userId.trim();
    const cleaned: StoredUserProfile = { ...profile };
    delete (cleaned as any).hashedPhone;
    delete (cleaned as any).scannedImagesCount;
    cleaned.updatedAt = new Date().toISOString();
    cleaned.serverVersion = (cleaned.serverVersion || 0) + 1;

    if (this.isKvAvailable()) {
      try {
        await fetch(`${process.env.KV_REST_API_URL}/set/user:profile:${cleanId}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(cleaned)
        });
      } catch (err) {
        console.warn('[Vercel KV] Error saving profile, falling back to memory:', err);
      }
    }

    this.inMemoryDb.set(cleanId, cleaned);
    this.persistUsers();
    return cleaned;
  }

  async deleteProfile(userId: string): Promise<boolean> {
    const cleanId = userId.trim();
    if (this.isKvAvailable()) {
      const res = await fetch(`${process.env.KV_REST_API_URL}/del/user:profile:${cleanId}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}` }
      });
      if (!res.ok) {
        throw new Error(`Failed to delete profile from KV (HTTP ${res.status})`);
      }
    }
    const deleted = this.inMemoryDb.delete(cleanId);
    this.persistUsers();
    return deleted;
  }

  /**
   * الگوریتم هوشمند حل تعارض همگام‌سازی (Two-Way Smart Sync) با محافظت ضدتقلب
   */
  async syncProgress(userId: string, clientProfile: StudentProfile): Promise<{ mergedProfile: StoredUserProfile; conflictResolved: boolean }> {
    const existing = await this.getProfile(userId);
    const nowIso = new Date().toISOString();
    const todayTehran = getTehranDateKey();

    if (!existing) {
      const safeStars = Math.min(MAX_INIT_STARS, toSafeInt(clientProfile.stars, 0));
      const safeXp = Math.min(MAX_INIT_XP, toSafeInt(clientProfile.xp, 0));
      const safeSolved = Math.min(MAX_INIT_SOLVED, toSafeInt(clientProfile.solvedCount, 0));
      const safeStreak = Math.min(MAX_INIT_STREAK, toSafeInt(clientProfile.streakDays, 1, 1));
      const derivedLevel = Math.max(1, Math.floor(safeXp / 100) + 1);

      const safeMastery: Record<string, number> = {};
      if (clientProfile.chapterMastery) {
        for (const [chId, rawVal] of Object.entries(clientProfile.chapterMastery)) {
          safeMastery[chId] = Math.min(100, Math.max(0, Math.round(Number(rawVal) || 0)));
        }
      }

      const safeInitialSub = {
        plan: 'free' as const,
        isVip: false,
        expiresAt: null,
        extraAiQuestions: 0,
        dailyAiUsed: Math.max(0, Math.min(7, toSafeInt(clientProfile.subscription?.dailyAiUsed, 0))),
        lastAiDate: clientProfile.subscription?.lastAiDate || todayTehran,
      };

      const rawClient: any = { ...clientProfile };
      delete rawClient.hashedPhone;
      delete rawClient.scannedImagesCount;

      const newStored: StoredUserProfile = {
        ...rawClient,
        stars: safeStars,
        xp: safeXp,
        level: derivedLevel,
        solvedCount: safeSolved,
        streakDays: safeStreak,
        chapterMastery: safeMastery as any,
        history: mergeHistoryLists([], Array.isArray(clientProfile.history) ? clientProfile.history : []),
        subTopicMastery: mergeSubTopicMastery(undefined, clientProfile.subTopicMastery),
        subscription: safeInitialSub,
        userId,
        maskedPhone: maskPhoneNumber(clientProfile.phoneNumber || userId),
        createdAt: nowIso,
        updatedAt: nowIso,
        serverVersion: 0,
      };
      const savedProfile = await this.saveProfile(newStored);
      return { mergedProfile: savedProfile, conflictResolved: false };
    }

    const existingStars = toSafeInt(existing.stars, 0);
    const existingXp = toSafeInt(existing.xp, 0);
    const existingSolved = toSafeInt(existing.solvedCount, 0);
    const existingStreak = toSafeInt(existing.streakDays, 1, 1);

    const clientStars = toSafeInt(clientProfile.stars, existingStars);
    const clientXp = toSafeInt(clientProfile.xp, existingXp);
    const clientSolved = toSafeInt(clientProfile.solvedCount, existingSolved);
    const clientStreak = toSafeInt(clientProfile.streakDays, existingStreak, 1);

    // صعودی اما با سقف ایمن هر همگام‌سازی جهت جلوگیری از جعل امتیاز نجومی
    const mergedStars = Math.min(Math.max(existingStars, clientStars), existingStars + MAX_STARS_DELTA_PER_SYNC);
    const mergedXp = Math.min(Math.max(existingXp, clientXp), existingXp + MAX_XP_DELTA_PER_SYNC);
    const mergedLevel = Math.max(existing.level || 1, Math.floor(mergedXp / 100) + 1);
    const mergedSolved = Math.min(Math.max(existingSolved, clientSolved), existingSolved + MAX_SOLVED_DELTA_PER_SYNC);
    const mergedStreak = Math.min(Math.max(existingStreak, clientStreak), existingStreak + MAX_STREAK_DELTA_PER_SYNC);

    // اجتماع مدال‌های کسب‌شده
    const badgeSet = new Set<string>([
      ...(Array.isArray(existing.unlockedBadges) ? existing.unlockedBadges : []),
      ...(Array.isArray(clientProfile.unlockedBadges)
        ? clientProfile.unlockedBadges.filter((b): b is string => typeof b === 'string' && b.length <= 64)
        : []),
    ]);
    const mergedBadges = Array.from(badgeSet).slice(0, 120);

    // ادغام بدون تکرار تاریخچه + محافظت از عقب‌گرد تسلط فصل‌ها
    const clientHistory = Array.isArray(clientProfile.history) ? clientProfile.history : [];
    const existingHistory = Array.isArray(existing.history) ? existing.history : [];
    const isClientHistoryNewerOrEqual = clientHistory.length >= existingHistory.length;

    const mergedMastery: Record<string, number> = { ...(existing.chapterMastery || {}) };
    if (clientProfile.chapterMastery) {
      for (const [chId, rawVal] of Object.entries(clientProfile.chapterMastery)) {
        const clamped = Math.min(100, Math.max(0, Math.round(Number(rawVal) || 0)));
        if (isClientHistoryNewerOrEqual) {
          mergedMastery[chId] = clamped;
        } else if (mergedMastery[chId] === undefined) {
          mergedMastery[chId] = clamped;
        }
      }
    }

    const mergedHistory = mergeHistoryLists(existingHistory, clientHistory);
    const mergedSubTopics = mergeSubTopicMastery(existing.subTopicMastery, clientProfile.subTopicMastery);

    // وضعیت اشتراک همیشه فقط از سرور مدیریت می‌شود
    const mergedSubscription = existing.subscription || {
      plan: 'free',
      isVip: false,
      expiresAt: null,
      extraAiQuestions: 0,
      dailyAiUsed: 0,
      lastAiDate: todayTehran,
    };

    const sanitizedBase: any = { ...existing };
    delete sanitizedBase.hashedPhone;
    delete sanitizedBase.scannedImagesCount;

    const mergedProfile: StoredUserProfile = {
      ...sanitizedBase,
      maskedPhone: existing.maskedPhone || maskPhoneNumber(existing.phoneNumber || userId),
      name: clientProfile.name || existing.name,
      avatar: clientProfile.avatar || existing.avatar,
      stars: mergedStars,
      xp: mergedXp,
      level: mergedLevel,
      solvedCount: mergedSolved,
      streakDays: mergedStreak,
      lastActiveDate: clientProfile.lastActiveDate || existing.lastActiveDate,
      lastDailyRewardDate: clientProfile.lastDailyRewardDate || existing.lastDailyRewardDate,
      unlockedBadges: mergedBadges,
      chapterMastery: mergedMastery as any,
      ...(mergedSubTopics ? { subTopicMastery: mergedSubTopics } : {}),
      history: mergedHistory,
      subscription: mergedSubscription,
      updatedAt: nowIso,
      serverVersion: existing.serverVersion || 0,
    };

    const savedMerged = await this.saveProfile(mergedProfile);
    return { mergedProfile: savedMerged, conflictResolved: true };
  }
}

export const userStore = new MemoryOrKvUserStore();
