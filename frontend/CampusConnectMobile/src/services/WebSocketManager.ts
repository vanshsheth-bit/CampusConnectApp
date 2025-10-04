import { AuthManager } from './AuthManager';

const WS_BASE_URL = process.env.EXPO_PUBLIC_WS_URL || 'wss://campusconnect-backend-366k.onrender.com';

type Listener = (payload?: any) => void;

type Events = 'open' | 'close' | 'error' | 'message' | 'connecting';

export class WebSocketManager {
  private matchId: number;
  private ws: WebSocket | null = null;
  private stopped = false;
  private reconnectDelay = 1000; // start 1s
  private heartbeatTimer: any = null;
  private reconnectTimer: any = null;
  private listeners: Map<Events, Set<Listener>> = new Map();

  constructor(matchId: number) {
    this.matchId = matchId;
    ['open','close','error','message','connecting'].forEach(e => this.listeners.set(e as Events, new Set()));
  }

  on(event: Events, cb: Listener) {
    this.listeners.get(event)?.add(cb);
  }
  off(event: Events, cb: Listener) {
    this.listeners.get(event)?.delete(cb);
  }
  private emit(event: Events, payload?: any) {
    this.listeners.get(event)?.forEach(cb => {
      try { cb(payload); } catch {}
    });
  }

  async start() {
    this.stopped = false;
    await this.connect();
  }

  stop() {
    this.stopped = true;
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    if (this.heartbeatTimer) { clearInterval(this.heartbeatTimer); this.heartbeatTimer = null; }
    if (this.ws) {
      try { this.ws.close(1000, 'Manager stop'); } catch {}
      this.ws = null;
    }
  }

  async sendObj(obj: any) {
    if (this.ws && this.ws.readyState === 1) {
      try { this.ws.send(JSON.stringify(obj)); } catch {}
    }
  }

  private async connect() {
    if (this.stopped) return;
    this.emit('connecting');

    // Ensure auth is ready and build query
    await AuthManager.getInstance().waitForReady();
    const auth = await AuthManager.getInstance().getValidToken();
    if (!auth.scheme || !auth.token) {
      // try again shortly
      this.scheduleReconnect(1000);
      return;
    }
    const qs = auth.scheme === 'Bearer' ? `access=${encodeURIComponent(auth.token)}` : `token=${encodeURIComponent(auth.token)}`;
    const wsUrl = `${WS_BASE_URL}/ws/chat/${this.matchId}/?${qs}`;

    try {
      this.ws = new WebSocket(wsUrl);
    } catch (e) {
      this.scheduleReconnect();
      return;
    }

    this.ws.onopen = () => {
      this.emit('open');
      // reset backoff
      this.reconnectDelay = 1000;
      // heartbeat every 30s
      if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = setInterval(() => {
        this.sendObj({ type: 'ping' });
      }, 30000);
      // request read receipts shortly after connect
      setTimeout(() => this.sendObj({ type: 'read' }), 500);
    };

    this.ws.onclose = (ev) => {
      this.emit('close', ev);
      if (this.heartbeatTimer) { clearInterval(this.heartbeatTimer); this.heartbeatTimer = null; }
      if (!this.stopped && ev.code !== 1000) {
        this.scheduleReconnect();
      }
    };

    this.ws.onerror = (e) => {
      this.emit('error', e);
    };

    this.ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        this.emit('message', data);
      } catch {}
    };
  }

  private scheduleReconnect(delay?: number) {
    if (this.stopped) return;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    const base = delay ?? this.reconnectDelay;
    const jitter = base * 0.2;
    const randomized = Math.max(500, Math.floor(base + (Math.random() * 2 - 1) * jitter));
    this.reconnectTimer = setTimeout(() => this.connect(), randomized);
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, 30000);
  }
}
