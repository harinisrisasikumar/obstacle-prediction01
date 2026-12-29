/**
 * G0560 Obstacle Prediction — Arcade Racing Audio Manager
 * Dependency-free Web Audio API synthesizer providing:
 * - User-gesture-gated initialization (never auto-plays before interaction)
 * - Master volume & mute controls
 * - Lightweight procedural background music loop
 * - SFX for acceleration, braking, warning signals, obstacle activation,
 *   collision impacts, and level completion
 */
(function (root) {
  'use strict';

  class AudioManager {
    constructor(options = {}) {
      this._AudioCtx =
        options.AudioContext ||
        (typeof root !== 'undefined' && (root.AudioContext || root.webkitAudioContext)) ||
        null;
      this.ctx = null;
      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;

      this.muted = false;
      this.volume = typeof options.volume === 'number' ? Math.max(0, Math.min(1, options.volume)) : 0.6;
      this.unlocked = false;

      this._musicTimer = null;
      this._musicStep = 0;
      this._lastWarnSound = 0;
      this._lastBrakeSound = 0;
      this._engineOsc = null;
      this._engineGain = null;
    }

    /** Unlock/resume AudioContext strictly on a user gesture. */
    unlock() {
      if (this.unlocked && this.ctx) {
        if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
          this.ctx.resume().catch(() => {});
        }
        return true;
      }
      if (!this._AudioCtx) return false;

      try {
        this.ctx = new this._AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();

        this.masterGain.gain.value = this.muted ? 0 : this.volume;
        this.musicGain.gain.value = 0.22;
        this.sfxGain.gain.value = 0.65;

        this.musicGain.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        this.unlocked = true;
        this._initEngineLoop();
        return true;
      } catch (_err) {
        this.unlocked = false;
        return false;
      }
    }

    /** Set master volume (0..1). */
    setVolume(value) {
      this.volume = Math.max(0, Math.min(1, Number(value) || 0));
      if (this.masterGain && !this.muted) {
        this.masterGain.gain.value = this.volume;
      }
    }

    /** Toggle or set mute state. */
    setMuted(muted) {
      this.muted = Boolean(muted);
      if (this.masterGain) {
        this.masterGain.gain.value = this.muted ? 0 : this.volume;
      }
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    _initEngineLoop() {
      if (!this.ctx || !this.sfxGain) return;
      try {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = 55;
        gain.gain.value = 0;

        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start();

        this._engineOsc = osc;
        this._engineGain = gain;
      } catch (_err) {
        this._engineOsc = null;
        this._engineGain = null;
      }
    }

    /** Update subtle engine hum pitch & volume from player speed ratio (0..1). */
    updateEngine(speedRatio, isAccelerating, active) {
      if (!this.unlocked || !this._engineOsc || !this._engineGain) return;
      const now = this.ctx.currentTime || 0;
      const targetFreq = active ? 52 + speedRatio * 145 : 48;
      const targetGain = active ? (isAccelerating ? 0.065 : 0.02 + speedRatio * 0.02) : 0;

      if (typeof this._engineOsc.frequency.setTargetAtTime === 'function') {
        this._engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.06);
        this._engineGain.gain.setTargetAtTime(targetGain, now, 0.08);
      } else {
        this._engineOsc.frequency.value = targetFreq;
        this._engineGain.gain.value = targetGain;
      }
    }

    /** Start light upbeat synth background music loop. */
    startMusic() {
      if (!this.unlocked || this._musicTimer) return;
      const notes = [110, 110, 146.83, 130.81, 110, 110, 164.81, 146.83];
      this._musicTimer = setInterval(() => {
        if (!this.unlocked || this.muted || !this.ctx || !this.musicGain) return;
        const freq = notes[this._musicStep % notes.length];
        this._musicStep += 1;
        this._playTone(freq, 0.14, 'triangle', 0.16, this.musicGain);
      }, 240);
    }

    /** Stop background music loop cleanly. */
    stopMusic() {
      if (this._musicTimer) {
        clearInterval(this._musicTimer);
        this._musicTimer = null;
      }
      this.updateEngine(0, false, false);
    }

    /** Short brake screech/chirp cue (rate-limited). */
    playBrake() {
      if (!this.unlocked || this.muted || !this.ctx) return;
      const now = this.ctx.currentTime || 0;
      if (now - this._lastBrakeSound < 0.28) return;
      this._lastBrakeSound = now;
      this._playTone(220, 0.09, 'sawtooth', 0.08, this.sfxGain, 110);
    }

    /** Warning beep scaled to urgency ('low' | 'medium' | 'high'). */
    playWarning(urgency = 'low') {
      if (!this.unlocked || this.muted || !this.ctx) return;
      const now = this.ctx.currentTime || 0;
      const minGap = urgency === 'high' ? 0.18 : urgency === 'medium' ? 0.34 : 0.55;
      if (now - this._lastWarnSound < minGap) return;
      this._lastWarnSound = now;
      const freq = urgency === 'high' ? 880 : urgency === 'medium' ? 660 : 520;
      this._playTone(freq, 0.08, 'square', 0.11, this.sfxGain);
    }

    /** Cue fired when a hidden obstacle activates and turns dangerous. */
    playObstacleActivate() {
      if (!this.unlocked || this.muted || !this.ctx) return;
      this._playTone(300, 0.14, 'sawtooth', 0.18, this.sfxGain, 140);
    }

    /** Punchy impact sound on collision. */
    playCollision() {
      if (!this.unlocked || this.muted || !this.ctx) return;
      this._playTone(135, 0.22, 'sawtooth', 0.32, this.sfxGain, 42);
      this._playTone(90, 0.18, 'square', 0.18, this.sfxGain, 35);
    }

    /** Upbeat victory arpeggio on level completion. */
    playWin() {
      if (!this.unlocked || this.muted || !this.ctx) return;
      const chord = [523.25, 659.25, 783.99, 1046.5];
      chord.forEach((freq, idx) => {
        setTimeout(() => {
          this._playTone(freq, 0.22, 'triangle', 0.22, this.sfxGain);
        }, idx * 85);
      });
    }

    /** Cleanly release music timer. */
    dispose() {
      this.stopMusic();
    }

    _playTone(freq, duration, type, volume, targetNode, endFreq) {
      if (!this.ctx || !targetNode) return;
      try {
        const now = this.ctx.currentTime || 0;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freq, now);
        if (typeof endFreq === 'number') {
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
        }
        gain.gain.setValueAtTime(Math.max(0.0001, volume), now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        osc.connect(gain);
        gain.connect(targetNode);
        osc.start(now);
        osc.stop(now + duration + 0.02);
      } catch (_err) {
        // Ignore transient Web Audio errors to avoid affecting gameplay
      }
    }
  }

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.AudioManager = AudioManager;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { AudioManager };
  }
})(typeof window !== 'undefined' ? window : globalThis);
