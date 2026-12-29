/**
 * G0560 Obstacle Prediction — Modular Finite State Manager
 * Manages lifecycle hooks, validated transitions, and listener subscriptions
 * for menu, playing, paused, win, and lose states.
 */
(function (root) {
  'use strict';

  const DEFAULT_TRANSITIONS = Object.freeze({
    menu: ['playing'],
    playing: ['paused', 'win', 'lose', 'menu'],
    paused: ['playing', 'menu'],
    win: ['playing', 'menu'],
    lose: ['playing', 'menu'],
  });

  class StateManager {
    /**
     * @param {object} [options]
     * @param {string} [options.initialState='menu']
     * @param {Record<string, string[]>} [options.transitions]
     */
    constructor(options = {}) {
      this._transitions = options.transitions || DEFAULT_TRANSITIONS;
      this._states = new Map();
      this._listeners = new Set();
      this._currentName = options.initialState || 'menu';
      this._previousName = null;
      this._stateTimes = new Map();
    }

    /**
     * Register lifecycle handlers for a named state.
     * @param {string} name
     * @param {object} handlers
     * @param {Function} [handlers.onEnter]
     * @param {Function} [handlers.onExit]
     * @param {Function} [handlers.update]
     * @param {Function} [handlers.render]
     */
    register(name, handlers = {}) {
      if (!name || typeof name !== 'string') {
        throw new Error('State name must be a non-empty string.');
      }
      this._states.set(name, {
        onEnter: typeof handlers.onEnter === 'function' ? handlers.onEnter : null,
        onExit: typeof handlers.onExit === 'function' ? handlers.onExit : null,
        update: typeof handlers.update === 'function' ? handlers.update : null,
        render: typeof handlers.render === 'function' ? handlers.render : null,
      });
      if (!this._stateTimes.has(name)) {
        this._stateTimes.set(name, 0);
      }
      return this;
    }

    /** @returns {string} */
    getState() {
      return this._currentName;
    }

    /** @returns {string|null} */
    getPreviousState() {
      return this._previousName;
    }

    /** @returns {number} Elapsed active seconds in the given (or current) state. */
    getStateTime(name = this._currentName) {
      return this._stateTimes.get(name) || 0;
    }

    /**
     * Check whether transitioning from one state to another is permitted.
     * @param {string} from
     * @param {string} to
     * @returns {boolean}
     */
    canTransition(from, to) {
      const allowed = this._transitions[from];
      return Array.isArray(allowed) && allowed.includes(to);
    }

    /**
     * Initialize the current state's onEnter hook once all states are registered.
     * @param {object} [payload]
     */
    init(payload = {}) {
      const handler = this._states.get(this._currentName);
      this._stateTimes.set(this._currentName, 0);
      if (handler && handler.onEnter) {
        handler.onEnter({ from: null, to: this._currentName, payload, manager: this });
      }
      this._notify(null, this._currentName, payload);
    }

    /**
     * Transition to a new state with lifecycle hooks and notifications.
     * @param {string} nextName
     * @param {object} [payload]
     * @param {object} [options]
     * @param {boolean} [options.force=false]
     * @param {boolean} [options.resetTimer=true]
     * @returns {boolean} Whether the state changed.
     */
    changeState(nextName, payload = {}, options = {}) {
      if (!this._states.has(nextName)) {
        throw new Error(`Unknown state: "${nextName}"`);
      }

      const prevName = this._currentName;
      const isRestart = Boolean(payload && payload.restart);

      if (prevName === nextName && !isRestart) {
        return false;
      }

      if (!options.force && !(prevName === nextName && isRestart) && !this.canTransition(prevName, nextName)) {
        return false;
      }

      const prevHandler = this._states.get(prevName);
      if (prevHandler && prevHandler.onExit) {
        prevHandler.onExit({ from: prevName, to: nextName, payload, manager: this });
      }

      this._previousName = prevName;
      this._currentName = nextName;

      const shouldResetTimer =
        options.resetTimer !== undefined ? options.resetTimer : !(payload && payload.resume);
      if (shouldResetTimer) {
        this._stateTimes.set(nextName, 0);
      }

      const nextHandler = this._states.get(nextName);
      if (nextHandler && nextHandler.onEnter) {
        nextHandler.onEnter({ from: prevName, to: nextName, payload, manager: this });
      }

      this._notify(prevName, nextName, payload);
      return true;
    }

    /**
     * Subscribe to state transition events.
     * @param {(event: {from: string|null, to: string, payload: object}) => void} listener
     * @returns {() => void} Unsubscribe function.
     */
    subscribe(listener) {
      this._listeners.add(listener);
      return () => {
        this._listeners.delete(listener);
      };
    }

    /**
     * Advance the active state.
     * @param {number} dt Clamped delta time in seconds.
     * @param {object} context Shared loop context.
     */
    update(dt, context) {
      const nextTime = (this._stateTimes.get(this._currentName) || 0) + dt;
      this._stateTimes.set(this._currentName, nextTime);

      const handler = this._states.get(this._currentName);
      if (handler && handler.update) {
        handler.update(dt, context);
      }
    }

    /**
     * Render the active state.
     * @param {CanvasRenderingContext2D} ctx
     * @param {object} context Shared render context.
     */
    render(ctx, context) {
      const handler = this._states.get(this._currentName);
      if (handler && handler.render) {
        handler.render(ctx, context);
      }
    }

    _notify(from, to, payload) {
      for (const listener of this._listeners) {
        listener({ from, to, payload });
      }
    }
  }

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.StateManager = StateManager;
  namespace.DEFAULT_TRANSITIONS = DEFAULT_TRANSITIONS;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { StateManager, DEFAULT_TRANSITIONS };
  }
})(typeof window !== 'undefined' ? window : globalThis);
