import {
  DEFAULT_EMA_ALPHA,
  DEFAULT_MIN_VISIBILITY,
  type NormalizedLandmark,
  type Point2D,
  POSE_LANDMARK_INDEX,
  type TrackedLandmark,
  type TrackedLandmarkKey,
  type TrackedLandmarks,
} from './types';

export const MIN_EMA_ALPHA = 1e-3;

export type LandmarkEmaFilter = {
  getAlpha: () => number;
  reset: () => void;
  setAlpha: (alpha: number) => void;
  update: (
    rawLandmarks: null | readonly NormalizedLandmark[] | undefined,
    minVisibility?: number,
  ) => TrackedLandmarks;
};

type LandmarkEmaState = Record<TrackedLandmarkKey, null | Point2D>;

const createEmptyState = (): LandmarkEmaState => ({
  leftEar: null,
  leftShoulder: null,
  nose: null,
  rightEar: null,
  rightShoulder: null,
});

export const normalizeEmaAlpha = (alpha: number): number => {
  if (!Number.isFinite(alpha)) {
    return DEFAULT_EMA_ALPHA;
  }
  if (alpha <= 0) {
    return MIN_EMA_ALPHA;
  }
  if (alpha > 1) {
    return 1;
  }
  return alpha;
};

const isVisibleRawLandmark = (
  landmark: NormalizedLandmark | undefined,
  minVisibility: number,
): landmark is NormalizedLandmark => {
  if (landmark === undefined) {
    return false;
  }
  const visibility = landmark.visibility ?? 0;
  return (
    Number.isFinite(landmark.x) &&
    Number.isFinite(landmark.y) &&
    Number.isFinite(visibility) &&
    visibility >= minVisibility
  );
};

export const createLandmarkEmaFilter = (
  initialAlpha: number = DEFAULT_EMA_ALPHA,
): LandmarkEmaFilter => {
  let alpha = normalizeEmaAlpha(initialAlpha);
  let state = createEmptyState();

  const updateKey = (
    key: TrackedLandmarkKey,
    rawLandmark: NormalizedLandmark | undefined,
    minVisibility: number,
  ): null | TrackedLandmark => {
    if (!isVisibleRawLandmark(rawLandmark, minVisibility)) {
      state[key] = null;
      return null;
    }

    const previous = state[key];
    const nextPoint: Point2D =
      previous === null
        ? { x: rawLandmark.x, y: rawLandmark.y }
        : {
            x: alpha * rawLandmark.x + (1 - alpha) * previous.x,
            y: alpha * rawLandmark.y + (1 - alpha) * previous.y,
          };

    state[key] = nextPoint;
    return {
      visibility: rawLandmark.visibility ?? 0,
      x: nextPoint.x,
      y: nextPoint.y,
    };
  };

  return {
    getAlpha: () => alpha,
    reset: () => {
      state = createEmptyState();
    },
    setAlpha: (nextAlpha: number) => {
      alpha = normalizeEmaAlpha(nextAlpha);
    },
    update: (
      rawLandmarks: null | readonly NormalizedLandmark[] | undefined,
      minVisibility: number = DEFAULT_MIN_VISIBILITY,
    ): TrackedLandmarks => ({
      leftEar: updateKey(
        'leftEar',
        rawLandmarks?.[POSE_LANDMARK_INDEX.LEFT_EAR],
        minVisibility,
      ),
      leftShoulder: updateKey(
        'leftShoulder',
        rawLandmarks?.[POSE_LANDMARK_INDEX.LEFT_SHOULDER],
        minVisibility,
      ),
      nose: updateKey(
        'nose',
        rawLandmarks?.[POSE_LANDMARK_INDEX.NOSE],
        minVisibility,
      ),
      rightEar: updateKey(
        'rightEar',
        rawLandmarks?.[POSE_LANDMARK_INDEX.RIGHT_EAR],
        minVisibility,
      ),
      rightShoulder: updateKey(
        'rightShoulder',
        rawLandmarks?.[POSE_LANDMARK_INDEX.RIGHT_SHOULDER],
        minVisibility,
      ),
    }),
  };
};
