/**
 * G0560 Obstacle Prediction — Collision Detection, Health & Damage Feedback
 * Performs sprite-matched collision checks (AABB & Ellipse-AABB) exclusively
 * against ACTIVE obstacles, prevents repeated hits from the same obstacle,
 * manages lives & temporary invulnerability, and renders impact animations.
 */
(function (root) {
  'use strict';

  const configModule =
    root.G0560 && root.G0560.CONFIG
      ? root.G0560
      : typeof require !== 'undefined'
        ? require('./config.js')
        : null;

  const obstaclesModule =
    root.G0560 && root.G0560.ObstacleState
      ? root.G0560
      : typeof require !== 'undefined'
        ? require('./obstacles.js')
        : null;

  const { CONFIG } = configModule;
  const { ObstacleState, ObstacleType } = obstaclesModule;

  const IMPACT_LABELS = Object.freeze({
    [ObstacleType.OIL_SLICK]: { text: 'SLIP!', color: '#38bdf8' },
    [ObstacleType.SPIKE_STRIP]: { text: 'SPIKES!', color: '#fb7185' },
    [ObstacleType.BARRIER]: { text: 'CRASH!', color: '#fbbf24' },
    [ObstacleType.SINKHOLE]: { text: 'DROP!', color: '#f43f5e' },
  });

  /**
   * Axis-aligned rectangle overlap test.
   * @param {{left: number, right: number, top: number, bottom: number}} a
   * @param {{left: number, right: number, top: number, bottom: number}} b
   * @returns {boolean}
   */
  function checkAABBOverlap(a, b) {
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  }

  /**
   * Check overlap between an axis-aligned rectangle and an ellipse.
   * Uses the closest point on the rectangle normalized into ellipse space.
   * @param {{left: number, right: number, top: number, bottom: number}} rect
   * @param {{cx: number, cy: number, rx: number, ry: number}} ellipse
   * @returns {boolean}
   */
  function checkEllipseAABBOverlap(rect, ellipse) {
    if (ellipse.rx <= 0 || ellipse.ry <= 0) return false;
    const closestX = Math.max(rect.left, Math.min(ellipse.cx, rect.right));
    const closestY = Math.max(rect.top, Math.min(ellipse.cy, rect.bottom));
    const dx = (closestX - ellipse.cx) / ellipse.rx;
    const dy = (closestY - ellipse.cy) / ellipse.ry;
    return dx * dx + dy * dy <= 1;
  }

  /**
   * Compute a fair, slightly inset sprite hitbox for the player vehicle.
   * @param {import('./player.js').PlayerVehicle} player
   * @param {object} [cfg]
   */
  function getPlayerHitbox(player, cfg = CONFIG.COLLISION) {
    const raw = player.getBounds();
    const ix = cfg.PLAYER_INSET_X || 0;
    const iy = cfg.PLAYER_INSET_Y || 0;
    return {
      left: raw.left + ix,
      right: raw.right - ix,
      top: raw.top + iy,
      bottom: raw.bottom - iy,
    };
  }

  /**
   * Compute sprite-matched hitbox geometry for an active obstacle record.
   * @param {object} obs
   * @param {object} [cfg]
   */
  function getObstacleHitbox(obs, cfg = CONFIG.COLLISION) {
    const inset = cfg.OBSTACLE_INSET || 0;
    const hw = Math.max(4, obs.width / 2 - inset);
    const hh = Math.max(4, obs.height / 2 - inset);
    const isEllipse =
      obs.type === ObstacleType.OIL_SLICK || obs.type === ObstacleType.SINKHOLE;

    return {
      shape: isEllipse ? 'ellipse' : 'rect',
      left: obs.x - hw,
      right: obs.x + hw,
      top: obs.y - hh,
      bottom: obs.y + hh,
      cx: obs.x,
      cy: obs.y,
      rx: hw,
      ry: hh,
    };
  }

  /**
   * Test whether the player hitbox intersects an obstacle's sprite-matched hitbox.
   * @param {object} playerBox
   * @param {object} obsBox
   * @returns {boolean}
   */
  function hitboxesOverlap(playerBox, obsBox) {
    if (obsBox.shape === 'ellipse') {
      return checkEllipseAABBOverlap(playerBox, obsBox);
    }
    return checkAABBOverlap(playerBox, obsBox);
  }

  class CollisionSystem {
    /**
     * @param {object} [options]
     * @param {number} [options.maxLives]
     * @param {number} [options.invulnerabilityDuration]
     */
    constructor(options = {}) {
      this.cfg = Object.assign({}, CONFIG.COLLISION, options);
      this.maxLives =
        typeof options.maxLives === 'number' && options.maxLives > 0
          ? Math.floor(options.maxLives)
          : this.cfg.MAX_LIVES;
      this.invulnerabilityDuration =
        typeof options.invulnerabilityDuration === 'number' &&
        options.invulnerabilityDuration >= 0
          ? options.invulnerabilityDuration
          : this.cfg.INVULNERABILITY_DURATION;

      this._listeners = new Set();
      this.lives = this.maxLives;
      this.invulnerableTimer = 0;
      this._hitObstacleIds = new Set();
      this.totalHits = 0;
      this.lastHit = null;

      // Transient visual feedback state
      this._particles = [];
      this._rings = [];
      this._popups = [];
      this._shakeTimer = 0;
      this._flashTimer = 0;
      this._shakeX = 0;
      this._shakeY = 0;
      this._fxTime = 0;
    }

    /** Subscribe to collision events. Returns unsubscribe function. */
    subscribe(listener) {
      this._listeners.add(listener);
      return () => {
        this._listeners.delete(listener);
      };
    }

    /** Restore health, immunity, hit history, and feedback effects for a new run. */
    reset() {
      this.lives = this.maxLives;
      this.invulnerableTimer = 0;
      this._hitObstacleIds.clear();
      this.totalHits = 0;
      this.lastHit = null;
      this._particles = [];
      this._rings = [];
      this._popups = [];
      this._shakeTimer = 0;
      this._flashTimer = 0;
      this._shakeX = 0;
      this._shakeY = 0;
      this._fxTime = 0;
    }

    isInvulnerable() {
      return this.invulnerableTimer > 0;
    }

    isDepleted() {
      return this.lives <= 0;
    }

    getLives() {
      return this.lives;
    }

    getMaxLives() {
      return this.maxLives;
    }

    /** Returns true if this obstacle ID has already damaged the player this run. */
    hasHitObstacle(id) {
      return this._hitObstacleIds.has(id);
    }

    /** Current camera micro-shake offset in virtual pixels. */
    getShakeOffset() {
      return { x: this._shakeX, y: this._shakeY };
    }

    /** Current damage vignette flash intensity (0..1). */
    getDamageFlash() {
      return this.cfg.FLASH_DURATION > 0
        ? Math.max(0, Math.min(1, this._flashTimer / this.cfg.FLASH_DURATION))
        : 0;
    }

    /** Visual invulnerability blink toggle (smoothly alternates during grace period). */
    getInvulnerabilityBlinkAlpha() {
      if (this.invulnerableTimer <= 0) return 1;
      const wave = Math.sin(this._fxTime * 28);
      return wave > 0 ? 1 : 0.42;
    }

    /**
     * Advance invulnerability timer and collision visual effects, then check
     * player against currently ACTIVE obstacles.
     *
     * @param {number} dt Delta time in seconds.
     * @param {import('./player.js').PlayerVehicle} player
     * @param {import('./obstacles.js').ObstacleManager} obstacleManager
     * @returns {object|null} Collision event record if a hit occurred this frame.
     */
    update(dt, player, obstacleManager) {
      const safeDt = Math.max(0, dt || 0);
      if (safeDt === 0) return null;

      this._fxTime += safeDt;

      // Update timers & visual effects strictly with delta time
      if (this.invulnerableTimer > 0) {
        this.invulnerableTimer = Math.max(0, this.invulnerableTimer - safeDt);
      }

      if (this._flashTimer > 0) {
        this._flashTimer = Math.max(0, this._flashTimer - safeDt);
      }

      if (this._shakeTimer > 0) {
        this._shakeTimer = Math.max(0, this._shakeTimer - safeDt);
        const strength = (this._shakeTimer / this.cfg.SHAKE_DURATION) * this.cfg.SHAKE_MAGNITUDE;
        this._shakeX = Math.sin(this._fxTime * 68) * strength;
        this._shakeY = Math.cos(this._fxTime * 54) * strength * 0.7;
      } else {
        this._shakeX = 0;
        this._shakeY = 0;
      }

      this._updateEffects(safeDt);

      // Skip collision checks while temporarily invulnerable or depleted
      if (!player || !obstacleManager || this.invulnerableTimer > 0 || this.lives <= 0) {
        return null;
      }

      const playerBox = getPlayerHitbox(player, this.cfg);
      const candidates = obstacleManager.getCollidable();

      for (const obs of candidates) {
        // Strictly ignore hidden, warning, or cleared obstacles
        if (!obs || obs.state !== ObstacleState.ACTIVE || !obs.collidable) continue;
        // Prevent repeated damage from a single obstacle
        if (this._hitObstacleIds.has(obs.id)) continue;

        const obsBox = getObstacleHitbox(obs, this.cfg);
        if (hitboxesOverlap(playerBox, obsBox)) {
          return this._registerCollision(player, obs);
        }
      }

      return null;
    }

    _registerCollision(player, obs) {
      this._hitObstacleIds.add(obs.id);
      this.totalHits += 1;
      this.lives = Math.max(0, this.lives - 1);
      this.invulnerableTimer = this.invulnerabilityDuration;
      this._shakeTimer = this.cfg.SHAKE_DURATION;
      this._flashTimer = this.cfg.FLASH_DURATION;

      // Crisp arcade impact feel on vehicle velocity
      if (obs.type === ObstacleType.OIL_SLICK) {
        player.vx *= 0.8;
        player.vy += (player.y <= obs.y ? -1 : 1) * 140;
      } else {
        player.vx *= 0.45;
      }

      const contactX = (player.x + obs.x) * 0.5;
      const contactY = (player.y + obs.y) * 0.5;
      const meta = IMPACT_LABELS[obs.type] || { text: 'HIT!', color: '#fb7185' };

      this._spawnImpactEffects(contactX, contactY, meta.color, meta.text);

      const event = {
        obstacleId: obs.id,
        obstacleType: obs.type,
        x: contactX,
        y: contactY,
        livesRemaining: this.lives,
        totalHits: this.totalHits,
        depleted: this.lives <= 0,
      };
      this.lastHit = event;

      for (const listener of this._listeners) {
        listener(event);
      }

      return event;
    }

    _spawnImpactEffects(x, y, color, text) {
      // Burst of sparks & debris
      const count = 14;
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2 + (i % 2 === 0 ? 0.14 : -0.1);
        const speed = 95 + (i % 4) * 48;
        this._particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 3 + (i % 3) * 1.6,
          color: i % 3 === 0 ? '#ffffff' : color,
          life: 0.42 + (i % 3) * 0.08,
          maxLife: 0.58,
        });
      }

      // Expanding shockwave ring
      this._rings.push({
        x,
        y,
        color,
        age: 0,
        duration: 0.4,
      });

      // Floating damage callout
      this._popups.push({
        x,
        y: y - 22,
        text,
        color,
        age: 0,
        duration: 0.72,
      });
    }

    _updateEffects(dt) {
      for (let i = this._particles.length - 1; i >= 0; i -= 1) {
        const p = this._particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this._particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const drag = Math.exp(-5.5 * dt);
        p.vx *= drag;
        p.vy *= drag;
      }

      for (let i = this._rings.length - 1; i >= 0; i -= 1) {
        const r = this._rings[i];
        r.age += dt;
        if (r.age >= r.duration) {
          this._rings.splice(i, 1);
        }
      }

      for (let i = this._popups.length - 1; i >= 0; i -= 1) {
        const pop = this._popups[i];
        pop.age += dt;
        pop.y -= 34 * dt;
        if (pop.age >= pop.duration) {
          this._popups.splice(i, 1);
        }
      }
    }

    /**
     * Render collision spark particles, shockwave rings, floating labels,
     * and the subtle crimson screen-edge damage flash.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} width Virtual viewport width
     * @param {number} height Virtual viewport height
     */
    renderEffects(ctx, width = CONFIG.VIRTUAL_WIDTH, height = CONFIG.VIRTUAL_HEIGHT) {
      // Shockwave rings
      for (const r of this._rings) {
        const t = Math.min(1, r.age / r.duration);
        const alpha = 1 - t;
        ctx.save();
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = alpha * 0.9;
        ctx.lineWidth = Math.max(1, 5 * alpha);
        ctx.beginPath();
        ctx.arc(r.x, r.y, 12 + t * 56, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Impact sparks & debris
      for (const p of this._particles) {
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * alpha), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Floating impact callouts
      for (const pop of this._popups) {
        const t = Math.min(1, pop.age / pop.duration);
        const alpha = t < 0.7 ? 1 : (1 - t) / 0.3;
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.font = '900 18px "Cascadia Code", "Consolas", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#0f172a';
        ctx.fillText(pop.text, pop.x + 1.5, pop.y + 1.5);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }

      // Screen-edge crimson damage vignette flash
      const flash = this.getDamageFlash();
      if (flash > 0.01) {
        ctx.save();
        ctx.fillStyle = `rgba(244, 63, 94, ${(flash * 0.24).toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
        ctx.strokeStyle = `rgba(251, 113, 133, ${(flash * 0.75).toFixed(3)})`;
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, width - 10, height - 10);
        ctx.restore();
      }
    }
  }

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.CollisionSystem = CollisionSystem;
  namespace.checkAABBOverlap = checkAABBOverlap;
  namespace.checkEllipseAABBOverlap = checkEllipseAABBOverlap;
  namespace.getPlayerHitbox = getPlayerHitbox;
  namespace.getObstacleHitbox = getObstacleHitbox;
  namespace.hitboxesOverlap = hitboxesOverlap;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      CollisionSystem,
      checkAABBOverlap,
      checkEllipseAABBOverlap,
      getPlayerHitbox,
      getObstacleHitbox,
      hitboxesOverlap,
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
