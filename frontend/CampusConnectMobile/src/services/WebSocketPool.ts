import { WebSocketManager } from './WebSocketManager';

class WebSocketPool {
  private static instance: WebSocketPool | null = null;
  private managers: Map<number, WebSocketManager> = new Map();

  static getInstance(): WebSocketPool {
    if (!this.instance) this.instance = new WebSocketPool();
    return this.instance;
  }

  get(matchId: number): WebSocketManager {
    let mgr = this.managers.get(matchId);
    if (!mgr) {
      mgr = new WebSocketManager(matchId);
      this.managers.set(matchId, mgr);
    }
    return mgr;
  }

  async preconnect(matchId: number) {
    const mgr = this.get(matchId);
    // Start connection if not already started
    await mgr.start();
  }

  stop(matchId: number) {
    const mgr = this.managers.get(matchId);
    if (mgr) {
      try { mgr.stop(); } catch {}
      this.managers.delete(matchId);
    }
  }

  stopAll() {
    for (const [id, mgr] of this.managers.entries()) {
      try { mgr.stop(); } catch {}
      this.managers.delete(id);
    }
  }
}

export const webSocketPool = WebSocketPool.getInstance();
