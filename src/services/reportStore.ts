import { ReportItem, ReportAnswerRequest, IssueType } from '../types';
import { loadLocalStore, saveLocalStore } from './localPersistence';

let cachedKv: any = null;
let kvLoadAttempted = false;

async function getSafeKv() {
  if (kvLoadAttempted) return cachedKv;
  kvLoadAttempted = true;
  if (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) {
    try {
      const kvModule = await import('@vercel/kv');
      cachedKv = kvModule.kv || (kvModule as any).default?.kv || kvModule;
      return cachedKv;
    } catch (err) {
      console.warn('[ReportStore] @vercel/kv could not be loaded, using local fallback:', err);
    }
  }
  return null;
}

interface PersistedReportsSnapshot {
  items: [string, ReportItem][];
  pending: string[];
  reviewed: string[];
}

const loadedSnapshot = loadLocalStore<PersistedReportsSnapshot>('reports', {
  items: [],
  pending: [],
  reviewed: [],
});

const memoryReportsMap = new Map<string, ReportItem>(loadedSnapshot.items || []);
const memoryPendingKeys: string[] = Array.isArray(loadedSnapshot.pending) ? loadedSnapshot.pending : [];
const memoryReviewedKeys: string[] = Array.isArray(loadedSnapshot.reviewed) ? loadedSnapshot.reviewed : [];

function persistReportsSnapshot() {
  saveLocalStore('reports', {
    items: Array.from(memoryReportsMap.entries()),
    pending: memoryPendingKeys,
    reviewed: memoryReviewedKeys,
  });
}

/**
 * پاک‌سازی ایمن متن‌های ساده بدون HTML-escape کردن (React به‌صورت ذاتی در JSX از XSS جلوگیری می‌کند،
 * بنابراین escape کردن دوباره باعث نمایش کاراکترهایی مثل &lt; یا &#x2F; در رابط ادمین می‌شود).
 */
export function sanitizeText(str?: string, maxLength = 2000): string {
  if (typeof str !== 'string') return '';
  return str
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

function sanitizeKeySegment(raw: unknown, fallback = 'msg'): string {
  const cleaned = String(raw ?? '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 64);
  return cleaned || fallback;
}

export class ReportStoreService {
  async saveReport(request: ReportAnswerRequest): Promise<ReportItem> {
    const rawTs = Number(request.timestamp);
    const timestamp =
      Number.isFinite(rawTs) && rawTs > 0 && rawTs <= Date.now() + 24 * 60 * 60 * 1000
        ? Math.floor(rawTs)
        : Date.now();
    const safeMessageId = sanitizeKeySegment(request.messageId, 'msg');
    const safeSessionId = sanitizeKeySegment(request.sessionId, 'default_session');
    const key = `report:${timestamp}:${safeMessageId}`;

    const sanitizedExplanation = sanitizeText(request.explanation, 2000);
    const sanitizedQuestion = sanitizeText(request.question, 1500);
    const sanitizedAiResponse = sanitizeText(request.aiResponse, 4000);

    const reportItem: ReportItem = {
      id: key,
      sessionId: safeSessionId,
      messageId: safeMessageId,
      question: sanitizedQuestion,
      aiResponse: sanitizedAiResponse,
      issueType: request.issueType,
      explanation: sanitizedExplanation,
      userId: sanitizeText(request.userId, 128),
      timestamp,
      status: 'pending',
    };

    const kv = await getSafeKv();
    if (kv && typeof kv.set === 'function') {
      try {
        // Save report with 90-day TTL (7,776,000 seconds)
        const TTL_90_DAYS = 90 * 24 * 60 * 60;
        await kv.set(key, JSON.stringify(reportItem), { ex: TTL_90_DAYS });

        // Push key to pending list
        if (typeof kv.lpush === 'function') {
          await kv.lpush('reports:pending', key);
          if (typeof kv.ltrim === 'function') {
            await kv.ltrim('reports:pending', 0, 499); // max 500
          }
        }
      } catch (err) {
        console.warn('[ReportStore] KV save failed, falling back to local store:', err);
      }
    }

    memoryReportsMap.set(key, reportItem);
    if (!memoryPendingKeys.includes(key)) {
      memoryPendingKeys.unshift(key);
      if (memoryPendingKeys.length > 500) {
        const evicted = memoryPendingKeys.pop();
        if (evicted) memoryReportsMap.delete(evicted);
      }
    }
    persistReportsSnapshot();

    console.log(`[ReportService] New report filed (Type: ${request.issueType}, Message: ${safeMessageId})`);
    return reportItem;
  }

  async getAllReports(options: {
    status?: 'all' | 'pending' | 'reviewed';
    issueType?: IssueType | 'all';
    search?: string;
  } = {}): Promise<ReportItem[]> {
    const kv = await getSafeKv();
    let reportsList: ReportItem[] = [];

    if (kv && typeof kv.lrange === 'function') {
      try {
        const pendingKeys: string[] = (await kv.lrange('reports:pending', 0, -1)) || [];
        const reviewedKeys: string[] = (await kv.lrange('reports:reviewed', 0, -1)) || [];

        const allKeys = Array.from(new Set([...pendingKeys, ...reviewedKeys]));
        for (const k of allKeys) {
          const raw = await kv.get(k);
          if (raw) {
            const item = typeof raw === 'string' ? JSON.parse(raw) : raw;
            reportsList.push(item);
          }
        }
      } catch (err) {
        console.warn('[ReportStore] KV read failed, using local store:', err);
      }
    }

    if (reportsList.length === 0) {
      reportsList = Array.from(memoryReportsMap.values());
    }

    // Sort descending by timestamp
    reportsList.sort((a, b) => b.timestamp - a.timestamp);

    // Apply filters
    if (options.status && options.status !== 'all') {
      reportsList = reportsList.filter((r) => r.status === options.status);
    }
    if (options.issueType && options.issueType !== 'all') {
      reportsList = reportsList.filter((r) => r.issueType === options.issueType);
    }
    if (options.search && options.search.trim()) {
      const q = options.search.trim().toLowerCase();
      reportsList = reportsList.filter(
        (r) =>
          (r.question && r.question.toLowerCase().includes(q)) ||
          (r.explanation && r.explanation.toLowerCase().includes(q)) ||
          (r.userId && r.userId.toLowerCase().includes(q)) ||
          (r.aiResponse && r.aiResponse.toLowerCase().includes(q))
      );
    }

    return reportsList;
  }

  async markReviewed(reportKey: string): Promise<boolean> {
    const report = memoryReportsMap.get(reportKey);
    const kv = await getSafeKv();

    if (kv) {
      try {
        const raw = await kv.get(reportKey);
        if (raw) {
          const item: ReportItem = typeof raw === 'string' ? JSON.parse(raw) : raw;
          item.status = 'reviewed';
          item.reviewedAt = new Date().toISOString();
          await kv.set(reportKey, JSON.stringify(item));

          if (typeof kv.lrem === 'function') {
            await kv.lrem('reports:pending', 0, reportKey);
          }
          if (typeof kv.lpush === 'function') {
            await kv.lpush('reports:reviewed', reportKey);
          }
        }
      } catch (err) {
        console.warn('[ReportStore] KV markReviewed failed:', err);
      }
    }

    if (report) {
      report.status = 'reviewed';
      report.reviewedAt = new Date().toISOString();
      const pIdx = memoryPendingKeys.indexOf(reportKey);
      if (pIdx > -1) memoryPendingKeys.splice(pIdx, 1);
      if (!memoryReviewedKeys.includes(reportKey)) memoryReviewedKeys.unshift(reportKey);
      persistReportsSnapshot();
      return true;
    }
    return false;
  }

  async deleteReport(reportKey: string): Promise<boolean> {
    const kv = await getSafeKv();
    if (kv) {
      if (typeof kv.del === 'function') await kv.del(reportKey);
      if (typeof kv.lrem === 'function') {
        await kv.lrem('reports:pending', 0, reportKey);
        await kv.lrem('reports:reviewed', 0, reportKey);
      }
    } else if (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) {
      const res = await fetch(`${process.env.KV_REST_API_URL}/del/${encodeURIComponent(reportKey)}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}` },
      });
      if (!res.ok) {
        throw new Error(`Failed to delete report from KV (HTTP ${res.status})`);
      }
    }

    const deleted = memoryReportsMap.delete(reportKey);
    const pIdx = memoryPendingKeys.indexOf(reportKey);
    if (pIdx > -1) memoryPendingKeys.splice(pIdx, 1);
    const rIdx = memoryReviewedKeys.indexOf(reportKey);
    if (rIdx > -1) memoryReviewedKeys.splice(rIdx, 1);
    persistReportsSnapshot();
    return deleted;
  }

  async deleteReportsForUser(userId: string): Promise<number> {
    const cleanId = (userId || '').trim();
    if (!cleanId) return 0;
    const all = await this.getAllReports();
    const matching = all.filter((r) => r.userId === cleanId);
    for (const item of matching) {
      await this.deleteReport(item.id);
    }
    return matching.length;
  }
}

export const reportStore = new ReportStoreService();
