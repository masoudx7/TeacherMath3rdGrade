import { loadLocalStore, saveLocalStore } from '../services/localPersistence';

export interface Mistake {
  id: string;
  userId: string;
  question: string;
  userAnswer: string;
  correctAnswer: string;
  timestamp: string;
  resolved: boolean;
  chapterId?: string;
  wrongAnswer?: string;
  explanation?: string;
  attempts?: number;
  retryCount?: number;
}

let cachedKv: any = null;
let kvAttempted = false;

async function getSafeKv() {
  if (kvAttempted) return cachedKv;
  kvAttempted = true;

  if (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) {
    try {
      const kvModule = await import('@vercel/kv');
      cachedKv = kvModule.kv || (kvModule as any).default?.kv || kvModule;
      return cachedKv;
    } catch (e) {
      console.warn('[mistakeStore] Failed to load KV client dynamically:', e);
    }
  }
  return null;
}

const loadedMistakes = loadLocalStore<[string, Mistake[]][]>('mistakes', []);
const inMemoryMistakes = new Map<string, Mistake[]>(Array.isArray(loadedMistakes) ? loadedMistakes : []);
const keyLocks = new Map<string, Promise<unknown>>();

function persistMistakesSnapshot() {
  saveLocalStore('mistakes', Array.from(inMemoryMistakes.entries()));
}

function generateMistakeId(): string {
  const rand =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${Date.now()}_${rand}`;
}

/**
 * صف‌بندی اتمیک درخواست‌های هم‌زمان روی هر کلید کاربر تا از race condition و گم‌شدن اشتباهات جلوگیری شود
 */
async function withKeyLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = keyLocks.get(key) || Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => gate);
  keyLocks.set(key, chained);

  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (keyLocks.get(key) === chained) {
      keyLocks.delete(key);
    }
  }
}

export const saveMistake = async (
  userId: string,
  mistake: Omit<Mistake, 'id' | 'timestamp' | 'resolved'>
): Promise<Mistake> => {
  const key = `mistakes:${userId}`;
  return withKeyLock(key, async () => {
    const newMistake: Mistake = {
      ...mistake,
      id: generateMistakeId(),
      timestamp: new Date().toISOString(),
      resolved: false,
    };

    const kv = await getSafeKv();
    if (kv && typeof kv.get === 'function' && typeof kv.set === 'function') {
      try {
        const current = (await kv.get(key)) || [];
        const updated = [newMistake, ...(Array.isArray(current) ? current : [])].slice(0, 50);
        await kv.set(key, updated);
        return newMistake;
      } catch (err) {
        console.warn('[KV] Error saving mistake, falling back to local storage:', err);
      }
    }

    if (typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(`local_${key}`);
        const current: Mistake[] = raw ? JSON.parse(raw) : [];
        const updated = [newMistake, ...current].slice(0, 50);
        localStorage.setItem(`local_${key}`, JSON.stringify(updated));
      } catch {
        // ignore
      }
    } else {
      const current = inMemoryMistakes.get(key) || [];
      inMemoryMistakes.set(key, [newMistake, ...current].slice(0, 50));
      persistMistakesSnapshot();
    }

    return newMistake;
  });
};

export const getMistakes = async (userId: string): Promise<Mistake[]> => {
  const key = `mistakes:${userId}`;
  const kv = await getSafeKv();
  if (kv && typeof kv.get === 'function') {
    try {
      const stored = await kv.get(key);
      if (Array.isArray(stored)) return stored;
    } catch (err) {
      console.warn('[KV] Error getting mistakes:', err);
    }
  }

  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(`local_${key}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  return inMemoryMistakes.get(key) || [];
};

export const resolveMistake = async (userId: string, mistakeId: string): Promise<number> => {
  const key = `mistakes:${userId}`;
  return withKeyLock(key, async () => {
    const kv = await getSafeKv();
    if (kv && typeof kv.get === 'function' && typeof kv.set === 'function') {
      try {
        const current = (await kv.get(key)) || [];
        if (Array.isArray(current)) {
          const updated = current.map((m: Mistake) =>
            m.id === mistakeId ? { ...m, resolved: true } : m
          );
          await kv.set(key, updated);
          return updated.filter((m: Mistake) => m.resolved).length;
        }
      } catch (err) {
        console.warn('[KV] Error resolving mistake:', err);
      }
    }

    if (typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(`local_${key}`);
        const current: Mistake[] = raw ? JSON.parse(raw) : [];
        const updated = current.map((m) =>
          m.id === mistakeId ? { ...m, resolved: true } : m
        );
        localStorage.setItem(`local_${key}`, JSON.stringify(updated));
        return updated.filter((m) => m.resolved).length;
      } catch {
        return 0;
      }
    }

    const current = inMemoryMistakes.get(key) || [];
    const updated = current.map((m) => (m.id === mistakeId ? { ...m, resolved: true } : m));
    inMemoryMistakes.set(key, updated);
    persistMistakesSnapshot();
    return updated.filter((m) => m.resolved).length;
  });
};

export const deleteMistakesForUser = async (userId: string): Promise<void> => {
  const key = `mistakes:${userId}`;
  return withKeyLock(key, async () => {
    const kv = await getSafeKv();
    if (kv && typeof kv.del === 'function') {
      await kv.del(key);
    } else if (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) {
      const res = await fetch(`${process.env.KV_REST_API_URL}/del/${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}` },
      });
      if (!res.ok) {
        throw new Error(`Failed to delete mistakes from KV (HTTP ${res.status})`);
      }
    }
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(`local_${key}`);
      } catch {
        // ignore
      }
    }
    inMemoryMistakes.delete(key);
    persistMistakesSnapshot();
  });
};
