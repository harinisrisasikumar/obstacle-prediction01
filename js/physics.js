/**
 * G0560 Obstacle Prediction — Arcade Racing Physics Module
 * Computes delta-time-independent acceleration, braking, rolling friction,
 * aerodynamic drag, speed-dependent steering, and rotated arena clamping.
 */
(function (root) {
  'use strict';

  /**
   * Compute the speed-dependent steering multiplier curve:
   * - Gentle but responsive at standstill / crawl (MIN_STEER_FACTOR)
   * - Peak lateral grip at mid-to-high racing speed (PEAK_STEER_RATIO -> 1.0)
   * - Slightly heavier, more stable feel at top speed (HIGH_SPEED_STEER_FACTOR)
   * - Subtle turn-in bonus while braking into a corner (TRAIL_BRAKE_BONUS)
   *
   * @param {number} speedRatio Normalized speed |vx| / MAX_SPEED (0..1).
   * @param {boolean} isBrakingForward True when actively braking while moving forward.
   * @param {object} cfg Player physics configuration.
   * @returns {number}
   */
  function computeTurnFactor(speedRatio, isBrakingForward, cfg) {
    const r = Math.max(0, Math.min(1, speedRatio));
    const minFactor = cfg.MIN_STEER_FACTOR;
    const peakRatio = Math.max(0.1, Math.min(0.95, cfg.PEAK_STEER_RATIO));
    const highFactor = cfg.HIGH_SPEED_STEER_FACTOR;

    let factor;
    if (r <= peakRatio) {
      // Smooth ease-out curve from minFactor up to 1.0
      const t = r / peakRatio;
      const eased = 1 - Math.pow(1 - t, 2);
      factor = minFactor + (1 - minFactor) * eased;
    } else {
      // Subtle high-speed stability taper from 1.0 down to highFactor
      const t = (r - peakRatio) / (1 - peakRatio);
      factor = 1 - (1 - highFactor) * t * t;
    }

    if (isBrakingForward) {
      factor = Math.min(1.08, factor + (cfg.TRAIL_BRAKE_BONUS || 0));
    }
    return factor;
  }

  /**
   * Compute axis-aligned half-extents of a rectangle rotated by `angle`.
   * @param {number} halfLength
   * @param {number} halfWidth
   * @param {number} angle Radians
   * @returns {{halfX: number, halfY: number}}
   */
  function computeRotatedHalfExtents(halfLength, halfWidth, angle) {
    const cos = Math.abs(Math.cos(angle));
    const sin = Math.abs(Math.sin(angle));
    return {
      halfX: halfLength * cos + halfWidth * sin,
      halfY: halfLength * sin + halfWidth * cos,
    };
  }

  /**
   * Advance vehicle kinematics by `dt` seconds using trapezoidal velocity integration
   * so stopping distance and steering arcs stay consistent across frame rates.
   *
   * @param {object} state Mutable vehicle state {x, y, vx, vy, angle, wheelAngle, throttle, wheelPhase}
   * @param {{x: number, y: number}} controls Normalized inputs (-1..1)
   * @param {number} dt Delta time in seconds
   * @param {object} cfg Physics parameters
   * @param {object} arenaBounds Arena.getBounds() result
   * @param {{halfLength: number, halfWidth: number}} dims Vehicle half-dimensions
   * @returns {{hitBoundary: object, speedRatio: number, turnFactor: number, isAccelerating: boolean, isBraking: boolean, isSliding: boolean, accelX: number}}
   */
  function stepVehiclePhysics(state, controls, dt, cfg, arenaBounds, dims) {
    const safeDt = Math.max(0, dt || 0);
    const moveX = Math.max(-1, Math.min(1, controls.x || 0));
    const moveY = Math.max(-1, Math.min(1, controls.y || 0));

    if (safeDt === 0) {
      const speedRatio = Math.min(1, Math.abs(state.vx) / cfg.MAX_SPEED);
      return {
        hitBoundary: { left: false, right: false, top: false, bottom: false },
        speedRatio,
        turnFactor: computeTurnFactor(speedRatio, false, cfg),
        isAccelerating: moveX > 0,
        isBraking: moveX < 0,
        isSliding: false,
        accelX: 0,
      };
    }

    const prevVx = state.vx;
    const prevVy = state.vy;
    const isAccelerating = moveX > 0;
    const isBraking = moveX < 0;
    const isBrakingForward = isBraking && prevVx > 5;

    // --- Longitudinal forces (engine, brakes, reverse, rolling friction, aero drag) ---
    let accelX = 0;

    if (isAccelerating) {
      // Smooth torque taper slightly near top speed for authentic arcade acceleration
      const forwardRatio = Math.max(0, prevVx) / cfg.MAX_SPEED;
      const torqueScale = 1 - 0.18 * Math.min(1, forwardRatio);
      accelX += cfg.ACCELERATION * moveX * torqueScale;
      state.throttle = Math.min(1, state.throttle + safeDt * 6.5);
    } else if (isBraking) {
      state.throttle = Math.max(0, state.throttle - safeDt * 9);
      if (prevVx > 0) {
        accelX -= cfg.BRAKE_DECEL;
      } else {
        accelX -= cfg.REVERSE_ACCEL;
      }
    } else {
      state.throttle = Math.max(0, state.throttle - safeDt * 5);
    }

    // Rolling friction always opposes current longitudinal motion
    const rolling = cfg.ROLLING_FRICTION;
    const aero = cfg.AERO_DRAG * prevVx * Math.abs(prevVx);
    const cornerScrub =
      Math.abs(moveY) * cfg.CORNER_DRAG * Math.abs(prevVx);

    if (prevVx > 0) {
      accelX -= (isAccelerating ? rolling * 0.25 : rolling) + aero + cornerScrub;
    } else if (prevVx < 0) {
      accelX += (isBraking ? rolling * 0.2 : rolling) - aero + cornerScrub;
    }

    let nextVx = prevVx + accelX * safeDt;

    // Prevent friction/braking from overshooting past zero when coasting or releasing reverse
    if (!isAccelerating && !isBraking) {
      if ((prevVx > 0 && nextVx < 0) || (prevVx < 0 && nextVx > 0)) {
        nextVx = 0;
      }
    } else if (isBrakingForward && nextVx < 0) {
      // Stop cleanly at zero on the exact brake frame before reversing
      nextVx = 0;
    }

    nextVx = Math.max(-cfg.MAX_REVERSE_SPEED, Math.min(cfg.MAX_SPEED, nextVx));
    state.vx = nextVx;

    // --- Speed-dependent lateral steering & damping ---
    const speedRatio = Math.min(1, Math.abs(nextVx) / cfg.MAX_SPEED);
    const turnFactor = computeTurnFactor(speedRatio, isBrakingForward, cfg);
    const maxLateralSpeed = cfg.MAX_STEER_SPEED * turnFactor;
    const effectiveSteerAccel = cfg.STEER_ACCEL * (0.65 + 0.35 * turnFactor);

    let nextVy = prevVy;
    if (moveY !== 0) {
      nextVy += moveY * effectiveSteerAccel * safeDt;
      nextVy = Math.max(-maxLateralSpeed, Math.min(maxLateralSpeed, nextVy));
    } else {
      const damping = Math.exp(-cfg.STEER_DAMPING * safeDt);
      nextVy *= damping;
      if (Math.abs(nextVy) < 1) {
        nextVy = 0;
      }
    }
    state.vy = nextVy;

    // --- Trapezoidal delta-time position integration (frame-rate consistent) ---
    const avgVx = 0.5 * (prevVx + nextVx);
    const avgVy = 0.5 * (prevVy + nextVy);
    state.x += avgVx * safeDt;
    state.y += avgVy * safeDt;

    // --- Smooth chassis heading angle & front wheel steering angle ---
    const targetAngle = (nextVy / cfg.MAX_STEER_SPEED) * cfg.MAX_STEER_ANGLE;
    const targetWheelAngle = moveY * cfg.MAX_WHEEL_ANGLE;
    const angleBlend = 1 - Math.exp(-14 * safeDt);
    state.angle += (targetAngle - state.angle) * angleBlend;
    state.wheelAngle += (targetWheelAngle - state.wheelAngle) * angleBlend;

    // --- Arena boundary restriction using rotated bounding extents ---
    const extents = computeRotatedHalfExtents(dims.halfLength, dims.halfWidth, state.angle);
    const minX = arenaBounds.roadLeft + extents.halfX + cfg.BOUNDARY_PADDING_X;
    const maxX = arenaBounds.roadRight - extents.halfX - cfg.BOUNDARY_PADDING_X;
    const minY = arenaBounds.roadTop + extents.halfY + cfg.BOUNDARY_PADDING_Y;
    const maxY = arenaBounds.roadBottom - extents.halfY - cfg.BOUNDARY_PADDING_Y;

    const hitBoundary = { left: false, right: false, top: false, bottom: false };

    if (state.x < minX) {
      state.x = minX;
      if (state.vx < 0) state.vx = 0;
      hitBoundary.left = true;
    } else if (state.x > maxX) {
      state.x = maxX;
      if (state.vx > 0) state.vx = 0;
      hitBoundary.right = true;
    }

    if (state.y < minY) {
      state.y = minY;
      if (state.vy < 0) state.vy = 0;
      // Gently align chassis parallel to top barrier while scraping
      state.angle *= Math.exp(-18 * safeDt);
      hitBoundary.top = true;
    } else if (state.y > maxY) {
      state.y = maxY;
      if (state.vy > 0) state.vy = 0;
      state.angle *= Math.exp(-18 * safeDt);
      hitBoundary.bottom = true;
    }

    // Advance tire rotation phase based on actual longitudinal distance traveled
    state.wheelPhase = (state.wheelPhase + avgVx * safeDt * 0.14) % (Math.PI * 2);

    const isSliding =
      (isBrakingForward && speedRatio >= cfg.SKID_MIN_SPEED_RATIO) ||
      (Math.abs(moveY) > 0 && speedRatio >= 0.72);

    return {
      hitBoundary,
      speedRatio,
      turnFactor,
      isAccelerating,
      isBraking,
      isSliding,
      accelX,
    };
  }

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.RacingPhysics = Object.freeze({
    computeTurnFactor,
    computeRotatedHalfExtents,
    stepVehiclePhysics,
  });

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      computeTurnFactor,
      computeRotatedHalfExtents,
      stepVehiclePhysics,
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
