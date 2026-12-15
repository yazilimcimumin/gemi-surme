const THROTTLE_KEYS = new Set(['KeyW', 'ArrowUp', 'KeyS', 'ArrowDown']);
const RUDDER_KEYS = new Set(['KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight']);
const CONTROL_KEYS = new Set([...THROTTLE_KEYS, ...RUDDER_KEYS, 'Space', 'KeyR', 'KeyM', 'KeyN']);

export class InputController {
  constructor() {
    this.keys = new Set();
    this.throttle = 0;
    this.rudder = 0;
    this.anchor = false;
    this.restartRequested = false;
    this.weatherToggleRequested = false;
    this.nightToggleRequested = false;
    this.handleKeyDown = this.onKeyDown.bind(this);
    this.handleKeyUp = (event) => this.keys.delete(event.code);
    this.handleBlur = () => this.reset();

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  onKeyDown(event) {
    if (!CONTROL_KEYS.has(event.code)) return;
    event.preventDefault();
    if (event.code === 'KeyR') {
      if (!event.repeat) this.restartRequested = true;
      return;
    }
    if (event.code === 'KeyM') {
      if (!event.repeat) this.weatherToggleRequested = true;
      return;
    }
    if (event.code === 'KeyN') {
      if (!event.repeat) this.nightToggleRequested = true;
      return;
    }
    this.keys.add(event.code);
  }

  update(deltaTime) {
    const forward = this.keys.has('KeyW') || this.keys.has('ArrowUp');
    const reverse = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const port = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const starboard = this.keys.has('KeyD') || this.keys.has('ArrowRight');

    this.anchor = this.keys.has('Space');
    if (this.anchor) {
      this.throttle = 0;
    } else {
      this.throttle += (Number(forward) - Number(reverse)) * 0.46 * deltaTime;
      this.throttle = Math.max(-1, Math.min(1, this.throttle));
    }
    this.rudder = Number(starboard) - Number(port);

    return {
      throttle: this.throttle,
      rudder: this.rudder * (35 * Math.PI / 180),
      anchor: this.anchor,
      restart: this.consumeRestartRequest(),
      weatherToggle: this.consumeWeatherToggleRequest(),
      nightToggle: this.consumeNightToggleRequest(),
    };
  }

  consumeRestartRequest() {
    const requested = this.restartRequested;
    this.restartRequested = false;
    return requested;
  }

  consumeWeatherToggleRequest() {
    const requested = this.weatherToggleRequested;
    this.weatherToggleRequested = false;
    return requested;
  }

  consumeNightToggleRequest() {
    const requested = this.nightToggleRequested;
    this.nightToggleRequested = false;
    return requested;
  }

  reset() {
    this.keys.clear();
    this.throttle = 0;
    this.rudder = 0;
    this.anchor = false;
    this.restartRequested = false;
    this.weatherToggleRequested = false;
    this.nightToggleRequested = false;
  }

  dispose() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.reset();
  }
}
