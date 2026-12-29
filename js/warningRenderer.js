/**
 * G0560 Obstacle Prediction — Warning Indicator Renderer
 * Draws flashing warning lights, directional arrows, ground indicators,
 * hazard signals, and WARNING -> ACTIVE reveal transition flashes without
 * prematurely rendering the hidden obstacle sprite itself.
 */
(function (root) {
  'use strict';

  class WarningRenderer {
    /**
     * Render all warning indicators, lane-entry warning lights, and reveal flashes.
     * @param {CanvasRenderingContext2D} ctx
     * @param {import('./warnings.js').WarningSystem} warningSystem
     * @param {import('./arena.js').Arena} arena
     * @param {object} [options]
     * @param {boolean} [options.animate=true]
     */
    render(ctx, warningSystem, arena, options = {}) {
      if (!warningSystem || !arena) return;
      const animate = options.animate !== false;
      const indicators = warningSystem.getIndicators();
      const flashes = warningSystem.getRevealFlashes();
      const laneThreats = warningSystem.getLaneThreatLevels();

      // 1. Ground target zones, directional arrows, hazard signals, and kerb lights
      for (const ind of indicators) {
        this._drawGroundIndicator(ctx, ind);
        this._drawDirectionalArrows(ctx, ind, arena);
        this._drawHazardSignal(ctx, ind);
        this._drawKerbWarningLights(ctx, ind, arena);
      }

      // 2. Lane-entry flashing indicator beacons near start line for threatened lanes
      for (const threat of laneThreats) {
        if (threat.count > 0) {
          this._drawLaneEntryBeacon(ctx, threat, arena, warningSystem._elapsedTime, animate);
        }
      }

      // 3. Expanding reveal transition flashes when hazards become ACTIVE
      for (const flash of flashes) {
        this._drawRevealFlash(ctx, flash);
      }

      // 4. Subtle crimson arena border pulse on fresh hazard activation
      const dangerPulse =
        typeof warningSystem.getDangerPulse === 'function' ? warningSystem.getDangerPulse() : 0;
      if (dangerPulse > 0.01) {
        ctx.save();
        ctx.strokeStyle = `rgba(251, 113, 133, ${(dangerPulse * 0.45).toFixed(3)})`;
        ctx.lineWidth = 6;
        ctx.strokeRect(
          arena.trackX + 3,
          arena.roadTop + 3,
          arena.trackWidth - 6,
          arena.roadHeight - 6
        );
        ctx.restore();
      }
    }

    _drawGroundIndicator(ctx, ind) {
      const rx = ind.approxWidth / 2;
      const ry = ind.approxHeight / 2;
      const pulseAlpha = 0.1 + ind.flashWave * (0.14 + ind.progress * 0.14);

      ctx.save();
      ctx.translate(ind.x, ind.y);

      // Soft pulsing danger area fill on asphalt
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, Math.max(rx, ry));
      grad.addColorStop(0, this._hexToRgba(ind.color, pulseAlpha + 0.1));
      grad.addColorStop(1, this._hexToRgba(ind.color, 0.04));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Contracting dashed perimeter communicating approximate location
      ctx.strokeStyle = this._hexToRgba(ind.color, 0.55 + ind.flashWave * 0.4);
      ctx.lineWidth = ind.urgency === 'high' ? 3 : 2.2;
      ctx.setLineDash([10, 7]);
      ctx.lineDashOffset = -ind.arrowOffset;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Inner expanding sonar ripple
      const rippleScale = 0.35 + ((ind.progress * 2.2) % 0.65);
      ctx.strokeStyle = this._hexToRgba(ind.color, (1 - rippleScale) * 0.65);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * rippleScale, ry * rippleScale, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle corner bracket ticks marking approximate footprint
      const bw = ind.obstacleWidth / 2 + 4;
      const bh = ind.obstacleHeight / 2 + 4;
      const arm = 8;
      ctx.strokeStyle = this._hexToRgba(ind.color, 0.85);
      ctx.lineWidth = 2;
      ctx.beginPath();
      // TL
      ctx.moveTo(-bw, -bh + arm);
      ctx.lineTo(-bw, -bh);
      ctx.lineTo(-bw + arm, -bh);
      // TR
      ctx.moveTo(bw - arm, -bh);
      ctx.lineTo(bw, -bh);
      ctx.lineTo(bw, -bh + arm);
      // BL
      ctx.moveTo(-bw, bh - arm);
      ctx.lineTo(-bw, bh);
      ctx.lineTo(-bw + arm, bh);
      // BR
      ctx.moveTo(bw - arm, bh);
      ctx.lineTo(bw, bh);
      ctx.lineTo(bw, bh - arm);
      ctx.stroke();

      ctx.restore();
    }

    _drawDirectionalArrows(ctx, ind, arena) {
      ctx.save();
      ctx.strokeStyle = ind.color;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Horizontal approaching chevrons pointing toward the hazard zone from the left
      const baseRight = ind.x - ind.approxWidth / 2 - 12;
      const arrowCount = 3;
      for (let i = 0; i < arrowCount; i += 1) {
        const ax = baseRight - i * 18 + (ind.arrowOffset * 0.35 - 4);
        if (ax < arena.startLineX + 26) continue;
        const wave = 1 - i * 0.22;
        ctx.globalAlpha = (0.35 + ind.flashWave * 0.55) * wave;
        ctx.beginPath();
        ctx.moveTo(ax - 7, ind.y - 9);
        ctx.lineTo(ax + 3, ind.y);
        ctx.lineTo(ax - 7, ind.y + 9);
        ctx.stroke();
      }

      // Vertical kerb pointer arrow aimed at the obstacle's horizontal position
      const isUpperHalf = ind.y < (arena.roadTop + arena.roadBottom) / 2;
      const pointerY = isUpperHalf ? arena.roadTop + 14 : arena.roadBottom - 14;
      const dir = isUpperHalf ? 1 : -1;
      const bob = ind.flashWave * 3 * dir;
      ctx.globalAlpha = 0.72 + ind.flashWave * 0.28;
      ctx.fillStyle = ind.color;
      ctx.beginPath();
      ctx.moveTo(ind.x, pointerY + 9 * dir + bob);
      ctx.lineTo(ind.x - 8, pointerY - 3 * dir + bob);
      ctx.lineTo(ind.x + 8, pointerY - 3 * dir + bob);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    _drawHazardSignal(ctx, ind) {
      ctx.save();
      ctx.translate(ind.x, ind.y);

      const scale = 0.92 + ind.flashWave * (ind.urgency === 'high' ? 0.16 : 0.08);

      // Radial countdown progress arc around the signal diamond
      const arcRadius = 24;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, arcRadius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = ind.color;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(
        0,
        0,
        arcRadius,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * ind.progress
      );
      ctx.stroke();

      // Caution diamond badge
      ctx.save();
      ctx.scale(scale, scale);
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = ind.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(16, 0);
      ctx.lineTo(0, 16);
      ctx.lineTo(-16, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Exclamation mark glyph inside diamond
      ctx.fillStyle = ind.flashOn ? '#f8fafc' : ind.color;
      ctx.font = '900 17px "Cascadia Code", "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
      ctx.restore();

      // Synchronized numeric countdown badge above diamond
      const cdY = -(ind.approxHeight / 2) - 10;
      const cdText = `${ind.remaining.toFixed(1)}s`;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(-19, cdY - 7.5, 38, 15);
      ctx.strokeStyle = this._hexToRgba(ind.color, 0.85);
      ctx.lineWidth = 1;
      ctx.strokeRect(-19, cdY - 7.5, 38, 15);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 9.5px "Cascadia Code", "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cdText, 0, cdY + 0.5);

      // Crisp short signal tag below diamond (OIL / SPK / BLK / PIT)
      const tagY = ind.approxHeight / 2 + 11;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(-20, tagY - 7.5, 40, 15);
      ctx.strokeStyle = this._hexToRgba(ind.color, 0.75);
      ctx.lineWidth = 1;
      ctx.strokeRect(-20, tagY - 7.5, 40, 15);

      ctx.fillStyle = ind.color;
      ctx.font = '800 9.5px "Cascadia Code", "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ind.signalCode, 0, tagY + 0.5);

      ctx.restore();
    }

    _drawKerbWarningLights(ctx, ind, arena) {
      const topY = arena.roadTop - arena.kerbHeight / 2;
      const botY = arena.roadBottom + arena.kerbHeight / 2;
      const onTop = ind.flashOn;
      const onBot = !ind.flashOn || ind.urgency === 'high';

      this._drawLightBulb(ctx, ind.x, topY, ind.color, onTop);
      this._drawLightBulb(ctx, ind.x, botY, ind.color, onBot);
    }

    _drawLightBulb(ctx, x, y, color, lit) {
      ctx.save();
      if (lit) {
        ctx.fillStyle = this._hexToRgba(color, 0.45);
        ctx.beginPath();
        ctx.arc(x, y, 13, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = lit ? color : '#334155';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (lit) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawLaneEntryBeacon(ctx, threat, arena, elapsedTime, animate) {
      const lane = arena.getLaneBounds(threat.laneIndex);
      const x = arena.startLineX + 18;
      const y = lane.centerY;
      const pulse = animate ? (Math.sin(elapsedTime * 8) + 1) * 0.5 : 0.6;
      const color = threat.color || '#fbbf24';

      ctx.save();
      // Subtle lane-entry glow strip
      ctx.fillStyle = this._hexToRgba(color, 0.12 + pulse * 0.14);
      ctx.fillRect(arena.startLineX + 9, lane.top + 8, 22, lane.bottom - lane.top - 16);

      // Small warning triangle pointing right into the threatened lane
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.65 + pulse * 0.35;
      ctx.beginPath();
      ctx.moveTo(x + 9, y);
      ctx.lineTo(x - 6, y - 9);
      ctx.lineTo(x - 6, y + 9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    _drawRevealFlash(ctx, flash) {
      const t = flash.progress;
      const alpha = Math.max(0, 1 - t);
      const expand = 1 + t * 0.75;
      const rx = (flash.width / 2) * expand;
      const ry = (flash.height / 2) * expand;

      ctx.save();
      ctx.translate(flash.x, flash.y);

      ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.85).toFixed(3)})`;
      ctx.lineWidth = Math.max(1, 5 * alpha);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = `rgba(251, 113, 133, ${(alpha * 0.28).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.85, ry * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();

      // Brief "DANGER" / "ACTIVE" burst label rising slightly as ring expands
      if (t < 0.78) {
        const labelAlpha = Math.max(0, 1 - t / 0.78);
        ctx.fillStyle = `rgba(255, 228, 230, ${labelAlpha.toFixed(3)})`;
        ctx.font = '800 10px "Cascadia Code", "Consolas", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('ACTIVE', 0, -flash.height / 2 - 10 - t * 14);
      }

      ctx.restore();
    }

    _hexToRgba(hex, alpha) {
      const clean = hex.replace('#', '');
      const r = parseInt(clean.slice(0, 2), 16) || 251;
      const g = parseInt(clean.slice(2, 4), 16) || 191;
      const b = parseInt(clean.slice(4, 6), 16) || 36;
      return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
    }
  }

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.WarningRenderer = WarningRenderer;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { WarningRenderer };
  }
})(typeof window !== 'undefined' ? window : globalThis);
