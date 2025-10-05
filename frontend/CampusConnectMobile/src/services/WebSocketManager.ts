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
  private pendingQueue: any[] = [];
  private isConnecting = false; // Track connection attempts
  private lastMessageTime = 0; // Track last successful message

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
    // If socket is open, send immediately; otherwise buffer and flush on open
    if (this.ws && this.ws.readyState === 1) {
      try { 
        this.ws.send(JSON.stringify(obj)); 
        this.lastMessageTime = Date.now();
        console.log('[WSManager] Sent message type:', obj.type);
      } catch (err) {
        console.error('[WSManager] Send failed:', err);
        this.pendingQueue.push(obj);
      }
    } else {
      console.log('[WSManager] Socket not ready, queueing message type:', obj.type);
      this.pendingQueue.push(obj);
      
      // If not connecting yet, try to connect
      if (!this.isConnecting && !this.stopped) {
        console.log('[WSManager] Attempting to connect for queued message');
        this.connect();
      }
    }
  }

  private async connect() {
    if (this.stopped) {
      console.log('[WSManager][connect] Stopped, aborting');
      return;
    }
    
    if (this.isConnecting) {
      console.log('[WSManager][connect] Already connecting, skipping');
      return;
    }
    
    this.isConnecting = true;
    console.log('[WSManager][connect][1] Starting connection for match:', this.matchId);
    this.emit('connecting');

    console.log('[WSManager][connect][2] Waiting for AuthManager...');
    await AuthManager.getInstance().waitForReady();
    console.log('[WSManager][connect][3] AuthManager ready');

    console.log('[WSManager][connect][4] Getting valid token...');
    const auth = await AuthManager.getInstance().getValidToken();
    console.log('[WSManager][connect][5] Got auth:', {
      scheme: auth.scheme,
      hasToken: !!auth.token,
      tokenLen: auth.token?.length || 0
    });
    if (!auth.scheme || !auth.token) {
      console.warn('[WSManager][connect][6] No auth available, scheduling reconnect');
      this.scheduleReconnect(1000);
      return;
    }
    const qs = auth.scheme === 'Bearer'
      ? `access=${encodeURIComponent(auth.token)}`
      : `token=${encodeURIComponent(auth.token)}`;
    const wsUrl = `${WS_BASE_URL}/ws/chat/${this.matchId}/?${qs}`;
    console.log('[WSManager][connect][7] Connecting to:', wsUrl.substring(0, 100) + '...');

    try {
      this.ws = new WebSocket(wsUrl);
      console.log('[WSManager][connect][8] WebSocket object created');
    } catch (e) {
      console.error('[WSManager][connect][ERROR] WebSocket creation failed:', e);
      this.scheduleReconnect();
      return;
    }

    this.ws.onopen = () => {
      console.log('[WSManager][onopen] WebSocket opened successfully');
      this.isConnecting = false; // Reset connecting flag
      this.emit('open');
      // reset backoff
      this.reconnectDelay = 1000;
      // heartbeat every 45s (was 30s) to reduce concurrent requests
      if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = setInterval(() => {
        console.log('[WSManager][heartbeat] Sending ping');
        this.sendObj({ type: 'ping' });
      }, 45000);
      // Flush any queued outbound messages immediately
      try {
        while (this.pendingQueue.length > 0 && this.ws && this.ws.readyState === 1) {
          const next = this.pendingQueue.shift();
          try { this.ws.send(JSON.stringify(next)); } catch {}
        }
      } catch {}
      // Request read receipts shortly after connect (smaller delay)
      setTimeout(() => {
        console.log('[WSManager] Requesting read receipts');
        this.sendObj({ type: 'read' });
      }, 200);
    };

    this.ws.onclose = (ev) => {
      console.log('[WSManager][onclose] WebSocket closed:', { code: ev.code, reason: ev.reason });
      this.isConnecting = false; // Reset connecting flag
      this.emit('close', ev);
      if (this.heartbeatTimer) { clearInterval(this.heartbeatTimer); this.heartbeatTimer = null; }
      if (!this.stopped && ev.code !== 1000) {
        console.log('[WSManager][onclose] Will reconnect');
        this.scheduleReconnect();
      }
    };

    this.ws.onerror = (e) => {
      console.error('[WSManager][onerror] WebSocket error:', e);
      this.emit('error', e);
    };

    this.ws.onmessage = (event) => {
      const t_received = Date.now();
      console.log(`[WS RECEIVE] Got message at: ${t_received}`);
      try {
        const data = JSON.parse(event.data);
        const t_parsed = Date.now();
        console.log(`[WS RECEIVE] Parsed in ${t_parsed - t_received}ms, type: ${data?.type}`);
        this.emit('message', data);
        const t_emitted = Date.now();
        console.log(`[WS RECEIVE] Emitted in ${t_emitted - t_parsed}ms (total: ${t_emitted - t_received}ms)`);
      } catch (err) {
        console.error('[WSManager][onmessage] Parse error:', err);
      }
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
