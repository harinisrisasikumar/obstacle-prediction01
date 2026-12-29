/**
 * G0560 Obstacle Prediction — Collision Detection & Impact Feedback System
 * Handles AABB vs AABB and AABB vs Ellipse/Circle checks against ACTIVE obstacles only,
 * ignores hidden/warning/cleared obstacles, prevents repeated damage from a single
 * collision, and renders impact sparks, shockwaves, and damage flash feedback.
 */
(function (root) {
  'use strict';

  const obstaclesModule =
    root.G0560 && root.G0560.ObstacleState
      ? root.G0560
      : typeof require !== 'undefined'
        ? require('./obstacles.js')
        : null;

  const { ObstacleState, ObstacleType } = obstaclesModule;

  /**
   * Axis-aligned bounding-box overlap test.
   * @param {{left: number, right: number, top: number, bottom: number}} a
   * @param {{left: number, right: number, top: number, bottom: number}} b
   * @returns {boolean}
   */
  function aabbOverlap(a, b) {
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  }

  /**
   * Axis-aligned bounding-box vs ellipse (circle-generalized) overlap test.
   * Ideal for rounded hazards like oil slicks and sinkholes.
   * @param {{left: number, right: number, top: number, bottom: number}} rect
   * @param {number} cx
   * @param {number} cy
   * @param {number} rx
   * @param {number} ry
   * @returns {boolean}
   */
  function rectEllipseOverlap(rect, cx, cy, rx, ry) {
    if (rx <= 0 || ry <= 0) return false;
    const closestX = Math.max(rect.left, Math.min(cx, rect.right));
    const closestY = Math.max(rect.top, Math.min(cy, rect.bottom));
    const dx = (closestX - cx) / rx;
    const dy = (closestY - cy) / ry;
    return dx * dx + dy * dy < 1;
  }

  /**
   * Compute a slightly inset player hitbox so near-misses feel fair and arcade-accurate.
   * @param {object} player
   * @param {number} [inset=6]
   */
  function getPlayerHitbox(player, inset = 6) {
    const raw = player.getBounds();
    return {
      left: raw.left + inset,
      right: raw.right - inset,
      top: raw.top + inset,
      bottom: raw.bottom - inset,
    };
  }

  /**
   * Test whether the player hitbox collides with a single obstacle record.
   * Strictly ignores non-ACTIVE or non-collidable (hidden/warning/cleared) obstacles.
   * @param {{left: number, right: number, top: number, bottom: number}} playerBox
   * @param {object} obs
   * @returns {boolean}
   */
  function checkPlayerObstacleCollision(playerBox, obs) {
    if (!obs || obs.state !== ObstacleState.ACTIVE || !obs.collidable) {
      return false;
    }

    // Use ellipse collision for rounded hazards, slightly-inset AABB for angular hazards
    if (obs.type === ObstacleType.OIL_SLICK || obs.type === ObstacleType.SINKHOLE) {
      return rectEllipseOverlap(
        playerBox,
        obs.x,
        obs.y,
        obs.width * 0.44,
        obs.height * 0.44
      );
    }

    const inset = 3;
    const obsBox = {
      left: obs.bounds.left + inset,
      right: obs.bounds.right - inset,
      top: obs.bounds.top + inset,
      bottom: obs.bounds.bottom - inset,
    };
    return aabbOverlap(playerBox, obsBox);
  }

  class CollisionSystem {
    /**
     * @param {object} [options]
     * @param {number} [options.maxLives=3]
     * @param {number} [options.invulnerabilityDuration=1.5]
     * @param {number} [options.hitboxInset=6]
     */
    constructor(options = {}) {
      this.maxLives = typeof options.maxLives === 'number' && options.maxLives > 0 ? options.maxLives : 3;
      this.invulnerabilityDuration =
        typeof options.invulnerabilityDuration === 'number' && options.invulnerabilityDuration > 0
          ? options.invulnerabilityDuration
          : 1.5;
      this.hitSpeedRetention =
        typeof options.hitSpeedRetention === 'number' ? options.hitSpeedRetention : 0.45;
      this.oilSpeedRetention =
        typeof options.oilSpeedRetention === 'number' ? options.oilSpeedRetention : 0.65;
      this.hitboxInset = typeof options.hitboxInset === 'number' ? options.hitboxInset : 6;

      this.lives = this.maxLives;
      this.invulnerableTimer = 0;
      this.damageFlash = 0;
      this.shakeTimer = 0;
      this.shakeIntensity = 0;
      this.hitCount = 0;

      // Track obstacle IDs already processed so a single obstacle never deals repeated damage
      this._hitObstacleIds = new Set();
      this._effects = [];
      this._particles = [];
    }

    /** Reset lives, timers, per-obstacle hit guards, and visual effects. */
    reset() {
      this.lives = this.maxLives;
      this.invulnerableTimer = 0;
      this.damageFlash = 0;
      this.shakeTimer = 0;
      this.shakeIntensity = 0;
      this.hitCount = 0;
      this._hitObstacleIds.clear();
      this._effects = [];
      this._particles = [];
    }

    /** @returns {boolean} */
    isInvulnerable() {
      return this.invulnerableTimer > 0;
    }

    /** @returns {boolean} */
    isDefeated() {
      return this.lives <= 0;
    }

    /** @returns {{x: number, y: number}} Small deterministic-style screen shake offset. */
    getShakeOffset() {
      if (this.shakeTimer <= 0) return { x: 0, y: 0 };
      const decay = Math.min(1, this.shakeTimer / 0.25);
      const amp = this.shakeIntensity * decay;
      return {
        x: Math.sin(this.shakeTimer * 95) * amp,
        y: Math.cos(this.shakeTimer * 120) * amp * 0.7,
      };
    }

    /**
     * Advance invulnerability, flash, shake, shockwave, and spark animations.
     * @param {number} dt Delta time in seconds.
     */
    update(dt) {
      const safeDt = Math.max(0, dt || 0);
      if (safeDt === 0) return;

      if (this.invulnerableTimer > 0) {
        this.invulnerableTimer = Math.max(0, this.invulnerableTimer - safeDt);
      }
      if (this.damageFlash > 0) {
        this.damageFlash = Math.max(0, this.damageFlash - safeDt * 3.2);
      }
      if (this.shakeTimer > 0) {
        this.shakeTimer = Math.max(0, this.shakeTimer - safeDt);
      }

      for (let i = this._effects.length - 1; i >= 0; i -= 1) {
        const fx = this._effects[i];
        fx.age += safeDt;
        if (fx.age >= fx.duration) {
          this._effects.splice(i, 1);
        }
      }

      for (let i = this._particles.length - 1; i >= 0; i -= 1) {
        const p = this._particles[i];
        p.age += safeDt;
        if (p.age >= p.duration) {
          this._particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * safeDt;
        p.y += p.vy * safeDt;
        p.vx *= Math.exp(-3.5 * safeDt);
        p.vy *= Math.exp(-3.5 * safeDt);
      }
    }

    /**
     * Check player against active/collidable obstacles and apply damage at most once
     * per obstacle collision (and never while invulnerable).
     * @param {object} player
     * @param {Array<object>} obstacles
     * @returns {object|null} Collision event record if damage was applied, otherwise null.
     */
    check(player, obstacles = []) {
      if (!player || !Array.isArray(obstacles)) return null;

      const playerBox = getPlayerHitbox(player, this.hitboxInset);

      for (const obs of obstacles) {
        // Strictly ignore hidden, warning, cleared, or non-collidable obstacles
        if (!obs || obs.state !== ObstacleState.ACTIVE || !obs.collidable) {
          continue;
        }
        if (this._hitObstacleIds.has(obs.id)) {
          continue;
        }
        if (!checkPlayerObstacleCollision(playerBox, obs)) {
          continue;
        }

        // Already invulnerable: ignore damage for now
        if (this.isInvulnerable()) {
          continue;
        }

        // Register single hit guard so this obstacle never deals repeated damage
        this._hitObstacleIds.add(obs.id);
        this.lives = Math.max(0, this.lives - 1);
        this.hitCount += 1;
        this.invulnerableTimer = this.invulnerabilityDuration;
        this.damageFlash = 1.0;
        this.shakeTimer = 0.28;
        this.shakeIntensity = obs.severity >= 2 ? 9 : 6;

        // Arcade impact feedback: reduce forward speed slightly on collision
        if (typeof player.vx === 'number') {
          player.vx *=
            obs.type === ObstacleType.OIL_SLICK
              ? this.oilSpeedRetention
              : this.hitSpeedRetention;
        }

        const impactX = (player.x + obs.x) * 0.5;
        const impactY = (player.y + obs.y) * 0.5;
        this._spawnImpactEffects(impactX, impactY, obs);

        return {
          obstacleId: obs.id,
          type: obs.type,
          x: impactX,
          y: impactY,
          livesRemaining: this.lives,
          defeated: this.lives <= 0,
        };
      }

      return null;
    }

    /**
     * Render collision shockwaves, spark particles, and subtle damage flash vignette.
     * @param {CanvasRenderingContext2D} ctx
     * @param {import('./arena.js').Arena} arena
     */
    renderEffects(ctx, arena) {
      // Shockwave rings & HIT callouts
      for (const fx of this._effects) {
        const t = Math.min(1, fx.age / fx.duration);
        const alpha = 1 - t;
        const radius = 14 + t * 56;

        ctx.save();
        ctx.translate(fx.x, fx.y);
        ctx.strokeStyle = `rgba(251, 113, 133, ${(alpha * 0.9).toFixed(3)})`;
        ctx.lineWidth = Math.max(1, 5 * alpha);
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = `rgba(255, 228, 230, ${alpha.toFixed(3)})`;
        ctx.font = '800 13px "Cascadia Code", "Consolas", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('HIT!', 0, -18 - t * 22);
        ctx.restore();
      }

      // Impact sparks
      for (const p of this._particles) {
        const t = Math.min(1, p.age / p.duration);
        const alpha = 1 - t;
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - t * 0.5), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Damage flash overlay across arena border
      if (this.damageFlash > 0.01 && arena) {
        ctx.save();
        ctx.fillStyle = `rgba(251, 113, 133, ${(this.damageFlash * 0.22).toFixed(3)})`;
        ctx.fillRect(arena.trackX, arena.roadTop, arena.trackWidth, arena.roadHeight);
        ctx.strokeStyle = `rgba(251, 113, 133, ${(this.damageFlash * 0.78).toFixed(3)})`;
        ctx.lineWidth = 8;
        ctx.strokeRect(
          arena.trackX + 4,
          arena.roadTop + 4,
          arena.trackWidth - 8,
          arena.roadHeight - 8
        );
        ctx.restore();
      }
    }

    _spawnImpactEffects(x, y, obs) {
      this._effects.push({
        x,
        y,
        type: obs.type,
        age: 0,
        duration: 0.45,
      });

      const colors = ['#fef08a', '#fb923c', '#fb7185', '#f8fafc'];
      const count = 14;
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.14;
        const speed = 90 + (i % 4) * 55;
        this._particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 2.5 + (i % 3) * 1.2,
          color: colors[i % colors.length],
          age: 0,
          duration: 0.35 + (i % 3) * 0.08,
        });
      }
    }
  }

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.aabbOverlap = aabbOverlap;
  namespace.rectEllipseOverlap = rectEllipseOverlap;
  namespace.getPlayerHitbox = getPlayerHitbox;
  namespace.checkPlayerObstacleCollision = checkPlayerObstacleCollision;
  namespace.CollisionSystem = CollisionSystem;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      aabbOverlap,
      rectEllipseOverlap,
      getPlayerHitbox,
      checkPlayerObstacleCollision,
      CollisionSystem,
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
