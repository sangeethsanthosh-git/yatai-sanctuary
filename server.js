/**
 * Yatai Sanctuary — Zero-Data Ephemeral Presence & Static Server
 * Zero external dependencies. Keeps only anonymous in-memory session coordinates
 * and whitelisted non-verbal emotes while connected; discards everything on disconnect.
 */
'use strict';

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT || 8765);
const ROOT = __dirname;
const ALLOWED_EMOTES = new Set(['tea', 'rain', 'calm', 'cat', 'wave']);
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

// In-memory only: socket -> ephemeral anonymous avatar state
const clients = new Map();

function makeEphemeralVisitor() {
  const id = crypto.randomBytes(4).toString('hex');
  // Place visitor gracefully on left or right meadow away from center stall
  const leftSide = Math.random() > 0.5;
  const xNorm = leftSide ? 0.08 + Math.random() * 0.24 : 0.72 + Math.random() * 0.2;
  return {
    id,
    outfitIdx: Math.floor(Math.random() * 5),
    xNorm: Number(xNorm.toFixed(3)),
    emote: null,
    emoteAt: 0
  };
}

function encodeWsFrame(text) {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81; // FIN + text frame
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

function broadcastPresence() {
  const now = Date.now();
  const list = [];
  for (const state of clients.values()) {
    if (state.emote && now - state.emoteAt > 5000) {
      state.emote = null;
    }
    list.push({
      id: state.id,
      outfitIdx: state.outfitIdx,
      xNorm: state.xNorm,
      emote: state.emote
    });
  }

  const count = list.length;
  for (const [socket, selfState] of clients.entries()) {
    if (socket.destroyed) continue;
    const peers = list.filter((p) => p.id !== selfState.id).slice(0, 14);
    const frame = encodeWsFrame(
      JSON.stringify({
        type: 'presence',
        selfId: selfState.id,
        selfOutfit: selfState.outfitIdx,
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

  // Allowlist only project root files (never expose hidden dotfiles or parent dirs)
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

  const visitor = makeEphemeralVisitor();
  clients.set(socket, visitor);
  broadcastPresence();

  let rxBuffer = Buffer.alloc(0);
  let lastEmoteSent = 0;

  socket.on('data', (chunk) => {
    rxBuffer = Buffer.concat([rxBuffer, chunk]);
    const { messages, rest, tooLarge } = decodeWsFrames(rxBuffer);
    rxBuffer = rest;
    if (tooLarge) {
      socket.destroy();
      return;
    }

    for (const msg of messages) {
      if (msg.opcode === 0x8) {
        socket.end();
        return;
      }
      if (msg.opcode === 0x9) {
        // Respond to ping with pong
        const pong = Buffer.alloc(2 + msg.payload.length);
        pong[0] = 0x8a;
        pong[1] = msg.payload.length;
        msg.payload.copy(pong, 2);
        socket.write(pong);
        continue;
      }
      if (msg.opcode === 0x1) {
        try {
          const data = JSON.parse(msg.payload.toString('utf8'));
          if (data && data.type === 'emote' && ALLOWED_EMOTES.has(data.emote)) {
            const now = Date.now();
            if (now - lastEmoteSent > 750) {
              lastEmoteSent = now;
              visitor.emote = data.emote;
              visitor.emoteAt = now;
              broadcastPresence();
            }
          }
        } catch {
          // Ignore malformed JSON frames
        }
      }
    }
  });

  const cleanup = () => {
    if (clients.delete(socket)) {
      broadcastPresence();
    }
  };

  socket.on('close', cleanup);
  socket.on('error', cleanup);
});

// Periodically expire old emotes so bubbles clear cleanly
setInterval(() => {
  const now = Date.now();
  let changed = false;
  for (const state of clients.values()) {
    if (state.emote && now - state.emoteAt > 5000) {
      state.emote = null;
      changed = true;
    }
  }
  if (changed && clients.size > 0) {
    broadcastPresence();
  }
}, 2500);

server.listen(PORT, () => {
  console.log(`Yatai Sanctuary listening on http://localhost:${PORT}`);
});
