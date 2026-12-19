type AudioContextConstructor = new () => AudioContext;

type AudioGlobalScope = typeof globalThis & {
  webkitAudioContext?: AudioContextConstructor;
};

let sharedAudioContext: AudioContext | null = null;

const resolveAudioContext = (): AudioContext | null => {
  const scope = globalThis as AudioGlobalScope;
  const AudioCtor = scope.AudioContext ?? scope.webkitAudioContext;
  if (typeof AudioCtor !== 'function') {
    return null;
  }
  if (
    sharedAudioContext === null ||
    sharedAudioContext.state === 'closed' ||
    !(sharedAudioContext instanceof AudioCtor)
  ) {
    sharedAudioContext = new AudioCtor();
  }
  return sharedAudioContext;
};

const scheduleSineNote = (
  ctx: AudioContext,
  frequencyHz: number,
  startAtSec: number,
  peakGain: number,
  durationSec: number,
): void => {
  const oscillator = ctx.createOscillator();
  const gainNode = ctx.createGain();

  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(frequencyHz, startAtSec);

  gainNode.gain.setValueAtTime(0.0001, startAtSec);
  gainNode.gain.exponentialRampToValueAtTime(peakGain, startAtSec + 0.03);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, startAtSec + durationSec);

  oscillator.connect(gainNode);
  gainNode.connect(ctx.destination);

  oscillator.start(startAtSec);
  oscillator.stop(startAtSec + durationSec + 0.03);
};

export const playGentleChime = (): boolean => {
  try {
    const ctx = resolveAudioContext();
    if (
      ctx === null ||
      typeof ctx.createOscillator !== 'function' ||
      typeof ctx.createGain !== 'function'
    ) {
      return false;
    }

    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      void ctx.resume().catch(() => undefined);
    }

    const startTime = Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;
    scheduleSineNote(ctx, 523.25, startTime, 0.08, 0.35);
    scheduleSineNote(ctx, 659.25, startTime + 0.14, 0.06, 0.42);
    return true;
  } catch {
    return false;
  }
};
