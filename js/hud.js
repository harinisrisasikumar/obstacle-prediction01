/**
 * G0560 Obstacle Prediction — Score, Timer & Avoidance Feedback System
 * Tracks player score, remaining round time, obstacle prediction progress,
 * successful dodge streaks, and floating canvas feedback popups.
 */
(function (root) {
  'use strict';

  const obstaclesModule =
    root.G0560 && root.G0560.ObstacleState
      ? root.G0560
      : typeof require !== 'undefined'
        ? require('./obstacles.js')
        : null;

  const { ObstacleState } = obstaclesModule;

  class HudSystem {
    /**
     * @param {object} [options]
     * @param {number} [options.roundDuration=60]
     * @param {number} [options.dodgePoints=100]
     * @param {number} [options.streakBonus=25]
     */
    constructor(options = {}) {
      this.roundDuration =
        typeof options.roundDuration === 'number' && options.roundDuration > 0
          ? options.roundDuration
          : 60;
      this.dodgePoints = typeof options.dodgePoints === 'number' ? options.dodgePoints : 100;
      this.streakBonus = typeof options.streakBonus === 'number' ? options.streakBonus : 25;

      this.score = 0;
      this.remainingTime = this.roundDuration;
      this.dodgedCount = 0;
      this.totalObstacles = 0;
      this.streak = 0;
      this.bestStreak = 0;
      this.scorePulse = 0;
      this._resolvedIds = new Set();
      this._popups = [];
    }

    /** Reset all score, timer, avoidance tracking, and popups. */
    reset(totalObstacles = 0) {
      this.score = 0;
      this.remainingTime = this.roundDuration;
      this.dodgedCount = 0;
      this.totalObstacles = totalObstacles;
      this.streak = 0;
      this.bestStreak = 0;
      this.scorePulse = 0;
      this._resolvedIds.clear();
      this._popups = [];
    }

    /** @returns {boolean} True when countdown timer reaches zero. */
    isTimeUp() {
      return this.remainingTime <= 0;
    }

    /** @returns {number} 0..1 progress of hazards resolved/predicted. */
    getPredictionProgress(resolvedOverride) {
      const total = this.totalObstacles;
      if (total <= 0) return 0;
      const done =
        typeof resolvedOverride === 'number' ? resolvedOverride : this._resolvedIds.size;
      return Math.max(0, Math.min(1, done / total));
    }

    /** Format remaining time as MM:SS. */
    getFormattedTime() {
      const clamped = Math.max(0, Math.ceil(this.remainingTime));
      const mins = Math.floor(clamped / 60);
      const secs = clamped % 60;
      return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }

    /** Record a collision hit, resetting dodge streak and marking obstacle resolved. */
    recordHit(obstacleId) {
      this.streak = 0;
      if (obstacleId) {
        this._resolvedIds.add(obstacleId);
      }
    }

    /**
     * Advance round timer, pulse decay, and floating popup animations.
     * @param {number} dt Delta time in seconds.
     */
    update(dt) {
      const safeDt = Math.max(0, dt || 0);
      if (safeDt === 0) return;

      this.remainingTime = Math.max(0, this.remainingTime - safeDt);

      if (this.scorePulse > 0) {
        this.scorePulse = Math.max(0, this.scorePulse - safeDt * 3.5);
      }

      for (let i = this._popups.length - 1; i >= 0; i -= 1) {
        const p = this._popups[i];
        p.age += safeDt;
        p.y += p.vy * safeDt;
        if (p.age >= p.duration) {
          this._popups.splice(i, 1);
        }
      }
    }

    /**
     * Detect obstacles successfully avoided by the player:
     * - The player drives cleanly past an ACTIVE or WARNING obstacle (`player.left > obs.right`)
     * - Or an obstacle clears safely while unresolved.
     * Awards dodge points, increments streak, and spawns floating visual feedback.
     *
     * @param {object} player
     * @param {Array<object>} obstacles
     * @returns {Array<object>} Newly awarded dodge events.
     */
    checkAvoidance(player, obstacles = []) {
      if (!player || !Array.isArray(obstacles)) return [];
      this.totalObstacles = obstacles.length;

      const playerLeft = player.getBounds().left;
      const events = [];

      for (const obs of obstacles) {
        if (!obs || this._resolvedIds.has(obs.id)) continue;

        const passedCleanly =
          (obs.state === ObstacleState.ACTIVE || obs.state === ObstacleState.WARNING) &&
          playerLeft > obs.bounds.right + 8;
        const clearedSafely = obs.state === ObstacleState.CLEARED && obs.hasActivated;

        if (!passedCleanly && !clearedSafely) continue;

        this._resolvedIds.add(obs.id);
        this.dodgedCount += 1;
        this.streak += 1;
        if (this.streak > this.bestStreak) {
          this.bestStreak = this.streak;
        }

        const bonus = (this.streak - 1) * this.streakBonus;
        const gained = this.dodgePoints + bonus;
        this.score += gained;
        this.scorePulse = 1.0;

        const label =
          this.streak >= 2 ? `+${gained} DODGE x${this.streak}` : `+${gained} DODGE!`;

        this._popups.push({
          x: Math.min(player.x, obs.x + 28),
          y: Math.max(175, player.y - 28),
          vy: -42,
          text: label,
          age: 0,
          duration: 0.95,
          color: this.streak >= 2 ? '#34d399' : '#7dd3fc',
        });

        events.push({ obstacleId: obs.id, points: gained, streak: this.streak });
      }

      return events;
    }

    /**
     * Render floating dodge/score popups on the canvas.
     * @param {CanvasRenderingContext2D} ctx
     */
    renderPopups(ctx) {
      for (const p of this._popups) {
        const t = Math.min(1, p.age / p.duration);
        const alpha = Math.max(0, 1 - t * t);
        const scale = t < 0.18 ? 0.8 + (t / 0.18) * 0.3 : 1.1 - t * 0.1;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(scale, scale);
        ctx.globalAlpha = alpha;
        ctx.font = '800 14px "Cascadia Code", "Consolas", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Crisp dark halo for high readability over asphalt
        ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)';
        ctx.lineWidth = 4;
        ctx.strokeText(p.text, 0, 0);

        ctx.fillStyle = p.color;
        ctx.fillText(p.text, 0, 0);
        ctx.restore();
      }
    }
  }

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.HudSystem = HudSystem;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { HudSystem };
  }
})(typeof window !== 'undefined' ? window : globalThis);
