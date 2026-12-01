/**
 * Ephemeral Multiplayer Presence, Movement, Customization & Chat Client
 * Uses a per-tab ephemeral sessionStorage ID to prevent duplicate ghosts on refresh/reconnect,
 * sends immediate 'bye' on pagehide/beforeunload, and stops BroadcastChannel when WS is active.
 */
(function (global) {
  'use strict';

  function getTabSessionId() {
    const key = 'yatai-tab-session-id';
    try {
      let id = window.sessionStorage.getItem(key);
      if (!id) {
        id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
        window.sessionStorage.setItem(key, id);
      }
      return id;
    } catch {
      return Math.random().toString(36).slice(2, 10);
    }
  }

  class SanctuaryPresence {
    constructor(handlers) {
      this.onPresence = handlers.onPresence || (() => {});
      this.onChat = handlers.onChat || (() => {});
      this.onPrivateChat = handlers.onPrivateChat || (() => {});
      this.onInteract = handlers.onInteract || (() => {});
      this.onOrderEvent = handlers.onOrderEvent || (() => {});

      this.tabId = getTabSessionId();
      this.selfId = this.tabId;
      this.selfProfile = handlers.initialProfile || {
        name: 'Traveler',
        gender: 'neutral',
        outfitColor: '#4a8a98',
        hairColor: '#241c1a',
        hat: 'auto'
      };
      this.selfPose = { x: 194, y: 202, dir: 1, yaw: Math.PI - 0.35, walking: false, sitting: true };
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
      this._retryTimer = null;
      this._hb = null;
      this._unloading = false;

      this._bindUnloadHandlers();
      this._connect();
    }

    _bindUnloadHandlers() {
      const leaveCleanly = () => {
        this._unloading = true;
        if (this._retryTimer) {
          window.clearTimeout(this._retryTimer);
          this._retryTimer = null;
        }
        if (this.ws) {
          try {
            if (this.ws.readyState === WebSocket.OPEN) {
              this.ws.send('{"type":"bye"}');
            }
            this.ws.close(1000, 'bye');
          } catch {
            // Ignore close errors during unload
          }
          this.ws = null;
        }
        if (this.channel) {
          try {
            this.channel.postMessage({ kind: 'bye', id: this.tabId });
          } catch {
            // Ignore
          }
        }
      };

      window.addEventListener('pagehide', leaveCleanly);
      window.addEventListener('beforeunload', leaveCleanly);
    }

    _resolveWsUrl() {
      const params = new URLSearchParams(window.location.search);
      const paramWs = params.get('ws');
      let baseUrl = null;
      if (paramWs && (paramWs.startsWith('ws://') || paramWs.startsWith('wss://'))) {
        baseUrl = paramWs;
      } else if (typeof global.YATAI_WS_URL === 'string' && global.YATAI_WS_URL.trim()) {
        baseUrl = global.YATAI_WS_URL.trim();
      } else {
        const host = window.location.hostname;
        if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.onrender.com')) {
          const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
          baseUrl = `${proto}//${window.location.host}/ws`;
        } else {
          baseUrl = 'wss://yatai-sanctuary.onrender.com/ws';
        }
      }

      const sep = baseUrl.includes('?') ? '&' : '?';
      return `${baseUrl}${sep}tab=${encodeURIComponent(this.tabId)}`;
    }

    _connect() {
      if (this._unloading) return;
      const wsUrl = this._resolveWsUrl();
      if (wsUrl) {
        this._connectWebSocket(wsUrl);
      } else {
        this._startTabPresence();
      }
    }

    _stopTabPresence() {
      if (this._hb) {
        window.clearInterval(this._hb);
        this._hb = null;
      }
      if (this.channel) {
        try {
          this.channel.postMessage({ kind: 'bye', id: this.tabId });
          this.channel.close();
        } catch {
          // Ignore
        }
        this.channel = null;
      }
      this.tabPeers.clear();
    }

    _connectWebSocket(wsUrl, isRetry = false) {
      if (this._unloading) return;
      if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
        return;
      }

      try {
        const ws = new WebSocket(wsUrl);
        this.ws = ws;
        let opened = false;
        let keepAlive = null;

        ws.addEventListener('open', () => {
          if (this._unloading) {
            ws.close(1000, 'bye');
            return;
          }
          opened = true;
          this.mode = 'live-ws';
          this._stopTabPresence();

          ws.send(JSON.stringify({ type: 'profile', profile: this.selfProfile }));
          ws.send(JSON.stringify(Object.assign({ type: 'move' }, this.selfPose)));

          keepAlive = window.setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send('{"type":"ping"}');
            }
          }, 15000);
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
          } else if (msg.type === 'private_chat') {
            this.onPrivateChat(msg);
          } else if (msg.type === 'interact') {
            this.onInteract(msg);
          } else if (msg.type === 'order_started' || msg.type === 'order_rejected' || msg.type === 'order_ready') {
            this.onOrderEvent(msg);
          }
        });

        ws.addEventListener('close', () => {
          if (keepAlive) window.clearInterval(keepAlive);
          if (this.ws === ws) this.ws = null;
          if (this._unloading) return;

          this._startTabPresence();
          if (!isRetry) {
            if (this._retryTimer) window.clearTimeout(this._retryTimer);
            this._retryTimer = window.setTimeout(() => {
              this._retryTimer = null;
              if (!this.ws && !this._unloading) {
                this._connectWebSocket(wsUrl, true);
              }
            }, opened ? 4000 : 8000);
          }
        });

        ws.addEventListener('error', () => {
          if (ws.readyState !== WebSocket.OPEN) {
            try { ws.close(); } catch {}
          }
        });
      } catch {
        this._startTabPresence();
      }
    }

    _startTabPresence() {
      if (this.channel || this._unloading) return;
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
              id: this.tabId,
              x: this.selfPose.x,
              y: this.selfPose.y,
              dir: this.selfPose.dir,
              yaw: this.selfPose.yaw,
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
            yaw: peer.yaw,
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
        if (!msg || msg.id === this.tabId) return;
        if (msg.kind === 'bye') {
          this.tabPeers.delete(msg.id);
          emitSnapshot();
          return;
        }
        if (msg.kind === 'chat' && msg.chat) {
          this.onChat({ id: msg.id, name: msg.profile?.name || 'Traveler', text: msg.chat });
        }
        if (msg.kind === 'private_chat' && msg.privateChat) {
          if (msg.privateChat.targetId === this.tabId || msg.privateChat.fromId === this.tabId) {
            this.onPrivateChat(msg.privateChat);
          }
        }
        if (msg.kind === 'interact') {
          this.onInteract(msg.interact);
        }
        const prev = this.tabPeers.get(msg.id);
        this.tabPeers.set(msg.id, {
          x: msg.x,
          y: msg.y,
          dir: msg.dir,
          yaw: Number.isFinite(msg.yaw) ? msg.yaw : (msg.dir === -1 ? Math.PI * 0.5 : -Math.PI * 0.5),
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
    }

    sendProfile(profile) {
      this.selfProfile = Object.assign({}, this.selfProfile, profile);
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'profile', profile: this.selfProfile }));
      } else if (this.channel) {
        this.channel.postMessage({
          kind: 'profile',
          id: this.tabId,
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
      const yawVal = Number.isFinite(pose.yaw) ? Number(pose.yaw.toFixed(2)) : (this.selfPose.yaw || 0);
      const yawChanged = Math.abs(yawVal - (this.selfPose.yaw || 0)) > 0.08;
      const stateChanged = moving !== this.lastWasMoving || pose.sitting !== this.selfPose.sitting || yawChanged;
      if (!stateChanged && !moving) return;
      if (!stateChanged && now - this.lastMoveSent < 60) return;

      this.lastMoveSent = now;
      this.lastWasMoving = moving;
      this.selfPose = {
        x: Number(pose.x.toFixed(1)),
        y: Number(pose.y.toFixed(1)),
        dir: pose.dir === -1 ? -1 : 1,
        yaw: yawVal,
        walking: moving,
        sitting: Boolean(pose.sitting)
      };

      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify(Object.assign({ type: 'move' }, this.selfPose)));
      } else if (this.channel) {
        this.channel.postMessage({
          kind: 'move',
          id: this.tabId,
          x: this.selfPose.x,
          y: this.selfPose.y,
          dir: this.selfPose.dir,
          yaw: this.selfPose.yaw,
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
          id: this.tabId,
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
          id: this.tabId,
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

    sendPrivateChat(targetId, text) {
      const clean = String(text || '').trim().slice(0, 120);
      if (!targetId || !clean) return false;
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'private_chat', targetId, text: clean }));
        return true;
      }
      if (this.channel) {
        const payload = {
          fromId: this.tabId,
          fromName: this.selfProfile.name,
          targetId,
          text: clean
        };
        this.channel.postMessage({
          kind: 'private_chat',
          id: this.tabId,
          x: this.selfPose.x,
          y: this.selfPose.y,
          dir: this.selfPose.dir,
          walking: this.selfPose.walking,
          sitting: this.selfPose.sitting,
          profile: this.selfProfile,
          privateChat: payload
        });
        this.onPrivateChat(payload);
        return true;
      }
      return false;
    }

    sendOrder(itemId) {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'order', itemId }));
        return true;
      }
      return false;
    }

    sendInteract(targetId, kind = 'wave') {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'interact', targetId, kind }));
      } else if (this.channel) {
        this.channel.postMessage({
          kind: 'interact',
          id: this.tabId,
          x: this.selfPose.x,
          y: this.selfPose.y,
          dir: this.selfPose.dir,
          walking: this.selfPose.walking,
          sitting: this.selfPose.sitting,
          profile: this.selfProfile,
          interact: {
            fromId: this.tabId,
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
