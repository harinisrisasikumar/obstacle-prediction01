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

  const patternsModule =
    root.G0560 && root.G0560.generateCompetingWaves
      ? root.G0560
      : typeof require !== 'undefined'
        ? require('./patterns.js')
        : null;

  const { ObstacleType } = obstaclesModule;
  const { getLevelOneSpecs } = tutorialModule;
  const { generateCompetingWaves } = patternsModule;

  /**
   * Build Level 2 intermediate obstacle layout using advanced competing waves:
   * alternating sequences, overlapping warnings, and unpredictable combinations
   * with guaranteed fair telegraphing and at least one escape lane per wave.
   * @param {import('./arena.js').Arena} arena
   * @returns {Array<object>}
   */
  function getLevelTwoSpecs(arena) {
    return generateCompetingWaves(arena, {
      waveCount: 4,
      prefix: 'lvl2',
      baseDelayStart: 0.45,
      waveInterval: 0.62,
      startWarning: 1.4,
      warningDecay: 0.1,
    });
  }

  const LEVELS = Object.freeze([
    Object.freeze({
      id: 1,
      name: 'Tutorial Run',
      theme: 'classic',
      roundDuration: 60,
      minDodgedToComplete: 0,
      showTutorial: true,
      balance: Object.freeze({
        maxSpeed: 420,
        invulnerabilityDuration: 1.8,
        hitSpeedRetention: 0.6,
        oilSpeedRetention: 0.78,
      }),
      buildSpecs: getLevelOneSpecs,
    }),
    Object.freeze({
      id: 2,
      name: 'Night Circuit',
      theme: 'night',
      roundDuration: 48,
      minDodgedToComplete: 0,
      showTutorial: false,
      balance: Object.freeze({
        maxSpeed: 485,
        invulnerabilityDuration: 1.35,
        hitSpeedRetention: 0.42,
        oilSpeedRetention: 0.62,
      }),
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
