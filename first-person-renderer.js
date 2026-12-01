/**
 * HD-2D Pixel-Art 3D Renderer (440x240)
 * Supports BOTH:
 *  - 'third': 3D Full-Body mode (shows your own customized avatar walking/sitting in 3D!)
 *  - 'fpv':   3D First-Person View (eye-level camera with held cup/dish!)
 */
(function (global) {
  'use strict';

  const W = 440;
  const H = 240;
  const FOCAL = 250;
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

  function makeTextures() {
    const tex = {};
    const mk = (fn) => {
      const arr = new Array(1024);
      for (let y = 0; y < 32; y++) {
        for (let x = 0; x < 32; x++) {
          arr[y * 32 + x] = fn(x, y);
        }
      }
      return arr;
    };

    tex.wood = mk((x, y) => {
      if (y === 0 || y === 15 || y === 31) return 0.72;
      if (x === 0 || x === 31) return 0.84;
      return ((x * 5 + y * 11) % 17 === 0) ? 0.91 : (((x + y * 3) % 13 === 0) ? 1.06 : 1.0);
    });

    tex.redPlank = mk((x, y) => {
      if (x % 5 === 0) return 0.74;
      if (y < 2) return 0.68;
      if (y === 31) return 0.78;
      return ((x + y * 7) % 19 === 0) ? 0.93 : 1.02;
    });

    tex.roof = mk((x, y) => {
      if (x % 3 === 0) return 0.76;
      if (y > 28) return 0.65;
      return (y % 6 === 0) ? 0.9 : 1.06;
    });

    // Clean paper & cloth textures with subtle border + red hanko seal (real text renders crisply via sign overlay)
    tex.poster = mk((x, y) => {
      if (x === 0 || x === 31 || y === 0 || y === 31) return 0.86;
      return ((x + y) % 13 === 0) ? 0.97 : 1.0;
    });

    tex.banner = mk((x, y) => {
      if (x <= 1 || x >= 30 || y <= 1 || y >= 30) return 0.9;
      return ((x * 3 + y) % 17 === 0) ? 0.97 : 1.0;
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

      this.perspective = 'third'; // 'third' (Full Body) | 'fpv' (First-Person)
      this.isCooking = false;

      // Physical avatar state in 3D meadow
      this.avatar = {
        x: 0,
        y: 0,
        z: 3.4,
        yaw: 0,
        vy: 0,
        grounded: true,
        sitting: false,
        bobPhase: 0,
        walkBob: 0
      };

      // Rendered camera state (follows avatar either at eye-level or behind shoulder)
      this.cam = {
        x: 0,
        y: 1.85,
        z: 6.0,
        yaw: 0,
        pitch: -0.06
      };

      this.inputMove = { fwd: 0, strafe: 0 };
      this.inputTurn = 0;

      this.trees = [
        { x: -6.8, z: -4.8, h: 3.6, r: 1.5 },
        { x: 7.4, z: -4.2, h: 3.9, r: 1.6 },
        { x: -8.5, z: 4.8, h: 3.3, r: 1.4 },
        { x: 8.2, z: 5.5, h: 3.7, r: 1.55 },
        { x: -4.2, z: -9.0, h: 3.8, r: 1.5 },
        { x: 4.8, z: -8.6, h: 3.3, r: 1.35 }
      ];

      this.tufts = [];
      for (let i = 0; i < 65; i++) {
        const angle = (i * 2.39996) % (Math.PI * 2);
        const rad = 1.9 + ((i * 17) % 100) * 0.085;
        const tx = Math.cos(angle) * rad;
        const tz = Math.sin(angle) * rad;
        if (Math.abs(tx) < 1.9 && Math.abs(tz) < 1.3) continue;
        this.tufts.push({
          x: tx,
          z: tz,
          phase: i * 0.7,
          hasFlower: i % 4 === 0
        });
      }

      this.fencePosts = [];
      for (let x = -11; x <= 11; x += 2.2) {
        if (Math.abs(x) > 1.8) this.fencePosts.push({ x, z: -10.5 });
      }
      for (let z = -8.5; z <= 10; z += 2.4) {
        this.fencePosts.push({ x: -11, z });
        this.fencePosts.push({ x: 11, z });
      }

      this._syncCameraFromAvatar();
    }

    setPerspective(mode) {
      if (mode !== 'third' && mode !== 'fpv') return;
      this.perspective = mode;
      this.cam.pitch = mode === 'third' ? -0.08 : 0.03;
      this._syncCameraFromAvatar();
    }

    setCooking(cooking) {
      this.isCooking = Boolean(cooking);
    }

    syncFrom2DPlayer() {
      const pose = this.twoD.getPlayerPose();
      if (pose.sitting) {
        this.avatar.sitting = true;
        this.avatar.x = -1.35;
        this.avatar.z = 1.35;
        this.avatar.y = 0;
        this.avatar.yaw = -0.25;
      } else {
        this.avatar.sitting = false;
        this.avatar.x = Math.max(-10.2, Math.min(10.2, (pose.x - 220) * 0.05));
        this.avatar.z = Math.max(-9.5, Math.min(10.2, (pose.y - 198) * 0.25 + 1.2));
        this.avatar.y = 0;
        this.avatar.yaw = this.avatar.z > 0 ? 0 : Math.PI;
      }
      this._syncCameraFromAvatar();
    }

    syncTo2DPlayer() {
      const p = this.twoD.player;
      if (this.avatar.sitting) {
        this.twoD.setPlayerSitting(true);
      } else {
        p.sitting = false;
        p.x = Math.max(22, Math.min(418, 220 + this.avatar.x / 0.05));
        p.y = Math.max(198, Math.min(232, 198 + (this.avatar.z - 1.2) / 0.25));
        p.dir = Math.sin(this.avatar.yaw) <= 0 ? 1 : -1;
        p.walking = this.inputMove.fwd !== 0 || this.inputMove.strafe !== 0;
        p.walkPhase = this.avatar.bobPhase;
      }
    }

    _syncCameraFromAvatar() {
      this.cam.yaw = this.avatar.yaw;
      if (this.perspective === 'fpv') {
        const eyeH = this.avatar.sitting ? 1.08 : 1.52;
        this.cam.x = this.avatar.x;
        this.cam.z = this.avatar.z;
        this.cam.y = this.avatar.y + eyeH + this.avatar.walkBob;
      } else {
        const dist = 3.35;
        const sinY = Math.sin(this.avatar.yaw);
        const cosY = Math.cos(this.avatar.yaw);
        this.cam.x = Math.max(-11.2, Math.min(11.2, this.avatar.x + sinY * dist));
        this.cam.z = Math.max(-11.2, Math.min(11.8, this.avatar.z + cosY * dist));
        const baseH = this.avatar.sitting ? 1.55 : 1.72;
        this.cam.y = Math.max(0.75, this.avatar.y + baseH - this.cam.pitch * 1.1);
      }
    }

    setMovement(fwd, strafe, turn) {
      this.inputMove.fwd = fwd;
      this.inputMove.strafe = strafe;
      this.inputTurn = turn;
      if ((fwd !== 0 || strafe !== 0) && this.avatar.sitting) {
        this.avatar.sitting = false;
        this.avatar.z += 0.55;
        this.avatar.y = 0;
      }
    }

    lookBy(dYaw, dPitch) {
      this.avatar.yaw += dYaw;
      this.cam.pitch = Math.max(-0.48, Math.min(0.45, this.cam.pitch + dPitch));
      this._syncCameraFromAvatar();
    }

    jump() {
      if (this.avatar.sitting) {
        this.avatar.sitting = false;
        this.avatar.z += 0.55;
        this.avatar.y = 0;
        return;
      }
      if (this.avatar.grounded) {
        this.avatar.vy = 4.2;
        this.avatar.grounded = false;
      }
    }

    setSitting(sitting) {
      this.avatar.sitting = Boolean(sitting);
      if (this.avatar.sitting) {
        this.avatar.x = -1.35;
        this.avatar.z = 1.35;
        this.avatar.y = 0;
        this.avatar.yaw = -0.25;
        this.avatar.vy = 0;
        this.avatar.grounded = true;
      } else {
        this.avatar.y = 0;
        if (Math.hypot(this.avatar.x + 1.35, this.avatar.z - 1.35) < 0.8) {
          this.avatar.z = 2.05;
        }
      }
      this._syncCameraFromAvatar();
      this.syncTo2DPlayer();
    }

    hitTestCenter(normX = 0.5, normY = 0.5) {
      const rayDx = (normX - 0.5) * W / FOCAL;
      const sinY = Math.sin(this.cam.yaw);
      const cosY = Math.cos(this.cam.yaw);

      const dirX = -sinY + rayDx * cosY;
      const dirZ = -cosY - rayDx * sinY;
      const len = Math.hypot(dirX, dirZ) || 1;
      const rx = dirX / len;
      const rz = dirZ / len;

      const testSpot = (tx, tz, radius) => {
        const vx = tx - this.cam.x;
        const vz = tz - this.cam.z;
        const proj = vx * rx + vz * rz;
        if (proj < 0 || proj > 8.5) return Infinity;
        const perp = Math.abs(vx * rz - vz * rx);
        return perp <= radius ? proj : Infinity;
      };

      for (const peer of this.twoD.remotePeersMap.values()) {
        const wx = (peer.x - 220) * 0.05;
        const wz = (peer.y - 198) * 0.25 + 1.2;
        if (testSpot(wx, wz, 0.75) < 7.5) {
          return { kind: 'peer', peer };
        }
      }

      const targets = [
        { kind: 'cat', x: 1.85, z: 1.05, r: 0.55 },
        { kind: 'bell', x: -2.65, z: 0.95, r: 0.75 },
        { kind: 'chime', x: -1.7, z: 0.9, r: 0.55 },
        { kind: 'lantern', x: -0.65, z: 0.85, r: 0.55 },
        { kind: 'bench', x: -1.35, z: 1.35, r: 0.65 },
        { kind: 'tea', x: 0.1, z: 0.35, r: 1.5 }
      ];

      let best = { kind: 'sky', dist: Infinity };
      for (const t of targets) {
        const d = testSpot(t.x, t.z, t.r);
        if (d < best.dist) best = { kind: t.kind, dist: d };
      }
      if (best.kind !== 'sky') return { kind: best.kind };
      return { kind: 'sky' };
    }

    update(dt) {
      if (dt <= 0) return;

      if (this.inputTurn !== 0) {
        this.avatar.yaw += this.inputTurn * 2.1 * dt;
      }

      const moveSpeed = 3.6;
      const sinY = Math.sin(this.avatar.yaw);
      const cosY = Math.cos(this.avatar.yaw);

      if ((this.inputMove.fwd !== 0 || this.inputMove.strafe !== 0) && !this.avatar.sitting) {
        const f = this.inputMove.fwd;
        const s = this.inputMove.strafe;
        const mag = Math.hypot(f, s) || 1;
        const nf = f / mag;
        const ns = s / mag;

        const dx = (-sinY * nf + cosY * ns) * moveSpeed * dt;
        const dz = (-cosY * nf - sinY * ns) * moveSpeed * dt;

        let nx = Math.max(-10.2, Math.min(10.2, this.avatar.x + dx));
        let nz = Math.max(-9.8, Math.min(10.2, this.avatar.z + dz));

        if (nx > -1.75 && nx < 1.75 && nz > -0.95 && nz < 0.95) {
          if (Math.abs(this.avatar.x) >= 1.75) nx = this.avatar.x;
          if (Math.abs(this.avatar.z) >= 0.95) nz = this.avatar.z;
        }

        this.avatar.x = nx;
        this.avatar.z = nz;
        this.avatar.bobPhase += dt * 9.5;
        this.avatar.walkBob = Math.sin(this.avatar.bobPhase) * 0.032;
      } else {
        this.avatar.walkBob *= 0.82;
      }

      if (!this.avatar.sitting && !this.avatar.grounded) {
        this.avatar.y += this.avatar.vy * dt;
        this.avatar.vy -= 12.5 * dt;
        if (this.avatar.y <= 0) {
          this.avatar.y = 0;
          this.avatar.vy = 0;
          this.avatar.grounded = true;
        }
      }

      this._syncCameraFromAvatar();
      this.syncTo2DPlayer();
    }

    // --- 3D Rasterizer ---

    _toCam(wx, wy, wz, sinY, cosY, sinP, cosP) {
      const dx = wx - this.cam.x;
      const dy = wy - this.cam.y;
      const dz = wz - this.cam.z;

      const rx = dx * cosY - dz * sinY;
      const rz = -dx * sinY - dz * cosY;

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

    _drawTexturedTri(v0, v1, v2, baseRgb, tex, horizonY, lanternOn) {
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
        const beta = (py - (secondHalf ? v1.sy : v0.sy)) / segH;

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
          const tx = ((u * 32) | 0) & 31;
          const ty = ((v * 32) | 0) & 31;
          const m = tex[ty * 32 + tx];

          const fog = Math.min(0.45, Math.max(0, (z - 12) / 22));
          let r = baseRgb[0] * m;
          let g = baseRgb[1] * m;
          let b = baseRgb[2] * m;

          if (lanternOn && z < 7.5) {
            r = Math.min(255, r + 24 * (1 - z / 7.5));
            g = Math.min(255, g + 14 * (1 - z / 7.5));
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

    _drawQuad3D(pts, baseRgb, tex, camRot, horizonY, lanternOn) {
      const { sinY, cosY, sinP, cosP } = camRot;
      const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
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
        this._drawTexturedTri(proj[0], proj[i], proj[i + 1], baseRgb, tex, horizonY, lanternOn);
      }
    }

    _drawBox(x0, y0, z0, x1, y1, z1, baseRgb, tex, camRot, horizonY, lanternOn) {
      const cx = this.cam.x;
      const cy = this.cam.y;
      const cz = this.cam.z;

      if (cz > z1) this._drawQuad3D([[x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1]], shadeRgb(baseRgb, 1.0), tex, camRot, horizonY, lanternOn);
      if (cz < z0) this._drawQuad3D([[x1, y1, z0], [x0, y1, z0], [x0, y0, z0], [x1, y0, z0]], shadeRgb(baseRgb, 0.86), tex, camRot, horizonY, lanternOn);
      if (cx > x1) this._drawQuad3D([[x1, y1, z1], [x1, y1, z0], [x1, y0, z0], [x1, y0, z1]], shadeRgb(baseRgb, 0.92), tex, camRot, horizonY, lanternOn);
      if (cx < x0) this._drawQuad3D([[x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [x0, y0, z0]], shadeRgb(baseRgb, 0.84), tex, camRot, horizonY, lanternOn);
      if (cy > y1) this._drawQuad3D([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], shadeRgb(baseRgb, 1.08), tex, camRot, horizonY, lanternOn);
      if (cy < y0) this._drawQuad3D([[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]], shadeRgb(baseRgb, 0.7), tex, camRot, horizonY, lanternOn);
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

      const fog = Math.min(0.45, Math.max(0, (c.z - 12) / 22));
      const fogCol = this._fogRgb;

      for (let py = yMin; py <= yMax; py++) {
        const v = (py - sy0) / pixH;
        const rowOff = py * W;
        for (let px = xMin; px <= xMax; px++) {
          const idx = rowOff + px;
          if (c.z >= this.zBuf[idx]) continue;
          const u = (px - sx0) / pixW;
          let rgb = drawFn(u, v);
          if (!rgb) continue;
          if (fog > 0) rgb = lerpRgb(rgb, fogCol, fog);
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

      this.zBuf.fill(9999);

      this._drawSkyAndCloudsAndGround(pal, t, horizonY, camRot, lanternOn);
      this._drawStallArchitecture(pal, t, camRot, horizonY, lanternOn);
      this._drawPixelArtDioramaSprites(pal, t, camRot, horizonY, lanternOn);
      this._draw3DWeather(pal, t);
      if (this.perspective === 'fpv') {
        this._drawFirstPersonOverlay(pal, t);
      }

      this.ctx.putImageData(this.imageData, 0, 0);
    }

    _drawSkyAndCloudsAndGround(pal, t, horizonY, camRot, lanternOn) {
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

      const cloudShift = Math.round(this.cam.yaw * 140 + Math.sin(t * 0.14) * 6);
      const puffs = this.twoD.cloudPuffs;
      for (let y = 0; y < skyLimit; y++) {
        const virtualCloudY = 202 - (skyLimit - y) * 1.28;
        const bRow = BAYER4[y & 3];
        for (let x = 0; x < W; x++) {
          const wx = ((x + cloudShift) % 520 + 520) % 520 - 40;
          let inside = false;
          let shadeScore = 0;
          for (let i = 0; i < puffs.length; i++) {
            const p = puffs[i];
            const dx = wx - p.x;
            const dy = virtualCloudY - p.y;
            const d2 = dx * dx + dy * dy;
            const r2 = p.r * p.r;
            if (d2 <= r2) {
              inside = true;
              const depth = 1 - Math.sqrt(d2) / p.r;
              const lightDot = (-dx * 0.65 - dy * 0.75) / p.r;
              shadeScore = Math.max(shadeScore, lightDot + depth * 0.45);
            }
          }
          if (!inside) continue;
          const s = shadeScore + (bRow[x & 3] - 7.5) / 42;
          let rgb = s > 0.56 ? pal.cloudHi : (s > 0.16 ? pal.cloudMid : (s > -0.18 ? pal.cloudShade : pal.cloudDeep));
          if (virtualCloudY > 186 && s < 0.22) rgb = pal.cloudDeep;
          this.buf32[y * W + x] = packRgb(rgb[0], rgb[1], rgb[2]);
        }
      }

      const sunDir = { x: -0.45, y: 0.36, z: -0.82 };
      const cCel = {
        x: sunDir.x * camRot.cosY - sunDir.z * camRot.sinY,
        y: sunDir.y * camRot.cosP - (-sunDir.x * camRot.sinY - sunDir.z * camRot.cosY) * camRot.sinP,
        z: sunDir.y * camRot.sinP + (-sunDir.x * camRot.sinY - sunDir.z * camRot.cosY) * camRot.cosP
      };
      if (cCel.z > 0.2) {
        const sx = Math.round(W * 0.5 + (cCel.x / cCel.z) * FOCAL);
        const sy = Math.round(horizonY - (cCel.y / cCel.z) * FOCAL);
        const celCol = pal.nightFactor > 0.5 ? [248, 245, 222] : pal.sunColor;
        const r = 9;
        for (let dy = -r - 5; dy <= r + 5; dy++) {
          for (let dx = -r - 5; dx <= r + 5; dx++) {
            const dist = Math.hypot(dx, dy);
            const px = sx + dx;
            const py = sy + dy;
            if (px < 0 || px >= W || py < 0 || py >= skyLimit) continue;
            if (dist <= r) {
              this.buf32[py * W + px] = packRgb(celCol[0], celCol[1], celCol[2]);
            } else if (dist <= r + 5 && (1 - (dist - r) / 5) * 0.4 > (BAYER4[py & 3][px & 3] + 0.5) / 16) {
              this.buf32[py * W + px] = packRgb(celCol[0], celCol[1], celCol[2]);
            }
          }
        }
      }

      if (pal.starAlpha > 0.1) {
        for (let i = 0; i < 48; i++) {
          const sx = ((i * 73 + Math.round(-this.cam.yaw * 140)) % W + W) % W;
          const sy = (i * 29) % Math.max(10, skyLimit - 6);
          if (Math.sin(t * 2 + i) > -0.2) {
            this.buf32[sy * W + sx] = packRgb(248, 246, 228);
          }
        }
      }

      const eyeH = this.cam.y;
      const sinY = camRot.sinY;
      const cosY = camRot.cosY;
      const fogCol = this._fogRgb;
      const halfAngle = (W * 0.5) / FOCAL;
      const dirLX = -sinY - halfAngle * cosY;
      const dirLZ = -cosY + halfAngle * sinY;
      const dirRX = -sinY + halfAngle * cosY;
      const dirRZ = -cosY - halfAngle * sinY;

      for (let y = Math.max(0, skyLimit); y < H; y++) {
        const p = Math.max(0.5, y - horizonY);
        const rowDist = (eyeH * FOCAL) / p;
        const fog = Math.min(0.68, Math.max(0, (rowDist - 8) / 22));
        const stepX = (rowDist * (dirRX - dirLX)) / W;
        const stepZ = (rowDist * (dirRZ - dirLZ)) / W;
        let wx = this.cam.x + rowDist * dirLX;
        let wz = this.cam.z + rowDist * dirLZ;
        const rowOff = y * W;
        const bRow = BAYER4[y & 3];

        for (let x = 0; x < W; x++) {
          const pathOffset = Math.sin(wz * 0.65) * 0.25;
          const isPath = Math.abs(wx - pathOffset) < 0.62 && wz > 0.8 && wz < 8.5;
          const dither = (bRow[x & 3] - 7.5) / 26;
          const wave = Math.sin(wx * 1.4 + wz * 1.1) * 0.35 + Math.cos(wx * 2.9 - wz * 2.1) * 0.25;

          let rgb;
          if (isPath && (wave + dither > -0.2)) {
            rgb = lerpRgb(pal.woodMid, pal.grassMid, 0.28);
          } else if (wave + dither > 0.24) {
            rgb = pal.grassLight;
          } else if (wave + dither < -0.24) {
            rgb = pal.grassBack;
          } else {
            rgb = pal.grassMid;
          }

          if (Math.abs(wx) < 1.8 && Math.abs(wz) < 1.05) {
            rgb = lerpRgb(rgb, pal.grassDark, 0.45);
          }

          if (pal.puddleAlpha > 0.2 && Math.sin(wx * 1.9) * Math.cos(wz * 1.7) > 0.68) {
            rgb = lerpRgb(rgb, pal.skyStops[3], 0.55);
          }

          if (lanternOn) {
            const distLantern = Math.hypot(wx + 0.4, wz - 0.85);
            if (distLantern < 3.6) {
              const g = (1 - distLantern / 3.6) * (pal.nightFactor > 0.5 ? 0.52 : 0.26);
              rgb = lerpRgb(rgb, [255, 190, 88], g);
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

    _drawStallArchitecture(pal, t, camRot, horizonY, lanternOn) {
      const box = (x0, y0, z0, x1, y1, z1, rgb, tex) =>
        this._drawBox(x0, y0, z0, x1, y1, z1, rgb, tex, camRot, horizonY, lanternOn);

      box(-1.62, 0, -0.78, -1.48, 2.22, -0.64, pal.woodDark, TEXTURES.wood);
      box(1.48, 0, -0.78, 1.62, 2.22, -0.64, pal.woodDark, TEXTURES.wood);
      box(-1.62, 0, 0.64, -1.48, 2.22, 0.78, pal.woodDark, TEXTURES.wood);
      box(1.48, 0, 0.64, 1.62, 2.22, 0.78, pal.woodDark, TEXTURES.wood);

      box(-1.5, 0.16, -0.68, 1.5, 1.05, 0.7, pal.redPanel, TEXTURES.redPlank);
      box(-0.56, 0.36, 0.7, -0.08, 0.92, 0.72, [242, 237, 224], TEXTURES.poster);
      box(0.08, 0.36, 0.7, 0.56, 0.92, 0.72, [238, 232, 218], TEXTURES.poster);

      box(-1.68, 1.04, -0.76, 1.68, 1.15, 0.88, pal.woodHi, TEXTURES.wood);
      box(-1.5, 1.15, -0.72, 1.5, 2.22, -0.62, [34, 46, 48], TEXTURES.wood);
      box(0.72, 1.48, -0.62, 1.25, 2.02, -0.58, pal.redPanel, TEXTURES.poster);

      // Countertop Glass Jar, Kettle & Spice Box
      box(-1.35, 1.15, 0.25, -1.08, 1.46, 0.52, [152, 202, 196], TEXTURES.solid);
      box(-0.34, 1.15, 0.28, -0.02, 1.4, 0.56, [172, 96, 62], TEXTURES.solid);
      box(0.42, 1.15, 0.22, 0.92, 1.36, 0.54, pal.woodMid, TEXTURES.wood);

      box(-1.92, 2.22, -0.95, 1.92, 2.38, 1.05, pal.woodMid, TEXTURES.roof);
      box(-1.72, 2.38, -0.78, 1.72, 2.48, 0.88, pal.woodHi, TEXTURES.roof);
      if (pal.snowCover > 0.2) {
        box(-1.94, 2.4, -0.96, 1.94, 2.54, 1.06, [242, 248, 255], TEXTURES.solid);
      }

      const lanternCol = lanternOn ? [255, 204, 96] : [218, 202, 174];
      box(-0.76, 1.74, 0.75, -0.54, 2.06, 0.94, lanternCol, TEXTURES.solid);

      box(1.98, 0, 0.72, 2.06, 2.42, 0.8, pal.woodMid, TEXTURES.wood);
      const sway = Math.sin(t * pal.windSpeed) * 0.07;
      box(2.06, 0.65, 0.74 + sway, 2.72, 2.32, 0.78 + sway, pal.bannerBg, TEXTURES.banner);

      box(-1.72, 0.36, 1.14, -0.98, 0.45, 1.54, pal.woodHi, TEXTURES.wood);
      box(-1.64, 0, 1.2, -1.52, 0.36, 1.48, pal.woodDark, TEXTURES.wood);
      box(-1.18, 0, 1.2, -1.06, 0.36, 1.48, pal.woodDark, TEXTURES.wood);

      for (const fp of this.fencePosts) {
        box(fp.x - 0.08, 0, fp.z - 0.08, fp.x + 0.08, 0.7, fp.z + 0.08, pal.woodDark, TEXTURES.wood);
      }
    }

    _drawPlayerAvatarBillboard(wx, wy, wz, prof, walking, walkPhase, sitting, camRot, horizonY) {
      const jacket = hexToRgb(prof.outfitColor || '#d6604e');
      const jacketShade = shadeRgb(jacket, 0.76);
      const hair = hexToRgb(prof.hairColor || '#241c1a');
      const stride = walking ? Math.sin(walkPhase || 0) * 0.1 : 0;
      const gender = prof.gender || 'neutral';

      let hat = prof.hat || 'auto';
      if (hat === 'auto') {
        if (this.twoD.targetSeason === 'winter') hat = 'beanie';
        else if (this.twoD.targetSeason === 'summer') hat = 'straw';
        else hat = 'none';
      }

      this._drawBillboardSprite(wx, wy, wz, 0.62, sitting ? 1.22 : 1.56, (u, v) => {
        if (v < 0.32) {
          if (hat === 'straw' && v < 0.12 && u > 0.12 && u < 0.88) return [232, 204, 132];
          if (hat === 'beanie' && v < 0.13 && u > 0.24 && u < 0.76) {
            return v < 0.04 && Math.abs(u - 0.5) < 0.08 ? [245, 248, 252] : lerpRgb(jacket, [240, 240, 245], 0.35);
          }
          if (hat === 'cap') {
            if (v < 0.11 && u > 0.25 && u < 0.86) return lerpRgb(jacket, [255, 255, 255], 0.25);
            if (v >= 0.08 && v < 0.13 && u >= 0.65 && u <= 0.9) return lerpRgb(jacket, [20, 24, 32], 0.2);
          }
          if (hat === 'ribbon' && v >= 0.04 && v <= 0.12 && u >= 0.2 && u <= 0.34) return [236, 98, 128];
          if (u < 0.27 || u > 0.73) {
            if (gender === 'feminine' && v > 0.12 && (u > 0.2 && u < 0.8)) return hair;
            return null;
          }
          if (v < 0.11) return hair;
          if (Math.abs(v - 0.21) < 0.025 && (Math.abs(u - 0.41) < 0.045 || Math.abs(u - 0.59) < 0.045)) {
            return [28, 24, 24];
          }
          return [236, 188, 148];
        }
        if (v < 0.68) {
          const inArmL = u >= 0.12 && u < 0.26 && v >= 0.34 && v < 0.62;
          const inArmR = u > 0.74 && u <= 0.88 && v >= 0.34 && v < 0.62;
          if (inArmL || inArmR) {
            return v > 0.54 ? [236, 188, 148] : jacketShade;
          }
          if (u >= 0.26 && u <= 0.74) {
            if (gender === 'feminine' && v > 0.54) return jacketShade;
            return u > 0.58 ? jacketShade : jacket;
          }
          return null;
        }
        const leftLeg = Math.abs(u - (0.39 + stride)) < 0.095;
        const rightLeg = Math.abs(u - (0.61 - stride)) < 0.095;
        if (leftLeg || rightLeg) {
          return v > 0.9 ? [32, 28, 30] : [46, 54, 68];
        }
        return null;
      }, camRot, horizonY);
    }

    _drawPixelArtDioramaSprites(pal, t, camRot, horizonY) {
      const windPhase = t * pal.windSpeed;

      // 1. Rounded Pixel Trees
      for (const tr of this.trees) {
        this._drawBillboardSprite(tr.x, 0, tr.z, tr.r * 2.2, tr.h, (u, v) => {
          if (v > 0.56) {
            if (Math.abs(u - 0.5) < 0.09) return u < 0.48 ? pal.woodHi : pal.woodDark;
            return null;
          }
          const puffs = [[0.5, 0.32, 0.32], [0.3, 0.44, 0.24], [0.7, 0.44, 0.24], [0.42, 0.2, 0.22], [0.6, 0.22, 0.2]];
          let inside = false;
          let shade = -1;
          for (const [cx, cy, rad] of puffs) {
            const dx = u - cx;
            const dy = v - cy;
            const d = Math.hypot(dx, dy);
            if (d <= rad) {
              inside = true;
              const s = (-dx * 0.7 - dy * 0.7) / rad + (1 - d / rad) * 0.4;
              if (s > shade) shade = s;
            }
          }
          if (!inside) return null;
          if (this.twoD.targetSeason === 'spring') return shade > 0.35 ? [255, 224, 236] : (shade > -0.1 ? [248, 178, 206] : [206, 126, 162]);
          if (pal.snowCover > 0.4) return shade > 0.2 ? [242, 248, 255] : (shade > -0.2 ? [196, 218, 236] : pal.leafDark);
          return shade > 0.32 ? pal.leafHi : (shade > -0.12 ? pal.leafMid : pal.leafDark);
        }, camRot, horizonY);
      }

      // 2. Swaying Grass Tufts & Wildflowers
      for (const tf of this.tufts) {
        const dCam = Math.hypot(tf.x - this.cam.x, tf.z - this.cam.z);
        if (dCam > 9.5) continue;
        const sway = Math.sin(windPhase * 1.2 + tf.phase) * 0.14;
        this._drawBillboardSprite(tf.x, 0, tf.z, 0.35, 0.32, (u, v) => {
          const bend = (1 - v) * sway;
          const b1 = Math.abs(u - (0.3 + bend)) < 0.08 && v > 0.25;
          const b2 = Math.abs(u - (0.5 + bend)) < 0.08 && v > 0.1;
          const b3 = Math.abs(u - (0.7 + bend)) < 0.08 && v > 0.35;
          if (tf.hasFlower && (this.twoD.targetSeason === 'spring' || this.twoD.targetSeason === 'summer') && v < 0.26 && Math.abs(u - (0.5 + bend)) < 0.14) {
            return this.twoD.targetSeason === 'spring' ? [255, 198, 222] : [255, 232, 130];
          }
          if (b2) return pal.grassLight;
          if (b1 || b3) return pal.grassMid;
          return null;
        }, camRot, horizonY);
      }

      // 3. Rounded Potted Shrubs
      const pots = [[-1.95, 0.95, 0.65], [2.05, 0.95, 0.72], [2.52, 0.88, 0.56]];
      for (const [px, pz, s] of pots) {
        this._drawBillboardSprite(px, 0, pz, s, s * 1.15, (u, v) => {
          if (v > 0.6) {
            const halfW = v < 0.7 ? 0.36 : 0.28;
            if (Math.abs(u - 0.5) < halfW) return u < 0.44 ? pal.potHi : (u > 0.62 ? pal.potDark : pal.potMid);
            return null;
          }
          const d = Math.hypot(u - 0.5, v - 0.35);
          if (d <= 0.34) return (u + v < 0.78) ? pal.leafHi : (d > 0.24 ? pal.leafDark : pal.leafMid);
          return null;
        }, camRot, horizonY);
      }

      // 4. Shop Owner behind counter (waves / cooks actively while 30s dish is cooking!)
      const cookingShift = this.isCooking ? Math.sin(t * 9) * 0.06 : 0;
      const ownerBob = Math.sin(t * (this.isCooking ? 7 : 2.5)) * 0.025;
      this._drawBillboardSprite(0.25 + cookingShift, 1.08 + ownerBob, -0.05, 0.58, 0.88, (u, v) => {
        if (v < 0.35) {
          if (u < 0.28 || u > 0.72) return null;
          if (v < 0.1) return [36, 28, 26];
          if (v < 0.17) return [245, 242, 232];
          if (Math.abs(v - 0.25) < 0.03 && (Math.abs(u - 0.42) < 0.05 || Math.abs(u - 0.58) < 0.05)) return [30, 24, 22];
          return [238, 192, 152];
        }
        if (u < 0.18 || u > 0.82) return null;
        if (u > 0.3 && u < 0.7 && v > 0.48) return [232, 224, 202];
        return [48, 74, 102];
      }, camRot, horizonY);

      // 5. Calico Cat
      this._drawBillboardSprite(1.85, 0, 1.05, 0.4, 0.4, (u, v) => {
        if (v < 0.22) {
          if ((u > 0.22 && u < 0.36) || (u > 0.64 && u < 0.78)) return u < 0.5 ? [214, 132, 62] : [54, 42, 36];
          return null;
        }
        if (u < 0.22 || u > 0.78) return null;
        if (v < 0.48 && (Math.abs(u - 0.38) < 0.06 || Math.abs(u - 0.62) < 0.06)) return [42, 34, 30];
        if (u > 0.55 && v > 0.5) return [214, 132, 62];
        return [242, 236, 222];
      }, camRot, horizonY);

      // 6. Clean, Crisp Bicycle Silhouette (thin tires, clear frame tubes, baskets & saddle)
      this._drawBillboardSprite(-2.72, 0, 0.95, 1.48, 0.95, (u, v) => {
        const w1 = Math.hypot((u - 0.22) * 1.48, (v - 0.72) * 0.95);
        const w2 = Math.hypot((u - 0.78) * 1.48, (v - 0.72) * 0.95);
        // Clean thin tires
        if ((w1 > 0.21 && w1 < 0.255) || (w2 > 0.21 && w2 < 0.255)) return [28, 34, 38];
        if (w1 <= 0.04 || w2 <= 0.04) return [180, 190, 198];
        if ((w1 < 0.21 && (Math.abs(u - 0.22) < 0.01 || Math.abs(v - 0.72) < 0.014)) ||
            (w2 < 0.21 && (Math.abs(u - 0.78) < 0.01 || Math.abs(v - 0.72) < 0.014))) {
          return [156, 168, 176];
        }
        // Frame bars
        const stay = Math.abs((v - 0.72) + (u - 0.22) * 1.1) < 0.025 && u >= 0.22 && u <= 0.44;
        const down = Math.abs((v - 0.72) + (u - 0.46) * 0.95) < 0.025 && u >= 0.46 && u <= 0.7;
        const fork = Math.abs((u - 0.78) * 2.2 + (v - 0.72)) < 0.045 && v >= 0.24 && v <= 0.72;
        const topBar = v > 0.47 && v < 0.51 && u >= 0.36 && u <= 0.68;
        if (stay || down || fork || topBar) return pal.bikeHi;
        // Saddle & handlebars
        if (u >= 0.38 && u <= 0.47 && v >= 0.36 && v <= 0.41) return [72, 46, 30];
        if (u >= 0.64 && u <= 0.74 && v >= 0.22 && v <= 0.27) return [42, 46, 52];
        // Rear woven crate & front wire basket
        if (u >= 0.12 && u <= 0.31 && v >= 0.32 && v <= 0.48) return [92, 62, 40];
        if (u >= 0.71 && u <= 0.85 && v >= 0.3 && v <= 0.45) return [84, 94, 100];
        return null;
      }, camRot, horizonY);

      // 7. Your Own Full-Body Customized Avatar (shown in 3D Full-Body mode!)
      if (this.perspective === 'third') {
        const walking = this.inputMove.fwd !== 0 || this.inputMove.strafe !== 0;
        this._drawPlayerAvatarBillboard(
          this.avatar.x,
          this.avatar.y + (this.avatar.sitting ? 0.34 : 0),
          this.avatar.z,
          this.twoD.player.profile,
          walking,
          this.avatar.bobPhase,
          this.avatar.sitting,
          camRot,
          horizonY
        );
      }

      // 8. Connected Remote Online Players
      for (const peer of this.twoD.remotePeersMap.values()) {
        const wx = (peer.x - 220) * 0.05;
        const wz = (peer.y - 198) * 0.25 + 1.2;
        const wy = peer.sitting ? 0.34 : 0;
        this._drawPlayerAvatarBillboard(wx, wy, wz, peer.profile || {}, peer.walking, peer.walkPhase, peer.sitting, camRot, horizonY);
      }
    }

    _draw3DWeather(pal, t) {
      const season = this.twoD.targetSeason;
      if (season === 'rainy') {
        const rainCol = packRgb(184, 212, 235);
        for (const d of this.twoD.rain) {
          const sx = Math.round(d.x);
          const sy = Math.round(d.y);
          for (let step = 0; step < 5; step++) {
            const px = sx - (step >> 1);
            const py = sy + step;
            if (px >= 0 && px < W && py >= 0 && py < H) this.buf32[py * W + px] = rainCol;
          }
        }
      } else if (season === 'winter') {
        const snowCol = packRgb(245, 250, 255);
        for (const fl of this.twoD.snow) {
          const sx = Math.round(fl.x);
          const sy = Math.round(fl.y);
          if (sx >= 0 && sx < W && sy >= 0 && sy < H) this.buf32[sy * W + sx] = snowCol;
        }
      } else if (season === 'spring') {
        const petalCol = packRgb(255, 198, 220);
        for (const p of this.twoD.petals) {
          const sx = Math.round(p.x);
          const sy = Math.round(p.y);
          if (sx >= 0 && sx < W && sy >= 0 && sy < H) this.buf32[sy * W + sx] = petalCol;
        }
      } else if (season === 'autumn') {
        const leafCol = packRgb(235, 112, 52);
        for (const lf of this.twoD.leaves) {
          const sx = Math.round(lf.x);
          const sy = Math.round(lf.y);
          if (sx >= 0 && sx < W && sy >= 0 && sy < H) this.buf32[sy * W + sx] = leafCol;
        }
      } else if (pal.nightFactor > 0.35) {
        const ffCol = packRgb(235, 255, 130);
        for (const ff of this.twoD.fireflies) {
          if (Math.sin(t * ff.freq + ff.phase) > 0.3) {
            const sx = Math.round(ff.baseX);
            const sy = Math.round(H * 0.55 + Math.sin(t + ff.phase) * 28);
            if (sx >= 0 && sx < W && sy >= 0 && sy < H) this.buf32[sy * W + sx] = ffCol;
          }
        }
      }
    }

    _drawFirstPersonOverlay(pal, t) {
      const cx = W >> 1;
      const cy = H >> 1;
      this.buf32[cy * W + cx] = packRgb(255, 255, 255);

      if (this.twoD.player.hasCup) {
        const cupX = W - 54;
        const cupY = H - 34 + Math.round(this.avatar.walkBob * 45);
        for (let dy = 0; dy < 18; dy++) {
          for (let dx = 0; dx < 18; dx++) {
            const px = cupX + dx;
            const py = cupY + dy;
            if (px < 0 || px >= W || py < 0 || py >= H) continue;
            if (dy < 3 && dx >= 3 && dx <= 14) {
              this.buf32[py * W + px] = packRgb(168, 128, 72);
            } else if (dx >= 2 && dx <= 15) {
              this.buf32[py * W + px] = packRgb(240, 232, 214);
            }
          }
        }
        const sy = cupY - 4 - Math.round((t * 5) % 9);
        const sx = cupX + 9 + Math.round(Math.sin(t * 3) * 2);
        if (sy > 0 && sx >= 0 && sx < W) {
          this.buf32[sy * W + sx] = packRgb(245, 250, 255);
        }
      }
    }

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
      const pushProjected = (id, wx, wz, sitting, name, chat, isYou) => {
        const wy = sitting ? 1.45 : 1.75;
        const c = this._toCam(wx, wy, wz, sinY, cosY, sinP, cosP);
        if (c.z <= 0.4 || c.z > 18) return;
        const vx = W * 0.5 + (c.x / c.z) * FOCAL;
        const vy = horizonY - (c.y / c.z) * FOCAL;
        if (vx < 10 || vx > W - 10 || vy < 8 || vy > H - 8) return;
        list.push({ id, sx: offX + vx * scale, sy: offY + vy * scale, name, chat, isYou });
      };

      if (this.perspective === 'third') {
        const you = this.twoD.player;
        pushProjected('you', this.avatar.x, this.avatar.z, this.avatar.sitting, you.profile.name, you.chat, true);
      }

      for (const peer of this.twoD.remotePeersMap.values()) {
        const wx = (peer.x - 220) * 0.05;
        const wz = (peer.y - 198) * 0.25 + 1.2;
        pushProjected(peer.id, wx, wz, peer.sitting, (peer.profile && peer.profile.name) || 'Traveler', peer.chat, false);
      }
      return list;
    }

    getSignOverlays() {
      // Only show front-facing stall signs when camera is in front of the stall
      if (this.cam.z <= 0.72) return [];
      const rect = this.canvas.getBoundingClientRect();
      const scale = Math.max(rect.width / W, rect.height / H);
      const offX = (rect.width - W * scale) * 0.5;
      const offY = rect.height - H * scale;
      const horizonY = Math.round(H * 0.5 + Math.sin(this.cam.pitch) * FOCAL);

      const sinY = Math.sin(this.cam.yaw);
      const cosY = Math.cos(this.cam.yaw);
      const sinP = Math.sin(this.cam.pitch);
      const cosP = Math.cos(this.cam.pitch);

      const projectSign = (id, wx, wy, wz, kind, text, sub) => {
        const c = this._toCam(wx, wy, wz, sinY, cosY, sinP, cosP);
        if (c.z <= 0.8 || c.z > 14) return null;
        const vx = W * 0.5 + (c.x / c.z) * FOCAL;
        const vy = horizonY - (c.y / c.z) * FOCAL;
        if (vx < -20 || vx > W + 20 || vy < -15 || vy > H + 15) return null;
        const s = Math.max(0.55, Math.min(1.25, 3.2 / c.z));
        return {
          id,
          kind,
          text,
          sub,
          sx: offX + vx * scale,
          sy: offY + vy * scale,
          scale: s
        };
      };

      const signs = [
        projectSign('sign-roof', 0, 2.34, 1.07, 'roof', 'YATAI TEA & RAMEN', 'OPEN'),
        projectSign('sign-banner', 2.39, 1.56, 0.8, 'banner', 'YATAI', 'FOOD & TEA'),
        projectSign('sign-poster-l', -0.32, 0.65, 0.74, 'poster', 'TEA &', 'DRINKS'),
        projectSign('sign-poster-r', 0.32, 0.65, 0.74, 'poster', 'HOT', 'FOOD')
      ];
      return signs.filter(Boolean);
    }
  }

  global.FirstPersonRenderer = FirstPersonRenderer;
})(window);
