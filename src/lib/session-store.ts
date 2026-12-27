import { TeachBackSessionSchema, type TeachBackSession } from "@/types";

export const SESSIONS_STORAGE_KEY = "teachback:sessions:v1";
export const ACTIVE_SESSION_STORAGE_KEY = "teachback:active-session-id:v1";

function getBrowserStorage(): Storage | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function writeSessionsArray(
  storage: Storage,
  sessions: TeachBackSession[],
): void {
  try {
    storage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    // Gracefully degrade when localStorage quota is exceeded or writes are blocked.
  }
}

/**
 * Loads all persisted TeachBack sessions from localStorage, silently discarding
 * any malformed JSON or schema-invalid entries. Safe to call during SSR.
 */
export function loadAllSessions(): TeachBackSession[] {
  const storage = getBrowserStorage();
  if (!storage) {
    return [];
  }

  let raw: string | null = null;
  try {
    raw = storage.getItem(SESSIONS_STORAGE_KEY);
  } catch {
    return [];
  }

  if (!raw) {
    return [];
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    return [];
  }

  if (!Array.isArray(parsedJson)) {
    return [];
  }

  const validSessions: TeachBackSession[] = [];
  for (const entry of parsedJson) {
    const result = TeachBackSessionSchema.safeParse(entry);
    if (result.success) {
      validSessions.push(result.data);
    }
  }

  return validSessions;
}

/**
 * Validates and persists a TeachBack session, refreshes updatedAt, and marks it active.
 * Gracefully no-ops during SSR while still enforcing schema validity.
 */
export function saveSession(session: TeachBackSession): void {
  const validated = TeachBackSessionSchema.parse({
    ...session,
    updatedAt: new Date().toISOString(),
  });

  const storage = getBrowserStorage();
  if (!storage) {
    return;
  }

  const existing = loadAllSessions();
  const filtered = existing.filter((item) => item.id !== validated.id);
  const nextSessions = [validated, ...filtered];

  writeSessionsArray(storage, nextSessions);
  try {
    storage.setItem(ACTIVE_SESSION_STORAGE_KEY, validated.id);
  } catch {
    // Gracefully degrade when localStorage quota is exceeded or writes are blocked.
  }
}

/**
 * Retrieves the currently active TeachBack session, or null if none exists or on SSR.
 */
export function getActiveSession(): TeachBackSession | null {
  const storage = getBrowserStorage();
  if (!storage) {
    return null;
  }

  let activeId: string | null = null;
  try {
    activeId = storage.getItem(ACTIVE_SESSION_STORAGE_KEY);
  } catch {
    return null;
  }

  if (!activeId) {
    return null;
  }

  const sessions = loadAllSessions();
  return sessions.find((session) => session.id === activeId) ?? null;
}

/**
 * Sets or clears the active session ID in localStorage. No-ops during SSR.
 */
export function setActiveSessionId(id: string | null): void {
  const storage = getBrowserStorage();
  if (!storage) {
    return;
  }

  try {
    if (id === null) {
      storage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
      return;
    }

    storage.setItem(ACTIVE_SESSION_STORAGE_KEY, id);
  } catch {
    // Gracefully degrade when localStorage writes are blocked or quota is exceeded.
  }
}

/**
 * Deletes a persisted session by ID and clears active selection if that session was active.
 */
export function deleteSession(id: string): void {
  const storage = getBrowserStorage();
  if (!storage) {
    return;
  }

  const remaining = loadAllSessions().filter((session) => session.id !== id);
  writeSessionsArray(storage, remaining);

  try {
    const activeId = storage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    if (activeId === id) {
      storage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
    }
  } catch {
    // Gracefully degrade when localStorage access is restricted.
  }
}

/**
 * Clears all persisted TeachBack sessions and active session selection from localStorage.
 */
export function clearAllSessions(): void {
  const storage = getBrowserStorage();
  if (!storage) {
    return;
  }

  try {
    storage.removeItem(SESSIONS_STORAGE_KEY);
    storage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
  } catch {
    // Gracefully degrade when localStorage access is restricted.
  }
}
