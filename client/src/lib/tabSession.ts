const TAB_PLAYER_ID_KEY = 'iradi_tab_player_id';
const TAB_NICKNAME_KEY = 'iradi_tab_nickname';
const TAB_ROOM_CODE_KEY = 'iradi_tab_room_code';
const LEGACY_LOCAL_KEY = 'iradi_session_v1';

let memoryFallbackPlayerId: string | null = null;

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

/**
 * Purges legacy localStorage session key once so cross-tab collisions never recur.
 * Cosmetic user preferences (like sound mute) remain unaffected.
 */
export function purgeLegacyLocalSession(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(LEGACY_LOCAL_KEY);
    }
  } catch {
    // ignore storage restriction
  }
}

export function getOrCreateTabPlayerId(): string {
  purgeLegacyLocalSession();
  try {
    if (typeof sessionStorage !== 'undefined') {
      const existing = sessionStorage.getItem(TAB_PLAYER_ID_KEY);
      if (existing && existing.length >= 8) {
        return existing;
      }
      const created = generateUuid();
      sessionStorage.setItem(TAB_PLAYER_ID_KEY, created);
      return created;
    }
  } catch {
    // fallback in memory if sessionStorage disabled
  }
  if (!memoryFallbackPlayerId) {
    memoryFallbackPlayerId = generateUuid();
  }
  return memoryFallbackPlayerId;
}

export function loadTabNickname(): string {
  try {
    if (typeof sessionStorage !== 'undefined') {
      return sessionStorage.getItem(TAB_NICKNAME_KEY) ?? '';
    }
  } catch {
    // ignore
  }
  return '';
}

export function saveTabNickname(nickname: string): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(TAB_NICKNAME_KEY, nickname.trim());
    }
  } catch {
    // ignore
  }
}

export function loadTabRoomCode(): string | null {
  try {
    if (typeof sessionStorage !== 'undefined') {
      const code = sessionStorage.getItem(TAB_ROOM_CODE_KEY);
      return code && code.trim().length >= 4 ? code.trim().toUpperCase() : null;
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveTabRoomCode(roomCode: string): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(TAB_ROOM_CODE_KEY, roomCode.trim().toUpperCase());
    }
  } catch {
    // ignore
  }
}

export function clearTabRoomCode(): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(TAB_ROOM_CODE_KEY);
    }
  } catch {
    // ignore
  }
}
