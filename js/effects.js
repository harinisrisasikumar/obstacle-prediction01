/**
 * G0560 Obstacle Prediction — Lightweight Visual Effects System
 * Provides capped, delta-time-driven effects for:
 * - High-speed road wind streaks
 * - Exhaust dust puffs while accelerating
 * - Emerald burst particles on successful hazard prediction/dodge
 * - Low-life / high-urgency danger vignette
 * - Smooth screen fade transitions on state/level changes
 */
(function (root) {
  'use strict';

  const MAX_PARTICLES = 60;
  const MAX_STREAKS = 12;

  class VisualEffects {
    constructor() {
      this._particles = [];
      this._streaks = [];
      this._fireworks = [];
      this._fireworkTimer = 0;
      this._fireworkActive = false;
      this._transitionAlpha = 0;
      this._dangerLevel = 0;
      this._exhaustAccum = 0;
      this._streakAccum = 0;
      this._clock = 0;
    }

    /** Reset all active particles, streaks, and overlays. */
    reset() {
      this._particles = [];
      this._streaks = [];
      this._fireworks = [];
      this._fireworkTimer = 0;
      this._fireworkActive = false;
      this._transitionAlpha = 0;
      this._dangerLevel = 0;
      this._exhaustAccum = 0;
      this._streakAccum = 0;
      this._clock = 0;
    }

    /** Begin spawning celebratory firework/cracker bursts (used on WIN screen). */
    startFireworks(arena) {
      this._fireworkActive = true;
      this._fireworkTimer = 0;
      if (arena) {
        this._spawnCrackerBurst(arena.width * 0.25, arena.height * 0.3);
        this._spawnCrackerBurst(arena.width * 0.75, arena.height * 0.28);
      }
    }

    /** Advance firework bursts and spark trails. */
    updateFireworks(dt, arena) {
      const safeDt = Math.max(0, dt || 0);
      if (safeDt === 0) return;

      if (this._fireworkActive && arena) {
        this._fireworkTimer += safeDt;
        if (this._fireworkTimer >= 0.42) {
          this._fireworkTimer = 0;
          const x = arena.width * (0.14 + Math.random() * 0.72);
          const y = arena.height * (0.15 + Math.random() * 0.5);
          this._spawnCrackerBurst(x, y);
        }
      }

      for (let i = this._fireworks.length - 1; i >= 0; i -= 1) {
        const fw = this._fireworks[i];
        fw.age += safeDt;
        if (fw.age >= fw.duration) {
          this._fireworks.splice(i, 1);
          continue;
        }
        fw.x += fw.vx * safeDt;
        fw.y += fw.vy * safeDt;
        fw.vy += 120 * safeDt; // subtle gravity arc
        fw.vx *= Math.exp(-1.6 * safeDt);
      }
    }

    /** Render colorful cracker/firework sparks. */
    renderFireworks(ctx) {
      for (const fw of this._fireworks) {
        const t = Math.min(1, fw.age / fw.duration);
        const alpha = Math.max(0, 1 - t * t);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = fw.color;
        ctx.beginPath();
        ctx.arc(fw.x, fw.y, fw.size * (1 - t * 0.5), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _spawnCrackerBurst(x, y) {
      const palettes = [
        ['#fbbf24', '#fef08a', '#fb923c'],
        ['#34d399', '#6ee7b7', '#ffffff'],
        ['#38bdf8', '#7dd3fc', '#e0f2fe'],
        ['#fb7185', '#f472b6', '#fde68a'],
      ];
      const colors = palettes[Math.floor(Math.random() * palettes.length)];
      const count = 22;
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
        const speed = 75 + Math.random() * 145;
        this._fireworks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 2.5 + Math.random() * 2.5,
          color: colors[i % colors.length],
          age: 0,
          duration: 0.7 + Math.random() * 0.45,
        });
      }
      if (this._fireworks.length > 140) {
        this._fireworks.splice(0, this._fireworks.length - 140);
      }
    }

    /** Trigger a brief smooth screen fade transition. */
    triggerTransition(strength = 0.65) {
      this._transitionAlpha = Math.max(this._transitionAlpha, Math.min(1, strength));
    }

    /** Spawn a celebratory emerald particle burst on a successful obstacle dodge. */
    triggerDodgeBurst(x, y) {
      const colors = ['#34d399', '#6ee7b7', '#7dd3fc', '#f8fafc'];
      const count = 10;
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2;
        const speed = 70 + (i % 3) * 40;
        this._pushParticle({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 2.5 + (i % 2) * 1.4,
          color: colors[i % colors.length],
          age: 0,
          duration: 0.42,
        });
      }
    }

    /**
     * Advance all particle pools, speed streaks, danger pulse, and transitions.
     * @param {number} dt Delta time in seconds.
     * @param {object} [context]
     * @param {object} [context.player]
     * @param {object} [context.arena]
     * @param {number} [context.dangerTarget=0] 0..1 target danger vignette intensity
     */
    update(dt, context = {}) {
      const safeDt = Math.max(0, dt || 0);
      if (safeDt === 0) return;
      this._clock += safeDt;

      // Smooth fade transition decay
      if (this._transitionAlpha > 0) {
        this._transitionAlpha = Math.max(0, this._transitionAlpha - safeDt * 2.4);
      }

      // Smoothly blend danger vignette intensity
      const target = Math.max(0, Math.min(1, context.dangerTarget || 0));
      const blend = 1 - Math.exp(-6 * safeDt);
      this._dangerLevel += (target - this._dangerLevel) * blend;

      const player = context.player;
      const arena = context.arena;

      // Exhaust dust puffs when accelerating
      if (player && player.isAccelerating && player.getSpeedRatio() > 0.1) {
        this._exhaustAccum += safeDt;
        if (this._exhaustAccum >= 0.055) {
          this._exhaustAccum = 0;
          const cos = Math.cos(player.angle);
          const sin = Math.sin(player.angle);
          this._pushParticle({
            x: player.x - player.halfLength * cos,
            y: player.y - player.halfLength * sin,
            vx: -60 - player.getSpeedRatio() * 50,
            vy: Math.sin(this._clock * 17) * 18,
            size: 3.5 + player.getSpeedRatio() * 2.5,
            color: 'rgba(203, 213, 225, 0.55)',
            age: 0,
            duration: 0.32,
          });
        }
      }

      // High-speed ambient road wind streaks
      if (player && arena && player.getSpeedRatio() > 0.55) {
        this._streakAccum += safeDt;
        if (this._streakAccum >= 0.075 && this._streaks.length < MAX_STREAKS) {
          this._streakAccum = 0;
          const frac = (Math.sin(this._clock * 31.7 + this._streaks.length) + 1) * 0.5;
          this._streaks.push({
            x: arena.trackRight - 10,
            y: arena.roadTop + 16 + frac * (arena.roadHeight - 32),
            length: 44 + player.getSpeedRatio() * 56,
            speed: 520 + player.getSpeedRatio() * 440,
            alpha: 0.16 + (player.getSpeedRatio() - 0.55) * 0.35,
          });
        }
      }

      for (let i = this._streaks.length - 1; i >= 0; i -= 1) {
        const s = this._streaks[i];
        s.x -= s.speed * safeDt;
        if (arena && s.x + s.length < arena.trackX) {
          this._streaks.splice(i, 1);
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
        p.vx *= Math.exp(-3.2 * safeDt);
        p.vy *= Math.exp(-3.2 * safeDt);
      }
    }

    /** Render background speed streaks (under player car). */
    renderStreaks(ctx) {
      if (this._streaks.length === 0) return;
      ctx.save();
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      for (const s of this._streaks) {
        ctx.strokeStyle = `rgba(186, 230, 253, ${s.alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x + s.length, s.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    /** Render foreground particles, danger vignette, and screen transition fade. */
    renderOverlay(ctx, arena) {
      for (const p of this._particles) {
        const t = Math.min(1, p.age / p.duration);
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - t * 0.45), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (this._dangerLevel > 0.04 && arena) {
        const pulse = (Math.sin(this._clock * 7) + 1) * 0.5;
        const alpha = this._dangerLevel * (0.14 + pulse * 0.14);
        ctx.save();
        ctx.strokeStyle = `rgba(251, 113, 133, ${(alpha * 2.2).toFixed(3)})`;
        ctx.lineWidth = 10;
        ctx.strokeRect(
          arena.trackX + 5,
          arena.roadTop + 5,
          arena.trackWidth - 10,
          arena.roadHeight - 10
        );
        ctx.restore();
      }

      if (this._transitionAlpha > 0.01 && arena) {
        ctx.save();
        ctx.fillStyle = `rgba(6, 12, 24, ${this._transitionAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, arena.width, arena.height);
        ctx.restore();
      }
    }

    _pushParticle(p) {
      this._particles.push(p);
      if (this._particles.length > MAX_PARTICLES) {
        this._particles.shift();
      }
    }
  }

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.MAX_PARTICLES = MAX_PARTICLES;
  namespace.MAX_STREAKS = MAX_STREAKS;
  namespace.VisualEffects = VisualEffects;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { MAX_PARTICLES, MAX_STREAKS, VisualEffects };
  }
})(typeof window !== 'undefined' ? window : globalThis);
