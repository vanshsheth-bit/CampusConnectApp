import { AuthManager } from './AuthManager';

const WS_BASE_URL = process.env.EXPO_PUBLIC_WS_URL || 'wss://campusconnect-backend-366k.onrender.com';

type Listener = (payload?: any) => void;
type Events = 'open' | 'close' | 'error' | 'message' | 'connecting';

export class WebSocketManager {
  private matchId: number;
  private ws: WebSocket | null = null;
  private stopped = false;
  private reconnectDelay = 1000;
  private heartbeatTimer: any = null;
  private reconnectTimer: any = null;
  private listeners: Map<Events, Set<Listener>> = new Map();
  private pendingQueue: any[] = [];
  private isConnecting = false;
  private lastMessageTime = 0;
  private lastReadSentAt = 0;
  
  // FIX 1: Single-flight connection protection
  private static connectingInstances = new Map<number, Promise<void>>();
  private connectionPromise: Promise<void> | null = null;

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

  // FIX 1: Prevent multiple simultaneous connections
  async start() {
    this.stopped = false;
    
    // Check if already connecting for this match
    const existing = WebSocketManager.connectingInstances.get(this.matchId);
    if (existing) {
      console.log('[WSManager] Already connecting, waiting for existing connection');
      await existing;
      return;
    }
    
    // Create new connection promise
    this.connectionPromise = this.connect();
    WebSocketManager.connectingInstances.set(this.matchId, this.connectionPromise);
    
    try {
      await this.connectionPromise;
    } finally {
      WebSocketManager.connectingInstances.delete(this.matchId);
      this.connectionPromise = null;
    }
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
    // Throttle read receipts to max 1 per second per manager
    if (obj && obj.type === 'read') {
      const now = Date.now();
      if (now - this.lastReadSentAt < 1000) {
        console.log('[WSManager] Throttling read receipt');
        return;
      }
      this.lastReadSentAt = now;
    }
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
      
      // Don't trigger new connection if already connecting
      if (!this.isConnecting && !this.stopped && !this.connectionPromise) {
        console.log('[WSManager] Attempting to connect for queued message');
        this.start();
      }
    }
  }
  
  // FIX 1B: Expose ready state for external checks
  isReady(): boolean {
    return this.ws !== null && this.ws.readyState === 1;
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

    console.log('[WSManager][connect][4] Getting fresh token for WS...');
    const auth = await AuthManager.getInstance().getFreshTokenForWS();
    console.log('[WSManager][connect][5] Got auth:', {
      scheme: auth.scheme,
      hasToken: !!auth.token,
      tokenLen: auth.token?.length || 0
    });
    if (!auth.scheme || !auth.token) {
      console.warn('[WSManager][connect][6] No auth available, scheduling reconnect');
      this.isConnecting = false;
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
      this.isConnecting = false;
      this.scheduleReconnect();
      return;
    }

    this.ws.onopen = () => {
      console.log('[WSManager][onopen] WebSocket opened successfully');
      this.isConnecting = false;
      this.emit('open');
      
      if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = setInterval(() => {
        console.log('[WSManager][heartbeat] Sending ping');
        this.sendObj({ type: 'ping' });
      }, 45000);
      
      // Flush pending queue
      try {
        while (this.pendingQueue.length > 0 && this.ws && this.ws.readyState === 1) {
          const next = this.pendingQueue.shift();
          if (next && next.type === 'read') {
            const now = Date.now();
            if (now - this.lastReadSentAt < 1000) {
              console.log('[WSManager] Throttling read receipt');
              this.pendingQueue.unshift(next);
              break;
            }
            this.lastReadSentAt = now;
          }
          try { this.ws.send(JSON.stringify(next)); } catch {}
        }
      } catch {}
      
      // Do not auto-send read receipts here; let the screen logic decide when to send.
    };

    this.ws.onclose = (ev) => {
      console.log('[WSManager][onclose] WebSocket closed:', { code: ev.code, reason: ev.reason });
      this.isConnecting = false;
      this.emit('close', ev);
      if (this.heartbeatTimer) { clearInterval(this.heartbeatTimer); this.heartbeatTimer = null; }
      if (!this.stopped && ev.code !== 1000) {
        console.log('[WSManager][onclose] Will reconnect');
        this.scheduleReconnect();
      }
    };

    this.ws.onerror = (e) => {
      console.error('[WSManager][onerror] WebSocket error:', e);
      this.isConnecting = false;
      this.emit('error', e);
    };

    this.ws.onmessage = (event) => {
      const t_received = Date.now();
      try {
        const data = JSON.parse(event.data);
        const t_parsed = Date.now();
        console.log(`[WS RECEIVE] Parsed in ${t_parsed - t_received}ms, type: ${data?.type}`);
        this.emit('message', data);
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
    this.reconnectTimer = setTimeout(() => this.start(), randomized);
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, 30000);
  }
}