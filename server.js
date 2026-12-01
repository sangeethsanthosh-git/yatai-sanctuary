/**
 * Yatai Sanctuary — Zero-Data Multiplayer Presence, Movement, Customization & Chat Relay
 * Zero external dependencies. Keeps only anonymous in-memory session state while connected;
 * discards everything immediately on disconnect.
 */
'use strict';

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT || 8765);
const ROOT = __dirname;

const ALLOWED_EMOTES = new Set(['tea', 'rain', 'calm', 'cat', 'wave']);
const ALLOWED_GENDERS = new Set(['neutral', 'feminine', 'masculine']);
const ALLOWED_HATS = new Set(['auto', 'none', 'straw', 'beanie', 'ribbon', 'cap']);
const DEFAULT_COLORS = ['#d6604e', '#4a8a98', '#daa848', '#846ca6', '#609a70', '#c96f8b'];
const MENU_ITEMS = {
  hojicha: 'Roasted Hojicha Tea',
  matcha: 'Warm Matcha Latte',
  yuzu: 'Ginger Yuzu Tea',
  ramune: 'Iced Ramune Soda',
  ramen: 'Shoyu Ramen Bowl',
  takoyaki: 'Takoyaki (6pc)',
  taiyaki: 'Taiyaki Red Bean',
  nikuman: 'Steamed Pork Bun',
  mochi: 'Matcha Mochi'
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

// In-memory only: socket -> ephemeral player state
const clients = new Map();

function sanitizeText(raw, maxLen) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLen);
}

function sanitizeHex(raw, fallback) {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.trim())) {
    return raw.trim().toLowerCase();
  }
  return fallback;
}

function sanitizeProfile(raw, existing) {
  const base = existing || {
    name: 'Traveler',
    gender: 'neutral',
    outfitColor: DEFAULT_COLORS[Math.floor(Math.random() * DEFAULT_COLORS.length)],
    hairColor: '#241c1a',
    hat: 'auto'
  };
  if (!raw || typeof raw !== 'object') return base;
  const name = sanitizeText(raw.name, 14) || base.name;
  const gender = ALLOWED_GENDERS.has(raw.gender) ? raw.gender : base.gender;
  const outfitColor = sanitizeHex(raw.outfitColor, base.outfitColor);
  const hairColor = sanitizeHex(raw.hairColor, base.hairColor);
  const hat = ALLOWED_HATS.has(raw.hat) ? raw.hat : base.hat;
  return { name, gender, outfitColor, hairColor, hat };
}

function makeEphemeralPlayer(tabId) {
  const id = crypto.randomBytes(4).toString('hex');
  const startLeft = Math.random() > 0.5;
  const x = startLeft ? 85 + Math.random() * 85 : 295 + Math.random() * 85;
  const y = 204 + Math.random() * 14;
  return {
    id,
    tabId: tabId || id,
    x: Number(x.toFixed(1)),
    y: Number(y.toFixed(1)),
    dir: startLeft ? 1 : -1,
    yaw: startLeft ? -Math.PI * 0.5 : Math.PI * 0.5,
    walking: false,
    sitting: false,
    profile: sanitizeProfile(null, null),
    emote: null,
    emoteAt: 0,
    chat: null,
    chatAt: 0,
    orderUntil: 0,
    orderItem: null,
    orderTimer: null,
    lastSeenAt: Date.now()
  };
}

function encodeWsFrame(text) {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function decodeWsFrames(buffer) {
  const messages = [];
  let offset = 0;

  while (offset + 2 <= buffer.length) {
    const byte1 = buffer[offset];
    const byte2 = buffer[offset + 1];
    const opcode = byte1 & 0x0f;
    const masked = (byte2 & 0x80) !== 0;
    let payloadLen = byte2 & 0x7f;
    let cursor = offset + 2;

    if (payloadLen === 126) {
      if (cursor + 2 > buffer.length) break;
      payloadLen = buffer.readUInt16BE(cursor);
      cursor += 2;
    } else if (payloadLen === 127) {
      if (cursor + 8 > buffer.length) break;
      payloadLen = Number(buffer.readBigUInt64BE(cursor));
      cursor += 8;
    }

    if (payloadLen > 16384) {
      return { messages, rest: Buffer.alloc(0), tooLarge: true };
    }

    const maskLen = masked ? 4 : 0;
    if (cursor + maskLen + payloadLen > buffer.length) break;

    let payload = buffer.subarray(cursor + maskLen, cursor + maskLen + payloadLen);
    if (masked) {
      const mask = buffer.subarray(cursor, cursor + 4);
      const unmasked = Buffer.alloc(payloadLen);
      for (let i = 0; i < payloadLen; i++) {
        unmasked[i] = payload[i] ^ mask[i & 3];
      }
      payload = unmasked;
    }

    messages.push({ opcode, payload });
    offset = cursor + maskLen + payloadLen;
  }

  return { messages, rest: buffer.subarray(offset), tooLarge: false };
}

function broadcastRaw(obj) {
  const frame = encodeWsFrame(JSON.stringify(obj));
  for (const socket of clients.keys()) {
    if (!socket.destroyed) {
      socket.write(frame);
    }
  }
}

function broadcastPresence() {
  const now = Date.now();
  const list = [];
  for (const state of clients.values()) {
    if (state.emote && now - state.emoteAt > 5000) state.emote = null;
    if (state.chat && now - state.chatAt > 7500) state.chat = null;
    list.push({
      id: state.id,
      x: state.x,
      y: state.y,
      dir: state.dir,
      yaw: state.yaw,
      walking: state.walking,
      sitting: state.sitting,
      profile: state.profile,
      emote: state.emote,
      chat: state.chat
    });
  }

  const count = list.length;
  for (const [socket, selfState] of clients.entries()) {
    if (socket.destroyed) continue;
    const peers = list.filter((p) => p.id !== selfState.id).slice(0, 24);
    const frame = encodeWsFrame(
      JSON.stringify({
        type: 'presence',
        selfId: selfState.id,
        selfProfile: selfState.profile,
        count,
        peers
      })
    );
    socket.write(frame);
  }
}

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (reqUrl.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, visitors: clients.size }));
    return;
  }

  let relPath = reqUrl.pathname === '/' ? '/index.html' : reqUrl.pathname;
  relPath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(ROOT, relPath);

  const baseName = path.basename(filePath);
  if (!filePath.startsWith(ROOT) || baseName.startsWith('.') || baseName === 'server.js') {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    res.end(content);
  });
});

server.on('upgrade', (req, socket) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (reqUrl.pathname !== '/ws') {
    socket.destroy();
    return;
  }

  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }

  const accept = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11', 'binary')
    .digest('base64');

  socket.write(
    [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '',
      ''
    ].join('\r\n')
  );

  const tabId = sanitizeText(reqUrl.searchParams.get('tab') || '', 24);
  if (tabId) {
    // Evict any lingering socket from the same browser tab (e.g. refresh or reconnect)
    for (const [oldSocket, oldPlayer] of clients.entries()) {
      if (oldPlayer.tabId === tabId) {
        clients.delete(oldSocket);
        try { oldSocket.destroy(); } catch {}
      }
    }
  }

  const player = makeEphemeralPlayer(tabId);
  clients.set(socket, player);
  broadcastPresence();

  let rxBuffer = Buffer.alloc(0);
  let lastEmoteAt = 0;
  let lastChatAt = 0;
  let lastMoveAt = 0;
  let lastInteractAt = 0;

  const cleanup = () => {
    if (player.orderTimer) {
      clearTimeout(player.orderTimer);
      player.orderTimer = null;
    }
    if (clients.delete(socket)) {
      broadcastPresence();
    }
  };

  socket.on('data', (chunk) => {
    player.lastSeenAt = Date.now();
    rxBuffer = Buffer.concat([rxBuffer, chunk]);
    const { messages, rest, tooLarge } = decodeWsFrames(rxBuffer);
    rxBuffer = rest;
    if (tooLarge) {
      socket.destroy();
      return;
    }

    for (const msg of messages) {
      if (msg.opcode === 0x8) {
        cleanup();
        socket.end();
        return;
      }
      if (msg.opcode === 0x9) {
        const pong = Buffer.alloc(2 + msg.payload.length);
        pong[0] = 0x8a;
        pong[1] = msg.payload.length;
        msg.payload.copy(pong, 2);
        socket.write(pong);
        continue;
      }
      if (msg.opcode === 0xa) {
        // Pong frame received from client heartbeat
        continue;
      }
      if (msg.opcode !== 0x1) continue;

      let data;
      try {
        data = JSON.parse(msg.payload.toString('utf8'));
      } catch {
        continue;
      }
      if (!data || typeof data !== 'object') continue;
      const now = Date.now();

      if (data.type === 'bye') {
        cleanup();
        socket.end();
        return;
      } else if (data.type === 'ping') {
        continue;
      } else if (data.type === 'profile') {
        player.profile = sanitizeProfile(data.profile, player.profile);
        broadcastPresence();
      } else if (data.type === 'move') {
        if (now - lastMoveAt < 35) continue;
        lastMoveAt = now;
        const nx = Number(data.x);
        const ny = Number(data.y);
        if (Number.isFinite(nx)) player.x = Math.max(18, Math.min(422, Number(nx.toFixed(1))));
        if (Number.isFinite(ny)) player.y = Math.max(176, Math.min(236, Number(ny.toFixed(1))));
        player.dir = data.dir === -1 ? -1 : 1;
        const nyaw = Number(data.yaw);
        if (Number.isFinite(nyaw)) player.yaw = Number(nyaw.toFixed(2));
        player.walking = Boolean(data.walking);
        player.sitting = Boolean(data.sitting);
        broadcastPresence();
      } else if (data.type === 'emote' && ALLOWED_EMOTES.has(data.emote)) {
        if (now - lastEmoteAt < 450) continue;
        lastEmoteAt = now;
        player.emote = data.emote;
        player.emoteAt = now;
        broadcastPresence();
      } else if (data.type === 'chat') {
        if (now - lastChatAt < 500) continue;
        const text = sanitizeText(data.text, 80);
        if (!text) continue;
        lastChatAt = now;
        player.chat = text;
        player.chatAt = now;
        broadcastRaw({
          type: 'chat',
          id: player.id,
          name: player.profile.name,
          text
        });
        broadcastPresence();
      } else if (data.type === 'private_chat') {
        if (now - lastChatAt < 350) continue;
        const targetId = sanitizeText(data.targetId, 16);
        const text = sanitizeText(data.text, 120);
        if (!targetId || !text) continue;
        lastChatAt = now;
        for (const [targetSock, p] of clients.entries()) {
          if (p.id === targetId && !targetSock.destroyed) {
            const payload = JSON.stringify({
              type: 'private_chat',
              fromId: player.id,
              fromName: player.profile.name,
              targetId: p.id,
              targetName: p.profile.name,
              text
            });
            const frame = encodeWsFrame(payload);
            targetSock.write(frame);
            if (targetSock !== socket && !socket.destroyed) socket.write(frame);
            break;
          }
        }
      } else if (data.type === 'interact') {
        if (now - lastInteractAt < 600) continue;
        lastInteractAt = now;
        const targetId = sanitizeText(data.targetId, 16);
        const kind = data.kind === 'tea' ? 'tea' : 'wave';
        for (const p of clients.values()) {
          if (p.id === targetId) {
            broadcastRaw({
              type: 'interact',
              fromId: player.id,
              fromName: player.profile.name,
              targetId: p.id,
              targetName: p.profile.name,
              kind
            });
            break;
          }
        }
      } else if (data.type === 'order') {
        const itemId = sanitizeText(data.itemId, 24);
        const itemName = MENU_ITEMS[itemId];
        if (!itemName) continue;
        if (player.orderUntil > now) {
          socket.write(
            encodeWsFrame(
              JSON.stringify({
                type: 'order_rejected',
                remainingMs: player.orderUntil - now,
                itemName: player.orderItem
              })
            )
          );
          continue;
        }

        const durationMs = 30000;
        player.orderUntil = now + durationMs;
        player.orderItem = itemName;
        socket.write(
          encodeWsFrame(
            JSON.stringify({
              type: 'order_started',
              itemId,
              itemName,
              durationMs
            })
          )
        );

        player.orderTimer = setTimeout(() => {
          player.orderTimer = null;
          player.orderUntil = 0;
          player.orderItem = null;
          if (!clients.has(socket) || socket.destroyed) return;
          player.emote = 'tea';
          player.emoteAt = Date.now();
          socket.write(
            encodeWsFrame(
              JSON.stringify({
                type: 'order_ready',
                itemId,
                itemName
              })
            )
          );
          broadcastPresence();
        }, durationMs);
      }
    }
  });

  socket.on('close', cleanup);
  socket.on('end', cleanup);
  socket.on('error', cleanup);
});

// Send WS ping & prune stale/ghost sockets + expired emotes/chat
const WS_PING_FRAME = Buffer.from([0x89, 0x00]);
setInterval(() => {
  const now = Date.now();
  let changed = false;

  for (const [socket, state] of clients.entries()) {
    if (socket.destroyed || !socket.writable || now - state.lastSeenAt > 35000) {
      clients.delete(socket);
      try { socket.destroy(); } catch {}
      changed = true;
      continue;
    }
    try {
      socket.write(WS_PING_FRAME);
    } catch {
      clients.delete(socket);
      try { socket.destroy(); } catch {}
      changed = true;
      continue;
    }
    if (state.emote && now - state.emoteAt > 5000) {
      state.emote = null;
      changed = true;
    }
    if (state.chat && now - state.chatAt > 7500) {
      state.chat = null;
      changed = true;
    }
  }
  if (changed) {
    broadcastPresence();
  }
}, 8000);

server.listen(PORT, () => {
  console.log(`Yatai Sanctuary listening on http://localhost:${PORT}`);
});
