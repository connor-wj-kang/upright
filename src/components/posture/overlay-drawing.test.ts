import { describe, expect, it, vi } from 'vitest';

import type { TrackedLandmarks } from '@/lib/posture/types';

import {
  drawPostureOverlay,
  mapNormalizedPointToCanvas,
} from './overlay-drawing';

const createMockContext = () => {
  const arc = vi.fn();
  const clearRect = vi.fn();
  const moveTo = vi.fn();
  const ctx = {
    arc,
    beginPath: vi.fn(),
    clearRect,
    fill: vi.fn(),
    fillStyle: '',
    lineCap: 'butt',
    lineTo: vi.fn(),
    lineWidth: 1,
    moveTo,
    restore: vi.fn(),
    save: vi.fn(),
    setLineDash: vi.fn(),
    stroke: vi.fn(),
    strokeStyle: '',
  } as unknown as CanvasRenderingContext2D;

  return { arc, clearRect, ctx, moveTo };
};

describe('overlay drawing', () => {
  it('mirrors x coordinates and projects object-cover crops accurately', () => {
    expect(
      mapNormalizedPointToCanvas(
        { x: 0.25, y: 0.5 },
        {
          canvasHeight: 300,
          canvasWidth: 400,
          videoHeight: 480,
          videoWidth: 640,
        },
      ),
    ).toEqual({ x: 300, y: 150 });

    const widescreenPoint = mapNormalizedPointToCanvas(
      { x: 0.5, y: 0.5 },
      {
        canvasHeight: 300,
        canvasWidth: 400,
        videoHeight: 720,
        videoWidth: 1280,
      },
    );
    expect(widescreenPoint).toEqual({ x: 200, y: 150 });

    const leftEdgeWidescreen = mapNormalizedPointToCanvas(
      { x: 1, y: 0 },
      {
        canvasHeight: 300,
        canvasWidth: 400,
        videoHeight: 720,
        videoWidth: 1280,
      },
    );
    expect(leftEdgeWidescreen.x).toBeLessThan(0);
    expect(leftEdgeWidescreen.y).toBe(0);
  });

  it('draws guides and landmark dots for visible points and clears when landmarks are null', () => {
    const { arc, clearRect, ctx, moveTo } = createMockContext();
    const dimensions = {
      canvasHeight: 300,
      canvasWidth: 400,
      videoHeight: 480,
      videoWidth: 640,
    };

    drawPostureOverlay(ctx, null, 'stopped', dimensions);
    expect(clearRect).toHaveBeenCalledWith(0, 0, 400, 300);
    expect(arc).not.toHaveBeenCalled();

    const landmarks: TrackedLandmarks = {
      leftEar: { visibility: 0.9, x: 0.42, y: 0.3 },
      leftShoulder: { visibility: 0.95, x: 0.35, y: 0.65 },
      nose: { visibility: 0.99, x: 0.5, y: 0.32 },
      rightEar: { visibility: 0.9, x: 0.58, y: 0.3 },
      rightShoulder: { visibility: 0.95, x: 0.65, y: 0.65 },
    };

    drawPostureOverlay(ctx, landmarks, 'good', dimensions);
    expect(arc).toHaveBeenCalledTimes(5);
    expect(moveTo).toHaveBeenCalledTimes(3);
  });
});
