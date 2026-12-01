/**
 * Lightweight Software 3D Voxel & Billboard First-Person Renderer (320x180)
 * Zero WebGL / zero heavy dependencies — runs on any device via Uint32Array + Float32Array Z-buffer.
 * Shares palettes, seasons, Day/Night, weather, shop owner, calico cat, and live multiplayer avatars.
 */
(function (global) {
  'use strict';

  const W = 320;
  const H = 180;
  const FOCAL = 185;
  const NEAR_Z = 0.18;

  const BAYER4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5]
  ];

  const IS_LITTLE_ENDIAN = (() => {
    const buf = new ArrayBuffer(4);
    new Uint32Array(buf)[0] = 0x0a0b0c0d;
    return new Uint8ClampedArray(buf)[0] === 0x0d;
  })();

  function packRgb(r, g, b) {
    if (IS_LITTLE_ENDIAN) {
      return (255 << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
    }
    return ((r & 255) << 24) | ((g & 255) << 16) | ((b & 255) << 8) | 255;
  }

  function hexToRgb(hex) {
    if (typeof hex !== 'string') return [74, 138, 152];
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return [74, 138, 152];
    const num = parseInt(clean, 16);
    return Number.isNaN(num) ? [74, 138, 152] : [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  function lerpRgb(c1, c2, t) {
    return [
      Math.round(c1[0] + (c2[0] - c1[0]) * t),
      Math.round(c1[1] + (c2[1] - c1[1]) * t),
      Math.round(c1[2] + (c2[2] - c1[2]) * t)
    ];
  }

  function shadeRgb(rgb, mul) {
    return [
      Math.max(0, Math.min(255, Math.round(rgb[0] * mul))),
      Math.max(0, Math.min(255, Math.round(rgb[1] * mul))),
      Math.max(0, Math.min(255, Math.round(rgb[2] * mul)))
    ];
  }

  // Generate compact 16x16 procedural pixel textures
  function makeTextures() {
    const tex = {};
    const mk = (fn) => {
      const arr = new Array(256);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          arr[y * 16 + x] = fn(x, y);
        }
      }
      return arr;
    };

    // Wood plank texture (returns shade multiplier 0.78..1.12)
    tex.wood = mk((x, y) => {
      if (y === 0 || y === 8) return 0.76;
      if (x === 0 && y < 8) return 0.8;
      if (x === 8 && y >= 8) return 0.8;
      const grain = ((x * 7 + y * 13) % 11 === 0) ? 0.9 : (((x + y * 3) % 7 === 0) ? 1.07 : 1.0);
      return grain;
    });

    // Vertical red plank panel
    tex.redPlank = mk((x, y) => {
      if (x % 4 === 0) return 0.74;
      if (y === 0 || y === 15) return 0.82;
      return ((x + y * 5) % 9 === 0) ? 0.93 : 1.03;
    });

    // Thatched/plank roof
    tex.roof = mk((x, y) => {
      if (x % 3 === 0) return 0.78;
      return (y % 4 === 0) ? 0.88 : 1.05;
    });

    // Tree bark
    tex.bark = mk((x, y) => {
      if (x % 4 === 1) return 0.78;
      return ((x * 3 + y) % 5 === 0) ? 0.86 : 1.02;
    });

    // Leaf / foliage cluster
    tex.leaf = mk((x, y) => {
      const n = (x * 17 + y * 31) % 13;
      if (n < 3) return 0.75;
      if (n > 9) return 1.15;
      return 0.96;
    });

    // Solid / stone / poster
    tex.poster = mk((x, y) => {
      if (x === 0 || x === 15 || y === 0 || y === 15) return 0.85;
      // Fake ink glyphs
      if (y >= 3 && y <= 12 && x >= 4 && x <= 11 && ((x + y) % 3 === 0 || y === 5 || y === 9)) {
        return 0.18;
      }
      return 1.0;
    });

    tex.banner = mk((x, y) => {
      if (x === 0 || x === 15) return 0.85;
      if (x >= 5 && x <= 10 && y >= 2 && y <= 13 && ((x === 7 || x === 8) || (y % 4 === 2))) {
        return 0.16;
      }
      return 1.0;
    });

    tex.solid = mk(() => 1.0);
    return tex;
  }

  const TEXTURES = makeTextures();

  class FirstPersonRenderer {
    constructor(canvas, twoDRenderer) {
      this.canvas = canvas;
      this.twoD = twoDRenderer;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.ctx.imageSmoothingEnabled = false;
      this.imageData = this.ctx.createImageData(W, H);
      this.buf32 = new Uint32Array(this.imageData.data.buffer);
      this.zBuf = new Float32Array(W * H);

      // Camera state in 3D world meters
      this.cam = {
        x: 0,
        y: 1.55,
        z: 4.8,
        yaw: 0, // 0 = looking toward -Z (facing stall)
        pitch: 0.04,
        vy: 0,
        grounded: true,
        sitting: false,
        bobPhase: 0,
        walkBob: 0
      };

      this.inputMove = { fwd: 0, strafe: 0 };
      this.inputTurn = 0;

      // Static world trees & fence posts
      this.trees = [
        { x: -6.8, z: -4.8, h: 3.4, r: 1.45 },
        { x: 7.4, z: -4.2, h: 3.7, r: 1.55 },
        { x: -8.5, z: 4.8, h: 3.2, r: 1.35 },
        { x: 8.2, z: 5.5, h: 3.5, r: 1.5 },
        { x: -4.2, z: -9.0, h: 3.6, r: 1.45 },
        { x: 4.8, z: -8.6, h: 3.1, r: 1.3 }
      ];

      this.fencePosts = [];
      for (let x = -11; x <= 11; x += 2.2) {
        if (Math.abs(x) > 1.8) this.fencePosts.push({ x, z: -10.5 });
      }
      for (let z = -8.5; z <= 10; z += 2.4) {
        this.fencePosts.push({ x: -11, z });
        this.fencePosts.push({ x: 11, z });
      }
    }

    syncFrom2DPlayer() {
      const pose = this.twoD.getPlayerPose();
      if (pose.sitting) {
        this.cam.sitting = true;
        this.cam.x = -1.35;
        this.cam.z = 1.35;
        this.cam.y = 1.08;
        this.cam.yaw = -0.35;
      } else {
        this.cam.sitting = false;
        this.cam.x = Math.max(-10.2, Math.min(10.2, (pose.x - 220) * 0.05));
        this.cam.z = Math.max(-9.5, Math.min(10.2, (pose.y - 198) * 0.25 + 1.2));
        this.cam.y = 1.55;
        this.cam.yaw = this.cam.z > 0 ? 0 : Math.PI;
      }
    }

    syncTo2DPlayer() {
      const p = this.twoD.player;
      if (this.cam.sitting) {
        this.twoD.setPlayerSitting(true);
      } else {
        p.sitting = false;
        p.x = Math.max(22, Math.min(418, 220 + this.cam.x / 0.05));
        p.y = Math.max(198, Math.min(232, 198 + (this.cam.z - 1.2) / 0.25));
        p.dir = Math.sin(this.cam.yaw) <= 0 ? 1 : -1;
        p.walking = this.inputMove.fwd !== 0 || this.inputMove.strafe !== 0;
        p.walkPhase = this.cam.bobPhase;
      }
    }

    setMovement(fwd, strafe, turn) {
      this.inputMove.fwd = fwd;
      this.inputMove.strafe = strafe;
      this.inputTurn = turn;
      if ((fwd !== 0 || strafe !== 0) && this.cam.sitting) {
        this.cam.sitting = false;
        this.cam.z += 0.55;
        this.cam.y = 1.55;
      }
    }

    lookBy(dYaw, dPitch) {
      this.cam.yaw += dYaw;
      this.cam.pitch = Math.max(-0.55, Math.min(0.65, this.cam.pitch + dPitch));
    }

    jump() {
      if (this.cam.sitting) {
        this.cam.sitting = false;
        this.cam.z += 0.55;
        this.cam.y = 1.55;
        return;
      }
      if (this.cam.grounded) {
        this.cam.vy = 4.2;
        this.cam.grounded = false;
      }
    }

    setSitting(sitting) {
      this.cam.sitting = Boolean(sitting);
      if (this.cam.sitting) {
        this.cam.x = -1.35;
        this.cam.z = 1.35;
        this.cam.y = 1.08;
        this.cam.yaw = -0.35;
        this.cam.vy = 0;
        this.cam.grounded = true;
      } else {
        this.cam.y = 1.55;
        if (Math.hypot(this.cam.x + 1.35, this.cam.z - 1.35) < 0.8) {
          this.cam.z = 2.05;
        }
      }
      this.syncTo2DPlayer();
    }

    /**
     * Check what interactive object is directly in front of the center crosshair (or clicked screen coords)
     */
    hitTestCenter(normX = 0.5, normY = 0.5) {
      const rayDx = (normX - 0.5) * W / FOCAL;
      const rayDy = (0.5 + this.cam.pitch - normY) * H / FOCAL;
      const sinY = Math.sin(this.cam.yaw);
      const cosY = Math.cos(this.cam.yaw);

      // Ray in world space (un-pitched approximation accurate enough for interaction)
      const dirX = -sinY + rayDx * cosY;
      const dirZ = -cosY - rayDx * sinY;
      const len = Math.hypot(dirX, dirZ) || 1;
      const rx = dirX / len;
      const rz = dirZ / len;

      const testSpot = (tx, tz, radius) => {
        const vx = tx - this.cam.x;
        const vz = tz - this.cam.z;
        const proj = vx * rx + vz * rz;
        if (proj < 0 || proj > 6.5) return Infinity;
        const perp = Math.abs(vx * rz - vz * rx);
        return perp <= radius ? proj : Infinity;
      };

      // Check remote peers first
      for (const peer of this.twoD.remotePeersMap.values()) {
        const wx = (peer.x - 220) * 0.05;
        const wz = (peer.y - 198) * 0.25 + 1.2;
        if (testSpot(wx, wz, 0.75) < 5.5) {
          return { kind: 'peer', peer };
        }
      }

      const targets = [
        { kind: 'cat', x: 1.85, z: 1.05, r: 0.55 },
        { kind: 'bell', x: -2.55, z: 0.95, r: 0.75 },
        { kind: 'chime', x: -1.7, z: 0.9, r: 0.55 },
        { kind: 'lantern', x: -0.65, z: 0.85, r: 0.55 },
        { kind: 'bench', x: -1.35, z: 1.35, r: 0.65 },
        { kind: 'tea', x: 0.1, z: 0.35, r: 1.45 }
      ];

      let best = { kind: 'sky', dist: Infinity };
      for (const t of targets) {
        const d = testSpot(t.x, t.z, t.r);
        if (d < best.dist) best = { kind: t.kind, dist: d };
      }
      if (best.kind !== 'sky') return { kind: best.kind };

      // Check if clicking meadow ground to walk or interact
      if (rayDy < -0.05) return { kind: 'ground' };
      return { kind: 'sky' };
    }

    update(dt) {
      if (dt <= 0) return;

      if (this.inputTurn !== 0) {
        this.cam.yaw += this.inputTurn * 2.1 * dt;
      }

      const moveSpeed = 3.6;
      const sinY = Math.sin(this.cam.yaw);
      const cosY = Math.cos(this.cam.yaw);

      if ((this.inputMove.fwd !== 0 || this.inputMove.strafe !== 0) && !this.cam.sitting) {
        const f = this.inputMove.fwd;
        const s = this.inputMove.strafe;
        const mag = Math.hypot(f, s) || 1;
        const nf = f / mag;
        const ns = s / mag;

        // Forward is (-sinY, -cosY), Right is (cosY, -sinY)
        const dx = (-sinY * nf + cosY * ns) * moveSpeed * dt;
        const dz = (-cosY * nf - sinY * ns) * moveSpeed * dt;

        let nx = Math.max(-10.2, Math.min(10.2, this.cam.x + dx));
        let nz = Math.max(-9.8, Math.min(10.2, this.cam.z + dz));

        // Soft stall collision box (walk around the stall cleanly, don't clip through counter)
        if (nx > -1.75 && nx < 1.75 && nz > -0.95 && nz < 0.95) {
          if (Math.abs(this.cam.x) >= 1.75) nx = this.cam.x;
          if (Math.abs(this.cam.z) >= 0.95) nz = this.cam.z;
        }

        this.cam.x = nx;
        this.cam.z = nz;
        this.cam.bobPhase += dt * 9.5;
        this.cam.walkBob = Math.sin(this.cam.bobPhase) * 0.035;
      } else {
        this.cam.walkBob *= 0.82;
      }

      // Vertical jump gravity
      if (!this.cam.sitting) {
        if (!this.cam.grounded) {
          this.cam.y += this.cam.vy * dt;
          this.cam.vy -= 12.5 * dt;
          if (this.cam.y <= 1.55) {
            this.cam.y = 1.55;
            this.cam.vy = 0;
            this.cam.grounded = true;
          }
        }
      }

      this.syncTo2DPlayer();
    }

    // --- 3D Software Rasterizer Helpers ---

    _toCam(wx, wy, wz, sinY, cosY, sinP, cosP) {
      const dx = wx - this.cam.x;
      const dy = wy - (this.cam.y + this.cam.walkBob);
      const dz = wz - this.cam.z;

      // Rotate by -yaw around Y so camera faces -Z -> +cz depth
      const rx = dx * cosY - dz * sinY;
      const rz = -dx * sinY - dz * cosY; // positive in front of camera

      // Pitch rotation around X
      const cy = dy * cosP - rz * sinP;
      const cz = dy * sinP + rz * cosP;
      return { x: rx, y: cy, z: cz };
    }

    _clipPolyNearZ(verts) {
      const out = [];
      for (let i = 0; i < verts.length; i++) {
        const a = verts[i];
        const b = verts[(i + 1) % verts.length];
        const aIn = a.z >= NEAR_Z;
        const bIn = b.z >= NEAR_Z;
        if (aIn && bIn) {
          out.push(b);
        } else if (aIn && !bIn) {
          const t = (NEAR_Z - a.z) / (b.z - a.z);
          out.push({
            x: a.x + (b.x - a.x) * t,
            y: a.y + (b.y - a.y) * t,
            z: NEAR_Z,
            u: a.u + (b.u - a.u) * t,
            v: a.v + (b.v - a.v) * t
          });
        } else if (!aIn && bIn) {
          const t = (NEAR_Z - a.z) / (b.z - a.z);
          out.push({
            x: a.x + (b.x - a.x) * t,
            y: a.y + (b.y - a.y) * t,
            z: NEAR_Z,
            u: a.u + (b.u - a.u) * t,
            v: a.v + (b.v - a.v) * t
          });
          out.push(b);
        }
      }
      return out;
    }

    _drawTexturedTri(v0, v1, v2, baseRgb, tex, horizonY, lanternPos, lanternOn) {
      // Sort vertices by screen Y ascending
      if (v1.sy < v0.sy) [v0, v1] = [v1, v0];
      if (v2.sy < v0.sy) [v0, v2] = [v2, v0];
      if (v2.sy < v1.sy) [v1, v2] = [v2, v1];

      const yStart = Math.max(0, Math.ceil(v0.sy));
      const yEnd = Math.min(H - 1, Math.floor(v2.sy));
      if (yStart > yEnd) return;

      const totalH = v2.sy - v0.sy;
      if (totalH < 0.001) return;

      for (let py = yStart; py <= yEnd; py++) {
        const secondHalf = py > v1.sy || v1.sy === v0.sy;
        const segH = secondHalf ? v2.sy - v1.sy : v1.sy - v0.sy;
        if (Math.abs(segH) < 0.0001) continue;

        const alpha = (py - v0.sy) / totalH;
        const beta = secondHalf ? (py - v1.sy) / segH : (py - v0.sy) / segH;

        let ax = v0.sx + (v2.sx - v0.sx) * alpha;
        let aiz = v0.iz + (v2.iz - v0.iz) * alpha;
        let auz = v0.uz + (v2.uz - v0.uz) * alpha;
        let avz = v0.vz + (v2.vz - v0.vz) * alpha;

        let bx = secondHalf ? v1.sx + (v2.sx - v1.sx) * beta : v0.sx + (v1.sx - v0.sx) * beta;
        let biz = secondHalf ? v1.iz + (v2.iz - v1.iz) * beta : v0.iz + (v1.iz - v0.iz) * beta;
        let buz = secondHalf ? v1.uz + (v2.uz - v1.uz) * beta : v0.uz + (v1.uz - v0.uz) * beta;
        let bvz = secondHalf ? v1.vz + (v2.vz - v1.vz) * beta : v0.vz + (v1.vz - v0.vz) * beta;

        if (ax > bx) {
          [ax, bx] = [bx, ax];
          [aiz, biz] = [biz, aiz];
          [auz, buz] = [buz, auz];
          [avz, bvz] = [bvz, avz];
        }

        const xStart = Math.max(0, Math.ceil(ax));
        const xEnd = Math.min(W - 1, Math.floor(bx));
        const span = bx - ax;
        if (xStart > xEnd || span < 0.0001) continue;

        const rowOff = py * W;
        for (let px = xStart; px <= xEnd; px++) {
          const t = (px - ax) / span;
          const iz = aiz + (biz - aiz) * t;
          const z = 1 / iz;
          const idx = rowOff + px;
          if (z >= this.zBuf[idx]) continue;

          this.zBuf[idx] = z;
          const u = (auz + (buz - auz) * t) * z;
          const v = (avz + (bvz - avz) * t) * z;
          const tx = ((u * 16) | 0) & 15;
          const ty = ((v * 16) | 0) & 15;
          const m = tex[ty * 16 + tx];

          // Gentle distance fog + warm lantern boost
          const fog = Math.min(0.45, Math.max(0, (z - 12) / 22));
          let r = baseRgb[0] * m;
          let g = baseRgb[1] * m;
          let b = baseRgb[2] * m;

          if (lanternOn && lanternPos && z < 8) {
            r = Math.min(255, r + 24 * (1 - z / 8));
            g = Math.min(255, g + 14 * (1 - z / 8));
          }

          if (fog > 0) {
            r = r * (1 - fog) + this._fogRgb[0] * fog;
            g = g * (1 - fog) + this._fogRgb[1] * fog;
            b = b * (1 - fog) + this._fogRgb[2] * fog;
          }

          this.buf32[idx] = packRgb(r, g, b);
        }
      }
    }

    _drawQuad3D(pts, baseRgb, tex, camRot, horizonY, lanternPos, lanternOn) {
      const { sinY, cosY, sinP, cosP } = camRot;
      const uvs = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1]
      ];
      const camVerts = pts.map((p, i) => {
        const c = this._toCam(p[0], p[1], p[2], sinY, cosY, sinP, cosP);
        c.u = uvs[i][0];
        c.v = uvs[i][1];
        return c;
      });

      const clipped = this._clipPolyNearZ(camVerts);
      if (clipped.length < 3) return;

      const proj = clipped.map((c) => {
        const iz = 1 / c.z;
        return {
          sx: W * 0.5 + c.x * iz * FOCAL,
          sy: horizonY - c.y * iz * FOCAL,
          iz,
          uz: c.u * iz,
          vz: c.v * iz
        };
      });

      for (let i = 1; i < proj.length - 1; i++) {
        this._drawTexturedTri(proj[0], proj[i], proj[i + 1], baseRgb, tex, horizonY, lanternPos, lanternOn);
      }
    }

    _drawBox(x0, y0, z0, x1, y1, z1, baseRgb, tex, camRot, horizonY, lanternOn) {
      // Backface-culled 6 faces with directional Minecraft-style face shading
      const cx = this.cam.x;
      const cy = this.cam.y + this.cam.walkBob;
      const cz = this.cam.z;

      // +Z front
      if (cz > z1) {
        this._drawQuad3D(
          [[x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1]],
          shadeRgb(baseRgb, 1.0),
          tex, camRot, horizonY, true, lanternOn
        );
      }
      // -Z back
      if (cz < z0) {
        this._drawQuad3D(
          [[x1, y1, z0], [x0, y1, z0], [x0, y0, z0], [x1, y0, z0]],
          shadeRgb(baseRgb, 0.86),
          tex, camRot, horizonY, false, lanternOn
        );
      }
      // +X right
      if (cx > x1) {
        this._drawQuad3D(
          [[x1, y1, z1], [x1, y1, z0], [x1, y0, z0], [x1, y0, z1]],
          shadeRgb(baseRgb, 0.92),
          tex, camRot, horizonY, false, lanternOn
        );
      }
      // -X left
      if (cx < x0) {
        this._drawQuad3D(
          [[x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [x0, y0, z0]],
          shadeRgb(baseRgb, 0.84),
          tex, camRot, horizonY, false, lanternOn
        );
      }
      // +Y top
      if (cy > y1) {
        this._drawQuad3D(
          [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]],
          shadeRgb(baseRgb, 1.08),
          tex, camRot, horizonY, false, lanternOn
        );
      }
      // -Y bottom
      if (cy < y0) {
        this._drawQuad3D(
          [[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]],
          shadeRgb(baseRgb, 0.7),
          tex, camRot, horizonY, false, lanternOn
        );
      }
    }

    _drawBillboardSprite(wx, wyBottom, wz, worldW, worldH, drawFn, camRot, horizonY) {
      const c = this._toCam(wx, wyBottom, wz, camRot.sinY, camRot.cosY, camRot.sinP, camRot.cosP);
      if (c.z <= NEAR_Z + 0.08) return;

      const scale = FOCAL / c.z;
      const sxCenter = W * 0.5 + c.x * scale;
      const syBottom = horizonY - c.y * scale;
      const pixW = Math.max(2, Math.round(worldW * scale));
      const pixH = Math.max(3, Math.round(worldH * scale));
      const sx0 = Math.round(sxCenter - pixW * 0.5);
      const sy0 = Math.round(syBottom - pixH);

      const xMin = Math.max(0, sx0);
      const xMax = Math.min(W - 1, sx0 + pixW - 1);
      const yMin = Math.max(0, sy0);
      const yMax = Math.min(H - 1, sy0 + pixH - 1);
      if (xMin > xMax || yMin > yMax) return;

      for (let py = yMin; py <= yMax; py++) {
        const v = (py - sy0) / pixH;
        const rowOff = py * W;
        for (let px = xMin; px <= xMax; px++) {
          const idx = rowOff + px;
          if (c.z >= this.zBuf[idx]) continue;
          const u = (px - sx0) / pixW;
          const rgb = drawFn(u, v);
          if (!rgb) continue;
          this.zBuf[idx] = c.z;
          this.buf32[idx] = packRgb(rgb[0], rgb[1], rgb[2]);
        }
      }
    }

    render() {
      const pal = this.twoD.getActivePalette();
      const t = this.twoD.time;
      const lanternOn = this.twoD.isLanternOn();

      const horizonY = Math.round(H * 0.5 + Math.sin(this.cam.pitch) * FOCAL);
      const camRot = {
        sinY: Math.sin(this.cam.yaw),
        cosY: Math.cos(this.cam.yaw),
        sinP: Math.sin(this.cam.pitch),
        cosP: Math.cos(this.cam.pitch)
      };
      this._fogRgb = pal.skyStops[pal.skyStops.length - 1];

      // Reset Z-buffer
      this.zBuf.fill(9999);

      // 1. Sky + Sun/Moon/Stars + Ground Floor Scanlines
      this._drawSkyAndGround(pal, t, horizonY, camRot, lanternOn);

      // 2. 3D Voxel Yatai Stall & Meadow World
      this._drawWorldBoxes(pal, t, camRot, horizonY, lanternOn);

      // 3. 3D Billboards (Shop Owner, Calico Cat, Bicycle, Online Players)
      this._drawWorldBillboards(pal, t, camRot, horizonY, lanternOn);

      // 4. Weather Particles (Rain / Snow / Petals / Autumn Leaves / Fireflies)
      this._draw3DWeather(pal, t);

      // 5. First-Person Held Teacup in bottom-right corner when sitting/holding tea + tiny center dot
      this._drawFirstPersonOverlay(pal, t);

      this.ctx.putImageData(this.imageData, 0, 0);
    }

    _drawSkyAndGround(pal, t, horizonY, camRot, lanternOn) {
      const stops = pal.skyStops;
      const segs = stops.length - 1;
      const skyLimit = Math.max(0, Math.min(H, horizonY));

      for (let y = 0; y < skyLimit; y++) {
        const norm = (y / Math.max(1, skyLimit)) * segs;
        const idx = Math.min(segs - 1, Math.floor(norm));
        const frac = norm - idx;
        const bRow = BAYER4[y & 3];
        const c1 = stops[idx];
        const c2 = stops[idx + 1];
        const rowOff = y * W;
        for (let x = 0; x < W; x++) {
          const threshold = (bRow[x & 3] + 0.5) / 16;
          const rgb = frac > threshold ? c2 : c1;
          this.buf32[rowOff + x] = packRgb(rgb[0], rgb[1], rgb[2]);
        }
      }

      // Celestial sun/moon projected onto sky direction
      const sunDir = { x: -0.45, y: 0.35, z: -0.82 };
      const cCel = {
        x: sunDir.x * camRot.cosY - sunDir.z * camRot.sinY,
        y: sunDir.y * camRot.cosP - (-sunDir.x * camRot.sinY - sunDir.z * camRot.cosY) * camRot.sinP,
        z: sunDir.y * camRot.sinP + (-sunDir.x * camRot.sinY - sunDir.z * camRot.cosY) * camRot.cosP
      };
      if (cCel.z > 0.2) {
        const sx = Math.round(W * 0.5 + (cCel.x / cCel.z) * FOCAL);
        const sy = Math.round(horizonY - (cCel.y / cCel.z) * FOCAL);
        const celCol = pal.nightFactor > 0.5 ? [248, 245, 222] : pal.sunColor;
        const r = 8;
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            if (dx * dx + dy * dy <= r * r) {
              const px = sx + dx;
              const py = sy + dy;
              if (px >= 0 && px < W && py >= 0 && py < skyLimit) {
                this.buf32[py * W + px] = packRgb(celCol[0], celCol[1], celCol[2]);
              }
            }
          }
        }
      }

      // Stars at night
      if (pal.starAlpha > 0.1) {
        for (let i = 0; i < 40; i++) {
          const sx = ((i * 73 + Math.round(-this.cam.yaw * 140)) % W + W) % W;
          const sy = (i * 29) % Math.max(10, skyLimit - 6);
          if (Math.sin(t * 2 + i) > -0.2) {
            this.buf32[sy * W + sx] = packRgb(248, 246, 228);
          }
        }
      }

      // Ground scanline perspective texturing
      const eyeH = this.cam.y + this.cam.walkBob;
      const sinY = camRot.sinY;
      const cosY = camRot.cosY;
      const fogCol = this._fogRgb;

      // View ray directions for left & right screen edges
      const halfAngle = (W * 0.5) / FOCAL;
      const dirLX = -sinY - halfAngle * cosY;
      const dirLZ = -cosY + halfAngle * sinY;
      const dirRX = -sinY + halfAngle * cosY;
      const dirRZ = -cosY - halfAngle * sinY;

      for (let y = Math.max(0, skyLimit); y < H; y++) {
        const p = Math.max(0.5, y - horizonY);
        const rowDist = (eyeH * FOCAL) / p;
        const fog = Math.min(0.55, Math.max(0, (rowDist - 10) / 22));
        const stepX = (rowDist * (dirRX - dirLX)) / W;
        const stepZ = (rowDist * (dirRZ - dirLZ)) / W;
        let wx = this.cam.x + rowDist * dirLX;
        let wz = this.cam.z + rowDist * dirLZ;
        const rowOff = y * W;

        for (let x = 0; x < W; x++) {
          const tx = Math.floor(wx * 4) & 15;
          const tz = Math.floor(wz * 4) & 15;
          const isPath = Math.abs(wx) < 0.72 && wz > 0.9 && wz < 8.5;

          let rgb;
          if (isPath && ((tx + tz) % 5 !== 0)) {
            rgb = pal.woodMid;
          } else {
            const pat = ((tx * 3 + tz * 7) % 11);
            rgb = pat < 2 ? pal.grassDark : (pat > 8 ? pal.grassLight : pal.grassMid);
          }

          if (pal.puddleAlpha > 0.2 && ((Math.floor(wx * 0.8) + Math.floor(wz * 0.8)) % 7 === 0) && ((tx * tz) % 9 < 3)) {
            rgb = lerpRgb(rgb, pal.skyStops[3], 0.5);
          }

          if (lanternOn) {
            const distLantern = Math.hypot(wx + 0.4, wz - 0.85);
            if (distLantern < 3.4) {
              const g = (1 - distLantern / 3.4) * (pal.nightFactor > 0.5 ? 0.48 : 0.25);
              rgb = lerpRgb(rgb, [255, 188, 84], g);
            }
          }

          if (fog > 0) {
            rgb = lerpRgb(rgb, fogCol, fog);
          }
          this.buf32[rowOff + x] = packRgb(rgb[0], rgb[1], rgb[2]);
          wx += stepX;
          wz += stepZ;
        }
      }
    }

    _drawWorldBoxes(pal, t, camRot, horizonY, lanternOn) {
      const box = (x0, y0, z0, x1, y1, z1, rgb, tex) =>
        this._drawBox(x0, y0, z0, x1, y1, z1, rgb, tex, camRot, horizonY, lanternOn);

      // 1. Wooden Yatai Stall
      // 4 Corner Posts
      box(-1.62, 0, -0.78, -1.46, 2.22, -0.62, pal.woodDark, TEXTURES.wood);
      box(1.46, 0, -0.78, 1.62, 2.22, -0.62, pal.woodDark, TEXTURES.wood);
      box(-1.62, 0, 0.62, -1.46, 2.22, 0.78, pal.woodDark, TEXTURES.wood);
      box(1.46, 0, 0.62, 1.62, 2.22, 0.78, pal.woodDark, TEXTURES.wood);

      // Lower Red Wooden Panel
      box(-1.5, 0.16, -0.68, 1.5, 1.05, 0.7, pal.redPanel, TEXTURES.redPlank);
      // Two White Calligraphy Posters on front (+Z) face
      box(-0.55, 0.36, 0.7, -0.08, 0.92, 0.73, [242, 237, 224], TEXTURES.poster);
      box(0.08, 0.36, 0.7, 0.55, 0.92, 0.73, [238, 232, 218], TEXTURES.poster);

      // Counter Ledge
      box(-1.68, 1.04, -0.76, 1.68, 1.16, 0.88, pal.woodHi, TEXTURES.wood);

      // Cozy Back Wall + Red Menu Sign
      box(-1.5, 1.16, -0.72, 1.5, 2.22, -0.6, [38, 50, 52], TEXTURES.wood);
      box(0.72, 1.48, -0.6, 1.25, 2.02, -0.56, pal.redPanel, TEXTURES.poster);

      // Countertop Jars & Kettle
      box(-1.35, 1.16, 0.25, -1.05, 1.48, 0.55, [152, 202, 196], TEXTURES.solid);
      box(-0.35, 1.16, 0.25, 0.02, 1.42, 0.58, [172, 96, 62], TEXTURES.solid);
      box(0.42, 1.16, 0.2, 0.95, 1.38, 0.55, pal.woodMid, TEXTURES.wood);

      // Thatched/Plank Roof Overhang
      box(-1.92, 2.22, -0.95, 1.92, 2.42, 1.05, pal.woodMid, TEXTURES.roof);
      box(-1.72, 2.42, -0.78, 1.72, 2.54, 0.88, pal.woodHi, TEXTURES.roof);
      if (pal.snowCover > 0.2) {
        box(-1.94, 2.44, -0.96, 1.94, 2.58, 1.06, [242, 248, 255], TEXTURES.solid);
      }

      // Glowing Paper Lantern under front eave
      const lanternCol = lanternOn ? [255, 198, 86] : [218, 202, 174];
      box(-0.78, 1.72, 0.75, -0.52, 2.08, 0.95, lanternCol, TEXTURES.solid);

      // Cart Wheels
      box(-1.18, 0, 0.5, -0.82, 0.34, 0.76, [44, 34, 28], TEXTURES.wood);
      box(0.82, 0, 0.5, 1.18, 0.34, 0.76, [44, 34, 28], TEXTURES.wood);

      // Tall Nobori Banner Pole & Fluttering Banner on Right
      box(1.98, 0, 0.72, 2.08, 2.42, 0.82, pal.woodMid, TEXTURES.wood);
      const sway = Math.sin(t * pal.windSpeed) * 0.08;
      box(2.08, 0.65, 0.74 + sway, 2.75, 2.32, 0.8 + sway, pal.bannerBg, TEXTURES.banner);

      // Wooden Bench on Left
      box(-1.72, 0.36, 1.12, -0.98, 0.46, 1.56, pal.woodHi, TEXTURES.wood);
      box(-1.65, 0, 1.18, -1.52, 0.36, 1.5, pal.woodDark, TEXTURES.wood);
      box(-1.18, 0, 1.18, -1.05, 0.36, 1.5, pal.woodDark, TEXTURES.wood);

      // Terracotta Potted Shrubs
      const pots = [
        [-2.0, 0.95, 0.48],
        [2.05, 0.95, 0.52],
        [2.52, 0.88, 0.42]
      ];
      for (const [px, pz, s] of pots) {
        box(px - s * 0.4, 0, pz - s * 0.4, px + s * 0.4, s * 0.7, pz + s * 0.4, pal.potMid, TEXTURES.solid);
        box(px - s * 0.55, s * 0.7, pz - s * 0.55, px + s * 0.55, s * 1.45, pz + s * 0.55, pal.leafMid, TEXTURES.leaf);
      }

      // Surrounding Meadow Voxel Trees (Minecraft style!)
      for (const tr of this.trees) {
        box(tr.x - 0.28, 0, tr.z - 0.28, tr.x + 0.28, tr.h * 0.55, tr.z + 0.28, pal.woodDark, TEXTURES.bark);
        const canopyRgb = this.twoD.targetSeason === 'spring'
          ? [248, 178, 206]
          : (pal.snowCover > 0.4 ? [228, 240, 250] : pal.leafMid);
        box(tr.x - tr.r, tr.h * 0.52, tr.z - tr.r, tr.x + tr.r, tr.h * 0.86, tr.z + tr.r, canopyRgb, TEXTURES.leaf);
        box(tr.x - tr.r * 0.65, tr.h * 0.86, tr.z - tr.r * 0.65, tr.x + tr.r * 0.65, tr.h * 1.08, tr.z + tr.r * 0.65, pal.leafHi, TEXTURES.leaf);
      }

      // Perimeter Fence Posts
      for (const fp of this.fencePosts) {
        box(fp.x - 0.1, 0, fp.z - 0.1, fp.x + 0.1, 0.78, fp.z + 0.1, pal.woodDark, TEXTURES.wood);
      }
    }

    _drawWorldBillboards(pal, t, camRot, horizonY, lanternOn) {
      // 1. Shop Owner behind the counter
      const ownerBob = Math.sin(t * 2.5) * 0.03;
      this._drawBillboardSprite(0.25, 1.08 + ownerBob, -0.05, 0.62, 0.88, (u, v) => {
        if (v < 0.34) {
          if (u < 0.28 || u > 0.72) return null;
          if (v < 0.1) return [36, 28, 26];
          if (v < 0.17) return [245, 242, 232]; // hachimaki headband
          if (Math.abs(v - 0.25) < 0.03 && (Math.abs(u - 0.42) < 0.05 || Math.abs(u - 0.58) < 0.05)) return [30, 24, 22];
          return [238, 192, 152];
        }
        if (u < 0.18 || u > 0.82) return null;
        if (u > 0.3 && u < 0.7 && v > 0.48) return [232, 224, 202]; // apron
        return [48, 74, 102];
      }, camRot, horizonY);

      // 2. Calico Stall Cat
      this._drawBillboardSprite(1.85, 0, 1.05, 0.42, 0.42, (u, v) => {
        if (v < 0.22) {
          if ((u > 0.22 && u < 0.36) || (u > 0.64 && u < 0.78)) return u < 0.5 ? [214, 132, 62] : [54, 42, 36];
          return null;
        }
        if (u < 0.2 || u > 0.8) return null;
        if (v < 0.48 && (Math.abs(u - 0.38) < 0.06 || Math.abs(u - 0.62) < 0.06)) return [42, 34, 30];
        if (u > 0.55 && v > 0.5) return [214, 132, 62];
        return [242, 236, 222];
      }, camRot, horizonY);

      // 3. Teal Bicycle parked left of stall
      this._drawBillboardSprite(-2.6, 0, 0.95, 1.45, 1.05, (u, v) => {
        // Two wheels
        const w1 = Math.hypot((u - 0.25) * 1.45, (v - 0.7) * 1.05);
        const w2 = Math.hypot((u - 0.75) * 1.45, (v - 0.7) * 1.05);
        if ((w1 > 0.24 && w1 < 0.33) || (w2 > 0.24 && w2 < 0.33)) return [32, 38, 42];
        if (w1 <= 0.06 || w2 <= 0.06) return [160, 172, 180];
        // Frame bars
        if (v > 0.35 && v < 0.65 && Math.abs(u - 0.5) < 0.22 && ((u + v) * 8) % 2 < 0.5) return pal.bikeMid;
        // Rear basket
        if (u > 0.14 && u < 0.34 && v > 0.22 && v < 0.42) return [84, 58, 38];
        return null;
      }, camRot, horizonY);

      // 4. Connected Remote Players in 3D space!
      for (const peer of this.twoD.remotePeersMap.values()) {
        const wx = (peer.x - 220) * 0.05;
        const wz = (peer.y - 198) * 0.25 + 1.2;
        const wy = peer.sitting ? 0.35 : 0;
        const prof = peer.profile || {};
        const jacket = hexToRgb(prof.outfitColor || '#d6604e');
        const hair = hexToRgb(prof.hairColor || '#241c1a');
        const stride = peer.walking ? Math.sin(peer.walkPhase || 0) * 0.12 : 0;

        this._drawBillboardSprite(wx, wy, wz, 0.68, peer.sitting ? 1.25 : 1.65, (u, v) => {
          if (v < 0.24) {
            if (u < 0.28 || u > 0.72) return null;
            if (v < 0.08) return hair;
            if (Math.abs(v - 0.16) < 0.025 && (Math.abs(u - 0.42) < 0.05 || Math.abs(u - 0.58) < 0.05)) return [28, 24, 24];
            return [236, 188, 148];
          }
          if (v < 0.66) {
            if (u < 0.16 || u > 0.84) return null;
            return jacket;
          }
          const leftLeg = Math.abs(u - (0.38 + stride)) < 0.1;
          const rightLeg = Math.abs(u - (0.62 - stride)) < 0.1;
          if (leftLeg || rightLeg) return [46, 54, 68];
          return null;
        }, camRot, horizonY);
      }
    }

    _draw3DWeather(pal, t) {
      const season = this.twoD.targetSeason;
      if (season === 'rainy') {
        const rainCol = packRgb(184, 212, 235);
        for (const d of this.twoD.rain) {
          const sx = Math.round((d.x / 440) * W);
          const sy = Math.round((d.y / 240) * H);
          for (let step = 0; step < 5; step++) {
            const px = sx - (step >> 1);
            const py = sy + step;
            if (px >= 0 && px < W && py >= 0 && py < H) this.buf32[py * W + px] = rainCol;
          }
        }
      } else if (season === 'winter') {
        const snowCol = packRgb(245, 250, 255);
        for (const fl of this.twoD.snow) {
          const sx = Math.round((fl.x / 440) * W);
          const sy = Math.round((fl.y / 240) * H);
          if (sx >= 0 && sx < W && sy >= 0 && sy < H) this.buf32[sy * W + sx] = snowCol;
        }
      } else if (season === 'spring') {
        const petalCol = packRgb(255, 198, 220);
        for (const p of this.twoD.petals) {
          const sx = Math.round((p.x / 440) * W);
          const sy = Math.round((p.y / 240) * H);
          if (sx >= 0 && sx < W && sy >= 0 && sy < H) this.buf32[sy * W + sx] = petalCol;
        }
      } else if (season === 'autumn') {
        const leafCol = packRgb(235, 112, 52);
        for (const lf of this.twoD.leaves) {
          const sx = Math.round((lf.x / 440) * W);
          const sy = Math.round((lf.y / 240) * H);
          if (sx >= 0 && sx < W && sy >= 0 && sy < H) this.buf32[sy * W + sx] = leafCol;
        }
      } else if (pal.nightFactor > 0.35) {
        const ffCol = packRgb(235, 255, 130);
        for (const ff of this.twoD.fireflies) {
          if (Math.sin(t * ff.freq + ff.phase) > 0.3) {
            const sx = Math.round((ff.baseX / 440) * W);
            const sy = Math.round(H * 0.55 + Math.sin(t + ff.phase) * 24);
            if (sx >= 0 && sx < W && sy >= 0 && sy < H) this.buf32[sy * W + sx] = ffCol;
          }
        }
      }
    }

    _drawFirstPersonOverlay(pal, t) {
      // Tiny calm center crosshair dot
      const cx = W >> 1;
      const cy = H >> 1;
      this.buf32[cy * W + cx] = packRgb(255, 255, 255);

      // Held steaming teacup in lower-right corner when player has tea
      if (this.twoD.player.hasCup) {
        const cupX = W - 44;
        const cupY = H - 28 + Math.round(this.cam.walkBob * 40);
        for (let dy = 0; dy < 16; dy++) {
          for (let dx = 0; dx < 16; dx++) {
            const px = cupX + dx;
            const py = cupY + dy;
            if (px < 0 || px >= W || py < 0 || py >= H) continue;
            if (dy < 3 && dx >= 3 && dx <= 12) {
              this.buf32[py * W + px] = packRgb(168, 128, 72); // warm tea surface
            } else if (dx >= 2 && dx <= 13) {
              this.buf32[py * W + px] = packRgb(240, 232, 214); // ceramic cup
            }
          }
        }
        // Subtle rising steam pixel
        const sy = cupY - 3 - Math.round((t * 5) % 8);
        const sx = cupX + 7 + Math.round(Math.sin(t * 3) * 2);
        if (sy > 0 && sx >= 0 && sx < W) {
          this.buf32[sy * W + sx] = packRgb(245, 250, 255);
        }
      }
    }

    /**
     * Project remote players' 3D heads onto screen coordinates for nametags & speech bubbles
     */
    getOverlayEntities() {
      const rect = this.canvas.getBoundingClientRect();
      const scale = Math.max(rect.width / W, rect.height / H);
      const offX = (rect.width - W * scale) * 0.5;
      const offY = rect.height - H * scale;
      const horizonY = Math.round(H * 0.5 + Math.sin(this.cam.pitch) * FOCAL);

      const sinY = Math.sin(this.cam.yaw);
      const cosY = Math.cos(this.cam.yaw);
      const sinP = Math.sin(this.cam.pitch);
      const cosP = Math.cos(this.cam.pitch);

      const list = [];
      for (const peer of this.twoD.remotePeersMap.values()) {
        const wx = (peer.x - 220) * 0.05;
        const wz = (peer.y - 198) * 0.25 + 1.2;
        const wy = peer.sitting ? 1.55 : 1.85;
        const c = this._toCam(wx, wy, wz, sinY, cosY, sinP, cosP);
        if (c.z <= 0.4 || c.z > 18) continue;

        const vx = W * 0.5 + (c.x / c.z) * FOCAL;
        const vy = horizonY - (c.y / c.z) * FOCAL;
        if (vx < 10 || vx > W - 10 || vy < 8 || vy > H - 8) continue;

        list.push({
          id: peer.id,
          sx: offX + vx * scale,
          sy: offY + vy * scale,
          name: (peer.profile && peer.profile.name) || 'Traveler',
          chat: peer.chat || null,
          isYou: false
        });
      }
      return list;
    }
  }

  global.FirstPersonRenderer = FirstPersonRenderer;
})(window);
