import { useCallback, useEffect, useState } from "react";

export type NotificationSoundKind = "notification" | "message_in" | "message_out";

const STORAGE_KEY = "somiren_notification_sound_enabled";
const EVENT_NAME = "somiren-sound-pref-changed";

let audioCtx: AudioContext | null = null;
let unlockRegistered = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

export function registerSoundUnlock(): void {
  if (typeof window === "undefined" || unlockRegistered) return;
  unlockRegistered = true;
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
  };
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock, { passive: true });
}

export function isSoundEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === null ? true : stored === "true";
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? "true" : "false");
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: enabled }));
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

function playTone(ctx: AudioContext, freq: number, startOffset: number, duration: number, peakGain: number, type: OscillatorType = "sine"): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const now = ctx.currentTime + startOffset;

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/**
 * Plays a subtle, executive-grade Web Audio chime for workspace events.
 * Respects user mute preference and browser autoplay policies without throwing.
 */
export function playNotificationSound(kind: NotificationSoundKind): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const trigger = () => {
    try {
      if (kind === "notification") {
        // Warm two-note chime (C6 -> E6) for new documents, tasks, cases, or alerts
        playTone(ctx, 1046.5, 0, 0.18, 0.08, "sine");
        playTone(ctx, 1318.5, 0.11, 0.24, 0.07, "sine");
      } else if (kind === "message_in") {
        // Gentle marimba-like incoming message chime (E5 -> G5)
        playTone(ctx, 659.25, 0, 0.14, 0.09, "triangle");
        playTone(ctx, 783.99, 0.09, 0.20, 0.08, "sine");
      } else {
        // Subtle crisp confirmation tap (A5) when sending a message
        playTone(ctx, 880, 0, 0.09, 0.045, "sine");
      }
    } catch {
      // Ignore audio playback errors
    }
  };

  if (ctx.state === "suspended") {
    void ctx.resume().then(trigger).catch(() => {});
  } else {
    trigger();
  }
}

export function useSoundPreference(): [boolean, () => void] {
  const [enabled, setEnabled] = useState<boolean>(() => isSoundEnabled());

  useEffect(() => {
    registerSoundUnlock();
    const sync = () => setEnabled(isSoundEnabled());
    window.addEventListener(EVENT_NAME, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT_NAME, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const toggle = useCallback(() => {
    const next = !isSoundEnabled();
    setSoundEnabled(next);
    setEnabled(next);
    if (next) {
      playNotificationSound("message_out");
    }
  }, []);

  return [enabled, toggle];
}
