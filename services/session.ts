const SESSION_KEY = 'finodiv_session';

/**
 * The signed-in person on this device. `token` is the bearer token the server
 * issued at login; the backend works out who you are from it, so the user id
 * here is only for display and links.
 */
export interface Session {
  userId: string;
  email: string;
  token: string;
}

export function getSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Session>;
    // Sessions saved before tokens existed are not valid any more.
    if (!parsed?.userId || !parsed.token) return null;
    return { userId: parsed.userId, email: parsed.email ?? '', token: parsed.token };
  } catch {
    return null;
  }
}

/** The current session token, or an empty string when signed out. */
export const sessionToken = () => getSession()?.token ?? '';

export function saveSession(session: Session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}
