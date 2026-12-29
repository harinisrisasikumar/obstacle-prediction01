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
   * Build Level 2 intermediate obstacle layout with **competing hazard waves**:
   * multiple simultaneous warning indicators appear across different lanes at once,
   * requiring players to monitor several signals and pick the open escape lane.
   * @param {import('./arena.js').Arena} arena
   * @returns {Array<object>}
   */
  function getLevelTwoSpecs(arena) {
    const start = arena.startLineX;
    const len = arena.playableLength;

    return [
      // Wave 1 (simultaneous dual warnings — lanes 0 & 2 open escape in 1 & 3)
      {
        id: 'lvl2_w1_barrier',
        type: ObstacleType.BARRIER,
        laneIndex: 0,
        x: Math.round(start + len * 0.22),
        triggerDelay: 0.35,
        warningDuration: 1.35,
        activeDuration: 7.0,
        hiddenDuringWarning: true,
      },
      {
        id: 'lvl2_w1_oil',
        type: ObstacleType.OIL_SLICK,
        laneIndex: 2,
        x: Math.round(start + len * 0.25),
        triggerDelay: 0.4,
        warningDuration: 1.25,
        activeDuration: 7.0,
        hiddenDuringWarning: true,
      },
      // Wave 2 (competing triple warning — lane 0 stays clear!)
      {
        id: 'lvl2_w2_spike',
        type: ObstacleType.SPIKE_STRIP,
        laneIndex: 1,
        x: Math.round(start + len * 0.42),
        triggerDelay: 0.9,
        warningDuration: 1.2,
        activeDuration: 7.0,
        hiddenDuringWarning: true,
      },
      {
        id: 'lvl2_w2_sinkhole',
        type: ObstacleType.SINKHOLE,
        laneIndex: 2,
        x: Math.round(start + len * 0.46),
        triggerDelay: 0.95,
        warningDuration: 1.15,
        activeDuration: 7.5,
        hiddenDuringWarning: true,
      },
      {
        id: 'lvl2_w2_barrier',
        type: ObstacleType.BARRIER,
        laneIndex: 3,
        x: Math.round(start + len * 0.49),
        triggerDelay: 1.0,
        warningDuration: 1.2,
        activeDuration: 7.5,
        hiddenDuringWarning: true,
      },
      // Wave 3 (fast dual pincer — lanes 1 & 2 open)
      {
        id: 'lvl2_w3_oil',
        type: ObstacleType.OIL_SLICK,
        laneIndex: 0,
        x: Math.round(start + len * 0.64),
        triggerDelay: 1.5,
        warningDuration: 1.05,
        activeDuration: 7.5,
        hiddenDuringWarning: true,
      },
      {
        id: 'lvl2_w3_spike',
        type: ObstacleType.SPIKE_STRIP,
        laneIndex: 3,
        x: Math.round(start + len * 0.67),
        triggerDelay: 1.55,
        warningDuration: 1.05,
        activeDuration: 7.5,
        hiddenDuringWarning: true,
      },
      // Wave 4 (final gauntlet before finish — lane 3 open)
      {
        id: 'lvl2_w4_barrier',
        type: ObstacleType.BARRIER,
        laneIndex: 0,
        x: Math.round(start + len * 0.81),
        triggerDelay: 2.0,
        warningDuration: 0.95,
        activeDuration: 7.5,
        hiddenDuringWarning: true,
      },
      {
        id: 'lvl2_w4_sinkhole',
        type: ObstacleType.SINKHOLE,
        laneIndex: 1,
        x: Math.round(start + len * 0.86),
        triggerDelay: 2.05,
        warningDuration: 0.95,
        activeDuration: 7.5,
        hiddenDuringWarning: true,
      },
      {
        id: 'lvl2_w4_oil',
        type: ObstacleType.OIL_SLICK,
        laneIndex: 2,
        x: Math.round(start + len * 0.91),
        triggerDelay: 2.1,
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
      theme: 'classic',
      roundDuration: 60,
      minDodgedToComplete: 0,
      showTutorial: true,
      buildSpecs: getLevelOneSpecs,
    }),
    Object.freeze({
      id: 2,
      name: 'Night Circuit',
      theme: 'night',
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
