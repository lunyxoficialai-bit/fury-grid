export type ConnectionState =
  | 'idle'
  | 'unconfigured'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'error';

export interface ConnectionStatusInfo {
  state: ConnectionState;
  pingMs: number | null;
  reconnectDeadlineMs: number | null;
  message: string;
}

const CONNECTION_LABELS: Record<ConnectionState, string> = {
  idle: 'Pronto para conectar',
  unconfigured: 'Servidor não configurado',
  connecting: 'Conectando...',
  connected: 'Conectado',
  reconnecting: 'Reconectando...',
  disconnected: 'Desconectado',
  error: 'Erro de conexão',
};

export function getConnectionLabel(state: ConnectionState): string {
  return CONNECTION_LABELS[state];
}

/**
 * Tracks live connection state, RTT ping, and the 20-second recovery window.
 */
export class ConnectionManager {
  private info: ConnectionStatusInfo = {
    state: 'idle',
    pingMs: null,
    reconnectDeadlineMs: null,
    message: CONNECTION_LABELS.idle,
  };
  private listeners = new Set<(info: ConnectionStatusInfo) => void>();

  getStatus(): ConnectionStatusInfo {
    return { ...this.info };
  }

  subscribe(listener: (info: ConnectionStatusInfo) => void): () => void {
    this.listeners.add(listener);
    listener(this.getStatus());
    return () => this.listeners.delete(listener);
  }

  setState(state: ConnectionState, message?: string, reconnectWindowSec?: number): void {
    this.info = {
      ...this.info,
      state,
      message: message ?? CONNECTION_LABELS[state],
      reconnectDeadlineMs:
        state === 'reconnecting' && reconnectWindowSec
          ? Date.now() + reconnectWindowSec * 1000
          : null,
    };
    this.emit();
  }

  updatePing(pingMs: number): void {
    if (!Number.isFinite(pingMs) || pingMs < 0) return;
    this.info = { ...this.info, pingMs: Math.round(pingMs) };
    this.emit();
  }

  reset(): void {
    this.info = {
      state: 'idle',
      pingMs: null,
      reconnectDeadlineMs: null,
      message: CONNECTION_LABELS.idle,
    };
    this.emit();
  }

  private emit(): void {
    const snap = this.getStatus();
    this.listeners.forEach((fn) => fn(snap));
  }
}
