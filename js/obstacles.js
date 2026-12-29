/**
 * G0560 Obstacle Prediction — Hidden Obstacle Management System
 * Pure data and lifecycle state module, strictly independent of rendering.
 * Supports multiple hazard types, positions, dimensions, activation states,
 * and keeping selected obstacles invisible until their warning period finishes.
 */
(function (root) {
  'use strict';

  const ObstacleType = Object.freeze({
    OIL_SLICK: 'oil_slick',
    SPIKE_STRIP: 'spike_strip',
    BARRIER: 'barrier',
    SINKHOLE: 'sinkhole',
  });

  const ObstacleState = Object.freeze({
    HIDDEN: 'hidden',
    WARNING: 'warning',
    ACTIVE: 'active',
    CLEARED: 'cleared',
  });

  const OBSTACLE_CATALOG = Object.freeze({
    [ObstacleType.OIL_SLICK]: Object.freeze({
      type: ObstacleType.OIL_SLICK,
      label: 'Oil Slick',
      width: 86,
      height: 48,
      warningDuration: 1.2,
      activeDuration: 4.5,
      severity: 1,
      hiddenDuringWarning: true,
    }),
    [ObstacleType.SPIKE_STRIP]: Object.freeze({
      type: ObstacleType.SPIKE_STRIP,
      label: 'Spike Strip',
      width: 34,
      height: 86,
      warningDuration: 1.4,
      activeDuration: 4.0,
      severity: 2,
      hiddenDuringWarning: true,
    }),
    [ObstacleType.BARRIER]: Object.freeze({
      type: ObstacleType.BARRIER,
      label: 'Road Barrier',
      width: 44,
      height: 78,
      warningDuration: 1.5,
      activeDuration: 4.2,
      severity: 3,
      hiddenDuringWarning: true,
    }),
    [ObstacleType.SINKHOLE]: Object.freeze({
      type: ObstacleType.SINKHOLE,
      label: 'Sinkhole',
      width: 74,
      height: 64,
      warningDuration: 1.6,
      activeDuration: 4.8,
      severity: 3,
      hiddenDuringWarning: true,
    }),
  });

  /**
   * Build an axis-aligned bounding box for an obstacle record.
   * @param {{x: number, y: number, width: number, height: number}} obs
   */
  function getObstacleBounds(obs) {
    const hw = obs.width / 2;
    const hh = obs.height / 2;
    return {
      left: obs.x - hw,
      right: obs.x + hw,
      top: obs.y - hh,
      bottom: obs.y + hh,
    };
  }

  /**
   * Determine whether an obstacle record should be visually rendered.
   * Selected obstacles (`hiddenDuringWarning: true`) remain invisible
   * throughout both HIDDEN and WARNING states until ACTIVE.
   * @param {{state: string, hiddenDuringWarning: boolean}} obs
   * @returns {boolean}
   */
  function isObstacleVisible(obs) {
    if (obs.state === ObstacleState.ACTIVE) return true;
    if (obs.state === ObstacleState.WARNING && !obs.hiddenDuringWarning) return true;
    return false;
  }

  class ObstacleManager {
    /**
     * @param {object} [options]
     * @param {import('./arena.js').Arena} [options.arena]
     */
    constructor(options = {}) {
      this.arena = options.arena || null;
      this._obstacles = new Map();
      this._initialSpecs = [];
      this._listeners = new Set();
      this._nextId = 1;
      this._simulationTime = 0;
    }

    /** @returns {number} Authoritative elapsed simulation seconds since last reset. */
    getSimulationTime() {
      return this._simulationTime;
    }

    /**
     * Subscribe to obstacle state-change events.
     * @param {(event: {event: string, obstacle: object, from: string, to: string}) => void} listener
     * @returns {() => void}
     */
    subscribe(listener) {
      this._listeners.add(listener);
      return () => {
        this._listeners.delete(listener);
      };
    }

    /**
     * Register a new obstacle using catalog defaults plus caller overrides.
     * Stores pure data independently from rendering.
     * @param {object} spec
     * @returns {object} Stored obstacle data record.
     */
    addObstacle(spec = {}) {
      const type = spec.type && OBSTACLE_CATALOG[spec.type] ? spec.type : ObstacleType.BARRIER;
      const preset = OBSTACLE_CATALOG[type];
      const id = spec.id ? String(spec.id) : `obs_${this._nextId++}`;

      if (this._obstacles.has(id)) {
        throw new Error(`Duplicate obstacle id: "${id}"`);
      }

      let laneIndex =
        typeof spec.laneIndex === 'number' ? Math.max(0, Math.floor(spec.laneIndex)) : null;
      let y = typeof spec.y === 'number' ? spec.y : 0;

      if (this.arena) {
        if (laneIndex !== null) {
          laneIndex = Math.min(this.arena.laneCount - 1, laneIndex);
          if (typeof spec.y !== 'number') {
            y = this.arena.getLaneCenterY(laneIndex);
          }
        } else if (typeof spec.y === 'number') {
          laneIndex = this._inferLaneIndex(spec.y);
        } else {
          laneIndex = 0;
          y = this.arena.getLaneCenterY(0);
        }
      }

      const x =
        typeof spec.x === 'number'
          ? spec.x
          : this.arena
            ? this.arena.startLineX + this.arena.playableLength * 0.5
            : 0;
      const width =
        typeof spec.width === 'number' && spec.width > 0 ? spec.width : preset.width;
      const height =
        typeof spec.height === 'number' && spec.height > 0 ? spec.height : preset.height;

      const triggerDelay =
        typeof spec.triggerDelay === 'number' && spec.triggerDelay >= 0 ? spec.triggerDelay : 0;
      const warningDuration =
        typeof spec.warningDuration === 'number' && spec.warningDuration >= 0
          ? spec.warningDuration
          : preset.warningDuration;
      const activeDuration =
        typeof spec.activeDuration === 'number' && spec.activeDuration >= 0
          ? spec.activeDuration
          : preset.activeDuration;
      const hiddenDuringWarning =
        typeof spec.hiddenDuringWarning === 'boolean'
          ? spec.hiddenDuringWarning
          : preset.hiddenDuringWarning;

      const initialState =
        spec.initialState && Object.values(ObstacleState).includes(spec.initialState)
          ? spec.initialState
          : ObstacleState.HIDDEN;

      const activationTime =
        triggerDelay === Infinity ? Infinity : triggerDelay + warningDuration;

      const record = {
        id,
        type,
        label: spec.label || preset.label,
        laneIndex,
        x,
        y,
        width,
        height,
        bounds: { left: 0, right: 0, top: 0, bottom: 0 },
        state: initialState,
        hiddenDuringWarning,
        triggerDelay,
        warningDuration,
        activeDuration,
        activationTime,
        elapsedInState: 0,
        remainingInState: 0,
        countdown: 0,
        warningProgress: initialState === ObstacleState.ACTIVE ? 1 : 0,
        activeProgress: 0,
        activationCount: initialState === ObstacleState.ACTIVE ? 1 : 0,
        hasActivated:
          initialState === ObstacleState.ACTIVE || initialState === ObstacleState.CLEARED,
        visible: false,
        collidable: false,
        severity: typeof spec.severity === 'number' ? spec.severity : preset.severity,
        metadata: spec.metadata ? Object.assign({}, spec.metadata) : {},
      };

      this._syncTimingFields(record);
      record.bounds = getObstacleBounds(record);
      record.visible = isObstacleVisible(record);
      record.collidable = record.state === ObstacleState.ACTIVE;

      this._obstacles.set(id, record);
      return record;
    }

    /**
     * Replace all obstacles with a reusable array of specifications.
     * Saved internally so `reset()` restores the exact scenario cleanly.
     * @param {Array<object>} specs
     */
    loadPreset(specs = []) {
      this._initialSpecs = specs.map((spec) => Object.assign({}, spec));
      this._rebuildFromInitialSpecs();
      return this.getAll();
    }

    /**
     * Populate a balanced multi-hazard layout spanning all lanes of the arena.
     * Keeps the starting grid safe and clear while demonstrating all hazard types
     * and both hidden-during-warning and revealed-warning configurations.
     */
    loadDefaultArenaLayout() {
      if (!this.arena) {
        throw new Error('loadDefaultArenaLayout requires an Arena instance.');
      }

      const start = this.arena.startLineX;
      const len = this.arena.playableLength;

      const specs = [
        {
          id: 'haz_oil_1',
          type: ObstacleType.OIL_SLICK,
          laneIndex: 0,
          x: Math.round(start + len * 0.28),
          triggerDelay: 0.6,
          warningDuration: 1.2,
          activeDuration: 6.0,
          hiddenDuringWarning: true,
        },
        {
          id: 'haz_barrier_1',
          type: ObstacleType.BARRIER,
          laneIndex: 1,
          x: Math.round(start + len * 0.44),
          triggerDelay: 1.2,
          warningDuration: 1.5,
          activeDuration: 6.5,
          hiddenDuringWarning: true,
        },
        {
          id: 'haz_spike_1',
          type: ObstacleType.SPIKE_STRIP,
          laneIndex: 2,
          x: Math.round(start + len * 0.58),
          triggerDelay: 1.8,
          warningDuration: 1.4,
          activeDuration: 6.0,
          hiddenDuringWarning: true,
        },
        {
          id: 'haz_sinkhole_1',
          type: ObstacleType.SINKHOLE,
          laneIndex: 3,
          x: Math.round(start + len * 0.72),
          triggerDelay: 2.3,
          warningDuration: 1.6,
          activeDuration: 6.5,
          hiddenDuringWarning: true,
        },
        {
          id: 'haz_oil_2',
          type: ObstacleType.OIL_SLICK,
          laneIndex: 1,
          x: Math.round(start + len * 0.84),
          triggerDelay: 0.4,
          warningDuration: 1.1,
          activeDuration: 7.0,
          hiddenDuringWarning: false, // demonstrates selectable visibility during warning
        },
        {
          id: 'haz_barrier_2',
          type: ObstacleType.BARRIER,
          laneIndex: 2,
          x: Math.round(start + len * 0.34),
          triggerDelay: 3.1,
          warningDuration: 1.4,
          activeDuration: 5.5,
          hiddenDuringWarning: true,
        },
      ];

      return this.loadPreset(specs);
    }

    /** Restore all obstacles from the last loaded preset to their initial states. */
    reset() {
      this._rebuildFromInitialSpecs();
    }

    /** Remove all obstacles and clear saved preset specs. */
    clearAll() {
      this._obstacles.clear();
      this._initialSpecs = [];
      this._nextId = 1;
      this._simulationTime = 0;
    }

    /** Remove a single obstacle by id. */
    removeObstacle(id) {
      return this._obstacles.delete(id);
    }

    /**
     * Immediately begin an obstacle's warning period (or activate if warningDuration is 0).
     * Refuses to re-trigger any obstacle that has already activated until `reset()` is called.
     * @param {string} id
     * @returns {boolean}
     */
    trigger(id) {
      const obs = this._obstacles.get(id);
      if (!obs || obs.hasActivated || obs.state !== ObstacleState.HIDDEN) return false;
      obs.activationTime = this._simulationTime + obs.warningDuration;
      if (obs.warningDuration === 0) {
        this._setState(obs, ObstacleState.ACTIVE);
      } else {
        this._setState(obs, ObstacleState.WARNING);
      }
      return true;
    }

    /**
     * Immediately transition an obstacle to CLEARED.
     * @param {string} id
     * @returns {boolean}
     */
    clear(id) {
      const obs = this._obstacles.get(id);
      if (!obs || obs.state === ObstacleState.CLEARED) return false;
      this._setState(obs, ObstacleState.CLEARED);
      return true;
    }

    /**
     * Advance all obstacle activation timers using delta time.
     * Carries over any state-boundary overshoot so timing stays exact
     * across varying frame rates.
     * @param {number} dt Delta time in seconds.
     */
    update(dt) {
      const safeDt = Math.max(0, dt || 0);
      if (safeDt === 0) return;

      this._simulationTime += safeDt;

      for (const obs of this._obstacles.values()) {
        let remaining = safeDt;
        let guard = 0;
        const eps = 1e-9;

        while (remaining > 0 && obs.state !== ObstacleState.CLEARED && guard < 4) {
          guard += 1;

          if (obs.state === ObstacleState.HIDDEN) {
            if (obs.hasActivated) {
              this._setState(obs, ObstacleState.CLEARED);
              break;
            }
            if (obs.triggerDelay === Infinity) {
              obs.elapsedInState += remaining;
              break;
            }
            const left = obs.triggerDelay - obs.elapsedInState;
            if (remaining + eps >= left) {
              remaining = Math.max(0, remaining - Math.max(0, left));
              this._setState(
                obs,
                obs.warningDuration === 0 ? ObstacleState.ACTIVE : ObstacleState.WARNING
              );
            } else {
              obs.elapsedInState += remaining;
              remaining = 0;
            }
          } else if (obs.state === ObstacleState.WARNING) {
            const left = obs.warningDuration - obs.elapsedInState;
            if (remaining + eps >= left) {
              remaining = Math.max(0, remaining - Math.max(0, left));
              this._setState(obs, ObstacleState.ACTIVE);
            } else {
              obs.elapsedInState += remaining;
              remaining = 0;
            }
          } else if (obs.state === ObstacleState.ACTIVE) {
            if (obs.activeDuration === Infinity) {
              obs.elapsedInState += remaining;
              break;
            }
            const left = obs.activeDuration - obs.elapsedInState;
            if (remaining + eps >= left) {
              remaining = Math.max(0, remaining - Math.max(0, left));
              this._setState(obs, ObstacleState.CLEARED);
            } else {
              obs.elapsedInState += remaining;
              remaining = 0;
            }
          }
        }

        this._syncTimingFields(obs);
      }
    }

    /** @returns {Array<object>} */
    getAll() {
      return Array.from(this._obstacles.values());
    }

    /** @param {string} id */
    getById(id) {
      return this._obstacles.get(id) || null;
    }

    /** @param {string} state */
    getByState(state) {
      return this.getAll().filter((obs) => obs.state === state);
    }

    /** @param {string} type */
    getByType(type) {
      return this.getAll().filter((obs) => obs.type === type);
    }

    /** @param {number} laneIndex */
    getByLane(laneIndex) {
      return this.getAll().filter((obs) => obs.laneIndex === laneIndex);
    }

    /** @returns {Array<object>} Obstacles currently allowed to be rendered. */
    getVisible() {
      return this.getAll().filter((obs) => obs.visible);
    }

    /** @returns {Array<object>} Obstacles currently in their warning period. */
    getWarnings() {
      return this.getByState(ObstacleState.WARNING);
    }

    /** @returns {Array<object>} Obstacles currently active on the road. */
    getActive() {
      return this.getByState(ObstacleState.ACTIVE);
    }

    /** @returns {Array<object>} Obstacles currently active and collidable. */
    getCollidable() {
      return this.getAll().filter((obs) => obs.collidable);
    }

    /** Return a clean serializable copy of all obstacle state records. */
    getSnapshot() {
      return this.getAll().map((obs) => ({
        ...obs,
        bounds: { ...obs.bounds },
        metadata: { ...obs.metadata },
      }));
    }

    /** Summary counts by lifecycle state (useful for HUD & diagnostics). */
    getCounts() {
      const counts = {
        total: this._obstacles.size,
        hidden: 0,
        warning: 0,
        active: 0,
        cleared: 0,
        visible: 0,
      };
      for (const obs of this._obstacles.values()) {
        counts[obs.state] += 1;
        if (obs.visible) counts.visible += 1;
      }
      return counts;
    }

    _rebuildFromInitialSpecs() {
      this._obstacles.clear();
      this._nextId = 1;
      this._simulationTime = 0;
      for (const spec of this._initialSpecs) {
        this.addObstacle(spec);
      }
    }

    _inferLaneIndex(y) {
      const rel = y - this.arena.roadTop;
      const idx = Math.floor(rel / this.arena.laneHeight);
      return Math.max(0, Math.min(this.arena.laneCount - 1, idx));
    }

    _syncTimingFields(obs) {
      if (obs.state === ObstacleState.HIDDEN) {
        obs.remainingInState =
          obs.triggerDelay === Infinity
            ? Infinity
            : Math.max(0, obs.triggerDelay - obs.elapsedInState);
        obs.countdown =
          obs.remainingInState === Infinity
            ? Infinity
            : obs.remainingInState + obs.warningDuration;
        obs.warningProgress = 0;
        obs.activeProgress = 0;
      } else if (obs.state === ObstacleState.WARNING) {
        obs.remainingInState = Math.max(0, obs.warningDuration - obs.elapsedInState);
        obs.countdown = obs.remainingInState;
        obs.warningProgress =
          obs.warningDuration > 0
            ? Math.min(1, obs.elapsedInState / obs.warningDuration)
            : 1;
        obs.activeProgress = 0;
      } else if (obs.state === ObstacleState.ACTIVE) {
        obs.remainingInState =
          obs.activeDuration === Infinity
            ? Infinity
            : Math.max(0, obs.activeDuration - obs.elapsedInState);
        obs.countdown = 0;
        obs.warningProgress = 1;
        obs.activeProgress =
          obs.activeDuration === Infinity || obs.activeDuration <= 0
            ? 0
            : Math.min(1, obs.elapsedInState / obs.activeDuration);
      } else {
        obs.remainingInState = 0;
        obs.countdown = 0;
        obs.warningProgress = obs.hasActivated ? 1 : 0;
        obs.activeProgress = obs.hasActivated ? 1 : 0;
      }
    }

    _setState(obs, nextState) {
      const prevState = obs.state;
      if (prevState === nextState) return;

      // Single-activation guard: never re-enter WARNING or ACTIVE after activating until reset()
      if (
        obs.hasActivated &&
        (nextState === ObstacleState.HIDDEN ||
          nextState === ObstacleState.WARNING ||
          nextState === ObstacleState.ACTIVE)
      ) {
        return;
      }

      obs.state = nextState;
      obs.elapsedInState = 0;

      if (nextState === ObstacleState.ACTIVE) {
        obs.hasActivated = true;
        obs.activationCount += 1;
      } else if (nextState === ObstacleState.CLEARED && prevState === ObstacleState.ACTIVE) {
        obs.hasActivated = true;
      }

      this._syncTimingFields(obs);
      obs.visible = isObstacleVisible(obs);
      obs.collidable = nextState === ObstacleState.ACTIVE;

      for (const listener of this._listeners) {
        listener({
          event: 'stateChange',
          obstacle: obs,
          from: prevState,
          to: nextState,
          simulationTime: this._simulationTime,
        });
      }
    }
  }

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.ObstacleType = ObstacleType;
  namespace.ObstacleState = ObstacleState;
  namespace.OBSTACLE_CATALOG = OBSTACLE_CATALOG;
  namespace.getObstacleBounds = getObstacleBounds;
  namespace.isObstacleVisible = isObstacleVisible;
  namespace.ObstacleManager = ObstacleManager;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      ObstacleType,
      ObstacleState,
      OBSTACLE_CATALOG,
      getObstacleBounds,
      isObstacleVisible,
      ObstacleManager,
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
