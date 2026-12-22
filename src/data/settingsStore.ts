import { AppLanguage, type AppSettings, type AuthSession } from '../domain/models';

const STORAGE_KEYS = {
  SOUND_ENABLED: 'foler_tash.sound_enabled',
  HAPTICS_ENABLED: 'foler_tash.haptics_enabled',
  REDUCE_MOTION: 'foler_tash.reduce_motion',
  LANGUAGE: 'foler_tash.language',
  DISPLAY_NAME: 'foler_tash.display_name',
  AVATAR_ID: 'foler_tash.avatar_id',
  LAST_ROOM_ID: 'foler_tash.last_room_id',
  AUTH_SESSION: 'foler_tash.auth_session',
} as const;

function safeGet(key: string): string | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string | null) {
  try {
    if (typeof window === 'undefined') return;
    if (value === null) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

export const settingsStore = {
  getSettings(): AppSettings {
    const soundRaw = safeGet(STORAGE_KEYS.SOUND_ENABLED);
    const hapticsRaw = safeGet(STORAGE_KEYS.HAPTICS_ENABLED);
    const reduceMotionRaw = safeGet(STORAGE_KEYS.REDUCE_MOTION);
    const langRaw = safeGet(STORAGE_KEYS.LANGUAGE);
    return {
      soundEnabled: soundRaw === null ? true : soundRaw === 'true',
      hapticsEnabled: hapticsRaw === null ? true : hapticsRaw === 'true',
      reduceMotion: reduceMotionRaw === 'true',
      language: langRaw === AppLanguage.ENGLISH ? AppLanguage.ENGLISH : AppLanguage.BANGLA,
      displayName: safeGet(STORAGE_KEYS.DISPLAY_NAME) ?? '',
      avatarId: safeGet(STORAGE_KEYS.AVATAR_ID) ?? 'mango',
    };
  },

  getLastRoomId(): string | null {
    const val = safeGet(STORAGE_KEYS.LAST_ROOM_ID);
    return val && val.trim().length > 0 ? val : null;
  },

  setLastRoomId(roomId: string | null) {
    safeSet(STORAGE_KEYS.LAST_ROOM_ID, roomId && roomId.trim().length > 0 ? roomId : null);
  },

  getSession(): AuthSession | null {
    const raw = safeGet(STORAGE_KEYS.AUTH_SESSION);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<AuthSession>;
      if (!parsed.userId || !parsed.accessToken || !parsed.refreshToken) return null;
      return {
        userId: parsed.userId,
        accessToken: parsed.accessToken,
        refreshToken: parsed.refreshToken,
        email: parsed.email ?? null,
        isAnonymous: parsed.isAnonymous ?? true,
      };
    } catch {
      return null;
    }
  },

  saveSession(session: AuthSession | null) {
    safeSet(STORAGE_KEYS.AUTH_SESSION, session ? JSON.stringify(session) : null);
  },

  updateProfile(displayName: string, avatarId: string) {
    safeSet(STORAGE_KEYS.DISPLAY_NAME, displayName.trim().slice(0, 24));
    safeSet(STORAGE_KEYS.AVATAR_ID, avatarId);
  },

  setSoundEnabled(enabled: boolean) {
    safeSet(STORAGE_KEYS.SOUND_ENABLED, String(enabled));
  },

  setHapticsEnabled(enabled: boolean) {
    safeSet(STORAGE_KEYS.HAPTICS_ENABLED, String(enabled));
  },

  setReduceMotion(enabled: boolean) {
    safeSet(STORAGE_KEYS.REDUCE_MOTION, String(enabled));
  },

  setLanguage(language: AppLanguage) {
    safeSet(STORAGE_KEYS.LANGUAGE, language);
  },
};
