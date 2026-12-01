/**
 * Procedural Cozy Soundscape (100% Web Audio API, zero external audio assets)
 * Generates soft rain, gentle breeze, warm lo-fi ambient chords, and tactile SFX.
 */
(function (global) {
  'use strict';

  class CozyAudioEngine {
    constructor() {
      this.ctx = null;
      this.enabled = false;
      this.season = 'summer';
      this.timeOfDay = 'day';

      this.levels = {
        master: 0.65,
        weather: 0.7,
        pad: 0.45
      };

      this.masterGain = null;
      this.rainGain = null;
      this.breezeGain = null;
      this.padGain = null;
      this.padInterval = null;
      this.chordStep = 0;
    }

    _ensureContext() {
      if (this.ctx) return true;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(ctx.destination);

      // Build 3-second pink/brown noise buffer for soft rain & breeze
      const sampleRate = ctx.sampleRate;
      const length = sampleRate * 3;
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, last = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        last = (b0 + b1 + b2 + white * 0.02) * 0.35;
        data[i] = Math.max(-1, Math.min(1, last));
      }

      // Rain path (warm filtered patter)
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = buffer;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 950;
      rainFilter.Q.value = 0.55;
      this.rainGain = ctx.createGain();
      this.rainGain.gain.value = 0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.masterGain);
      rainSrc.start();

      // Gentle wind / breeze path
      const breezeSrc = ctx.createBufferSource();
      breezeSrc.buffer = buffer;
      breezeSrc.loop = true;
      const breezeFilter = ctx.createBiquadFilter();
      breezeFilter.type = 'lowpass';
      breezeFilter.frequency.value = 340;
      this.breezeGain = ctx.createGain();
      this.breezeGain.gain.value = 0;
      breezeSrc.connect(breezeFilter);
      breezeFilter.connect(this.breezeGain);
      this.breezeGain.connect(this.masterGain);
      breezeSrc.start();

      // Lo-fi pad bus
      this.padGain = ctx.createGain();
      this.padGain.gain.value = 0.14;
      const padFilter = ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.value = 680;
      this.padGain.connect(padFilter);
      padFilter.connect(this.masterGain);

      return true;
    }

    async setEnabled(on) {
      this.enabled = Boolean(on);
      if (this.enabled) {
        if (!this._ensureContext()) {
          this.enabled = false;
          return false;
        }
        if (this.ctx.state === 'suspended') {
          await this.ctx.resume();
        }
        this._syncGains();
        this._startPadLoop();
      } else if (this.ctx) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.setTargetAtTime(0, now, 0.25);
        this._stopPadLoop();
      }
      return this.enabled;
    }

    setContextState(season, timeOfDay) {
      this.season = season;
      this.timeOfDay = timeOfDay;
      if (this.enabled && this.ctx) {
        this._syncGains();
      }
    }

    setLevel(key, value01) {
      this.levels[key] = Math.max(0, Math.min(1, value01));
      if (this.enabled && this.ctx) {
        this._syncGains();
      }
    }

    _syncGains() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const masterTarget = this.enabled ? this.levels.master * 0.48 : 0;
      this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.3);

      const isRainy = this.season === 'rainy';
      const rainTarget = isRainy ? this.levels.weather * 0.52 : 0;
      const breezeTarget = isRainy ? this.levels.weather * 0.08 : this.levels.weather * 0.22;

      this.rainGain.gain.setTargetAtTime(rainTarget, now, 0.45);
      this.breezeGain.gain.setTargetAtTime(breezeTarget, now, 0.45);
      this.padGain.gain.setTargetAtTime(this.levels.pad * 0.22, now, 0.35);
    }

    _startPadLoop() {
      if (this.padInterval) return;
      this._triggerWarmChord();
      this.padInterval = window.setInterval(() => {
        if (this.enabled) this._triggerWarmChord();
      }, 6400);
    }

    _stopPadLoop() {
      if (this.padInterval) {
        window.clearInterval(this.padInterval);
        this.padInterval = null;
      }
    }

    _triggerWarmChord() {
      if (!this.ctx || !this.enabled || this.levels.pad <= 0.02) return;
      const chords = [
        [261.63, 329.63, 392.0, 493.88], // Cmaj7
        [220.0, 261.63, 329.63, 392.0],  // Am7
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [196.0, 246.94, 293.66, 392.0]   // G6
      ];
      const freqs = chords[this.chordStep % chords.length];
      this.chordStep++;

      const now = this.ctx.currentTime;
      for (const f of freqs) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        // Slightly lower octave warmth at night
        osc.frequency.value = this.timeOfDay === 'night' ? f * 0.5 : f * 0.75;

        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.08, now + 2.0);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 6.2);

        osc.connect(g);
        g.connect(this.padGain);
        osc.start(now);
        osc.stop(now + 6.3);
      }
    }

    // --- Gentle Tactile SFX ---

    playBell() {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      [0, 0.16].forEach((offset) => {
        [1480, 2960].forEach((freq, idx) => {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = freq;
          g.gain.setValueAtTime(idx === 0 ? 0.11 : 0.04, now + offset);
          g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.55);
          osc.connect(g);
          g.connect(this.masterGain);
          osc.start(now + offset);
          osc.stop(now + offset + 0.6);
        });
      });
    }

    playChime() {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      [1760, 2349, 2637].forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = now + i * 0.09;
        g.gain.setValueAtTime(0.06, start);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 1.1);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(start);
        osc.stop(start + 1.15);
      });
    }

    playPurr() {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const g = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.value = 62;
      lfo.frequency.value = 24;
      lfoGain.gain.value = 0.06;

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.12, now + 0.2);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.3);

      lfo.connect(lfoGain);
      lfoGain.connect(g.gain);
      osc.connect(g);
      g.connect(this.masterGain);

      osc.start(now);
      lfo.start(now);
      osc.stop(now + 1.35);
      lfo.stop(now + 1.35);
    }

    playPour() {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.45);
      g.gain.setValueAtTime(0.045, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.52);
    }

    playTimerDone() {
      if (!this._ensureContext()) return;
      if (this.ctx.state === 'suspended') return;
      const now = this.ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const t0 = now + i * 0.22;
        g.gain.setValueAtTime(0.09, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.5);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 1.55);
      });
    }
  }

  global.CozyAudioEngine = CozyAudioEngine;
})(window);
