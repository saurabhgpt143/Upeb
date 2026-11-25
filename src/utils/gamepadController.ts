import { useEffect, useState } from 'react';

export interface GamepadSnapshot {
  connected: boolean;
  count: number;
  name: string;
  lx: number;
  ly: number;
  rx: number;
  ry: number;
  lt: number;
  rt: number;
  lb: boolean;
  rb: boolean;
  btnA: boolean;
  btnB: boolean;
  btnX: boolean;
  btnY: boolean;
  btnStart: boolean;
  hasRightStick: boolean;
}

export function createEmptyGamepadSnapshot(): GamepadSnapshot {
  return {
    connected: false,
    count: 0,
    name: '',
    lx: 0,
    ly: 0,
    rx: 0,
    ry: 0,
    lt: 0,
    rt: 0,
    lb: false,
    rb: false,
    btnA: false,
    btnB: false,
    btnX: false,
    btnY: false,
    btnStart: false,
    hasRightStick: false,
  };
}

const DEADZONE = 0.14;

function applyRadialDeadzone(rawX: number, rawY: number): [number, number] {
  const x = Number.isFinite(rawX) ? rawX : 0;
  const y = Number.isFinite(rawY) ? rawY : 0;
  const mag = Math.hypot(x, y);
  if (mag < DEADZONE) return [0, 0];
  const clamped = Math.min(1, mag);
  const norm = (clamped - DEADZONE) / (1 - DEADZONE);
  const curved = Math.pow(norm, 1.35);
  const scale = curved / mag;
  return [x * scale, y * scale];
}

function btnPressed(gp: Gamepad, idx: number): boolean {
  const b = gp.buttons?.[idx];
  return Boolean(b && (b.pressed || b.value > 0.5));
}

function btnValue(gp: Gamepad, idx: number): number {
  const b = gp.buttons?.[idx];
  if (!b) return 0;
  return b.value > 0.08 ? b.value : b.pressed ? 1 : 0;
}

/**
 * Zero-allocation gamepad + WebXR controller poller.
 * Supports standard Xbox/PlayStation/USB/Bluetooth gamepads, single-stick Cardboard VR
 * Bluetooth remotes, and native WebXR controller thumbsticks.
 */
export function pollGamepadInto(out: GamepadSnapshot, xrSession?: any | null): GamepadSnapshot {
  out.connected = false;
  out.count = 0;
  out.name = '';
  out.lx = 0;
  out.ly = 0;
  out.rx = 0;
  out.ry = 0;
  out.lt = 0;
  out.rt = 0;
  out.lb = false;
  out.rb = false;
  out.btnA = false;
  out.btnB = false;
  out.btnX = false;
  out.btnY = false;
  out.btnStart = false;
  out.hasRightStick = false;

  // 1. Standard HTML5 Gamepad API (Bluetooth VR remotes, Xbox/PS/Logitech/Flight joysticks)
  const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
  for (let i = 0; i < pads.length; i++) {
    const gp = pads[i];
    if (!gp || !gp.connected) continue;
    out.connected = true;
    out.count += 1;
    if (!out.name) out.name = gp.id || 'Joystick Controller';

    const axesLen = gp.axes?.length ?? 0;
    const [lx, ly] = applyRadialDeadzone(gp.axes?.[0] ?? 0, gp.axes?.[1] ?? 0);
    // D-pad buttons 12 (up), 13 (down), 14 (left), 15 (right)
    const dpadX = (btnPressed(gp, 15) ? 1 : 0) - (btnPressed(gp, 14) ? 1 : 0);
    const dpadY = (btnPressed(gp, 13) ? 1 : 0) - (btnPressed(gp, 12) ? 1 : 0);

    out.lx = Math.max(-1, Math.min(1, out.lx + lx + dpadX));
    out.ly = Math.max(-1, Math.min(1, out.ly + ly + dpadY));

    if (axesLen >= 4) {
      out.hasRightStick = true;
      const [rx, ry] = applyRadialDeadzone(gp.axes[2] ?? 0, gp.axes[3] ?? 0);
      out.rx = Math.max(-1, Math.min(1, out.rx + rx));
      out.ry = Math.max(-1, Math.min(1, out.ry + ry));
    }

    out.lb = out.lb || btnPressed(gp, 4);
    out.rb = out.rb || btnPressed(gp, 5);
    out.lt = Math.max(out.lt, btnValue(gp, 6));
    out.rt = Math.max(out.rt, btnValue(gp, 7));

    out.btnA = out.btnA || btnPressed(gp, 0);
    out.btnB = out.btnB || btnPressed(gp, 1);
    out.btnX = out.btnX || btnPressed(gp, 2);
    out.btnY = out.btnY || btnPressed(gp, 3);
    out.btnStart = out.btnStart || btnPressed(gp, 9) || btnPressed(gp, 8);
  }

  // 2. Native WebXR inputSources controllers (Quest / Pico / PCVR thumbsticks)
  if (xrSession && xrSession.inputSources) {
    for (const src of xrSession.inputSources) {
      const gp = src?.gamepad;
      if (!gp) continue;
      out.connected = true;
      out.count += 1;
      if (!out.name) out.name = 'XR Controller';
      const ax = gp.axes?.length >= 4 ? gp.axes[2] : gp.axes?.[0] ?? 0;
      const ay = gp.axes?.length >= 4 ? gp.axes[3] : gp.axes?.[1] ?? 0;
      const [sx, sy] = applyRadialDeadzone(ax, ay);
      if (src.handedness === 'right') {
        out.hasRightStick = true;
        out.rx = Math.max(-1, Math.min(1, out.rx + sx));
        out.ry = Math.max(-1, Math.min(1, out.ry + sy));
      } else {
        out.lx = Math.max(-1, Math.min(1, out.lx + sx));
        out.ly = Math.max(-1, Math.min(1, out.ly + sy));
      }
      if (btnPressed(gp, 0)) out.rt = 1;
      if (btnPressed(gp, 4)) out.btnA = true;
      if (btnPressed(gp, 5)) out.btnB = true;
    }
  }

  return out;
}

export interface GamepadConnectionInfo {
  connected: boolean;
  count: number;
  name: string;
}

export function useGamepadStatus(): GamepadConnectionInfo {
  const [info, setInfo] = useState<GamepadConnectionInfo>({
    connected: false,
    count: 0,
    name: '',
  });

  useEffect(() => {
    const sync = () => {
      const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
      let count = 0;
      let name = '';
      for (let i = 0; i < pads.length; i++) {
        const gp = pads[i];
        if (gp && gp.connected) {
          count += 1;
          if (!name) name = gp.id || 'Joystick';
        }
      }
      setInfo((prev) =>
        prev.connected === (count > 0) && prev.count === count && prev.name === name
          ? prev
          : { connected: count > 0, count, name }
      );
    };

    sync();
    window.addEventListener('gamepadconnected', sync);
    window.addEventListener('gamepaddisconnected', sync);
    // Light periodic check because some browsers expose connected gamepads only after polling
    const timer = window.setInterval(sync, 1800);

    return () => {
      window.removeEventListener('gamepadconnected', sync);
      window.removeEventListener('gamepaddisconnected', sync);
      window.clearInterval(timer);
    };
  }, []);

  return info;
}
