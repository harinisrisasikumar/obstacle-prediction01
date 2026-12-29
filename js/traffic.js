/**
 * G0560 Obstacle Prediction — AI Traffic Vehicles
 * Spawns and updates moving traffic cars across the 4 racing lanes as
 * dynamic road restrictions. Formatted to plug directly into CollisionSystem.
 */
(function (root) {
  'use strict';

  const TRAFFIC_PALETTES = Object.freeze([
    { body: '#e11d48', dark: '#9f1239', light: '#fb7185', stripe: '#ffe4e6' },
    { body: '#d97706', dark: '#92400e', light: '#fbbf24', stripe: '#fef3c7' },
    { body: '#059669', dark: '#065f46', light: '#34d399', stripe: '#d1fae5' },
    { body: '#7c3aed', dark: '#5b21b6', light: '#a78bfa', stripe: '#ede9fe' },
  ]);

  class TrafficManager {
    /**
     * @param {import('./arena.js').Arena} arena
     * @param {object} [options]
     * @param {number} [options.count=4]
     * @param {number} [options.baseSpeed=140]
     */
    constructor(arena, options = {}) {
      if (!arena) throw new Error('TrafficManager requires an Arena instance.');
      this.arena = arena;
      this.count = typeof options.count === 'number' && options.count > 0 ? options.count : 4;
      this.baseSpeed = typeof options.baseSpeed === 'number' ? options.baseSpeed : 140;
      this.vehicles = [];
      this._nextId = 1;
      this.reset();
    }

    /** Configure traffic density & speed for the active level. */
    configure(options = {}) {
      if (typeof options.count === 'number' && options.count > 0) {
        this.count = options.count;
      }
      if (typeof options.baseSpeed === 'number') {
        this.baseSpeed = options.baseSpeed;
      }
      this.reset();
    }

    /** Spawn a balanced, fair set of traffic vehicles across the road. */
    reset() {
      this.vehicles = [];
      this._nextId = 1;
      const spacing = 290;
      for (let i = 0; i < this.count; i += 1) {
        const laneIndex = i % this.arena.laneCount;
        const x = this.arena.startLineX + 260 + i * spacing;
        this.vehicles.push(this._createVehicle(laneIndex, x, i));
      }
    }

    _createVehicle(laneIndex, x, paletteIdx) {
      const width = 66;
      const height = 34;
      const y = this.arena.getLaneCenterY(laneIndex);
      const speedVariance = (paletteIdx % 3) * 28;
      return {
        id: `traffic_${this._nextId++}`,
        type: 'traffic',
        state: 'active',
        collidable: true,
        severity: 2,
        laneIndex,
        x,
        y,
        width,
        height,
        speed: this.baseSpeed + speedVariance,
        palette: TRAFFIC_PALETTES[paletteIdx % TRAFFIC_PALETTES.length],
        bounds: {
          left: x - width / 2,
          right: x + width / 2,
          top: y - height / 2,
          bottom: y + height / 2,
        },
      };
    }

    /**
     * Move traffic vehicles left relative to the player's forward cruise speed.
     * Recycles vehicles that exit the left edge back onto the right in a new lane.
     * @param {number} dt Delta time in seconds.
     * @param {number} scrollSpeed Current forward road scroll speed (px/s).
     */
    update(dt, scrollSpeed = 200) {
      const safeDt = Math.max(0, dt || 0);
      if (safeDt === 0) return;

      for (let i = 0; i < this.vehicles.length; i += 1) {
        const car = this.vehicles[i];
        // Relative motion: player cruising faster than traffic makes traffic rush toward left
        const relSpeed = Math.max(75, scrollSpeed * 0.68 + car.speed * 0.32);
        car.x -= relSpeed * safeDt;

        if (car.x + car.width / 2 < this.arena.trackX - 20) {
          // Respawn ahead on the right, avoiding overlapping another car too closely
          let rightmost = this.arena.trackRight + 40;
          for (const other of this.vehicles) {
            if (other !== car && other.x > rightmost - 180) {
              rightmost = Math.max(rightmost, other.x + 220);
            }
          }
          const nextLane = (car.laneIndex + 1 + (i % 2)) % this.arena.laneCount;
          car.id = `traffic_${this._nextId++}`;
          car.laneIndex = nextLane;
          car.x = rightmost;
          car.y = this.arena.getLaneCenterY(nextLane);
        }

        car.bounds.left = car.x - car.width / 2;
        car.bounds.right = car.x + car.width / 2;
        car.bounds.top = car.y - car.height / 2;
        car.bounds.bottom = car.y + car.height / 2;
      }
    }

    /** Return active traffic records ready for CollisionSystem.check(). */
    getCollidable() {
      return this.vehicles;
    }

    /** Render all traffic cars with crisp top-down arcade artwork. */
    render(ctx) {
      for (const car of this.vehicles) {
        const hw = car.width / 2;
        const hh = car.height / 2;
        const pal = car.palette;

        ctx.save();
        ctx.translate(car.x, car.y);

        // Ground shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
        ctx.fillRect(-hw + 3, -hh + 4, car.width, car.height);

        // Wheels
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-hw + 9, -hh - 2, 14, 5);
        ctx.fillRect(-hw + 9, hh - 3, 14, 5);
        ctx.fillRect(hw - 23, -hh - 2, 14, 5);
        ctx.fillRect(hw - 23, hh - 3, 14, 5);

        // Body shell
        const grad = ctx.createLinearGradient(0, -hh, 0, hh);
        grad.addColorStop(0, pal.dark);
        grad.addColorStop(0.5, pal.light);
        grad.addColorStop(1, pal.dark);
        ctx.fillStyle = grad;
        ctx.fillRect(-hw, -hh, car.width, car.height);

        ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-hw, -hh, car.width, car.height);

        // Center stripe
        ctx.fillStyle = pal.stripe;
        ctx.globalAlpha = 0.7;
        ctx.fillRect(-hw + 6, -2, car.width - 12, 4);
        ctx.globalAlpha = 1;

        // Cockpit windshield
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-10, -hh + 6, 22, car.height - 12);

        // Front headlights (facing right)
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(hw - 3, -hh + 4, 3, 6);
        ctx.fillRect(hw - 3, hh - 10, 3, 6);

        // Rear taillights (facing left)
        ctx.fillStyle = '#fb7185';
        ctx.fillRect(-hw, -hh + 4, 3, 6);
        ctx.fillRect(-hw, hh - 10, 3, 6);

        ctx.restore();
      }
    }
  }

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.TrafficManager = TrafficManager;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { TrafficManager };
  }
})(typeof window !== 'undefined' ? window : globalThis);
