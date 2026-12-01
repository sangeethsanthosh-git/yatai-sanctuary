/**
 * Yatai Sanctuary Pixel-Art Scene Renderer (440x240 integer pixel buffer)
 * Renders an interactive roadside yatai stall with five seasons, Day/Night lighting,
 * animated shop owner, calico cat, customizable real multiplayer avatars (WASD / click-to-walk),
 * interactive stall props, and floating thought lanterns. Zero fake NPC pedestrians.
 */
(function (global) {
  'use strict';

  const W = 440;
  const H = 240;
  const OX = -46;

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

  function hexToRgb(hex) {
    if (typeof hex !== 'string') return [74, 138, 152];
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return [74, 138, 152];
    const num = parseInt(clean, 16);
    if (Number.isNaN(num)) return [74, 138, 152];
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpRgb(c1, c2, t) {
    return [
      Math.round(lerp(c1[0], c2[0], t)),
      Math.round(lerp(c1[1], c2[1], t)),
      Math.round(lerp(c1[2], c2[2], t))
    ];
  }

  function packRgb(r, g, b, a = 255) {
    if (IS_LITTLE_ENDIAN) {
      return ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
    }
    return ((r & 255) << 24) | ((g & 255) << 16) | ((b & 255) << 8) | (a & 255);
  }

  const RAW_PALETTES = {
    summer: {
      skyStops: ['#0868a6', '#0e7fc0', '#2ca3d9', '#7ad4ee', '#bcecf7'],
      sunColor: '#fff6cc',
      starAlpha: 0,
      cloudHi: '#fffef5',
      cloudMid: '#f2efd8',
      cloudShade: '#c2d8de',
      cloudDeep: '#93b2c4',
      grassBack: '#6b943d',
      grassMid: '#84ad4a',
      grassLight: '#a0c95c',
      grassDark: '#4f732b',
      leafHi: '#8dc44f',
      leafMid: '#5b9433',
      leafDark: '#365e21',
      woodHi: '#d4ac7b',
      woodMid: '#b58b5b',
      woodDark: '#875f39',
      woodDeep: '#4a321f',
      redPanel: '#c74536',
      redShade: '#942e23',
      bikeHi: '#4ea4c7',
      bikeMid: '#2c718f',
      bikeDark: '#194559',
      bannerBg: '#f4efd8',
      bannerShade: '#d5cdb0',
      bannerInk: '#26231e',
      potHi: '#cf6846',
      potMid: '#b04e32',
      potDark: '#7a311e',
      windSpeed: 2.2,
      windAmp: 2.2,
      defaultLantern: false,
      snowCover: 0,
      puddleAlpha: 0
    },
    spring: {
      skyStops: ['#4784cc', '#6ca6e3', '#9ac8f2', '#d7d5eb', '#f7d8e2'],
      sunColor: '#fff2e6',
      starAlpha: 0,
      cloudHi: '#fff9fb',
      cloudMid: '#f7ebf0',
      cloudShade: '#d2cbd9',
      cloudDeep: '#aab0c7',
      grassBack: '#65a349',
      grassMid: '#7dc25b',
      grassLight: '#9ee075',
      grassDark: '#467a32',
      leafHi: '#9de069',
      leafMid: '#68b041',
      leafDark: '#3e7328',
      woodHi: '#dbb68a',
      woodMid: '#bd9364',
      woodDark: '#8f6841',
      woodDeep: '#523823',
      redPanel: '#cf4f42',
      redShade: '#9c362c',
      bikeHi: '#5cb3d4',
      bikeMid: '#3782a1',
      bikeDark: '#1f5166',
      bannerBg: '#faf3e3',
      bannerShade: '#ded3ba',
      bannerInk: '#2d2624',
      potHi: '#d97250',
      potMid: '#ba5638',
      potDark: '#823723',
      windSpeed: 2.6,
      windAmp: 2.5,
      defaultLantern: false,
      snowCover: 0,
      puddleAlpha: 0
    },
    rainy: {
      skyStops: ['#1d2a3a', '#28394d', '#384e66', '#4d657d', '#677e94'],
      sunColor: '#7a92ab',
      starAlpha: 0,
      cloudHi: '#7b90a6',
      cloudMid: '#5c7187',
      cloudShade: '#42556b',
      cloudDeep: '#2e3e52',
      grassBack: '#375c43',
      grassMid: '#467353',
      grassLight: '#5c8c68',
      grassDark: '#264230',
      leafHi: '#5e9463',
      leafMid: '#3c6e46',
      leafDark: '#23472c',
      woodHi: '#9c8369',
      woodMid: '#7d654e',
      woodDark: '#594634',
      woodDeep: '#2e231a',
      redPanel: '#9e3b33',
      redShade: '#702721',
      bikeHi: '#427c96',
      bikeMid: '#265469',
      bikeDark: '#163340',
      bannerBg: '#cfd6db',
      bannerShade: '#a6b1ba',
      bannerInk: '#1d242b',
      potHi: '#9e503d',
      potMid: '#7d3b2b',
      potDark: '#542419',
      windSpeed: 4.1,
      windAmp: 3.4,
      defaultLantern: true,
      snowCover: 0,
      puddleAlpha: 1
    },
    autumn: {
      skyStops: ['#3b3354', '#754153', '#b85a44', '#e38f46', '#f7c96a'],
      sunColor: '#ffe09e',
      starAlpha: 0.45,
      cloudHi: '#ffe0b5',
      cloudMid: '#f2b885',
      cloudShade: '#c27c69',
      cloudDeep: '#8c5557',
      grassBack: '#94622b',
      grassMid: '#b57b36',
      grassLight: '#d49a48',
      grassDark: '#69411b',
      leafHi: '#eb6e34',
      leafMid: '#bf4524',
      leafDark: '#7a2515',
      woodHi: '#d49d6a',
      woodMid: '#ad784a',
      woodDark: '#7d522f',
      woodDeep: '#422917',
      redPanel: '#bd3f2f',
      redShade: '#87291e',
      bikeHi: '#4d8da8',
      bikeMid: '#2b5e75',
      bikeDark: '#183947',
      bannerBg: '#f5e1bf',
      bannerShade: '#cfb58e',
      bannerInk: '#2e2018',
      potHi: '#c7613c',
      potMid: '#9e4629',
      potDark: '#6b2c18',
      windSpeed: 3.1,
      windAmp: 2.9,
      defaultLantern: true,
      snowCover: 0,
      puddleAlpha: 0
    },
    winter: {
      skyStops: ['#254066', '#416591', '#6f95bd', '#adc8e0', '#dcebf5'],
      sunColor: '#f2f7ff',
      starAlpha: 0.75,
      cloudHi: '#ffffff',
      cloudMid: '#e6eff7',
      cloudShade: '#b8cde0',
      cloudDeep: '#8ba4bd',
      grassBack: '#b8cee0',
      grassMid: '#d5e5f2',
      grassLight: '#f0f7fc',
      grassDark: '#8da7bf',
      leafHi: '#d9ebf7',
      leafMid: '#5f8773',
      leafDark: '#365447',
      woodHi: '#c7b5a1',
      woodMid: '#a38d76',
      woodDark: '#75624e',
      woodDeep: '#3d3126',
      redPanel: '#b84239',
      redShade: '#852b24',
      bikeHi: '#62a4bf',
      bikeMid: '#37708a',
      bikeDark: '#1f4454',
      bannerBg: '#edf2f7',
      bannerShade: '#c6d2de',
      bannerInk: '#202b36',
      potHi: '#bd654d',
      potMid: '#964935',
      potDark: '#632d20',
      windSpeed: 1.9,
      windAmp: 1.8,
      defaultLantern: true,
      snowCover: 1,
      puddleAlpha: 0
    }
  };

  const RAW_NIGHT_OVERRIDES = {
    summer: {
      skyStops: ['#060d1f', '#0d1c3d', '#162d59', '#214475', '#345e8f'],
      cloudHi: '#7e99bd',
      cloudMid: '#4f688f',
      cloudShade: '#314569',
      cloudDeep: '#1d2b47',
      starAlpha: 0.95,
      moonAlpha: 1,
      ambientNight: '#122142',
      ambientWeight: 0.56
    },
    spring: {
      skyStops: ['#0d0f24', '#1a1c3d', '#2b2b59', '#3f3b70', '#5b4c7a'],
      cloudHi: '#938fb8',
      cloudMid: '#645f8a',
      cloudShade: '#423d66',
      cloudDeep: '#272442',
      starAlpha: 0.9,
      moonAlpha: 1,
      ambientNight: '#191a3d',
      ambientWeight: 0.56
    },
    rainy: {
      skyStops: ['#090f17', '#101926', '#182433', '#223142', '#2f4154'],
      cloudHi: '#3d4f63',
      cloudMid: '#2a394a',
      cloudShade: '#1c2836',
      cloudDeep: '#121b26',
      starAlpha: 0.16,
      moonAlpha: 0.25,
      ambientNight: '#0c1524',
      ambientWeight: 0.58
    },
    autumn: {
      skyStops: ['#100d1f', '#211730', '#38223d', '#542d40', '#733f42'],
      cloudHi: '#9e757a',
      cloudMid: '#6e4c59',
      cloudShade: '#473042',
      cloudDeep: '#2b1c2c',
      starAlpha: 0.9,
      moonAlpha: 0.95,
      ambientNight: '#1f152e',
      ambientWeight: 0.54
    },
    winter: {
      skyStops: ['#081224', '#11223d', '#1d365c', '#2d4f7a', '#496d96'],
      cloudHi: '#9cb8d6',
      cloudMid: '#6b87a8',
      cloudShade: '#455c7a',
      cloudDeep: '#293a52',
      starAlpha: 0.98,
      moonAlpha: 1,
      ambientNight: '#132645',
      ambientWeight: 0.52
    }
  };

  function compileMap(rawMap) {
    const res = {};
    for (const k of Object.keys(rawMap)) {
      const src = rawMap[k];
      const out = {};
      for (const prop of Object.keys(src)) {
        const val = src[prop];
        if (typeof val === 'string' && val.startsWith('#')) {
          out[prop] = hexToRgb(val);
        } else if (Array.isArray(val)) {
          out[prop] = val.map(hexToRgb);
        } else {
          out[prop] = val;
        }
      }
      res[k] = out;
    }
    return res;
  }

  const PALETTES = compileMap(RAW_PALETTES);
  const NIGHT_OVERRIDES = compileMap(RAW_NIGHT_OVERRIDES);

  function blendObjects(a, b, t) {
    if (t <= 0) return a;
    if (t >= 1) return b;
    const out = {};
    for (const key of Object.keys(a)) {
      const va = a[key];
      const vb = b[key];
      if (typeof va === 'number') {
        out[key] = lerp(va, vb, t);
      } else if (typeof va === 'boolean') {
        out[key] = t < 0.5 ? va : vb;
      } else if (Array.isArray(va) && Array.isArray(va[0])) {
        out[key] = va.map((c, idx) => lerpRgb(c, vb[idx], t));
      } else if (Array.isArray(va)) {
        out[key] = lerpRgb(va, vb, t);
      }
    }
    return out;
  }

  function applyNightToPalette(dayPal, nightOv, nightFactor) {
    if (nightFactor <= 0.001) {
      return Object.assign({}, dayPal, {
        moonAlpha: 0,
        nightFactor: 0,
        ambientNight: nightOv.ambientNight,
        ambientWeight: 0
      });
    }
    const tint = nightOv.ambientNight;
    const w = nightOv.ambientWeight * nightFactor;
    const grade = (rgb) => lerpRgb(rgb, tint, w);

    return {
      skyStops: dayPal.skyStops.map((c, i) => lerpRgb(c, nightOv.skyStops[i], nightFactor)),
      sunColor: dayPal.sunColor,
      starAlpha: lerp(dayPal.starAlpha, nightOv.starAlpha, nightFactor),
      moonAlpha: nightOv.moonAlpha * nightFactor,
      nightFactor,
      ambientNight: tint,
      ambientWeight: w,
      cloudHi: lerpRgb(dayPal.cloudHi, nightOv.cloudHi, nightFactor),
      cloudMid: lerpRgb(dayPal.cloudMid, nightOv.cloudMid, nightFactor),
      cloudShade: lerpRgb(dayPal.cloudShade, nightOv.cloudShade, nightFactor),
      cloudDeep: lerpRgb(dayPal.cloudDeep, nightOv.cloudDeep, nightFactor),
      grassBack: grade(dayPal.grassBack),
      grassMid: grade(dayPal.grassMid),
      grassLight: grade(dayPal.grassLight),
      grassDark: grade(dayPal.grassDark),
      leafHi: grade(dayPal.leafHi),
      leafMid: grade(dayPal.leafMid),
      leafDark: grade(dayPal.leafDark),
      woodHi: grade(dayPal.woodHi),
      woodMid: grade(dayPal.woodMid),
      woodDark: grade(dayPal.woodDark),
      woodDeep: grade(dayPal.woodDeep),
      redPanel: grade(dayPal.redPanel),
      redShade: grade(dayPal.redShade),
      bikeHi: grade(dayPal.bikeHi),
      bikeMid: grade(dayPal.bikeMid),
      bikeDark: grade(dayPal.bikeDark),
      bannerBg: grade(dayPal.bannerBg),
      bannerShade: grade(dayPal.bannerShade),
      bannerInk: grade(dayPal.bannerInk),
      potHi: grade(dayPal.potHi),
      potMid: grade(dayPal.potMid),
      potDark: grade(dayPal.potDark),
      windSpeed: dayPal.windSpeed,
      windAmp: dayPal.windAmp,
      defaultLantern: dayPal.defaultLantern,
      snowCover: dayPal.snowCover,
      puddleAlpha: dayPal.puddleAlpha
    };
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const PIXEL_FONT_2D = {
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

  function draw2DPixelText(setPx, text, centerX, startY, rgb) {
    let totalW = 0;
    for (let i = 0; i < text.length; i++) {
      const g = PIXEL_FONT_2D[text[i]] || PIXEL_FONT_2D[' '];
      totalW += g[0].length + (i < text.length - 1 ? 1 : 0);
    }
    let cursorX = Math.round(centerX - totalW * 0.5);
    for (let i = 0; i < text.length; i++) {
      const g = PIXEL_FONT_2D[text[i]] || PIXEL_FONT_2D[' '];
      const gw = g[0].length;
      for (let r = 0; r < g.length; r++) {
        for (let c = 0; c < gw; c++) {
          if (g[r][c] === '1') setPx(cursorX + c, startY + r, rgb);
        }
      }
      cursorX += gw + 1;
    }
  }

  const BANNER_ART = [
    '................',
    '................',
    '....########....',
    '...##########...',
    '.......##.......',
    '......###.......',
    '.....######.....',
    '....###..###....',
    '...###....###...',
    '..###......##...',
    '..##.......##...',
    '..........###...',
    '........####....',
    '................',
    '................',
    '..#####..#####..',
    '..#####..#####..',
    '....##.....##...',
    '....##....###...',
    '....##...####...',
    '...###..##.##...',
    '..########.##...',
    '..###.....###...',
    '..##.....###....',
    '........####....',
    '.......##.##....',
    '................',
    '................',
    '......####......',
    '....########....',
    '...##..##..##...',
    '..###########...',
    '..##...##..##...',
    '....########....',
    '....##....##....',
    '...#########....',
    '..###..##..###..',
    '.......##.......',
    '...##########...',
    '..############..',
    '.......##.......',
    '.......##.......',
    '................',
    '................'
  ];

  const POSTER_LEFT = [
    '.............',
    '..#########..',
    '.....###.....',
    '...#######...',
    '.....###.....',
    '..#########..',
    '.............',
    '....#####....',
    '...##...##...',
    '...#######...',
    '.....###.....',
    '...#######...',
    '.....##......',
    '......###....',
    '.............'
  ];

  const POSTER_RIGHT = [
    '.............',
    '...##...##...',
    '..#########..',
    '...##...##...',
    '....#####....',
    '...##...##...',
    '.............',
    '...#######...',
    '.....###.....',
    '...#######...',
    '...##...##...',
    '.....###.....',
    '....##.##....',
    '...##...##...',
    '.............'
  ];

  class PixelSceneRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.ctx.imageSmoothingEnabled = false;
      this.imageData = this.ctx.createImageData(W, H);
      this.buf32 = new Uint32Array(this.imageData.data.buffer);

      this.currentSeason = 'summer';
      this.targetSeason = 'summer';
      this.transitionProgress = 1;
      this.transitionDuration = 0.85;

      this.targetTimeOfDay = 'day';
      this.nightFactor = 0;

      this.lanternOverride = null;
      this.time = 0;
      this.pointerOffset = 0;
      this.lightningGlow = 0;
      this.nextLightningAt = 6.5;

      this.chimeRingTimer = 0;
      this.bellRingTimer = 0;
      this.catPurrTimer = 0;
      this.teaServedTimer = 0;
      this.isCooking = false;
      this.artStyle = 'ghibi';

      this.inputVx = 0;
      this.inputVy = 0;
      this.walkTarget = null;

      this.remotePeersMap = new Map();
      this.floatingThoughts = [];
      this.fxParticles = [];

      this._initStaticWorld();
      this._initParticles();
      this._initCharacters();
    }

    _initStaticWorld() {
      const rand = mulberry32(4219);

      this.stars = [];
      for (let i = 0; i < 72; i++) {
        this.stars.push({
          x: Math.floor(rand() * W),
          y: Math.floor(rand() * 145),
          phase: rand() * Math.PI * 2,
          bright: 0.45 + rand() * 0.55
        });
      }

      this.horizonLights = [
        { x: 24, y: 199 }, { x: 28, y: 198 }, { x: 46, y: 199 },
        { x: 64, y: 198 }, { x: 68, y: 199 }, { x: 378, y: 199 },
        { x: 396, y: 198 }, { x: 414, y: 199 }
      ];

      this.grassBlades = [];
      for (let i = 0; i < 520; i++) {
        const y = 201 + Math.floor(rand() * 38);
        const x = Math.floor(rand() * W);
        this.grassBlades.push({
          x,
          y,
          len: 3 + Math.floor(rand() * 5),
          lean: rand() > 0.35 ? 1 : -1,
          phase: rand() * Math.PI * 2,
          tone: rand()
        });
      }
      this.grassBlades.sort((a, b) => a.y - b.y);

      this.flowers = [];
      for (let i = 0; i < 38; i++) {
        this.flowers.push({
          x: Math.floor(rand() * W),
          y: 205 + Math.floor(rand() * 32),
          kind: Math.floor(rand() * 3)
        });
      }

      this.cloudPuffs = [
        { x: 42, y: 194, r: 24 },
        { x: 78, y: 189, r: 28 },
        { x: 112, y: 185, r: 30 },
        { x: 318, y: 184, r: 32 },
        { x: 356, y: 188, r: 28 },
        { x: 394, y: 192, r: 26 },
        { x: 426, y: 195, r: 20 },
        { x: 185 + OX, y: 168, r: 34 },
        { x: 222 + OX, y: 156, r: 38 },
        { x: 265 + OX, y: 158, r: 36 },
        { x: 306 + OX, y: 164, r: 34 },
        { x: 336 + OX, y: 174, r: 28 },
        { x: 204 + OX, y: 126, r: 30 },
        { x: 244 + OX, y: 120, r: 34 },
        { x: 284 + OX, y: 128, r: 28 },
        { x: 222 + OX, y: 94, r: 27 },
        { x: 256 + OX, y: 92, r: 29 },
        { x: 284 + OX, y: 102, r: 20 },
        { x: 242 + OX, y: 69, r: 22 },
        { x: 264 + OX, y: 74, r: 19 },
        { x: 253 + OX, y: 55, r: 14 }
      ];
    }

    _initParticles() {
      const rand = mulberry32(9001);

      this.rain = Array.from({ length: 135 }, () => ({
        x: rand() * (W + 80),
        y: rand() * H,
        speed: 220 + rand() * 140,
        len: rand() > 0.45 ? 6 : 4,
        depth: rand()
      }));

      this.splashes = [];

      this.snow = Array.from({ length: 110 }, () => ({
        x: rand() * W,
        y: rand() * H,
        speed: 18 + rand() * 24,
        swayFreq: 1.2 + rand() * 1.8,
        phase: rand() * Math.PI * 2,
        big: rand() > 0.72
      }));

      this.petals = Array.from({ length: 58 }, () => ({
        x: rand() * (W + 60),
        y: rand() * H,
        vx: -24 - rand() * 22,
        vy: 16 + rand() * 16,
        phase: rand() * Math.PI * 2,
        pink: rand() > 0.25
      }));

      this.leaves = Array.from({ length: 48 }, () => ({
        x: rand() * (W + 80),
        y: rand() * H,
        vx: -34 - rand() * 28,
        vy: 18 + rand() * 20,
        phase: rand() * Math.PI * 2,
        colorIdx: Math.floor(rand() * 3)
      }));

      this.motes = Array.from({ length: 28 }, () => ({
        x: rand() * W,
        y: 40 + rand() * 165,
        phase: rand() * Math.PI * 2,
        speed: 6 + rand() * 8
      }));

      this.fireflies = Array.from({ length: 22 }, () => ({
        baseX: 25 + rand() * (W - 50),
        baseY: 175 + rand() * 56,
        phase: rand() * Math.PI * 2,
        freq: 1.4 + rand() * 1.8
      }));

      this.butterflies = [
        { baseX: 180, baseY: 182, phase: 0.4, color: [255, 200, 74] },
        { baseX: 325, baseY: 185, phase: 2.3, color: [247, 130, 79] },
        { baseX: 105, baseY: 196, phase: 4.1, color: [255, 240, 175] }
      ];

      this.steam = Array.from({ length: 12 }, (_, i) => ({
        age: i / 12,
        xOff: (rand() - 0.5) * 3
      }));
    }

    _initCharacters() {
      this.player = {
        x: 240 + OX,
        y: 202,
        dir: 1,
        yaw: Math.PI - 0.3,
        walking: false,
        sitting: true,
        walkPhase: 0,
        hasCup: true,
        emote: null,
        emoteTimer: 0,
        chat: null,
        chatTimer: 0,
        profile: {
          name: 'Traveler',
          gender: 'neutral',
          outfitColor: '#4a8a98',
          hairColor: '#241c1a',
          hat: 'auto'
        }
      };

      this.owner = {
        action: 'idle',
        timer: 0,
        blinkTimer: 2.4
      };

      this.cat = {
        x: 336 + OX,
        y: 201,
        tailPhase: 0,
        blinkTimer: 1.8
      };
    }

    setSeason(seasonKey, immediate = false) {
      if (!PALETTES[seasonKey]) return;
      if (seasonKey === this.targetSeason && !immediate) return;

      if (immediate) {
        this.currentSeason = seasonKey;
        this.targetSeason = seasonKey;
        this.transitionProgress = 1;
      } else {
        if (this.transitionProgress >= 1) {
          this.currentSeason = this.targetSeason;
        }
        this.targetSeason = seasonKey;
        this.transitionProgress = 0;
      }
      this.lanternOverride = null;
    }

    setTimeOfDay(mode, immediate = false) {
      if (mode !== 'day' && mode !== 'night') return;
      this.targetTimeOfDay = mode;
      if (immediate) {
        this.nightFactor = mode === 'night' ? 1 : 0;
      }
      this.lanternOverride = null;
    }

    getTimeOfDay() {
      return this.targetTimeOfDay;
    }

    setLantern(on) {
      this.lanternOverride = on;
    }

    isLanternOn() {
      if (this.lanternOverride !== null) return this.lanternOverride;
      return this.targetTimeOfDay === 'night' || PALETTES[this.targetSeason].defaultLantern;
    }

    setPointerParallax(normX, normY = 0) {
      this.pointerOffset = Math.max(-1, Math.min(1, normX));
      this.pointerOffsetY = Math.max(-1, Math.min(1, normY));
    }

    lookAtClient(clientX) {
      if (this.player.walking || this.player.sitting) return;
      const { rect, scale, offX } = this._getViewportTransform();
      const px = (clientX - rect.left - offX) / scale;
      if (Math.abs(px - this.player.x) > 4) {
        this.player.dir = px >= this.player.x ? 1 : -1;
      }
    }

    setPlayerProfile(profile) {
      if (!profile) return;
      this.player.profile = Object.assign({}, this.player.profile, profile);
    }

    setCooking(on) {
      this.isCooking = Boolean(on);
    }

    setArtStyle(style) {
      this.artStyle = style === 'pixel' ? 'pixel' : 'ghibi';
    }

    setInputVector(vx, vy) {
      this.inputVx = vx;
      this.inputVy = vy;
      if (vx !== 0 || vy !== 0) {
        this.walkTarget = null;
        if (this.player.sitting) {
          this.player.sitting = false;
          this.player.y = 205;
        }
      }
    }

    setWalkTarget(vx, vy) {
      this.walkTarget = {
        x: Math.max(22, Math.min(418, vx)),
        y: Math.max(198, Math.min(232, vy))
      };
      if (this.player.sitting) {
        this.player.sitting = false;
        this.player.y = 205;
      }
    }

    setPlayerSitting(sitting) {
      this.player.sitting = Boolean(sitting);
      this.walkTarget = null;
      if (this.player.sitting) {
        this.player.x = 240 + OX;
        this.player.y = 202;
        this.player.dir = 1;
        this.player.walking = false;
      } else {
        this.player.y = 205;
      }
    }

    isPlayerSitting() {
      return this.player.sitting;
    }

    getPlayerPose() {
      return {
        x: this.player.x,
        y: this.player.y,
        dir: this.player.dir,
        yaw: Number.isFinite(this.player.yaw) ? Number(this.player.yaw.toFixed(2)) : 0,
        walking: this.player.walking,
        sitting: this.player.sitting
      };
    }

    triggerPlayerEmote(emoteKey) {
      this.player.emote = emoteKey;
      this.player.emoteTimer = 4.2;
      if (emoteKey === 'tea') {
        this.player.hasCup = true;
      }
    }

    showPlayerChat(text) {
      this.player.chat = text;
      this.player.chatTimer = 7.2;
    }

    setRemotePeers(peers) {
      const nextIds = new Set();
      if (Array.isArray(peers)) {
        for (const p of peers) {
          if (!p || !p.id) continue;
          nextIds.add(p.id);
          const existing = this.remotePeersMap.get(p.id);
          if (existing) {
            existing.targetX = Number.isFinite(p.x) ? p.x : existing.targetX;
            existing.targetY = Number.isFinite(p.y) ? p.y : existing.targetY;
            existing.dir = p.dir === -1 ? -1 : 1;
            if (Number.isFinite(p.yaw)) existing.targetYaw = p.yaw;
            else existing.targetYaw = existing.dir >= 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
            existing.walking = Boolean(p.walking);
            existing.sitting = Boolean(p.sitting);
            existing.profile = p.profile || existing.profile;
            existing.emote = p.emote || null;
            existing.chat = p.chat || null;
          } else {
            const sx = Number.isFinite(p.x) ? p.x : 110;
            const sy = Number.isFinite(p.y) ? p.y : 208;
            this.remotePeersMap.set(p.id, {
              id: p.id,
              x: sx,
              y: sy,
              targetX: sx,
              targetY: sy,
              dir: p.dir === -1 ? -1 : 1,
              yaw: Number.isFinite(p.yaw) ? p.yaw : (p.dir === -1 ? Math.PI * 0.5 : -Math.PI * 0.5),
              targetYaw: Number.isFinite(p.yaw) ? p.yaw : (p.dir === -1 ? Math.PI * 0.5 : -Math.PI * 0.5),
              walking: Boolean(p.walking),
              sitting: Boolean(p.sitting),
              walkPhase: 0,
              profile: p.profile || {
                name: 'Traveler',
                gender: 'neutral',
                outfitColor: '#d6604e',
                hairColor: '#241c1a',
                hat: 'auto'
              },
              emote: p.emote || null,
              chat: p.chat || null
            });
          }
        }
      }
      for (const id of this.remotePeersMap.keys()) {
        if (!nextIds.has(id)) {
          this.remotePeersMap.delete(id);
        }
      }
    }

    releaseThought() {
      const isLantern = this.targetTimeOfDay === 'night' || this.targetSeason === 'autumn' || this.targetSeason === 'winter';
      this.floatingThoughts.push({
        x: 165 + Math.random() * 110,
        y: 194,
        vy: isLantern ? 14 : 18,
        phase: Math.random() * Math.PI * 2,
        isLantern,
        age: 0
      });
    }

    /**
     * Exact object-fit: cover (50% 100%) transform metrics for canvas <-> client coords
     */
    _getViewportTransform() {
      const rect = this.canvas.getBoundingClientRect();
      const scale = Math.max(rect.width / W, rect.height / H);
      const drawW = W * scale;
      const drawH = H * scale;
      const offX = (rect.width - drawW) * 0.5;
      const offY = rect.height - drawH;
      return { rect, scale, offX, offY };
    }

    hitTestClient(clientX, clientY) {
      const { rect, scale, offX, offY } = this._getViewportTransform();
      const px = (clientX - rect.left - offX) / scale;
      const py = (clientY - rect.top - offY) / scale;

      // 1. Check real remote players first so users can greet/interact with each other
      for (const peer of this.remotePeersMap.values()) {
        if (Math.abs(px - peer.x) <= 9 && py >= peer.y - 25 && py <= peer.y + 4) {
          return { kind: 'peer', peer };
        }
      }

      // 2. Check coastal train & stall interactive objects
      if (py >= 186 && py <= 198) return { kind: 'train' };
      if (px >= 342 && px <= 382 && py >= 166 && py <= 200) return { kind: 'library' };
      if (px >= 82 && px <= 120 && py >= 170 && py <= 199) return { kind: 'vending' };
      if (px >= 390 && px <= 426 && py >= 162 && py <= 199) return { kind: 'bakery' };
      if (px >= 145 && px <= 194 && py >= 166 && py <= 205) return { kind: 'bell' };
      if (px >= 184 && px <= 202 && py >= 122 && py <= 148) return { kind: 'chime' };
      if (px >= 216 && px <= 234 && py >= 126 && py <= 146) return { kind: 'lantern' };
      if (px >= 184 && px <= 204 && py >= 185 && py <= 206) return { kind: 'bench' };
      if (px >= 282 && px <= 303 && py >= 186 && py <= 205) return { kind: 'cat' };
      if (px >= 200 && px <= 288 && py >= 115 && py <= 196) return { kind: 'tea' };

      // 3. Meadow ground -> click-to-walk
      if (py >= 196) {
        return { kind: 'walk', x: px, y: py };
      }
      return { kind: 'sky' };
    }

    getOverlayEntities() {
      const { scale, offX, offY } = this._getViewportTransform();
      const project = (vx, vy) => ({
        sx: offX + vx * scale,
        sy: offY + vy * scale
      });

      const list = [];
      const pushEntity = (id, entity, isYou) => {
        const headOffset = entity.sitting ? 24 : 26;
        const p = project(entity.x, entity.y - headOffset);
        list.push({
          id,
          sx: p.sx,
          sy: p.sy,
          name: (entity.profile && entity.profile.name) || 'Traveler',
          chat: entity.chat || null,
          isYou
        });
      };

      pushEntity('you', this.player, true);
      for (const peer of this.remotePeersMap.values()) {
        pushEntity(peer.id, peer, false);
      }
      return list;
    }

    getSignOverlays() {
      return [];
    }

    triggerInteraction(kind, atX, atY) {
      if (kind === 'bell') {
        this.bellRingTimer = 1.4;
        this._spawnFx(181, 166, 'note');
        this._spawnFx(176, 162, 'note');
      } else if (kind === 'chime') {
        this.chimeRingTimer = 2.4;
        this._spawnFx(197, 130, 'note');
      } else if (kind === 'cat') {
        this.catPurrTimer = 2.0;
        this._spawnFx(this.cat.x + 2, this.cat.y - 12, 'heart');
      } else if (kind === 'tea') {
        this.teaServedTimer = 3.2;
        this.owner.action = 'pour';
        this.player.hasCup = true;
        this._spawnFx(236, 146, 'heart');
      } else if (kind === 'peer') {
        this._spawnFx(atX || this.player.x, (atY || this.player.y) - 20, 'heart');
      }
    }

    _spawnFx(x, y, kind) {
      this.fxParticles.push({
        x,
        y,
        vy: -14,
        age: 0,
        maxAge: 1.35,
        kind,
        phase: Math.random() * Math.PI * 2
      });
    }

    getActivePalette() {
      const dayA = PALETTES[this.currentSeason];
      const dayB = PALETTES[this.targetSeason];
      const dayBlended = blendObjects(dayA, dayB, this.transitionProgress);

      const nightA = NIGHT_OVERRIDES[this.currentSeason];
      const nightB = NIGHT_OVERRIDES[this.targetSeason];
      const nightBlended = blendObjects(nightA, nightB, this.transitionProgress);

      return applyNightToPalette(dayBlended, nightBlended, this.nightFactor);
    }

    update(dt) {
      if (this.transitionProgress < 1) {
        this.transitionProgress = Math.min(1, this.transitionProgress + dt / this.transitionDuration);
        if (this.transitionProgress >= 1) {
          this.currentSeason = this.targetSeason;
        }
      }

      const targetNight = this.targetTimeOfDay === 'night' ? 1 : 0;
      if (this.nightFactor !== targetNight) {
        const step = dt / this.transitionDuration;
        if (this.nightFactor < targetNight) {
          this.nightFactor = Math.min(1, this.nightFactor + step);
        } else {
          this.nightFactor = Math.max(0, this.nightFactor - step);
        }
      }

      if (dt <= 0) return;

      this.time += dt;
      const t = this.time;

      if (this.chimeRingTimer > 0) this.chimeRingTimer = Math.max(0, this.chimeRingTimer - dt);
      if (this.bellRingTimer > 0) this.bellRingTimer = Math.max(0, this.bellRingTimer - dt);
      if (this.catPurrTimer > 0) this.catPurrTimer = Math.max(0, this.catPurrTimer - dt);
      if (this.teaServedTimer > 0) this.teaServedTimer = Math.max(0, this.teaServedTimer - dt);

      if (this.player.emoteTimer > 0) {
        this.player.emoteTimer = Math.max(0, this.player.emoteTimer - dt);
        if (this.player.emoteTimer === 0) this.player.emote = null;
      }
      if (this.player.chatTimer > 0) {
        this.player.chatTimer = Math.max(0, this.player.chatTimer - dt);
        if (this.player.chatTimer === 0) this.player.chat = null;
      }

      // Floating thoughts
      for (let i = this.floatingThoughts.length - 1; i >= 0; i--) {
        const ft = this.floatingThoughts[i];
        ft.age += dt;
        ft.y -= ft.vy * dt;
        ft.x += Math.sin(t * 1.4 + ft.phase) * 8 * dt;
        if (ft.y < -16) this.floatingThoughts.splice(i, 1);
      }

      // FX particles
      for (let i = this.fxParticles.length - 1; i >= 0; i--) {
        const fx = this.fxParticles[i];
        fx.age += dt;
        fx.y += fx.vy * dt;
        fx.x += Math.sin(t * 4 + fx.phase) * 5 * dt;
        if (fx.age >= fx.maxAge) this.fxParticles.splice(i, 1);
      }

      // Gentle rainy cloud glow
      if (this.targetSeason === 'rainy') {
        if (t >= this.nextLightningAt) {
          this.lightningGlow = 1;
          this.nextLightningAt = t + 7.5 + (Math.sin(t * 1.7) + 1) * 2.5;
        }
        if (this.lightningGlow > 0) {
          this.lightningGlow = Math.max(0, this.lightningGlow - dt * 1.8);
        }
      } else {
        this.lightningGlow = 0;
      }

      // Rain
      if (this.targetSeason === 'rainy' || this.currentSeason === 'rainy') {
        for (const drop of this.rain) {
          drop.x -= drop.speed * 0.24 * dt;
          drop.y += drop.speed * dt;
          if (drop.y >= 204) {
            if (this.splashes.length < 28 && Math.random() < 0.35) {
              this.splashes.push({
                x: drop.x,
                y: drop.x >= 235 + OX && drop.x <= 345 + OX ? 116 : 204 + Math.floor(Math.random() * 14),
                life: 0.28
              });
            }
            drop.y = -10 - Math.random() * 25;
            drop.x = Math.random() * (W + 90);
          }
          if (drop.x < -20) drop.x += W + 90;
        }
        for (let i = this.splashes.length - 1; i >= 0; i--) {
          this.splashes[i].life -= dt;
          if (this.splashes[i].life <= 0) this.splashes.splice(i, 1);
        }
      }

      // Snow
      if (this.targetSeason === 'winter' || this.currentSeason === 'winter') {
        for (const flake of this.snow) {
          flake.y += flake.speed * dt;
          flake.x += Math.sin(t * flake.swayFreq + flake.phase) * 14 * dt - 6 * dt;
          if (flake.y >= H) {
            flake.y = -4;
            flake.x = Math.random() * W;
          }
          if (flake.x < 0) flake.x += W;
          if (flake.x >= W) flake.x -= W;
        }
      }

      // Spring petals
      if (this.targetSeason === 'spring' || this.currentSeason === 'spring') {
        for (const p of this.petals) {
          p.x += (p.vx + Math.sin(t * 2 + p.phase) * 10) * dt;
          p.y += (p.vy + Math.cos(t * 2.5 + p.phase) * 6) * dt;
          if (p.y >= H - 4 || p.x < -12) {
            p.x = Math.random() * (W + 80);
            p.y = -6 - Math.random() * 30;
          }
        }
      }

      // Autumn leaves
      if (this.targetSeason === 'autumn' || this.currentSeason === 'autumn') {
        for (const lf of this.leaves) {
          lf.x += (lf.vx + Math.sin(t * 2.4 + lf.phase) * 18) * dt;
          lf.y += (lf.vy + Math.cos(t * 3 + lf.phase) * 9) * dt;
          if (lf.y >= H - 2 || lf.x < -14) {
            lf.x = Math.random() * (W + 90);
            lf.y = -8 - Math.random() * 35;
          }
        }
      }

      for (const m of this.motes) {
        m.x += Math.sin(t * 0.9 + m.phase) * m.speed * dt;
        m.y += Math.cos(t * 1.1 + m.phase) * 3 * dt;
      }

      for (const s of this.steam) {
        s.age += dt * 0.55;
        if (s.age >= 1) s.age -= 1;
      }

      this._updateMovementAndActors(dt);
    }

    _updateMovementAndActors(dt) {
      // 1. Update "You" via WASD / Arrows or click-to-walk target
      const p = this.player;
      let vx = this.inputVx;
      let vy = this.inputVy;

      if (vx === 0 && vy === 0 && this.walkTarget) {
        const dx = this.walkTarget.x - p.x;
        const dy = this.walkTarget.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 1.5) {
          this.walkTarget = null;
        } else {
          vx = dx / dist;
          vy = dy / dist;
        }
      }

      if ((vx !== 0 || vy !== 0) && !p.sitting) {
        const mag = Math.hypot(vx, vy) || 1;
        const speed = 44;
        p.x = Math.max(20, Math.min(420, p.x + (vx / mag) * speed * dt));
        p.y = Math.max(178, Math.min(234, p.y + (vy / mag) * (speed * 0.6) * dt));
        if (Math.abs(vx) > 0.05) p.dir = vx >= 0 ? 1 : -1;
        p.yaw = Math.atan2(-vx, -vy);
        p.walking = true;
        p.walkPhase += dt * 9.5;
      } else {
        p.walking = false;
      }

      // 2. Smoothly interpolate connected online peers
      for (const peer of this.remotePeersMap.values()) {
        const dx = peer.targetX - peer.x;
        const dy = peer.targetY - peer.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.25) {
          const factor = Math.min(1, dt * 12);
          peer.x += dx * factor;
          peer.y += dy * factor;
          peer.walkPhase += dt * 9.5;
        } else if (peer.walking) {
          peer.walkPhase += dt * 9.5;
        }
        if (Number.isFinite(peer.targetYaw)) {
          const curY = Number.isFinite(peer.yaw) ? peer.yaw : peer.targetYaw;
          const diffY = Math.atan2(Math.sin(peer.targetYaw - curY), Math.cos(peer.targetYaw - curY));
          peer.yaw = curY + diffY * Math.min(1, dt * 12);
        }
      }

      // 3. Shop owner animation (reacts to players nearby or idles warmly)
      this.owner.timer += dt;
      this.owner.blinkTimer -= dt;
      if (this.owner.blinkTimer <= -0.14) {
        this.owner.blinkTimer = 2.6 + Math.random() * 2.4;
      }

      let someoneNearCounter = Math.abs(p.x - 240) < 42;
      if (!someoneNearCounter) {
        for (const peer of this.remotePeersMap.values()) {
          if (Math.abs(peer.x - 240) < 42) {
            someoneNearCounter = true;
            break;
          }
        }
      }

      if (this.isCooking) {
        this.owner.action = (this.owner.timer % 2.4) < 1.3 ? 'pour' : 'wipe';
      } else if (this.teaServedTimer > 0) {
        this.owner.action = this.teaServedTimer > 1.2 ? 'pour' : 'wave';
      } else if (someoneNearCounter && (this.owner.timer % 6) < 1.6) {
        this.owner.action = 'wave';
      } else {
        const cycle = this.owner.timer % 9.0;
        if (cycle < 3.2) {
          this.owner.action = 'idle';
        } else if (cycle < 6.0) {
          this.owner.action = 'pour';
        } else {
          this.owner.action = 'wipe';
        }
      }

      // 4. Calico cat
      this.cat.tailPhase += dt * (this.catPurrTimer > 0 ? 7.5 : 2.8);
      this.cat.blinkTimer -= dt;
      if (this.cat.blinkTimer <= -0.16) {
        this.cat.blinkTimer = 3.2 + Math.random() * 2.8;
      }
    }

    // --- Pixel Primitives ---

    px(x, y, rgb) {
      const ix = x | 0;
      const iy = y | 0;
      if (ix < 0 || ix >= W || iy < 0 || iy >= H) return;
      this.buf32[iy * W + ix] = packRgb(rgb[0], rgb[1], rgb[2]);
    }

    pxAlpha(x, y, rgb, alpha) {
      const ix = x | 0;
      const iy = y | 0;
      if (ix < 0 || ix >= W || iy < 0 || iy >= H || alpha <= 0) return;
      if (alpha >= 1) {
        this.px(ix, iy, rgb);
        return;
      }
      const idx = iy * W + ix;
      const d = this.imageData.data;
      const p = idx * 4;
      const inv = 1 - alpha;
      d[p] = (d[p] * inv + rgb[0] * alpha) | 0;
      d[p + 1] = (d[p + 1] * inv + rgb[1] * alpha) | 0;
      d[p + 2] = (d[p + 2] * inv + rgb[2] * alpha) | 0;
    }

    rect(x, y, w, h, rgb) {
      const x0 = Math.max(0, x | 0);
      const y0 = Math.max(0, y | 0);
      const x1 = Math.min(W, (x + w) | 0);
      const y1 = Math.min(H, (y + h) | 0);
      const c = packRgb(rgb[0], rgb[1], rgb[2]);
      for (let py = y0; py < y1; py++) {
        const row = py * W;
        for (let px = x0; px < x1; px++) {
          this.buf32[row + px] = c;
        }
      }
    }

    hline(x1, x2, y, rgb) {
      const start = Math.min(x1, x2) | 0;
      const end = Math.max(x1, x2) | 0;
      this.rect(start, y | 0, end - start + 1, 1, rgb);
    }

    line(x0, y0, x1, y1, rgb) {
      x0 |= 0;
      y0 |= 0;
      x1 |= 0;
      y1 |= 0;
      const dx = Math.abs(x1 - x0);
      const dy = Math.abs(y1 - y0);
      const sx = x0 < x1 ? 1 : -1;
      const sy = y0 < y1 ? 1 : -1;
      let err = dx - dy;
      while (true) {
        this.px(x0, y0, rgb);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 > -dy) {
          err -= dy;
          x0 += sx;
        }
        if (e2 < dx) {
          err += dx;
          y0 += sy;
        }
      }
    }

    circleOutline(cx, cy, r, rgb) {
      let x = r | 0;
      let y = 0;
      let err = 1 - x;
      while (x >= y) {
        this.px(cx + x, cy + y, rgb);
        this.px(cx + y, cy + x, rgb);
        this.px(cx - y, cy + x, rgb);
        this.px(cx - x, cy + y, rgb);
        this.px(cx - x, cy - y, rgb);
        this.px(cx - y, cy - x, rgb);
        this.px(cx + y, cy - x, rgb);
        this.px(cx + x, cy - y, rgb);
        y++;
        if (err < 0) {
          err += 2 * y + 1;
        } else {
          x--;
          err += 2 * (y - x + 1);
        }
      }
    }

    circleFilled(cx, cy, r, rgb) {
      const rr = r * r;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy <= rr) {
            this.px(cx + dx, cy + dy, rgb);
          }
        }
      }
    }

    // --- Scene Layer Painters ---

    render() {
      const pal = this.getActivePalette();
      const t = this.time;
      const lanternOn = this.isLanternOn();
      const windPhase = t * pal.windSpeed;

      this._drawSky(pal, t);
      this._drawClouds(pal, t);
      this._drawFloatingThoughts(pal, t);
      this._drawHorizonAndMeadow(pal, windPhase);
      this._drawBicycle(pal, lanternOn, t);
      this._drawStall(pal, t, windPhase, lanternOn);
      this._drawWindChime(pal, t, windPhase);
      this._drawBench(pal, lanternOn);
      this._drawBannerAndPots(pal, t, windPhase);
      this._drawPlayersAndCat(pal, t, lanternOn);
      this._drawForegroundGrassAndParticles(pal, t, windPhase, lanternOn);
      this._drawInteractiveFx();

      this.ctx.putImageData(this.imageData, 0, 0);
    }

    _drawSky(pal, t) {
      const stops = pal.skyStops;
      const segs = stops.length - 1;
      const skyBottom = 204;
      const isGhibli = this.artStyle === 'ghibi';

      for (let y = 0; y < skyBottom; y++) {
        const norm = (y / skyBottom) * segs;
        const idx = Math.min(segs - 1, Math.floor(norm));
        const frac = norm - idx;
        const bayerRow = BAYER4[y & 3];
        const c1 = stops[idx];
        const c2 = stops[idx + 1];

        const rowOff = y * W;
        for (let x = 0; x < W; x++) {
          let rgb;
          if (isGhibli) {
            rgb = lerpRgb(c1, c2, frac);
          } else {
            const threshold = (bayerRow[x & 3] + 0.5) / 16;
            rgb = frac > threshold ? c2 : c1;
          }
          if (this.lightningGlow > 0.02 && y < 170) {
            const glowAmt = this.lightningGlow * 0.22 * (1 - y / 180);
            rgb = lerpRgb(rgb, [215, 232, 255], glowAmt);
          }
          this.buf32[rowOff + x] = packRgb(rgb[0], rgb[1], rgb[2]);
        }
      }

      if (pal.starAlpha > 0.05) {
        for (const s of this.stars) {
          const tw = 0.55 + 0.45 * Math.sin(t * 2.1 + s.phase);
          const alpha = pal.starAlpha * s.bright * tw * (1 - s.y / 155);
          if (alpha > 0.1) {
            this.pxAlpha(s.x, s.y, [255, 250, 230], alpha);
          }
        }
      }

      const dayFactor = 1 - pal.nightFactor;
      if (dayFactor > 0.05 && this.targetSeason !== 'rainy') {
        const sunX = 78 + Math.round(this.pointerOffset * 4);
        const sunY = this.targetSeason === 'autumn' ? 142 : 62;
        const sunR = this.targetSeason === 'autumn' ? 11 : 7;
        const haloR = sunR + 8;
        for (let dy = -haloR; dy <= haloR; dy++) {
          for (let dx = -haloR; dx <= haloR; dx++) {
            const dist = Math.hypot(dx, dy);
            if (dist <= sunR) {
              this.pxAlpha(sunX + dx, sunY + dy, pal.sunColor, 0.85 * dayFactor);
            } else if (dist <= haloR) {
              const p = 1 - (dist - sunR) / (haloR - sunR);
              if (p * 0.45 > (BAYER4[(sunY + dy) & 3][(sunX + dx) & 3] + 0.5) / 16) {
                this.pxAlpha(sunX + dx, sunY + dy, pal.sunColor, 0.35 * dayFactor);
              }
            }
          }
        }
      }

      if (pal.moonAlpha > 0.05) {
        const moonX = 352 + Math.round(this.pointerOffset * 3);
        const moonY = 48;
        const moonR = 9;
        const haloR = 20;
        const moonLight = [248, 245, 222];
        const moonCrater = [208, 212, 204];

        for (let dy = -haloR; dy <= haloR; dy++) {
          for (let dx = -haloR; dx <= haloR; dx++) {
            const dist = Math.hypot(dx, dy);
            if (dist <= moonR) {
              const isCrater = (dx === -2 && dy === -2) || (dx === 2 && dy === 1) || (dx === -1 && dy === 3);
              const base = isCrater ? moonCrater : moonLight;
              const shade = dx > 4 ? moonCrater : base;
              this.pxAlpha(moonX + dx, moonY + dy, shade, pal.moonAlpha);
            } else if (dist <= haloR) {
              const p = 1 - (dist - moonR) / (haloR - moonR);
              if (p * 0.42 > (BAYER4[(moonY + dy) & 3][(moonX + dx) & 3] + 0.5) / 16) {
                this.pxAlpha(moonX + dx, moonY + dy, [215, 228, 250], 0.25 * pal.moonAlpha);
              }
            }
          }
        }
      }
    }

    _drawClouds(pal, t) {
      const drift = Math.sin(t * 0.16) * 4 + this.pointerOffset * -16;
      const puffs = this.cloudPuffs;
      const minY = 38;
      const maxY = 203;

      for (let y = minY; y < maxY; y++) {
        const bRow = BAYER4[y & 3];
        for (let x = 0; x < W; x++) {
          let inside = false;
          let shadeScore = 0;

          for (let i = 0; i < puffs.length; i++) {
            const p = puffs[i];
            const px = p.x + drift + (i > 9 ? Math.sin(t * 0.3 + i) * 1.2 : 0);
            const py = p.y + Math.cos(t * 0.25 + i * 0.7) * 0.8;
            const dx = x - px;
            const dy = y - py;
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

          let rgb;
          if (this.artStyle === 'ghibi') {
            const s = Math.max(-0.5, Math.min(1, shadeScore));
            if (s > 0.48) rgb = lerpRgb(pal.cloudMid, pal.cloudHi, (s - 0.48) / 0.52);
            else if (s > 0.05) rgb = lerpRgb(pal.cloudShade, pal.cloudMid, (s - 0.05) / 0.43);
            else rgb = lerpRgb(pal.cloudDeep, pal.cloudShade, (s + 0.5) / 0.55);
            if (y > 186 && s < 0.22) rgb = lerpRgb(rgb, pal.cloudDeep, 0.5);
          } else {
            const dither = (bRow[x & 3] - 7.5) / 42;
            const s = shadeScore + dither;
            if (y > 186 && s < 0.22) {
              rgb = pal.cloudDeep;
            } else if (s > 0.56) {
              rgb = pal.cloudHi;
            } else if (s > 0.16) {
              rgb = pal.cloudMid;
            } else if (s > -0.18) {
              rgb = pal.cloudShade;
            } else {
              rgb = pal.cloudDeep;
            }
          }

          if (this.lightningGlow > 0.05 && shadeScore > 0.25) {
            rgb = lerpRgb(rgb, [225, 238, 255], this.lightningGlow * 0.45);
          }
          this.px(x, y, rgb);
        }
      }
    }

    _drawFloatingThoughts(pal, t) {
      for (const ft of this.floatingThoughts) {
        const x = Math.round(ft.x);
        const y = Math.round(ft.y);
        const fade = ft.y < 30 ? Math.max(0, ft.y / 30) : 1;
        if (ft.isLantern) {
          this.pxAlpha(x, y, [255, 235, 160], fade);
          this.rect(x - 1, y - 3, 3, 4, [255, 168, 72]);
          this.pxAlpha(x, y - 1, [255, 245, 200], fade);
          this.pxAlpha(x - 2, y - 1, [255, 190, 95], 0.35 * fade);
          this.pxAlpha(x + 2, y - 1, [255, 190, 95], 0.35 * fade);
          this.pxAlpha(x, y - 4, [235, 120, 52], 0.65 * fade);
        } else {
          const c = [255, 214, 108];
          this.pxAlpha(x, y, c, fade);
          this.pxAlpha(x + (Math.sin(t * 5 + ft.phase) > 0 ? 1 : -1), y + 1, [255, 240, 175], fade);
        }
      }
    }

    _drawHorizonAndMeadow(pal, windPhase) {
      const night = pal.nightFactor;
      const isGhibli = this.artStyle === 'ghibi';
      // Heavenly Snow-Capped Alpine Mountains & Lush Green Foothills above the sea
      const alpineBase = lerpRgb([64, 118, 178], [26, 36, 62], night * 0.62);
      const alpineLit = lerpRgb([118, 172, 224], [46, 62, 98], night * 0.62);
      const snowPeak = lerpRgb([244, 249, 255], [148, 166, 198], night * 0.62);
      const hillDark = lerpRgb(pal.leafDark, [22, 34, 48], night * 0.62);
      const hillMid = lerpRgb(pal.grassMid, [34, 52, 68], night * 0.62);
      for (let x = 0; x < W; x++) {
        const mx = x + this.pointerOffset * 22;
        const ridgeA = Math.max(0, Math.sin(mx * 0.016 + 0.5) * 14 + Math.cos(mx * 0.036) * 8 + 14);
        const topA = Math.max(150, 186 - Math.round(ridgeA));
        const snowY = topA + Math.round(ridgeA * 0.36);
        for (let y = topA; y < 186; y++) {
          const rgb = y < snowY
            ? (isGhibli ? lerpRgb(snowPeak, alpineLit, (y - topA) / Math.max(1, snowY - topA)) : snowPeak)
            : (isGhibli ? lerpRgb(alpineLit, alpineBase, (y - snowY) / Math.max(1, 186 - snowY)) : (y - snowY < 6 ? alpineLit : alpineBase));
          this.px(x, y, rgb);
        }
        const ridgeH = Math.max(0, Math.sin(mx * 0.022 + 2.1) * 6 + Math.cos(mx * 0.05) * 3 + 6);
        const topH = Math.max(166, 186 - Math.round(ridgeH));
        for (let y = topH; y < 186; y++) {
          this.px(x, y, isGhibli ? lerpRgb(hillMid, hillDark, (y - topH) / Math.max(1, 186 - topH)) : hillDark);
        }
      }

      // Distant West City Skyline on left horizon
      const cityCol = night > 0.35 ? [38, 48, 66] : [168, 182, 198];
      const cityWin = (night > 0.35 || this.isLanternOn()) ? [255, 224, 128] : [214, 228, 240];
      this.rect(4, 162, 10, 24, cityCol);
      this.rect(16, 156, 12, 30, cityCol);
      this.rect(30, 166, 9, 20, cityCol);
      for (let wy = 160; wy < 182; wy += 4) {
        this.px(19, wy, cityWin); this.px(23, wy, cityWin);
        if (wy >= 165) { this.px(7, wy, cityWin); this.px(33, wy, cityWin); }
      }

      // Distant Sparkling Turquoise Ocean Band (y = 186..199) & Ships
      const seaTop = night > 0.45 ? [14, 30, 58] : (this.targetSeason === 'rainy' ? [38, 82, 106] : [22, 128, 184]);
      const seaBot = night > 0.45 ? [20, 48, 86] : (this.targetSeason === 'rainy' ? [48, 108, 128] : [40, 184, 178]);
      for (let y = 186; y < 200; y++) {
        const seaRgb = lerpRgb(seaTop, seaBot, (y - 186) / 14);
        for (let x = 0; x < W; x++) {
          let c = seaRgb;
          if (Math.sin(x * 0.25 + windPhase * 1.4 + y) > 0.88) {
            c = night > 0.45 ? [175, 206, 240] : [232, 250, 255];
          }
          this.px(x, y, c);
        }
      }

      // Animated Ships travelling across the sea
      const ferryX = Math.round(((this.time * 7 + 80) % (W + 60)) - 30);
      this.rect(ferryX, 188, 18, 3, [242, 246, 250]);
      this.rect(ferryX + 1, 190, 16, 1, [42, 98, 178]);
      this.rect(ferryX + 4, 185, 10, 3, [246, 248, 252]);
      this.rect(ferryX + 8, 183, 3, 2, [218, 68, 56]);
      const sailX = Math.round(W - (((this.time * 5 + 200) % (W + 40)) - 20));
      this.rect(sailX, 191, 9, 2, [244, 246, 250]);
      this.rect(sailX + 4, 185, 1, 6, [110, 82, 54]);
      this.rect(sailX + 1, 186, 3, 4, [252, 250, 242]);

      // Coastal guardrail & Yellow Engine + Coupled Passenger Bogies with Transparent Windows
      const railC = night > 0.45 ? [90, 102, 118] : [214, 224, 232];
      this.hline(0, W - 1, 198, railC);
      const trainX = Math.round(((this.time * 24) % (W + 140)) - 70);
      const bogieCount = Math.max(1, Math.ceil((1 + this.remotePeersMap.size) / 6));
      for (let b = 0; b <= bogieCount; b++) {
        const bx = trainX - b * 46;
        if (bx <= -48 || bx >= W + 10) continue;
        this.rect(bx, 193, 42, 4, [236, 198, 72]);
        this.rect(bx, 189, 42, 1, [194, 152, 46]);
        this.rect(bx, 190, 2, 3, [236, 198, 72]);
        this.rect(bx + 40, 190, 2, 3, [236, 198, 72]);
        this.rect(bx + 1, 188, 40, 1, [148, 156, 164]);
        for (let px = bx + 7; px < bx + 38; px += 7) {
          this.rect(px, 190, 2, 3, [246, 238, 206]);
        }
        if (b === 0) {
          this.rect(bx + 41, 194, 2, 2, [255, 242, 168]);
        } else {
          this.rect(bx + 42, 191, 4, 5, [48, 52, 58]);
          this.rect(bx + 10, 191, 2, 2, [72, 108, 148]);
          this.rect(bx + 25, 191, 2, 2, [214, 112, 92]);
        }
      }

      // Teal Wooden Station House & Bus Stop Shelter
      this.rect(144, 181, 24, 17, [68, 148, 152]);
      this.rect(142, 177, 28, 4, [44, 96, 104]);
      this.rect(152, 186, 8, 5, (night > 0.35 || this.isLanternOn()) ? [255, 224, 130] : [132, 186, 212]);
      this.rect(176, 186, 18, 2, [192, 102, 64]);
      this.rect(177, 188, 1, 10, [110, 78, 52]);
      this.rect(192, 188, 1, 10, [110, 78, 52]);
      this.rect(180, 195, 10, 3, [146, 104, 68]);

      // Distant Coastal Lighthouse (right), Hillside Library (right-mid) & Blue-Roof House (left) on unified map
      this.rect(392, 168, 8, 20, [242, 246, 250]);
      this.rect(392, 174, 8, 5, [206, 62, 54]);
      this.rect(393, 164, 6, 4, (night > 0.35 || this.isLanternOn()) ? [255, 232, 128] : [250, 210, 120]);
      this.rect(392, 162, 8, 2, [206, 62, 54]);
      // Hillside Library silhouette in 2D
      this.rect(344, 179, 34, 19, [238, 234, 222]);
      this.rect(342, 174, 38, 5, [104, 114, 126]);
      this.rect(343, 182, 36, 3, [196, 114, 78]);
      this.rect(352, 185, 18, 13, [76, 62, 52]);
      // West coastal house
      this.rect(24, 178, 28, 18, [238, 242, 246]);
      this.rect(22, 172, 32, 6, [42, 94, 172]);
      // Sakura Vending Corner & Sakura tree in 2D
      this.rect(84, 182, 32, 16, [72, 58, 50]);
      this.rect(82, 177, 36, 5, [32, 118, 122]);
      this.rect(87, 185, 7, 11, [92, 194, 210]);
      this.rect(96, 185, 7, 11, [232, 108, 124]);
      this.rect(105, 185, 9, 8, [252, 244, 214]);
      this.rect(114, 164, 16, 14, [248, 174, 204]);
      this.rect(120, 178, 3, 20, [92, 64, 44]);
      // Seaside Bakery (2-story turquoise + orange awning) & white blossom tree in 2D
      this.rect(392, 168, 30, 30, [44, 166, 184]);
      this.rect(390, 164, 34, 4, [34, 132, 148]);
      this.rect(398, 171, 16, 7, [242, 236, 222]);
      this.rect(390, 182, 34, 3, [226, 98, 54]);
      this.rect(409, 186, 8, 12, [218, 88, 46]);
      this.rect(384, 160, 14, 12, [246, 248, 242]);
      // Extra distant town house silhouette
      this.rect(58, 181, 20, 15, [244, 226, 188]);
      this.rect(56, 177, 24, 4, [186, 88, 62]);
      // 2D NPCs outside houses & shops (Aoi, Mina, Shiori, Kenta)
      const draw2dNpc = (nx, ny, outfit, hair) => {
        this.rect(nx, ny - 6, 3, 2, hair);
        this.rect(nx, ny - 4, 3, 2, [242, 200, 162]);
        this.rect(nx, ny - 2, 3, 4, outfit);
      };
      draw2dNpc(36, 196, [74, 138, 152], [36, 28, 26]);   // Aoi by West house
      draw2dNpc(111, 198, [214, 96, 120], [31, 27, 36]);  // Mina by Vending Corner
      draw2dNpc(358, 198, [90, 123, 110], [44, 32, 30]);  // Shiori by Library
      draw2dNpc(402, 198, [216, 122, 74], [58, 42, 36]);  // Kenta by Seaside Bakery

      for (let x = 0; x < W; x++) {
        const ridge = 200 + Math.round(Math.sin(x * 0.022) * 1.5 + Math.cos(x * 0.055) * 0.8);
        for (let y = ridge; y < H; y++) {
          const depth = (y - ridge) / (H - ridge);
          if (isGhibli) {
            this.px(x, y, lerpRgb(pal.grassLight, pal.grassBack, depth));
            continue;
          }
          const b = (BAYER4[y & 3][x & 3] - 7.5) / 36;
          let rgb;
          if (depth + b < 0.22) {
            rgb = pal.grassLight;
          } else if (depth + b < 0.68) {
            rgb = pal.grassMid;
          } else {
            rgb = pal.grassBack;
          }
          this.px(x, y, rgb);
        }
      }

      if (pal.nightFactor > 0.25) {
        for (const hl of this.horizonLights) {
          this.pxAlpha(hl.x, hl.y, [255, 208, 122], pal.nightFactor * 0.72);
        }
      }

      if (pal.puddleAlpha > 0.05) {
        const puddles = [
          { x: 105, y: 215, w: 32, h: 4 },
          { x: 212, y: 212, w: 46, h: 5 },
          { x: 318, y: 218, w: 28, h: 4 }
        ];
        for (const pd of puddles) {
          for (let dy = 0; dy < pd.h; dy++) {
            const span = dy === 0 || dy === pd.h - 1 ? pd.w - 6 : pd.w;
            const startX = pd.x + ((pd.w - span) >> 1);
            for (let dx = 0; dx < span; dx++) {
              const shimmer = ((dx + Math.floor(windPhase * 2)) % 9 === 0) ? 0.55 : 0.3;
              this.pxAlpha(startX + dx, pd.y + dy, pal.skyStops[3], shimmer * pal.puddleAlpha);
            }
          }
        }
      }

      this.rect(198 + OX, 202, 46, 3, pal.grassDark);
      this.rect(250 + OX, 202, 86, 4, pal.grassDark);
      this.rect(344 + OX, 202, 28, 3, pal.grassDark);
    }

    _gradeProp(rgb, pal) {
      let c = rgb;
      if (this.artStyle === 'ghibi') {
        c = lerpRgb(c, [255, 246, 224], 0.12);
      }
      if (pal.ambientWeight <= 0.001) return c;
      return lerpRgb(c, pal.ambientNight, pal.ambientWeight);
    }

    _drawPierScene(pal, t, lanternOn) {
      // Pier wooden railings
      this.hline(146, 294, 195, pal.woodHi);
      for (let px = 148; px <= 294; px += 24) {
        this.rect(px, 195, 2, 12, pal.woodDark);
      }
      // Seaside Matcha & Takoyaki Kiosk
      this.rect(198, 172, 46, 28, pal.redPanel);
      this.rect(196, 170, 50, 3, pal.woodHi);
      this.rect(195, 152, 52, 6, pal.woodMid);
      this.rect(200, 158, 2, 14, pal.woodDark);
      this.rect(240, 158, 2, 14, pal.woodDark);
      draw2DPixelText((x, y, c) => this.px(x, y, c), 'PIER TEA', 221, 178, this._gradeProp([255, 244, 214], pal));

      // Red & White Coastal Lighthouse (right horizon)
      this.rect(342, 154, 12, 34, [242, 246, 250]);
      this.rect(342, 162, 12, 8, [206, 62, 54]);
      this.rect(344, 148, 8, 6, (pal.nightFactor > 0.35 || lanternOn) ? [255, 232, 128] : [250, 210, 120]);
      this.rect(342, 145, 12, 3, [206, 62, 54]);

      // Bobbing Fishing Boat (left ocean)
      const bob = Math.round(Math.sin(t * 1.8) * 1.5);
      this.rect(68, 214 + bob, 26, 6, pal.woodMid);
      this.rect(75, 208 + bob, 10, 6, [242, 246, 250]);
    }

    _drawBicycle(pal, lanternOn, t) {
      const rim = this._gradeProp([38, 44, 48], pal);
      const spoke = this._gradeProp([138, 152, 160], pal);
      const tire = this._gradeProp([28, 32, 36], pal);
      const basket = this._gradeProp([74, 52, 36], pal);
      const basketHi = this._gradeProp([110, 80, 56], pal);
      const seat = this._gradeProp([66, 42, 28], pal);

      const wheels = [
        [204 + OX, 193],
        [235 + OX, 193]
      ];
      for (const [wx, wy] of wheels) {
        this.line(wx - 8, wy, wx + 8, wy, spoke);
        this.line(wx, wy - 8, wx, wy + 8, spoke);
        this.line(wx - 6, wy - 6, wx + 6, wy + 6, spoke);
        this.line(wx - 6, wy + 6, wx + 6, wy - 6, spoke);
        this.circleOutline(wx, wy, 9, rim);
        this.circleOutline(wx, wy, 10, tire);
        this.rect(wx - 1, wy - 1, 3, 3, rim);
      }

      this.line(195 + OX, 184, 211 + OX, 181, pal.bikeDark);
      this.rect(196 + OX, 179, 15, 2, pal.bikeDark);
      this.rect(196 + OX, 171, 14, 8, basket);
      this.hline(197 + OX, 209 + OX, 171, basketHi);
      for (let x = 198 + OX; x <= 208 + OX; x += 3) {
        this.line(x, 172, x, 178, this._gradeProp([52, 36, 24], pal));
      }

      this.line(204 + OX, 193, 217 + OX, 193, pal.bikeDark);
      this.line(204 + OX, 192, 213 + OX, 180, pal.bikeMid);
      this.line(217 + OX, 193, 213 + OX, 176, pal.bikeMid);
      this.line(218 + OX, 193, 214 + OX, 176, pal.bikeHi);
      this.line(217 + OX, 192, 230 + OX, 179, pal.bikeMid);
      this.line(214 + OX, 184, 229 + OX, 178, pal.bikeHi);
      this.line(229 + OX, 174, 235 + OX, 193, pal.bikeHi);
      this.line(228 + OX, 174, 234 + OX, 193, pal.bikeDark);

      this.circleFilled(217 + OX, 193, 2, rim);
      this.line(217 + OX, 193, 220 + OX, 197, rim);
      this.hline(218 + OX, 222 + OX, 197, tire);

      this.rect(209 + OX, 174, 7, 2, seat);
      this.hline(210 + OX, 214 + OX, 173, basketHi);
      this.line(229 + OX, 174, 227 + OX, 169, this._gradeProp([180, 190, 195], pal));
      this.hline(224 + OX, 228 + OX, 169, tire);

      const bellFlash = this.bellRingTimer > 0 && Math.sin(t * 28) > 0;
      this.rect(226 + OX, 167, 2, 2, bellFlash ? [255, 240, 130] : this._gradeProp([205, 214, 222], pal));

      this.rect(231 + OX, 174, 10, 7, this._gradeProp([48, 56, 60], pal));
      this.rect(232 + OX, 175, 8, 5, this._gradeProp([76, 86, 92], pal));
      this.hline(231 + OX, 240 + OX, 174, this._gradeProp([150, 160, 166], pal));

      if (pal.snowCover > 0.15) {
        const snowRgb = lerpRgb(pal.grassLight, [240, 248, 255], 0.55);
        this.hline(197 + OX, 209 + OX, 170, snowRgb);
        this.hline(210 + OX, 215 + OX, 172, snowRgb);
        this.hline(232 + OX, 240 + OX, 173, snowRgb);
      }

      if (lanternOn) {
        this.pxAlpha(235 + OX, 184, [255, 200, 110], 0.35);
      }
    }

    _drawShopOwner(pal, t, lanternOn) {
      const bob = Math.sin(t * 2.6) > 0.3 ? 1 : 0;
      const leanX = this.owner.action === 'pour' ? -2 : (this.owner.action === 'wipe' ? Math.round(Math.sin(t * 7) * 2) : 0);
      const ox = 294 + OX + leanX;
      const oy = 136 + bob;

      const skin = this._gradeProp([238, 192, 152], pal);
      const skinShade = this._gradeProp([206, 154, 118], pal);
      const hair = this._gradeProp([36, 28, 26], pal);
      const coat = this._gradeProp([44, 68, 92], pal);
      const coatHi = this._gradeProp([66, 96, 126], pal);
      const apron = this._gradeProp([232, 224, 202], pal);
      const headband = this._gradeProp([245, 242, 232], pal);

      this.rect(ox - 4, oy + 10, 9, 16 - bob, coat);
      this.line(ox - 4, oy + 11, ox - 4, oy + 24 - bob, coatHi);
      this.rect(ox - 3, oy + 14, 7, 12 - bob, apron);
      if (pal.snowCover > 0.3) {
        this.rect(ox - 3, oy + 10, 7, 3, this._gradeProp([196, 68, 56], pal));
      }

      this.rect(ox - 3, oy, 7, 9, skin);
      this.hline(ox - 3, ox + 3, oy + 8, skinShade);
      this.rect(ox - 3, oy, 7, 3, hair);
      this.hline(ox - 3, ox + 3, oy + 2, headband);
      this.px(ox + 4, oy + 2, headband);
      this.px(ox + 5, oy + 3, headband);

      if (this.owner.blinkTimer > 0) {
        this.px(ox - 2, oy + 5, hair);
        this.px(ox + 1, oy + 5, hair);
      } else {
        this.hline(ox - 2, ox - 1, oy + 5, skinShade);
        this.hline(ox + 1, ox + 2, oy + 5, skinShade);
      }

      if (this.owner.action === 'wave') {
        const waveY = Math.sin(t * 10) > 0 ? -1 : 0;
        this.line(ox - 4, oy + 13, ox - 7, oy + 8 + waveY, coat);
        this.rect(ox - 8, oy + 6 + waveY, 2, 2, skin);
      } else if (this.owner.action === 'pour') {
        this.line(ox - 4, oy + 13, ox - 9, oy + 16, coat);
        this.rect(ox - 10, oy + 16, 2, 2, skin);
      } else if (this.owner.action === 'wipe') {
        this.line(ox - 4, oy + 14, ox - 7, oy + 20, coat);
        this.rect(ox - 8, oy + 20, 3, 2, [242, 240, 232]);
      } else {
        this.rect(ox - 5, oy + 13, 2, 6, coatHi);
        this.rect(ox + 4, oy + 13, 2, 6, coat);
      }

      if (lanternOn) {
        this.pxAlpha(ox - 2, oy + 5, [255, 210, 125], 0.25);
        this.pxAlpha(ox - 1, oy + 15, [255, 200, 110], 0.3);
      }
    }

    _drawStall(pal, t, windPhase, lanternOn) {
      const darkWood = pal.woodDeep;
      const post = pal.woodDark;
      const postHi = pal.woodMid;

      for (const wx of [264 + OX, 316 + OX]) {
        this.circleFilled(wx, 199, 7, this._gradeProp([38, 30, 24], pal));
        this.circleOutline(wx, 199, 7, this._gradeProp([22, 18, 15], pal));
        this.line(wx - 5, 199, wx + 5, 199, this._gradeProp([78, 62, 48], pal));
        this.line(wx, 194, wx, 204, this._gradeProp([78, 62, 48], pal));
        this.rect(wx - 1, 198, 3, 3, this._gradeProp([120, 100, 80], pal));
      }

      const interiorDark = this._gradeProp([34, 46, 48], pal);
      const interiorMid = this._gradeProp([48, 63, 64], pal);
      this.rect(252 + OX, 128, 78, 35, interiorDark);
      this.rect(294 + OX, 130, 34, 32, interiorMid);
      this.rect(311 + OX, 136, 13, 16, pal.redPanel);
      this.rect(313 + OX, 139, 9, 1, this._gradeProp([240, 225, 195], pal));
      this.rect(314 + OX, 142, 7, 1, this._gradeProp([240, 225, 195], pal));
      this.rect(313 + OX, 145, 8, 1, this._gradeProp([240, 225, 195], pal));

      const lanternX = 271 + OX;
      const lanternY = 136;
      if (lanternOn) {
        const flicker = 0.92 + 0.08 * Math.sin(t * 7.5);
        const glowR = pal.nightFactor > 0.5 ? 60 : 46;
        const glowPower = pal.nightFactor > 0.5 ? 0.78 : 0.62;
        for (let dy = -glowR; dy <= glowR; dy++) {
          for (let dx = -glowR; dx <= glowR; dx++) {
            const gx = lanternX + dx;
            const gy = lanternY + dy;
            if (gx < 230 + OX || gx > 350 + OX || gy < 122 || gy > 214) continue;
            const dist = Math.hypot(dx, dy);
            if (dist < glowR) {
              const falloff = Math.pow(1 - dist / glowR, 1.55) * glowPower * flicker;
              this.pxAlpha(gx, gy, [255, 184, 77], falloff);
            }
          }
        }
      }

      this._drawShopOwner(pal, t, lanternOn);

      this.rect(255 + OX, 152, 9, 10, this._gradeProp([158, 204, 198], pal));
      this.rect(256 + OX, 154, 7, 7, this._gradeProp([104, 156, 142], pal));
      this.rect(256 + OX, 151, 7, 2, this._gradeProp([82, 128, 92], pal));
      this.px(257 + OX, 155, this._gradeProp([235, 250, 248], pal));

      this.rect(266 + OX, 157, 7, 5, this._gradeProp([196, 184, 162], pal));
      this.hline(266 + OX, 272 + OX, 157, this._gradeProp([232, 224, 206], pal));
      this.hline(267 + OX, 271 + OX, 155, this._gradeProp([214, 198, 174], pal));

      this.rect(277 + OX, 154, 9, 8, this._gradeProp([168, 94, 62], pal));
      this.hline(279 + OX, 283 + OX, 153, this._gradeProp([196, 122, 86], pal));
      this.px(280 + OX, 152, this._gradeProp([80, 56, 40], pal));
      this.line(286 + OX, 156, 288 + OX, 154, this._gradeProp([168, 94, 62], pal));

      this.rect(291 + OX, 154, 13, 8, pal.woodMid);
      this.rect(292 + OX, 155, 11, 6, pal.woodDark);
      this.rect(294 + OX, 150, 4, 4, this._gradeProp([214, 158, 96], pal));
      this.rect(300 + OX, 151, 3, 3, this._gradeProp([134, 176, 142], pal));
      this.rect(307 + OX, 153, 8, 9, this._gradeProp([194, 136, 94], pal));
      this.rect(317 + OX, 155, 6, 7, this._gradeProp([118, 150, 124], pal));

      if (this.player.hasCup || this.teaServedTimer > 0) {
        this.rect(251 + OX, 159, 3, 3, this._gradeProp([240, 232, 212], pal));
        this.pxAlpha(252 + OX, 157 - Math.round((t * 3) % 3), [245, 250, 255], 0.55);
      }

      if (this.targetSeason === 'winter' || this.targetSeason === 'autumn' || lanternOn || this.owner.action === 'pour') {
        const spoutX = 288 + OX;
        const spoutY = 152;
        for (const s of this.steam) {
          const sy = Math.round(spoutY - s.age * 19);
          const sx = Math.round(spoutX + Math.sin(s.age * 6 + t * 2.5) * 2.2 + s.xOff);
          const alpha = (1 - s.age) * 0.55;
          this.pxAlpha(sx, sy, [245, 250, 255], alpha);
          if (s.age > 0.3) this.pxAlpha(sx + 1, sy, [245, 250, 255], alpha * 0.6);
        }
      }

      this.line(lanternX, 128, lanternX, 131, darkWood);
      if (lanternOn) {
        this.rect(lanternX - 3, 131, 7, 10, [255, 168, 56]);
        this.rect(lanternX - 2, 132, 5, 8, [255, 224, 125]);
        this.rect(lanternX - 1, 134, 3, 4, [255, 250, 215]);
        this.hline(lanternX - 2, lanternX + 2, 131, [90, 48, 28]);
        this.hline(lanternX - 2, lanternX + 2, 140, [90, 48, 28]);
      } else {
        this.rect(lanternX - 3, 131, 7, 10, this._gradeProp([214, 198, 168], pal));
        this.rect(lanternX - 2, 132, 5, 8, this._gradeProp([238, 226, 200], pal));
        this.hline(lanternX - 2, lanternX + 2, 131, this._gradeProp([90, 66, 46], pal));
        this.hline(lanternX - 2, lanternX + 2, 140, this._gradeProp([90, 66, 46], pal));
      }

      const tags = [
        { x: 256 + OX, w: 6, h: 10, c: this._gradeProp([188, 78, 56], pal), phase: 0.2 },
        { x: 281 + OX, w: 6, h: 9, c: this._gradeProp([198, 186, 132], pal), phase: 1.1 },
        { x: 294 + OX, w: 6, h: 10, c: this._gradeProp([132, 158, 130], pal), phase: 2.0 },
        { x: 306 + OX, w: 6, h: 9, c: this._gradeProp([168, 154, 128], pal), phase: 2.9 }
      ];
      for (const tg of tags) {
        const sway = Math.round(Math.sin(windPhase + tg.phase) * (pal.windAmp * 0.38));
        this.line(tg.x + 2, 128, tg.x + 2 + sway, 130, darkWood);
        this.rect(tg.x + sway, 130, tg.w, tg.h, tg.c);
        const ink = this._gradeProp([46, 38, 32], pal);
        this.hline(tg.x + sway + 1, tg.x + sway + tg.w - 2, 133, ink);
        this.hline(tg.x + sway + 1, tg.x + sway + tg.w - 2, 136, ink);
      }

      this.rect(252 + OX, 166, 78, 27, pal.redPanel);
      this.hline(252 + OX, 329 + OX, 166, pal.redShade);
      this.hline(252 + OX, 329 + OX, 167, pal.redShade);
      for (let px = 258 + OX; px < 328 + OX; px += 6) {
        this.line(px, 166, px, 192, pal.redShade);
      }

      this._drawPoster(271 + OX, 170, ['HOT', 'TEA'], this._gradeProp([242, 237, 224], pal), this._gradeProp([38, 30, 26], pal), this._gradeProp([164, 48, 36], pal), pal);
      this._drawPoster(294 + OX, 170, ['HOT', 'FOOD'], this._gradeProp([236, 230, 214], pal), this._gradeProp([38, 30, 26], pal), this._gradeProp([164, 48, 36], pal), pal);

      this.rect(248 + OX, 127, 4, 70, post);
      this.line(249 + OX, 128, 249 + OX, 196, postHi);
      this.rect(330 + OX, 127, 4, 70, post);
      this.line(331 + OX, 128, 331 + OX, 196, postHi);
      this.rect(246 + OX, 162, 90, 4, postHi);
      this.hline(246 + OX, 335 + OX, 162, pal.woodHi);
      this.hline(246 + OX, 335 + OX, 165, darkWood);
      this.rect(248 + OX, 193, 86, 4, post);
      this.hline(248 + OX, 333 + OX, 196, darkWood);

      const vineSway = Math.round(Math.sin(windPhase * 0.9) * 0.8);
      this.rect(322 + OX + vineSway, 158, 9, 4, pal.leafMid);
      this.rect(325 + OX + vineSway, 161, 8, 4, pal.leafHi);
      this.rect(327 + OX + vineSway, 164, 5, 3, pal.leafDark);

      this.rect(329 + OX, 94, 2, 24, pal.woodMid);
      this.line(330 + OX, 94, 330 + OX, 117, pal.woodDark);

      this.hline(225 + OX, 237 + OX, 125, pal.woodMid);
      this.hline(225 + OX, 237 + OX, 126, pal.woodDark);
      this.rect(236 + OX, 125, 108, 4, darkWood);

      for (let y = 114; y <= 125; y++) {
        const inset = Math.round(((125 - y) / 11) * 5);
        const rx0 = 234 + OX + inset;
        const rx1 = 345 + OX - inset;
        for (let x = rx0; x <= rx1; x++) {
          const seam = x % 4 === 0;
          let rgb = seam ? pal.woodDark : (y < 118 ? pal.woodHi : pal.woodMid);
          if (y === 125) rgb = darkWood;
          this.px(x, y, rgb);
        }
      }
      this.hline(239 + OX, 340 + OX, 113, pal.woodDark);
      this.hline(240 + OX, 339 + OX, 114, pal.woodHi);

      // Pixel Roof Signboard centered on eaves
      this.rect(263 + OX, 120, 54, 9, this._gradeProp([46, 29, 19], pal));
      this.hline(263 + OX, 316 + OX, 120, this._gradeProp([224, 168, 84], pal));
      this.hline(263 + OX, 316 + OX, 128, this._gradeProp([224, 168, 84], pal));
      this.px(263 + OX, 124, this._gradeProp([224, 168, 84], pal));
      this.px(316 + OX, 124, this._gradeProp([224, 168, 84], pal));
      draw2DPixelText((x, y, c) => this.px(x, y, c), 'YATAI TEA', 290 + OX, 122, this._gradeProp([255, 244, 214], pal));

      if (pal.snowCover > 0.1) {
        const snowTop = this._gradeProp([248, 252, 255], pal);
        const snowShade = this._gradeProp([205, 224, 242], pal);
        for (let x = 237 + OX; x <= 342 + OX; x++) {
          const wave = Math.round(Math.sin(x * 0.25) * 1);
          const capBottom = 118 + wave;
          for (let y = 112; y <= capBottom; y++) {
            this.px(x, y, y >= capBottom - 1 ? snowShade : snowTop);
          }
          if (x % 11 === 0 && x > 240 + OX && x < 338 + OX) {
            this.line(x, 126, x, 128 + (x % 3), snowShade);
          }
        }
      }

      if (pal.puddleAlpha > 0.2) {
        for (let x = 244 + OX; x < 336 + OX; x += 9) {
          this.pxAlpha(x, 117, [200, 225, 245], 0.45);
        }
      }
    }

    _drawWindChime(pal, t, windPhase) {
      const cx = 242 + OX;
      const cy = 128;
      const ringBoost = this.chimeRingTimer > 0 ? Math.sin(t * 16) * 2.2 : 0;
      const sway = Math.round(Math.sin(windPhase * 1.4) * (pal.windAmp * 0.55) + ringBoost);

      this.line(cx, cy, cx, cy + 2, pal.woodDeep);
      const glass = this._gradeProp([152, 224, 238], pal);
      const glassHi = this._gradeProp([232, 252, 255], pal);
      this.rect(cx - 2, cy + 2, 5, 4, glass);
      this.px(cx - 1, cy + 3, glassHi);
      const paper = this._gradeProp([236, 98, 86], pal);
      this.line(cx, cy + 6, cx + sway, cy + 8, pal.woodDark);
      this.rect(cx + sway - 1, cy + 8, 2, 6, paper);
    }

    _drawBench(pal, lanternOn) {
      const bx = 236 + OX;
      const by = 194;
      this.rect(bx, by, 13, 3, pal.woodHi);
      this.hline(bx, bx + 12, by + 2, pal.woodDark);
      this.rect(bx + 2, by + 3, 2, 7, pal.woodDark);
      this.rect(bx + 9, by + 3, 2, 7, pal.woodDark);
      if (lanternOn) {
        this.pxAlpha(bx + 10, by, [255, 200, 115], 0.3);
      }
    }

    _drawPoster(x0, y0, lines, bgRgb, inkRgb, accentRgb, pal) {
      const w = 19;
      const h = 19;
      this.rect(x0, y0, w, h, bgRgb);
      this.line(x0 + w, y0 + 1, x0 + w, y0 + h, this._gradeProp([110, 34, 26], pal));
      draw2DPixelText((x, y, c) => this.px(x, y, c), lines[0], x0 + 9, y0 + 3, accentRgb);
      draw2DPixelText((x, y, c) => this.px(x, y, c), lines[1], x0 + 9, y0 + 10, inkRgb);
      this.rect(x0 + w - 4, y0 + h - 3, 2, 2, this._gradeProp([194, 58, 42], pal));
    }

    _drawBannerAndPots(pal, t, windPhase) {
      const poleX = 342 + OX;
      this.rect(poleX, 123, 2, 81, pal.woodMid);
      this.line(poleX + 1, 123, poleX + 1, 203, pal.woodDark);
      this.hline(poleX, poleX + 26, 125, pal.woodMid);
      this.hline(poleX, poleX + 26, 126, pal.woodDark);

      const bannerX = 344 + OX;
      const bannerY = 128;
      const bw = 23;
      const bh = 46;

      // Pre-render crisp pixel sign layout onto a 23x46 grid so letters wave naturally with the cloth
      const inkMain = pal.bannerInk;
      const inkRed = this._gradeProp([164, 48, 36], pal);
      const stampRed = this._gradeProp([194, 58, 42], pal);
      const textMask = new Array(bw * bh).fill(null);
      const setMask = (tx, ty, col) => {
        if (tx >= 1 && tx < bw - 1 && ty >= 1 && ty < bh - 1) textMask[ty * bw + tx] = col;
      };
      draw2DPixelText(setMask, 'YATAI', 11, 5, inkMain);
      draw2DPixelText(setMask, 'FOOD', 11, 14, inkRed);
      draw2DPixelText(setMask, '&', 11, 22, inkMain);
      draw2DPixelText(setMask, 'TEA', 11, 30, inkRed);
      for (let sy = 38; sy <= 41; sy++) {
        for (let sx = 9; sx <= 12; sx++) setMask(sx, sy, stampRed);
      }

      for (let ry = 0; ry < bh; ry++) {
        const anchor = Math.min(1, ry / 14);
        const wave = Math.sin(windPhase * 1.35 - ry * 0.16) * pal.windAmp * anchor;
        const shift = Math.round(wave);

        if (ry % 11 === 3) {
          this.hline(poleX + 1, bannerX + shift, bannerY + ry, pal.woodDark);
        }

        for (let rx = 0; rx < bw; rx++) {
          const gx = bannerX + rx + shift;
          const gy = bannerY + ry;
          const isEdge = rx === 0 || rx === bw - 1 || ry === bh - 1;
          const fold = Math.cos(windPhase * 1.35 - ry * 0.16);
          let rgb = fold < -0.25 && rx > 1 && rx < bw - 1 ? pal.bannerShade : pal.bannerBg;
          const textCol = textMask[ry * bw + rx];
          if (textCol && !isEdge) rgb = textCol;
          if (isEdge) rgb = pal.bannerShade;
          this.px(gx, gy, rgb);
        }
      }

      this._drawPottedPlant(231 + OX, 195, 11, 9, pal, windPhase, 0.3, 1.0);
      this._drawPottedPlant(345 + OX, 194, 12, 10, pal, windPhase, 1.5, 1.15);
      this._drawPottedPlant(360 + OX, 197, 9, 7, pal, windPhase, 2.4, 0.8);

      // Blue Hydrangea (Ajisai) clusters along the coastal meadow
      for (const [hx, hy] of [[68, 202], [116, 204], [386, 202]]) {
        this.circleFilled(hx, hy, 5, pal.leafMid);
        this.circleFilled(hx - 2, hy - 1, 2, [104, 162, 238]);
        this.circleFilled(hx + 2, hy - 2, 2, [148, 198, 248]);
        this.px(hx, hy + 1, [132, 118, 222]);
      }
    }

    _drawPottedPlant(px, py, pw, ph, pal, windPhase, phaseOff, scale) {
      this.rect(px - 1, py, pw + 2, 2, pal.potHi);
      for (let dy = 2; dy < ph; dy++) {
        const inset = dy > ph - 3 ? 2 : 1;
        for (let dx = inset; dx < pw - inset; dx++) {
          const rgb = dx === inset ? pal.potHi : (dx >= pw - inset - 2 ? pal.potDark : pal.potMid);
          this.px(px + dx, py + dy, rgb);
        }
      }

      const sway = Math.round(Math.sin(windPhase + phaseOff) * (pal.windAmp * 0.35));
      const cx = px + (pw >> 1) + sway;
      const topY = py - Math.round(8 * scale);
      const puffs = [
        { dx: -3, dy: 4, r: Math.round(4 * scale), c: pal.leafDark },
        { dx: 3, dy: 4, r: Math.round(4 * scale), c: pal.leafDark },
        { dx: 0, dy: 2, r: Math.round(5 * scale), c: pal.leafMid },
        { dx: -2, dy: 0, r: Math.round(3 * scale), c: pal.leafHi },
        { dx: 2, dy: 1, r: Math.round(3 * scale), c: pal.leafHi }
      ];
      for (const p of puffs) {
        this.circleFilled(cx + p.dx, topY + p.dy, Math.max(2, p.r), p.c);
      }

      if (pal.snowCover > 0.2) {
        const snowRgb = lerpRgb(pal.grassLight, [240, 248, 255], 0.55);
        this.hline(cx - 3, cx + 2, topY - 2, snowRgb);
      }
    }

    _drawAvatar(person, pal, t, options) {
      const profile = person.profile || {};
      const gender = profile.gender || 'neutral';
      const baseJacket = hexToRgb(profile.outfitColor || '#4a8a98');
      const baseHair = hexToRgb(profile.hairColor || '#241c1a');

      const cx = Math.round(person.x);
      const footY = Math.round(person.y);
      const dir = person.dir >= 0 ? 1 : -1;
      const walking = Boolean(person.walking);
      const sitting = Boolean(person.sitting);

      const stride = walking ? Math.round(Math.sin(person.walkPhase || 0) * 2.2) : 0;
      const bob = walking ? (Math.abs(Math.cos(person.walkPhase || 0)) > 0.7 ? -1 : 0) : (sitting ? 0 : (Math.sin(t * 2 + cx) > 0.65 ? -1 : 0));

      const skin = this._gradeProp([236, 188, 148], pal);
      const hair = this._gradeProp(baseHair, pal);
      const jacket = this._gradeProp(baseJacket, pal);
      const jacketShade = this._gradeProp(lerpRgb(baseJacket, [16, 18, 26], 0.28), pal);
      const pants = this._gradeProp([46, 54, 68], pal);
      const shoes = this._gradeProp([32, 28, 30], pal);

      if (!sitting) {
        this.rect(cx - 4, footY, 9, 2, pal.grassDark);
        this.rect(cx - 2 + stride, footY - 6, 2, 6, pants);
        this.rect(cx + 1 - stride, footY - 6, 2, 6, pants);
        this.px(cx - 2 + stride + (dir > 0 ? 1 : 0), footY - 1, shoes);
        this.px(cx + 1 - stride + (dir > 0 ? 1 : 0), footY - 1, shoes);
      } else {
        this.rect(cx - 2, footY - 5, 4, 3, pants);
        this.rect(cx + 1, footY - 4, 2, 4, pants);
        this.px(cx + 2, footY - 1, shoes);
      }

      const topY = sitting ? footY - 13 : footY - 15 + bob;
      if (gender === 'masculine') {
        this.rect(cx - 4, topY, 9, 8, jacket);
        this.hline(cx - 3, cx + 3, topY + 8, jacketShade);
      } else if (gender === 'feminine') {
        this.rect(cx - 3, topY, 7, 6, jacket);
        this.rect(cx - 4, topY + 6, 9, 4, jacketShade);
      } else {
        this.rect(cx - 3, topY, 7, 9, jacket);
        this.hline(cx - 3, cx + 3, topY + 8, jacketShade);
      }

      const armSwing = walking ? -stride : 0;
      const isWave = person.emote === 'wave';
      const isCalm = person.emote === 'calm';
      const waveOsc = isWave ? Math.round(Math.sin(t * 10) * 1.5) : 0;
      const sipOff = person.emote === 'tea' && Math.sin(t * 3.5) > 0.35 ? -1 : 0;

      this.line(cx - 4, topY + 2, cx - 4 + (isCalm ? 1 : armSwing), topY + (isCalm ? 6 : 7), jacket);
      if (isWave) {
        this.line(cx + 4, topY + 2, cx + 5 + waveOsc, topY - 4, jacket);
        this.px(cx + 5 + waveOsc, topY - 5, skin);
      } else if (options.hasCup) {
        this.line(cx + 4, topY + 2 + sipOff, cx + 5, topY + 5 + sipOff, jacket);
        this.rect(cx + 5, topY + 3 + sipOff, 2, 3, [242, 232, 212]);
        this.pxAlpha(cx + 6, topY + 1 + sipOff - Math.round((t * 3) % 3), [245, 250, 255], 0.65);
      } else {
        this.line(cx + 4, topY + 2, cx + 4 - (isCalm ? 1 : armSwing), topY + (isCalm ? 6 : 7), jacket);
      }

      const headY = topY - 7;
      const pYaw = Number.isFinite(person.yaw) ? person.yaw : (dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
      const cosYaw = Math.cos(pYaw);
      const view2D = (!sitting && cosYaw > 0.65) ? 'back' : ((!sitting && cosYaw < -0.65) ? 'front' : 'side');

      if (view2D === 'back') {
        this.rect(cx - 3, headY - 1, 7, 7, hair);
        if (gender === 'feminine') {
          this.rect(cx - 3, headY + 5, 7, 4, hair);
        } else if (gender === 'neutral') {
          this.rect(cx - 3, headY + 5, 7, 1, hair);
        }
      } else if (view2D === 'front') {
        this.rect(cx - 2, headY, 5, 6, skin);
        this.rect(cx - 3, headY - 1, 7, 3, hair);
        if (gender === 'feminine') {
          this.rect(cx - 3, headY + 2, 1, 6, hair);
          this.rect(cx + 3, headY + 2, 1, 6, hair);
        } else if (gender === 'neutral') {
          this.rect(cx - 3, headY + 2, 1, 4, hair);
          this.rect(cx + 3, headY + 2, 1, 4, hair);
        }
        this.px(cx - 1, headY + 3, [30, 26, 24]);
        this.px(cx + 1, headY + 3, [30, 26, 24]);
      } else {
        this.rect(cx - 2, headY, 5, 6, skin);
        this.rect(cx - 3, headY - 1, 7, 3, hair);
        this.rect(dir > 0 ? cx - 3 : cx + 2, headY + 1, 2, 4, hair);
        if (gender === 'feminine') {
          this.rect(cx - 3, headY + 2, 1, 6, hair);
          this.rect(cx + 3, headY + 2, 1, 6, hair);
        } else if (gender === 'neutral') {
          this.rect(cx - 3, headY + 2, 1, 4, hair);
          this.rect(cx + 3, headY + 2, 1, 4, hair);
        }
        this.px(dir > 0 ? cx + 1 : cx - 1, headY + 3, [30, 26, 24]);
      }

      // Hat / Accessory
      let hat = profile.hat || 'auto';
      if (hat === 'auto') {
        if (this.targetSeason === 'winter') hat = 'beanie';
        else if (this.targetSeason === 'summer') hat = 'straw';
        else hat = 'none';
      }

      if (hat === 'beanie') {
        const beanie = this._gradeProp(lerpRgb(baseJacket, [240, 240, 245], 0.35), pal);
        this.rect(cx - 3, headY - 3, 7, 3, beanie);
        this.px(cx, headY - 4, [245, 248, 252]);
        this.rect(cx - 3, topY - 1, 7, 2, beanie);
        this.line(cx - dir * 3, topY, cx - dir * 5, topY + 2, beanie);
      } else if (hat === 'straw') {
        const straw = this._gradeProp([232, 204, 132], pal);
        const ribbon = this._gradeProp([194, 72, 62], pal);
        this.hline(cx - 5, cx + 5, headY, straw);
        this.rect(cx - 3, headY - 3, 6, 3, straw);
        this.hline(cx - 3, cx + 2, headY - 1, ribbon);
      } else if (hat === 'ribbon') {
        const bow = this._gradeProp([236, 98, 128], pal);
        this.rect(cx + (dir > 0 ? -3 : 2), headY - 2, 2, 2, bow);
        this.px(cx + (dir > 0 ? -4 : 4), headY - 1, bow);
      } else if (hat === 'cap') {
        const capCol = this._gradeProp(lerpRgb(baseJacket, [255, 255, 255], 0.25), pal);
        this.rect(cx - 3, headY - 2, 7, 2, capCol);
        this.hline(cx + (dir > 0 ? 1 : -5), cx + (dir > 0 ? 5 : -1), headY, capCol);
      }

      // Winter breath & Rainy umbrella
      if (this.targetSeason === 'winter') {
        const breathCycle = (t * 0.7 + (person.walkPhase || 0) * 0.3) % 1;
        if (breathCycle < 0.45) {
          const bx = cx + dir * (4 + Math.round(breathCycle * 6));
          const by = headY + 3 - Math.round(breathCycle * 4);
          this.pxAlpha(bx, by, [235, 245, 255], (0.45 - breathCycle) * 1.4);
        }
      } else if (this.targetSeason === 'rainy') {
        const umb = this._gradeProp(baseJacket, pal);
        const umbShade = lerpRgb(umb, [20, 25, 35], 0.25);
        const umbY = headY - 8;
        this.line(cx + dir * 2, topY + 2, cx + dir * 2, umbY + 2, [195, 200, 208]);
        this.hline(cx + dir * 2 - 5, cx + dir * 2 + 5, umbY + 2, umbShade);
        this.hline(cx + dir * 2 - 4, cx + dir * 2 + 4, umbY + 1, umb);
        this.hline(cx + dir * 2 - 2, cx + dir * 2 + 2, umbY, umb);
        this.px(cx + dir * 2, umbY - 1, [200, 205, 210]);
      }

      if (options.lanternOn && cx > 190 && cx < 295) {
        this.pxAlpha(cx + 1, topY + 2, [255, 196, 102], 0.32);
      }

      if (isCalm) {
        const bobS = Math.round(Math.sin(t * 3.5));
        this.pxAlpha(cx - 6, headY + 2 + bobS, [255, 224, 128], 0.85);
        this.pxAlpha(cx + 6, headY + 1 - bobS, [178, 245, 210], 0.85);
        this.pxAlpha(cx + 5, topY + 4 + bobS, [255, 224, 128], 0.7);
      }

      if (person.emote && !person.chat) {
        this._drawEmoteBubble(cx, footY - 31, t, person.emote);
      }
    }

    _drawEmoteBubble(x, y, t, kind) {
      const bob = Math.round(Math.sin(t * 4) * 1);
      const bx = x - 5;
      const by = y + bob;
      this.rect(bx + 1, by, 9, 7, [250, 246, 232]);
      this.rect(bx, by + 1, 11, 5, [250, 246, 232]);
      this.px(bx + 4, by + 7, [250, 246, 232]);

      if (kind === 'tea') {
        this.rect(bx + 4, by + 3, 3, 2, [186, 86, 56]);
        this.px(bx + 5, by + 1, [145, 175, 185]);
      } else if (kind === 'calm') {
        this.px(bx + 5, by + 2, [235, 172, 46]);
        this.hline(bx + 4, bx + 6, by + 3, [250, 204, 72]);
        this.px(bx + 5, by + 4, [235, 172, 46]);
      } else if (kind === 'cat') {
        this.rect(bx + 3, by + 2, 2, 2, [214, 76, 86]);
        this.rect(bx + 6, by + 2, 2, 2, [214, 76, 86]);
        this.rect(bx + 4, by + 3, 3, 2, [214, 76, 86]);
        this.px(bx + 5, by + 5, [214, 76, 86]);
      } else if (kind === 'wave') {
        this.rect(bx + 4, by + 2, 3, 3, [224, 152, 82]);
        this.px(bx + 7, by + 2, [224, 152, 82]);
      }
    }

    _drawStallCat(pal, lanternOn) {
      const cx = this.cat.x;
      const cy = this.cat.y;
      const fur = this._gradeProp([242, 236, 222], pal);
      const patch = this._gradeProp([214, 132, 62], pal);
      const dark = this._gradeProp([54, 42, 36], pal);

      this.rect(cx, cy - 5, 5, 5, fur);
      this.rect(cx + 2, cy - 4, 3, 3, patch);
      this.rect(cx, cy - 8, 4, 3, fur);
      this.px(cx, cy - 9, patch);
      this.px(cx + 3, cy - 9, dark);

      if (this.cat.blinkTimer > 0) {
        this.px(cx + 1, cy - 7, dark);
        this.px(cx + 3, cy - 7, dark);
      }

      const tailWag = Math.sin(this.cat.tailPhase) > 0.2 ? 1 : 0;
      this.line(cx + 5, cy - 1, cx + 7, cy - 3 - tailWag, patch);
      this.px(cx + 7, cy - 4 - tailWag, dark);

      if (lanternOn) {
        this.pxAlpha(cx + 1, cy - 4, [255, 196, 102], 0.28);
      }
    }

    _drawPlayersAndCat(pal, t, lanternOn) {
      this._drawStallCat(pal, lanternOn);

      // Depth-sort all real online avatars ("You" + remote players) by Y
      const actors = [{ entity: this.player, isYou: true }];
      for (const peer of this.remotePeersMap.values()) {
        actors.push({ entity: peer, isYou: false });
      }
      actors.sort((a, b) => a.entity.y - b.entity.y);

      for (const item of actors) {
        const ent = item.entity;
        this._drawAvatar(ent, pal, t, {
          hasCup: ent.hasCup || ent.emote === 'tea',
          lanternOn,
          isYou: item.isYou
        });
      }
    }

    _drawForegroundGrassAndParticles(pal, t, windPhase, lanternOn) {
      for (const g of this.grassBlades) {
        const sway = Math.round(Math.sin(windPhase * 1.15 - g.x * 0.05 + g.phase) * (pal.windAmp * 0.65));
        let rgb = g.tone > 0.66 ? pal.grassLight : (g.tone > 0.28 ? pal.grassMid : pal.grassDark);
        if (lanternOn && g.x > 190 && g.x < 292 && g.y < 214) {
          rgb = lerpRgb(rgb, [240, 185, 95], 0.28);
        }
        for (let step = 0; step < g.len; step++) {
          const bend = Math.round((step / g.len) * (g.lean + sway));
          this.px(g.x + bend, g.y - step, rgb);
        }
      }

      if (this.targetSeason === 'spring' || this.targetSeason === 'summer') {
        const springColors = [
          this._gradeProp([255, 198, 218], pal),
          this._gradeProp([255, 245, 210], pal),
          this._gradeProp([250, 158, 192], pal)
        ];
        const summerColors = [
          this._gradeProp([255, 232, 120], pal),
          this._gradeProp([255, 252, 235], pal),
          this._gradeProp([245, 175, 115], pal)
        ];
        const palette = this.targetSeason === 'spring' ? springColors : summerColors;
        const alpha = this.targetSeason === 'spring' ? 0.95 : 0.6;
        for (const f of this.flowers) {
          const c = palette[f.kind];
          this.pxAlpha(f.x, f.y, c, alpha);
          if (this.targetSeason === 'spring') {
            this.pxAlpha(f.x + 1, f.y, c, alpha * 0.8);
          }
        }
      }

      if (pal.nightFactor > 0.25 && (this.targetSeason === 'summer' || this.targetSeason === 'spring')) {
        for (const ff of this.fireflies) {
          const pulse = Math.max(0, Math.sin(t * ff.freq + ff.phase));
          const fx = Math.round(ff.baseX + Math.sin(t * 0.8 + ff.phase) * 9);
          const fy = Math.round(ff.baseY + Math.cos(t * 1.1 + ff.phase) * 5);
          const a = pulse * pal.nightFactor * 0.95;
          if (a > 0.12) {
            this.pxAlpha(fx, fy, [235, 255, 130], a);
            this.pxAlpha(fx + 1, fy, [195, 245, 95], a * 0.4);
          }
        }
      }

      if ((this.targetSeason === 'summer' || this.targetSeason === 'spring') && pal.nightFactor < 0.6) {
        const dayVis = 1 - pal.nightFactor;
        for (const m of this.motes) {
          this.pxAlpha(m.x, m.y, [255, 248, 195], 0.65 * dayVis);
        }
        const wingOpen = Math.sin(t * 14) > 0;
        for (const b of this.butterflies) {
          const bx = Math.round(b.baseX + Math.sin(t * 1.1 + b.phase) * 14);
          const by = Math.round(b.baseY + Math.cos(t * 1.7 + b.phase) * 6);
          if (wingOpen) {
            this.pxAlpha(bx - 1, by, b.color, dayVis);
            this.pxAlpha(bx + 1, by, b.color, dayVis);
            this.pxAlpha(bx, by + 1, [60, 45, 35], dayVis);
          } else {
            this.pxAlpha(bx, by - 1, b.color, dayVis);
            this.pxAlpha(bx, by, b.color, dayVis);
          }
        }
        // Shimmering 2D Dragonflies hovering near meadow & crossing
        for (let i = 0; i < 4; i++) {
          const dx = Math.round(70 + i * 95 + Math.sin(t * (1.7 + i * 0.2) + i) * 18);
          const dy = Math.round(176 + (i & 1) * 12 + Math.cos(t * 2.3 + i) * 4);
          const bodyCol = i % 2 === 0 ? [92, 224, 216] : [244, 178, 76];
          this.pxAlpha(dx, dy, bodyCol, dayVis);
          this.pxAlpha(dx + 1, dy, bodyCol, dayVis);
          if (Math.sin(t * 26 + i) > -0.2) {
            this.pxAlpha(dx, dy - 1, [224, 246, 255], dayVis * 0.85);
          }
        }
      }

      if (this.targetSeason === 'spring') {
        for (const p of this.petals) {
          const rgb = this._gradeProp(p.pink ? [255, 194, 216] : [255, 236, 244], pal);
          this.px(p.x, p.y, rgb);
          this.px(p.x + 1, p.y + (Math.sin(t * 4 + p.phase) > 0 ? 1 : 0), rgb);
        }
      }

      if (this.targetSeason === 'rainy') {
        const rainNear = this._gradeProp([184, 212, 235], pal);
        const rainFar = this._gradeProp([126, 154, 182], pal);
        for (const d of this.rain) {
          const c = d.depth > 0.5 ? rainNear : rainFar;
          const alpha = d.depth > 0.5 ? 0.72 : 0.45;
          for (let step = 0; step < d.len; step++) {
            this.pxAlpha(d.x - step * 0.25, d.y + step, c, alpha);
          }
        }
        for (const sp of this.splashes) {
          const spread = Math.round((0.28 - sp.life) * 14);
          this.pxAlpha(sp.x - spread, sp.y - 1, [205, 228, 245], 0.75);
          this.pxAlpha(sp.x + spread, sp.y - 1, [205, 228, 245], 0.75);
        }
      }

      if (this.targetSeason === 'autumn') {
        const leafColors = [
          this._gradeProp([235, 92, 46], pal),
          this._gradeProp([245, 158, 52], pal),
          this._gradeProp([194, 48, 36], pal)
        ];
        for (const lf of this.leaves) {
          const c = leafColors[lf.colorIdx];
          const x = lf.x | 0;
          const y = lf.y | 0;
          this.px(x, y, c);
          this.px(x + 1, y, c);
          this.px(x, y + 1, c);
        }
      }

      if (this.targetSeason === 'winter') {
        const flakeCol = pal.nightFactor > 0.5 ? [210, 228, 250] : [255, 255, 255];
        for (const fl of this.snow) {
          const x = fl.x | 0;
          const y = fl.y | 0;
          if (fl.big) {
            this.px(x, y, flakeCol);
            this.pxAlpha(x + 1, y, flakeCol, 0.8);
            this.pxAlpha(x, y + 1, flakeCol, 0.8);
          } else {
            this.pxAlpha(x, y, flakeCol, 0.85);
          }
        }
      }
    }

    _drawInteractiveFx() {
      for (const fx of this.fxParticles) {
        const alpha = 1 - fx.age / fx.maxAge;
        const x = Math.round(fx.x);
        const y = Math.round(fx.y);
        if (fx.kind === 'heart') {
          const c = [245, 96, 112];
          this.pxAlpha(x - 1, y, c, alpha);
          this.pxAlpha(x + 1, y, c, alpha);
          this.pxAlpha(x - 1, y + 1, c, alpha);
          this.pxAlpha(x, y + 1, c, alpha);
          this.pxAlpha(x + 1, y + 1, c, alpha);
          this.pxAlpha(x, y + 2, c, alpha);
        } else {
          const c = [255, 236, 130];
          this.pxAlpha(x, y + 2, c, alpha);
          this.pxAlpha(x + 1, y + 2, c, alpha);
          this.pxAlpha(x + 1, y + 1, c, alpha);
          this.pxAlpha(x + 1, y, c, alpha);
          this.pxAlpha(x + 2, y, c, alpha);
        }
      }
    }
  }

  global.PixelSceneRenderer = PixelSceneRenderer;
})(window);
