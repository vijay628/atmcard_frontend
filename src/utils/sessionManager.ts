// src/utils/sessionManager.ts
import { Platform } from 'react-native';

export const SESSION_DURATION_MS = 15 * 60 * 1000; // 15 minutes active session
export const IDLE_TIMEOUT_MS = 5 * 60 * 1000;      // 5 minutes inactivity logout
const STORAGE_KEY = 'bob_atm_session_id';

export interface AuthUser {
  username: string;
  role: 'admin' | 'user';
  name: string;
}

// In-memory fallback for Expo mobile (Android/iOS)
let memorySessionId: string | null = null;

export const saveSessionId = (sessionId: string) => {
  memorySessionId = sessionId;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, sessionId);
      // Remove legacy insecure session key if still present
      window.localStorage.removeItem('bob_atm_active_session');
    } catch (err) {
      console.error('Failed to save session ID:', err);
    }
  }
};

export const getSessionId = (): string | null => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      return window.localStorage.getItem(STORAGE_KEY);
    } catch {
      return memorySessionId;
    }
  }
  return memorySessionId;
};

export const clearSessionId = () => {
  memorySessionId = null;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem('bob_atm_active_session');
    } catch (err) {
      console.error('Failed to clear session ID:', err);
    }
  }
};

export const getAuthHeaders = (includeJson = false): Record<string, string> => {
  const headers: Record<string, string> = {};
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  const sessionId = getSessionId();
  if (sessionId) {
    headers['x-session-id'] = sessionId;
  }
  return headers;
};

export const formatCountdown = (ms: number): string => {
  const safeSeconds = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};