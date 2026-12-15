import { AppNotification, ChatMessage, InterestRequest } from '../../shared/types';
import { getActiveAuthToken } from './authSession';

export type RealtimeEvent =
  | { type: 'auth:ok'; payload: { uid: string } }
  | { type: 'interest:received'; payload: InterestRequest }
  | { type: 'interest:updated'; payload: InterestRequest }
  | { type: 'notification:created'; payload: AppNotification }
  | { type: 'chat:message'; payload: ChatMessage };

type EventListener = (event: RealtimeEvent) => void;

class RealtimeClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<EventListener>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;
  private hasConnectedOnce = false;
  private activeUid: string | null = null;
  private disposed = false;

  connect(uid: string) {
    if (this.activeUid === uid && this.ws && this.ws.readyState === WebSocket.OPEN) {
      return;
    }
    this.activeUid = uid;
    this.disposed = false;
    this.reconnectAttempt = 0;
    this.hasConnectedOnce = false;
    this.openSocket();
  }

  disconnect() {
    this.disposed = true;
    this.activeUid = null;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore close errors
      }
      this.ws = null;
    }
  }

  subscribe(listener: EventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private async openSocket() {
    if (this.disposed || !this.activeUid) return;
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }

    const token = await getActiveAuthToken();
    if (!token || this.disposed) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    try {
      const socket = new WebSocket(wsUrl);
      this.ws = socket;

      socket.addEventListener('open', () => {
        this.hasConnectedOnce = true;
        this.reconnectAttempt = 0;
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'auth', token }));
        }
      });

      socket.addEventListener('message', (event) => {
        try {
          const parsed = JSON.parse(String(event.data)) as RealtimeEvent;
          if (!parsed || typeof parsed.type !== 'string') return;
          for (const listener of this.listeners) {
            listener(parsed);
          }
        } catch {
          // ignore malformed frames
        }
      });

      socket.addEventListener('close', () => {
        if (this.ws === socket) {
          this.ws = null;
        }
        if (!this.disposed && this.activeUid) {
          // On static hosts (e.g. GitHub Pages) there is no /ws backend; stop retrying after 2 failures
          if (!this.hasConnectedOnce && this.reconnectAttempt >= 2) {
            return;
          }
          const delay = Math.min(8000, 1000 * Math.pow(1.6, this.reconnectAttempt));
          this.reconnectAttempt += 1;
          this.reconnectTimer = setTimeout(() => {
            this.openSocket();
          }, delay);
        }
      });

      socket.addEventListener('error', () => {
        // close listener handles reconnect cleanly
      });
    } catch {
      // Fallback gracefully if WebSocket constructor fails
    }
  }
}

export const realtimeClient = new RealtimeClient();
