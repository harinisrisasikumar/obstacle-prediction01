# G0560 — Obstacle Prediction

A 2D HTML5 Canvas game built with HTML, CSS, and vanilla JavaScript.

## Phase 01 — Project Setup (Current)

This phase establishes the core architecture without implementing gameplay:

- **Project structure** organized into focused, dependency-free browser modules (`js/`).
- **Responsive 16:9 game container** with HiDPI (`devicePixelRatio`) canvas scaling and `ResizeObserver` support.
- **Rendering loop & delta-time system** (`js/gameLoop.js`) using `requestAnimationFrame` with clamped delta time (`MAX_DELTA_SECONDS = 0.05s`) and spike-free pause/resume handling.
- **Modular game state management** (`js/stateManager.js`) with validated transitions, lifecycle hooks (`onEnter`, `onExit`, `update`, `render`), and listener subscriptions for:
  - `menu`
  - `playing`
  - `paused`
  - `win`
  - `lose`
- **Input shell** (`js/input.js`) tracking keyboard state and firing single-press state-transition shortcuts.

## Structure

```text
├── index.html          # Responsive layout, canvas element, and state overlay UI
├── styles.css          # Theme variables, responsive container, overlays, and telemetry bar
├── js/
│   ├── config.js       # Constants, virtual resolution (1280×720), colors, state enum
│   ├── stateManager.js # Finite state machine with lifecycle hooks & subscriptions
│   ├── input.js        # Keyboard input manager shell
│   ├── renderer.js     # HiDPI canvas setup, virtual coordinate scaling, base backdrop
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
| `playing` | `P` / `Esc` to pause (use HUD buttons to preview `win` / `lose`) |
| `paused` | `P` / `Esc` to resume, `R` to restart, `M` for menu |
| `win` / `lose` | `Enter` / `R` to restart, `Esc` / `M` for menu |
