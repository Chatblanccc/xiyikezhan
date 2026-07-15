import type { AdminSession } from '../types/admin';

export const SESSION_STORAGE_KEY = 'xiyi.admin.session.v1';
export const SESSION_EXPIRED_EVENT = 'xiyi:session-expired';

export function readStoredSession(): AdminSession | null {
  try {
    const value = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    return value ? (JSON.parse(value) as AdminSession) : null;
  } catch {
    return null;
  }
}
