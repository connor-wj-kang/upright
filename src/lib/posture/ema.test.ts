// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  createLandmarkEmaFilter,
  MIN_EMA_ALPHA,
  normalizeEmaAlpha,
} from './ema';
import {
  DEFAULT_EMA_ALPHA,
  type NormalizedLandmark,
  POSE_LANDMARK_INDEX,
} from './types';

const createPoseArray = (
  overrides: Partial<Record<number, NormalizedLandmark>> = {},
): NormalizedLandmark[] => {
  const landmarks: NormalizedLandmark[] = Array.from({ length: 13 }, () => ({
    visibility: 0,
    x: 0,
    y: 0,
  }));
  for (const [indexString, landmark] of Object.entries(overrides)) {
    const index = Number(indexString);
    if (landmark !== undefined) {
      landmarks[index] = landmark;
    }
  }
  return landmarks;
};

describe('normalizeEmaAlpha', () => {
  it('validates and clamps alpha to (0, 1]', () => {
    expect(normalizeEmaAlpha(0.3)).toBe(0.3);
    expect(normalizeEmaAlpha(1)).toBe(1);
    expect(normalizeEmaAlpha(1.5)).toBe(1);
    expect(normalizeEmaAlpha(0)).toBe(MIN_EMA_ALPHA);
    expect(normalizeEmaAlpha(-0.4)).toBe(MIN_EMA_ALPHA);
    expect(normalizeEmaAlpha(Number.NaN)).toBe(DEFAULT_EMA_ALPHA);
    expect(normalizeEmaAlpha(Number.POSITIVE_INFINITY)).toBe(DEFAULT_EMA_ALPHA);
  });
});

describe('createLandmarkEmaFilter', () => {
  it('initializes with default alpha and applies EMA independently per landmark', () => {
    const filter = createLandmarkEmaFilter();
    expect(filter.getAlpha()).toBe(DEFAULT_EMA_ALPHA);

    const frame1 = createPoseArray({
      [POSE_LANDMARK_INDEX.LEFT_EAR]: { visibility: 0.85, x: 0.6, y: 0.3 },
      [POSE_LANDMARK_INDEX.LEFT_SHOULDER]: { visibility: 0.95, x: 0.7, y: 0.6 },
      [POSE_LANDMARK_INDEX.NOSE]: { visibility: 0.9, x: 0.5, y: 0.3 },
      [POSE_LANDMARK_INDEX.RIGHT_EAR]: { visibility: 0.85, x: 0.4, y: 0.3 },
      [POSE_LANDMARK_INDEX.RIGHT_SHOULDER]: {
        visibility: 0.95,
        x: 0.3,
        y: 0.6,
      },
    });

    const first = filter.update(frame1);
    expect(first.nose).toEqual({ visibility: 0.9, x: 0.5, y: 0.3 });
    expect(first.leftEar).toEqual({ visibility: 0.85, x: 0.6, y: 0.3 });
    expect(first.rightEar).toEqual({ visibility: 0.85, x: 0.4, y: 0.3 });
    expect(first.leftShoulder).toEqual({ visibility: 0.95, x: 0.7, y: 0.6 });
    expect(first.rightShoulder).toEqual({ visibility: 0.95, x: 0.3, y: 0.6 });

    const frame2 = createPoseArray({
      [POSE_LANDMARK_INDEX.LEFT_EAR]: { visibility: 0.8, x: 0.7, y: 0.4 },
      [POSE_LANDMARK_INDEX.LEFT_SHOULDER]: { visibility: 0.9, x: 0.8, y: 0.7 },
      [POSE_LANDMARK_INDEX.NOSE]: { visibility: 0.92, x: 0.6, y: 0.4 },
      [POSE_LANDMARK_INDEX.RIGHT_EAR]: { visibility: 0.8, x: 0.3, y: 0.4 },
      [POSE_LANDMARK_INDEX.RIGHT_SHOULDER]: {
        visibility: 0.9,
        x: 0.2,
        y: 0.7,
      },
    });

    const second = filter.update(frame2);
    expect(second.nose?.x).toBeCloseTo(0.3 * 0.6 + 0.7 * 0.5, 10);
    expect(second.nose?.y).toBeCloseTo(0.3 * 0.4 + 0.7 * 0.3, 10);
    expect(second.nose?.visibility).toBe(0.92);
    expect(second.leftEar?.x).toBeCloseTo(0.3 * 0.7 + 0.7 * 0.6, 10);
    expect(second.rightShoulder?.x).toBeCloseTo(0.3 * 0.2 + 0.7 * 0.3, 10);
  });

  it('clears all history on reset so the next frame initializes cleanly', () => {
    const filter = createLandmarkEmaFilter(0.25);

    filter.update(
      createPoseArray({
        [POSE_LANDMARK_INDEX.NOSE]: { visibility: 0.9, x: 0.1, y: 0.1 },
      }),
    );

    filter.reset();

    const afterReset = filter.update(
      createPoseArray({
        [POSE_LANDMARK_INDEX.NOSE]: { visibility: 0.9, x: 0.8, y: 0.9 },
      }),
    );
    expect(afterReset.nose).toEqual({ visibility: 0.9, x: 0.8, y: 0.9 });
  });

  it('resets an occluded ear entry on re-entry without dragging from stale coordinates', () => {
    const filter = createLandmarkEmaFilter(0.3);

    filter.update(
      createPoseArray({
        [POSE_LANDMARK_INDEX.LEFT_EAR]: { visibility: 0.9, x: 0.6, y: 0.3 },
        [POSE_LANDMARK_INDEX.NOSE]: { visibility: 0.9, x: 0.5, y: 0.3 },
        [POSE_LANDMARK_INDEX.RIGHT_EAR]: { visibility: 0.9, x: 0.4, y: 0.3 },
      }),
    );

    const occludedFrame = filter.update(
      createPoseArray({
        [POSE_LANDMARK_INDEX.LEFT_EAR]: { visibility: 0.2, x: 0.62, y: 0.31 },
        [POSE_LANDMARK_INDEX.NOSE]: { visibility: 0.9, x: 0.52, y: 0.3 },
        [POSE_LANDMARK_INDEX.RIGHT_EAR]: { visibility: 0.9, x: 0.42, y: 0.3 },
      }),
    );

    expect(occludedFrame.leftEar).toBeNull();
    expect(occludedFrame.rightEar?.x).toBeCloseTo(0.3 * 0.42 + 0.7 * 0.4, 10);

    const reappearedFrame = filter.update(
      createPoseArray({
        [POSE_LANDMARK_INDEX.LEFT_EAR]: { visibility: 0.88, x: 0.78, y: 0.45 },
        [POSE_LANDMARK_INDEX.NOSE]: { visibility: 0.9, x: 0.52, y: 0.3 },
        [POSE_LANDMARK_INDEX.RIGHT_EAR]: { visibility: 0.9, x: 0.42, y: 0.3 },
      }),
    );

    expect(reappearedFrame.leftEar).toEqual({
      visibility: 0.88,
      x: 0.78,
      y: 0.45,
    });
    expect(reappearedFrame.rightEar?.x).toBeCloseTo(
      0.3 * 0.42 + 0.7 * (0.3 * 0.42 + 0.7 * 0.4),
      10,
    );
  });

  it('supports live alpha updates and handles null/invalid frames safely', () => {
    const filter = createLandmarkEmaFilter(0.2);
    filter.setAlpha(0.5);
    expect(filter.getAlpha()).toBe(0.5);

    filter.update(
      createPoseArray({
        [POSE_LANDMARK_INDEX.NOSE]: { visibility: 0.9, x: 0.4, y: 0.4 },
      }),
    );

    const smoothed = filter.update(
      createPoseArray({
        [POSE_LANDMARK_INDEX.NOSE]: { visibility: 0.9, x: 0.6, y: 0.6 },
      }),
    );
    expect(smoothed.nose).toEqual({ visibility: 0.9, x: 0.5, y: 0.5 });

    const empty = filter.update(null);
    expect(empty).toEqual({
      leftEar: null,
      leftShoulder: null,
      nose: null,
      rightEar: null,
      rightShoulder: null,
    });

    const nonFinite = filter.update(
      createPoseArray({
        [POSE_LANDMARK_INDEX.NOSE]: {
          visibility: 0.9,
          x: Number.NaN,
          y: 0.4,
        },
      }),
    );
    expect(nonFinite.nose).toBeNull();
  });
});
