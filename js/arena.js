/**
 * G0560 Obstacle Prediction — Single-Screen 2D Racing Arena
 * Defines track geometry, lanes, start/finish zones, road boundaries,
 * and arcade environment rendering. Keeps the roadway clean for future gameplay.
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

  class Arena {
    /**
     * @param {object} [options]
     * @param {number} [options.width]
     * @param {number} [options.height]
     * @param {object} [options.arenaConfig]
     */
    constructor(options = {}) {
      this.width = options.width || CONFIG.VIRTUAL_WIDTH;
      this.height = options.height || CONFIG.VIRTUAL_HEIGHT;
      const cfg = options.arenaConfig || CONFIG.ARENA;

      this.trackX = cfg.TRACK_X;
      this.trackWidth = cfg.TRACK_WIDTH;
      this.trackRight = cfg.TRACK_X + cfg.TRACK_WIDTH;

      this.roadTop = cfg.ROAD_TOP;
      this.roadHeight = cfg.ROAD_HEIGHT;
      this.roadBottom = cfg.ROAD_TOP + cfg.ROAD_HEIGHT;

      this.laneCount = cfg.LANE_COUNT;
      this.laneHeight = this.roadHeight / this.laneCount;

      this.kerbHeight = cfg.KERB_HEIGHT;
      this.barrierHeight = cfg.BARRIER_HEIGHT;
      this.kerbSegmentWidth = cfg.KERB_SEGMENT_WIDTH;

      this.outerTop = this.roadTop - this.kerbHeight - this.barrierHeight;
      this.outerBottom = this.roadBottom + this.kerbHeight + this.barrierHeight;

      this.startLineX = cfg.START_LINE_X;
      this.startZoneX = this.startLineX - cfg.START_ZONE_WIDTH;
      this.startZoneWidth = cfg.START_ZONE_WIDTH;

      this.finishLineX = cfg.FINISH_LINE_X;
      this.finishZoneWidth = cfg.FINISH_ZONE_WIDTH;
      this.finishZoneRight = this.finishLineX + cfg.FINISH_ZONE_WIDTH;

      this.playableLength = this.finishLineX - this.startLineX;

      this._staticLayer = null;
      this._staticLayerFailed = false;
      this._theme = 'classic';
      this.scrollOffset = 0;
      this._lanes = this._buildLanes();
    }

    /** Advance continuous scrolling road offset (px). */
    advanceScroll(distance) {
      this.scrollOffset = (this.scrollOffset + (distance || 0)) % 1200;
    }

    /**
     * Switch arena visual theme ('classic' for Level 1, 'night' for Level 2).
     * Invalidates the cached static layer when the theme changes.
     * @param {'classic'|'night'} theme
     */
    setTheme(theme) {
      const next = theme === 'night' ? 'night' : 'classic';
      if (this._theme === next) return;
      this._theme = next;
      this._staticLayer = null;
      this._staticLayerFailed = false;
    }

    /** @returns {'classic'|'night'} */
    getTheme() {
      return this._theme;
    }

    _buildLanes() {
      const lanes = [];
      for (let i = 0; i < this.laneCount; i += 1) {
        const top = this.roadTop + i * this.laneHeight;
        lanes.push(
          Object.freeze({
            index: i,
            top,
            bottom: top + this.laneHeight,
            centerY: top + this.laneHeight / 2,
          })
        );
      }
      return Object.freeze(lanes);
    }

    /** @returns {ReadonlyArray<{index: number, top: number, bottom: number, centerY: number}>} */
    getLanes() {
      return this._lanes;
    }

    /**
     * Get the Y center of a 0-indexed lane.
     * @param {number} laneIndex
     * @returns {number}
     */
    getLaneCenterY(laneIndex) {
      const clamped = Math.max(0, Math.min(this.laneCount - 1, Math.floor(laneIndex)));
      return this._lanes[clamped].centerY;
    }

    /**
     * Get the top/bottom/center/height geometry for a 0-indexed lane.
     * @param {number} laneIndex
     */
    getLaneBounds(laneIndex) {
      const clamped = Math.max(0, Math.min(this.laneCount - 1, Math.floor(laneIndex)));
      return this._lanes[clamped];
    }

    /**
     * Get the horizontal bounds of the playable road and key zones.
     */
    getBounds() {
      return {
        roadLeft: this.trackX,
        roadRight: this.trackRight,
        roadTop: this.roadTop,
        roadBottom: this.roadBottom,
        roadHeight: this.roadHeight,
        startZone: {
          x: this.startZoneX,
          y: this.roadTop,
          width: this.startZoneWidth,
          height: this.roadHeight,
          lineX: this.startLineX,
        },
        finishZone: {
          x: this.finishLineX,
          y: this.roadTop,
          width: this.finishZoneWidth,
          height: this.roadHeight,
          lineX: this.finishLineX,
        },
      };
    }

    /**
     * Starting grid position for a given lane (center of painted slot).
     * @param {number} laneIndex
     */
    getStartPosition(laneIndex) {
      const lane = this.getLaneBounds(laneIndex);
      return {
        x: this.startLineX - 42,
        y: lane.centerY,
        laneIndex: lane.index,
      };
    }

    /** Check whether a horizontal coordinate has reached or crossed the finish line. */
    isInFinishZone(x) {
      return x >= this.finishLineX;
    }

    /** Check whether a vertical coordinate stays inside the painted road boundaries. */
    isWithinRoadY(y, halfHeight = 0) {
      return y - halfHeight >= this.roadTop && y + halfHeight <= this.roadBottom;
    }

    /**
     * Render the complete racing arena (cached static environment + subtle dynamic lights).
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsedTime Seconds used for gentle ambient animation.
     * @param {object} [options]
     * @param {'menu'|'playing'|'paused'|'win'|'lose'} [options.mode='menu']
     * @param {boolean} [options.animate=true]
     */
    render(ctx, elapsedTime = 0, options = {}) {
      const mode = options.mode || 'menu';
      const animate = options.animate !== false;

      const staticCanvas = this._getOrCreateStaticLayer();
      if (staticCanvas && typeof ctx.drawImage === 'function') {
        ctx.drawImage(staticCanvas, 0, 0, this.width, this.height);
      } else {
        this._drawStaticArena(ctx);
      }

      this._drawDynamicDetails(ctx, elapsedTime, mode, animate);
      this._drawScrollingRoadMarks(ctx);
    }

    _drawScrollingRoadMarks(ctx) {
      const offset = ((this.scrollOffset % 44) + 44) % 44;
      const kerbOffset = ((this.scrollOffset % (this.kerbSegmentWidth * 2)) + this.kerbSegmentWidth * 2) % (this.kerbSegmentWidth * 2);
      const isNight = this._theme === 'night';

      ctx.save();
      // Scrolling dashed lane stripes giving strong continuous forward motion
      ctx.strokeStyle = isNight ? 'rgba(248, 250, 252, 0.35)' : 'rgba(248, 250, 252, 0.42)';
      ctx.lineWidth = 3;
      for (let i = 1; i < this.laneCount; i += 1) {
        const y = this.roadTop + i * this.laneHeight;
        for (let x = this.trackX + 44 - offset; x < this.trackRight - 10; x += 44) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(Math.min(x + 18, this.trackRight - 10), y);
          ctx.stroke();
        }
      }

      // Subtle scrolling kerb motion ticks on top & bottom edges
      ctx.fillStyle = isNight ? 'rgba(251, 191, 36, 0.45)' : 'rgba(255, 255, 255, 0.28)';
      for (let x = this.trackX - kerbOffset; x < this.trackRight; x += this.kerbSegmentWidth * 2) {
        const rx = Math.max(this.trackX, x);
        const rw = Math.min(this.kerbSegmentWidth, this.trackRight - rx);
        if (rw > 0) {
          ctx.fillRect(rx, this.roadTop - this.kerbHeight + 2, rw, 3);
          ctx.fillRect(rx, this.roadBottom + this.kerbHeight - 5, rw, 3);
        }
      }
      ctx.restore();
    }

    _getOrCreateStaticLayer() {
      if (this._staticLayer) return this._staticLayer;
      if (this._staticLayerFailed) return null;
      if (typeof document === 'undefined' || !document.createElement) {
        this._staticLayerFailed = true;
        return null;
      }

      try {
        const off = document.createElement('canvas');
        off.width = this.width;
        off.height = this.height;
        const offCtx = off.getContext('2d');
        if (!offCtx) {
          this._staticLayerFailed = true;
          return null;
        }
        this._drawStaticArena(offCtx);
        this._staticLayer = off;
        return off;
      } catch (_err) {
        this._staticLayerFailed = true;
        return null;
      }
    }

    _drawStaticArena(ctx) {
      this._drawOutfieldTurf(ctx);
      this._drawServiceAprons(ctx);
      this._drawGrandstands(ctx);
      this._drawTrackSideProps(ctx);
      this._drawBarriersAndKerbs(ctx);
      this._drawRoadSurface(ctx);
      this._drawLaneMarkings(ctx);
      this._drawDistanceMarkers(ctx);
      this._drawStartZone(ctx);
      this._drawFinishZone(ctx);
      this._drawGantries(ctx);
    }

    _drawOutfieldTurf(ctx) {
      const { COLORS } = CONFIG;
      const isNight = this._theme === 'night';
      ctx.save();

      // Base turf fill
      ctx.fillStyle = isNight ? '#0c1c29' : COLORS.turfBase;
      ctx.fillRect(0, 0, this.width, this.height);

      // Alternating mowed lawn stripes (arcade stadium look)
      const stripeW = 48;
      ctx.fillStyle = isNight ? '#102536' : COLORS.turfLight;
      for (let x = -40; x < this.width + stripeW; x += stripeW * 2) {
        ctx.fillRect(x, 0, stripeW, this.height);
      }

      // Soft depth vignette near top and bottom edges
      const topShade = ctx.createLinearGradient(0, 0, 0, this.outerTop);
      topShade.addColorStop(0, 'rgba(7, 19, 14, 0.55)');
      topShade.addColorStop(1, 'rgba(7, 19, 14, 0.08)');
      ctx.fillStyle = topShade;
      ctx.fillRect(0, 0, this.width, this.outerTop);

      const bottomShade = ctx.createLinearGradient(0, this.outerBottom, 0, this.height);
      bottomShade.addColorStop(0, 'rgba(7, 19, 14, 0.08)');
      bottomShade.addColorStop(1, 'rgba(7, 19, 14, 0.55)');
      ctx.fillStyle = bottomShade;
      ctx.fillRect(0, this.outerBottom, this.width, this.height - this.outerBottom);

      // Run-off gravel traps on far left & right outside the track bounds
      this._drawGravelTrap(ctx, 0, this.outerTop + 6, this.trackX, this.outerBottom - this.outerTop - 12);
      this._drawGravelTrap(
        ctx,
        this.trackRight,
        this.outerTop + 6,
        this.width - this.trackRight,
        this.outerBottom - this.outerTop - 12
      );

      // Subtle stadium perimeter lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 2;
      ctx.strokeRect(14, 14, this.width - 28, this.height - 28);

      ctx.restore();
    }

    _drawGravelTrap(ctx, x, y, w, h) {
      ctx.save();
      ctx.fillStyle = '#334155';
      ctx.fillRect(x, y, w, h);

      // Deterministic fine gravel grain
      ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
      for (let gy = y + 8; gy < y + h - 6; gy += 14) {
        for (let gx = x + 6; gx < x + w - 4; gx += 12) {
          const offset = ((gx * 7 + gy * 13) % 5) - 2;
          ctx.fillRect(gx + offset, gy, 3, 2);
        }
      }

      // Outer gravel border line
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
      ctx.restore();
    }

    _drawServiceAprons(ctx) {
      const { COLORS } = CONFIG;
      ctx.save();

      // Top paved service strip directly behind top barrier
      ctx.fillStyle = COLORS.apron;
      ctx.fillRect(this.trackX, this.outerTop - 30, this.trackWidth, 30);
      ctx.fillStyle = COLORS.apronLine;
      ctx.fillRect(this.trackX, this.outerTop - 30, this.trackWidth, 2);

      // Bottom paved service strip directly below bottom barrier
      ctx.fillStyle = COLORS.apron;
      ctx.fillRect(this.trackX, this.outerBottom, this.trackWidth, 28);
      ctx.fillStyle = COLORS.apronLine;
      ctx.fillRect(this.trackX, this.outerBottom + 26, this.trackWidth, 2);

      // Pit lane box accents on bottom apron near start (clear of start gantry pylon)
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 6]);
      for (let i = 0; i < 2; i += 1) {
        const bx = this.trackX + 18 + i * 58;
        ctx.strokeRect(bx, this.outerBottom + 5, 50, 17);
      }
      ctx.setLineDash([]);

      ctx.restore();
    }

    _drawGrandstands(ctx) {
      // Top grandstand center-left and center-right blocks (clear of start/finish gantry)
      this._drawBleacherBlock(ctx, 275, 22, 340, 62, '#0284c7', '#e2e8f0');
      this._drawBleacherBlock(ctx, 665, 22, 340, 62, '#e11d48', '#f8fafc');

      // Bottom spectator deck
      this._drawBleacherBlock(ctx, 370, 640, 540, 58, '#0f766e', '#cbd5e1', true);
    }

    _drawBleacherBlock(ctx, x, y, w, h, accent, trim, flipped = false) {
      ctx.save();

      // Drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.fillRect(x + 4, y + 5, w, h);

      // Structural base
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x, y, w, h);

      // Stepped seating tiers with tiny spectator dots
      const rows = 4;
      const rowH = (h - 10) / rows;
      const dotColors = ['#38bdf8', '#facc15', '#fb7185', '#f8fafc', '#34d399', '#a78bfa'];

      for (let r = 0; r < rows; r += 1) {
        const ry = y + 5 + r * rowH;
        ctx.fillStyle = r % 2 === 0 ? '#2b394e' : '#243245';
        ctx.fillRect(x + 6, ry, w - 12, rowH - 2);

        // Deterministic crowd specks
        for (let sx = x + 14; sx < x + w - 14; sx += 11) {
          const hash = (sx * 17 + r * 31 + x) % 13;
          if (hash < 8) {
            ctx.fillStyle = dotColors[hash % dotColors.length];
            ctx.globalAlpha = 0.72;
            ctx.beginPath();
            ctx.arc(sx, ry + rowH * 0.45, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.globalAlpha = 1;

      // Colored edge fascia / canopy trim facing the track
      ctx.fillStyle = accent;
      if (flipped) {
        ctx.fillRect(x, y, w, 6);
        ctx.fillStyle = trim;
        ctx.fillRect(x, y + 6, w, 2);
      } else {
        ctx.fillRect(x, y + h - 6, w, 6);
        ctx.fillStyle = trim;
        ctx.fillRect(x, y + h - 8, w, 2);
      }

      // Roof seam dividers
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1;
      for (let sx = x + 68; sx < x + w; sx += 68) {
        ctx.beginPath();
        ctx.moveTo(sx, y);
        ctx.lineTo(sx, y + h);
        ctx.stroke();
      }

      // Outer border
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, w, h);

      ctx.restore();
    }

    _drawTrackSideProps(ctx) {
      // Stylized top-down trees placed cleanly in outfield corners
      const trees = [
        { x: 96, y: 52, r: 22 },
        { x: 140, y: 38, r: 17 },
        { x: 168, y: 66, r: 15 },
        { x: 1126, y: 50, r: 20 },
        { x: 1174, y: 36, r: 16 },
        { x: 1196, y: 70, r: 14 },
        { x: 102, y: 664, r: 20 },
        { x: 148, y: 678, r: 15 },
        { x: 206, y: 662, r: 18 },
        { x: 1030, y: 662, r: 17 },
        { x: 1122, y: 668, r: 21 },
        { x: 1176, y: 654, r: 16 },
      ];
      for (const t of trees) {
        this._drawTree(ctx, t.x, t.y, t.r);
      }

      // Classic tire stacks guarding outer track corners
      this._drawTireStack(ctx, this.trackX - 24, this.outerTop + 26, 4);
      this._drawTireStack(ctx, this.trackX - 24, this.outerBottom - 70, 4);
      this._drawTireStack(ctx, this.trackRight + 10, this.outerTop + 26, 4);
      this._drawTireStack(ctx, this.trackRight + 10, this.outerBottom - 70, 4);

      // Sponsor / sector boards along the top & bottom service aprons
      const boards = [
        { x: 290, label: 'G0560', color: '#0284c7' },
        { x: 520, label: 'PREDICT', color: '#f59e0b' },
        { x: 750, label: 'APEX', color: '#e11d48' },
        { x: 930, label: 'SECTOR 03', color: '#059669' },
      ];
      for (const b of boards) {
        this._drawBannerBoard(ctx, b.x, this.outerTop - 25, 112, 16, b.label, b.color);
      }

      const bottomBoards = [
        { x: 376, label: 'STAY IN LANE', color: '#334155' },
        { x: 642, label: 'OBSTACLE ZONE', color: '#475569' },
        { x: 890, label: 'CLEAR RUN', color: '#065f46' },
      ];
      for (const b of bottomBoards) {
        this._drawBannerBoard(ctx, b.x, this.outerBottom + 6, 128, 16, b.label, b.color);
      }

      // Stadium floodlight towers outside corners
      const poles = [
        { x: 230, y: 66 },
        { x: 1052, y: 66 },
        { x: 290, y: 660 },
        { x: 966, y: 660 },
      ];
      for (const p of poles) {
        this._drawFloodlightBase(ctx, p.x, p.y);
      }
    }

    _drawTree(ctx, x, y, r) {
      ctx.save();
      // Shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.arc(x + 4, y + 5, r, 0, Math.PI * 2);
      ctx.fill();

      // Outer canopy
      ctx.fillStyle = '#14532d';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      // Mid canopy
      ctx.fillStyle = '#166534';
      ctx.beginPath();
      ctx.arc(x - r * 0.14, y - r * 0.14, r * 0.78, 0, Math.PI * 2);
      ctx.fill();

      // Highlight tuft
      ctx.fillStyle = '#22c55e';
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawTireStack(ctx, x, y, count) {
      ctx.save();
      for (let i = 0; i < count; i += 1) {
        const ty = y + i * 12;
        ctx.fillStyle = i % 2 === 0 ? '#e11d48' : '#f1f5f9';
        ctx.fillRect(x, ty, 14, 10);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x + 3, ty + 2, 8, 6);
      }
      ctx.restore();
    }

    _drawBannerBoard(ctx, x, y, w, h, label, color) {
      ctx.save();
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, w, h);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 10px "Cascadia Code", "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + w / 2, y + h / 2 + 0.5);
      ctx.restore();
    }

    _drawFloodlightBase(ctx, x, y) {
      ctx.save();
      // Soft light glow on outfield
      const glow = ctx.createRadialGradient(x, y, 2, x, y, 36);
      glow.addColorStop(0, 'rgba(254, 249, 195, 0.35)');
      glow.addColorStop(1, 'rgba(254, 249, 195, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, 36, 0, Math.PI * 2);
      ctx.fill();

      // Tower housing
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawBarriersAndKerbs(ctx) {
      const { COLORS } = CONFIG;
      ctx.save();

      // Concrete top barrier wall
      ctx.fillStyle = COLORS.barrierBase;
      ctx.fillRect(this.trackX, this.outerTop, this.trackWidth, this.barrierHeight);
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.45;
      ctx.fillRect(this.trackX, this.outerTop + 2, this.trackWidth, 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#64748b';
      ctx.fillRect(this.trackX, this.outerTop + this.barrierHeight - 3, this.trackWidth, 3);

      // Concrete bottom barrier wall
      ctx.fillStyle = COLORS.barrierBase;
      ctx.fillRect(this.trackX, this.roadBottom + this.kerbHeight, this.trackWidth, this.barrierHeight);
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.35;
      ctx.fillRect(this.trackX, this.roadBottom + this.kerbHeight + 2, this.trackWidth, 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#64748b';
      ctx.fillRect(this.trackX, this.outerBottom - 3, this.trackWidth, 3);

      // Barrier panel seams
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 1;
      for (let x = this.trackX + 60; x < this.trackRight; x += 60) {
        ctx.beginPath();
        ctx.moveTo(x, this.outerTop);
        ctx.lineTo(x, this.outerTop + this.barrierHeight);
        ctx.moveTo(x, this.roadBottom + this.kerbHeight);
        ctx.lineTo(x, this.outerBottom);
        ctx.stroke();
      }

      // Alternating rumble kerbs (red/white for Level 1, amber/slate neon for Level 2)
      const isNight = this._theme === 'night';
      const segW = this.kerbSegmentWidth;
      let idx = 0;
      for (let x = this.trackX; x < this.trackRight; x += segW) {
        const w = Math.min(segW, this.trackRight - x);
        const color = isNight
          ? idx % 2 === 0
            ? '#f59e0b'
            : '#0f172a'
          : idx % 2 === 0
            ? COLORS.kerbRed
            : COLORS.kerbWhite;

        ctx.fillStyle = color;
        ctx.fillRect(x, this.roadTop - this.kerbHeight, w, this.kerbHeight);
        ctx.fillRect(x, this.roadBottom, w, this.kerbHeight);
        idx += 1;
      }

      // Subtle bevel shadow between kerbs and asphalt
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(this.trackX, this.roadTop - 2, this.trackWidth, 2);
      ctx.fillRect(this.trackX, this.roadBottom, this.trackWidth, 2);

      // Left & right end-cap barriers
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(this.trackX - 6, this.outerTop, 6, this.outerBottom - this.outerTop);
      ctx.fillRect(this.trackRight, this.outerTop, 6, this.outerBottom - this.outerTop);

      ctx.restore();
    }

    _drawRoadSurface(ctx) {
      const { COLORS } = CONFIG;
      const isNight = this._theme === 'night';
      ctx.save();

      // Base asphalt gradient for subtle cylindrical crown lighting
      const grad = ctx.createLinearGradient(0, this.roadTop, 0, this.roadBottom);
      if (isNight) {
        grad.addColorStop(0, '#0f172a');
        grad.addColorStop(0.18, '#172133');
        grad.addColorStop(0.5, '#1f2d44');
        grad.addColorStop(0.82, '#172133');
        grad.addColorStop(1, '#0f172a');
      } else {
        grad.addColorStop(0, COLORS.asphaltDark);
        grad.addColorStop(0.18, COLORS.asphaltBase);
        grad.addColorStop(0.5, COLORS.asphaltHighlight);
        grad.addColorStop(0.82, COLORS.asphaltBase);
        grad.addColorStop(1, COLORS.asphaltDark);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(this.trackX, this.roadTop, this.trackWidth, this.roadHeight);

      // Subtle alternating lane tint for instant visual separation
      for (const lane of this._lanes) {
        if (lane.index % 2 === 1) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
          ctx.fillRect(this.trackX, lane.top, this.trackWidth, this.laneHeight);
        }
      }

      // Deterministic fine asphalt grain (kept very low-alpha so lanes stay clean)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.028)';
      for (let y = this.roadTop + 6; y < this.roadBottom - 4; y += 12) {
        for (let x = this.trackX + 8; x < this.trackRight - 8; x += 18) {
          const jitter = ((x * 3 + y * 11) % 7) - 3;
          ctx.fillRect(x + jitter, y, 2, 1.5);
        }
      }

      ctx.restore();
    }

    _drawLaneMarkings(ctx) {
      const { COLORS } = CONFIG;
      ctx.save();

      // Solid white outer boundary lines
      ctx.fillStyle = COLORS.laneLineOuter;
      ctx.fillRect(this.trackX, this.roadTop + 2, this.trackWidth, 4);
      ctx.fillRect(this.trackX, this.roadBottom - 6, this.trackWidth, 4);

      // Subtle directional chevrons painted softly inside each lane
      const chevronXs = [360, 560, 760, 960];
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.08)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const lane of this._lanes) {
        for (const cx of chevronXs) {
          ctx.beginPath();
          ctx.moveTo(cx - 10, lane.centerY - 12);
          ctx.lineTo(cx + 4, lane.centerY);
          ctx.lineTo(cx - 10, lane.centerY + 12);
          ctx.stroke();
        }
      }

      // Internal lane dividers (start after start line up to finish line)
      const dividerStart = this.startLineX + 14;
      const dividerEnd = this.finishLineX - 10;

      for (let i = 1; i < this.laneCount; i += 1) {
        const y = this.roadTop + i * this.laneHeight;
        const isCenterDivider = i === this.laneCount / 2;

        if (isCenterDivider) {
          // Crisp double-amber dashed center divider
          ctx.strokeStyle = COLORS.laneLineCenter;
          ctx.globalAlpha = 0.85;
          ctx.lineWidth = 3;
          ctx.setLineDash([28, 20]);
          ctx.beginPath();
          ctx.moveTo(dividerStart, y - 3);
          ctx.lineTo(dividerEnd, y - 3);
          ctx.moveTo(dividerStart, y + 3);
          ctx.lineTo(dividerEnd, y + 3);
          ctx.stroke();
        } else {
          ctx.strokeStyle = COLORS.laneLineDashed;
          ctx.globalAlpha = 0.72;
          ctx.lineWidth = 3;
          ctx.setLineDash([22, 22]);
          ctx.beginPath();
          ctx.moveTo(dividerStart, y);
          ctx.lineTo(dividerEnd, y);
          ctx.stroke();
        }
      }

      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      // Subtle lane numbers near the left run-in apron (outside start boxes)
      ctx.fillStyle = 'rgba(226, 232, 240, 0.34)';
      ctx.font = '700 13px "Cascadia Code", "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const lane of this._lanes) {
        ctx.fillText(`L${lane.index + 1}`, this.trackX + 24, lane.centerY);
      }

      ctx.restore();
    }

    _drawDistanceMarkers(ctx) {
      ctx.save();
      const quarters = [
        { frac: 0.25, label: '25%' },
        { frac: 0.5, label: '50%' },
        { frac: 0.75, label: '75%' },
      ];

      ctx.font = '700 10px "Cascadia Code", "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (const q of quarters) {
        const x = Math.round(this.startLineX + this.playableLength * q.frac);

        // Faint road sector line
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 8]);
        ctx.beginPath();
        ctx.moveTo(x, this.roadTop + 8);
        ctx.lineTo(x, this.roadBottom - 8);
        ctx.stroke();
        ctx.setLineDash([]);

        // Crisp pill badge tucked on the bottom curb line
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(x - 18, this.roadBottom + 2, 36, 14);
        ctx.fillStyle = '#bae6fd';
        ctx.fillText(q.label, x, this.roadBottom + 9.5);
      }

      ctx.restore();
    }

    _drawStartZone(ctx) {
      const { COLORS } = CONFIG;
      ctx.save();

      // Subtle cyan-tinted starting grid asphalt zone
      const zoneGrad = ctx.createLinearGradient(this.startZoneX, 0, this.startLineX, 0);
      zoneGrad.addColorStop(0, 'rgba(56, 189, 248, 0.03)');
      zoneGrad.addColorStop(1, 'rgba(56, 189, 248, 0.12)');
      ctx.fillStyle = zoneGrad;
      ctx.fillRect(this.startZoneX, this.roadTop + 6, this.startZoneWidth, this.roadHeight - 12);

      // Painted starting grid brackets in each lane
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.88)';
      ctx.lineWidth = 3;
      for (const lane of this._lanes) {
        const bx = this.startLineX - 18;
        const byTop = lane.centerY - 28;
        const byBot = lane.centerY + 28;
        ctx.beginPath();
        ctx.moveTo(bx - 42, byTop);
        ctx.lineTo(bx, byTop);
        ctx.lineTo(bx, byBot);
        ctx.lineTo(bx - 42, byBot);
        ctx.stroke();

        // Subtle forward launch dot
        ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.beginPath();
        ctx.arc(bx - 24, lane.centerY, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crisp double-stripe starting line
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(this.startLineX - 3, this.roadTop + 2, 6, this.roadHeight - 4);
      ctx.fillStyle = COLORS.startAccent;
      ctx.fillRect(this.startLineX + 5, this.roadTop + 2, 4, this.roadHeight - 4);

      // Painted START stencil along the left side of the zone (vertical)
      ctx.save();
      ctx.translate(this.startZoneX + 18, this.roadTop + this.roadHeight / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
      ctx.font = '800 20px "Cascadia Code", "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('S T A R T', 0, 0);
      ctx.restore();

      ctx.restore();
    }

    _drawFinishZone(ctx) {
      const { COLORS } = CONFIG;
      ctx.save();

      // Subtle emerald glow across the finish run-off zone
      const zoneGrad = ctx.createLinearGradient(this.finishLineX, 0, this.finishZoneRight, 0);
      zoneGrad.addColorStop(0, 'rgba(52, 211, 153, 0.22)');
      zoneGrad.addColorStop(1, 'rgba(52, 211, 153, 0.04)');
      ctx.fillStyle = zoneGrad;
      ctx.fillRect(this.finishLineX, this.roadTop + 6, this.finishZoneWidth, this.roadHeight - 12);

      // Checkered finish strip (3 columns of high-contrast squares)
      const cell = 15;
      const cols = 3;
      const rows = Math.ceil(this.roadHeight / cell);
      for (let r = 0; r < rows; r += 1) {
        const y = this.roadTop + r * cell;
        const h = Math.min(cell, this.roadBottom - y);
        for (let c = 0; c < cols; c += 1) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
          ctx.fillRect(this.finishLineX + c * cell, y, cell, h);
        }
      }

      // Crisp emerald framing stripes on either side of the checkered strip
      ctx.fillStyle = COLORS.finishAccent;
      ctx.fillRect(this.finishLineX - 4, this.roadTop + 2, 4, this.roadHeight - 4);
      ctx.fillRect(this.finishLineX + cols * cell, this.roadTop + 2, 4, this.roadHeight - 4);

      // Painted FINISH label centered inside the run-off apron (vertical)
      ctx.save();
      ctx.translate(this.finishLineX + cols * cell + 36, this.roadTop + this.roadHeight / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = 'rgba(209, 250, 229, 0.78)';
      ctx.font = '800 24px "Cascadia Code", "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('F I N I S H', 0, 0);
      ctx.restore();

      ctx.restore();
    }

    _drawGantries(ctx) {
      // Overhead start pylon markers sitting strictly outside the road lanes
      this._drawGantryPylon(ctx, this.startLineX, this.outerTop - 16, 'START', '#38bdf8');
      this._drawGantryPylon(ctx, this.startLineX, this.outerBottom + 16, '', '#38bdf8');

      // Overhead finish pylon markers sitting strictly outside the road lanes
      this._drawGantryPylon(ctx, this.finishLineX + 22, this.outerTop - 16, 'FINISH', '#34d399');
      this._drawGantryPylon(ctx, this.finishLineX + 22, this.outerBottom + 16, '', '#34d399');
    }

    _drawGantryPylon(ctx, x, y, label, accent) {
      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;

      const w = label ? 76 : 22;
      const h = 22;
      ctx.fillRect(x - w / 2, y - h / 2, w, h);
      ctx.strokeRect(x - w / 2, y - h / 2, w, h);

      if (label) {
        ctx.fillStyle = '#f8fafc';
        ctx.font = '800 11px "Cascadia Code", "Consolas", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x, y + 0.5);
      }
      ctx.restore();
    }

    _drawDynamicDetails(ctx, elapsedTime, mode, animate) {
      const pulse = animate ? (Math.sin(elapsedTime * 3.4) + 1) * 0.5 : 0.4;
      ctx.save();

      // Start line beacon LEDs along top/bottom pylons
      const startColor =
        mode === 'lose' ? '#fb7185' : mode === 'paused' ? '#fbbf24' : '#38bdf8';
      this._drawBeacon(ctx, this.startLineX - 28, this.outerTop + 6, startColor, 0.55 + pulse * 0.45);
      this._drawBeacon(ctx, this.startLineX + 28, this.outerTop + 6, startColor, 0.55 + pulse * 0.45);
      this._drawBeacon(ctx, this.startLineX - 28, this.outerBottom - 6, startColor, 0.55 + pulse * 0.45);
      this._drawBeacon(ctx, this.startLineX + 28, this.outerBottom - 6, startColor, 0.55 + pulse * 0.45);

      // Finish line beacon LEDs (brighter emerald sweep on win state)
      const finishBase = mode === 'win' ? 0.8 : 0.45;
      const finishPulse = animate ? (Math.sin(elapsedTime * (mode === 'win' ? 7 : 3.2) + 1.2) + 1) * 0.5 : 0.35;
      const finishColor = mode === 'paused' ? '#fbbf24' : '#34d399';
      const fx = this.finishLineX + 22;
      this._drawBeacon(ctx, fx - 24, this.outerTop + 6, finishColor, finishBase + finishPulse * 0.35);
      this._drawBeacon(ctx, fx + 24, this.outerTop + 6, finishColor, finishBase + finishPulse * 0.35);
      this._drawBeacon(ctx, fx - 24, this.outerBottom - 6, finishColor, finishBase + finishPulse * 0.35);
      this._drawBeacon(ctx, fx + 24, this.outerBottom - 6, finishColor, finishBase + finishPulse * 0.35);

      // Subtle glowing finish-line accent pulse across top/bottom edge on WIN
      if (mode === 'win') {
        ctx.fillStyle = `rgba(52, 211, 153, ${0.12 + finishPulse * 0.16})`;
        ctx.fillRect(this.finishLineX, this.roadTop + 6, this.finishZoneWidth, this.roadHeight - 12);
      }

      // Subtle coral caution rim on LOSE
      if (mode === 'lose') {
        ctx.strokeStyle = `rgba(251, 113, 133, ${0.35 + pulse * 0.35})`;
        ctx.lineWidth = 4;
        ctx.strokeRect(this.trackX + 2, this.roadTop + 2, this.trackWidth - 4, this.roadHeight - 4);
      }

      // Gentle animated dashed flow indicator along the center divider in PLAYING state
      if (mode === 'playing' && animate) {
        const travel = (elapsedTime * 80) % 48;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.lineWidth = 2;
        for (let x = this.startLineX + 24 + travel; x < this.finishLineX - 20; x += 48) {
          ctx.beginPath();
          ctx.moveTo(x - 6, this.roadTop + 12);
          ctx.lineTo(x, this.roadTop + 12);
          ctx.moveTo(x - 6, this.roadBottom - 12);
          ctx.lineTo(x, this.roadBottom - 12);
          ctx.stroke();
        }
      }

      ctx.restore();
    }

    _drawBeacon(ctx, x, y, color, alpha) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = Math.max(0, Math.min(0.45, alpha * 0.45));
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.Arena = Arena;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { Arena };
  }
})(typeof window !== 'undefined' ? window : globalThis);
