/**
 * Ephemeral in-memory Bearer token holder for authenticated student API requests.
 * Kept strictly in JS memory (never written to localStorage or sessionStorage).
 */
let sessionBearerToken: string | null = null;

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
  const headers: Record<string, string> = { ...(extra || {}) };
  if (sessionBearerToken) {
    headers['Authorization'] = `Bearer ${sessionBearerToken}`;
  }
  return headers;
}
