import { Client } from '@colyseus/sdk';
import type { Room } from '@colyseus/sdk';
import {
  ONLINE_RECONNECT_WINDOW_SEC,
  ONLINE_ROOM_NAME,
} from '../shared/onlineProtocol';
import type {
  OnlineInputPayload,
  OnlineRoomSnapshot,
} from '../shared/onlineProtocol';
import { getFreshAccessToken } from './AuthSystem';
import { ConnectionManager } from './ConnectionManager';
import { getOnlineConfigStatus } from './supabaseClient';

/**
 * Real Colyseus WebSocket client authenticated with Supabase session JWTs.
 * Supports:
 *  - Authenticated quick-match join (no anonymous/unauthenticated access)
 *  - Live 20 Hz server-authoritative snapshot stream
 *  - Real RTT ping measurement
 *  - Automatic 20-second reconnection recovery using Colyseus reconnectionToken
 *  - Zero fake players, zero simulated rooms
 */
export class MultiplayerClient {
  private client: Client | null = null;
  private room: Room | null = null;
  private lastReconnectionToken: string | null = null;
  private pingTimerId: number | null = null;
  private reconnecting = false;
  private intentionallyLeaving = false;

  public readonly connection = new ConnectionManager();
  private snapshotListeners = new Set<(snap: OnlineRoomSnapshot) => void>();
  private errorListeners = new Set<(msg: string) => void>();

  onSnapshot(listener: (snap: OnlineRoomSnapshot) => void): () => void {
    this.snapshotListeners.add(listener);
    return () => this.snapshotListeners.delete(listener);
  }

  onError(listener: (msg: string) => void): () => void {
    this.errorListeners.add(listener);
    return () => this.errorListeners.delete(listener);
  }

  getSessionId(): string | null {
    return this.room?.sessionId ?? null;
  }

  getRoomId(): string | null {
    return this.room?.roomId ?? null;
  }

  private emitError(msg: string): void {
    this.errorListeners.forEach((fn) => fn(msg));
  }

  private ensureClient(): Client | null {
    const cfg = getOnlineConfigStatus();
    if (!cfg.multiplayerConfigured || !cfg.multiplayerUrl) {
      this.connection.setState('unconfigured', 'VITE_MULTIPLAYER_URL não configurada.');
      return null;
    }
    if (!this.client) {
      this.client = new Client(cfg.multiplayerUrl);
    }
    return this.client;
  }

  private bindRoomEvents(room: Room): void {
    this.room = room;
    this.lastReconnectionToken = room.reconnectionToken ?? null;
    this.connection.setState('connected', 'Conectado à sala oficial');

    room.onMessage('state', (snap: OnlineRoomSnapshot) => {
      this.snapshotListeners.forEach((fn) => fn(snap));
    });

    room.onMessage('pong', (payload: { clientTimeMs?: number }) => {
      if (typeof payload?.clientTimeMs === 'number') {
        const rtt = Math.max(1, Date.now() - payload.clientTimeMs);
        this.connection.updatePing(rtt);
      }
    });

    room.onMessage('server_error', (payload: { message?: string }) => {
      if (payload?.message) {
        this.emitError(payload.message);
      }
    });

    room.onLeave(async () => {
      this.stopPingLoop();
      if (this.intentionallyLeaving) {
        this.intentionallyLeaving = false;
        this.room = null;
        this.lastReconnectionToken = null;
        this.connection.setState('disconnected', 'Saiu da partida');
        return;
      }

      if (this.lastReconnectionToken && !this.reconnecting) {
        await this.tryReconnect();
      } else {
        this.connection.setState('disconnected', 'Conexão perdida com o servidor');
      }
    });

    room.onError((code, message) => {
      this.emitError(message || `Erro WebSocket (código ${code})`);
    });

    this.startPingLoop();
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    const sendPing = () => {
      if (this.room) {
        try {
          this.room.send('ping', { clientTimeMs: Date.now() });
        } catch {
          // Ignore transient closed socket error
        }
      }
    };
    sendPing();
    this.pingTimerId = window.setInterval(sendPing, 2500);
  }

  private stopPingLoop(): void {
    if (this.pingTimerId !== null) {
      window.clearInterval(this.pingTimerId);
      this.pingTimerId = null;
    }
  }

  /** Connects to a real public Quick Match room using the player's verified Supabase JWT */
  async joinQuickMatch(): Promise<{ ok: boolean; message: string }> {
    const cfg = getOnlineConfigStatus();
    if (!cfg.supabaseConfigured || !cfg.multiplayerConfigured) {
      const msg = 'Serviços online ainda não configurados neste ambiente.';
      this.connection.setState('unconfigured', msg);
      return { ok: false, message: msg };
    }

    const token = await getFreshAccessToken();
    if (!token) {
      const msg = 'Você precisa entrar com sua conta para jogar online.';
      this.connection.setState('error', msg);
      return { ok: false, message: msg };
    }

    const client = this.ensureClient();
    if (!client) {
      return { ok: false, message: 'Servidor multiplayer não configurado.' };
    }

    await this.leaveRoom();
    this.intentionallyLeaving = false;
    this.connection.setState('connecting', 'Autenticando e entrando na sala...');

    try {
      const room = await client.joinOrCreate(ONLINE_ROOM_NAME, { accessToken: token });
      this.bindRoomEvents(room);
      return { ok: true, message: 'Conectado à partida rápida!' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível conectar ao servidor multiplayer.';
      this.connection.setState('error', msg);
      return { ok: false, message: msg };
    }
  }

  /** Attempts automatic reconnection within the server's 20-second recovery window */
  private async tryReconnect(): Promise<void> {
    const client = this.ensureClient();
    const token = this.lastReconnectionToken;
    if (!client || !token) {
      this.connection.setState('disconnected', 'Conexão perdida');
      return;
    }

    this.reconnecting = true;
    const deadline = Date.now() + ONLINE_RECONNECT_WINDOW_SEC * 1000;
    this.connection.setState(
      'reconnecting',
      'Conexão perdida — tentando reconectar...',
      ONLINE_RECONNECT_WINDOW_SEC,
    );

    while (Date.now() < deadline && !this.intentionallyLeaving) {
      try {
        const room = await client.reconnect(token);
        this.reconnecting = false;
        this.bindRoomEvents(room);
        return;
      } catch {
        await new Promise((r) => setTimeout(r, 1800));
      }
    }

    this.reconnecting = false;
    this.room = null;
    this.lastReconnectionToken = null;
    this.connection.setState('disconnected', 'Tempo de reconexão esgotado.');
  }

  sendInput(payload: OnlineInputPayload): void {
    if (!this.room) return;
    try {
      this.room.send('input', payload);
    } catch {
      // Dropped packets are handled naturally by the next 20 Hz tick
    }
  }

  async leaveRoom(): Promise<void> {
    this.stopPingLoop();
    if (!this.room) return;
    this.intentionallyLeaving = true;
    const prev = this.room;
    this.room = null;
    this.lastReconnectionToken = null;
    try {
      await prev.leave(true);
    } catch {
      // Ignore already-closed errors
    }
    this.intentionallyLeaving = false;
    this.connection.setState('idle', 'Desconectado da sala');
  }
}
