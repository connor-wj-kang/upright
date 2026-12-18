import type { PostureState } from '@/lib/posture';
import type { CameraDeviceOption } from '@/stores/use-posture-store';

const SYSTEM_DEFAULT_CAMERA_VALUE = '__system_default__';

export const toCameraSelectValue = (deviceId: string): string =>
  deviceId.length > 0 ? deviceId : SYSTEM_DEFAULT_CAMERA_VALUE;

export const fromCameraSelectValue = (value: string): string =>
  value === SYSTEM_DEFAULT_CAMERA_VALUE ? '' : value;

export const toCameraSelectItems = (
  cameras: readonly CameraDeviceOption[],
  defaultLabel: string,
): Array<{ label: string; value: string }> => [
  {
    label: defaultLabel,
    value: SYSTEM_DEFAULT_CAMERA_VALUE,
  },
  ...cameras.map((camera) => ({
    label: camera.label,
    value: camera.deviceId,
  })),
];

export const getPostureStatusDotClass = (state: PostureState): string => {
  switch (state) {
    case 'bad':
    case 'error':
      return 'bg-destructive';
    case 'calibrating':
    case 'warning':
      return 'bg-amber-500';
    case 'good':
      return 'bg-emerald-500';
    case 'idle':
    case 'initializing':
    case 'uncalibrated':
      return 'bg-muted-foreground';
    case 'stopped':
      return 'bg-muted-foreground/50';
  }
};

export const getPostureBadgeClass = (state: PostureState): string => {
  switch (state) {
    case 'bad':
    case 'error':
      return 'border-destructive/30 bg-destructive/10 text-destructive';
    case 'calibrating':
    case 'warning':
      return 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400';
    case 'good':
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400';
    case 'idle':
    case 'initializing':
    case 'stopped':
    case 'uncalibrated':
      return 'border-border bg-secondary text-secondary-foreground';
  }
};
