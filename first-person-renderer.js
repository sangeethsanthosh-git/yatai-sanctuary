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

  const PIXEL_FONT = {
    A: ['010', '101', '111', '101', '101'],
    B: ['110', '101', '110', '101', '110'],
    C: ['111', '100', '100', '100', '111'],
    D: ['110', '101', '101', '101', '110'],
    E: ['111', '100', '110', '100', '111'],
    F: ['111', '100', '110', '100', '100'],
    G: ['111', '100', '101', '101', '111'],
    H: ['101', '101', '111', '101', '101'],
    I: ['111', '010', '010', '010', '111'],
    K: ['101', '101', '110', '101', '101'],
    L: ['100', '100', '100', '100', '111'],
    M: ['10001', '11011', '10101', '10001', '10001'],
    N: ['1001', '1101', '1011', '1001', '1001'],
    O: ['111', '101', '101', '101', '111'],
    P: ['111', '101', '111', '100', '100'],
    R: ['110', '101', '110', '101', '101'],
    S: ['111', '100', '111', '001', '111'],
    T: ['111', '010', '010', '010', '010'],
    U: ['101', '101', '101', '101', '111'],
    Y: ['101', '101', '010', '010', '010'],
    '&': ['010', '101', '010', '101', '011'],
    ' ': ['00', '00', '00', '00', '00']
  };

  function drawBitmapText(setPx, text, centerX, startY, rgb) {
    let totalW = 0;
    for (let i = 0; i < text.length; i++) {
      const g = PIXEL_FONT[text[i]] || PIXEL_FONT[' '];
      totalW += g[0].length + (i < text.length - 1 ? 1 : 0);
    }
    let cursorX = Math.round(centerX - totalW * 0.5);
    for (let i = 0; i < text.length; i++) {
      const g = PIXEL_FONT[text[i]] || PIXEL_FONT[' '];
      const gw = g[0].length;
      for (let r = 0; r < g.length; r++) {
        for (let c = 0; c < gw; c++) {
          if (g[r][c] === '1') setPx(cursorX + c, startY + r, rgb);
        }
      }
      cursorX += gw + 1;
    }
  }

  function makeColorSign(w, h, bgRgb, borderRgb, drawFn) {
    const rgb = new Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const isEdge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
        rgb[y * w + x] = isEdge ? borderRgb : bgRgb;
      }
    }
    const setPx = (px, py, col) => {
      if (px >= 0 && px < w && py >= 0 && py < h) rgb[py * w + px] = col;
    };
    if (drawFn) drawFn(setPx, w, h);
    return { w, h, rgb };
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

    tex.roofSign = makeColorSign(80, 16, [46, 29, 19], [224, 168, 84], (setPx) => {
      drawBitmapText(setPx, 'YATAI TEA & FOOD', 40, 2, [255, 244, 214]);
      drawBitmapText(setPx, 'OPEN', 40, 9, [246, 198, 104]);
    });

    tex.librarySign = makeColorSign(64, 16, [238, 228, 204], [92, 64, 42], (setPx) => {
      drawBitmapText(setPx, 'LIBRARY', 32, 2, [42, 30, 22]);
      drawBitmapText(setPx, 'BOOKS', 32, 9, [164, 52, 38]);
    });

    tex.banner = makeColorSign(28, 64, [244, 237, 221], [198, 186, 162], (setPx) => {
      drawBitmapText(setPx, 'YATAI', 14, 7, [36, 28, 24]);
      drawBitmapText(setPx, 'FOOD', 14, 17, [164, 48, 36]);
      drawBitmapText(setPx, '&', 14, 26, [36, 28, 24]);
      drawBitmapText(setPx, 'TEA', 14, 35, [164, 48, 36]);
      for (let y = 48; y <= 53; y++) {
        for (let x = 11; x <= 16; x++) setPx(x, y, [194, 58, 42]);
      }
    });

    tex.posterL = makeColorSign(26, 30, [244, 238, 224], [196, 184, 164], (setPx) => {
      drawBitmapText(setPx, 'TEA', 13, 5, [38, 30, 26]);
      drawBitmapText(setPx, '&', 13, 12, [164, 48, 36]);
      drawBitmapText(setPx, 'DRINK', 13, 19, [38, 30, 26]);
      for (let y = 25; y <= 27; y++) {
        for (let x = 20; x <= 22; x++) setPx(x, y, [194, 58, 42]);
      }
    });

    tex.posterR = makeColorSign(26, 30, [240, 234, 218], [196, 184, 164], (setPx) => {
      drawBitmapText(setPx, 'HOT', 13, 5, [164, 48, 36]);
      drawBitmapText(setPx, 'FOOD', 13, 12, [38, 30, 26]);
      drawBitmapText(setPx, 'RAMEN', 13, 19, [38, 30, 26]);
      for (let y = 25; y <= 27; y++) {
        for (let x = 20; x <= 22; x++) setPx(x, y, [194, 58, 42]);
      }
    });

    tex.poster = mk((x, y) => {
      if (x === 0 || x === 31 || y === 0 || y === 31) return 0.86;
      return ((x + y) % 13 === 0) ? 0.97 : 1.0;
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
      this.artStyle = 'ghibi'; // 'ghibi' | 'pixel'
      this.isCooking = false;
      this.trainRide = null;
      this.onTrainArrival = null;
      this.currentArea = 'Yatai Meadow';
      this.activeChunks = new Set(['yatai', 'crossing']);
      this._chunks = [
        { id: 'yatai', label: 'Yatai Meadow', cx: 0, cz: 2, loadR: 28, unloadR: 32 },
        { id: 'west', label: 'Coastal Town', cx: -16, cz: -12, loadR: 26, unloadR: 30 },
        { id: 'city', label: 'West Harbor City', cx: -56, cz: -4, loadR: 34, unloadR: 40 },
        { id: 'library', label: 'Hillside Library', cx: 14, cz: -8, loadR: 25, unloadR: 29 },
        { id: 'crossing', label: 'Kamakura Crossing', cx: 3, cz: -22, loadR: 26, unloadR: 30 },
        { id: 'pier', label: 'Seaside Pier', cx: 28, cz: -6, loadR: 28, unloadR: 32 },
        { id: 'forest', label: 'Emerald Forest', cx: 4, cz: 36, loadR: 34, unloadR: 40 },
        { id: 'mountains', label: 'Alpine Mountains', cx: -42, cz: 36, loadR: 36, unloadR: 42 }
      ];

      // Physical avatar state in 3D meadow
      this.avatar = {
        x: 0,
        y: 0,
        z: 3.4,
        yaw: 0,
        bodyYaw: Math.PI - 0.3,
        orbitYaw: 0.16,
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
      this.walkTarget = null;

      this.trees = [
        { x: -7.5, z: -4.2, h: 3.6, r: 1.5, kind: 'meadow' },
        { x: 7.8, z: -4.0, h: 3.9, r: 1.6, kind: 'meadow' },
        { x: -7.2, z: -7.6, h: 4.1, r: 1.85, kind: 'sakura' },
        { x: 14.8, z: -16.8, h: 4.3, r: 1.95, kind: 'blossom' },
        { x: -16.5, z: 2.2, h: 3.7, r: 1.55, kind: 'sakura' },
        { x: -9.5, z: 6.2, h: 3.3, r: 1.4, kind: 'meadow' },
        { x: 9.6, z: 6.5, h: 3.7, r: 1.55, kind: 'sakura' },
        { x: 16.4, z: -1.8, h: 3.8, r: 1.55, kind: 'meadow' },
        { x: -11.5, z: -14.2, h: 3.6, r: 1.5, kind: 'blossom' },
        { x: 11.2, z: -13.5, h: 3.8, r: 1.55, kind: 'pine' },
        { x: -24.0, z: -9.5, h: 3.9, r: 1.6, kind: 'pine' },
        { x: 20.8, z: -10.5, h: 3.7, r: 1.55, kind: 'pine' },
        { x: 18.8, z: 9.4, h: 3.4, r: 1.4, kind: 'blossom' },
        { x: -19.5, z: 9.8, h: 3.5, r: 1.45, kind: 'sakura' },
        { x: -26.5, z: -2.0, h: 4.0, r: 1.65, kind: 'meadow' },
        { x: -25.8, z: 5.5, h: 3.8, r: 1.55, kind: 'sakura' },
        { x: -14.2, z: 11.2, h: 3.6, r: 1.5, kind: 'pine' },
        { x: -4.8, z: 10.6, h: 3.5, r: 1.45, kind: 'blossom' },
        { x: 5.4, z: 11.0, h: 3.6, r: 1.5, kind: 'meadow' },
        { x: 15.2, z: 11.4, h: 3.9, r: 1.6, kind: 'pine' },
        { x: -28.0, z: -17.5, h: 4.0, r: 1.6, kind: 'pine' },
        { x: -4.8, z: -16.2, h: 3.5, r: 1.4, kind: 'sakura' },
        { x: 5.2, z: -16.6, h: 3.6, r: 1.45, kind: 'blossom' },
        { x: 9.8, z: -20.5, h: 3.9, r: 1.7, kind: 'sakura' },
        { x: -7.6, z: -14.8, h: 3.8, r: 1.65, kind: 'sakura' },
        // West Harbor City park trees
        { x: -42.5, z: -12.0, h: 3.8, r: 1.55, kind: 'sakura' },
        { x: -51.0, z: 4.5, h: 3.6, r: 1.5, kind: 'meadow' },
        { x: -58.5, z: 6.0, h: 4.0, r: 1.65, kind: 'blossom' },
        // Southern Emerald Forest trees
        { x: -8.0, z: 22.0, h: 4.2, r: 1.75, kind: 'pine' },
        { x: 9.5, z: 23.0, h: 4.4, r: 1.8, kind: 'pine' },
        { x: -4.0, z: 28.5, h: 4.1, r: 1.7, kind: 'meadow' },
        { x: 11.0, z: 29.0, h: 4.3, r: 1.75, kind: 'pine' },
        { x: -12.0, z: 34.0, h: 4.5, r: 1.85, kind: 'pine' },
        { x: 14.5, z: 34.5, h: 4.2, r: 1.7, kind: 'sakura' },
        { x: -6.5, z: 44.5, h: 4.6, r: 1.9, kind: 'pine' },
        { x: 10.5, z: 45.0, h: 4.4, r: 1.8, kind: 'pine' },
        { x: -1.5, z: 51.0, h: 4.3, r: 1.75, kind: 'sakura' },
        { x: 11.0, z: 52.5, h: 4.5, r: 1.85, kind: 'pine' },
        { x: 18.0, z: 26.0, h: 4.1, r: 1.7, kind: 'meadow' },
        { x: -17.5, z: 26.5, h: 4.2, r: 1.75, kind: 'pine' },
        // South-West Alpine Mountain pines
        { x: -28.0, z: 22.0, h: 4.2, r: 1.7, kind: 'pine' },
        { x: -40.0, z: 24.5, h: 4.5, r: 1.85, kind: 'pine' },
        { x: -46.0, z: 32.0, h: 4.6, r: 1.9, kind: 'pine' },
        { x: -32.0, z: 38.0, h: 4.4, r: 1.8, kind: 'pine' },
        { x: -52.0, z: 22.0, h: 4.1, r: 1.7, kind: 'blossom' }
      ];

      this.ships = [
        { x: -24, z: -33.5, speed: 1.35, kind: 'ferry', dir: 1 },
        { x: 14, z: -39.0, speed: 0.95, kind: 'cargo', dir: -1 },
        { x: -4, z: -30.5, speed: 1.15, kind: 'sailboat', dir: 1 }
      ];

      const fishCols = [[248, 128, 52], [255, 206, 74], [116, 198, 238], [238, 86, 72]];
      this.fish = Array.from({ length: 16 }, (_, i) => {
        const zone = i < 6 ? 'harbor' : (i < 11 ? 'sea' : 'stream');
        return {
          zone,
          cx: zone === 'harbor' ? 32 + (i % 3) * 4.5 : (zone === 'sea' ? -15 + (i - 6) * 11 : -12 + (i - 11) * 6.5),
          cz: zone === 'harbor' ? -14 + (i % 6) * 4.5 : (zone === 'sea' ? -27.2 - (i % 2) * 1.4 : 39.5),
          speed: 1.2 + (i % 4) * 0.35,
          phase: i * 1.37,
          jumper: i % 3 === 0,
          color: fishCols[i % fishCols.length]
        };
      });

      this.tufts = [];
      for (let i = 0; i < 120; i++) {
        const angle = (i * 2.39996) % (Math.PI * 2);
        const rad = 2.2 + ((i * 17) % 100) * 0.24;
        const tx = Math.cos(angle) * rad;
        const tz = Math.sin(angle) * rad;
        if (tz < -20.5 || tz > 15.5 || Math.abs(tx) > 34.0) continue;
        if (Math.abs(tx) < 1.9 && Math.abs(tz) < 1.3) continue;
        if (tx < -14.2 && tx > -21.8 && tz > -16.5 && tz < -9.5) continue;
        if (tx > -13.8 && tx < -7.8 && tz > -11.2 && tz < -7.4) continue;
        if (tx > 15.2 && tx < 20.5 && tz > -19.3 && tz < -14.8) continue;
        this.tufts.push({
          x: tx,
          z: tz,
          phase: i * 0.7,
          hasFlower: i % 3 === 0
        });
      }

      this.hydrangeas = [
        { x: -3.6, z: -19.8, r: 0.84, color: 'blue' },
        { x: 3.6, z: -19.8, r: 0.82, color: 'blue' },
        { x: -7.5, z: -19.6, r: 0.86, color: 'violet' },
        { x: -3.2, z: -12.5, r: 0.78, color: 'blue' },
        { x: 3.2, z: -12.5, r: 0.76, color: 'violet' },
        { x: -3.4, z: -6.2, r: 0.74, color: 'blue' },
        { x: 3.4, z: -6.2, r: 0.74, color: 'blue' },
        { x: -6.4, z: 3.4, r: 0.72, color: 'blue' },
        { x: 5.8, z: 2.8, r: 0.74, color: 'violet' },
        { x: -14.0, z: -6.8, r: 0.72, color: 'violet' },
        { x: 15.0, z: -14.6, r: 0.76, color: 'blue' },
        { x: 8.4, z: 4.0, r: 0.74, color: 'blue' },
        { x: -17.0, z: 0.2, r: 0.78, color: 'violet' }
      ];

      const bfColors = [[255, 224, 96], [142, 214, 255], [255, 168, 198], [248, 246, 232]];
      this.butterflies3D = Array.from({ length: 16 }, (_, i) => ({
        cx: ((i * 7.3) % 34) - 17,
        cz: ((i * 5.9) % 24) - 16,
        cy: 0.65 + (i % 4) * 0.28,
        rad: 0.9 + (i % 3) * 0.45,
        speed: 1.1 + (i % 4) * 0.25,
        phase: i * 1.17,
        color: bfColors[i % bfColors.length]
      }));

      this.dragonflies3D = Array.from({ length: 8 }, (_, i) => ({
        cx: ((i * 9.1) % 32) - 14,
        cz: -17.5 + (i % 4) * 4.2,
        cy: 1.05 + (i % 3) * 0.3,
        rad: 1.4 + (i % 2) * 0.6,
        speed: 1.9 + (i % 3) * 0.35,
        phase: i * 1.63,
        color: i % 2 === 0 ? [92, 224, 216] : [244, 178, 76]
      }));

      this.fireflies3D = Array.from({ length: 26 }, (_, i) => ({
        cx: ((i * 6.7) % 38) - 19,
        cz: ((i * 4.9) % 28) - 18,
        cy: 0.55 + (i % 5) * 0.26,
        phase: i * 0.93,
        freq: 2.1 + (i % 4) * 0.55
      }));

      this.npcs = [
        {
          id: 'shiori',
          name: 'Shiori (Librarian)',
          chunks: ['library'],
          x: 12.6,
          z: -7.1,
          yaw: Math.PI,
          patrol: 0.45,
          sitting: false,
          emote: 'calm',
          profile: { name: 'Shiori', gender: 'feminine', outfitColor: '#5a7b6e', hairColor: '#2c201e', hat: 'ribbon' },
          say: 'Welcome to Hillside Library! Pick any story from the shelf.'
        },
        {
          id: 'kenta',
          name: 'Kenta (Baker)',
          chunks: ['library', 'crossing'],
          x: 16.9,
          z: -14.3,
          yaw: Math.PI,
          patrol: 0.35,
          sitting: false,
          emote: 'wave',
          profile: { name: 'Kenta', gender: 'masculine', outfitColor: '#d87a4a', hairColor: '#3a2a24', hat: 'beanie' },
          say: 'Fresh melonpan just came out of the oven! Smell that sea breeze?'
        },
        {
          id: 'mina',
          name: 'Mina',
          chunks: ['yatai', 'west'],
          x: -9.8,
          z: -6.7,
          yaw: Math.PI - 0.35,
          patrol: 0,
          sitting: false,
          emote: 'tea',
          profile: { name: 'Mina', gender: 'feminine', outfitColor: '#d66078', hairColor: '#1f1b24', hat: 'none' },
          say: 'The sakura petals keep landing in my warm matcha latte!'
        },
        {
          id: 'haru',
          name: 'Grandpa Haru',
          chunks: ['yatai', 'west'],
          x: -19.8,
          z: 0.85,
          yaw: Math.PI,
          patrol: 0.5,
          sitting: false,
          emote: 'calm',
          profile: { name: 'Haru', gender: 'masculine', outfitColor: '#687458', hairColor: '#cfd4dc', hat: 'straw' },
          say: 'Lovely weather today. The butterflies love our porch flowers.'
        },
        {
          id: 'aoi',
          name: 'Aoi (Painter)',
          chunks: ['west'],
          x: -17.8,
          z: -9.3,
          yaw: Math.PI + 0.25,
          patrol: 0.4,
          sitting: false,
          emote: 'none',
          profile: { name: 'Aoi', gender: 'feminine', outfitColor: '#4a8a98', hairColor: '#241c1a', hat: 'straw' },
          say: 'I am sketching the Enoden train passing by the ocean!'
        },
        {
          id: 'ren',
          name: 'Ren (Neighbor)',
          chunks: ['yatai', 'library'],
          x: 11.4,
          z: 3.7,
          yaw: 0,
          patrol: 0.55,
          sitting: false,
          emote: 'none',
          profile: { name: 'Ren', gender: 'masculine', outfitColor: '#4e6c9a', hairColor: '#33251e', hat: 'cap' },
          say: 'Just dropped off postcards at the red postbox by the cottage!'
        },
        {
          id: 'sora',
          name: 'Sora (Pier Kiosk)',
          chunks: ['pier'],
          x: 26.4,
          z: 3.1,
          yaw: Math.PI,
          patrol: 0,
          sitting: false,
          emote: 'tea',
          profile: { name: 'Sora', gender: 'neutral', outfitColor: '#3e788e', hairColor: '#241c1a', hat: 'cap' },
          say: 'Pull up a stool on the pier — the ocean breeze is extra calm today.'
        },
        {
          id: 'yuki',
          name: 'Yuki (City Konbini)',
          chunks: ['city'],
          x: -49.5,
          z: -4.4,
          yaw: Math.PI,
          patrol: 0.5,
          sitting: false,
          emote: 'wave',
          profile: { name: 'Yuki', gender: 'feminine', outfitColor: '#3a9c74', hairColor: '#241c1a', hat: 'cap' },
          say: 'Welcome to West Harbor City! Grab a warm nikuman anytime.'
        },
        {
          id: 'taro',
          name: 'Taro (Forest Ranger)',
          chunks: ['forest'],
          x: 0.8,
          z: 29.8,
          yaw: Math.PI,
          patrol: 0.4,
          sitting: false,
          emote: 'calm',
          profile: { name: 'Taro', gender: 'masculine', outfitColor: '#48764c', hairColor: '#2c201e', hat: 'straw' },
          say: 'Cross the wooden bridge deeper into Emerald Forest to see the shrine!'
        },
        {
          id: 'hana',
          name: 'Hana (Onsen Host)',
          chunks: ['mountains'],
          x: -32.0,
          z: 24.8,
          yaw: Math.PI,
          patrol: 0,
          sitting: false,
          emote: 'tea',
          profile: { name: 'Hana', gender: 'feminine', outfitColor: '#b85c6e', hairColor: '#241c1a', hat: 'ribbon' },
          say: 'The mountain hot spring is steaming warm under the snowy peaks!'
        }
      ];

      this.fencePosts = [];
      for (let z = -19.5; z <= 14.5; z += 3.2) {
        this.fencePosts.push({ x: -34.0, z });
        this.fencePosts.push({ x: 34.0, z });
      }

      this._syncCameraFromAvatar();
    }

    setPerspective(mode) {
      if (mode !== 'third' && mode !== 'fpv') return;
      if (this.perspective !== mode) {
        if (mode === 'third') {
          this.avatar.orbitYaw = this.avatar.yaw;
        } else {
          this.avatar.yaw = this.avatar.bodyYaw;
        }
      }
      this.perspective = mode;
      this.cam.pitch = mode === 'third' ? -0.1 : 0.03;
      this._syncCameraFromAvatar();
    }

    setCooking(cooking) {
      this.isCooking = Boolean(cooking);
    }

    setArtStyle(style) {
      this.artStyle = style === 'pixel' ? 'pixel' : 'ghibi';
    }

    _updateLevelStreaming() {
      const px = this.cam.x;
      const pz = this.cam.z;
      let nearestId = 'yatai';
      let nearestDist = Infinity;

      for (const ch of this._chunks) {
        const d = Math.hypot(px - ch.cx, pz - ch.cz);
        if (d < nearestDist) {
          nearestDist = d;
          nearestId = ch.id;
        }
        if (this.activeChunks.has(ch.id)) {
          if (d > ch.unloadR) this.activeChunks.delete(ch.id);
        } else if (d <= ch.loadR) {
          this.activeChunks.add(ch.id);
        }
      }

      const areaObj = this._chunks.find((c) => c.id === nearestId);
      if (areaObj) this.currentArea = areaObj.label;
    }

    getStreamingStats() {
      return {
        area: this.currentArea,
        chunks: Array.from(this.activeChunks)
      };
    }

    _isInView(wx, wz, pad, camRot) {
      const dx = wx - this.cam.x;
      const dz = wz - this.cam.z;
      const rz = -dx * camRot.sinY - dz * camRot.cosY;
      return rz >= NEAR_Z - pad;
    }

    _getTrainBogieInfo() {
      const userCount = 1 + (this.twoD ? this.twoD.remotePeersMap.size : 0);
      const bogieCount = Math.max(1, Math.ceil(userCount / 6));
      return { userCount, bogieCount };
    }

    _getTrainState(t) {
      if (this.trainRide && this.trainRide.active) {
        const p = Math.min(1, this.trainRide.elapsed / this.trainRide.duration);
        const ease = 0.5 - 0.5 * Math.cos(Math.PI * p);
        return {
          x: this.trainRide.startX + (this.trainRide.targetX - this.trainRide.startX) * ease,
          atStation: false,
          stationName: null,
          countdownSec: 0
        };
      }
      const cycle = ((t % 30) + 30) % 30;
      const smooth = (u) => u * u * (3 - 2 * u);
      if (cycle < 6) {
        const u = cycle / 6;
        return {
          x: -32 + (7.2 - -32) * (1 - (1 - u) * (1 - u)),
          atStation: false,
          stationName: 'Kamakura Crossing',
          countdownSec: Math.ceil(6 - cycle)
        };
      }
      if (cycle < 13) {
        return { x: 7.2, atStation: true, stationName: 'Kamakura Crossing', countdownSec: Math.ceil(13 - cycle) };
      }
      if (cycle < 18.5) {
        const u = smooth((cycle - 13) / 5.5);
        return { x: 7.2 + (26.5 - 7.2) * u, atStation: false, stationName: 'Seaside Pier', countdownSec: Math.ceil(18.5 - cycle) };
      }
      if (cycle < 25.5) {
        return { x: 26.5, atStation: true, stationName: 'Seaside Pier', countdownSec: Math.ceil(25.5 - cycle) };
      }
      const u = (cycle - 25.5) / 4.5;
      return { x: 26.5 + 18 * (u * u), atStation: false, stationName: 'Kamakura Crossing', countdownSec: Math.ceil(30 - cycle + 6) };
    }

    _getTrainX(t) {
      return this._getTrainState(t).x;
    }

    getTrainDockState() {
      const t = this.twoD ? this.twoD.time : 0;
      const st = this._getTrainState(t);
      const { userCount, bogieCount } = this._getTrainBogieInfo();
      return {
        riding: Boolean(this.trainRide && this.trainRide.active),
        atStation: st.atStation,
        stationName: st.stationName,
        trainX: st.x,
        countdownSec: st.countdownSec,
        userCount,
        bogieCount
      };
    }

    boardTrain() {
      if (this.trainRide && this.trainRide.active) return false;
      this.walkTarget = null;
      this.avatar.sitting = false;
      const st = this._getTrainState(this.twoD ? this.twoD.time : 0);
      const goingEast = st.atStation ? st.stationName === 'Kamakura Crossing' : this.avatar.x < 16;
      this.trainRide = {
        active: true,
        elapsed: 0,
        duration: 5.5,
        startX: goingEast ? 7.2 : 26.5,
        targetX: goingEast ? 26.5 : 7.2,
        destName: goingEast ? 'Seaside Pier' : 'Kamakura Crossing',
        lookYaw: goingEast ? -0.22 : 0.22,
        lookPitch: 0.02
      };
      return true;
    }

    sitAtStation(wx, wz) {
      this.walkTarget = null;
      this.avatar.x = wx;
      this.avatar.z = wz;
      this.avatar.y = 0.32;
      this.avatar.sitting = true;
      this.avatar.bodyYaw = 0;
      this.avatar.yaw = 0;
      this._syncCameraFromAvatar();
    }

    syncFrom2DPlayer() {
      const pose = this.twoD.getPlayerPose();
      if (pose.sitting) {
        this.avatar.sitting = true;
        this.avatar.x = -1.35;
        this.avatar.z = 1.35;
        this.avatar.y = 0;
        this.avatar.yaw = -0.22;
        this.avatar.orbitYaw = 0.24;
        this.avatar.bodyYaw = Math.PI - 0.32;
      } else {
        this.avatar.sitting = false;
        this.avatar.x = Math.max(-35.0, Math.min(35.0, (pose.x - 220) * 0.17));
        this.avatar.z = Math.max(-20.8, Math.min(15.5, (pose.y - 198) * 0.68 + 1.2));
        this.avatar.y = 0;
        const baseYaw = Number.isFinite(pose.yaw) ? pose.yaw : (pose.dir >= 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
        this.avatar.bodyYaw = baseYaw;
        this.avatar.orbitYaw = this.avatar.z >= -0.5 ? 0.16 : Math.PI;
        this.avatar.yaw = this.avatar.z >= -0.5 ? 0 : Math.PI;
      }
      this._syncCameraFromAvatar();
    }

    syncTo2DPlayer() {
      const p = this.twoD.player;
      if (this.avatar.sitting) {
        this.twoD.setPlayerSitting(true);
        p.yaw = this.avatar.bodyYaw;
      } else {
        p.sitting = false;
        p.x = Math.max(20, Math.min(420, 220 + this.avatar.x / 0.17));
        p.y = Math.max(178, Math.min(234, 198 + (this.avatar.z - 1.2) / 0.68));
        p.yaw = this.avatar.bodyYaw;
        p.dir = Math.sin(this.avatar.bodyYaw) <= 0 ? 1 : -1;
        p.walking = this.inputMove.fwd !== 0 || this.inputMove.strafe !== 0 || Boolean(this.walkTarget);
        p.walkPhase = this.avatar.bobPhase;
      }
    }

    _syncCameraFromAvatar() {
      if (this.trainRide && this.trainRide.active) {
        const tx = this._getTrainX(this.twoD.time);
        const swayY = Math.sin(this.trainRide.elapsed * 9.0) * 0.012;
        this.cam.yaw = this.trainRide.lookYaw;
        this.cam.pitch = this.trainRide.lookPitch;
        // Sit inside Passenger Bogie 1 right behind the Yellow Engine
        this.cam.x = tx - 8.1;
        this.cam.y = 1.44 + swayY;
        this.cam.z = -23.0;
        return;
      }
      if (this.perspective === 'fpv') {
        this.cam.yaw = this.avatar.yaw;
        const eyeH = this.avatar.sitting ? 1.08 : 1.52;
        this.cam.x = this.avatar.x;
        this.cam.z = this.avatar.z;
        this.cam.y = this.avatar.y + eyeH + this.avatar.walkBob;
      } else {
        this.cam.yaw = this.avatar.orbitYaw;
        const dist = 3.25;
        const sinY = Math.sin(this.avatar.orbitYaw);
        const cosY = Math.cos(this.avatar.orbitYaw);
        this.cam.x = Math.max(-86.0, Math.min(62.0, this.avatar.x + sinY * dist));
        this.cam.z = Math.max(-24.2, Math.min(62.0, this.avatar.z + cosY * dist));
        const baseH = this.avatar.sitting ? 1.5 : 1.66;
        this.cam.y = Math.max(0.25, this.avatar.y + baseH - this.cam.pitch * 1.15);
      }
    }

    setMovement(fwd, strafe, turn) {
      this.inputMove.fwd = fwd;
      this.inputMove.strafe = strafe;
      this.inputTurn = turn;
      if (fwd !== 0 || strafe !== 0) {
        this.walkTarget = null;
        if (this.avatar.sitting) {
          this.avatar.sitting = false;
          this.avatar.z += 0.55;
          this.avatar.y = 0;
        }
      }
    }

    setWalkTarget(wx, wz) {
      let tx = Math.max(-82.0, Math.min(58.0, wx));
      const onStationX = (tx >= 3.5 && tx <= 11.2) || (tx >= 22.8 && tx <= 30.0);
      let tz = Math.max(onStationX ? -21.85 : -20.8, Math.min(58.0, wz));
      if (this.avatar.sitting) {
        this.avatar.sitting = false;
        this.avatar.z += 0.55;
        this.avatar.y = 0;
      }
      this.walkTarget = { x: tx, z: tz };
    }

    lookBy(dYaw, dPitch) {
      if (this.trainRide && this.trainRide.active) {
        this.trainRide.lookYaw += dYaw;
        this.trainRide.lookPitch = Math.max(-0.48, Math.min(0.45, this.trainRide.lookPitch + dPitch));
        this._syncCameraFromAvatar();
        return;
      }
      if (this.perspective === 'third') {
        this.avatar.orbitYaw += dYaw;
      } else {
        this.avatar.yaw += dYaw;
        this.avatar.bodyYaw = this.avatar.yaw;
      }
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
      this.walkTarget = null;
      if (this.avatar.sitting) {
        this.avatar.x = -1.35;
        this.avatar.z = 1.35;
        this.avatar.y = 0;
        this.avatar.yaw = -0.22;
        this.avatar.bodyYaw = Math.PI - 0.32;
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

    _isNpcActive(npc) {
      return npc.chunks.some((c) => this.activeChunks.has(c));
    }

    _getNpcState(npc, t) {
      if (!npc.patrol) return { x: npc.x, z: npc.z, yaw: npc.yaw, walking: false, walkPhase: 0 };
      const phase = t * 0.9 + npc.x * 0.4;
      const offset = Math.sin(phase) * npc.patrol;
      const vel = Math.cos(phase) * npc.patrol;
      const yaw = vel >= 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      return { x: npc.x + offset, z: npc.z, yaw, walking: Math.abs(vel) > 0.08, walkPhase: t * 7.5 };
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

      const nowT = this.twoD ? this.twoD.time : 0;
      for (const npc of this.npcs) {
        if (!this._isNpcActive(npc)) continue;
        const st = this._getNpcState(npc, nowT);
        if (testSpot(st.x, st.z, 0.8) < 8.0) {
          return { kind: 'npc', npc };
        }
      }

      const trainX = this._getTrainX(this.twoD.time);
      const targets = [
        { kind: 'train', x: trainX, z: -23.0, r: 4.2 },
        { kind: 'train', x: trainX - 8.1, z: -23.0, r: 4.2 },
        { kind: 'station_bench', x: 4.8, z: -20.3, r: 1.0 },
        { kind: 'station_bench', x: 25.0, z: -20.3, r: 1.0 },
        { kind: 'library', x: 13.5, z: -8.5, r: 3.6 },
        { kind: 'vending', x: -10.8, z: -8.6, r: 2.8 },
        { kind: 'bakery', x: 17.9, z: -16.5, r: 3.0 },
        { kind: 'cat', x: 1.85, z: 1.05, r: 0.55 },
        { kind: 'bell', x: -2.65, z: 0.95, r: 0.75 },
        { kind: 'chime', x: -1.7, z: 0.9, r: 0.55 },
        { kind: 'lantern', x: -0.65, z: 0.85, r: 0.55 },
        { kind: 'bench', x: -1.35, z: 1.35, r: 0.65 },
        { kind: 'tea', x: 0.1, z: 0.35, r: 1.5 },
        { kind: 'tea', x: 26.5, z: 4.0, r: 1.8 },
        { kind: 'campfire', x: -6.0, z: 34.0, r: 1.5 },
        { kind: 'bell', x: 4.2, z: 48.0, r: 1.6 },
        { kind: 'summit', x: -44.0, z: 42.0, r: 2.0 }
      ];

      // Ground click-to-walk ray-plane intersection (y = 0)
      const rayDyCam = (0.5 - normY) * H / FOCAL;
      const sinP = Math.sin(this.cam.pitch);
      const cosP = Math.cos(this.cam.pitch);
      const worldDy = rayDyCam * cosP + sinP;
      let groundHit = null;
      if (worldDy < -0.025) {
        const tGround = -this.cam.y / worldDy;
        if (tGround > 0.25 && tGround < 24) {
          const rzCam = -rayDyCam * sinP + cosP;
          const worldDx = rayDx * cosY - rzCam * sinY;
          const worldDz = -rayDx * sinY - rzCam * cosY;
          groundHit = {
            kind: 'walk',
            dist: tGround,
            wx: Math.max(-82.0, Math.min(58.0, this.cam.x + tGround * worldDx)),
            wz: Math.max(-20.8, Math.min(58.0, this.cam.z + tGround * worldDz))
          };
        }
      }

      let best = { kind: 'sky', dist: Infinity };
      for (const t of targets) {
        const d = testSpot(t.x, t.z, t.r);
        if (d < best.dist) best = { kind: t.kind, dist: d };
      }
      if (groundHit && groundHit.dist < best.dist - 0.55) {
        return { kind: 'walk', wx: groundHit.wx, wz: groundHit.wz };
      }
      if (best.kind !== 'sky') return { kind: best.kind };
      if (groundHit) return { kind: 'walk', wx: groundHit.wx, wz: groundHit.wz };

      return { kind: 'sky' };
    }

    update(dt) {
      if (dt <= 0) return;

      if (this.trainRide && this.trainRide.active) {
        this.trainRide.elapsed += dt;
        if (this.inputTurn !== 0) {
          this.trainRide.lookYaw += this.inputTurn * 2.1 * dt;
        }
        if (this.trainRide.elapsed >= this.trainRide.duration) {
          const destName = this.trainRide.destName;
          this.avatar.x = this.trainRide.targetX;
          this.avatar.z = -19.8;
          this.avatar.bodyYaw = Math.PI;
          this.avatar.orbitYaw = 0.2;
          this.avatar.yaw = 0;
          this.trainRide = null;
          this._syncCameraFromAvatar();
          this.syncTo2DPlayer();
          if (typeof this.onTrainArrival === 'function') {
            this.onTrainArrival(destName);
          }
        } else {
          this._syncCameraFromAvatar();
        }
        return;
      }

      if (this.inputTurn !== 0) {
        if (this.perspective === 'third') {
          this.avatar.orbitYaw += this.inputTurn * 2.1 * dt;
        } else {
          this.avatar.yaw += this.inputTurn * 2.1 * dt;
          this.avatar.bodyYaw = this.avatar.yaw;
        }
      }

      const moveSpeed = 4.6;
      const moveYaw = this.perspective === 'third' ? this.avatar.orbitYaw : this.avatar.yaw;
      const sinY = Math.sin(moveYaw);
      const cosY = Math.cos(moveYaw);

      let dirX = 0;
      let dirZ = 0;
      if ((this.inputMove.fwd !== 0 || this.inputMove.strafe !== 0) && !this.avatar.sitting) {
        const f = this.inputMove.fwd;
        const s = this.inputMove.strafe;
        const mag = Math.hypot(f, s) || 1;
        const nf = f / mag;
        const ns = s / mag;
        dirX = -sinY * nf + cosY * ns;
        dirZ = -cosY * nf - sinY * ns;
      } else if (this.walkTarget && !this.avatar.sitting) {
        const tx = this.walkTarget.x - this.avatar.x;
        const tz = this.walkTarget.z - this.avatar.z;
        const dist = Math.hypot(tx, tz);
        if (dist <= 0.22) {
          this.walkTarget = null;
        } else {
          dirX = tx / dist;
          dirZ = tz / dist;
        }
      }

      if ((dirX !== 0 || dirZ !== 0) && !this.avatar.sitting) {
        const dx = dirX * moveSpeed * dt;
        const dz = dirZ * moveSpeed * dt;

        // Smoothly rotate character body to face the full 360° moving direction
        const targetBodyYaw = Math.atan2(-dirX, -dirZ);
        const angleDiff = Math.atan2(
          Math.sin(targetBodyYaw - this.avatar.bodyYaw),
          Math.cos(targetBodyYaw - this.avatar.bodyYaw)
        );
        this.avatar.bodyYaw += angleDiff * Math.min(1, dt * 16);

        let nx = Math.max(-82.0, Math.min(58.0, this.avatar.x + dx));
        const onStationX = (nx >= 3.5 && nx <= 11.2) || (nx >= 22.8 && nx <= 30.0);
        const minZ = onStationX ? -21.85 : -20.8;
        let nz = Math.max(minZ, Math.min(58.0, this.avatar.z + dz));

        // Building & stall AABB colliders
        const colliders = [
          [-1.75, 1.75, -0.95, 0.95],     // Yatai tea stall
          [-21.4, -14.4, -16.2, -10.0],   // West coastal house
          [9.8, 17.2, -12.0, -7.2],       // Hillside Library
          [-13.8, -7.9, -11.1, -7.3],     // Sakura Vending Corner
          [15.3, 20.5, -19.2, -14.7],     // Seaside Bakery
          [-23.8, -17.2, -5.1, 0.1],      // Cedar & Plaster Townhouse
          [8.5, 14.3, 4.2, 9.1],          // Warm Ochre Cottage
          [8.8, 11.2, -21.6, -19.8],      // Teal Station Cabin (east side, track-edge open)
          [-74.0, -64.0, -16.0, -6.0],    // West City Tower A
          [-62.0, -55.0, -16.5, -8.5],    // West City Tower B
          [-53.5, -45.5, -10.5, -5.0],    // West City Konbini
          [-72.0, -62.0, 2.0, 11.0],      // West City Apartment Block
          [1.6, 6.8, 47.6, 52.4],         // Emerald Forest Shrine
          [-36.4, -27.6, 25.6, 32.4]      // Mountain Hot-Spring Lodge
        ];
        for (const [x0, x1, z0, z1] of colliders) {
          if (nx > x0 && nx < x1 && nz > z0 && nz < z1) {
            if (this.avatar.x <= x0 || this.avatar.x >= x1) nx = this.avatar.x;
            if (this.avatar.z <= z0 || this.avatar.z >= z1) nz = this.avatar.z;
            if (this.walkTarget && nx === this.avatar.x && nz === this.avatar.z) {
              this.walkTarget = null;
            }
          }
        }

        this.avatar.x = nx;
        this.avatar.z = nz;
        this.avatar.bobPhase += dt * 9.5;
        this.avatar.walkBob = Math.sin(this.avatar.bobPhase) * 0.032;
      } else {
        this.avatar.walkBob *= 0.82;
      }

      const onPier = this.avatar.x >= 23.0 && this.avatar.x <= 29.8 && this.avatar.z >= -19.5 && this.avatar.z <= 13.8;
      const inHarborOcean = this.avatar.x > 21.2 && this.avatar.z > -19.2 && !onPier;
      const onStreamBridge = this.avatar.x >= 1.5 && this.avatar.x <= 5.5 && this.avatar.z >= 37.0 && this.avatar.z <= 42.0;
      const inForestStream = this.avatar.x >= -22 && this.avatar.x <= 26 && this.avatar.z >= 37.5 && this.avatar.z <= 41.5 && !onStreamBridge;
      const inOnsenPool = this.avatar.x >= -26.3 && this.avatar.x <= -22.7 && this.avatar.z >= 27.3 && this.avatar.z <= 30.7;
      const inWater = inHarborOcean || inForestStream || inOnsenPool;
      this.avatar.swimming = inWater;

      const onPlatform = ((this.avatar.x >= 3.5 && this.avatar.x <= 11.2) || (this.avatar.x >= 22.8 && this.avatar.x <= 30.0)) &&
        this.avatar.z >= -22.1 && this.avatar.z <= -19.8;
      const hikeDist = Math.hypot(this.avatar.x - (-44.0), this.avatar.z - 42.0);
      const onMountainTrail = !inWater && this.avatar.x >= -54 && this.avatar.x <= -30 && this.avatar.z >= 32 && this.avatar.z <= 52 && hikeDist < 14;
      const hikeY = onMountainTrail ? Math.max(0, (14 - hikeDist) * 0.16) : 0;
      const groundFloorY = inWater
        ? (-0.52 + Math.sin((this.twoD ? this.twoD.time : 0) * 4.2) * 0.05)
        : (onPlatform ? 0.32 : hikeY);

      if (!this.avatar.sitting && !this.avatar.grounded) {
        this.avatar.y += this.avatar.vy * dt;
        this.avatar.vy -= 12.5 * dt;
        if (this.avatar.y <= groundFloorY) {
          this.avatar.y = groundFloorY;
          this.avatar.vy = 0;
          this.avatar.grounded = true;
        }
      } else if (!this.avatar.sitting && this.avatar.grounded) {
        this.avatar.y += (groundFloorY - this.avatar.y) * Math.min(1, dt * 14);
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
          const fog = Math.min(0.45, Math.max(0, (z - 12) / 22));
          let r;
          let g;
          let b;

          if (tex.rgb) {
            const tx = Math.max(0, Math.min(tex.w - 1, (u * tex.w) | 0));
            const ty = Math.max(0, Math.min(tex.h - 1, (v * tex.h) | 0));
            const col = tex.rgb[ty * tex.w + tx];
            r = col[0];
            g = col[1];
            b = col[2];
          } else if (this.artStyle === 'ghibi') {
            const m = 1.07 - v * 0.16;
            r = Math.min(255, baseRgb[0] * m + 7);
            g = Math.min(255, baseRgb[1] * m + 4);
            b = Math.min(255, baseRgb[2] * m + 2);
          } else {
            const tx = ((u * 32) | 0) & 31;
            const ty = ((v * 32) | 0) & 31;
            const m = tex[ty * 32 + tx];
            r = baseRgb[0] * m;
            g = baseRgb[1] * m;
            b = baseRgb[2] * m;
          }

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
      const isGhibli = this.artStyle === 'ghibi';
      const litSide = (mul) => isGhibli ? lerpRgb(shadeRgb(baseRgb, mul), [255, 244, 220], 0.1) : shadeRgb(baseRgb, mul);
      const coolShade = (mul) => isGhibli ? lerpRgb(shadeRgb(baseRgb, mul), [118, 154, 210], 0.16) : shadeRgb(baseRgb, mul);

      if (cz > z1) this._drawQuad3D([[x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1]], litSide(1.02), tex, camRot, horizonY, lanternOn);
      if (cz < z0) this._drawQuad3D([[x1, y1, z0], [x0, y1, z0], [x0, y0, z0], [x1, y0, z0]], coolShade(0.86), tex, camRot, horizonY, lanternOn);
      if (cx > x1) this._drawQuad3D([[x1, y1, z1], [x1, y1, z0], [x1, y0, z0], [x1, y0, z1]], coolShade(0.92), tex, camRot, horizonY, lanternOn);
      if (cx < x0) this._drawQuad3D([[x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [x0, y0, z0]], coolShade(0.84), tex, camRot, horizonY, lanternOn);
      if (cy > y1) this._drawQuad3D([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], litSide(1.08), tex, camRot, horizonY, lanternOn);
      if (cy < y0) this._drawQuad3D([[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]], coolShade(0.72), tex, camRot, horizonY, lanternOn);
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

      const horizonY = H >> 1;
      const camRot = {
        sinY: Math.sin(this.cam.yaw),
        cosY: Math.cos(this.cam.yaw),
        sinP: Math.sin(this.cam.pitch),
        cosP: Math.cos(this.cam.pitch)
      };
      this._fogRgb = pal.skyStops[pal.skyStops.length - 1];
      this._updateLevelStreaming();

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
      const skyLimit = Math.max(0, Math.min(H, Math.round(H * 0.5 + Math.tan(this.cam.pitch) * FOCAL)));
      const isGhibli = this.artStyle === 'ghibi';

      for (let y = 0; y < skyLimit; y++) {
        const norm = (y / Math.max(1, skyLimit)) * segs;
        const idx = Math.min(segs - 1, Math.floor(norm));
        const frac = norm - idx;
        const bRow = BAYER4[y & 3];
        const c1 = stops[idx];
        const c2 = stops[idx + 1];
        const rowOff = y * W;
        if (isGhibli) {
          const rgb = lerpRgb(c1, c2, frac);
          const packed = packRgb(rgb[0], rgb[1], rgb[2]);
          for (let x = 0; x < W; x++) this.buf32[rowOff + x] = packed;
        } else {
          for (let x = 0; x < W; x++) {
            const threshold = (bRow[x & 3] + 0.5) / 16;
            const rgb = frac > threshold ? c2 : c1;
            this.buf32[rowOff + x] = packRgb(rgb[0], rgb[1], rgb[2]);
          }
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
          if (isGhibli) {
            const s = Math.max(-0.5, Math.min(1, shadeScore));
            let rgb;
            if (s > 0.48) rgb = lerpRgb(pal.cloudMid, pal.cloudHi, (s - 0.48) / 0.52);
            else if (s > 0.05) rgb = lerpRgb(pal.cloudShade, pal.cloudMid, (s - 0.05) / 0.43);
            else rgb = lerpRgb(pal.cloudDeep, pal.cloudShade, (s + 0.5) / 0.55);
            if (virtualCloudY > 186 && s < 0.22) rgb = lerpRgb(rgb, pal.cloudDeep, 0.5);
            this.buf32[y * W + x] = packRgb(rgb[0], rgb[1], rgb[2]);
          } else {
            const s = shadeScore + (bRow[x & 3] - 7.5) / 42;
            let rgb = s > 0.56 ? pal.cloudHi : (s > 0.16 ? pal.cloudMid : (s > -0.18 ? pal.cloudShade : pal.cloudDeep));
            if (virtualCloudY > 186 && s < 0.22) rgb = pal.cloudDeep;
            this.buf32[y * W + x] = packRgb(rgb[0], rgb[1], rgb[2]);
          }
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

      // Heavenly Alpine Snow-Capped Mountains & Lush Green Foothills on the horizon
      if (skyLimit > 8) {
        const mShift = -this.cam.yaw * 145;
        const nightMix = pal.nightFactor * 0.62;
        const alpineBase = lerpRgb([64, 118, 178], [26, 36, 62], nightMix);
        const alpineLit = lerpRgb([118, 172, 224], [46, 62, 98], nightMix);
        const snowPeak = lerpRgb([244, 249, 255], [148, 166, 198], nightMix);
        const hillDark = lerpRgb(pal.leafDark, [22, 34, 48], nightMix);
        const hillMid = lerpRgb(pal.grassMid, [34, 52, 68], nightMix);

        for (let x = 0; x < W; x++) {
          const wx = (x + mShift) * 0.014;
          const ridgeAlpine = Math.max(
            0,
            Math.sin(wx * 0.9 + 0.4) * 14 + Math.cos(wx * 2.1) * 8 + Math.sin(wx * 4.3) * 3 + 15
          );
          const peakTop = Math.max(0, skyLimit - Math.round(ridgeAlpine));
          const snowLine = peakTop + Math.round(ridgeAlpine * 0.36);
          for (let y = peakTop; y < skyLimit; y++) {
            let rgb;
            if (y < snowLine) {
              rgb = isGhibli ? lerpRgb(snowPeak, alpineLit, (y - peakTop) / Math.max(1, snowLine - peakTop)) : snowPeak;
            } else {
              const frac = (y - snowLine) / Math.max(1, skyLimit - snowLine);
              rgb = isGhibli ? lerpRgb(alpineLit, alpineBase, frac) : (frac < 0.45 ? alpineLit : alpineBase);
            }
            this.buf32[y * W + x] = packRgb(rgb[0], rgb[1], rgb[2]);
          }

          const ridgeHill = Math.max(0, Math.sin(wx * 1.45 + 2.2) * 7 + Math.cos(wx * 3.1) * 4 + 7);
          const hillTop = Math.max(0, skyLimit - Math.round(ridgeHill));
          for (let y = hillTop; y < skyLimit; y++) {
            const frac = (y - hillTop) / Math.max(1, skyLimit - hillTop);
            const rgb = isGhibli ? lerpRgb(hillMid, hillDark, frac) : (frac < 0.5 ? hillMid : hillDark);
            this.buf32[y * W + x] = packRgb(rgb[0], rgb[1], rgb[2]);
          }
        }
      }

      const eyeH = this.cam.y;
      const sinY = camRot.sinY;
      const cosY = camRot.cosY;
      const sinP = camRot.sinP;
      const cosP = camRot.cosP;
      const fogCol = this._fogRgb;
      const halfAngle = (W * 0.5) / FOCAL;

      for (let y = Math.max(0, skyLimit); y < H; y++) {
        const cyCam = (H * 0.5 - y) / FOCAL;
        const worldDy = cyCam * cosP + sinP;
        if (worldDy >= -0.002) continue;
        const rowDist = -eyeH / worldDy;
        const rzCam = -cyCam * sinP + cosP;
        const fog = Math.min(0.62, Math.max(0, (rowDist * rzCam - 14) / 28));
        const dirLX = -halfAngle * cosY - rzCam * sinY;
        const dirLZ = halfAngle * sinY - rzCam * cosY;
        const stepX = (rowDist * 2 * halfAngle * cosY) / W;
        const stepZ = (rowDist * -2 * halfAngle * sinY) / W;
        let wx = this.cam.x + rowDist * dirLX;
        let wz = this.cam.z + rowDist * dirLZ;
        const rowOff = y * W;
        const bRow = BAYER4[y & 3];
        const night = pal.nightFactor;

        for (let x = 0; x < W; x++) {
          const dither = isGhibli ? 0 : (bRow[x & 3] - 7.5) / 26;
          let rgb;

          const drawSea = () => {
            const seaNear = night > 0.45 ? [20, 48, 86] : (this.twoD.targetSeason === 'rainy' ? [48, 108, 128] : [36, 178, 174]);
            const seaFar = night > 0.45 ? [14, 30, 58] : (this.twoD.targetSeason === 'rainy' ? [38, 82, 106] : [22, 124, 182]);
            const seaBlend = Math.min(1, Math.max(0, (-25.0 - wz) / 24 + (wx > 21 && wz > -19 ? 0.22 : 0)));
            let sRgb = lerpRgb(seaNear, seaFar, seaBlend);
            const glint = Math.sin(wx * 1.3 + t * 2.2) * Math.cos(wz * 2.5 - t * 1.6);
            if (glint + dither * 0.25 > 0.72) {
              sRgb = night > 0.45 ? [185, 212, 245] : [235, 252, 255];
            } else if (glint > 0.35) {
              sRgb = lerpRgb(sRgb, [145, 232, 234], 0.35);
            }
            return sRgb;
          };

          if (wz < -25.2) {
            rgb = drawSea();
          } else if (wz < -24.8) {
            rgb = night > 0.45 ? [64, 72, 86] : [176, 184, 192];
          } else if (wz < -21.2) {
            const asphalt = night > 0.45 ? [34, 40, 52] : [82, 90, 102];
            const isRail = Math.abs(wz + 23.45) < 0.08 || Math.abs(wz + 22.55) < 0.08;
            const isSleeper = wz > -23.6 && wz < -22.4 && Math.abs(((wx * 1.6) % 1 + 1) % 1 - 0.5) < 0.22;
            const isCrosswalk = Math.abs(wx) < 1.55 && wz > -24.5 && wz < -21.5 && ((Math.floor((wx + 1.55) * 2.1) & 1) === 0);
            if (isRail) {
              rgb = night > 0.45 ? [110, 120, 134] : [188, 196, 206];
            } else if (isCrosswalk) {
              rgb = night > 0.45 ? [168, 176, 188] : [238, 242, 246];
            } else if (isSleeper) {
              rgb = night > 0.45 ? [46, 40, 38] : [96, 76, 58];
            } else {
              rgb = asphalt;
            }
          } else if (wz < -20.85) {
            rgb = night > 0.45 ? [72, 78, 92] : [192, 196, 202];
          } else if (wx > 21.0 && wz > -19.2) {
            // East Harbor Wooden Pier & Open Ocean on the SAME continuous map!
            if (wx >= 23.2 && wx <= 29.8 && wz <= 13.5) {
              const plankSeam = Math.abs(((wz * 2.2) % 1 + 1) % 1) < 0.14;
              rgb = plankSeam ? pal.woodDark : (wx < 23.45 || wx > 29.55 ? pal.woodDark : pal.woodMid);
            } else {
              rgb = drawSea();
            }
          } else {
            const pathOffset = Math.sin(wz * 0.45) * 0.35;
            const isPath = (Math.abs(wx - pathOffset) < 0.72 && wz > 0.8 && wz < 15.0) ||
              (Math.abs(wx - Math.sin(wz * 0.25) * 0.4) < 0.82 && wz >= -20.85 && wz < -0.6);
            const wave = Math.sin(wx * 1.4 + wz * 1.1) * 0.35 + Math.cos(wx * 2.9 - wz * 2.1) * 0.25;

            if (isGhibli) {
              const gMix = Math.max(0, Math.min(1, wave + 0.5));
              rgb = lerpRgb(pal.grassBack, pal.grassLight, gMix);
              if (isPath) rgb = lerpRgb(pal.woodMid, rgb, 0.22);
            } else if (isPath && (wave + dither > -0.25)) {
              rgb = lerpRgb(pal.woodMid, pal.grassMid, 0.25);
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
      const box = (x0, y0, z0, x1, y1, z1, rgb, tex) => {
        const cx = (x0 + x1) * 0.5;
        const cz = (z0 + z1) * 0.5;
        const rad = Math.hypot((x1 - x0) * 0.5, (z1 - z0) * 0.5) + 0.5;
        if (!this._isInView(cx, cz, rad, camRot)) return;
        this._drawBox(x0, y0, z0, x1, y1, z1, rgb, tex, camRot, horizonY, lanternOn);
      };

      // Chunk 1: Yatai Meadow Stall & Props (streamed only when chunk 'yatai' is active)
      if (this.activeChunks.has('yatai')) {
        box(-1.62, 0, -0.78, -1.48, 2.22, -0.64, pal.woodDark, TEXTURES.wood);
        box(1.48, 0, -0.78, 1.62, 2.22, -0.64, pal.woodDark, TEXTURES.wood);
        box(-1.62, 0, 0.64, -1.48, 2.22, 0.78, pal.woodDark, TEXTURES.wood);
        box(1.48, 0, 0.64, 1.62, 2.22, 0.78, pal.woodDark, TEXTURES.wood);

        box(-1.5, 0.16, -0.68, 1.5, 1.05, 0.7, pal.redPanel, TEXTURES.redPlank);
        box(-0.56, 0.36, 0.7, -0.08, 0.92, 0.72, [242, 237, 224], TEXTURES.poster);
        box(0.08, 0.36, 0.7, 0.56, 0.92, 0.72, [238, 232, 218], TEXTURES.poster);
        if (this.cam.z > 0.722) {
          this._drawQuad3D([[-0.56, 0.92, 0.722], [-0.08, 0.92, 0.722], [-0.08, 0.36, 0.722], [-0.56, 0.36, 0.722]], [255, 255, 255], TEXTURES.posterL, camRot, horizonY, lanternOn);
          this._drawQuad3D([[0.08, 0.92, 0.722], [0.56, 0.92, 0.722], [0.56, 0.36, 0.722], [0.08, 0.36, 0.722]], [255, 255, 255], TEXTURES.posterR, camRot, horizonY, lanternOn);
        }

        box(-1.68, 1.04, -0.76, 1.68, 1.15, 0.88, pal.woodHi, TEXTURES.wood);
        box(-1.5, 1.15, -0.72, 1.5, 2.22, -0.62, [34, 46, 48], TEXTURES.wood);
        box(0.72, 1.48, -0.62, 1.25, 2.02, -0.58, pal.redPanel, TEXTURES.solid);

        box(-1.35, 1.15, 0.25, -1.08, 1.46, 0.52, [152, 202, 196], TEXTURES.solid);
        box(-0.34, 1.15, 0.28, -0.02, 1.4, 0.56, [172, 96, 62], TEXTURES.solid);
        box(0.42, 1.15, 0.22, 0.92, 1.36, 0.54, pal.woodMid, TEXTURES.wood);

        box(-1.92, 2.22, -0.95, 1.92, 2.38, 1.05, pal.woodMid, TEXTURES.roof);
        box(-1.72, 2.38, -0.78, 1.72, 2.48, 0.88, pal.woodHi, TEXTURES.roof);
        box(-1.2, 2.01, 1.02, 1.2, 2.35, 1.07, pal.woodDeep, TEXTURES.wood);
        if (this.cam.z > 1.072) {
          this._drawQuad3D([[-1.18, 2.33, 1.072], [1.18, 2.33, 1.072], [1.18, 2.03, 1.072], [-1.18, 2.03, 1.072]], [255, 255, 255], TEXTURES.roofSign, camRot, horizonY, lanternOn);
        }
        if (pal.snowCover > 0.2) {
          box(-1.94, 2.4, -0.96, 1.94, 2.54, 1.06, [242, 248, 255], TEXTURES.solid);
        }

        const lanternCol = lanternOn ? [255, 204, 96] : [218, 202, 174];
        box(-0.76, 1.74, 0.75, -0.54, 2.06, 0.94, lanternCol, TEXTURES.solid);

        box(1.98, 0, 0.72, 2.06, 2.42, 0.8, pal.woodMid, TEXTURES.wood);
        const sway = Math.sin(t * pal.windSpeed) * 0.07;
        box(2.06, 0.65, 0.74 + sway, 2.72, 2.32, 0.78 + sway, pal.bannerBg, TEXTURES.solid);
        if (this.cam.z > 0.78 + sway) {
          this._drawQuad3D([[2.06, 2.32, 0.782 + sway], [2.72, 2.32, 0.782 + sway], [2.72, 0.65, 0.782 + sway], [2.06, 0.65, 0.782 + sway]], [255, 255, 255], TEXTURES.banner, camRot, horizonY, lanternOn);
        } else {
          this._drawQuad3D([[2.72, 2.32, 0.738 + sway], [2.06, 2.32, 0.738 + sway], [2.06, 0.65, 0.738 + sway], [2.72, 0.65, 0.738 + sway]], [255, 255, 255], TEXTURES.banner, camRot, horizonY, lanternOn);
        }

        box(-1.72, 0.36, 1.14, -0.98, 0.45, 1.54, pal.woodHi, TEXTURES.wood);
        box(-1.64, 0, 1.2, -1.52, 0.36, 1.48, pal.woodDark, TEXTURES.wood);
        box(-1.18, 0, 1.2, -1.06, 0.36, 1.48, pal.woodDark, TEXTURES.wood);
      }

      for (const fp of this.fencePosts) {
        box(fp.x - 0.08, 0, fp.z - 0.08, fp.x + 0.08, 0.7, fp.z + 0.08, pal.woodDark, TEXTURES.wood);
      }

      // Chunk 2: West Coastal Town (streamed only when chunk 'west' is active)
      if (this.activeChunks.has('west')) {
        const winHouse = pal.nightFactor > 0.4 ? [255, 218, 128] : [118, 174, 208];
        box(-21.0, 0, -15.8, -14.8, 2.65, -10.4, [238, 242, 246], TEXTURES.solid);
        box(-21.4, 2.65, -16.2, -14.4, 3.1, -10.0, [42, 94, 172], TEXTURES.roof);
        box(-20.6, 3.1, -15.4, -15.2, 3.55, -10.8, [52, 108, 188], TEXTURES.roof);
        box(-19.8, 1.35, -10.42, -18.5, 2.05, -10.34, winHouse, TEXTURES.solid);
        box(-17.4, 1.35, -10.42, -16.1, 2.05, -10.34, winHouse, TEXTURES.solid);
        box(-14.82, 1.25, -12.6, -14.2, 1.65, -11.0, [244, 246, 250], TEXTURES.solid);
        box(-21.2, 0, -10.2, -14.6, 0.65, -9.95, [172, 178, 186], TEXTURES.solid);
        box(-9.8, 0, -21.9, -3.5, 1.85, -20.85, [156, 162, 170], TEXTURES.solid);
        // Yellow Vintage Car with Roof-Rack Luggage
        box(-13.6, 0, -17.6, -11.2, 0.65, -16.5, [224, 174, 54], TEXTURES.solid);
        box(-13.1, 0.65, -17.5, -11.7, 1.05, -16.6, [236, 200, 88], TEXTURES.solid);
        box(-13.0, 1.05, -17.45, -11.8, 1.12, -16.65, [76, 82, 90], TEXTURES.solid);
        box(-12.9, 1.12, -17.4, -12.35, 1.38, -16.7, [164, 72, 54], TEXTURES.solid);
        box(-12.3, 1.12, -17.4, -11.85, 1.32, -16.7, [68, 118, 92], TEXTURES.solid);
        box(-13.62, 0.32, -17.62, -11.18, 0.46, -16.48, [218, 86, 62], TEXTURES.solid);
        box(-13.3, 0, -17.65, -12.8, 0.28, -16.45, [34, 38, 44], TEXTURES.solid);
        box(-12.0, 0, -17.65, -11.5, 0.28, -16.45, [34, 38, 44], TEXTURES.solid);

        // Wooden Bus Stop Shelter with Transparent Glass Bays, Terracotta Roof, Bench & Sign
        box(-7.2, 0, -15.6, -3.6, 0.85, -15.46, pal.woodDark, TEXTURES.wood);
        for (const bx of [-7.18, -6.0, -4.8, -3.72]) {
          box(bx, 0.85, -15.58, bx + 0.12, 2.15, -15.46, pal.woodMid, TEXTURES.wood);
        }
        box(-7.18, 0, -15.58, -7.06, 2.15, -13.95, pal.woodMid, TEXTURES.wood);
        box(-3.72, 0, -15.58, -3.6, 2.15, -13.95, pal.woodMid, TEXTURES.wood);
        box(-7.35, 2.15, -15.72, -3.45, 2.42, -13.8, [192, 102, 64], TEXTURES.roof);
        box(-6.6, 0.38, -15.32, -4.2, 0.48, -14.75, pal.woodHi, TEXTURES.wood);
        box(-6.45, 0, -15.2, -6.32, 0.38, -14.85, pal.woodDark, TEXTURES.wood);
        box(-4.48, 0, -15.2, -4.35, 0.38, -14.85, pal.woodDark, TEXTURES.wood);
        // Bus stop sign pole
        box(-3.24, 0, -13.96, -3.16, 2.1, -13.88, [186, 194, 204], TEXTURES.solid);
        box(-3.45, 1.65, -13.98, -2.95, 2.08, -13.86, [224, 72, 58], TEXTURES.solid);

        // Vintage Orange & Cream Meadow Bus
        box(-24.5, 0.25, 4.5, -20.0, 1.05, 6.4, [226, 92, 42], TEXTURES.solid);
        for (const bx of [-24.5, -23.4, -22.2, -21.0, -20.15]) {
          box(bx, 1.05, 4.5, bx + 0.16, 1.82, 4.62, [242, 238, 224], TEXTURES.solid);
          box(bx, 1.05, 6.28, bx + 0.16, 1.82, 6.4, [242, 238, 224], TEXTURES.solid);
        }
        box(-24.5, 1.82, 4.5, -20.0, 2.05, 6.4, [242, 238, 224], TEXTURES.solid);
        box(-23.9, 0, 4.45, -23.2, 0.32, 6.45, [34, 38, 44], TEXTURES.solid);
        box(-21.2, 0, 4.45, -20.5, 0.32, 6.45, [34, 38, 44], TEXTURES.solid);
      }

      // Chunk 3: East Harbor Seaside Pier, Kiosk, Lighthouse & Boat (streamed only when chunk 'pier' is active)
      if (this.activeChunks.has('pier')) {
        for (let pz = -18; pz <= 13; pz += 4.5) {
          box(23.25, 0, pz - 0.1, 23.45, 0.75, pz + 0.1, pal.woodDark, TEXTURES.wood);
          box(29.55, 0, pz - 0.1, 29.75, 0.75, pz + 0.1, pal.woodDark, TEXTURES.wood);
        }
        box(23.28, 0.68, -18.5, 23.42, 0.78, 13.5, pal.woodHi, TEXTURES.wood);
        box(29.58, 0.68, -18.5, 29.72, 0.78, 13.5, pal.woodHi, TEXTURES.wood);

        box(25.2, 0, 3.6, 27.8, 1.0, 4.8, pal.redPanel, TEXTURES.redPlank);
        box(25.05, 1.0, 3.45, 27.95, 1.15, 4.95, pal.woodHi, TEXTURES.wood);
        box(24.95, 2.05, 3.4, 28.05, 2.25, 5.0, pal.woodMid, TEXTURES.roof);
        box(25.2, 0, 3.6, 25.32, 2.05, 3.72, pal.woodDark, TEXTURES.wood);
        box(27.68, 0, 3.6, 27.8, 2.05, 3.72, pal.woodDark, TEXTURES.wood);

        box(34.2, 0, -12.8, 35.8, 3.2, -11.2, [242, 246, 250], TEXTURES.solid);
        box(34.2, 3.2, -12.8, 35.8, 4.2, -11.2, [206, 62, 54], TEXTURES.solid);
        box(34.35, 4.2, -12.65, 35.65, 5.4, -11.35, [242, 246, 250], TEXTURES.solid);
        const beacon = (pal.nightFactor > 0.35 || lanternOn) ? [255, 232, 128] : [250, 210, 120];
        box(34.5, 5.4, -12.5, 35.5, 6.1, -11.5, beacon, TEXTURES.solid);
        box(34.3, 6.1, -12.7, 35.7, 6.45, -11.3, [206, 62, 54], TEXTURES.solid);

        const boatBob = Math.sin(t * 1.8) * 0.12;
        box(16.5, 0.08 + boatBob, 3.4, 19.8, 0.52 + boatBob, 5.2, pal.woodMid, TEXTURES.wood);
        box(17.6, 0.52 + boatBob, 3.7, 18.8, 1.15 + boatBob, 4.9, [242, 246, 250], TEXTURES.solid);
      }

      // Chunk 5: Hillside Library & Reading Bench (streamed when chunk 'library' is active)
      if (this.activeChunks.has('library')) {
        // Main library walls & warm reading interior
        box(10.0, 0, -11.6, 16.8, 2.55, -7.5, [238, 234, 222], TEXTURES.solid);
        box(11.4, 0.1, -7.6, 15.2, 2.15, -7.45, (pal.nightFactor > 0.35 || lanternOn) ? [255, 226, 148] : [64, 54, 46], TEXTURES.solid);
        // Colorful book rows inside open doorway
        const bookColors = [[206, 68, 56], [66, 134, 204], [232, 184, 62], [78, 164, 102], [236, 228, 210]];
        for (let row = 0; row < 3; row++) {
          const by = 0.42 + row * 0.52;
          for (let b = 0; b < 6; b++) {
            const bx0 = 11.6 + b * 0.56;
            box(bx0, by, -7.52, bx0 + 0.46, by + 0.38, -7.42, bookColors[(row + b) % bookColors.length], TEXTURES.solid);
          }
        }
        // Slate-grey tiled roof & terracotta cedar front awning
        box(9.6, 2.55, -12.0, 17.2, 3.05, -7.2, [104, 114, 126], TEXTURES.roof);
        box(10.3, 3.05, -11.4, 16.5, 3.45, -7.8, [122, 132, 144], TEXTURES.roof);
        box(9.8, 2.08, -7.5, 17.0, 2.34, -6.2, [196, 114, 78], TEXTURES.roof);
        // Library signboard above awning
        box(11.9, 2.34, -6.45, 14.9, 2.94, -6.28, [92, 64, 42], TEXTURES.wood);
        if (this.cam.z > -6.28) {
          this._drawQuad3D([[11.95, 2.92, -6.26], [14.85, 2.92, -6.26], [14.85, 2.36, -6.26], [11.95, 2.36, -6.26]], [255, 255, 255], TEXTURES.librarySign, camRot, horizonY, lanternOn);
        }
        // Yellow & Red Book Crates + Retro Drink Machine
        box(10.1, 0, -7.1, 10.9, 0.4, -6.4, [212, 62, 54], TEXTURES.solid);
        box(10.12, 0.4, -7.08, 10.88, 0.8, -6.42, [238, 194, 58], TEXTURES.solid);
        box(15.4, 0, -7.3, 16.4, 1.45, -6.55, [240, 244, 248], TEXTURES.solid);
        box(15.5, 0.65, -6.56, 16.3, 1.32, -6.52, [124, 188, 224], TEXTURES.solid);
        // Wooden Reading Bench & Utility Pole out front
        box(17.3, 0.36, -7.0, 19.2, 0.48, -6.2, pal.woodHi, TEXTURES.wood);
        box(17.45, 0, -6.9, 17.65, 0.36, -6.3, pal.woodDark, TEXTURES.wood);
        box(18.85, 0, -6.9, 19.05, 0.36, -6.3, pal.woodDark, TEXTURES.wood);
        box(19.6, 0, -6.8, 19.76, 4.1, -6.64, [148, 154, 164], TEXTURES.solid);
        // Red Japanese Postbox near Library
        box(8.1, 0, -7.0, 8.55, 0.92, -6.6, [208, 48, 42], TEXTURES.solid);
        box(8.05, 0.92, -7.05, 8.6, 1.18, -6.55, [224, 58, 52], TEXTURES.solid);
      }

      // Chunk 2b: Sakura Vending Corner & Neighborhood Houses (streamed with 'yatai' or 'west')
      if (this.activeChunks.has('yatai') || this.activeChunks.has('west')) {
        const winLit = pal.nightFactor > 0.4 ? [255, 218, 128] : [132, 184, 214];
        const glowPanel = pal.nightFactor > 0.35 ? [255, 242, 186] : [248, 246, 234];

        // Sakura Vending Corner (x: -13.5..-8.2, z: -10.8..-7.6)
        box(-13.5, 0, -10.8, -8.2, 2.35, -7.75, [72, 58, 50], TEXTURES.wood);
        box(-13.8, 2.35, -11.0, -7.9, 2.68, -7.25, [32, 118, 122], TEXTURES.roof);
        box(-13.4, 2.68, -10.6, -8.3, 2.94, -7.8, [42, 134, 138], TEXTURES.roof);
        // Cyan & Coral-Pink Vending Machines + Illuminated Snack Display
        box(-12.9, 0, -7.8, -11.7, 1.88, -7.52, [92, 194, 210], TEXTURES.solid);
        box(-12.75, 0.95, -7.54, -11.85, 1.72, -7.48, glowPanel, TEXTURES.solid);
        box(-11.45, 0, -7.8, -10.25, 1.88, -7.52, [232, 108, 124], TEXTURES.solid);
        box(-11.3, 0.95, -7.54, -10.4, 1.72, -7.48, glowPanel, TEXTURES.solid);
        box(-9.95, 0.52, -7.8, -8.55, 1.78, -7.54, glowPanel, TEXTURES.solid);
        box(-9.85, 1.25, -7.55, -8.65, 1.48, -7.5, [224, 92, 74], TEXTURES.solid);
        box(-9.85, 0.85, -7.55, -8.65, 1.05, -7.5, [78, 168, 112], TEXTURES.solid);
        // Red & Green Recycling Bins, Yellow Sign & Utility Pole
        box(-13.45, 0, -7.55, -13.05, 0.68, -7.22, [206, 54, 48], TEXTURES.solid);
        box(-13.45, 0, -7.95, -13.05, 0.68, -7.6, [52, 148, 86], TEXTURES.solid);
        box(-8.5, 0, -7.15, -8.15, 0.62, -6.85, [238, 192, 56], TEXTURES.solid);
        box(-14.25, 0, -7.35, -14.08, 4.2, -7.18, [148, 154, 164], TEXTURES.solid);
        // Scattered Sakura Petals on pavement
        for (let px = -13.2; px <= -7.6; px += 0.9) {
          box(px, 0.01, -7.1 + ((Math.round(px * 3) & 1) * 0.4), px + 0.16, 0.03, -6.95 + ((Math.round(px * 3) & 1) * 0.4), [255, 188, 212], TEXTURES.solid);
        }

        // Cedar & Plaster 2-Story Townhouse (x: -23.5..-17.5, z: -4.8..-0.2)
        box(-23.5, 0, -4.8, -17.5, 1.7, -0.2, [128, 88, 58], TEXTURES.wood);
        box(-23.5, 1.7, -4.8, -17.5, 3.65, -0.2, [242, 234, 218], TEXTURES.solid);
        box(-23.9, 3.65, -5.2, -17.1, 4.05, 0.2, [68, 78, 92], TEXTURES.roof);
        box(-23.1, 4.05, -4.4, -17.9, 4.42, -0.6, [82, 94, 110], TEXTURES.roof);
        box(-22.3, 2.15, -0.22, -20.9, 2.95, -0.14, winLit, TEXTURES.solid);
        box(-19.8, 2.15, -0.22, -18.4, 2.95, -0.14, winLit, TEXTURES.solid);
        box(-20.4, 0, -0.22, -19.2, 1.45, -0.14, [96, 66, 44], TEXTURES.wood);
        box(-23.6, 0, 0.05, -17.4, 0.65, 0.25, pal.woodMid, TEXTURES.wood);

        // Warm Ochre Cottage (x: 8.8..14.0, z: 4.5..8.8)
        box(8.8, 0, 4.5, 14.0, 2.6, 8.8, [244, 226, 188], TEXTURES.solid);
        box(8.4, 2.6, 4.1, 14.4, 3.02, 9.2, [186, 88, 62], TEXTURES.roof);
        box(9.2, 3.02, 4.9, 13.6, 3.4, 8.4, [202, 102, 74], TEXTURES.roof);
        box(9.6, 1.0, 4.44, 11.0, 1.85, 4.54, winLit, TEXTURES.solid);
        box(11.9, 0, 4.44, 13.0, 1.55, 4.54, [118, 74, 48], TEXTURES.wood);
      }

      // Chunk 3b: Seaside Bakery / Coastal House (streamed with 'library' or 'crossing')
      if (this.activeChunks.has('library') || this.activeChunks.has('crossing')) {
        const winLit = pal.nightFactor > 0.4 ? [255, 222, 136] : [168, 212, 228];
        // 2-Story Turquoise Coastal House (x: 15.6..20.2, z: -19.0..-15.0)
        box(15.6, 0, -19.0, 20.2, 4.15, -15.0, [44, 166, 184], TEXTURES.solid);
        box(15.4, 4.15, -19.2, 20.4, 4.42, -14.8, [34, 132, 148], TEXTURES.roof);
        // Upstairs White-Framed Window
        box(16.7, 2.62, -15.04, 19.1, 3.68, -14.94, [238, 234, 222], TEXTURES.solid);
        box(16.9, 2.75, -15.06, 18.9, 3.55, -14.92, winLit, TEXTURES.solid);
        // Terracotta Awning & Orange Door + Steps
        box(15.4, 2.02, -15.0, 20.4, 2.32, -14.05, [226, 98, 54], TEXTURES.roof);
        box(18.2, 0.22, -15.04, 19.45, 1.88, -14.94, [218, 88, 46], TEXTURES.wood);
        box(18.0, 0, -15.0, 19.65, 0.22, -14.45, [204, 208, 212], TEXTURES.solid);
        // Bakery Counter Window, Chalkboard A-frame & Utility Pole
        box(16.05, 0.88, -15.04, 17.75, 1.82, -14.94, [242, 236, 222], TEXTURES.solid);
        box(16.15, 0.98, -15.06, 17.65, 1.72, -14.92, winLit, TEXTURES.solid);
        box(19.75, 0, -14.55, 20.2, 0.85, -14.2, [48, 56, 54], TEXTURES.solid);
        box(20.52, 0, -14.88, 20.68, 4.35, -14.72, [148, 154, 164], TEXTURES.solid);
      }

      // Chunk 6: West Harbor City (Skyline, Konbini, Apartments, Streetlights & Cars)
      if (this.activeChunks.has('city')) {
        const winCity = (pal.nightFactor > 0.35 || lanternOn) ? [255, 224, 128] : [142, 194, 224];
        // Paved City Boulevard & Crosswalk
        box(-82, 0.01, -4.5, -40, 0.03, 1.5, [86, 92, 102], TEXTURES.solid);
        for (let cx = -43; cx >= -75; cx -= 8) {
          box(cx, 0.02, -4.0, cx + 1.2, 0.04, 1.0, [242, 244, 246], TEXTURES.solid);
        }
        // High-rise Tower A
        box(-73.5, 0, -15.5, -64.5, 13.5, -6.5, [212, 218, 226], TEXTURES.solid);
        box(-73.8, 13.5, -15.8, -64.2, 14.1, -6.2, [84, 92, 104], TEXTURES.solid);
        for (let wy = 2.0; wy <= 11.5; wy += 2.3) {
          for (let wx = -72.2; wx <= -66.2; wx += 2.4) {
            box(wx, wy, -6.54, wx + 1.3, wy + 1.2, -6.46, winCity, TEXTURES.solid);
          }
        }
        // Mid-rise Tower B
        box(-61.5, 0, -16.0, -55.5, 9.8, -9.0, [196, 186, 174], TEXTURES.solid);
        for (let wy = 1.8; wy <= 8.2; wy += 2.1) {
          box(-60.4, wy, -9.04, -56.6, wy + 1.1, -8.96, winCity, TEXTURES.solid);
        }
        // 24/7 City Konbini & Cafe
        box(-53.0, 0, -10.2, -46.0, 3.4, -5.4, [244, 246, 250], TEXTURES.solid);
        box(-53.2, 2.5, -5.45, -45.8, 3.1, -5.25, [48, 168, 118], TEXTURES.solid);
        box(-52.2, 0.2, -5.44, -46.8, 2.2, -5.36, winCity, TEXTURES.solid);
        // South City Apartment Block
        box(-71.5, 0, 2.5, -62.5, 8.2, 10.5, [226, 216, 202], TEXTURES.solid);
        box(-71.8, 8.2, 2.2, -62.2, 8.7, 10.8, [96, 106, 118], TEXTURES.roof);
        for (let wy = 1.6; wy <= 6.6; wy += 2.2) {
          box(-70.2, wy, 2.46, -63.8, wy + 1.1, 2.54, winCity, TEXTURES.solid);
        }
        // Streetlights
        for (const lx of [-45, -55, -65, -75]) {
          box(lx - 0.08, 0, -4.8, lx + 0.08, 4.4, -4.64, [132, 138, 148], TEXTURES.solid);
          box(lx - 0.22, 4.35, -4.82, lx + 0.22, 4.55, -4.55, [255, 234, 152], TEXTURES.solid);
        }
      }

      // Chunk 7: Southern Emerald Forest (Torii Gate, Stream, Bridge & Shrine)
      if (this.activeChunks.has('forest')) {
        // Vermilion Shinto Torii Gate (x: 2..5, z: 31)
        box(1.6, 0, 30.8, 1.9, 3.6, 31.1, [210, 56, 44], TEXTURES.solid);
        box(5.1, 0, 30.8, 5.4, 3.6, 31.1, [210, 56, 44], TEXTURES.solid);
        box(1.0, 3.6, 30.7, 6.0, 4.05, 31.2, [218, 62, 48], TEXTURES.solid);
        box(1.4, 2.9, 30.82, 5.6, 3.22, 31.08, [202, 52, 42], TEXTURES.solid);
        // Forest Stream & Arched Wooden Bridge
        box(-22, 0.01, 37.5, 26, 0.04, 41.5, pal.nightFactor > 0.45 ? [18, 42, 74] : [36, 168, 184], TEXTURES.solid);
        box(1.6, 0.06, 37.2, 5.4, 0.36, 41.8, pal.woodHi, TEXTURES.wood);
        box(1.6, 0.36, 37.2, 1.75, 1.05, 41.8, pal.woodDark, TEXTURES.wood);
        box(5.25, 0.36, 37.2, 5.4, 1.05, 41.8, pal.woodDark, TEXTURES.wood);
        // Mossy Forest Shrine Cabin & Shrine Bell
        box(2.0, 0, 48.0, 6.4, 2.8, 52.0, [138, 96, 62], TEXTURES.wood);
        box(1.4, 2.8, 47.4, 7.0, 3.4, 52.6, [54, 88, 68], TEXTURES.roof);
        box(3.4, 0.2, 47.94, 5.0, 1.8, 48.04, (pal.nightFactor > 0.35 || lanternOn) ? [255, 218, 128] : [76, 56, 42], TEXTURES.solid);
        box(3.95, 1.75, 47.6, 4.45, 2.25, 47.95, [224, 184, 74], TEXTURES.solid);
        // Forest Campfire & Log Ring (x: -6, z: 34)
        box(-6.4, 0, 33.6, -5.6, 0.24, 34.4, [82, 54, 34], TEXTURES.wood);
        const flameH = 0.55 + Math.abs(Math.sin(t * 11)) * 0.35;
        box(-6.22, 0.24, 33.78, -5.78, 0.24 + flameH, 34.22, [255, 152, 46], TEXTURES.solid);
        box(-6.12, 0.24, 33.88, -5.88, 0.24 + flameH * 0.65, 34.12, [255, 234, 122], TEXTURES.solid);
        box(-7.5, 0, 33.5, -6.9, 0.36, 34.5, pal.woodMid, TEXTURES.wood);
        box(-5.1, 0, 33.5, -4.5, 0.36, 34.5, pal.woodMid, TEXTURES.wood);
      }

      // Chunk 8: South-West Alpine Mountains (Opposite Seaside Bakery / Coffee Shop), Hiking Trail & Summit
      if (this.activeChunks.has('mountains')) {
        const rockBase = lerpRgb([78, 96, 122], [32, 40, 58], pal.nightFactor * 0.55);
        const rockMid = lerpRgb([106, 134, 166], [44, 56, 80], pal.nightFactor * 0.55);
        const snowCap = lerpRgb([244, 249, 255], [154, 172, 202], pal.nightFactor * 0.55);
        const peaks = [
          { cx: -56, cz: 46, r: 15, h: 19 },
          { cx: -38, cz: 50, r: 13, h: 16 },
          { cx: -64, cz: 28, r: 11, h: 13 }
        ];
        for (const pk of peaks) {
          box(pk.cx - pk.r, 0, pk.cz - pk.r, pk.cx + pk.r, pk.h * 0.36, pk.cz + pk.r, rockBase, TEXTURES.solid);
          box(pk.cx - pk.r * 0.68, pk.h * 0.36, pk.cz - pk.r * 0.68, pk.cx + pk.r * 0.68, pk.h * 0.72, pk.cz + pk.r * 0.68, rockMid, TEXTURES.solid);
          box(pk.cx - pk.r * 0.36, pk.h * 0.72, pk.cz - pk.r * 0.36, pk.cx + pk.r * 0.36, pk.h, pk.cz + pk.r * 0.36, snowCap, TEXTURES.solid);
        }
        // Offroad Dirt Hiking Trail Switchback & Wooden Trail Signposts
        const trailSteps = [
          [-34, 33, 0.3], [-37, 36, 0.7], [-40, 39, 1.25], [-43, 41, 1.85], [-44, 42, 2.2]
        ];
        for (const [tx, tz, ty] of trailSteps) {
          box(tx - 1.8, 0, tz - 1.8, tx + 1.8, ty, tz + 1.8, [164, 136, 98], TEXTURES.solid);
        }
        // Hiking Trail Signpost & Summit Lookout Flag
        box(-33.2, 0, 31.8, -33.05, 1.65, 31.95, pal.woodDark, TEXTURES.wood);
        box(-33.6, 1.25, 31.82, -32.65, 1.55, 31.94, [238, 226, 194], TEXTURES.solid);
        box(-44.08, 2.2, 41.92, -43.92, 4.1, 42.08, [224, 228, 234], TEXTURES.solid);
        box(-43.92, 3.45, 41.95, -42.85, 4.05, 42.05, [224, 68, 56], TEXTURES.solid);
        // Wooden Mountain Hot-Spring (Onsen) Lodge & Steaming Pool
        box(-36.0, 0, 26.0, -28.0, 3.0, 32.0, [144, 98, 64], TEXTURES.wood);
        box(-36.6, 3.0, 25.4, -27.4, 3.6, 32.6, [72, 82, 94], TEXTURES.roof);
        box(-34.2, 0.9, 25.94, -30.0, 2.1, 26.04, (pal.nightFactor > 0.35 || lanternOn) ? [255, 224, 130] : [132, 186, 212], TEXTURES.solid);
        box(-26.8, 0.02, 26.8, -22.2, 0.35, 31.2, [132, 138, 146], TEXTURES.solid);
        box(-26.3, 0.35, 27.3, -22.7, 0.42, 30.7, [98, 198, 212], TEXTURES.solid);
      }

      // Chunk 4: Coastal Ocean Promenade, Stations & Enoden Tram (streamed when 'crossing', 'west', 'city', or 'pier' active)
      if (this.activeChunks.has('crossing') || this.activeChunks.has('west') || this.activeChunks.has('city') || this.activeChunks.has('pier')) {
        const railCol = pal.nightFactor > 0.45 ? [116, 128, 146] : [224, 232, 240];
        box(-84.0, 0.68, -25.02, 58.0, 0.78, -24.9, railCol, TEXTURES.solid);
        box(-84.0, 0.36, -25.02, 58.0, 0.43, -24.92, railCol, TEXTURES.solid);
        for (let rx = -80.0; rx <= 56.0; rx += 4.25) {
          box(rx - 0.06, 0, -25.03, rx + 0.06, 0.82, -24.89, railCol, TEXTURES.solid);
        }

        for (const ux of [-74, -60, -46, -34, -22, -10, 14, 22, 32, 44]) {
          box(ux - 0.08, 0, -21.25, ux + 0.08, 4.3, -21.08, [148, 154, 164], TEXTURES.solid);
        }
        box(-84, 4.05, -21.2, 58, 4.1, -21.15, [62, 70, 82], TEXTURES.solid);
        box(-84, 3.72, -21.2, 58, 3.77, -21.15, [62, 70, 82], TEXTURES.solid);

        // Upgraded Train Stations (Raised Platforms, Waiting Shelters, Benches & Teal Station Cabin)
        for (const sx of [3.5, 22.8]) {
          const pw = sx < 10 ? 7.7 : 7.2;
          // Raised platform + yellow tactile safety strip + entry ramp
          box(sx, 0, -22.1, sx + pw, 0.32, -19.8, [182, 188, 196], TEXTURES.solid);
          box(sx, 0.31, -22.08, sx + pw, 0.33, -21.92, [232, 196, 52], TEXTURES.solid);
          box(sx + 0.6, 0, -19.8, sx + 2.8, 0.16, -19.3, [172, 178, 186], TEXTURES.solid);
          // Waiting Shelter Roof & Wooden Bench (sit & wait for the train!)
          box(sx + 0.4, 0.32, -20.55, sx + 0.56, 2.32, -20.4, pal.woodDark, TEXTURES.wood);
          box(sx + 2.4, 0.32, -20.55, sx + 2.56, 2.32, -20.4, pal.woodDark, TEXTURES.wood);
          box(sx + 0.2, 2.32, -21.1, sx + 2.8, 2.52, -19.85, sx < 10 ? [44, 96, 104] : [42, 94, 172], TEXTURES.roof);
          box(sx + 0.6, 0.68, -20.45, sx + 2.4, 0.78, -20.08, pal.woodHi, TEXTURES.wood);
          box(sx + 0.72, 0.32, -20.4, sx + 0.88, 0.68, -20.12, pal.woodDark, TEXTURES.wood);
          box(sx + 2.12, 0.32, -20.4, sx + 2.28, 0.68, -20.12, pal.woodDark, TEXTURES.wood);

          if (sx < 10) {
            // Weathered Teal Wooden Station Cabin at east end (track boarding edge stays open!)
            box(sx + 5.4, 0.32, -21.55, sx + 7.6, 2.35, -19.85, [68, 148, 152], TEXTURES.wood);
            box(sx + 5.1, 2.35, -21.75, sx + 7.8, 2.75, -19.65, [44, 96, 104], TEXTURES.roof);
            box(sx + 5.36, 0.95, -21.15, sx + 5.44, 1.65, -20.25, (pal.nightFactor > 0.35 || lanternOn) ? [255, 224, 130] : [132, 186, 212], TEXTURES.solid);
            box(sx + 5.36, 1.75, -21.25, sx + 5.44, 2.12, -20.15, [238, 232, 216], TEXTURES.solid);
            // Red & Blue platform bins tucked beside the cabin
            box(sx + 4.75, 0.32, -20.35, sx + 5.15, 0.92, -19.95, [58, 106, 168], TEXTURES.solid);
            box(sx + 4.25, 0.32, -20.35, sx + 4.65, 0.92, -19.95, [206, 54, 48], TEXTURES.solid);
          } else {
            box(sx + 3.4, 0.32, -21.5, sx + 6.2, 0.74, -21.1, pal.woodHi, TEXTURES.wood);
            box(sx + 3.6, 1.55, -21.18, sx + 6.0, 2.02, -21.1, [38, 118, 76], TEXTURES.solid);
          }
        }

        // Train Stone Water Bridge over Turquoise Inlet (x: -6.5..3.5)
        const inletCol = pal.nightFactor > 0.45 ? [18, 42, 74] : [32, 162, 182];
        box(-6.5, 0.01, -24.5, 3.5, 0.04, -21.8, inletCol, TEXTURES.solid);
        box(-6.6, 0.04, -23.7, 3.6, 0.28, -22.3, [156, 164, 172], TEXTURES.solid);
        box(-4.2, 0, -23.6, -3.5, 0.26, -22.4, [128, 136, 146], TEXTURES.solid);
        box(0.8, 0, -23.6, 1.5, 0.26, -22.4, [128, 136, 146], TEXTURES.solid);

        // Animated Ships Travelling in the Sea
        for (const sh of this.ships) {
          const span = 84;
          const sx = ((((sh.x + t * sh.speed * sh.dir) + 42) % span) + span) % span - 42;
          const bob = Math.sin(t * 1.6 + sh.z) * 0.08;
          const wakeCol = [238, 248, 255];
          if (sh.kind === 'ferry') {
            box(sx - 2.6, 0.05 + bob, sh.z - 0.7, sx + 2.6, 0.65 + bob, sh.z + 0.7, [242, 246, 250], TEXTURES.solid);
            box(sx - 2.4, 0.25 + bob, sh.z - 0.72, sx + 2.4, 0.4 + bob, sh.z + 0.72, [42, 98, 178], TEXTURES.solid);
            box(sx - 1.4, 0.65 + bob, sh.z - 0.55, sx + 1.5, 1.35 + bob, sh.z + 0.55, [246, 248, 252], TEXTURES.solid);
            box(sx - 0.4, 1.35 + bob, sh.z - 0.25, sx + 0.3, 1.95 + bob, sh.z + 0.25, [218, 68, 56], TEXTURES.solid);
            box(sx - 3.4, 0.02, sh.z - 0.35, sx - 2.6, 0.06, sh.z + 0.35, wakeCol, TEXTURES.solid);
          } else if (sh.kind === 'cargo') {
            box(sx - 2.8, 0.05 + bob, sh.z - 0.8, sx + 2.8, 0.7 + bob, sh.z + 0.8, [186, 56, 52], TEXTURES.solid);
            box(sx - 1.8, 0.7 + bob, sh.z - 0.55, sx - 0.2, 1.25 + bob, sh.z + 0.55, [242, 186, 62], TEXTURES.solid);
            box(sx + 0.6, 0.7 + bob, sh.z - 0.55, sx + 2.0, 1.5 + bob, sh.z + 0.55, [242, 244, 248], TEXTURES.solid);
            box(sx + 2.8, 0.02, sh.z - 0.3, sx + 3.7, 0.06, sh.z + 0.3, wakeCol, TEXTURES.solid);
          } else {
            box(sx - 1.4, 0.05 + bob, sh.z - 0.45, sx + 1.4, 0.42 + bob, sh.z + 0.45, [244, 246, 250], TEXTURES.solid);
            box(sx - 0.08, 0.42 + bob, sh.z - 0.06, sx + 0.08, 2.45 + bob, sh.z + 0.06, pal.woodDark, TEXTURES.wood);
            box(sx - 0.9, 0.72 + bob, sh.z - 0.04, sx + 0.85, 2.25 + bob, sh.z + 0.04, [252, 250, 242], TEXTURES.solid);
          }
        }

        // Redesigned Yellow Engine + Dynamic Coupled Passenger Bogies (6 seats per bogie)
        const trainX = this._getTrainX(t);
        const { bogieCount } = this._getTrainBogieInfo();
        const z0 = -23.66;
        const z1 = -22.34;
        const yellowMain = [236, 198, 72];
        const yellowShade = [194, 152, 46];
        const trimDark = [78, 82, 62];
        const seatCol = [46, 134, 88];
        const floorCol = [146, 104, 68];

        // 1. Lead Yellow Engine (matching reference image)
        if (trainX > -46 && trainX < 46) {
          const ex0 = trainX - 3.6;
          const ex1 = trainX + 3.6;
          box(ex0 + 0.6, 0.04, -23.48, ex0 + 2.0, 0.32, -22.52, [34, 38, 44], TEXTURES.solid);
          box(ex1 - 2.0, 0.04, -23.48, ex1 - 0.6, 0.32, -22.52, [34, 38, 44], TEXTURES.solid);
          box(ex0, 0.32, z0, ex1, 0.42, z1, floorCol, TEXTURES.wood);
          box(ex0, 0.32, z1 - 0.06, ex1, 1.02, z1, yellowMain, TEXTURES.solid);
          box(ex0, 0.32, z0, ex1, 1.02, z0 + 0.06, yellowMain, TEXTURES.solid);
          box(ex0, 0.32, z0, ex0 + 0.16, 1.76, z1, yellowMain, TEXTURES.solid);
          box(ex1 - 0.16, 0.32, z0, ex1, 1.76, z1, yellowMain, TEXTURES.solid);
          for (let px = ex0 + 0.16; px <= ex1 - 0.24; px += 1.1) {
            box(px, 1.02, z1 - 0.06, px + 0.22, 1.72, z1, yellowMain, TEXTURES.solid);
            box(px, 1.02, z0, px + 0.22, 1.72, z0 + 0.06, yellowMain, TEXTURES.solid);
          }
          box(ex0, 1.7, z1 - 0.06, ex1, 1.82, z1, yellowShade, TEXTURES.solid);
          box(ex0, 1.7, z0, ex1, 1.82, z0 + 0.06, yellowShade, TEXTURES.solid);
          box(ex0 + 0.05, 1.82, z0 + 0.02, ex1 - 0.05, 2.0, z1 - 0.02, [146, 154, 162], TEXTURES.solid);
          box(ex0 + 2.2, 2.0, -23.25, ex0 + 3.9, 2.22, -22.75, trimDark, TEXTURES.solid);
          // Front headlights & red destination board
          box(ex1 - 0.02, 0.62, -23.35, ex1 + 0.08, 0.82, -23.15, [255, 242, 168], TEXTURES.solid);
          box(ex1 - 0.02, 0.62, -22.85, ex1 + 0.08, 0.82, -22.65, [255, 242, 168], TEXTURES.solid);
          box(ex1 - 0.02, 1.46, -23.22, ex1 + 0.06, 1.62, -22.78, [214, 62, 52], TEXTURES.solid);
        }

        // 2. Coupled Passenger Bogies (1 bogie per 6 users, spacious transparent interiors)
        for (let b = 1; b <= bogieCount; b++) {
          const bx = trainX - b * 8.1;
          if (bx < -46 || bx > 46) continue;
          const bx0 = bx - 3.8;
          const bx1 = bx + 3.8;
          // Dark gangway coupler to car ahead
          box(bx1, 0.45, -23.25, bx1 + 0.5, 1.65, -22.75, [48, 52, 58], TEXTURES.solid);
          // Bogie wheels & spacious wooden floor
          box(bx0 + 0.6, 0.04, -23.48, bx0 + 2.0, 0.32, -22.52, [34, 38, 44], TEXTURES.solid);
          box(bx1 - 2.0, 0.04, -23.48, bx1 - 0.6, 0.32, -22.52, [34, 38, 44], TEXTURES.solid);
          box(bx0, 0.32, z0, bx1, 0.42, z1, floorCol, TEXTURES.wood);
          // 6 Plush Seats (3 per side)
          for (let s = 0; s < 3; s++) {
            const sx0 = bx0 + 0.7 + s * 2.25;
            box(sx0, 0.42, z0 + 0.08, sx0 + 1.5, 0.86, z0 + 0.42, seatCol, TEXTURES.solid);
            box(sx0, 0.42, z1 - 0.42, sx0 + 1.5, 0.86, z1 - 0.08, seatCol, TEXTURES.solid);
          }
          // Lower yellow skirts & transparent window pillars
          box(bx0, 0.32, z1 - 0.06, bx1, 0.98, z1, yellowMain, TEXTURES.solid);
          box(bx0, 0.32, z0, bx1, 0.98, z0 + 0.06, yellowMain, TEXTURES.solid);
          box(bx0, 0.32, z0, bx0 + 0.14, 1.76, z1, yellowMain, TEXTURES.solid);
          box(bx1 - 0.14, 0.32, z0, bx1, 1.76, z1, yellowMain, TEXTURES.solid);
          for (let px = bx0 + 0.14; px <= bx1 - 0.24; px += 1.08) {
            box(px, 0.98, z1 - 0.06, px + 0.2, 1.72, z1, [246, 238, 206], TEXTURES.solid);
            box(px, 0.98, z0, px + 0.2, 1.72, z0 + 0.06, [246, 238, 206], TEXTURES.solid);
          }
          box(bx0, 1.7, z1 - 0.06, bx1, 1.8, z1, yellowShade, TEXTURES.solid);
          box(bx0, 1.7, z0, bx1, 1.8, z0 + 0.06, yellowShade, TEXTURES.solid);
          box(bx0 + 0.05, 1.8, z0 + 0.02, bx1 - 0.05, 1.96, z1 - 0.02, [152, 160, 168], TEXTURES.solid);
          // Seated passengers inside transparent bogie
          for (const px of [bx0 + 1.4, bx0 + 3.65, bx0 + 5.9]) {
            box(px - 0.16, 0.86, -23.48, px + 0.16, 1.26, -23.24, [72, 108, 148], TEXTURES.solid);
            box(px - 0.13, 1.26, -23.46, px + 0.13, 1.5, -23.26, [242, 200, 164], TEXTURES.solid);
          }
        }

        const crossActive = Math.abs(trainX) < 11.0;
        const blink = crossActive && Math.sin(t * 8) > 0;
        box(-2.25, 0, -21.7, -2.13, 2.35, -21.58, [222, 184, 48], TEXTURES.solid);
        box(-2.55, 1.9, -21.68, -1.83, 2.12, -21.6, [232, 194, 52], TEXTURES.solid);
        box(-2.38, 1.55, -21.68, -2.0, 1.78, -21.58, blink ? [255, 62, 56] : [118, 34, 34], TEXTURES.solid);
        const gateArmY = crossActive ? 0.92 : 1.65;
        box(-2.13, 0.84, -21.67, -0.55, gateArmY, -21.61, [236, 196, 48], TEXTURES.solid);

        box(2.25, 0, -21.7, 2.35, 2.85, -21.6, [176, 184, 194], TEXTURES.solid);
        box(2.14, 1.78, -21.73, 2.46, 2.46, -21.55, [52, 58, 66], TEXTURES.solid);
        box(2.22, 2.18, -21.75, 2.38, 2.36, -21.53, [242, 64, 58], TEXTURES.solid);
        box(2.22, 1.88, -21.75, 2.38, 2.06, -21.53, [56, 214, 112], TEXTURES.solid);
        box(3.65, 0, -24.75, 3.72, 2.1, -24.68, [178, 186, 196], TEXTURES.solid);
        box(3.35, 1.66, -24.78, 4.02, 2.16, -24.66, [240, 244, 248], TEXTURES.solid);
      }
    }

    _computeRelativeView(wx, wz, facingYaw) {
      const toCamX = this.cam.x - wx;
      const toCamZ = this.cam.z - wz;
      const fwdX = -Math.sin(facingYaw);
      const fwdZ = -Math.cos(facingYaw);
      const rightX = Math.cos(facingYaw);
      const rightZ = -Math.sin(facingYaw);
      const frontness = toCamX * fwdX + toCamZ * fwdZ;
      const rightness = toCamX * rightX + toCamZ * rightZ;
      const rel = Math.atan2(rightness, frontness);
      const sector = Math.round(rel / (Math.PI / 4));
      if (sector === 0) return { pose: 'front', flipX: false };
      if (sector === 1) return { pose: 'front34', flipX: false };
      if (sector === 2) return { pose: 'side', flipX: false };
      if (sector === 3) return { pose: 'back34', flipX: false };
      if (sector === -1) return { pose: 'front34', flipX: true };
      if (sector === -2) return { pose: 'side', flipX: true };
      if (sector === -3) return { pose: 'back34', flipX: true };
      return { pose: 'back', flipX: false };
    }

    _drawGridSprite(wx, wyBottom, wz, worldW, worldH, gw, gh, grid, flipX, camRot, horizonY) {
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
        const gy = Math.min(gh - 1, Math.floor(((py - sy0) / pixH) * gh));
        const rowSrc = gy * gw;
        const rowOff = py * W;
        for (let px = xMin; px <= xMax; px++) {
          const idx = rowOff + px;
          if (c.z >= this.zBuf[idx]) continue;
          let gx = Math.min(gw - 1, Math.floor(((px - sx0) / pixW) * gw));
          if (flipX) gx = gw - 1 - gx;
          let rgb = grid[rowSrc + gx];
          if (!rgb) continue;
          if (fog > 0) rgb = lerpRgb(rgb, fogCol, fog);
          this.zBuf[idx] = c.z;
          this.buf32[idx] = packRgb(rgb[0], rgb[1], rgb[2]);
        }
      }
    }

    _buildAvatarGrid(prof, pose, walking, walkPhase, sitting, pal, opts = {}) {
      const GW = 21;
      const GH = 27;
      const grid = new Array(GW * GH).fill(null);
      const emote = opts.emote || null;
      const hasCup = Boolean(opts.hasCup || emote === 'tea');
      const t = Number.isFinite(opts.t) ? opts.t : 0;
      const isWave = emote === 'wave';
      const isCalm = emote === 'calm';
      const waveOsc = isWave ? Math.round(Math.sin(t * 9)) : 0;
      const sipOff = emote === 'tea' && Math.sin(t * 3.5) > 0.35 ? -1 : 0;

      const px = (x, y, rgb) => {
        const ix = Math.round(x);
        const iy = Math.round(y);
        if (ix >= 0 && ix < GW && iy >= 0 && iy < GH) {
          grid[iy * GW + ix] = rgb;
        }
      };
      const rect = (x, y, w, h, rgb) => {
        for (let yy = y; yy < y + h; yy++) {
          for (let xx = x; xx < x + w; xx++) {
            px(xx, yy, rgb);
          }
        }
      };

      const isGhibli = this.artStyle === 'ghibi';
      const skin = isGhibli ? [246, 204, 166] : [238, 192, 152];
      const skinShade = isGhibli ? [220, 172, 134] : [212, 160, 122];
      const blush = isGhibli ? [242, 148, 142] : [234, 146, 138];
      const eyeCol = [28, 22, 22];
      const collarCol = [246, 240, 228];
      const hair = hexToRgb(prof.hairColor || '#241c1a');
      const hairHi = lerpRgb(hair, [255, 248, 228], isGhibli ? 0.28 : 0.18);
      const hairShade = isGhibli ? lerpRgb(shadeRgb(hair, 0.78), [92, 118, 168], 0.18) : shadeRgb(hair, 0.72);
      const jacket = hexToRgb(prof.outfitColor || '#d6604e');
      const jacketHi = lerpRgb(jacket, [255, 250, 232], isGhibli ? 0.26 : 0.16);
      const jacketShade = isGhibli ? lerpRgb(shadeRgb(jacket, 0.8), [104, 136, 192], 0.18) : shadeRgb(jacket, 0.74);
      const pants = [48, 56, 72];
      const pantsShade = [34, 40, 52];
      const shoes = [28, 24, 26];
      const groundShadow = pal ? pal.grassDark : [82, 130, 58];

      const gender = prof.gender || 'neutral';
      let hat = prof.hat || 'auto';
      if (hat === 'auto') {
        if (this.twoD.targetSeason === 'winter') hat = 'beanie';
        else if (this.twoD.targetSeason === 'summer') hat = 'straw';
        else hat = 'none';
      }

      const swing = walking ? Math.sin(walkPhase || 0) : 0;
      const stepArm = walking ? Math.round(swing * 1.3) : 0;
      const legStride = walking ? Math.round(swing * 2.1) : 0;
      const bobY = walking && Math.abs(Math.cos(walkPhase || 0)) > 0.72 ? -1 : 0;
      const yShift = sitting ? 2 : bobY;

      // Ground shadow (soft pixel oval under feet when standing)
      if (!sitting) {
        rect(7, 26, 7, 1, groundShadow);
      }

      // 1. Legs & Shoes
      const legBaseY = 20 + yShift;
      if (sitting) {
        rect(8, legBaseY, 5, 2, pants);
        rect(8, legBaseY + 2, 2, 2, pantsShade);
        rect(11, legBaseY + 2, 2, 2, pants);
        rect(8, legBaseY + 4, 2, 1, shoes);
        rect(11, legBaseY + 4, 2, 1, shoes);
      } else if (pose === 'side') {
        const backX = 9 - legStride;
        const frontX = 9 + legStride;
        rect(backX, legBaseY, 2, 4, pantsShade);
        rect(backX, legBaseY + 4, 3, 2, shoes);
        rect(frontX, legBaseY, 2, 4, pants);
        rect(frontX, legBaseY + 4, 3, 2, shoes);
      } else {
        const leftLift = legStride > 0 ? 1 : 0;
        const rightLift = legStride < 0 ? 1 : 0;
        rect(8, legBaseY, 2, 4 - leftLift, pants);
        px(9, legBaseY + 1, pantsShade);
        rect(8, legBaseY + 4 - leftLift, 2, 2, shoes);

        rect(11, legBaseY, 2, 4 - rightLift, pants);
        px(11, legBaseY + 1, pantsShade);
        rect(11, legBaseY + 4 - rightLift, 2, 2, shoes);
      }

      // 2. Torso, Outfit Silhouette & Arms
      const topY = 13 + yShift;
      const cupCol = [244, 236, 218];
      const teaCol = [164, 98, 56];
      const steamCol = [240, 248, 255];

      if (pose === 'side') {
        // Far arm peeking slightly behind torso when swinging forward/back
        if (Math.abs(stepArm) > 0 && !isWave && !hasCup) {
          rect(10 - stepArm, topY + 2, 2, 4, jacketShade);
        }
        // Profile torso
        rect(8, topY + 1, 5, 6, jacket);
        rect(8, topY + 6, 5, 1, jacketShade);
        if (gender === 'feminine') {
          rect(7, topY + 5, 7, 3, jacketShade);
          rect(8, topY + 5, 5, 2, jacket);
        }
        rect(9, topY, 3, 1, collarCol);
        if (isWave) {
          // Raised waving arm
          rect(11, topY - 1, 2, 3, jacketHi);
          rect(12 + waveOsc, topY - 3, 2, 2, skin);
        } else if (hasCup) {
          // Extended arm holding steaming tea cup
          rect(11, topY + 3 + sipOff, 2, 2, jacketHi);
          rect(13, topY + 2 + sipOff, 3, 2, cupCol);
          px(14, topY + 2 + sipOff, teaCol);
          const steamH = Math.round((t * 4) % 3);
          px(14 + (steamH & 1), topY + sipOff - steamH, steamCol);
        } else if (isCalm) {
          rect(10, topY + 2, 2, 3, jacketHi);
          rect(11, topY + 4, 2, 1, skin);
        } else {
          // Near swinging arm
          const armX = 9 + stepArm;
          rect(armX, topY + 2, 2, 4, jacketHi);
          rect(armX, topY + 6, 2, 1, skin);
        }
      } else {
        // Collar / neck
        rect(9, topY, 3, 1, skinShade);
        if (pose === 'front' || pose === 'front34') {
          px(9, topY, collarCol);
          px(11, topY, collarCol);
        }

        // Core torso
        if (gender === 'masculine') {
          rect(7, topY + 1, 7, 6, jacket);
          rect(7, topY + 6, 7, 1, jacketShade);
        } else if (gender === 'feminine') {
          rect(7, topY + 1, 7, 4, jacket);
          rect(6, topY + 5, 9, 3, jacketShade);
          rect(7, topY + 5, 7, 2, jacket);
        } else {
          rect(7, topY + 1, 7, 6, jacket);
          rect(7, topY + 6, 7, 1, jacketShade);
        }

        // Torso subtle center/shoulder shading per pose
        if (pose === 'front') {
          rect(10, topY + 1, 1, 5, jacketShade);
          rect(8, topY + 1, 5, 1, jacketHi);
        } else if (pose === 'back') {
          rect(8, topY + 1, 5, 2, jacketHi);
          px(10, topY + 3, jacketShade);
          px(10, topY + 4, jacketShade);
        } else if (pose === 'front34') {
          rect(11, topY + 1, 1, 5, jacketShade);
          rect(7, topY + 1, 3, 5, jacketHi);
        } else if (pose === 'back34') {
          rect(7, topY + 1, 4, 2, jacketHi);
          rect(11, topY + 1, 2, 5, jacketShade);
        }

        // Left arm
        const offL = isCalm ? 0 : stepArm;
        if (isCalm) {
          rect(5, topY + 1, 2, 3, jacket);
          rect(6, topY + 4, 2, 1, skin);
        } else {
          rect(5, topY + 1 + offL, 2, 4, jacket);
          px(6, topY + 2 + offL, jacketShade);
          px(6, topY + 3 + offL, jacketShade);
          rect(5, topY + 5 + offL, 2, 1, skin);
        }

        // Right arm (shows Wave, Tea Cup, Calm, or walk swing)
        const offR = isCalm ? 0 : -stepArm;
        if (isWave) {
          rect(14, topY - 2, 2, 3, jacketShade);
          px(15, topY - 1, jacketHi);
          rect(15 + waveOsc, topY - 4, 2, 2, skin);
        } else if (hasCup) {
          rect(14, topY + 1 + sipOff, 2, 3, jacketShade);
          rect(15, topY + 2 + sipOff, 3, 2, cupCol);
          px(16, topY + 2 + sipOff, teaCol);
          const steamH = Math.round((t * 4) % 3);
          px(16 + (steamH & 1), topY + sipOff - steamH, steamCol);
        } else if (isCalm) {
          rect(14, topY + 1, 2, 3, jacketShade);
          rect(13, topY + 4, 2, 1, skin);
        } else {
          rect(14, topY + 1 + offR, 2, 4, jacketShade);
          px(15, topY + 2 + offR, jacket);
          rect(14, topY + 5 + offR, 2, 1, skin);
        }
      }

      // 3. Rounded Head, Hair & Pose-Accurate Face (NEVER eyes on back!)
      const headY = 5 + yShift;
      // Rounded 7x8 base silhouette
      rect(8, headY, 5, 1, hairHi);
      rect(7, headY + 1, 7, 6, skin);
      rect(8, headY + 7, 5, 1, skinShade);

      if (pose === 'front') {
        rect(7, headY + 1, 7, 2, hair);
        px(10, headY + 2, skin); // subtle bangs part
        px(7, headY + 3, hair);
        px(13, headY + 3, hair);
        // Eyes (calm closes peacefully to 1px, normal is 2px; Ghibli adds anime eye shine)
        rect(9, isCalm ? headY + 5 : headY + 4, 1, isCalm ? 1 : 2, eyeCol);
        rect(11, isCalm ? headY + 5 : headY + 4, 1, isCalm ? 1 : 2, eyeCol);
        if (isGhibli && !isCalm) {
          px(9, headY + 4, [255, 255, 255]);
          px(11, headY + 4, [255, 255, 255]);
        }
        px(8, headY + 6, blush);
        px(12, headY + 6, blush);
        if (gender === 'feminine') {
          rect(6, headY + 3, 1, 8, hair);
          rect(14, headY + 3, 1, 8, hair);
        } else if (gender === 'neutral') {
          rect(6, headY + 3, 1, 5, hair);
          rect(14, headY + 3, 1, 5, hair);
        }
      } else if (pose === 'front34') {
        // Turned 45° RIGHT on screen: left/back side has hair, eyes shifted right
        rect(7, headY + 1, 7, 2, hair);
        rect(7, headY + 3, 2, 4, hair);
        px(8, headY + 7, hair);
        px(11, headY + 2, skin);
        rect(9, isCalm ? headY + 5 : headY + 4, 1, isCalm ? 1 : 2, eyeCol);
        rect(12, isCalm ? headY + 5 : headY + 4, 1, isCalm ? 1 : 2, eyeCol);
        px(8, headY + 6, blush);
        px(13, headY + 6, blush);
        if (gender === 'feminine') {
          rect(6, headY + 3, 2, 8, hair);
          rect(14, headY + 4, 1, 6, hair);
        } else if (gender === 'neutral') {
          rect(6, headY + 3, 1, 5, hair);
        }
      } else if (pose === 'side') {
        // Pure RIGHT profile: back half is hair, front half is face, 1 eye, tiny nose
        rect(7, headY + 1, 7, 2, hair);
        rect(7, headY + 3, 3, 4, hair);
        rect(8, headY + 7, 2, 1, hairShade);
        px(14, headY + 5, skin); // gentle nose tip
        rect(12, isCalm ? headY + 5 : headY + 4, 1, isCalm ? 1 : 2, eyeCol); // 1 side eye
        px(11, headY + 6, blush);
        if (gender === 'feminine') {
          rect(6, headY + 3, 2, 9, hair);
          rect(8, headY + 7, 1, 5, hairShade);
        } else if (gender === 'neutral') {
          rect(6, headY + 3, 2, 5, hair);
        }
      } else if (pose === 'back34') {
        // Turned 135° away RIGHT: almost all hair, tiny ear sliver on far edge, ZERO eyes!
        rect(7, headY + 1, 7, 6, hair);
        rect(8, headY + 7, 4, 1, hairShade);
        rect(8, headY + 2, 4, 1, hairHi);
        px(13, headY + 4, skinShade);
        px(13, headY + 5, skin);
        if (gender === 'feminine') {
          rect(7, headY + 7, 5, 5, hair);
        } else if (gender === 'neutral') {
          rect(7, headY + 7, 4, 2, hairShade);
        }
      } else {
        // Straight BACK view: 100% hair on back of head + tiny ears, ZERO eyes!
        rect(7, headY + 1, 7, 6, hair);
        rect(8, headY + 7, 5, 1, hairShade);
        rect(8, headY + 2, 5, 1, hairHi);
        px(6, headY + 4, skinShade);
        px(14, headY + 4, skinShade);
        if (gender === 'feminine') {
          rect(7, headY + 7, 7, 5, hair);
          rect(8, headY + 10, 5, 2, hairShade);
        } else if (gender === 'neutral') {
          rect(7, headY + 7, 7, 2, hairShade);
        }
      }

      // 4. Hats & Accessories shaped cleanly for all directions
      if (hat === 'straw') {
        const straw = [234, 204, 130];
        const strawHi = [246, 224, 162];
        const strawDark = [194, 160, 92];
        const ribbon = [196, 72, 62];
        rect(8, headY - 2, 5, 1, strawHi);
        rect(8, headY - 1, 5, 1, straw);
        rect(8, headY, 5, 1, ribbon);
        rect(5, headY + 1, 11, 1, straw);
        px(5, headY + 1, strawDark);
        px(15, headY + 1, strawDark);
        rect(8, headY + 1, 5, 1, strawHi);
      } else if (hat === 'beanie') {
        const beanie = lerpRgb(jacket, [240, 244, 250], 0.35);
        const beanieDark = shadeRgb(beanie, 0.78);
        const pom = [246, 248, 252];
        px(10, headY - 3, pom);
        rect(9, headY - 2, 3, 1, pom);
        rect(8, headY - 1, 5, 1, beanie);
        rect(7, headY, 7, 1, beanie);
        rect(7, headY + 1, 7, 1, beanieDark);
      } else if (hat === 'cap') {
        const capCol = lerpRgb(jacket, [255, 255, 255], 0.25);
        const capDark = shadeRgb(capCol, 0.75);
        rect(8, headY - 1, 5, 1, capCol);
        rect(7, headY, 7, 2, capCol);
        if (pose === 'front') {
          rect(8, headY + 1, 5, 1, capDark);
          rect(8, headY + 2, 5, 1, capDark);
        } else if (pose === 'front34') {
          rect(9, headY + 1, 6, 1, capDark);
        } else if (pose === 'side') {
          rect(10, headY + 1, 6, 1, capDark);
        } else if (pose === 'back') {
          rect(9, headY + 1, 3, 1, capDark);
        }
      } else if (hat === 'ribbon') {
        const bow = [238, 96, 128];
        const bowDark = [194, 58, 92];
        if (pose === 'side') {
          rect(7, headY, 2, 2, bow);
          px(6, headY + 1, bowDark);
        } else {
          rect(12, headY, 2, 2, bow);
          px(14, headY + 1, bowDark);
        }
      }

      // 5. Soft golden-mint Calm aura sparkles around character
      if (isCalm) {
        const sparkGold = [255, 224, 118];
        const sparkMint = [178, 245, 210];
        const floatY = Math.round(Math.sin(t * 3.5));
        px(3, headY + 3 + floatY, sparkGold);
        px(17, headY + 2 - floatY, sparkMint);
        px(4, topY + 2 - floatY, sparkMint);
        px(16, topY + 3 + floatY, sparkGold);
        if (Math.sin(t * 5) > 0) {
          px(10, Math.max(0, headY - 4), sparkGold);
        }
      }

      return { GW, GH, grid };
    }

    _drawPlayerAvatarBillboard(wx, wy, wz, prof, facingYaw, walking, walkPhase, sitting, pal, camRot, horizonY, opts = {}) {
      const { pose, flipX } = this._computeRelativeView(wx, wz, facingYaw);
      const { GW, GH, grid } = this._buildAvatarGrid(prof, pose, walking, walkPhase, sitting, pal, opts);
      // 21x27 square pixels -> worldW = 1.08, worldH = 1.39 matches 21/27 aspect ratio
      this._drawGridSprite(wx, wy, wz, 1.08, 1.39, GW, GH, grid, flipX, camRot, horizonY);
    }

    _drawPixelArtDioramaSprites(pal, t, camRot, horizonY) {
      const windPhase = t * pal.windSpeed;

      // 1. Rounded Pixel Trees (Sakura, White Blossom, Pine & Seasonal Meadow)
      for (const tr of this.trees) {
        if (tr.x > 22.5) continue;
        if (Math.hypot(tr.x - this.cam.x, tr.z - this.cam.z) > 28) continue;
        this._drawBillboardSprite(tr.x, 0, tr.z, tr.r * 2.2, tr.h, (u, v) => {
          if (v > 0.56) {
            if (Math.abs(u - 0.5) < 0.09) {
              if (this.twoD.targetSeason === 'summer' && pal.nightFactor < 0.5 && v > 0.68 && v < 0.74 && Math.abs(u - 0.52) < 0.04) {
                return [74, 46, 28]; // resting cicada/beetle on trunk
              }
              return u < 0.48 ? pal.woodHi : pal.woodDark;
            }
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
          if (tr.kind === 'sakura' || (tr.kind !== 'blossom' && tr.kind !== 'pine' && this.twoD.targetSeason === 'spring')) {
            return shade > 0.35 ? [255, 224, 236] : (shade > -0.1 ? [248, 174, 204] : [206, 122, 160]);
          }
          if (tr.kind === 'blossom') {
            return shade > 0.35 ? [255, 254, 248] : (shade > -0.1 ? [238, 240, 234] : [196, 206, 202]);
          }
          if (tr.kind === 'pine') {
            return shade > 0.32 ? [68, 134, 96] : (shade > -0.12 ? [44, 102, 74] : [28, 72, 54]);
          }
          if (pal.snowCover > 0.4) return shade > 0.2 ? [242, 248, 255] : (shade > -0.2 ? [196, 218, 236] : pal.leafDark);
          if (this.artStyle === 'ghibi') {
            const gNorm = Math.max(0, Math.min(1, (shade + 0.5) / 1.3));
            const baseG = lerpRgb(pal.leafDark, pal.leafHi, gNorm);
            return shade > 0.45 ? lerpRgb(baseG, [218, 244, 124], (shade - 0.45) * 0.7) : baseG;
          }
          return shade > 0.32 ? pal.leafHi : (shade > -0.12 ? pal.leafMid : pal.leafDark);
        }, camRot, horizonY);
      }

      // 2. Swaying Grass Tufts & Wildflowers
      for (const tf of this.tufts) {
        if (tf.x > 20.5) continue;
        const dCam = Math.hypot(tf.x - this.cam.x, tf.z - this.cam.z);
          if (dCam > 13.5) continue;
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

      // 3. Rounded Potted Shrubs & Blue Hydrangeas (Ajisai)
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

      if (this.hydrangeas) {
        for (const hy of this.hydrangeas) {
          if (Math.hypot(hy.x - this.cam.x, hy.z - this.cam.z) > 24) continue;
          this._drawBillboardSprite(hy.x, 0, hy.z, hy.r * 1.4, hy.r, (u, v) => {
            const d = Math.hypot(u - 0.5, (v - 0.55) * 1.15);
            if (d > 0.46) return null;
            const cluster = Math.sin(u * 26) * Math.cos(v * 24);
            if (v < 0.74 && cluster > 0.15) {
              if (hy.color === 'violet') return cluster > 0.55 ? [184, 168, 246] : [132, 114, 218];
              return cluster > 0.55 ? [156, 206, 250] : [96, 152, 232];
            }
            return d > 0.36 ? pal.leafDark : pal.leafMid;
          }, camRot, horizonY);
        }
      }

      // 3b. Animated 3D Insects (Butterflies, Dragonflies & Night Fireflies)
      if (pal.nightFactor < 0.55 && this.twoD.targetSeason !== 'winter') {
        for (const bf of this.butterflies3D) {
          const bx = bf.cx + Math.sin(t * bf.speed + bf.phase) * bf.rad;
          const bz = bf.cz + Math.cos(t * bf.speed * 0.85 + bf.phase) * bf.rad;
          if (Math.hypot(bx - this.cam.x, bz - this.cam.z) > 18) continue;
          const by = bf.cy + Math.sin(t * 3.4 + bf.phase) * 0.16;
          const wingOpen = Math.sin(t * 15 + bf.phase) > 0;
          this._drawBillboardSprite(bx, by, bz, 0.28, 0.22, (u, v) => {
            if (Math.abs(u - 0.5) < 0.08 && v > 0.3 && v < 0.78) return [52, 38, 30];
            if (wingOpen) {
              if ((u > 0.14 && u < 0.44 || u > 0.56 && u < 0.86) && v > 0.22 && v < 0.72) return bf.color;
            } else {
              if (Math.abs(u - 0.5) < 0.18 && v > 0.14 && v < 0.55) return bf.color;
            }
            return null;
          }, camRot, horizonY);
        }
        for (const df of this.dragonflies3D) {
          const dx = df.cx + Math.sin(t * df.speed + df.phase) * df.rad;
          const dz = df.cz + Math.cos(t * df.speed * 0.65 + df.phase) * (df.rad * 0.7);
          if (Math.hypot(dx - this.cam.x, dz - this.cam.z) > 20) continue;
          const dy = df.cy + Math.sin(t * 4.2 + df.phase) * 0.12;
          this._drawBillboardSprite(dx, dy, dz, 0.34, 0.18, (u, v) => {
            if (v > 0.42 && v < 0.58 && u > 0.15 && u < 0.85) return df.color;
            if (Math.sin(t * 28 + df.phase) > -0.2 && u > 0.32 && u < 0.68 && (v < 0.38 || v > 0.62)) return [224, 246, 255];
            return null;
          }, camRot, horizonY);
        }
      }
      if (pal.nightFactor > 0.35) {
        for (const ff of this.fireflies3D) {
          if (Math.sin(t * ff.freq + ff.phase) <= 0.15) continue;
          const fx = ff.cx + Math.sin(t * 0.7 + ff.phase) * 0.75;
          const fz = ff.cz + Math.cos(t * 0.6 + ff.phase) * 0.75;
          if (Math.hypot(fx - this.cam.x, fz - this.cam.z) > 20) continue;
          const fy = ff.cy + Math.sin(t * 1.6 + ff.phase) * 0.22;
          this._drawBillboardSprite(fx, fy, fz, 0.14, 0.14, (u, v) => {
            const d = Math.hypot(u - 0.5, v - 0.5);
            return d < 0.45 ? (d < 0.24 ? [252, 255, 196] : [215, 252, 118]) : null;
          }, camRot, horizonY);
        }
      }

      // 3c. Swimming & Jumping Fish in Harbor, Sea & Forest Stream
      for (const fs of this.fish) {
        const fx = fs.cx + Math.sin(t * fs.speed + fs.phase) * 2.2;
        const fz = fs.cz + Math.cos(t * fs.speed * 0.7 + fs.phase) * 0.8;
        if (Math.hypot(fx - this.cam.x, fz - this.cam.z) > 26) continue;
        const cycle = (t * 0.65 + fs.phase) % 4.5;
        const jumping = fs.jumper && cycle < 1.1;
        const fy = jumping ? Math.sin((cycle / 1.1) * Math.PI) * 1.15 : 0.02;
        this._drawBillboardSprite(fx, fy, fz, 0.42, 0.26, (u, v) => {
          if (jumping) {
            if (Math.hypot((u - 0.5) * 1.1, (v - 0.45) * 1.5) < 0.34) return fs.color;
            if (v > 0.78 && Math.abs(u - 0.5) < 0.4) return [236, 248, 255]; // splash
            return null;
          }
          if (Math.abs(v - 0.6) < 0.18 && u > 0.22 && u < 0.78) return fs.color;
          if (Math.abs(v - 0.85) < 0.1 && Math.abs(u - 0.5) < 0.45) return [224, 246, 255]; // water ripple
          return null;
        }, camRot, horizonY);
      }

      // 4. Shop Owner behind counter (Yatai Meadow)
      {
      const cookingShift = this.isCooking ? Math.sin(t * 9) * 0.06 : 0;
      const ownerBob = Math.sin(t * (this.isCooking ? 7 : 2.5)) * 0.025;
      const ownerView = this._computeRelativeView(0.25 + cookingShift, -0.05, Math.PI);
      const ownerShowEyes = ownerView.pose === 'front' || ownerView.pose === 'front34' || ownerView.pose === 'side';
      this._drawBillboardSprite(0.25 + cookingShift, 1.08 + ownerBob, -0.05, 0.58, 0.88, (u, v) => {
        if (v < 0.35) {
          if (u < 0.28 || u > 0.72) return null;
          if (v < 0.1) return [36, 28, 26];
          if (v < 0.17) return [245, 242, 232];
          if (!ownerShowEyes) return v < 0.26 ? [36, 28, 26] : [238, 192, 152];
          if (Math.abs(v - 0.25) < 0.03 && (Math.abs(u - 0.42) < 0.05 || Math.abs(u - 0.58) < 0.05)) return [30, 24, 22];
          return [238, 192, 152];
        }
        if (u < 0.18 || u > 0.82) return null;
        if (ownerShowEyes && u > 0.3 && u < 0.7 && v > 0.48) return [232, 224, 202];
        return [48, 74, 102];
      }, camRot, horizonY);

      // 5. Calico Cat
      const catView = this._computeRelativeView(1.85, 1.05, Math.PI);
      const catShowEyes = catView.pose === 'front' || catView.pose === 'front34' || catView.pose === 'side';
      this._drawBillboardSprite(1.85, 0, 1.05, 0.4, 0.4, (u, v) => {
        if (v < 0.22) {
          if ((u > 0.22 && u < 0.36) || (u > 0.64 && u < 0.78)) return u < 0.5 ? [214, 132, 62] : [54, 42, 36];
          return null;
        }
        if (u < 0.22 || u > 0.78) return null;
        if (catShowEyes && v < 0.48 && (Math.abs(u - 0.38) < 0.06 || Math.abs(u - 0.62) < 0.06)) return [42, 34, 30];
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
      }

      // 7. Your Own Full-Body Customized Avatar (shown in 3D Full-Body mode!)
      if (this.perspective === 'third' && !(this.trainRide && this.trainRide.active)) {
        const walking = this.inputMove.fwd !== 0 || this.inputMove.strafe !== 0 || Boolean(this.walkTarget);
        const me = this.twoD.player;
        this._drawPlayerAvatarBillboard(
          this.avatar.x,
          this.avatar.y + (this.avatar.sitting ? 0.34 : 0),
          this.avatar.z,
          me.profile,
          this.avatar.bodyYaw,
          walking,
          this.avatar.bobPhase,
          this.avatar.sitting,
          pal,
          camRot,
          horizonY,
          { emote: me.emote, hasCup: me.hasCup, t }
        );
        if (this.avatar.swimming) {
          this._drawBillboardSprite(this.avatar.x, 0.02, this.avatar.z, 1.35, 0.28, (u, v) => {
            const ring = Math.hypot((u - 0.5) * 1.2, (v - 0.5) * 2.2);
            return (ring > 0.35 && ring < 0.52) ? [232, 248, 255] : null;
          }, camRot, horizonY);
        }
      }

      // 8. Connected Remote Online Players
      for (const peer of this.twoD.remotePeersMap.values()) {
        const wx = (peer.x - 220) * 0.05;
        const wz = (peer.y - 198) * 0.25 + 1.2;
        const wy = peer.sitting ? 0.34 : 0;
        const peerYaw = Number.isFinite(peer.yaw) ? peer.yaw : (peer.dir === -1 ? Math.PI * 0.5 : -Math.PI * 0.5);
        this._drawPlayerAvatarBillboard(
          wx, wy, wz,
          peer.profile || {},
          peerYaw,
          peer.walking,
          peer.walkPhase,
          peer.sitting,
          pal,
          camRot,
          horizonY,
          { emote: peer.emote, hasCup: peer.emote === 'tea', t }
        );
      }

      // 9. Neighborhood & Shop NPCs (streamed per chunk)
      for (const npc of this.npcs) {
        if (!this._isNpcActive(npc)) continue;
        const st = this._getNpcState(npc, t);
        if (Math.hypot(st.x - this.cam.x, st.z - this.cam.z) > 26) continue;
        const emoteNow = npc.talkUntil && t < npc.talkUntil ? 'wave' : npc.emote;
        this._drawPlayerAvatarBillboard(
          st.x,
          npc.sitting ? 0.34 : 0,
          st.z,
          npc.profile,
          st.yaw,
          st.walking,
          st.walkPhase,
          npc.sitting,
          pal,
          camRot,
          horizonY,
          { emote: emoteNow, hasCup: emoteNow === 'tea', t }
        );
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
      const horizonY = H >> 1;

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
        const wx = (peer.x - 220) * 0.17;
        const wz = (peer.y - 198) * 0.68 + 1.2;
        pushProjected(peer.id, wx, wz, peer.sitting, (peer.profile && peer.profile.name) || 'Traveler', peer.chat, false);
      }

      const nowT = this.twoD ? this.twoD.time : 0;
      for (const npc of this.npcs) {
        if (!this._isNpcActive(npc)) continue;
        const st = this._getNpcState(npc, nowT);
        const chat = npc.talkUntil && nowT < npc.talkUntil ? npc.say : null;
        pushProjected('npc-' + npc.id, st.x, st.z, npc.sitting, npc.name, chat, false);
      }
      return list;
    }

    getSignOverlays() {
      return [];
    }
  }

  global.FirstPersonRenderer = FirstPersonRenderer;
})(window);
