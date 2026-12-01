/**
 * Ephemeral Multiplayer Presence, Movement, Customization & Chat Client
 * Connects to wss://yatai-sanctuary.onrender.com/ws (or localhost /ws) with BroadcastChannel fallback.
 */
(function (global) {
  'use strict';

  class SanctuaryPresence {
    constructor(handlers) {
      this.onPresence = handlers.onPresence || (() => {});
      this.onChat = handlers.onChat || (() => {});
      this.onInteract = handlers.onInteract || (() => {});

      this.selfId = Math.random().toString(36).slice(2, 10);
      this.selfProfile = handlers.initialProfile || {
        name: 'Traveler',
        gender: 'neutral',
        outfitColor: '#4a8a98',
        hairColor: '#241c1a',
        hat: 'auto'
      };
      this.selfPose = { x: 194, y: 202, dir: 1, walking: false, sitting: true };
      this.selfEmote = null;
      this.selfEmoteAt = 0;
      this.selfChat = null;
      this.selfChatAt = 0;

      this.mode = 'solo';
      this.ws = null;
      this.channel = null;
      this.tabPeers = new Map();
      this.lastMoveSent = 0;
      this.lastWasMoving = false;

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
          // Sync chosen profile & starting pose right on connect
          ws.send(JSON.stringify({ type: 'profile', profile: this.selfProfile }));
          ws.send(JSON.stringify(Object.assign({ type: 'move' }, this.selfPose)));
          keepAlive = window.setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send('{"type":"ping"}');
            }
          }, 25000);
        });

        ws.addEventListener('message', (event) => {
          let msg;
          try {
            msg = JSON.parse(event.data);
          } catch {
            return;
          }
          if (!msg || typeof msg !== 'object') return;

          if (msg.type === 'presence') {
            this.selfId = msg.selfId || this.selfId;
            this.onPresence({
              mode: 'live-ws',
              count: msg.count || 1,
              peers: Array.isArray(msg.peers) ? msg.peers : []
            });
          } else if (msg.type === 'chat') {
            this.onChat(msg);
          } else if (msg.type === 'interact') {
            this.onInteract(msg);
          }
        });

        ws.addEventListener('close', () => {
          if (keepAlive) window.clearInterval(keepAlive);
          this.ws = null;
          this._startTabPresence();
          if (!opened && !isRetry) {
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
        this.onPresence({ mode: 'solo', count: 1, peers: [] });
        return;
      }

      this.mode = 'local-tabs';
      const ch = new BroadcastChannel('yatai-sanctuary-v2');
      this.channel = ch;

      const publish = (kind, extra) => {
        const now = Date.now();
        ch.postMessage(
          Object.assign(
            {
              kind,
              id: this.selfId,
              x: this.selfPose.x,
              y: this.selfPose.y,
              dir: this.selfPose.dir,
              walking: this.selfPose.walking,
              sitting: this.selfPose.sitting,
              profile: this.selfProfile,
              emote: this.selfEmoteAt > now - 5000 ? this.selfEmote : null,
              chat: this.selfChatAt > now - 7500 ? this.selfChat : null
            },
            extra || {}
          )
        );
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
            x: peer.x,
            y: peer.y,
            dir: peer.dir,
            walking: peer.walking,
            sitting: peer.sitting,
            profile: peer.profile,
            emote: peer.emoteAt > now - 5000 ? peer.emote : null,
            chat: peer.chatAt > now - 7500 ? peer.chat : null
          });
        }
        this.onPresence({
          mode: peers.length > 0 ? 'local-tabs' : 'solo',
          count: 1 + peers.length,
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
        if (msg.kind === 'chat' && msg.chat) {
          this.onChat({ id: msg.id, name: msg.profile?.name || 'Traveler', text: msg.chat });
        }
        if (msg.kind === 'interact') {
          this.onInteract(msg.interact);
        }
        const prev = this.tabPeers.get(msg.id);
        this.tabPeers.set(msg.id, {
          x: msg.x,
          y: msg.y,
          dir: msg.dir,
          walking: msg.walking,
          sitting: msg.sitting,
          profile: msg.profile,
          emote: msg.emote,
          emoteAt: msg.emote ? Date.now() : (prev ? prev.emoteAt : 0),
          chat: msg.chat,
          chatAt: msg.chat ? Date.now() : (prev ? prev.chatAt : 0),
          seenAt: Date.now()
        });
        emitSnapshot();
      });

      publish('hello');
      emitSnapshot();

      this._hb = window.setInterval(() => {
        publish('ping');
        emitSnapshot();
      }, 3000);

      window.addEventListener('beforeunload', () => publish('bye'));
    }

    sendProfile(profile) {
      this.selfProfile = Object.assign({}, this.selfProfile, profile);
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'profile', profile: this.selfProfile }));
      } else if (this.channel) {
        this.channel.postMessage({
          kind: 'profile',
          id: this.selfId,
          x: this.selfPose.x,
          y: this.selfPose.y,
          dir: this.selfPose.dir,
          walking: this.selfPose.walking,
          sitting: this.selfPose.sitting,
          profile: this.selfProfile
        });
      }
    }

    sendMove(pose) {
      const now = Date.now();
      const moving = Boolean(pose.walking);
      // Send immediately when starting/stopping movement, or throttled ~16Hz while moving
      const stateChanged = moving !== this.lastWasMoving || pose.sitting !== this.selfPose.sitting;
      if (!stateChanged && !moving) return;
      if (!stateChanged && now - this.lastMoveSent < 60) return;

      this.lastMoveSent = now;
      this.lastWasMoving = moving;
      this.selfPose = {
        x: Number(pose.x.toFixed(1)),
        y: Number(pose.y.toFixed(1)),
        dir: pose.dir === -1 ? -1 : 1,
        walking: moving,
        sitting: Boolean(pose.sitting)
      };

      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify(Object.assign({ type: 'move' }, this.selfPose)));
      } else if (this.channel) {
        this.channel.postMessage({
          kind: 'move',
          id: this.selfId,
          x: this.selfPose.x,
          y: this.selfPose.y,
          dir: this.selfPose.dir,
          walking: this.selfPose.walking,
          sitting: this.selfPose.sitting,
          profile: this.selfProfile
        });
      }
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
          x: this.selfPose.x,
          y: this.selfPose.y,
          dir: this.selfPose.dir,
          walking: this.selfPose.walking,
          sitting: this.selfPose.sitting,
          profile: this.selfProfile,
          emote: emoteKey
        });
      }
    }

    sendChat(text) {
      const clean = String(text || '').trim().slice(0, 80);
      if (!clean) return;
      this.selfChat = clean;
      this.selfChatAt = Date.now();
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'chat', text: clean }));
      } else if (this.channel) {
        this.channel.postMessage({
          kind: 'chat',
          id: this.selfId,
          x: this.selfPose.x,
          y: this.selfPose.y,
          dir: this.selfPose.dir,
          walking: this.selfPose.walking,
          sitting: this.selfPose.sitting,
          profile: this.selfProfile,
          chat: clean
        });
      }
    }

    sendInteract(targetId, kind = 'wave') {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'interact', targetId, kind }));
      } else if (this.channel) {
        this.channel.postMessage({
          kind: 'interact',
          id: this.selfId,
          x: this.selfPose.x,
          y: this.selfPose.y,
          dir: this.selfPose.dir,
          walking: this.selfPose.walking,
          sitting: this.selfPose.sitting,
          profile: this.selfProfile,
          interact: {
            fromId: this.selfId,
            fromName: this.selfProfile.name,
            targetId,
            kind
          }
        });
      }
    }
  }

  global.SanctuaryPresence = SanctuaryPresence;
})(window);
