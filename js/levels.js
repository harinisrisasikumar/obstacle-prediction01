/**
 * G0560 Obstacle Prediction — Level Manager & Completion Rules
 * Defines Level 1 (tutorial) and Level 2 (intermediate) hazard presets,
 * evaluates completion conditions (survival, avoidance, finish zone),
 * and supports seamless in-browser progression and restart without reload.
 */
(function (root) {
  'use strict';

  const obstaclesModule =
    root.G0560 && root.G0560.ObstacleType
      ? root.G0560
      : typeof require !== 'undefined'
        ? require('./obstacles.js')
        : null;

  const tutorialModule =
    root.G0560 && root.G0560.getLevelOneSpecs
      ? root.G0560
      : typeof require !== 'undefined'
        ? require('./tutorial.js')
        : null;

  const { ObstacleType } = obstaclesModule;
  const { getLevelOneSpecs } = tutorialModule;

  /**
   * Build Level 2 intermediate obstacle layout with tighter warning windows
   * and mostly hidden-during-warning hazards across all 4 lanes.
   * @param {import('./arena.js').Arena} arena
   * @returns {Array<object>}
   */
  function getLevelTwoSpecs(arena) {
    const start = arena.startLineX;
    const len = arena.playableLength;

    return [
      {
        id: 'lvl2_barrier_1',
        type: ObstacleType.BARRIER,
        laneIndex: 1,
        x: Math.round(start + len * 0.22),
        triggerDelay: 0.35,
        warningDuration: 1.25,
        activeDuration: 7.0,
        hiddenDuringWarning: true,
      },
      {
        id: 'lvl2_oil_1',
        type: ObstacleType.OIL_SLICK,
        laneIndex: 0,
        x: Math.round(start + len * 0.34),
        triggerDelay: 0.65,
        warningDuration: 1.15,
        activeDuration: 7.0,
        hiddenDuringWarning: true,
      },
      {
        id: 'lvl2_spike_1',
        type: ObstacleType.SPIKE_STRIP,
        laneIndex: 2,
        x: Math.round(start + len * 0.46),
        triggerDelay: 0.95,
        warningDuration: 1.1,
        activeDuration: 7.0,
        hiddenDuringWarning: true,
      },
      {
        id: 'lvl2_sinkhole_1',
        type: ObstacleType.SINKHOLE,
        laneIndex: 3,
        x: Math.round(start + len * 0.58),
        triggerDelay: 1.25,
        warningDuration: 1.05,
        activeDuration: 7.5,
        hiddenDuringWarning: true,
      },
      {
        id: 'lvl2_barrier_2',
        type: ObstacleType.BARRIER,
        laneIndex: 0,
        x: Math.round(start + len * 0.70),
        triggerDelay: 1.55,
        warningDuration: 1.0,
        activeDuration: 7.5,
        hiddenDuringWarning: true,
      },
      {
        id: 'lvl2_spike_2',
        type: ObstacleType.SPIKE_STRIP,
        laneIndex: 1,
        x: Math.round(start + len * 0.78),
        triggerDelay: 1.85,
        warningDuration: 0.95,
        activeDuration: 7.5,
        hiddenDuringWarning: true,
      },
      {
        id: 'lvl2_oil_2',
        type: ObstacleType.OIL_SLICK,
        laneIndex: 2,
        x: Math.round(start + len * 0.86),
        triggerDelay: 2.1,
        warningDuration: 0.95,
        activeDuration: 7.5,
        hiddenDuringWarning: true,
      },
      {
        id: 'lvl2_sinkhole_2',
        type: ObstacleType.SINKHOLE,
        laneIndex: 3,
        x: Math.round(start + len * 0.92),
        triggerDelay: 2.35,
        warningDuration: 0.9,
        activeDuration: 7.5,
        hiddenDuringWarning: true,
      },
    ];
  }

  const LEVELS = Object.freeze([
    Object.freeze({
      id: 1,
      name: 'Tutorial Run',
      roundDuration: 60,
      minDodgedToComplete: 0,
      showTutorial: true,
      buildSpecs: getLevelOneSpecs,
    }),
    Object.freeze({
      id: 2,
      name: 'Blind Hazard Sprint',
      roundDuration: 50,
      minDodgedToComplete: 0,
      showTutorial: false,
      buildSpecs: getLevelTwoSpecs,
    }),
  ]);

  /**
   * Evaluate whether the player satisfied level completion conditions:
   * survived (`lives > 0` and time remaining) + reached finish zone + met avoidance target.
   * @param {{lives: number, timeRemaining: number, inFinishZone: boolean, dodgedCount: number, minDodged?: number}} metrics
   * @returns {boolean}
   */
  function evaluateCompletion(metrics) {
    const survived = metrics.lives > 0 && metrics.timeRemaining > 0;
    const avoided = metrics.dodgedCount >= (metrics.minDodged || 0);
    return survived && avoided && Boolean(metrics.inFinishZone);
  }

  class LevelManager {
    constructor() {
      this._index = 0;
    }

    /** @returns {object} Current level definition. */
    getCurrent() {
      return LEVELS[this._index];
    }

    /** @returns {number} 1-indexed level number. */
    getLevelNumber() {
      return this.getCurrent().id;
    }

    /** @returns {boolean} Whether another level exists after the current one. */
    hasNext() {
      return this._index < LEVELS.length - 1;
    }

    /** Switch to a 1-indexed level number. Returns true if valid. */
    setLevel(levelNumber) {
      const idx = LEVELS.findIndex((l) => l.id === levelNumber);
      if (idx === -1) return false;
      this._index = idx;
      return true;
    }

    /** Advance to the next level. Returns true if advanced. */
    advance() {
      if (!this.hasNext()) return false;
      this._index += 1;
      return true;
    }

    /** Reset back to Level 1. */
    resetToFirst() {
      this._index = 0;
    }
  }

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.LEVELS = LEVELS;
  namespace.getLevelTwoSpecs = getLevelTwoSpecs;
  namespace.evaluateCompletion = evaluateCompletion;
  namespace.LevelManager = LevelManager;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      LEVELS,
      getLevelTwoSpecs,
      evaluateCompletion,
      LevelManager,
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
