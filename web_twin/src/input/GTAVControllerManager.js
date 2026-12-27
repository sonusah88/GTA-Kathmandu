/**
 * Full GTA V Xbox / PlayStation Controller Manager (HTML5 Gamepad API)
 * Exact GTA V bindings + 0.12 deadzone + D-Pad Left hold (Radio Wheel) vs tap (Next Station)
 * + Right Stick 360° Chase Camera Orbit with 1.8 s auto-recenter + Mock Gamepad support for QA.
 */
export class GTAVControllerManager {
  constructor() {
    this.connected = false;
    this.controllerName = "";
    this.activeDevice = "keyboard"; // "keyboard" | "gamepad"
    this.deadzone = 0.12;
    this.prevButtons = [];
    this.dpadLeftDownTime = 0;
    this.dpadLeftHoldTriggered = false;

    // 360-degree Chase Camera Orbit offsets
    this.orbitYawOffset = 0;
    this.orbitPitchOffset = 0;
    this.orbitIdleTimer = 0;

    this.mockGamepad = null; // Used cleanly by automated QA tests
    this.onDeviceChange = null;
    this.onToast = null;

    if (typeof window !== "undefined") {
      window.addEventListener("gamepadconnected", (e) => {
        this.connected = true;
        this.controllerName = e.gamepad?.id || "Controller";
        this._setDevice("gamepad");
        if (this.onToast) this.onToast("Controller Connected (GTA V Layout)");
      });
      window.addEventListener("gamepaddisconnected", () => {
        this.connected = this._pollRawPads() !== null;
        if (!this.connected && this.onToast) this.onToast("Controller Disconnected");
      });
    }
  }

  _setDevice(dev) {
    if (this.activeDevice !== dev) {
      this.activeDevice = dev;
      if (this.onDeviceChange) this.onDeviceChange(dev);
    }
  }

  notifyKeyboardOrMouseActivity() {
    this._setDevice("keyboard");
  }

  setMockGamepadState(mock) {
    this.mockGamepad = mock;
    if (mock) {
      this.connected = true;
      this._setDevice("gamepad");
    }
  }

  _pollRawPads() {
    if (this.mockGamepad) return this.mockGamepad;
    if (typeof navigator === "undefined" || !navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    for (let i = 0; i < pads.length; i++) {
      if (pads[i] && pads[i].connected !== false) return pads[i];
    }
    return null;
  }

  _applyDeadzone(v) {
    const abs = Math.abs(v);
    if (abs < this.deadzone) return 0;
    return Math.sign(v) * ((abs - this.deadzone) / (1.0 - this.deadzone));
  }

  /**
   * Polls active gamepad once per frame, handles discrete GTA V actions & radio wheel,
   * and returns analog driving + camera orbit controls.
   */
  poll(realDt, { isInVehicle, radioWheel, radioEngine, actions }) {
    const pad = this._pollRawPads();
    const out = {
      hasGamepadInput: false,
      accel: 0,
      brakeOrReverse: 0,
      steer: 0,
      handbrake: false,
      sprint: false,
      orbitYaw: this.orbitYawOffset,
      orbitPitch: this.orbitPitchOffset,
    };

    if (!pad) {
      if (this.dpadLeftHoldTriggered) {
        radioWheel?.close(true);
        this.dpadLeftHoldTriggered = false;
      }
      this.prevButtons = {};
      // Smoothly recenter chase camera if idle > 1.8 s
      this.orbitIdleTimer += realDt;
      if (this.orbitIdleTimer > 1.8) {
        const dec = Math.exp(-4.5 * realDt);
        this.orbitYawOffset *= dec;
        this.orbitPitchOffset *= dec;
      }
      out.orbitYaw = this.orbitYawOffset;
      out.orbitPitch = this.orbitPitchOffset;
      return out;
    }

    const btns = pad.buttons || [];
    const axes = pad.axes || [];
    const bVal = (i) => {
      const b = btns[i];
      if (!b) return 0;
      return typeof b === "number" ? b : (b.value ?? (b.pressed ? 1 : 0));
    };
    const bDown = (i) => {
      const b = btns[i];
      if (!b) return false;
      return typeof b === "number" ? b > 0.5 : Boolean(b.pressed || b.value > 0.5);
    };
    const bJustPressed = (i) => bDown(i) && !this.prevButtons[i];

    // Analog sticks with 0.12 deadzone
    const lx = this._applyDeadzone(axes[0] || 0);
    const rx = this._applyDeadzone(axes[2] || 0);
    const ry = this._applyDeadzone(axes[3] || 0);

    // Analog triggers RT (7) & LT (6)
    const rt = Math.max(0, Math.min(1, bVal(7)));
    const lt = Math.max(0, Math.min(1, bVal(6)));

    if (rt > 0.04 || lt > 0.04 || Math.abs(lx) > 0.01 || Math.abs(rx) > 0.01 || Math.abs(ry) > 0.01 || btns.some((_, i) => bDown(i))) {
      this._setDevice("gamepad");
      out.hasGamepadInput = true;
    }

    out.accel = rt;
    out.brakeOrReverse = lt;
    // Left Stick X: pushing left (-1) steers left (+1 in Three.js)
    out.steer = -Math.sign(lx) * Math.pow(Math.abs(lx), 1.35);

    const dpadLeftNow = bDown(14);
    const dpadLeftPrev = Boolean(this.prevButtons[14]);

    // D-Pad Left: Quick Tap (<220 ms) cycles next FM station; Hold (>=220 ms) opens Radio Wheel
    if (isInVehicle) {
      if (dpadLeftNow && !dpadLeftPrev) {
        this.dpadLeftDownTime = 0;
        this.dpadLeftHoldTriggered = false;
      } else if (dpadLeftNow) {
        this.dpadLeftDownTime += realDt * 1000;
        if (this.dpadLeftDownTime >= 220 && !this.dpadLeftHoldTriggered) {
          this.dpadLeftHoldTriggered = true;
          radioWheel.open();
        }
        if (this.dpadLeftHoldTriggered) {
          if (Math.hypot(rx, ry) >= 0.30) {
            radioWheel.selectByAngleDeg((Math.atan2(ry, rx) * 180) / Math.PI);
          }
          if (bJustPressed(4)) radioEngine.adjustVolume(-0.08); // LB volume down
          if (bJustPressed(5)) radioEngine.adjustVolume(+0.08); // RB volume up
        }
      } else if (!dpadLeftNow && dpadLeftPrev) {
        if (this.dpadLeftHoldTriggered) {
          radioWheel.close(true);
        } else {
          radioEngine.cycleStation(1);
          radioWheel.showQuickBanner();
        }
        this.dpadLeftHoldTriggered = false;
      }
    }

    // Camera orbit on Right Stick (when NOT steering Radio Wheel)
    if (!this.dpadLeftHoldTriggered) {
      if (Math.abs(rx) > 0.01 || Math.abs(ry) > 0.01) {
        this.orbitYawOffset -= rx * 2.4 * realDt;
        this.orbitPitchOffset = Math.max(-0.45, Math.min(0.65, this.orbitPitchOffset + ry * 1.6 * realDt));
        this.orbitIdleTimer = 0;
      } else {
        this.orbitIdleTimer += realDt;
        if (this.orbitIdleTimer > 1.8) {
          const dec = Math.exp(-4.5 * realDt);
          this.orbitYawOffset *= dec;
          this.orbitPitchOffset *= dec;
        }
      }
    }
    out.orbitYaw = this.orbitYawOffset;
    out.orbitPitch = this.orbitPitchOffset;

    // RB (5) or A (0) -> Handbrake while driving; A -> Sprint on foot
    if (!dpadLeftNow) {
      out.handbrake = bDown(5) || (isInVehicle && bDown(0));
      out.sprint = !isInVehicle && bDown(0);
    }

    // Discrete GTA V Action Buttons
    if (bJustPressed(12)) actions?.togglePhone?.();  // D-Pad Up -> Nepali Smartphone!
    if (bJustPressed(3)) actions?.enterExit?.();     // Y / Triangle
    if (bJustPressed(10)) actions?.horn?.();         // L3
    if (bJustPressed(15)) actions?.toggleLights?.(); // D-Pad Right
    if (bJustPressed(8)) actions?.cycleCamera?.();   // View / Share / Select

    this.prevButtons = btns.map((_, i) => bDown(i));
    return out;
  }
}
