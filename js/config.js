/**
 * G0560 Obstacle Prediction — Shared Configuration & Constants
 * Phase 02: Adds racing arena layout & arcade motorsport palette tokens.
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
    ARENA: Object.freeze({
      TRACK_X: 60,
      TRACK_WIDTH: 1160,
      ROAD_TOP: 150,
      ROAD_HEIGHT: 420,
      LANE_COUNT: 4,
      KERB_HEIGHT: 18,
      KERB_SEGMENT_WIDTH: 40,
      BARRIER_HEIGHT: 12,
      START_LINE_X: 210,
      START_ZONE_WIDTH: 100,
      FINISH_LINE_X: 1094,
      FINISH_ZONE_WIDTH: 114,
    }),
    PLAYER: Object.freeze({
      LENGTH: 72,
      WIDTH: 38,
      START_LANE: 1,
      MAX_SPEED: 440,
      MAX_REVERSE_SPEED: 120,
      ACCELERATION: 520,
      BRAKE_DECEL: 760,
      REVERSE_ACCEL: 280,
      DRAG: 260,
      MAX_STEER_SPEED: 290,
      STEER_ACCEL: 1800,
      STEER_DAMPING: 15,
      MIN_STEER_FACTOR: 0.72,
      MAX_STEER_ANGLE: 0.24,
      MAX_WHEEL_ANGLE: 0.42,
      BOUNDARY_PADDING_X: 6,
      BOUNDARY_PADDING_Y: 8,
    }),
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
      // Arcade racing arena palette
      turfBase: '#1b4f35',
      turfLight: '#226141',
      turfShadow: '#123825',
      apron: '#243040',
      apronLine: 'rgba(226, 232, 240, 0.16)',
      asphaltBase: '#27303d',
      asphaltDark: '#1e2631',
      asphaltHighlight: '#303b4b',
      laneLineOuter: '#f8fafc',
      laneLineDashed: 'rgba(226, 232, 240, 0.72)',
      laneLineCenter: '#fbbf24',
      kerbRed: '#e11d48',
      kerbWhite: '#f1f5f9',
      barrierBase: '#cbd5e1',
      barrierShadow: '#0f172a',
      startAccent: '#38bdf8',
      finishAccent: '#34d399',
      cautionAccent: '#fb7185',
      grandstandRoof: '#1e293b',
      grandstandTrim: '#38bdf8',
    }),
  });

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.GameState = GameState;
  namespace.CONFIG = CONFIG;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { GameState, CONFIG };
  }
})(typeof window !== 'undefined' ? window : globalThis);
