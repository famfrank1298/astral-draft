const SFX_MUTE_KEY = "animaestro.sfx-muted.v1";

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctx();
  }
  if (sharedCtx.state === "suspended") {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function isSfxMuted(): boolean {
  try {
    return window.localStorage.getItem(SFX_MUTE_KEY) === "true";
  } catch {
    return false;
  }
}

export function setSfxMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(SFX_MUTE_KEY, muted ? "true" : "false");
  } catch {
    // ignore storage failures
  }
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = "triangle",
  gainPeak = 0.08,
  delay = 0
) {
  if (isSfxMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function playClickSfx() {
  playTone(540, 0.055, "sine", 0.05);
}

export function playSelectSlotSfx() {
  playTone(620, 0.07, "triangle", 0.06);
}

export function playLockSfx() {
  playTone(440, 0.09, "triangle", 0.07, 0);
  playTone(660, 0.13, "triangle", 0.08, 0.06);
}

export function playRerollSfx() {
  playTone(587.33, 0.09, "sine", 0.06, 0);
  playTone(493.88, 0.09, "sine", 0.06, 0.06);
  playTone(783.99, 0.15, "triangle", 0.07, 0.12);
}

export function playEliteSfx() {
  playTone(523.25, 0.14, "triangle", 0.08, 0);
  playTone(659.25, 0.14, "triangle", 0.08, 0.08);
  playTone(783.99, 0.24, "sine", 0.09, 0.16);
}

export function playLimitBreakSfx() {
  playTone(523.25, 0.14, "sawtooth", 0.05, 0);
  playTone(659.25, 0.14, "sawtooth", 0.05, 0.07);
  playTone(783.99, 0.18, "triangle", 0.08, 0.14);
  playTone(1046.5, 0.34, "triangle", 0.1, 0.22);
}

export function playUltraSfx() {
  [523.25, 659.25, 783.99, 987.77, 1318.5].forEach((f, idx) => {
    playTone(f, 0.24, "triangle", 0.08, idx * 0.07);
  });
}

export function playDuoSfx() {
  playTone(587.33, 0.15, "triangle", 0.08, 0);
  playTone(880, 0.18, "triangle", 0.08, 0.09);
  playTone(1174.66, 0.28, "sine", 0.09, 0.18);
}

export function playWinSfx() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
    playTone(f, 0.22, "triangle", 0.08, idx * 0.09);
  });
}
