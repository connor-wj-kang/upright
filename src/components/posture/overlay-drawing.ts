import type {
  Point2D,
  PostureState,
  TrackedLandmarks,
} from '@/lib/posture/types';

export type OverlayViewportDimensions = {
  canvasHeight: number;
  canvasWidth: number;
  videoHeight: number;
  videoWidth: number;
};

type OverlayPalette = {
  guideStroke: string;
  pointFill: string;
  pointStroke: string;
};

const STATE_PALETTES: Record<PostureState, OverlayPalette> = {
  bad: {
    guideStroke: 'rgba(239, 68, 68, 0.85)',
    pointFill: 'rgba(239, 68, 68, 0.95)',
    pointStroke: 'rgba(255, 255, 255, 0.95)',
  },
  calibrating: {
    guideStroke: 'rgba(245, 158, 11, 0.85)',
    pointFill: 'rgba(245, 158, 11, 0.95)',
    pointStroke: 'rgba(255, 255, 255, 0.95)',
  },
  error: {
    guideStroke: 'rgba(148, 163, 184, 0.6)',
    pointFill: 'rgba(148, 163, 184, 0.85)',
    pointStroke: 'rgba(255, 255, 255, 0.9)',
  },
  good: {
    guideStroke: 'rgba(16, 185, 129, 0.85)',
    pointFill: 'rgba(16, 185, 129, 0.95)',
    pointStroke: 'rgba(255, 255, 255, 0.95)',
  },
  idle: {
    guideStroke: 'rgba(148, 163, 184, 0.65)',
    pointFill: 'rgba(148, 163, 184, 0.85)',
    pointStroke: 'rgba(255, 255, 255, 0.9)',
  },
  initializing: {
    guideStroke: 'rgba(148, 163, 184, 0.6)',
    pointFill: 'rgba(148, 163, 184, 0.85)',
    pointStroke: 'rgba(255, 255, 255, 0.9)',
  },
  stopped: {
    guideStroke: 'rgba(148, 163, 184, 0.6)',
    pointFill: 'rgba(148, 163, 184, 0.85)',
    pointStroke: 'rgba(255, 255, 255, 0.9)',
  },
  uncalibrated: {
    guideStroke: 'rgba(255, 255, 255, 0.8)',
    pointFill: 'rgba(255, 255, 255, 0.95)',
    pointStroke: 'rgba(24, 24, 27, 0.8)',
  },
  warning: {
    guideStroke: 'rgba(245, 158, 11, 0.9)',
    pointFill: 'rgba(245, 158, 11, 0.95)',
    pointStroke: 'rgba(255, 255, 255, 0.95)',
  },
};

export const mapNormalizedPointToCanvas = (
  point: Point2D,
  dimensions: OverlayViewportDimensions,
): Point2D => {
  const { canvasHeight, canvasWidth, videoHeight, videoWidth } = dimensions;
  const mirroredX = 1 - point.x;

  if (
    canvasWidth <= 0 ||
    canvasHeight <= 0 ||
    videoWidth <= 0 ||
    videoHeight <= 0
  ) {
    return {
      x: mirroredX * Math.max(0, canvasWidth),
      y: point.y * Math.max(0, canvasHeight),
    };
  }

  // WHY: Project normalized video landmarks onto an object-cover canvas so guides stay aligned for both 4:3 and 16:9 cameras.
  const scale = Math.max(canvasWidth / videoWidth, canvasHeight / videoHeight);
  const renderedWidth = videoWidth * scale;
  const renderedHeight = videoHeight * scale;
  const offsetX = (canvasWidth - renderedWidth) / 2;
  const offsetY = (canvasHeight - renderedHeight) / 2;

  return {
    x: offsetX + mirroredX * renderedWidth,
    y: offsetY + point.y * renderedHeight,
  };
};

const drawSegment = (
  ctx: CanvasRenderingContext2D,
  from: Point2D,
  to: Point2D,
  dashed = false,
): void => {
  ctx.save();
  if (dashed) {
    ctx.setLineDash([5, 5]);
  }
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.restore();
};

const drawLandmarkDot = (
  ctx: CanvasRenderingContext2D,
  point: Point2D,
  palette: OverlayPalette,
  radius: number,
): void => {
  ctx.beginPath();
  ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = palette.pointFill;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.pointStroke;
  ctx.stroke();
};

export const drawPostureOverlay = (
  ctx: CanvasRenderingContext2D,
  landmarks: null | TrackedLandmarks,
  state: PostureState,
  dimensions: OverlayViewportDimensions,
): void => {
  const { canvasHeight, canvasWidth } = dimensions;
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  if (!landmarks || canvasWidth <= 0 || canvasHeight <= 0) {
    return;
  }

  const palette = STATE_PALETTES[state];
  const nose = landmarks.nose
    ? mapNormalizedPointToCanvas(landmarks.nose, dimensions)
    : null;
  const leftEar = landmarks.leftEar
    ? mapNormalizedPointToCanvas(landmarks.leftEar, dimensions)
    : null;
  const rightEar = landmarks.rightEar
    ? mapNormalizedPointToCanvas(landmarks.rightEar, dimensions)
    : null;
  const leftShoulder = landmarks.leftShoulder
    ? mapNormalizedPointToCanvas(landmarks.leftShoulder, dimensions)
    : null;
  const rightShoulder = landmarks.rightShoulder
    ? mapNormalizedPointToCanvas(landmarks.rightShoulder, dimensions)
    : null;

  ctx.save();
  ctx.strokeStyle = palette.guideStroke;
  ctx.lineCap = 'round';
  ctx.lineWidth = 2;

  if (leftShoulder && rightShoulder) {
    drawSegment(ctx, leftShoulder, rightShoulder);

    if (nose) {
      const shoulderMid: Point2D = {
        x: (leftShoulder.x + rightShoulder.x) / 2,
        y: (leftShoulder.y + rightShoulder.y) / 2,
      };
      drawSegment(ctx, nose, shoulderMid, true);
    }
  }

  if (leftEar && rightEar) {
    drawSegment(ctx, leftEar, rightEar, true);
  }

  if (leftShoulder) {
    drawLandmarkDot(ctx, leftShoulder, palette, 5);
  }
  if (rightShoulder) {
    drawLandmarkDot(ctx, rightShoulder, palette, 5);
  }
  if (leftEar) {
    drawLandmarkDot(ctx, leftEar, palette, 4);
  }
  if (rightEar) {
    drawLandmarkDot(ctx, rightEar, palette, 4);
  }
  if (nose) {
    drawLandmarkDot(ctx, nose, palette, 5.5);
  }

  ctx.restore();
};
