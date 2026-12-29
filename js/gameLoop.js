/**
 * G0560 Obstacle Prediction — Rendering Loop & Delta-Time System
 * Drives update(dt, metrics) and render(metrics) with clamped delta time
 * and spike-free start/stop behavior.
 */
(function (root) {
  'use strict';

  class GameLoop {
    /**
     * @param {object} options
     * @param {(dt: number, metrics: object) => void} options.onUpdate
     * @param {(metrics: object) => void} options.onRender
     * @param {number} [options.maxDeltaSeconds=0.05]
     * @param {(cb: FrameRequestCallback) => number} [options.raf]
     * @param {(id: number) => void} [options.caf]
     */
    constructor(options) {
      if (typeof options.onUpdate !== 'function' || typeof options.onRender !== 'function') {
        throw new Error('GameLoop requires onUpdate and onRender callbacks.');
      }

      this._onUpdate = options.onUpdate;
      this._onRender = options.onRender;
      this._maxDelta =
        typeof options.maxDeltaSeconds === 'number' && options.maxDeltaSeconds > 0
          ? options.maxDeltaSeconds
          : 0.05;
      this._raf = options.raf || ((cb) => root.requestAnimationFrame(cb));
      this._caf = options.caf || ((id) => root.cancelAnimationFrame(id));

      this._running = false;
      this._rafId = null;
      this._lastTimestamp = null;
      this._elapsed = 0;
      this._frameCount = 0;
      this._fps = 0;
      this._lastDt = 0;
      this._lastRawDt = 0;
      this._fpsSampleTime = 0;
      this._fpsSampleFrames = 0;

      this._tickBound = this._tick.bind(this);
    }

    isRunning() {
      return this._running;
    }

    getMetrics() {
      return {
        elapsed: this._elapsed,
        frameCount: this._frameCount,
        dt: this._lastDt,
        rawDt: this._lastRawDt,
        fps: this._fps,
      };
    }

    start() {
      if (this._running) return;
      this._running = true;
      this._lastTimestamp = null;
      this._rafId = this._raf(this._tickBound);
    }

    stop() {
      if (!this._running) return;
      this._running = false;
      if (this._rafId !== null) {
        this._caf(this._rafId);
        this._rafId = null;
      }
      this._lastTimestamp = null;
    }

    /**
     * Advance one frame. Exposed directly for deterministic testing.
     * @param {number} timestamp Timestamp in milliseconds.
     */
    step(timestamp) {
      if (this._lastTimestamp === null) {
        this._lastTimestamp = timestamp;
        this._lastRawDt = 0;
        this._lastDt = 0;
      } else {
        const rawDt = Math.max(0, (timestamp - this._lastTimestamp) / 1000);
        this._lastTimestamp = timestamp;
        this._lastRawDt = rawDt;
        this._lastDt = Math.min(rawDt, this._maxDelta);
      }

      this._elapsed += this._lastDt;
      this._frameCount += 1;

      if (this._lastRawDt > 0) {
        this._fpsSampleTime += this._lastRawDt;
        this._fpsSampleFrames += 1;
        if (this._fpsSampleTime >= 0.25) {
          this._fps = Math.round(this._fpsSampleFrames / this._fpsSampleTime);
          this._fpsSampleTime = 0;
          this._fpsSampleFrames = 0;
        }
      }

      const metrics = this.getMetrics();
      this._onUpdate(this._lastDt, metrics);
      this._onRender(metrics);
    }

    _tick(timestamp) {
      if (!this._running) return;
      this.step(timestamp);
      if (this._running) {
        this._rafId = this._raf(this._tickBound);
      }
    }
  }

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.GameLoop = GameLoop;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { GameLoop };
  }
})(typeof window !== 'undefined' ? window : globalThis);
