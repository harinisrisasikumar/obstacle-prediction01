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

  const physicsModule =
    root.G0560 && root.G0560.RacingPhysics
      ? root.G0560.RacingPhysics
      : typeof require !== 'undefined'
        ? require('./physics.js')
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
      this.isSliding = false;
      this.turnFactor = this.cfg.MIN_STEER_FACTOR;
      this.accelX = 0;
      this.steerInput = 0;
      this.skidMarks = [];
      this._skidEmitAccum = 0;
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
      this.isSliding = false;
      this.turnFactor = this.cfg.MIN_STEER_FACTOR;
      this.accelX = 0;
      this.steerInput = 0;
      this.skidMarks = [];
      this._skidEmitAccum = 0;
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

    /** @returns {{speed: number, speedRatio: number, lateralSpeed: number, accelX: number, turnFactor: number, angle: number, isSliding: boolean, isBraking: boolean, hitBoundary: object}} */
    getPhysicsTelemetry() {
      return {
        speed: this.vx,
        speedRatio: this.getSpeedRatio(),
        lateralSpeed: this.vy,
        accelX: this.accelX,
        turnFactor: this.turnFactor,
        angle: this.angle,
        isSliding: this.isSliding,
        isBraking: this.isBraking,
        hitBoundary: { ...this.hitBoundary },
      };
    }

    /** @returns {{x: number, y: number, width: number, height: number, left: number, right: number, top: number, bottom: number}} */
    getBounds() {
      const extents = physicsModule.computeRotatedHalfExtents(
        this.halfLength,
        this.halfWidth,
        this.angle
      );
      return {
        x: this.x,
        y: this.y,
        width: extents.halfX * 2,
        height: extents.halfY * 2,
        left: this.x - extents.halfX,
        right: this.x + extents.halfX,
        top: this.y - extents.halfY,
        bottom: this.y + extents.halfY,
      };
    }

    /**
     * Advance vehicle physics and animation using delta time.
     * @param {number} dt Delta time in seconds (already clamped by GameLoop).
     * @param {{x: number, y: number, accelerate?: boolean, brake?: boolean}} controls
     */
    update(dt, controls = { x: 0, y: 0 }) {
      const safeDt = Math.max(0, dt || 0);
      if (safeDt === 0) return;

      this.animTime += safeDt;
      this.steerInput = Math.max(-1, Math.min(1, controls.y || 0));

      const result = physicsModule.stepVehiclePhysics(
        this,
        controls,
        safeDt,
        this.cfg,
        this.arena.getBounds(),
        { halfLength: this.halfLength, halfWidth: this.halfWidth }
      );

      this.hitBoundary = result.hitBoundary;
      this.turnFactor = result.turnFactor;
      this.isAccelerating = result.isAccelerating;
      this.isBraking = result.isBraking;
      this.isSliding = result.isSliding;
      this.accelX = result.accelX;

      this._updateSkidMarks(safeDt);
    }

    _updateSkidMarks(dt) {
      const lifeMax = this.cfg.SKID_LIFETIME;

      // Age existing marks with delta time and prune expired ones
      for (let i = this.skidMarks.length - 1; i >= 0; i -= 1) {
        this.skidMarks[i].life -= dt;
        if (this.skidMarks[i].life <= 0) {
          this.skidMarks.splice(i, 1);
        }
      }

      if (!this.isSliding) {
        this._skidEmitAccum = 0;
        return;
      }

      this._skidEmitAccum += dt;
      const emitInterval = 0.025;
      if (this._skidEmitAccum < emitInterval) return;
      this._skidEmitAccum = 0;

      const cos = Math.cos(this.angle);
      const sin = Math.sin(this.angle);
      const rearX = -18;
      const tireOffsets = [-this.halfWidth + 2, this.halfWidth - 2];

      for (const oy of tireOffsets) {
        this.skidMarks.push({
          x: this.x + rearX * cos - oy * sin,
          y: this.y + rearX * sin + oy * cos,
          angle: this.angle,
          life: lifeMax,
          maxLife: lifeMax,
        });
      }

      const maxMarks = this.cfg.SKID_MAX_MARKS;
      if (this.skidMarks.length > maxMarks) {
        this.skidMarks.splice(0, this.skidMarks.length - maxMarks);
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
      const blinkAlpha = typeof options.alpha === 'number' ? options.alpha : 1;
      const hitFlash = typeof options.hitFlash === 'number' ? options.hitFlash : 0;
      const speedRatio = this.getSpeedRatio();
      const idleJitter =
        animate && !this.hitBoundary.top && !this.hitBoundary.bottom
          ? Math.sin(this.animTime * (14 + speedRatio * 18)) * (0.28 + speedRatio * 0.42)
          : 0;

      // Render world-space fading tire skid marks behind the car
      if (this.skidMarks.length > 0) {
        this._drawSkidMarks(ctx);
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0.15, Math.min(1, blinkAlpha));
      ctx.translate(this.x, this.y + idleJitter);

      // Soft crimson aura during active damage flash
      if (hitFlash > 0.05) {
        ctx.save();
        ctx.rotate(this.angle);
        ctx.strokeStyle = `rgba(251, 113, 133, ${(hitFlash * 0.9).toFixed(3)})`;
        ctx.lineWidth = 4;
        this._roundRect(
          ctx,
          -this.halfLength - 4,
          -this.halfWidth - 4,
          this.length + 8,
          this.width + 8,
          12
        );
        ctx.stroke();
        ctx.restore();
      }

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

    _drawSkidMarks(ctx) {
      ctx.save();
      ctx.fillStyle = '#0f172a';
      for (const mark of this.skidMarks) {
        const alpha = (mark.life / mark.maxLife) * 0.34;
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.translate(mark.x, mark.y);
        ctx.rotate(mark.angle);
        ctx.fillRect(-5, -2.5, 10, 5);
        ctx.restore();
      }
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
