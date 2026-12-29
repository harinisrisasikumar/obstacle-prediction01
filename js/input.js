/**
 * G0560 Obstacle Prediction — Input Shell
 * Tracks pressed keys and forwards single-press action callbacks cleanly.
 * Gameplay controls will be bound in later phases.
 */
(function (root) {
  'use strict';

  class InputManager {
    /**
     * @param {HTMLElement|Window} target
     */
    constructor(target) {
      this._target = target || root;
      this._keys = new Set();
      this._actionHandlers = new Set();
      this._onKeyDown = this._handleKeyDown.bind(this);
      this._onKeyUp = this._handleKeyUp.bind(this);
      this._onBlur = this._handleBlur.bind(this);
      this._attached = false;
    }

    attach() {
      if (this._attached) return;
      this._target.addEventListener('keydown', this._onKeyDown);
      this._target.addEventListener('keyup', this._onKeyUp);
      if (typeof root.addEventListener === 'function') {
        root.addEventListener('blur', this._onBlur);
      }
      this._attached = true;
    }

    detach() {
      if (!this._attached) return;
      this._target.removeEventListener('keydown', this._onKeyDown);
      this._target.removeEventListener('keyup', this._onKeyUp);
      if (typeof root.removeEventListener === 'function') {
        root.removeEventListener('blur', this._onBlur);
      }
      this._keys.clear();
      this._attached = false;
    }

    /**
     * Register a callback invoked once per non-repeating key press.
     * @param {(code: string, event: KeyboardEvent) => void} handler
     * @returns {() => void}
     */
    onKeyPress(handler) {
      this._actionHandlers.add(handler);
      return () => {
        this._actionHandlers.delete(handler);
      };
    }

    /** @param {string} code */
    isDown(code) {
      return this._keys.has(code);
    }

    /**
     * Read normalized directional and pedal state from WASD + Arrow keys.
     * @returns {{x: number, y: number, accelerate: boolean, brake: boolean, up: boolean, down: boolean}}
     */
    getAxis() {
      const accelerate = this.isDown('KeyD') || this.isDown('ArrowRight');
      const brake = this.isDown('KeyA') || this.isDown('ArrowLeft');
      const up = this.isDown('KeyW') || this.isDown('ArrowUp');
      const down = this.isDown('KeyS') || this.isDown('ArrowDown');

      return {
        x: (accelerate ? 1 : 0) - (brake ? 1 : 0),
        y: (down ? 1 : 0) - (up ? 1 : 0),
        accelerate,
        brake,
        up,
        down,
      };
    }

    _handleKeyDown(event) {
      const code = event.code;
      const wasDown = this._keys.has(code);
      this._keys.add(code);

      if (
        code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        const tag = event.target && event.target.tagName;
        if (tag !== 'BUTTON' && tag !== 'INPUT' && tag !== 'TEXTAREA') {
          event.preventDefault();
        }
      }

      if (!wasDown && !event.repeat) {
        for (const handler of this._actionHandlers) {
          handler(code, event);
        }
      }
    }

    _handleKeyUp(event) {
      this._keys.delete(event.code);
    }

    _handleBlur() {
      this._keys.clear();
    }
  }

  const namespace = (root.G0560 = root.G0560 || {});
  namespace.InputManager = InputManager;
})(typeof window !== 'undefined' ? window : globalThis);
