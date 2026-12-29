/**
 * G0560 Obstacle Prediction — Shared Configuration & Constants
 * Phase 01: Project setup, canvas dimensions, theme tokens, and game states.
 */
(function (root) {
  'use strict';

  const GameState = Object.freeze({
    MENU: 'menu',
    PLAYING: 'playing',
    PAUSED: 'paused',
    WIN: 'win',
    LOSE: 'lose',
  });

  const CONFIG = Object.freeze({
    TITLE: 'Obstacle Prediction',
    CODE: 'G0560',
    VIRTUAL_WIDTH: 1280,
    VIRTUAL_HEIGHT: 720,
    ASPECT_RATIO: 16 / 9,
    MAX_DELTA_SECONDS: 0.05,
    MAX_DPR: 2,
    GRID_STEP: 64,
    COLORS: Object.freeze({
      backgroundTop: '#0b1628',
      backgroundBottom: '#060c18',
      gridMinor: 'rgba(56, 189, 248, 0.06)',
      gridMajor: 'rgba(56, 189, 248, 0.14)',
      accent: '#38bdf8',
      accentSoft: 'rgba(56, 189, 248, 0.18)',
      paused: '#fbbf24',
      win: '#34d399',
      lose: '#fb7185',
      textPrimary: '#e6f0ff',
      textMuted: '#8ea4c2',
    }),
  });

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.GameState = GameState;
  namespace.CONFIG = CONFIG;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { GameState, CONFIG };
  }
})(typeof window !== 'undefined' ? window : globalThis);
