/**
 * G0560 Obstacle Prediction — Application Bootstrap
 * Wires together configuration, modular state management, input, renderer,
 * delta-time loop, and minimal UI state controls.
 */
(function (root) {
  'use strict';

  const {
    CONFIG,
    GameState,
    StateManager,
    InputManager,
    Renderer,
    GameLoop,
    PlayerVehicle,
    ObstacleManager,
    ObstacleRenderer,
    WarningSystem,
    WarningRenderer,
  } = root.G0560;

  function initApp() {
    const container = document.getElementById('game-container');
    const canvas = document.getElementById('game-canvas');
    const statusBadge = document.getElementById('status-badge');
    const hudSpeed = document.getElementById('hud-speed');
    const hudWarnings = document.getElementById('hud-warnings');
    const hudWarningsChip = document.getElementById('hud-warnings-chip');
    const hudActive = document.getElementById('hud-active');
    const hudActiveChip = document.getElementById('hud-active-chip');
    const telFps = document.getElementById('tel-fps');
    const telDt = document.getElementById('tel-dt');
    const telSize = document.getElementById('tel-size');

    if (!container || !canvas) {
      throw new Error('Missing required game container or canvas element.');
    }

    const overlays = new Map();
    document.querySelectorAll('[data-overlay]').forEach((el) => {
      overlays.set(el.getAttribute('data-overlay'), el);
    });

    const renderer = new Renderer(canvas, container);
    const input = new InputManager(window);
    const stateManager = new StateManager({ initialState: GameState.MENU });
    const player = new PlayerVehicle(renderer.arena);
    const obstacleManager = new ObstacleManager({ arena: renderer.arena });
    const obstacleRenderer = new ObstacleRenderer();
    const warningSystem = new WarningSystem(obstacleManager, { arena: renderer.arena });
    const warningRenderer = new WarningRenderer();
    obstacleManager.loadDefaultArenaLayout();

    let playingTimeSnapshot = 0;
    let lastTelemetryUpdate = 0;

    function updateSpeedHUD() {
      if (!hudSpeed) return;
      const kmh = Math.round(Math.abs(player.getSpeed()) * 0.45);
      hudSpeed.textContent = player.getSpeed() < -1 ? `-${kmh} km/h` : `${kmh} km/h`;
    }

    function updateWarningsHUD() {
      if (hudWarnings && hudWarningsChip) {
        const indicators = warningSystem.getIndicators();
        hudWarnings.textContent = String(indicators.length);
        if (indicators.length === 0) {
          hudWarningsChip.setAttribute('data-alert', 'false');
        } else if (indicators.some((ind) => ind.urgency === 'high')) {
          hudWarningsChip.setAttribute('data-alert', 'high');
        } else {
          hudWarningsChip.setAttribute('data-alert', 'true');
        }
      }
      if (hudActive && hudActiveChip) {
        const activeCount = obstacleManager.getCounts().active;
        hudActive.textContent = String(activeCount);
        hudActiveChip.setAttribute('data-active', activeCount > 0 ? 'true' : 'false');
      }
    }

    function syncUI(activeState) {
      if (statusBadge) {
        statusBadge.textContent = activeState.toUpperCase();
        statusBadge.setAttribute('data-state', activeState);
      }
      for (const [name, el] of overlays.entries()) {
        el.classList.toggle('is-active', name === activeState);
      }
    }

    // Register modular states backed by the racing arena, hidden obstacles, and player vehicle
    stateManager
      .register(GameState.MENU, {
        onEnter() {
          player.reset();
          obstacleManager.reset();
          warningSystem.reset();
          updateSpeedHUD();
          updateWarningsHUD();
        },
        update(dt) {
          player.animTime += dt;
        },
        render(ctx) {
          renderer.drawArena(ctx, stateManager.getStateTime(GameState.MENU), {
            mode: GameState.MENU,
            animate: true,
          });
          obstacleRenderer.render(ctx, obstacleManager.getVisible(), {
            elapsedTime: stateManager.getStateTime(GameState.MENU),
            animate: true,
          });
          player.render(ctx, { animate: true });
        },
      })
      .register(GameState.PLAYING, {
        onEnter({ from, payload }) {
          if (from !== GameState.PAUSED || (payload && payload.restart)) {
            playingTimeSnapshot = 0;
            player.reset();
            obstacleManager.reset();
            warningSystem.reset();
            updateSpeedHUD();
            updateWarningsHUD();
          }
        },
        update(dt) {
          playingTimeSnapshot += dt;
          obstacleManager.update(dt);
          warningSystem.update(dt);
          player.update(dt, input.getAxis());
          updateSpeedHUD();
          updateWarningsHUD();
        },
        render(ctx) {
          renderer.drawArena(ctx, playingTimeSnapshot, {
            mode: GameState.PLAYING,
            animate: true,
          });
          warningRenderer.render(ctx, warningSystem, renderer.arena, { animate: true });
          obstacleRenderer.render(ctx, obstacleManager.getVisible(), {
            elapsedTime: playingTimeSnapshot,
            animate: true,
          });
          player.render(ctx, { animate: true });
        },
      })
      .register(GameState.PAUSED, {
        render(ctx) {
          renderer.drawArena(ctx, playingTimeSnapshot, {
            mode: GameState.PAUSED,
            animate: false,
          });
          warningRenderer.render(ctx, warningSystem, renderer.arena, { animate: false });
          obstacleRenderer.render(ctx, obstacleManager.getVisible(), {
            elapsedTime: playingTimeSnapshot,
            animate: false,
          });
          player.render(ctx, { animate: false });
        },
      })
      .register(GameState.WIN, {
        render(ctx) {
          renderer.drawArena(ctx, stateManager.getStateTime(GameState.WIN), {
            mode: GameState.WIN,
            animate: true,
          });
          warningRenderer.render(ctx, warningSystem, renderer.arena, { animate: false });
          obstacleRenderer.render(ctx, obstacleManager.getVisible(), {
            elapsedTime: playingTimeSnapshot,
            animate: false,
          });
          player.render(ctx, { animate: false });
        },
      })
      .register(GameState.LOSE, {
        render(ctx) {
          renderer.drawArena(ctx, stateManager.getStateTime(GameState.LOSE), {
            mode: GameState.LOSE,
            animate: true,
          });
          warningRenderer.render(ctx, warningSystem, renderer.arena, { animate: false });
          obstacleRenderer.render(ctx, obstacleManager.getVisible(), {
            elapsedTime: playingTimeSnapshot,
            animate: false,
          });
          player.render(ctx, { animate: false });
        },
      });

    stateManager.subscribe(({ to }) => {
      syncUI(to);
    });

    // Helper for UI button bindings
    function bindClick(id, handler) {
      const btn = document.getElementById(id);
      if (btn) {
        btn.addEventListener('click', () => {
          handler();
          container.focus({ preventScroll: true });
        });
      }
    }

    bindClick('btn-start', () => stateManager.changeState(GameState.PLAYING, { restart: true }));
    bindClick('btn-pause', () => stateManager.changeState(GameState.PAUSED));
    bindClick('btn-trigger-win', () => stateManager.changeState(GameState.WIN));
    bindClick('btn-trigger-lose', () => stateManager.changeState(GameState.LOSE));
    bindClick('btn-resume', () => stateManager.changeState(GameState.PLAYING, { resume: true }));
    bindClick('btn-pause-restart', () =>
      stateManager.changeState(GameState.PLAYING, { restart: true })
    );
    bindClick('btn-pause-menu', () => stateManager.changeState(GameState.MENU));
    bindClick('btn-win-replay', () =>
      stateManager.changeState(GameState.PLAYING, { restart: true })
    );
    bindClick('btn-win-menu', () => stateManager.changeState(GameState.MENU));
    bindClick('btn-lose-retry', () =>
      stateManager.changeState(GameState.PLAYING, { restart: true })
    );
    bindClick('btn-lose-menu', () => stateManager.changeState(GameState.MENU));

    // Keyboard shortcuts wired purely to state transitions
    input.onKeyPress((code) => {
      const current = stateManager.getState();

      if (current === GameState.MENU) {
        if (code === 'Enter' || code === 'Space') {
          stateManager.changeState(GameState.PLAYING, { restart: true });
        }
        return;
      }

      if (current === GameState.PLAYING) {
        if (code === 'KeyP' || code === 'Escape') {
          stateManager.changeState(GameState.PAUSED);
        }
        return;
      }

      if (current === GameState.PAUSED) {
        if (code === 'KeyP' || code === 'Escape') {
          stateManager.changeState(GameState.PLAYING, { resume: true });
        } else if (code === 'KeyR') {
          stateManager.changeState(GameState.PLAYING, { restart: true });
        } else if (code === 'KeyM') {
          stateManager.changeState(GameState.MENU);
        }
        return;
      }

      if (current === GameState.WIN || current === GameState.LOSE) {
        if (code === 'Enter' || code === 'KeyR') {
          stateManager.changeState(GameState.PLAYING, { restart: true });
        } else if (code === 'Escape' || code === 'KeyM') {
          stateManager.changeState(GameState.MENU);
        }
      }
    });

    // Resize telemetry
    renderer.onResize(({ cssWidth, cssHeight }) => {
      if (telSize) {
        telSize.textContent = `${cssWidth}×${cssHeight}`;
      }
    });

    const loop = new GameLoop({
      maxDeltaSeconds: CONFIG.MAX_DELTA_SECONDS,
      onUpdate(dt, metrics) {
        stateManager.update(dt, { input, metrics });

        if (metrics.elapsed - lastTelemetryUpdate >= 0.12 || lastTelemetryUpdate === 0) {
          lastTelemetryUpdate = metrics.elapsed;
          if (telFps) {
            telFps.textContent = metrics.fps > 0 ? String(metrics.fps) : '--';
          }
          if (telDt) {
            telDt.textContent = `${(dt * 1000).toFixed(1)} ms`;
          }
        }
      },
      onRender(metrics) {
        const ctx = renderer.beginFrame();
        stateManager.render(ctx, { renderer, metrics });
      },
    });

    // Attach subsystems and start loop
    renderer.attach();
    input.attach();
    stateManager.init();
    loop.start();

    // Expose read-only runtime handle for debugging / automated verification
    root.G0560.app = {
      stateManager,
      renderer,
      arena: renderer.arena,
      player,
      obstacleManager,
      obstacleRenderer,
      warningSystem,
      warningRenderer,
      input,
      loop,
      getState: () => stateManager.getState(),
      getPlayingTime: () => playingTimeSnapshot,
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp, { once: true });
  } else {
    initApp();
  }
})(window);
