import type { PlayerProfile } from '@wizcord/shared';

const PROFILE_KEY = 'wizcord.profile.v1';
const DEFAULT_NAMES = ['Merlin', 'Morgana', 'Gandalf', 'Ursula', 'Arwen', 'Saruman', 'Luna', 'Draco'];

export function readProfile(): PlayerProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
      if (typeof parsed.name === 'string' && parsed.name.trim()) {
        return {
          name: parsed.name.trim().slice(0, 24),
          avatarUrl: typeof parsed.avatarUrl === 'string' ? parsed.avatarUrl : null,
        };
      }
    }
  } catch {
    // Ignore storage errors (private mode, disabled storage).
  }

  return {
    name: DEFAULT_NAMES[Math.floor(Math.random() * DEFAULT_NAMES.length)] ?? 'Zauberer',
    avatarUrl: null,
  };
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage errors.
  }
}
