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
