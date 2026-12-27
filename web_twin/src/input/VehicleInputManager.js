/**
 * Strict Key-Held-Only Vehicle Input Manager (GTA V Handling Architecture).
 * - Acceleration engages strictly while W or ArrowUp is actively held.
 * - Smooth throttle attack (0.12 s) prevents lurching; crisp release (0.03 s) zeroes drive force immediately.
 * - Zero idle creep: releasing movement keys yields throttle = 0.0 and reverse = 0.0.
 * - Window blur, tab visibility loss, and DOM focus guards prevent stuck keys.
 */
export class VehicleInputManager {
  constructor() {
    this.keys = Object.create(null);
    this.effectiveThrottle = 0.0;
    this.effectiveBrake = 0.0;
    this.effectiveSteer = 0.0;
    this.handbrake = false;

    this._onBlur = () => this.resetAll();
    this._onVis = () => {
      if (typeof document !== "undefined" && document.hidden) this.resetAll();
    };
  }

  attach(onDiscreteAction, onKeyUpAction = null) {
    if (typeof window === "undefined") return;
    window.addEventListener("blur", this._onBlur);
    document.addEventListener("visibilitychange", this._onVis);

    window.addEventListener("keydown", (e) => {
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
        e.preventDefault();
      }
      // Never latch driving keys if an input/select accidentally retains focus
      const tag = document.activeElement?.tagName;
      if (tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA") {
        if (tag === "INPUT" && document.activeElement.id === "gtav-custom-url") return;
        document.activeElement.blur();
      }
      this.keys[e.code] = true;
      if (onDiscreteAction && !e.repeat) onDiscreteAction(e);
    });

    window.addEventListener("keyup", (e) => {
      this.keys[e.code] = false;
      if (onKeyUpAction) onKeyUpAction(e);
    });
  }

  resetAll() {
    for (const k of Object.keys(this.keys)) {
      this.keys[k] = false;
    }
    this.effectiveThrottle = 0.0;
    this.effectiveBrake = 0.0;
    this.effectiveSteer = 0.0;
    this.handbrake = false;
  }

  setKey(code, down) {
    this.keys[code] = Boolean(down);
    if (!down && (code === "KeyW" || code === "ArrowUp")) {
      // Snap key state immediately; ramp drops to 0.0 within 0.03 s
    }
  }

  isAccelHeld() {
    return Boolean(this.keys.KeyW || this.keys.ArrowUp);
  }

  isReverseOrBrakeHeld() {
    return Boolean(this.keys.KeyS || this.keys.ArrowDown);
  }

  /**
   * Advances smoothed throttle, brake/reverse, and steer channels by dt.
   * Accepts optional synthetic override for automated verification without bypassing ramp rules.
   */
  sampleAndStep(dt, syntheticOverride = null, gamepadAxes = null) {
    let rawForward = 0;
    let rawBack = 0;
    let rawSteer = 0;
    let handbrake = false;

    if (syntheticOverride) {
      rawForward = syntheticOverride.throttle > 0 ? Math.min(1, syntheticOverride.throttle) : 0;
      rawBack = syntheticOverride.throttle < 0 ? Math.min(1, -syntheticOverride.throttle) : 0;
      rawSteer = Math.max(-1, Math.min(1, syntheticOverride.steer || 0));
      handbrake = Boolean(syntheticOverride.handbrake);
    } else {
      const kFwd = this.isAccelHeld() ? 1.0 : 0.0;
      const kBack = this.isReverseOrBrakeHeld() ? 1.0 : 0.0;
      const kSteer = ((this.keys.KeyA || this.keys.ArrowLeft) ? 1.0 : 0.0) -
                     ((this.keys.KeyD || this.keys.ArrowRight) ? 1.0 : 0.0);
      const gpFwd = gamepadAxes?.accel || 0;
      const gpBack = gamepadAxes?.brakeOrReverse || 0;
      const gpSteer = gamepadAxes?.steer || 0;
      rawForward = Math.max(kFwd, gpFwd);
      rawBack = Math.max(kBack, gpBack);
      rawSteer = Math.abs(kSteer) > 0.05 ? kSteer : gpSteer;
      handbrake = Boolean(this.keys.Space || gamepadAxes?.handbrake);
    }

    // Smooth throttle attack (0.12 s), crisp release (0.03 s)
    if (rawForward > this.effectiveThrottle) {
      this.effectiveThrottle = Math.min(rawForward, this.effectiveThrottle + dt / 0.12);
    } else {
      this.effectiveThrottle = Math.max(rawForward, this.effectiveThrottle - dt / 0.03);
      if (rawForward === 0 && this.effectiveThrottle < 0.02) this.effectiveThrottle = 0.0;
    }

    // Crisp brake/reverse response
    if (rawBack > this.effectiveBrake) {
      this.effectiveBrake = Math.min(rawBack, this.effectiveBrake + dt / 0.06);
    } else {
      this.effectiveBrake = Math.max(rawBack, this.effectiveBrake - dt / 0.03);
      if (rawBack === 0 && this.effectiveBrake < 0.02) this.effectiveBrake = 0.0;
    }

    // Smooth steering input with faster self-centering return when released
    const steerRate = rawSteer !== 0 ? 6.4 : 8.8;
    const step = Math.min(1.0, steerRate * dt);
    this.effectiveSteer += (rawSteer - this.effectiveSteer) * step;
    if (rawSteer === 0 && Math.abs(this.effectiveSteer) < 0.005) this.effectiveSteer = 0.0;

    this.handbrake = handbrake;

    return {
      throttle: this.effectiveThrottle - this.effectiveBrake,
      accel: this.effectiveThrottle,
      brakeOrReverse: this.effectiveBrake,
      steer: this.effectiveSteer,
      handbrake: this.handbrake,
      wheelie: Boolean((this.keys.ShiftLeft || this.keys.ShiftRight) && !this.handbrake),
      rawForward,
      rawBack,
    };
  }
}
