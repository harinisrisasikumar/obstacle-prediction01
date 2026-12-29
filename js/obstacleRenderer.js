/**
 * G0560 Obstacle Prediction — Obstacle Renderer
 * Pure presentation layer reading obstacle data records from ObstacleManager.
 * Respects `obs.visible`: hidden obstacles and hidden-during-warning obstacles
 * are strictly skipped until their warning period finishes.
 */
(function (root) {
  'use strict';

  const obstaclesModule =
    root.G0560 && root.G0560.ObstacleType
      ? root.G0560
      : typeof require !== 'undefined'
        ? require('./obstacles.js')
        : null;

  const { ObstacleType, ObstacleState } = obstaclesModule;

  class ObstacleRenderer {
    /**
     * Draw all renderable obstacles from a list or ObstacleManager snapshot.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Array<object>} obstacles
     * @param {object} [options]
     * @param {number} [options.elapsedTime=0]
     * @param {boolean} [options.animate=true]
     */
    render(ctx, obstacles = [], options = {}) {
      const elapsedTime = options.elapsedTime || 0;
      const animate = options.animate !== false;

      for (const obs of obstacles) {
        if (!obs || !obs.visible) continue;

        ctx.save();
        ctx.translate(obs.x, obs.y);

        // If explicitly opted-in to be visible during WARNING, render translucent preview
        if (obs.state === ObstacleState.WARNING) {
          const pulse = animate ? 0.35 + (Math.sin(elapsedTime * 10) + 1) * 0.12 : 0.4;
          ctx.globalAlpha = pulse;
        }

        // Brief crisp reveal pop-in scale when first transitioning to ACTIVE
        if (obs.state === ObstacleState.ACTIVE && obs.elapsedInState < 0.18) {
          const t = obs.elapsedInState / 0.18;
          const eased = 0.72 + 0.28 * (1 - Math.pow(1 - t, 3));
          ctx.scale(eased, eased);
        }

        // Subtle fade-out right before clearing
        if (
          obs.state === ObstacleState.ACTIVE &&
          typeof obs.remainingInState === 'number' &&
          obs.remainingInState < 0.3
        ) {
          ctx.globalAlpha = Math.max(0.15, obs.remainingInState / 0.3);
        }

        // Fresh activation crimson glow halo signaling active danger
        if (obs.state === ObstacleState.ACTIVE && obs.elapsedInState < 0.55) {
          const glowAlpha = (1 - obs.elapsedInState / 0.55) * 0.55;
          ctx.save();
          ctx.strokeStyle = `rgba(251, 113, 133, ${glowAlpha.toFixed(3)})`;
          ctx.lineWidth = 3.5;
          ctx.strokeRect(
            -obs.width / 2 - 5,
            -obs.height / 2 - 5,
            obs.width + 10,
            obs.height + 10
          );
          ctx.restore();
        }

        switch (obs.type) {
          case ObstacleType.OIL_SLICK:
            this._drawOilSlick(ctx, obs, elapsedTime, animate);
            break;
          case ObstacleType.SPIKE_STRIP:
            this._drawSpikeStrip(ctx, obs, elapsedTime, animate);
            break;
          case ObstacleType.BARRIER:
            this._drawBarrier(ctx, obs, elapsedTime, animate);
            break;
          case ObstacleType.SINKHOLE:
            this._drawSinkhole(ctx, obs, elapsedTime, animate);
            break;
          default:
            this._drawFallback(ctx, obs);
            break;
        }

        // Compact active-duration drain bar below active hazards
        if (
          obs.state === ObstacleState.ACTIVE &&
          typeof obs.activeDuration === 'number' &&
          obs.activeDuration !== Infinity &&
          obs.activeDuration > 0
        ) {
          const barW = Math.min(64, Math.max(32, obs.width));
          const barH = 4;
          const barY = obs.height / 2 + 6;
          const ratio = Math.max(0, Math.min(1, 1 - (obs.activeProgress || 0)));

          ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
          ctx.fillRect(-barW / 2, barY, barW, barH);
          ctx.fillStyle = ratio < 0.25 ? '#fbbf24' : '#fb7185';
          ctx.fillRect(-barW / 2, barY, barW * ratio, barH);
        }

        ctx.restore();
      }
    }

    _drawOilSlick(ctx, obs, elapsedTime, animate) {
      const rx = obs.width / 2;
      const ry = obs.height / 2;

      // Dark glossy puddle silhouette
      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, -0.06, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.ellipse(-rx * 0.42, ry * 0.28, rx * 0.45, ry * 0.4, 0.15, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.ellipse(rx * 0.48, -ry * 0.22, rx * 0.36, ry * 0.34, -0.2, 0, Math.PI * 2);
      ctx.fill();

      // Iridescent rainbow sheen
      const sheenShift = animate ? Math.sin(elapsedTime * 2.4) * 6 : 0;
      const grad = ctx.createLinearGradient(-rx + sheenShift, -ry, rx, ry);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
      grad.addColorStop(0.5, 'rgba(167, 139, 250, 0.28)');
      grad.addColorStop(1, 'rgba(52, 211, 153, 0.26)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, -2, rx * 0.78, ry * 0.72, -0.08, 0, Math.PI * 2);
      ctx.fill();

      // Crisp specular highlight arc
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-rx * 0.2, -ry * 0.18, ry * 0.42, Math.PI * 1.1, Math.PI * 1.72);
      ctx.stroke();
    }

    _drawSpikeStrip(ctx, obs, elapsedTime, animate) {
      const hw = obs.width / 2;
      const hh = obs.height / 2;

      // Ground drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.fillRect(-hw + 3, -hh + 3, obs.width, obs.height);

      // Steel housing plate
      ctx.fillStyle = '#334155';
      ctx.fillRect(-hw, -hh, obs.width, obs.height);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-hw, -hh, obs.width, obs.height);

      // High-visibility red caution endcaps
      ctx.fillStyle = '#e11d48';
      ctx.fillRect(-hw + 1, -hh + 1, obs.width - 2, 6);
      ctx.fillRect(-hw + 1, hh - 7, obs.width - 2, 6);

      // Two columns of metallic triangular spikes
      const rows = 5;
      const span = obs.height - 20;
      const step = span / rows;
      const glint = animate ? 0.8 + Math.sin(elapsedTime * 8) * 0.2 : 0.9;

      for (let i = 0; i < rows; i += 1) {
        const sy = -hh + 10 + i * step + step / 2;
        for (const sx of [-7, 7]) {
          // Spike shadow
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.moveTo(sx - 4, sy + 5);
          ctx.lineTo(sx, sy - 6);
          ctx.lineTo(sx + 5, sy + 5);
          ctx.closePath();
          ctx.fill();

          // Metallic tip
          ctx.fillStyle = `rgba(226, 232, 240, ${glint.toFixed(2)})`;
          ctx.beginPath();
          ctx.moveTo(sx - 3.5, sy + 3.5);
          ctx.lineTo(sx, sy - 5.5);
          ctx.lineTo(sx + 3.5, sy + 3.5);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    _drawBarrier(ctx, obs, elapsedTime, animate) {
      const hw = obs.width / 2;
      const hh = obs.height / 2;

      // Ground drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(-hw + 5, -hh + 6, obs.width, obs.height);

      // Steel frame body
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-hw, -hh, obs.width, obs.height);

      // Alternating high-contrast amber/charcoal chevron stripes
      ctx.save();
      ctx.beginPath();
      ctx.rect(-hw + 4, -hh + 4, obs.width - 8, obs.height - 8);
      ctx.clip();

      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-hw + 4, -hh + 4, obs.width - 8, obs.height - 8);

      ctx.fillStyle = '#0f172a';
      for (let sy = -hh - obs.width; sy < hh + obs.width; sy += 18) {
        ctx.beginPath();
        ctx.moveTo(-hw, sy);
        ctx.lineTo(hw, sy + 16);
        ctx.lineTo(hw, sy + 25);
        ctx.lineTo(-hw, sy + 9);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Crisp border
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-hw + 2, -hh + 2, obs.width - 4, obs.height - 4);

      // Blinking hazard beacon lamps on top/bottom caps
      const blink = animate ? (Math.sin(elapsedTime * 9) + 1) * 0.5 : 0.7;
      for (const by of [-hh + 4, hh - 4]) {
        ctx.fillStyle = `rgba(251, 113, 133, ${(0.45 + blink * 0.55).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(0, by, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe4e6';
        ctx.beginPath();
        ctx.arc(0, by, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawSinkhole(ctx, obs) {
      const rx = obs.width / 2;
      const ry = obs.height / 2;

      // Crumbled asphalt outer rim
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0.04, 0, Math.PI * 2);
      ctx.fill();

      // Jagged cracked inner edge
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      const spikes = 12;
      for (let i = 0; i < spikes; i += 1) {
        const a = (i / spikes) * Math.PI * 2;
        const jitter = i % 2 === 0 ? 0.88 : 0.74;
        const px = Math.cos(a) * rx * jitter;
        const py = Math.sin(a) * ry * jitter;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      // Deep pit core gradient
      const pit = ctx.createRadialGradient(0, 2, 4, 0, 0, rx * 0.72);
      pit.addColorStop(0, '#020617');
      pit.addColorStop(0.65, '#090d16');
      pit.addColorStop(1, 'rgba(30, 41, 59, 0.9)');
      ctx.fillStyle = pit;
      ctx.beginPath();
      ctx.ellipse(0, 1, rx * 0.64, ry * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle rim cracks radiating outward
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.75, -ry * 0.25);
      ctx.lineTo(-rx * 0.98, -ry * 0.4);
      ctx.moveTo(rx * 0.7, ry * 0.2);
      ctx.lineTo(rx * 0.96, ry * 0.36);
      ctx.moveTo(0, -ry * 0.78);
      ctx.lineTo(rx * 0.14, -ry * 0.98);
      ctx.stroke();
    }

    _drawFallback(ctx, obs) {
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(-obs.width / 2, -obs.height / 2, obs.width, obs.height);
    }
  }

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.ObstacleRenderer = ObstacleRenderer;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ObstacleRenderer };
  }
})(typeof window !== 'undefined' ? window : globalThis);
