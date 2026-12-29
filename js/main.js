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
    CollisionSystem,
    HudSystem,
    TutorialLevel,
    getLevelOneSpecs,
    LevelManager,
    evaluateCompletion,
    AudioManager,
    VisualEffects,
    TrafficManager,
  } = root.G0560;

  function initApp() {
    const container = document.getElementById('game-container');
    const canvas = document.getElementById('game-canvas');
    const statusBadge = document.getElementById('status-badge');
    const phasePill = document.getElementById('phase-pill');
    const hudSpeed = document.getElementById('hud-speed');
    const hudScore = document.getElementById('hud-score');
    const hudScoreChip = document.getElementById('hud-score-chip');
    const hudTimer = document.getElementById('hud-timer');
    const hudTimerChip = document.getElementById('hud-timer-chip');
    const hudWarnings = document.getElementById('hud-warnings');
    const hudWarningsChip = document.getElementById('hud-warnings-chip');
    const hudActive = document.getElementById('hud-active');
    const hudActiveChip = document.getElementById('hud-active-chip');
    const hudLives = document.getElementById('hud-lives');
    const hudLivesChip = document.getElementById('hud-lives-chip');
    const hudProgressFill = document.getElementById('hud-progress-fill');
    const hudProgressText = document.getElementById('hud-progress-text');
    const hudTutorial = document.getElementById('hud-tutorial');
    const hudTutorialBadge = document.getElementById('hud-tutorial-badge');
    const hudTutorialText = document.getElementById('hud-tutorial-text');
    const winEyebrow = document.getElementById('win-eyebrow');
    const winTitle = document.getElementById('win-title');
    const winSummary = document.getElementById('win-summary');
    const winScore = document.getElementById('win-score');
    const winTime = document.getElementById('win-time');
    const winDodged = document.getElementById('win-dodged');
    const btnWinNext = document.getElementById('btn-win-next');
    const loseEyebrow = document.getElementById('lose-eyebrow');
    const loseTitle = document.getElementById('lose-title');
    const loseSummary = document.getElementById('lose-summary');
    const loseScore = document.getElementById('lose-score');
    const loseTime = document.getElementById('lose-time');
    const loseDodged = document.getElementById('lose-dodged');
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
    const collisionSystem = new CollisionSystem({
      maxLives: CONFIG.COLLISION.MAX_LIVES,
      invulnerabilityDuration: CONFIG.COLLISION.INVULNERABILITY_DURATION,
      hitboxInset: CONFIG.COLLISION.HITBOX_INSET,
    });
    const hudSystem = new HudSystem({
      roundDuration: CONFIG.GAME.ROUND_DURATION,
      dodgePoints: CONFIG.GAME.DODGE_POINTS,
      streakBonus: CONFIG.GAME.STREAK_BONUS,
    });
    const tutorial = new TutorialLevel();
    const levelManager = new LevelManager();
    const audio = new AudioManager({ volume: 0.6 });
    const effects = new VisualEffects();
    const traffic = new TrafficManager(renderer.arena, { count: 4, baseSpeed: 140 });

    // Unlock Web Audio strictly after user interaction
    const unlockAudio = () => {
      audio.unlock();
      if (stateManager.getState() === GameState.PLAYING) {
        audio.startMusic();
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });

    obstacleManager.subscribe((event) => {
      if (event && event.event === 'stateChange' && event.to === 'active') {
        audio.playObstacleActivate();
      }
    });

    const btnMute = document.getElementById('btn-mute');
    const btnMenuSound = document.getElementById('btn-menu-sound');
    const volumeSlider = document.getElementById('volume-slider');

    function syncMuteButtons(muted) {
      if (btnMute) {
        btnMute.textContent = muted ? 'Muted' : 'SFX On';
        btnMute.setAttribute('aria-pressed', String(muted));
      }
      if (btnMenuSound) {
        btnMenuSound.textContent = muted ? 'Sound: Off' : 'Sound: On';
      }
    }

    if (btnMute) {
      btnMute.addEventListener('click', () => {
        audio.unlock();
        syncMuteButtons(audio.toggleMute());
      });
    }
    if (btnMenuSound) {
      btnMenuSound.addEventListener('click', () => {
        audio.unlock();
        syncMuteButtons(audio.toggleMute());
      });
    }
    if (volumeSlider) {
      volumeSlider.addEventListener('input', () => {
        audio.unlock();
        audio.setVolume(Number(volumeSlider.value) / 100);
      });
    }

    // Menu panels & level selection
    const menuHome = document.getElementById('menu-home');
    const menuInstructions = document.getElementById('menu-instructions');
    const menuCredits = document.getElementById('menu-credits');
    const btnSelectL1 = document.getElementById('btn-select-l1');
    const btnSelectL2 = document.getElementById('btn-select-l2');

    function showMenuPanel(panel) {
      if (menuHome) menuHome.hidden = panel !== 'home';
      if (menuInstructions) menuInstructions.hidden = panel !== 'instructions';
      if (menuCredits) menuCredits.hidden = panel !== 'credits';
    }

    function selectMenuLevel(levelNumber) {
      levelManager.setLevel(levelNumber);
      if (btnSelectL1) btnSelectL1.classList.toggle('is-selected', levelNumber === 1);
      if (btnSelectL2) btnSelectL2.classList.toggle('is-selected', levelNumber === 2);
      loadCurrentLevel();
    }

    if (btnSelectL1) btnSelectL1.addEventListener('click', () => selectMenuLevel(1));
    if (btnSelectL2) btnSelectL2.addEventListener('click', () => selectMenuLevel(2));

    function loadCurrentLevel() {
      const level = levelManager.getCurrent();
      const bal = level.balance || {};
      renderer.arena.setTheme(level.theme || 'classic');
      if (typeof bal.maxSpeed === 'number') {
        player.cfg.MAX_SPEED = bal.maxSpeed;
      }
      if (typeof bal.invulnerabilityDuration === 'number') {
        collisionSystem.invulnerabilityDuration = bal.invulnerabilityDuration;
      }
      if (typeof bal.hitSpeedRetention === 'number') {
        collisionSystem.hitSpeedRetention = bal.hitSpeedRetention;
      }
      if (typeof bal.oilSpeedRetention === 'number') {
        collisionSystem.oilSpeedRetention = bal.oilSpeedRetention;
      }
      hudSystem.roundDuration = level.roundDuration;
      obstacleManager.loadPreset(level.buildSpecs(renderer.arena));
      traffic.configure({
        count: level.id === 2 ? 5 : 4,
        baseSpeed: level.id === 2 ? 175 : 135,
      });
      hudSystem.reset(obstacleManager.getCounts().total);
      if (phasePill) {
        phasePill.textContent = `Level ${level.id} · ${level.name}`;
      }
      if (hudTutorial) {
        hudTutorial.style.display = level.showTutorial ? 'inline-flex' : 'none';
      }
    }

    loadCurrentLevel();

    function populateWinOverlay() {
      const level = levelManager.getCurrent();
      const total = obstacleManager.getCounts().total;
      if (winEyebrow) {
        winEyebrow.textContent = `LEVEL ${level.id} · COMPLETE`;
      }
      if (winTitle) {
        winTitle.textContent = levelManager.hasNext() ? 'Victory!' : 'All Levels Complete!';
      }
      if (winSummary) {
        winSummary.textContent = levelManager.hasNext()
          ? `Level ${level.id} (${level.name}) cleared. Ready for the next run!`
          : `You conquered all available levels without reloading.`;
      }
      if (winScore) winScore.textContent = String(hudSystem.score);
      if (winTime) winTime.textContent = `${playingTimeSnapshot.toFixed(1)}s`;
      if (winDodged) winDodged.textContent = `${hudSystem.dodgedCount}/${total}`;
      if (btnWinNext) {
        btnWinNext.style.display = levelManager.hasNext() ? 'inline-block' : 'none';
      }
    }

    function populateLoseOverlay(reason) {
      const level = levelManager.getCurrent();
      const total = obstacleManager.getCounts().total;
      if (loseEyebrow) {
        loseEyebrow.textContent = `LEVEL ${level.id} · FAILED`;
      }
      if (loseTitle) {
        loseTitle.textContent = reason === 'time' ? "Time's Up!" : 'Game Over';
      }
      if (loseSummary) {
        loseSummary.textContent =
          reason === 'time'
            ? 'You ran out of time before reaching the finish line.'
            : 'Out of lives! Watch the flashing warnings and try again.';
      }
      if (loseScore) loseScore.textContent = String(hudSystem.score);
      if (loseTime) loseTime.textContent = `${playingTimeSnapshot.toFixed(1)}s`;
      if (loseDodged) loseDodged.textContent = `${hudSystem.dodgedCount}/${total}`;
    }

    function updateTutorialHUD() {
      if (!hudTutorialBadge || !hudTutorialText) return;
      const step = tutorial.getCurrentStep();
      hudTutorialBadge.textContent = step.badge;
      hudTutorialText.textContent = step.text;
    }

    let playingTimeSnapshot = 0;
    let lastTelemetryUpdate = 0;

    function updateSpeedHUD() {
      if (!hudSpeed) return;
      const kmh = Math.round(Math.abs(player.getSpeed()) * 0.45);
      hudSpeed.textContent = player.getSpeed() < -1 ? `-${kmh} km/h` : `${kmh} km/h`;
    }

    function updateScoreTimerHUD() {
      if (hudScore && hudScoreChip) {
        hudScore.textContent = String(hudSystem.score);
        hudScoreChip.setAttribute('data-pulse', hudSystem.scorePulse > 0.2 ? 'true' : 'false');
      }
      if (hudTimer && hudTimerChip) {
        hudTimer.textContent = hudSystem.getFormattedTime();
        hudTimerChip.setAttribute(
          'data-low',
          hudSystem.remainingTime <= CONFIG.GAME.TIME_WARNING_THRESHOLD ? 'true' : 'false'
        );
      }
      if (hudProgressFill && hudProgressText) {
        const total = obstacleManager.getCounts().total;
        const pct = Math.round(hudSystem.getPredictionProgress() * 100);
        hudProgressFill.style.width = `${pct}%`;
        hudProgressText.textContent = `${hudSystem.dodgedCount}/${total}`;
      }
    }

    function updateLivesHUD() {
      if (!hudLives || !hudLivesChip) return;
      hudLives.textContent = `${collisionSystem.lives} / ${collisionSystem.maxLives}`;
      hudLivesChip.setAttribute('data-low', collisionSystem.lives <= 1 ? 'true' : 'false');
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
          audio.stopMusic();
          player.reset();
          loadCurrentLevel();
          warningSystem.reset();
          collisionSystem.reset();
          tutorial.reset();
          effects.reset();
          updateSpeedHUD();
          updateWarningsHUD();
          updateLivesHUD();
          updateScoreTimerHUD();
          updateTutorialHUD();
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
          audio.unlock();
          audio.startMusic();
          if (from !== GameState.PAUSED || (payload && payload.restart)) {
            effects.reset();
            effects.triggerTransition(0.55);
            playingTimeSnapshot = 0;
            player.reset();
            loadCurrentLevel();
            warningSystem.reset();
            collisionSystem.reset();
            tutorial.reset();
            updateSpeedHUD();
            updateWarningsHUD();
            updateLivesHUD();
            updateScoreTimerHUD();
            updateTutorialHUD();
          }
        },
        update(dt) {
          playingTimeSnapshot += dt;
          obstacleManager.update(dt);
          warningSystem.update(dt);
          collisionSystem.update(dt);
          hudSystem.update(dt);
          const axis = input.getAxis();
          player.update(dt, axis);
          const cruiseSpeed = Math.max(220, Math.abs(player.getSpeed()) + 160);
          renderer.arena.advanceScroll(cruiseSpeed * dt);
          traffic.update(dt, cruiseSpeed);
          audio.updateEngine(Math.max(0.25, player.getSpeedRatio()), axis.x > 0, true);
          if (player.isBraking && player.getSpeed() > 60) {
            audio.playBrake();
          }
          const activeWarnings = warningSystem.getIndicators();
          if (activeWarnings.length > 0) {
            const topUrgency = activeWarnings.some((w) => w.urgency === 'high')
              ? 'high'
              : activeWarnings.some((w) => w.urgency === 'medium')
                ? 'medium'
                : 'low';
            audio.playWarning(topUrgency);
          }
          const allObstacles = obstacleManager.getAll();
          const collidables = obstacleManager.getCollidable().concat(traffic.getCollidable());
          const hit = collisionSystem.check(player, collidables);
          if (hit) {
            audio.playCollision();
            hudSystem.recordHit(hit.obstacleId);
            updateLivesHUD();
            if (hit.defeated) {
              populateLoseOverlay('lives');
              updateScoreTimerHUD();
              stateManager.changeState(GameState.LOSE);
              return;
            }
          }
          const dodgeEvents = hudSystem.checkAvoidance(player, allObstacles);
          if (dodgeEvents.length > 0) {
            effects.triggerDodgeBurst(player.x, player.y);
          }
          const dangerTarget =
            collisionSystem.lives <= 1
              ? 0.9
              : activeWarnings.some((w) => w.urgency === 'high')
                ? 0.5
                : 0;
          effects.update(dt, { player, arena: renderer.arena, dangerTarget });
          tutorial.update(dt, {
            playerMoved: axis.x !== 0 || axis.y !== 0,
            warningCount: warningSystem.getIndicators().length,
            dodgedCount: hudSystem.dodgedCount,
          });
          if (
            evaluateCompletion({
              lives: collisionSystem.lives,
              timeRemaining: hudSystem.remainingTime,
              inFinishZone: renderer.arena.isInFinishZone(player.x),
              dodgedCount: hudSystem.dodgedCount,
              minDodged: levelManager.getCurrent().minDodgedToComplete,
            })
          ) {
            audio.stopMusic();
            audio.playWin();
            populateWinOverlay();
            updateScoreTimerHUD();
            stateManager.changeState(GameState.WIN);
            return;
          }
          if (hudSystem.isTimeUp()) {
            populateLoseOverlay('time');
            updateScoreTimerHUD();
            stateManager.changeState(GameState.LOSE);
            return;
          }
          updateSpeedHUD();
          updateWarningsHUD();
          updateScoreTimerHUD();
          updateTutorialHUD();
        },
        render(ctx) {
          const shake = collisionSystem.getShakeOffset();
          ctx.save();
          if (shake.x !== 0 || shake.y !== 0) {
            ctx.translate(shake.x, shake.y);
          }
          renderer.drawArena(ctx, playingTimeSnapshot, {
            mode: GameState.PLAYING,
            animate: true,
          });
          effects.renderStreaks(ctx);
          warningRenderer.render(ctx, warningSystem, renderer.arena, { animate: true });
          obstacleRenderer.render(ctx, obstacleManager.getVisible(), {
            elapsedTime: playingTimeSnapshot,
            animate: true,
          });
          traffic.render(ctx);
          player.render(ctx, {
            animate: true,
            invulnerable: collisionSystem.isInvulnerable(),
          });
          collisionSystem.renderEffects(ctx, renderer.arena);
          effects.renderOverlay(ctx, renderer.arena);
          hudSystem.renderPopups(ctx);
          ctx.restore();
        },
      })
      .register(GameState.PAUSED, {
        onEnter() {
          audio.stopMusic();
        },
        render(ctx) {
          renderer.drawArena(ctx, playingTimeSnapshot, {
            mode: GameState.PAUSED,
            animate: false,
          });
          effects.renderStreaks(ctx);
          warningRenderer.render(ctx, warningSystem, renderer.arena, { animate: false });
          obstacleRenderer.render(ctx, obstacleManager.getVisible(), {
            elapsedTime: playingTimeSnapshot,
            animate: false,
          });
          traffic.render(ctx);
          player.render(ctx, { animate: false, invulnerable: collisionSystem.isInvulnerable() });
          collisionSystem.renderEffects(ctx, renderer.arena);
          effects.renderOverlay(ctx, renderer.arena);
          hudSystem.renderPopups(ctx);
        },
      })
      .register(GameState.WIN, {
        onEnter() {
          audio.stopMusic();
          effects.startFireworks(renderer.arena);
        },
        update(dt) {
          effects.updateFireworks(dt, renderer.arena);
        },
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
          effects.renderFireworks(ctx);
        },
      })
      .register(GameState.LOSE, {
        onEnter() {
          audio.stopMusic();
        },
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
    bindClick('btn-open-instructions', () => showMenuPanel('instructions'));
    bindClick('btn-close-instructions', () => showMenuPanel('home'));
    bindClick('btn-open-credits', () => showMenuPanel('credits'));
    bindClick('btn-close-credits', () => showMenuPanel('home'));
    bindClick('btn-pause', () => stateManager.changeState(GameState.PAUSED));
    bindClick('btn-trigger-win', () => {
      populateWinOverlay();
      stateManager.changeState(GameState.WIN);
    });
    bindClick('btn-trigger-lose', () => {
      populateLoseOverlay('lives');
      stateManager.changeState(GameState.LOSE);
    });
    bindClick('btn-resume', () => stateManager.changeState(GameState.PLAYING, { resume: true }));
    bindClick('btn-pause-restart', () =>
      stateManager.changeState(GameState.PLAYING, { restart: true })
    );
    bindClick('btn-pause-menu', () => stateManager.changeState(GameState.MENU));
    bindClick('btn-win-next', () => {
      if (levelManager.hasNext()) {
        levelManager.advance();
      }
      stateManager.changeState(GameState.PLAYING, { restart: true });
    });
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
        if (code === 'Enter') {
          if (current === GameState.WIN && levelManager.hasNext()) {
            levelManager.advance();
          }
          stateManager.changeState(GameState.PLAYING, { restart: true });
        } else if (code === 'KeyR') {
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
      collisionSystem,
      hudSystem,
      tutorial,
      levelManager,
      audio,
      effects,
      traffic,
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
