/**
 * G0560 Obstacle Prediction — Advanced Competing Hazard Pattern Generator
 * Produces alternating, overlapping, and unpredictable multi-lane hazard waves
 * while guaranteeing fair telegraphing (minimum warning duration and at least
 * one open escape lane in every wave).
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

  const ALL_HAZARD_TYPES = Object.freeze([
    ObstacleType.OIL_SLICK,
    ObstacleType.SPIKE_STRIP,
    ObstacleType.BARRIER,
    ObstacleType.SINKHOLE,
  ]);

  const MIN_FAIR_WARNING = 0.85;

  /**
   * Small deterministic PRNG (Mulberry32) so tests can pass a seed while
   * live runs get varied unpredictable combinations.
   */
  function createRng(seed) {
    if (typeof seed !== 'number') {
      return Math.random;
    }
    let a = seed >>> 0;
    return function next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Choose blocked lanes for a wave while guaranteeing at least 1 safe escape lane.
   * Alternates patterns across waves: upper, lower, outer-pincer, center-split.
   * @param {number} waveIndex
   * @param {number} laneCount
   * @param {number} blockedCount
   * @param {() => number} rng
   * @returns {number[]}
   */
  function selectWaveLanes(waveIndex, laneCount, blockedCount, rng) {
    const safeCount = Math.max(1, laneCount - Math.min(laneCount - 1, blockedCount));
    const mode = waveIndex % 4;

    let preferredOrder;
    if (mode === 0) {
      preferredOrder = [0, 1, 2, 3]; // upper bias
    } else if (mode === 1) {
      preferredOrder = [3, 2, 1, 0]; // lower bias
    } else if (mode === 2) {
      preferredOrder = [0, 3, 1, 2]; // outer pincer
    } else {
      preferredOrder = [1, 2, 0, 3]; // center split
    }

    // Lightly shuffle within the pattern bias so sequences feel unpredictable
    const chosen = preferredOrder.slice(0, laneCount - safeCount);
    if (rng() > 0.45 && chosen.length >= 2) {
      const i = Math.floor(rng() * chosen.length);
      const j = (i + 1) % chosen.length;
      const tmp = chosen[i];
      chosen[i] = chosen[j];
      chosen[j] = tmp;
    }

    return chosen;
  }

  /**
   * Generate a sequence of advanced competing hazard waves across the arena.
   * @param {import('./arena.js').Arena} arena
   * @param {object} [options]
   * @param {number} [options.waveCount=4]
   * @param {number} [options.seed] Optional seed for deterministic generation
   * @param {string} [options.prefix='adv']
   * @returns {Array<object>}
   */
  function generateCompetingWaves(arena, options = {}) {
    const waveCount = typeof options.waveCount === 'number' && options.waveCount > 0 ? options.waveCount : 4;
    const prefix = options.prefix || 'adv';
    const baseDelayStart = typeof options.baseDelayStart === 'number' ? options.baseDelayStart : 0.4;
    const waveInterval = typeof options.waveInterval === 'number' ? options.waveInterval : 0.62;
    const startWarning = typeof options.startWarning === 'number' ? options.startWarning : 1.4;
    const warningDecay = typeof options.warningDecay === 'number' ? options.warningDecay : 0.1;
    const rng = createRng(options.seed);

    const start = arena.startLineX;
    const len = arena.playableLength;
    const laneCount = arena.laneCount;
    const specs = [];

    for (let w = 0; w < waveCount; w += 1) {
      const waveFrac = 0.21 + (w / Math.max(1, waveCount - 1)) * 0.67;
      const baseDelay = baseDelayStart + w * waveInterval;
      // Alternate dual and triple competing waves
      const blockedCount = w % 2 === 0 ? 2 : 3;
      const lanes = selectWaveLanes(w, laneCount, blockedCount, rng);

      for (let i = 0; i < lanes.length; i += 1) {
        const laneIndex = lanes[i];
        const typeIdx = Math.floor(rng() * ALL_HAZARD_TYPES.length);
        const type = ALL_HAZARD_TYPES[(typeIdx + i) % ALL_HAZARD_TYPES.length];

        // Stagger horizontal positions and warning durations so players must prioritize
        const xJitter = (i - (lanes.length - 1) / 2) * 0.035 + (rng() - 0.5) * 0.015;
        const x = Math.round(start + len * Math.max(0.18, Math.min(0.93, waveFrac + xJitter)));

        const baseWarning = startWarning - w * warningDecay - i * 0.04;
        const warningDuration = Math.max(MIN_FAIR_WARNING, Number(baseWarning.toFixed(2)));
        const triggerDelay = Number((baseDelay + i * 0.09).toFixed(2));

        specs.push({
          id: `${prefix}_w${w + 1}_l${laneIndex}_${i}`,
          type,
          laneIndex,
          x,
          triggerDelay,
          warningDuration,
          activeDuration: 7.5,
          hiddenDuringWarning: true,
          metadata: { wave: w + 1, pattern: ['upper', 'lower', 'pincer', 'split'][w % 4] },
        });
      }
    }

    return specs;
  }

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.MIN_FAIR_WARNING = MIN_FAIR_WARNING;
  namespace.selectWaveLanes = selectWaveLanes;
  namespace.generateCompetingWaves = generateCompetingWaves;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      MIN_FAIR_WARNING,
      selectWaveLanes,
      generateCompetingWaves,
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
