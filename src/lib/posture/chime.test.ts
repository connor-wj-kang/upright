import { afterEach, describe, expect, it, vi } from 'vitest';

import { playGentleChime } from './chime';

type AudioGlobalScope = {
  AudioContext?: unknown;
  webkitAudioContext?: unknown;
};

describe('playGentleChime', () => {
  const globalScope = globalThis as unknown as AudioGlobalScope;
  const originalAudioContext = globalScope.AudioContext;
  const originalWebkitAudioContext = globalScope.webkitAudioContext;

  afterEach(() => {
    globalScope.AudioContext = originalAudioContext;
    globalScope.webkitAudioContext = originalWebkitAudioContext;
  });

  it('is a safe no-op returning false when AudioContext is unavailable', () => {
    globalScope.AudioContext = undefined;
    globalScope.webkitAudioContext = undefined;

    expect(playGentleChime()).toBe(false);
  });

  it('schedules a soft two-tone sine chime and resumes suspended AudioContext', () => {
    const oscillators: Array<{
      connect: ReturnType<typeof vi.fn>;
      frequency: { setValueAtTime: ReturnType<typeof vi.fn> };
      start: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
      type: string;
    }> = [];
    const gains: Array<{
      connect: ReturnType<typeof vi.fn>;
      gain: {
        exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
        setValueAtTime: ReturnType<typeof vi.fn>;
      };
    }> = [];
    const resume = vi.fn(async () => undefined);

    class MockAudioContext {
      createGain = vi.fn(() => {
        const gainNode = {
          connect: vi.fn(),
          gain: {
            exponentialRampToValueAtTime: vi.fn(),
            setValueAtTime: vi.fn(),
          },
        };
        gains.push(gainNode);
        return gainNode;
      });
      createOscillator = vi.fn(() => {
        const osc = {
          connect: vi.fn(),
          frequency: { setValueAtTime: vi.fn() },
          start: vi.fn(),
          stop: vi.fn(),
          type: 'square',
        };
        oscillators.push(osc);
        return osc;
      });
      currentTime = 2;
      destination = {};
      resume = resume;
      state: AudioContextState = 'suspended';
    }

    globalScope.AudioContext = MockAudioContext;

    expect(playGentleChime()).toBe(true);
    expect(resume).toHaveBeenCalledTimes(1);
    expect(oscillators).toHaveLength(2);
    expect(gains).toHaveLength(2);
    expect(oscillators[0]?.type).toBe('sine');
    expect(oscillators[1]?.type).toBe('sine');
    expect(oscillators[0]?.start).toHaveBeenCalledWith(2);
    expect(oscillators[1]?.start).toHaveBeenCalledWith(2.14);
  });

  it('returns false gracefully when Web Audio throws', () => {
    class FailingAudioContext {
      constructor() {
        throw new Error('audio blocked');
      }
    }

    globalScope.AudioContext = FailingAudioContext;

    expect(playGentleChime()).toBe(false);
  });
});
