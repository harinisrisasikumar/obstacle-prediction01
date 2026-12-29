# G0560 — Obstacle Prediction

A 2D HTML5 Canvas game built with HTML, CSS, and vanilla JavaScript.

## Phase 20 — Final Testing & Optimization (Release)

Completed end-to-end verification and final release across all 20 JavaScript modules:

- **Zero syntax or runtime errors**: all 20 modules in `js/` pass `node --check` and full E2E simulation.
- **Full gameplay coverage**: verified WASD/Arrow controls, delta-time physics, warning indicators & countdowns, single-activation guards, AABB/ellipse collision & invulnerability, scoring/dodge streaks, audio unlock/mute/volume, capped visual effects, pause/resume freeze, restart reset, Level 1 → Level 2 progression, Victory/Game Over states, and responsive HiDPI scaling across desktop and mobile.

## Phase 19 — Win & Lose States

Completes victory and game-over states across both levels:

- **Win screen**: displays final score, completion time, hazards dodged, **Continue to Level 2**, **Restart Level**, and **Main Menu**.
- **Game Over screen**: shows loss reason (`Game Over` vs `Time's Up!`), final score, time survived, hazards dodged, **Retry Level**, and **Main Menu**.
- **Clean transitions**: stops all background audio, freezes simulation/timers in end states, and never creates duplicate loops.

## Phase 18 — Pause & Restart

Ensures reliable pause, resume, restart, and return-to-menu controls across both Level 1 and Level 2:

- **Complete freeze on pause**: suspends gameplay timers, obstacle activation, warning countdowns, vehicle movement, animations, music, and engine hum cleanly.
- **Full state reset on restart/menu**: restores score, round timer, lives, invulnerability, skid marks, visual effects, dodge streaks, obstacles, tutorial step, and level-specific balance/theme.

## Phase 17 — Main Menu & Instructions

Upgrades the main menu overlay with arcade racing polish:

- **Level selection**: choose directly between **Level 1 (`Tutorial Run`)** and **Level 2 (`Night Circuit`)**.
- **Instructions panel**: visual Amber → Orange → Crimson warning diamond legend, hidden-hazard explanation, and keyboard controls.
- **Sound settings & credits**: synced in-menu **Sound: On/Off** toggle and **Credits** panel.

## Phase 16 — Visual Effects

Adds lightweight, capped visual effects and smooth screen transitions (`js/effects.js`):

- **Speed & motion**: road wind streaks at high speed and exhaust dust puffs while accelerating.
- **Prediction feedback**: emerald dodge burst particles on successful hazard avoidance.
- **Danger & transitions**: pulsing crimson border vignette during low-life or high-urgency warnings, plus smooth fade-in transitions on level start/restart.

## Phase 15 — Game Audio

Adds a lightweight, dependency-free Web Audio API sound system (`js/audio.js`):

- **User-gesture unlock**: initializes and resumes `AudioContext` only after pointer or keyboard interaction.
- **SFX**: dynamic engine hum mapped to speed, rate-limited braking cue, urgency-scaled warning beeps, obstacle activation cue, collision crunch, and victory fanfare arpeggio.
- **Background music & controls**: looping synth pulse with header **Mute** toggle (`#btn-mute`) and **Volume** slider (`#volume-slider`).

## Phase 14 — Difficulty Balancing

Applies explicit per-level balance profiles so Level 1 stays beginner-friendly and Level 2 is moderately challenging yet fair:

- **Level 1 (`Tutorial Run`)**: `420 px/s` max speed, `60s` timer, `1.8s` invulnerability, gentler knockback (`0.60` / `0.78`), and generous warnings (`2.2s → 1.35s`).
- **Level 2 (`Night Circuit`)**: `485 px/s` max speed, `48s` timer, `1.35s` invulnerability, stronger knockback (`0.42` / `0.62`), and tuned competing waves (`1.4s → 0.85s` floor).

## Phase 13 — Advanced Hazard Patterns

Introduces a procedural competing hazard pattern generator (`js/patterns.js`) powering Level 2:

- **Alternating sequences**: cycles across `upper`, `lower`, `pincer`, and `split` lane biases across waves.
- **Overlapping warnings**: staggered `triggerDelay` and `warningDuration` values force players to prioritize urgent signals.
- **Fairness guarantee**: enforces `MIN_FAIR_WARNING >= 0.85s` and at least `1` open escape lane in every wave.

## Phase 12 — Level 2 Environment

Redesigns Level 2 (`Night Circuit`) with a distinct arena theme and competing hazard waves:

- **Night Circuit arena theme (`arena.setTheme('night')`)**: deep navy turf, darker asphalt crown gradient, amber/slate neon rumble kerbs, invalidating the cached offscreen static layer cleanly when switching levels.
- **Competing hazard waves**: 10 hidden-during-warning hazards organized into 4 overlapping waves (dual and triple simultaneous warning indicators) across all 4 lanes while always keeping at least one escape lane open.

## Phase 11 — Level 1 Completion & Progression

Adds level completion rules, victory stats, and seamless in-browser progression (`js/levels.js`):

- **Completion evaluation (`evaluateCompletion`)**: verifies survival (`lives > 0` and time remaining), hazard avoidance count, and reaching the checkered finish zone.
- **Victory screen summary**: displays **Final Score**, **Completion Time**, and **Hazards Dodged**, with **Continue to Level 2** (`Enter`), **Restart Level** (`R`), and **Main Menu** actions — no page reload required.
- **Level 2 (`Blind Hazard Sprint`)**: 8 faster, hidden-during-warning hazards across all 4 lanes with a `50s` timer.

## Phase 10 — Level 1 Tutorial

Develops Level 1 as a structured, gradually escalating Obstacle Prediction tutorial (`js/tutorial.js`):

- **Progressive hazard curve**: starts with generous visible-warning hazards (`2.2s` oil slick, `1.9s` barrier), then introduces staggered pairs and hidden-during-warning hazards (`1.6s` spike strip, `1.4s` barrier, `1.35s` sinkhole) before the finish line.
- **Non-blocking tutorial prompts**: compact bottom-edge pill banner guiding players through **movement**, **hazard prediction**, **countdown interpretation**, and **obstacle avoidance** (`STEP 1/4` → `STEP 4/4`).
- **Finish-line win condition**: crossing the checkered finish line completes Level 1 and displays the player's final score, dodged count, and remaining time.

## Phase 09 — Score & Timer HUD

Adds a compact, high-readability racing HUD and obstacle avoidance scoring system (`js/hud.js`):

- **Live HUD chips**: displays **Score**, **Time** (`MM:SS`, turns crimson under `10s`), **Speed** (`km/h`), **Lives** (`3 / 3`), **Predict** progress bar (`dodged / total`), **Alerts**, and **Active** hazards tucked along the top edge clear of the racing lanes.
- **Avoidance scoring & streaks**: passing cleanly past an active/warned hazard (or having it clear safely) awards `100` base points plus `+25` per consecutive dodge streak.
- **Visual feedback**: floating `+100 DODGE!` / `+125 DODGE x2` popups rendered cleanly on the canvas plus a brief emerald pulse on the score chip.

## Phase 08 — Collision Detection

Adds sprite-based collision detection, damage feedback, temporary invulnerability, and life tracking (`js/collision.js`):

- **Accurate hitbox tests**: uses `aabbOverlap` for angular hazards (`barrier`, `spike_strip`) and `rectEllipseOverlap` for rounded hazards (`oil_slick`, `sinkhole`), with slightly inset player bounds for fair near-misses.
- **Ignores hidden hazards**: strictly skips any obstacle that is not `ObstacleState.ACTIVE` and `collidable`.
- **Single-damage guard**: tracks already-hit obstacle IDs (`_hitObstacleIds`) and grants `1.5s` temporary invulnerability after each hit so one collision never deals repeated damage.
- **Collision feedback & animations**: expanding crimson shockwave ring, `HIT!` callout, radial spark particles, brief screen shake, road damage flash border, speed knockback, invulnerability blink on the player car, and a live `#hud-lives` chip transitioning to `LOSE` when lives hit `0`.

## Phase 07 — Hazard Timing

Hardens timed obstacle activation, warning synchronization, and active-danger feedback:

- **Explicit countdown & progress fields**: every obstacle tracks `activationTime`, `remainingInState`, `countdown`, `warningProgress`, `activeProgress`, `hasActivated`, and `activationCount` driven by a single authoritative simulation clock (`obstacleManager.getSimulationTime()`).
- **Single-activation guarantee**: once an obstacle activates (`hasActivated === true`), repeat calls to `trigger()` or further `update(dt)` steps cannot reactivate it until `reset()` is called.
- **Synchronized warning indicators**: `WarningSystem` locks onto `ObstacleManager`'s clock and each obstacle's `elapsedInState` / `remainingInState`, rendering live numeric countdown badges (`1.2s`, `0.4s`) that hit peak flash right as activation fires.
- **Active danger feedback**: expanding shockwave + `ACTIVE` callout burst, brief crimson arena edge pulse, glowing danger rim around newly active hazards, active-duration drain bar, subtle pre-clear fade, and live `#hud-active` chip.

## Phase 06 — Warning Indicators

Implements the core **Obstacle Prediction** warning system split into descriptor/transition logic (`js/warnings.js`) and Canvas presentation (`js/warningRenderer.js`):

- **1:1 obstacle linking**: every warning descriptor is generated directly from its corresponding hidden obstacle in `ObstacleState.WARNING`, sharing its `obstacleId`, lane, approximate footprint, countdown progress, and signal code (`OIL`, `SPK`, `BLK`, `PIT`).
- **Escalating urgency**: transitions cleanly from `low` (amber, `2.5 Hz`) → `medium` (orange) → `high` (crimson, up to `9.5 Hz`) as `warningProgress` advances from `0` to `1`.
- **Four visual indicator layers**:
  - **Ground indicators**: pulsing danger ellipse, contracting dashed perimeter, expanding sonar ripple, and footprint corner ticks.
  - **Directional arrows**: animated approaching lane chevrons pointing into the hazard zone plus kerb pointer arrows at the obstacle's column.
  - **Hazard signals**: caution diamond badge with radial countdown progress arc, `!` glyph, and signal code tag.
  - **Flashing warning lights**: twin alternating kerb beacon bulbs aligned with each obstacle plus lane-entry warning beacons on threatened lanes.
- **Seamless `WARNING → ACTIVE` transition**: emits an expanding white/crimson reveal flash ring (`0.45s`) right as the hidden obstacle finishes its warning period and pops into view.
- **Live alert HUD chip**: compact `#hud-warnings` indicator turning amber on active warnings and crimson when urgency reaches `high`.

## Phase 05 — Hidden Obstacle System

Introduces a decoupled, reusable hidden hazard management system split into pure data/state (`js/obstacles.js`) and presentation (`js/obstacleRenderer.js`):

- **Hazard catalog (`ObstacleType`)**: `oil_slick`, `spike_strip`, `barrier`, and `sinkhole`, each with distinct dimensions, severity, warning duration, and active duration.
- **Activation lifecycle (`ObstacleState`)**: `hidden` → `warning` → `active` → `cleared`, updated strictly via delta time with listener subscriptions and snapshot exports.
- **Selectable warning visibility**: obstacles with `hiddenDuringWarning: true` remain **invisible** throughout both `hidden` and `warning` states and only appear once their warning period finishes and they transition to `active`.
- **Independent storage & queries**: supports multiple hazards across all 4 lanes via `addObstacle()`, `loadPreset()`, `trigger()`, `clear()`, `reset()`, `getVisible()`, `getWarnings()`, `getActive()`, `getCollidable()`, `getByLane()`, `getByType()`, `getSnapshot()`, and `getCounts()`.
- **Separate renderer (`ObstacleRenderer`)**: reads plain obstacle data records and renders only visible hazards with pop-in reveal animation and crisp top-down canvas artwork.

## Phase 04 — Racing Physics

Extracts a dedicated delta-time arcade physics module (`js/physics.js`):

- **Longitudinal physics**: torque-tapered forward acceleration, crisp active braking (with zero-stop before reverse), gentle reverse, rolling friction, quadratic aerodynamic drag, and cornering scrub when turning hard at speed.
- **Speed-dependent steering**: smooth turn curve ramping from controlled low-speed steering (`MIN_STEER_FACTOR = 0.38`) up to peak mid-speed grip (`PEAK_STEER_RATIO = 0.52`), tapering slightly at top speed for stability (`HIGH_SPEED_STEER_FACTOR = 0.86`), with subtle trail-braking turn-in (`+0.08`).
- **Frame-rate consistency**: every force, damping factor (`Math.exp(-k * dt)`), angle blend, skid-mark lifetime, and position step (trapezoidal average velocity) uses clamped delta time.
- **Rotated arena boundaries**: computes axis-aligned bounding extents from the chassis tilt angle so bumpers never clip into kerbs/barriers while steering hard into walls, smoothly aligning parallel on contact.
- **Visual feedback**: fading rear-tire skid marks during heavy braking or high-speed cornering, plus `player.getPhysicsTelemetry()`.

## Phase 03 — Player Vehicle

Adds a player-controlled top-down racing vehicle (`js/player.js`) with smooth arcade physics and layered canvas rendering:

- **Smooth movement & handling**: forward acceleration, strong braking, gentle reverse, coast drag, speed-responsive lateral steering, and damped chassis angle tilt.
- **Keyboard controls**: full **WASD** and **Arrow key** support (`input.getAxis()`) with page-scroll prevention for arrow/space keys.
- **Arena boundaries**: vehicle stays strictly clamped inside the playable road edges (`trackX..trackRight`, `roadTop..roadBottom`) without jittering or bouncing.
- **Canvas vehicle rendering & animation**: layered aerodynamic chassis with racing stripes, tinted canopy, number `01` roof badge, rear wing, steerable front wheels with scrolling tread ticks, twin flickering exhaust boost flames, high-speed streaks, headlight cones, glowing brake lights, and subtle suspension idle vibration (all frozen cleanly while paused).
- **Live speed HUD**: displays real-time speed in `km/h` inside the compact top HUD during `playing`.

## Phase 02 — Racing Environment

Builds on the Phase 01 architecture with a single-screen 2D arcade racing arena (`js/arena.js`):

- **Road boundaries**: concrete guardrails, alternating red/white rumble kerbs, gravel run-offs, and solid outer lane lines.
- **4 racing lanes**: evenly spaced (`105px` virtual height each) with alternating subtle asphalt tint, dashed lane dividers, double-amber center line, directional chevrons, and `25%` / `50%` / `75%` distance markers.
- **Starting zone**: left-side grid boxes (`L1`–`L4`), starting line, vertical `START` stencil, and overhead gantry pylons with live status beacons.
- **Finish zone**: right-side checkered finish strip, emerald framing lines, run-off apron with vertical `FINISH` stencil, and win-state beacon sweep.
- **Arcade environment details**: mowed stadium turf, stepped grandstands with spectators, service aprons, pit boxes, sponsor/sector boards, tire stacks, corner trees, and floodlights — all placed outside the roadway so gameplay lanes remain unobstructed.
- **Performance & responsiveness**: static arena layers are cached on an offscreen canvas, and the 16:9 canvas scales cleanly across desktop, portrait mobile, and short landscape mobile screens.

## Phase 01 — Project Setup

- **Project structure** organized into focused, dependency-free browser modules (`js/`).
- **Responsive 16:9 game container** with HiDPI (`devicePixelRatio`) canvas scaling and `ResizeObserver` support.
- **Rendering loop & delta-time system** (`js/gameLoop.js`) using `requestAnimationFrame` with clamped delta time (`MAX_DELTA_SECONDS = 0.05s`) and spike-free pause/resume handling.
- **Modular game state management** (`js/stateManager.js`) with validated transitions, lifecycle hooks (`onEnter`, `onExit`, `update`, `render`), and listener subscriptions for `menu`, `playing`, `paused`, `win`, and `lose`.
- **Input shell** (`js/input.js`) tracking keyboard state and firing single-press state-transition shortcuts.

## Structure

```text
├── index.html          # Responsive layout, canvas element, and state overlay UI
├── styles.css          # Theme variables, responsive container, overlays, and telemetry bar
├── js/
│   ├── config.js       # Constants, virtual resolution (1280×720), arena layout, colors, state enum
│   ├── stateManager.js # Finite state machine with lifecycle hooks & subscriptions
│   ├── input.js        # Keyboard input manager shell
│   ├── arena.js        # Single-screen 2D racing arena geometry, caching, and rendering
│   ├── physics.js      # Delta-time arcade racing physics, steering curve, and rotated bounds
│   ├── obstacles.js    # Data-only hidden hazard manager & activation state machine
│   ├── obstacleRenderer.js # Separate Canvas renderer respecting obstacle visibility
│   ├── warnings.js     # Warning descriptors, urgency escalation, and reveal flashes
│   ├── warningRenderer.js # Flashing lights, arrows, ground zones, and hazard signals
│   ├── collision.js    # AABB/ellipse collision detection, lives, invulnerability & effects
│   ├── hud.js          # Score, countdown timer, dodge streaks & floating popups
│   ├── tutorial.js     # Level 1 tutorial hazard preset & progressive instruction steps
│   ├── levels.js       # Level manager, Level 2 preset & completion evaluator
│   ├── audio.js        # Web Audio SFX, background music, mute & volume controls
│   ├── effects.js      # Capped speed streaks, dodge bursts, danger vignette & transitions
│   ├── player.js       # Player-controlled vehicle state, skid marks, and canvas rendering
│   ├── renderer.js     # HiDPI canvas setup, virtual coordinate scaling, arena rendering
│   ├── gameLoop.js     # requestAnimationFrame loop with clamped delta-time metrics
│   └── main.js         # Bootstrap wiring modules, overlays, shortcuts, and telemetry
└── README.md
```

## Running Locally

Open `index.html` directly in any modern browser, or serve the folder over HTTP:

```bash
npx serve .
```

## Controls (Phase 01 State Transitions)

| State | Keys |
| --- | --- |
| `menu` | `Enter` / `Space` to enter `playing` |
| `playing` | `WASD` / `Arrow Keys` to drive & steer, `P` / `Esc` to pause |
| `paused` | `P` / `Esc` to resume, `R` to restart, `M` for menu |
| `win` / `lose` | `Enter` / `R` to restart, `Esc` / `M` for menu |
