/**
 * Ephemeral in-memory Bearer token holder for authenticated student API requests.
 * Kept strictly in JS memory (never written to localStorage or sessionStorage).
 */
let sessionBearerToken: string | null = null;
let ephemeralClientSessionId: string | null = null;

function getOrCreateClientSessionId(): string {
  if (!ephemeralClientSessionId) {
    const rand =
      typeof globalThis.crypto?.randomUUID === 'function'
        ? globalThis.crypto.randomUUID().replace(/-/g, '')
        : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    ephemeralClientSessionId = `cs_${rand}`.slice(0, 48);
  }
  return ephemeralClientSessionId;
}

export function setSessionToken(token: string | null): void {
  sessionBearerToken = token && token.trim() ? token.trim() : null;
}

export function getSessionToken(): string | null {
  return sessionBearerToken;
}

export function hasSessionToken(): boolean {
  return Boolean(sessionBearerToken);
}

export function clearSessionToken(): void {
  sessionBearerToken = null;
}

export function getAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Client-Session': getOrCreateClientSessionId(),
    ...(extra || {}),
  };
  if (sessionBearerToken) {
    headers['Authorization'] = `Bearer ${sessionBearerToken}`;
  }
  return headers;
}
