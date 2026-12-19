import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import CircularCalibrationOrb, {
  type CircularCalibrationOrbLabels,
} from './circular-calibration-orb';

const labels: CircularCalibrationOrbLabels = {
  calibratingAriaLabel: 'Calibrating neutral posture',
  doneAriaLabel: 'Calibration complete',
  idleAriaLabel: 'Calibration idle',
  secondsRemaining: '2s',
  videoAriaLabel: 'Calibration camera preview',
};

describe('CircularCalibrationOrb', () => {
  it('displays neutral icon and mounts zero video or canvas in idle phase', () => {
    const { container } = render(
      <CircularCalibrationOrb
        cameraStream={{} as MediaStream}
        labels={labels}
        phase="idle"
        progress={0}
      />,
    );

    expect(
      screen.getByRole('img', { name: 'Calibration idle' }),
    ).toHaveAttribute('data-phase', 'idle');
    expect(screen.getByTestId('calibration-idle-icon')).toBeVisible();
    expect(container.querySelector('video')).toBeNull();
    expect(container.querySelector('canvas')).toBeNull();
    expect(screen.queryByTestId('calibration-progress-arc')).toBeNull();
  });

  it('mounts mirrored video only during calibrating phase and unmounts it on done', () => {
    const fakeStream = { id: 'stream-1' } as unknown as MediaStream;
    const playMock = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined);

    const { container, rerender } = render(
      <CircularCalibrationOrb
        cameraStream={fakeStream}
        labels={labels}
        phase="calibrating"
        progress={45}
      />,
    );

    const progressbar = screen.getByRole('progressbar', {
      name: 'Calibrating neutral posture',
    });
    expect(progressbar).toHaveAttribute('aria-valuenow', '45');
    expect(screen.getByText('2s')).toBeVisible();
    expect(screen.getByTestId('calibration-progress-arc')).toHaveClass(
      'stroke-primary',
    );

    const video = container.querySelector('video');
    expect(video).not.toBeNull();
    expect(video).toHaveClass('-scale-x-100');
    expect(video?.srcObject).toBe(fakeStream);
    expect(container.querySelector('canvas')).toBeNull();
    expect(playMock).toHaveBeenCalledTimes(1);

    rerender(
      <CircularCalibrationOrb
        cameraStream={fakeStream}
        labels={labels}
        phase="done"
        progress={100}
      />,
    );

    expect(
      screen.getByRole('img', { name: 'Calibration complete' }),
    ).toHaveAttribute('data-phase', 'done');
    expect(container.querySelector('video')).toBeNull();
    expect(screen.getByTestId('calibration-done-icon')).toBeVisible();
    expect(screen.getByTestId('calibration-progress-arc')).toHaveClass(
      'stroke-emerald-500',
    );

    playMock.mockRestore();
  });

  it('shows neutral fallback icon during calibrating when cameraStream is null', () => {
    const { container } = render(
      <CircularCalibrationOrb
        cameraStream={null}
        labels={labels}
        phase="calibrating"
        progress={20}
      />,
    );

    expect(container.querySelector('video')).toBeNull();
    expect(screen.getByTestId('calibration-fallback-icon')).toBeVisible();
  });
});
