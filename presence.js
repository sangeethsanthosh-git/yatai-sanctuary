/**
 * Ephemeral Anonymous Presence Client
 * Connects to a zero-PII WebSocket relay when available (localhost server.js or ?ws= / window.YATAI_WS_URL),
 * and seamlessly syncs open local tabs via BroadcastChannel in static hosting environments (e.g. GitHub Pages).
 */
(function (global) {
  'use strict';

  class SanctuaryPresence {
    constructor(onUpdate) {
      this.onUpdate = onUpdate;
      this.selfId = Math.random().toString(36).slice(2, 10);
      this.selfOutfit = Math.floor(Math.random() * 5);
      this.selfXNorm = Number((0.1 + Math.random() * 0.2).toFixed(3));
      this.selfEmote = null;
      this.selfEmoteAt = 0;

      this.mode = 'local'; // 'live-ws' | 'local-tabs' | 'solo'
      this.ws = null;
      this.channel = null;
      this.tabPeers = new Map();

      this._connect();
    }

    _resolveWsUrl() {
      const params = new URLSearchParams(window.location.search);
      const paramWs = params.get('ws');
      if (paramWs && (paramWs.startsWith('ws://') || paramWs.startsWith('wss://'))) {
        return paramWs;
      }
      if (typeof global.YATAI_WS_URL === 'string' && global.YATAI_WS_URL.trim()) {
        return global.YATAI_WS_URL.trim();
      }
      const host = window.location.hostname;
      if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.onrender.com')) {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        return `${proto}//${window.location.host}/ws`;
      }
      return 'wss://yatai-sanctuary.onrender.com/ws';
    }

    _connect() {
      const wsUrl = this._resolveWsUrl();
      if (wsUrl) {
        this._connectWebSocket(wsUrl);
      } else {
        this._startTabPresence();
      }
    }

    _connectWebSocket(wsUrl, isRetry = false) {
      try {
        const ws = new WebSocket(wsUrl);
        this.ws = ws;
        let opened = false;
        let keepAlive = null;

        ws.addEventListener('open', () => {
          opened = true;
          this.mode = 'live-ws';
          keepAlive = window.setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send('{"type":"ping"}');
            }
          }, 25000);
        });

        ws.addEventListener('message', (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg && msg.type === 'presence') {
              this.selfOutfit = msg.selfOutfit ?? this.selfOutfit;
              this.onUpdate({
                mode: 'live-ws',
                count: msg.count || 1,
                selfOutfit: this.selfOutfit,
                peers: Array.isArray(msg.peers) ? msg.peers : []
              });
            }
          } catch {
            // Ignore invalid frames
          }
        });

        ws.addEventListener('close', () => {
          if (keepAlive) window.clearInterval(keepAlive);
          this.ws = null;
          this._startTabPresence();
          if (!opened && !isRetry) {
            // Render free tier may be waking up from sleep; retry once gently
            window.setTimeout(() => {
              if (!this.ws) this._connectWebSocket(wsUrl, true);
            }, 8000);
          }
        });

        ws.addEventListener('error', () => {
          if (ws.readyState !== WebSocket.OPEN) {
            ws.close();
          }
        });
      } catch {
        this._startTabPresence();
      }
    }

    _startTabPresence() {
      if (this.channel) return;
      if (!('BroadcastChannel' in window)) {
        this.mode = 'solo';
        this.onUpdate({
          mode: 'solo',
          count: 1,
          selfOutfit: this.selfOutfit,
          peers: []
        });
        return;
      }

      this.mode = 'local-tabs';
      const ch = new BroadcastChannel('yatai-sanctuary-presence');
      this.channel = ch;

      const publish = (kind) => {
        ch.postMessage({
          kind,
          id: this.selfId,
          outfitIdx: this.selfOutfit,
          xNorm: this.selfXNorm,
          emote: this.selfEmoteAt > Date.now() - 5000 ? this.selfEmote : null
        });
      };

      const emitSnapshot = () => {
        const now = Date.now();
        const peers = [];
        for (const [id, peer] of this.tabPeers.entries()) {
          if (now - peer.seenAt > 9000) {
            this.tabPeers.delete(id);
            continue;
          }
          peers.push({
            id,
            outfitIdx: peer.outfitIdx,
            xNorm: peer.xNorm,
            emote: peer.emoteAt > now - 5000 ? peer.emote : null
          });
        }
        this.onUpdate({
          mode: peers.length > 0 ? 'local-tabs' : 'solo',
          count: 1 + peers.length,
          selfOutfit: this.selfOutfit,
          peers
        });
      };

      ch.addEventListener('message', (event) => {
        const msg = event.data;
        if (!msg || msg.id === this.selfId) return;
        if (msg.kind === 'bye') {
          this.tabPeers.delete(msg.id);
          emitSnapshot();
          return;
        }
        this.tabPeers.set(msg.id, {
          outfitIdx: msg.outfitIdx,
          xNorm: msg.xNorm,
          emote: msg.emote,
          emoteAt: msg.emote ? Date.now() : 0,
          seenAt: Date.now()
        });
        emitSnapshot();
      });

      publish('hello');
      emitSnapshot();

      this._hb = window.setInterval(() => {
        publish('ping');
        emitSnapshot();
      }, 3500);

      window.addEventListener('beforeunload', () => {
        publish('bye');
      });
    }

    sendEmote(emoteKey) {
      this.selfEmote = emoteKey;
      this.selfEmoteAt = Date.now();

      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'emote', emote: emoteKey }));
      } else if (this.channel) {
        this.channel.postMessage({
          kind: 'emote',
          id: this.selfId,
          outfitIdx: this.selfOutfit,
          xNorm: this.selfXNorm,
          emote: emoteKey
        });
      }
    }
  }

  global.SanctuaryPresence = SanctuaryPresence;
})(window);
