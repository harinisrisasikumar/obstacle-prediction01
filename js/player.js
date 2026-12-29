/**
 * G0560 Obstacle Prediction — Player Racing Vehicle
 * Handles smooth acceleration, braking, steering, arena boundary clamping,
 * and layered canvas rendering with wheel, exhaust, and light animations.
 */
(function (root) {
  'use strict';

  const configModule =
    root.G0560 && root.G0560.CONFIG
      ? root.G0560
      : typeof require !== 'undefined'
        ? require('./config.js')
        : null;

  const { CONFIG } = configModule;

  class PlayerVehicle {
    /**
     * @param {import('./arena.js').Arena} arena
     * @param {object} [options]
     */
    constructor(arena, options = {}) {
      if (!arena) {
        throw new Error('PlayerVehicle requires an Arena instance.');
      }
      this.arena = arena;
      this.cfg = Object.assign({}, CONFIG.PLAYER, options);

      this.length = this.cfg.LENGTH;
      this.width = this.cfg.WIDTH;
      this.halfLength = this.length / 2;
      this.halfWidth = this.width / 2;

      this.x = 0;
      this.y = 0;
      this.vx = 0;
      this.vy = 0;
      this.angle = 0;
      this.wheelAngle = 0;
      this.wheelPhase = 0;
      this.animTime = 0;

      this.throttle = 0;
      this.isAccelerating = false;
      this.isBraking = false;
      this.steerInput = 0;
      this.hitBoundary = { left: false, right: false, top: false, bottom: false };

      this.reset();
    }

    /** Reset vehicle cleanly onto its starting grid slot. */
    reset() {
      const start = this.arena.getStartPosition(this.cfg.START_LANE);
      this.x = start.x;
      this.y = start.y;
      this.vx = 0;
      this.vy = 0;
      this.angle = 0;
      this.wheelAngle = 0;
      this.wheelPhase = 0;
      this.animTime = 0;
      this.throttle = 0;
      this.isAccelerating = false;
      this.isBraking = false;
      this.steerInput = 0;
      this.hitBoundary = { left: false, right: false, top: false, bottom: false };
    }

    /** @returns {number} Signed horizontal speed in px/s. */
    getSpeed() {
      return this.vx;
    }

    /** @returns {number} Speed magnitude normalized to 0..1 relative to max forward speed. */
    getSpeedRatio() {
      return Math.min(1, Math.abs(this.vx) / this.cfg.MAX_SPEED);
    }

    /** @returns {{x: number, y: number, width: number, height: number, left: number, right: number, top: number, bottom: number}} */
    getBounds() {
      return {
        x: this.x,
        y: this.y,
        width: this.length,
        height: this.width,
        left: this.x - this.halfLength,
        right: this.x + this.halfLength,
        top: this.y - this.halfWidth,
        bottom: this.y + this.halfWidth,
      };
    }

    /**
     * Advance vehicle physics and animation.
     * @param {number} dt Delta time in seconds (already clamped by GameLoop).
     * @param {{x: number, y: number, accelerate?: boolean, brake?: boolean}} controls
     */
    update(dt, controls = { x: 0, y: 0 }) {
      const safeDt = Math.max(0, dt || 0);
      if (safeDt === 0) return;

      const cfg = this.cfg;
      const moveX = Math.max(-1, Math.min(1, controls.x || 0));
      const moveY = Math.max(-1, Math.min(1, controls.y || 0));

      this.animTime += safeDt;
      this.steerInput = moveY;
      this.isAccelerating = moveX > 0;
      this.isBraking = moveX < 0;

      // Longitudinal acceleration / braking / natural coast drag
      if (moveX > 0) {
        this.vx += cfg.ACCELERATION * moveX * safeDt;
        this.throttle = Math.min(1, this.throttle + safeDt * 6.5);
      } else if (moveX < 0) {
        if (this.vx > 0) {
          this.vx = Math.max(0, this.vx - cfg.BRAKE_DECEL * safeDt);
        } else {
          this.vx -= cfg.REVERSE_ACCEL * safeDt;
        }
        this.throttle = Math.max(0, this.throttle - safeDt * 9);
      } else {
        this.throttle = Math.max(0, this.throttle - safeDt * 5);
        if (this.vx > 0) {
          this.vx = Math.max(0, this.vx - cfg.DRAG * safeDt);
        } else if (this.vx < 0) {
          this.vx = Math.min(0, this.vx + cfg.DRAG * safeDt);
        }
      }

      this.vx = Math.max(-cfg.MAX_REVERSE_SPEED, Math.min(cfg.MAX_SPEED, this.vx));

      // Responsive lateral steering with subtle speed sensitivity
      const speedFactor =
        cfg.MIN_STEER_FACTOR + (1 - cfg.MIN_STEER_FACTOR) * this.getSpeedRatio();
      const targetMaxSteer = cfg.MAX_STEER_SPEED * speedFactor;

      if (moveY !== 0) {
        this.vy += moveY * cfg.STEER_ACCEL * safeDt;
        this.vy = Math.max(-targetMaxSteer, Math.min(targetMaxSteer, this.vy));
      } else {
        const decay = Math.exp(-cfg.STEER_DAMPING * safeDt);
        this.vy *= decay;
        if (Math.abs(this.vy) < 1) {
          this.vy = 0;
        }
      }

      // Integrate position
      this.x += this.vx * safeDt;
      this.y += this.vy * safeDt;

      // Enforce playable arena boundaries cleanly (no bouncing jitter)
      this._clampToArena();

      // Advance wheel rotation phase based on longitudinal displacement
      this.wheelPhase = (this.wheelPhase + this.vx * safeDt * 0.14) % (Math.PI * 2);

      // Smooth chassis tilt & front wheel steering angle
      const targetAngle = (this.vy / cfg.MAX_STEER_SPEED) * cfg.MAX_STEER_ANGLE;
      const targetWheelAngle = moveY * cfg.MAX_WHEEL_ANGLE;
      const blend = 1 - Math.exp(-14 * safeDt);
      this.angle += (targetAngle - this.angle) * blend;
      this.wheelAngle += (targetWheelAngle - this.wheelAngle) * blend;
    }

    _clampToArena() {
      const bounds = this.arena.getBounds();
      const minX = bounds.roadLeft + this.halfLength + this.cfg.BOUNDARY_PADDING_X;
      const maxX = bounds.roadRight - this.halfLength - this.cfg.BOUNDARY_PADDING_X;
      const minY = bounds.roadTop + this.halfWidth + this.cfg.BOUNDARY_PADDING_Y;
      const maxY = bounds.roadBottom - this.halfWidth - this.cfg.BOUNDARY_PADDING_Y;

      this.hitBoundary = { left: false, right: false, top: false, bottom: false };

      if (this.x < minX) {
        this.x = minX;
        if (this.vx < 0) this.vx = 0;
        this.hitBoundary.left = true;
      } else if (this.x > maxX) {
        this.x = maxX;
        if (this.vx > 0) this.vx = 0;
        this.hitBoundary.right = true;
      }

      if (this.y < minY) {
        this.y = minY;
        if (this.vy < 0) this.vy = 0;
        this.hitBoundary.top = true;
      } else if (this.y > maxY) {
        this.y = maxY;
        if (this.vy > 0) this.vy = 0;
        this.hitBoundary.bottom = true;
      }
    }

    /**
     * Render the player vehicle using crisp layered Canvas shapes.
     * @param {CanvasRenderingContext2D} ctx
     * @param {object} [options]
     * @param {boolean} [options.animate=true]
     */
    render(ctx, options = {}) {
      const animate = options.animate !== false;
      const speedRatio = this.getSpeedRatio();
      const idleJitter =
        animate && !this.hitBoundary.top && !this.hitBoundary.bottom
          ? Math.sin(this.animTime * (14 + speedRatio * 18)) * (0.28 + speedRatio * 0.42)
          : 0;

      ctx.save();
      ctx.translate(this.x, this.y + idleJitter);

      // Soft speed lines trailing behind at high speed
      if (speedRatio > 0.55) {
        this._drawSpeedStreaks(ctx, speedRatio, animate);
      }

      // Ground contact shadow (slightly offset before rotation)
      ctx.save();
      ctx.translate(2, 5);
      ctx.rotate(this.angle);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      this._roundRect(ctx, -this.halfLength, -this.halfWidth, this.length, this.width, 10);
      ctx.fill();
      ctx.restore();

      ctx.rotate(this.angle);

      // Forward headlight cones
      this._drawHeadlightCones(ctx, speedRatio);

      // Twin exhaust boost glow when accelerating
      if (this.throttle > 0.08 && this.vx >= 0) {
        this._drawExhaustFlames(ctx, animate);
      }

      // Wheels (rear fixed, front steerable)
      this._drawWheel(ctx, -18, -this.halfWidth + 2, 16, 7.5, 0);
      this._drawWheel(ctx, -18, this.halfWidth - 2, 16, 7.5, 0);
      this._drawWheel(ctx, 19, -this.halfWidth + 3, 15, 7, this.wheelAngle);
      this._drawWheel(ctx, 19, this.halfWidth - 3, 15, 7, this.wheelAngle);

      // Main aerodynamic body shell
      this._drawChassis(ctx);

      // Brake light flare & rear tail glow
      this._drawBrakeLights(ctx);

      ctx.restore();
    }

    _drawSpeedStreaks(ctx, speedRatio, animate) {
      const alpha = (speedRatio - 0.55) * 0.75;
      const flicker = animate ? Math.sin(this.animTime * 28) * 6 : 0;
      ctx.save();
      ctx.rotate(this.angle);
      ctx.strokeStyle = `rgba(125, 211, 252, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';

      ctx.beginPath();
      ctx.moveTo(-this.halfLength - 8, -this.halfWidth + 4);
      ctx.lineTo(-this.halfLength - 28 - flicker, -this.halfWidth + 4);
      ctx.moveTo(-this.halfLength - 10, this.halfWidth - 4);
      ctx.lineTo(-this.halfLength - 32 + flicker * 0.6, this.halfWidth - 4);
      ctx.stroke();
      ctx.restore();
    }

    _drawHeadlightCones(ctx, speedRatio) {
      const reach = 54 + speedRatio * 34;
      const alpha = 0.14 + (this.isAccelerating ? 0.08 : 0);

      ctx.save();
      const grad = ctx.createLinearGradient(this.halfLength - 2, 0, this.halfLength + reach, 0);
      grad.addColorStop(0, `rgba(254, 249, 195, ${alpha + 0.1})`);
      grad.addColorStop(1, 'rgba(254, 249, 195, 0)');
      ctx.fillStyle = grad;

      // Upper beam
      ctx.beginPath();
      ctx.moveTo(this.halfLength - 4, -12);
      ctx.lineTo(this.halfLength + reach, -28);
      ctx.lineTo(this.halfLength + reach, -2);
      ctx.closePath();
      ctx.fill();

      // Lower beam
      ctx.beginPath();
      ctx.moveTo(this.halfLength - 4, 12);
      ctx.lineTo(this.halfLength + reach, 2);
      ctx.lineTo(this.halfLength + reach, 28);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    _drawExhaustFlames(ctx, animate) {
      const pulse = animate ? 0.78 + Math.sin(this.animTime * 42) * 0.22 : 0.85;
      const len = (10 + this.throttle * 18) * pulse;
      const offsets = [-8, 8];

      ctx.save();
      for (const oy of offsets) {
        // Outer cyan-orange flame
        ctx.fillStyle = 'rgba(251, 146, 60, 0.82)';
        ctx.beginPath();
        ctx.moveTo(-this.halfLength + 1, oy - 3.6);
        ctx.lineTo(-this.halfLength - len, oy);
        ctx.lineTo(-this.halfLength + 1, oy + 3.6);
        ctx.closePath();
        ctx.fill();

        // Inner bright core
        ctx.fillStyle = 'rgba(224, 242, 254, 0.92)';
        ctx.beginPath();
        ctx.moveTo(-this.halfLength + 1, oy - 1.8);
        ctx.lineTo(-this.halfLength - len * 0.55, oy);
        ctx.lineTo(-this.halfLength + 1, oy + 1.8);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    _drawWheel(ctx, cx, cy, w, h, steerAngle) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(steerAngle);

      // Tire body
      ctx.fillStyle = '#0f172a';
      this._roundRect(ctx, -w / 2, -h / 2, w, h, 2.5);
      ctx.fill();

      // Animated subtle tread ticks showing rotation
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
      ctx.lineWidth = 1.2;
      const step = 5;
      const offset = ((this.wheelPhase / (Math.PI * 2)) * step + step) % step;
      for (let tx = -w / 2 + offset; tx < w / 2 - 1; tx += step) {
        ctx.beginPath();
        ctx.moveTo(tx, -h / 2 + 1);
        ctx.lineTo(tx, h / 2 - 1);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawChassis(ctx) {
      const hl = this.halfLength;
      const hw = this.halfWidth;

      // Front splitter lip
      ctx.fillStyle = '#0f172a';
      this._roundRect(ctx, hl - 9, -hw + 5, 10, this.width - 10, 4);
      ctx.fill();

      // Metallic blue body shell
      const bodyGrad = ctx.createLinearGradient(0, -hw + 3, 0, hw - 3);
      bodyGrad.addColorStop(0, '#0284c7');
      bodyGrad.addColorStop(0.28, '#38bdf8');
      bodyGrad.addColorStop(0.5, '#7dd3fc');
      bodyGrad.addColorStop(0.72, '#0ea5e9');
      bodyGrad.addColorStop(1, '#0369a1');
      ctx.fillStyle = bodyGrad;

      ctx.beginPath();
      ctx.moveTo(-hl + 4, -hw + 5);
      ctx.lineTo(hl - 16, -hw + 4);
      ctx.quadraticCurveTo(hl - 1, -hw + 6, hl - 2, 0);
      ctx.quadraticCurveTo(hl - 1, hw - 6, hl - 16, hw - 4);
      ctx.lineTo(-hl + 4, hw - 5);
      ctx.quadraticCurveTo(-hl, hw - 6, -hl, hw - 10);
      ctx.lineTo(-hl, -hw + 10);
      ctx.quadraticCurveTo(-hl, -hw + 6, -hl + 4, -hw + 5);
      ctx.closePath();
      ctx.fill();

      // Subtle dark body rim
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Twin white racing stripes
      ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
      ctx.fillRect(-hl + 14, -4.5, hl + 18, 3);
      ctx.fillRect(-hl + 14, 1.5, hl + 18, 3);

      // Side air intake trim
      ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
      ctx.fillRect(-10, -hw + 5, 16, 3);
      ctx.fillRect(-10, hw - 8, 16, 3);

      // Dark tinted cockpit windshield & roof canopy
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(-14, -10.5);
      ctx.lineTo(6, -10);
      ctx.quadraticCurveTo(16, 0, 6, 10);
      ctx.lineTo(-14, 10.5);
      ctx.quadraticCurveTo(-19, 0, -14, -10.5);
      ctx.closePath();
      ctx.fill();

      // Glossy windshield highlight
      ctx.fillStyle = 'rgba(125, 211, 252, 0.45)';
      ctx.beginPath();
      ctx.moveTo(4, -7.5);
      ctx.lineTo(10.5, -5.5);
      ctx.quadraticCurveTo(14.5, 0, 10.5, 5.5);
      ctx.lineTo(4, 7.5);
      ctx.quadraticCurveTo(8, 0, 4, -7.5);
      ctx.closePath();
      ctx.fill();

      // Roof plate with car number
      ctx.fillStyle = '#0369a1';
      this._roundRect(ctx, -11, -7.5, 14, 15, 3);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 8px "Cascadia Code", "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('01', -4, 0.5);

      // Rear wing spoiler
      ctx.fillStyle = '#0f172a';
      this._roundRect(ctx, -hl - 1, -hw + 2, 8, this.width - 4, 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-hl + 1, -hw + 3, 2.5, this.width - 6);

      // Headlight lenses
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(hl - 6, -11, 3.5, 5.5);
      ctx.fillRect(hl - 6, 5.5, 3.5, 5.5);
    }

    _drawBrakeLights(ctx) {
      const hl = this.halfLength;
      const hw = this.halfWidth;
      const active = this.isBraking;

      ctx.save();
      if (active) {
        // Intense crimson glow when braking
        ctx.fillStyle = 'rgba(251, 113, 133, 0.45)';
        ctx.beginPath();
        ctx.arc(-hl, -hw + 9, 9, 0, Math.PI * 2);
        ctx.arc(-hl, hw - 9, 9, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = active ? '#ff2d55' : '#9f1239';
      ctx.fillRect(-hl + 0.5, -hw + 6.5, 2.5, 6);
      ctx.fillRect(-hl + 0.5, hw - 12.5, 2.5, 6);
      ctx.restore();
    }

    _roundRect(ctx, x, y, w, h, r) {
      const radius = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.lineTo(x + w - radius, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
      ctx.lineTo(x + w, y + h - radius);
      ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
      ctx.lineTo(x + radius, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
      ctx.lineTo(x, y + radius);
      ctx.quadraticCurveTo(x, y, x + radius, y);
      ctx.closePath();
    }
  }

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.PlayerVehicle = PlayerVehicle;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { PlayerVehicle };
  }
})(typeof window !== 'undefined' ? window : globalThis);
