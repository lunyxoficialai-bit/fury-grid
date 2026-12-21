import type { OnlineServerStatus } from '../shared/onlineProtocol';
import { getMultiplayerHttpUrl, getOnlineConfigStatus } from './supabaseClient';

/**
 * Queries the real Colyseus server's /api/online/status endpoint for live
 * connected human player count & active rooms.
 * NEVER fabricates or guesses online player counts!
 */
export async function fetchRealOnlineStatus(): Promise<OnlineServerStatus> {
  const cfg = getOnlineConfigStatus();
  if (!cfg.multiplayerConfigured) {
    return {
      online: false,
      connectedPlayers: null,
      activeRooms: null,
      checkedAtMs: Date.now(),
      message: 'Servidor multiplayer não configurado.',
    };
  }

  const baseUrl = getMultiplayerHttpUrl();
  if (!baseUrl) {
    return {
      online: false,
      connectedPlayers: null,
      activeRooms: null,
      checkedAtMs: Date.now(),
      message: 'Endereço do servidor inválido.',
    };
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${baseUrl}/api/online/status`, {
      method: 'GET',
      signal: controller.signal,
    });
    window.clearTimeout(timer);

    if (!res.ok) {
      return {
        online: false,
        connectedPlayers: null,
        activeRooms: null,
        checkedAtMs: Date.now(),
        message: 'Servidor multiplayer indisponível no momento.',
      };
    }

    const data = (await res.json()) as { connectedPlayers?: number; activeRooms?: number };
    return {
      online: true,
      connectedPlayers:
        typeof data.connectedPlayers === 'number' && Number.isFinite(data.connectedPlayers)
          ? Math.max(0, Math.floor(data.connectedPlayers))
          : 0,
      activeRooms:
        typeof data.activeRooms === 'number' && Number.isFinite(data.activeRooms)
          ? Math.max(0, Math.floor(data.activeRooms))
          : 0,
      checkedAtMs: Date.now(),
      message: 'Servidor online',
    };
  } catch {
    return {
      online: false,
      connectedPlayers: null,
      activeRooms: null,
      checkedAtMs: Date.now(),
      message: 'Não foi possível alcançar o servidor multiplayer.',
    };
  }
}
