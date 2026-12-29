/**
 * G0560 Obstacle Prediction — Level 1 Tutorial Controller
 * Provides a structured, gradually escalating Level 1 hazard preset
 * and short, non-blocking gameplay instruction prompts covering:
 * movement, hazard prediction, countdown interpretation, and avoidance.
 */
(function (root) {
  'use strict';

  const obstaclesModule =
    root.G0560 && root.G0560.ObstacleType
      ? root.G0560
      : typeof require !== 'undefined'
        ? require('./obstacles.js')
        : null;

  const { ObstacleType } = obstaclesModule;

  const TUTORIAL_STEPS = Object.freeze([
    Object.freeze({
      id: 'move',
      badge: 'STEP 1/4',
      text: 'Hold D / → to accelerate and W/S or ↑/↓ to change lanes',
    }),
    Object.freeze({
      id: 'predict',
      badge: 'STEP 2/4',
      text: 'Watch flashing arrows & ground zones to predict upcoming hazards',
    }),
    Object.freeze({
      id: 'countdown',
      badge: 'STEP 3/4',
      text: 'Countdown hits 0.0s → ACTIVE danger! Steer into a clear lane early',
    }),
    Object.freeze({
      id: 'avoid',
      badge: 'STEP 4/4',
      text: 'Clean dodge! Hidden hazards ahead — cross the FINISH line to win',
    }),
  ]);

  /**
   * Build Level 1 tutorial obstacle layout with gently escalating difficulty.
   * Starts with generous visible warnings and finishes with hidden-during-warning hazards.
   * @param {import('./arena.js').Arena} arena
   * @returns {Array<object>}
   */
  function getLevelOneSpecs(arena) {
    const start = arena.startLineX;
    const len = arena.playableLength;

    return [
      // Stage 1: single slow, visible-warning oil slick in starting lane
      {
        id: 'lvl1_oil_intro',
        type: ObstacleType.OIL_SLICK,
        laneIndex: 1,
        x: Math.round(start + len * 0.24),
        triggerDelay: 0.4,
        warningDuration: 2.2,
        activeDuration: 8.0,
        hiddenDuringWarning: false,
      },
      // Stage 2: single visible-warning barrier teaching countdown -> ACTIVE
      {
        id: 'lvl1_barrier_mid',
        type: ObstacleType.BARRIER,
        laneIndex: 2,
        x: Math.round(start + len * 0.42),
        triggerDelay: 1.0,
        warningDuration: 1.9,
        activeDuration: 8.0,
        hiddenDuringWarning: false,
      },
      // Stage 3: staggered pair introducing hidden-during-warning prediction
      {
        id: 'lvl1_spike_pair',
        type: ObstacleType.SPIKE_STRIP,
        laneIndex: 0,
        x: Math.round(start + len * 0.60),
        triggerDelay: 1.6,
        warningDuration: 1.6,
        activeDuration: 7.5,
        hiddenDuringWarning: true,
      },
      {
        id: 'lvl1_oil_pair',
        type: ObstacleType.OIL_SLICK,
        laneIndex: 3,
        x: Math.round(start + len * 0.66),
        triggerDelay: 2.1,
        warningDuration: 1.5,
        activeDuration: 7.5,
        hiddenDuringWarning: false,
      },
      // Stage 4: final hidden barrier + sinkhole challenge before finish
      {
        id: 'lvl1_barrier_end',
        type: ObstacleType.BARRIER,
        laneIndex: 1,
        x: Math.round(start + len * 0.80),
        triggerDelay: 2.6,
        warningDuration: 1.4,
        activeDuration: 7.5,
        hiddenDuringWarning: true,
      },
      {
        id: 'lvl1_sinkhole_end',
        type: ObstacleType.SINKHOLE,
        laneIndex: 2,
        x: Math.round(start + len * 0.88),
        triggerDelay: 3.1,
        warningDuration: 1.35,
        activeDuration: 7.5,
        hiddenDuringWarning: true,
      },
    ];
  }

  class TutorialLevel {
    constructor() {
      this.stepIndex = 0;
      this.hasMoved = false;
      this.sawWarning = false;
      this.hasDodged = false;
      this.elapsed = 0;
    }

    /** Reset tutorial progress to Step 1. */
    reset() {
      this.stepIndex = 0;
      this.hasMoved = false;
      this.sawWarning = false;
      this.hasDodged = false;
      this.elapsed = 0;
    }

    /** @returns {{id: string, badge: string, text: string}} */
    getCurrentStep() {
      return TUTORIAL_STEPS[Math.min(this.stepIndex, TUTORIAL_STEPS.length - 1)];
    }

    /**
     * Advance tutorial progression based on gameplay signals.
     * @param {number} dt
     * @param {{playerMoved?: boolean, warningCount?: number, dodgedCount?: number}} signals
     */
    update(dt, signals = {}) {
      const safeDt = Math.max(0, dt || 0);
      this.elapsed += safeDt;

      if (signals.playerMoved) this.hasMoved = true;
      if ((signals.warningCount || 0) > 0) this.sawWarning = true;
      if ((signals.dodgedCount || 0) > 0) this.hasDodged = true;

      if (this.hasDodged) {
        this.stepIndex = 3;
      } else if (this.sawWarning && (this.hasMoved || this.elapsed >= 1.8)) {
        this.stepIndex = 2;
      } else if (this.hasMoved || this.elapsed >= 1.2) {
        this.stepIndex = 1;
      } else {
        this.stepIndex = 0;
      }
    }
  }

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.TUTORIAL_STEPS = TUTORIAL_STEPS;
  namespace.getLevelOneSpecs = getLevelOneSpecs;
  namespace.TutorialLevel = TutorialLevel;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      TUTORIAL_STEPS,
      getLevelOneSpecs,
      TutorialLevel,
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
