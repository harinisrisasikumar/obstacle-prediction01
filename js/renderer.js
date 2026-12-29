/**
 * G0560 Obstacle Prediction — Responsive HiDPI Canvas Renderer
 * Scales a fixed virtual 16:9 coordinate space cleanly into any container size.
 */
(function (root) {
  'use strict';

  const { CONFIG, Arena } = root.G0560;

  class Renderer {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {HTMLElement} container
     * @param {object} [options]
     * @param {Arena} [options.arena]
     */
    constructor(canvas, container, options = {}) {
      this.canvas = canvas;
      this.container = container;
      this.ctx = canvas.getContext('2d');
      if (!this.ctx) {
        throw new Error('Could not acquire 2D rendering context.');
      }

      this.virtualWidth = CONFIG.VIRTUAL_WIDTH;
      this.virtualHeight = CONFIG.VIRTUAL_HEIGHT;
      this.cssWidth = CONFIG.VIRTUAL_WIDTH;
      this.cssHeight = CONFIG.VIRTUAL_HEIGHT;
      this.dpr = 1;
      this.arena = options.arena || (Arena ? new Arena() : null);
      this._resizeObserver = null;
      this._onWindowResize = this.resize.bind(this);
      this._onResizeCallbacks = new Set();
    }

    attach() {
      this.resize();
      if (typeof ResizeObserver !== 'undefined') {
        this._resizeObserver = new ResizeObserver(() => this.resize());
        this._resizeObserver.observe(this.container);
      }
      root.addEventListener('resize', this._onWindowResize);
    }

    detach() {
      if (this._resizeObserver) {
        this._resizeObserver.disconnect();
        this._resizeObserver = null;
      }
      root.removeEventListener('resize', this._onWindowResize);
    }

    /**
     * Subscribe to viewport dimension updates.
     * @param {(info: {cssWidth: number, cssHeight: number, dpr: number}) => void} cb
     */
    onResize(cb) {
      this._onResizeCallbacks.add(cb);
      return () => {
        this._onResizeCallbacks.delete(cb);
      };
    }

    resize() {
      const rect = this.container.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(root.devicePixelRatio || 1, CONFIG.MAX_DPR);

      const pixelWidth = Math.round(width * dpr);
      const pixelHeight = Math.round(height * dpr);

      if (this.canvas.width !== pixelWidth || this.canvas.height !== pixelHeight) {
        this.canvas.width = pixelWidth;
        this.canvas.height = pixelHeight;
      }

      this.cssWidth = width;
      this.cssHeight = height;
      this.dpr = dpr;

      for (const cb of this._onResizeCallbacks) {
        cb({ cssWidth: width, cssHeight: height, dpr });
      }
    }

    /**
     * Prepare the canvas transform for drawing in virtual (1280x720) coordinates.
     * @returns {CanvasRenderingContext2D}
     */
    beginFrame() {
      const ctx = this.ctx;
      const scaleX = this.canvas.width / this.virtualWidth;
      const scaleY = this.canvas.height / this.virtualHeight;

      ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
      if (ctx.imageSmoothingEnabled !== undefined) {
        ctx.imageSmoothingEnabled = true;
      }
      return ctx;
    }

    /**
     * Render the single-screen racing arena for the active state.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsedTime
     * @param {object} [options]
     */
    drawArena(ctx, elapsedTime, options = {}) {
      if (this.arena) {
        this.arena.render(ctx, elapsedTime, options);
      } else {
        this.drawBackdrop(ctx);
      }
    }

    /**
     * Clear the frame with the dark blueprint background gradient and grid.
     * @param {CanvasRenderingContext2D} ctx
     */
    drawBackdrop(ctx) {
      const w = this.virtualWidth;
      const h = this.virtualHeight;
      const { COLORS, GRID_STEP } = CONFIG;

      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, COLORS.backgroundTop);
      grad.addColorStop(1, COLORS.backgroundBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.lineWidth = 1;

      // Minor grid
      ctx.strokeStyle = COLORS.gridMinor;
      ctx.beginPath();
      for (let x = GRID_STEP / 2; x < w; x += GRID_STEP) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = GRID_STEP / 2; y < h; y += GRID_STEP) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();

      // Major grid
      ctx.strokeStyle = COLORS.gridMajor;
      ctx.beginPath();
      for (let x = 0; x <= w; x += GRID_STEP) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = 0; y <= h; y += GRID_STEP) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();

      // Subtle corner brackets to frame the virtual viewport
      const pad = 22;
      const arm = 26;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      // Top-left
      ctx.moveTo(pad, pad + arm);
      ctx.lineTo(pad, pad);
      ctx.lineTo(pad + arm, pad);
      // Top-right
      ctx.moveTo(w - pad - arm, pad);
      ctx.lineTo(w - pad, pad);
      ctx.lineTo(w - pad, pad + arm);
      // Bottom-left
      ctx.moveTo(pad, h - pad - arm);
      ctx.lineTo(pad, h - pad);
      ctx.lineTo(pad + arm, h - pad);
      // Bottom-right
      ctx.moveTo(w - pad - arm, h - pad);
      ctx.lineTo(w - pad, h - pad);
      ctx.lineTo(w - pad, h - pad - arm);
      ctx.stroke();

      ctx.restore();
    }

    /**
     * Draw an animated radial pulse at viewport center to verify the loop & delta time.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsedTime Seconds accumulated in the current state.
     * @param {object} options
     * @param {string} options.accentColor
     * @param {string} options.label
     * @param {string} [options.sublabel]
     * @param {boolean} [options.animate=true]
     */
    drawStatePlaceholder(ctx, elapsedTime, options) {
      const cx = this.virtualWidth / 2;
      const cy = this.virtualHeight / 2;
      const pulse = options.animate === false ? 0.5 : (Math.sin(elapsedTime * 2.2) + 1) * 0.5;
      const radius = 130 + pulse * 18;

      ctx.save();

      // Concentric reference rings
      ctx.strokeStyle = options.accentColor;
      ctx.globalAlpha = 0.16;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = 0.28;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(cx, cy, 92, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Rotating sweep arc to visibly demonstrate smooth delta-time progression
      const angle = elapsedTime * 1.1;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 112, angle, angle + Math.PI * 0.42);
      ctx.stroke();

      // Crosshair lines
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - 210, cy);
      ctx.lineTo(cx - 48, cy);
      ctx.moveTo(cx + 48, cy);
      ctx.lineTo(cx + 210, cy);
      ctx.moveTo(cx, cy - 170);
      ctx.lineTo(cx, cy - 48);
      ctx.moveTo(cx, cy + 48);
      ctx.lineTo(cx, cy + 170);
      ctx.stroke();

      // Center label
      ctx.globalAlpha = 1;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = CONFIG.COLORS.textPrimary;
      ctx.font = '600 18px "Cascadia Code", "Consolas", monospace';
      ctx.fillText(options.label, cx, cy - 6);

      if (options.sublabel) {
        ctx.fillStyle = CONFIG.COLORS.textMuted;
        ctx.font = '400 13px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(options.sublabel, cx, cy + 20);
      }

      ctx.restore();
    }
  }

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.Renderer = Renderer;
})(typeof window !== 'undefined' ? window : globalThis);
