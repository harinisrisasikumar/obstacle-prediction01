/**
 * G0560 Obstacle Prediction — Warning Indicator System
 * Connects every warning indicator directly to its corresponding hidden obstacle
 * record and computes urgency, flashing cadence, approximate zone bounds,
 * directional signals, and WARNING -> ACTIVE reveal transitions.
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

  const WarningUrgency = Object.freeze({
    LOW: 'low',
    MEDIUM: 'medium',
    HIGH: 'high',
  });

  const SIGNAL_META = Object.freeze({
    [ObstacleType.OIL_SLICK]: Object.freeze({ code: 'OIL', name: 'Slippery Zone' }),
    [ObstacleType.SPIKE_STRIP]: Object.freeze({ code: 'SPK', name: 'Spike Hazard' }),
    [ObstacleType.BARRIER]: Object.freeze({ code: 'BLK', name: 'Roadblock' }),
    [ObstacleType.SINKHOLE]: Object.freeze({ code: 'PIT', name: 'Road Collapse' }),
  });

  const URGENCY_COLORS = Object.freeze({
    [WarningUrgency.LOW]: '#fbbf24', // amber
    [WarningUrgency.MEDIUM]: '#fb923c', // orange
    [WarningUrgency.HIGH]: '#fb7185', // crimson
  });

  const URGENCY_RANK = Object.freeze({
    [WarningUrgency.LOW]: 1,
    [WarningUrgency.MEDIUM]: 2,
    [WarningUrgency.HIGH]: 3,
  });

  /**
   * Build a pure warning indicator descriptor linked 1:1 to a WARNING obstacle.
   * Communicates approximate location and escalating urgency without exposing
   * the hidden obstacle body sprite.
   *
   * @param {object} obs Obstacle record from ObstacleManager.
   * @param {number} elapsedTime Accumulated active game time in seconds.
   * @returns {object}
   */
  function getWarningDescriptor(obs, elapsedTime = 0) {
    const progress = Math.max(0, Math.min(1, obs.warningProgress || 0));
    const remaining =
      typeof obs.remainingInState === 'number'
        ? Math.max(0, obs.remainingInState)
        : Math.max(0, (obs.warningDuration || 0) - (obs.elapsedInState || 0));
    const countdown = typeof obs.countdown === 'number' ? Math.max(0, obs.countdown) : remaining;
    const activationTime =
      typeof obs.activationTime === 'number'
        ? obs.activationTime
        : elapsedTime + countdown;

    let urgency = WarningUrgency.LOW;
    if (progress >= 0.72) {
      urgency = WarningUrgency.HIGH;
    } else if (progress >= 0.38) {
      urgency = WarningUrgency.MEDIUM;
    }

    // Flash cadence synchronized directly to the obstacle's own warning elapsed timer
    // so flashing always locks onto peak urgency as countdown hits 0.
    const syncTime =
      typeof obs.elapsedInState === 'number' ? obs.elapsedInState : elapsedTime;
    const flashRateHz = 2.5 + progress * 7.0;
    const phase = syncTime * Math.PI * 2 * (2.2 + progress * 3.8);
    const flashWave = (Math.sin(phase) + 1) * 0.5;
    const flashOn = progress >= 0.94 ? true : flashWave >= 0.42;

    // Ground target zone starts slightly wider (approximate area) and tightens toward activation
    const spread = 1.32 - progress * 0.28;
    const approxWidth = obs.width * spread;
    const approxHeight = obs.height * spread;

    const signal = SIGNAL_META[obs.type] || { code: 'HZD', name: 'Hazard' };

    return {
      obstacleId: obs.id,
      type: obs.type,
      signalCode: signal.code,
      signalName: signal.name,
      laneIndex: obs.laneIndex,
      x: obs.x,
      y: obs.y,
      obstacleWidth: obs.width,
      obstacleHeight: obs.height,
      approxWidth,
      approxHeight,
      progress,
      remaining,
      countdown,
      activationTime,
      urgency,
      color: URGENCY_COLORS[urgency],
      flashRateHz,
      flashWave,
      flashOn,
      arrowOffset: (syncTime * (42 + progress * 58)) % 24,
      severity: obs.severity || 1,
    };
  }

  class WarningSystem {
    /**
     * @param {import('./obstacles.js').ObstacleManager} obstacleManager
     * @param {object} [options]
     * @param {import('./arena.js').Arena} [options.arena]
     * @param {number} [options.revealFlashDuration=0.45]
     */
    constructor(obstacleManager, options = {}) {
      if (!obstacleManager) {
        throw new Error('WarningSystem requires an ObstacleManager instance.');
      }
      this.obstacleManager = obstacleManager;
      this.arena = options.arena || obstacleManager.arena || null;
      this.revealFlashDuration =
        typeof options.revealFlashDuration === 'number' && options.revealFlashDuration > 0
          ? options.revealFlashDuration
          : 0.45;
      this._elapsedTime = 0;
      this._revealFlashes = [];
      this._dangerPulse = 0;
      this._unsubscribe = this.obstacleManager.subscribe(this._handleObstacleEvent.bind(this));
    }

    /** Detach subscription if disposing this system. */
    dispose() {
      if (this._unsubscribe) {
        this._unsubscribe();
        this._unsubscribe = null;
      }
    }

    /** Clear transient reveal flashes and reset timing. */
    reset() {
      this._elapsedTime = 0;
      this._revealFlashes = [];
      this._dangerPulse = 0;
    }

    /** @returns {number} Brief 0..1 intensity pulse fired when a hazard turns dangerous. */
    getDangerPulse() {
      return this._dangerPulse;
    }

    /**
     * Advance warning visual clock and fade any WARNING -> ACTIVE reveal flashes.
     * Uses ObstacleManager's authoritative clock when available to stay synchronized.
     * @param {number} dt Delta time in seconds.
     */
    update(dt) {
      const safeDt = Math.max(0, dt || 0);
      if (safeDt === 0) return;

      if (typeof this.obstacleManager.getSimulationTime === 'function') {
        this._elapsedTime = this.obstacleManager.getSimulationTime();
      } else {
        this._elapsedTime += safeDt;
      }

      if (this._dangerPulse > 0) {
        this._dangerPulse = Math.max(0, this._dangerPulse - safeDt * 3.8);
      }

      for (let i = this._revealFlashes.length - 1; i >= 0; i -= 1) {
        const flash = this._revealFlashes[i];
        flash.age += safeDt;
        if (flash.age >= flash.duration) {
          this._revealFlashes.splice(i, 1);
        }
      }
    }

    /**
     * Return warning descriptors currently linked to hidden/warning obstacles.
     * @returns {Array<object>}
     */
    getIndicators() {
      const warnings = this.obstacleManager.getWarnings();
      return warnings.map((obs) => getWarningDescriptor(obs, this._elapsedTime));
    }

    /**
     * Return active reveal-transition flashes triggered when obstacles become ACTIVE.
     * @returns {Array<object>}
     */
    getRevealFlashes() {
      return this._revealFlashes.map((f) => ({
        ...f,
        progress: Math.min(1, f.age / f.duration),
      }));
    }

    /**
     * Return highest warning urgency per lane (`null` when lane has no active warning).
     * @returns {Array<{laneIndex: number, count: number, urgency: string|null, color: string|null}>}
     */
    getLaneThreatLevels() {
      const laneCount = this.arena ? this.arena.laneCount : 4;
      const result = [];
      for (let i = 0; i < laneCount; i += 1) {
        result.push({ laneIndex: i, count: 0, urgency: null, color: null });
      }

      const indicators = this.getIndicators();
      for (const ind of indicators) {
        const slot = result[ind.laneIndex];
        if (!slot) continue;
        slot.count += 1;
        if (!slot.urgency || URGENCY_RANK[ind.urgency] > URGENCY_RANK[slot.urgency]) {
          slot.urgency = ind.urgency;
          slot.color = ind.color;
        }
      }
      return result;
    }

    _handleObstacleEvent(event) {
      if (!event || event.event !== 'stateChange') return;
      if (event.to === ObstacleState.ACTIVE) {
        const obs = event.obstacle;
        this._revealFlashes.push({
          obstacleId: obs.id,
          type: obs.type,
          x: obs.x,
          y: obs.y,
          width: obs.width,
          height: obs.height,
          severity: obs.severity || 1,
          age: 0,
          duration: this.revealFlashDuration,
        });
        this._dangerPulse = Math.max(this._dangerPulse, obs.severity >= 2 ? 0.95 : 0.55);
      }
    }
  }

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.WarningUrgency = WarningUrgency;
  namespace.SIGNAL_META = SIGNAL_META;
  namespace.URGENCY_COLORS = URGENCY_COLORS;
  namespace.getWarningDescriptor = getWarningDescriptor;
  namespace.WarningSystem = WarningSystem;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      WarningUrgency,
      SIGNAL_META,
      URGENCY_COLORS,
      getWarningDescriptor,
      WarningSystem,
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
