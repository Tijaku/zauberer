import { DiscordSDK } from '@discord/embedded-app-sdk';
import type { PlayerProfile } from '@wizcord/shared';

export interface DiscordContext {
  mode: 'discord';
  sdk: DiscordSDK;
  instanceId: string;
  profile: PlayerProfile;
}

export interface MockContext {
  mode: 'mock';
  instanceId: null;
  profile: PlayerProfile;
}

export type AppContext = DiscordContext | MockContext;

const MOCK_PROFILE_KEY = 'wizcord.mock.profile.v1';
const MOCK_NAMES = ['Merlin', 'Morgana', 'Gandalf', 'Ursula', 'Arwen', 'Saruman', 'Luna', 'Draco'];

export function isDiscordFrame(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.has('frame_id') && params.has('instance_id');
}

/** In Discord, API calls must go through the mapped proxy path. */
export function apiPath(path: string): string {
  return isDiscordFrame() ? `/.proxy${path}` : path;
}

export function readMockProfile(): PlayerProfile {
  try {
    const raw = window.localStorage.getItem(MOCK_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
      if (typeof parsed.name === 'string' && parsed.name.trim()) {
        return {
          name: parsed.name.trim().slice(0, 24),
          avatarUrl: typeof parsed.avatarUrl === 'string' ? parsed.avatarUrl : null,
          discordId: null,
        };
      }
    }
  } catch {
    // Ignore storage errors (private mode, disabled storage).
  }

  return {
    name: MOCK_NAMES[Math.floor(Math.random() * MOCK_NAMES.length)] ?? 'Zauberer',
    avatarUrl: null,
    discordId: null,
  };
}

export function saveMockProfile(profile: PlayerProfile): void {
  try {
    window.localStorage.setItem(MOCK_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage errors.
  }
}

function avatarUrlFor(user: { id: string; avatar?: string | null }): string | null {
  return user.avatar
    ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128`
    : null;
}

export async function initDiscordContext(): Promise<DiscordContext> {
  const clientId = import.meta.env.VITE_DISCORD_CLIENT_ID;
  if (!clientId) {
    throw new Error('VITE_DISCORD_CLIENT_ID ist nicht gesetzt. Bitte .env prüfen.');
  }

  const sdk = new DiscordSDK(clientId);
  await sdk.ready();

  const { code } = await sdk.commands.authorize({
    client_id: clientId,
    response_type: 'code',
    scope: ['identify'],
    state: '',
    prompt: 'none',
  });

  const tokenResponse = await fetch(apiPath('/api/token'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });

  if (!tokenResponse.ok) {
    throw new Error(`Discord-Token-Austausch fehlgeschlagen (${tokenResponse.status}).`);
  }

  const { access_token: accessToken } = (await tokenResponse.json()) as {
    access_token: string;
  };

  const { user } = await sdk.commands.authenticate({ access_token: accessToken });

  return {
    mode: 'discord',
    sdk,
    instanceId: sdk.instanceId,
    profile: {
      name: user.global_name || user.username,
      avatarUrl: avatarUrlFor(user),
      discordId: user.id,
    },
  };
}
