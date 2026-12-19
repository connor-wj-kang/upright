// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { createPostureStateMachine } from './state-machine';
import {
  type NormalizedLandmark,
  POSE_LANDMARK_INDEX,
  POSTURE_SENSITIVITY_PRESETS,
} from './types';

type PoseOptions = {
  earHalfWidth?: number;
  earTiltY?: number;
  leftEarVisibility?: number;
  noseVisibility?: number;
  noseY?: number;
  rightEarVisibility?: number;
  shoulderHalfWidth?: number;
  shoulderTiltY?: number;
  shoulderY?: number;
};

const buildPose = (options: PoseOptions = {}): NormalizedLandmark[] => {
  const {
    earHalfWidth = 0.08,
    earTiltY = 0,
    leftEarVisibility = 0.95,
    noseVisibility = 0.95,
    noseY = 0.35,
    rightEarVisibility = 0.95,
    shoulderHalfWidth = 0.2,
    shoulderTiltY = 0,
    shoulderY = 0.7,
  } = options;

  const landmarks: NormalizedLandmark[] = Array.from({ length: 13 }, () => ({
    visibility: 0,
    x: 0,
    y: 0,
  }));
  landmarks[POSE_LANDMARK_INDEX.NOSE] = {
    visibility: noseVisibility,
    x: 0.5,
    y: noseY,
  };
  landmarks[POSE_LANDMARK_INDEX.LEFT_EAR] = {
    visibility: leftEarVisibility,
    x: 0.5 + earHalfWidth,
    y: noseY - 0.02 + earTiltY,
  };
  landmarks[POSE_LANDMARK_INDEX.RIGHT_EAR] = {
    visibility: rightEarVisibility,
    x: 0.5 - earHalfWidth,
    y: noseY - 0.02 - earTiltY,
  };
  landmarks[POSE_LANDMARK_INDEX.LEFT_SHOULDER] = {
    visibility: 0.95,
    x: 0.5 + shoulderHalfWidth,
    y: shoulderY + shoulderTiltY,
  };
  landmarks[POSE_LANDMARK_INDEX.RIGHT_SHOULDER] = {
    visibility: 0.95,
    x: 0.5 - shoulderHalfWidth,
    y: shoulderY - shoulderTiltY,
  };
  return landmarks;
};

const calibrateMachine = (
  machine: ReturnType<typeof createPostureStateMachine>,
  startAtMs = 1000,
  pose: NormalizedLandmark[] = buildPose(),
) => {
  machine.setState('initializing', startAtMs - 400);
  machine.setState('uncalibrated', startAtMs - 200);
  machine.startCalibration(startAtMs);

  let lastResult = machine.processFrame(pose, startAtMs);
  for (let offset = 200; offset <= 3000; offset += 200) {
    lastResult = machine.processFrame(pose, startAtMs + offset);
  }
  return lastResult;
};

describe('createPostureStateMachine', () => {
  it('follows lifecycle transitions and ignores frames while stopped, initializing, or errored', () => {
    const machine = createPostureStateMachine();
    expect(machine.getSnapshot().state).toBe('stopped');

    expect(machine.processFrame(buildPose(), 100).events).toEqual([]);
    expect(machine.getSnapshot().landmarks).toBeNull();
    expect(machine.startCalibration(120).snapshot.state).toBe('stopped');

    const init = machine.setState('initializing', 200);
    expect(init.snapshot.state).toBe('initializing');
    expect(init.events).toEqual([
      {
        from: 'stopped',
        timestampMs: 200,
        to: 'initializing',
        type: 'state-change',
      },
    ]);
    expect(
      machine.processFrame(buildPose(), 250).snapshot.landmarks,
    ).toBeNull();

    const ready = machine.setState('uncalibrated', 300);
    expect(ready.snapshot.state).toBe('uncalibrated');

    const framing = machine.processFrame(buildPose(), 400);
    expect(framing.snapshot.state).toBe('uncalibrated');
    expect(framing.snapshot.hasCorePresence).toBe(true);
    expect(framing.snapshot.hasEarPresence).toBe(true);
    expect(framing.snapshot.landmarks?.nose).not.toBeNull();
    expect(framing.snapshot.metrics).not.toBeNull();

    const errored = machine.setError('Camera denied', 500);
    expect(errored.snapshot.state).toBe('error');
    expect(errored.snapshot.errorMessage).toBe('Camera denied');
    expect(errored.events).toEqual([
      {
        from: 'uncalibrated',
        timestampMs: 500,
        to: 'error',
        type: 'state-change',
      },
      {
        message: 'Camera denied',
        timestampMs: 500,
        type: 'error',
      },
    ]);
    expect(machine.processFrame(buildPose(), 600).snapshot.state).toBe('error');

    const stopped = machine.stop(700);
    expect(stopped.snapshot.state).toBe('stopped');
    expect(stopped.snapshot.errorMessage).toBeNull();
  });

  it('completes 3s calibration into good and handles calibration timeout cleanly', () => {
    const machine = createPostureStateMachine({ emaAlpha: 1 });
    const calibrated = calibrateMachine(machine, 1000);

    expect(calibrated.snapshot.state).toBe('good');
    expect(calibrated.snapshot.calibrationProgress).toBe(1);
    expect(calibrated.snapshot.baseline).not.toBeNull();
    expect(calibrated.events.map((event) => event.type)).toEqual([
      'state-change',
      'calibration-complete',
    ]);

    const timeoutMachine = createPostureStateMachine();
    timeoutMachine.setInitializing(0);
    timeoutMachine.resetToUncalibrated(100);
    timeoutMachine.startCalibration(200);
    timeoutMachine.processFrame(null, 5000);
    const failed = timeoutMachine.processFrame(null, 10_200);

    expect(failed.snapshot.state).toBe('uncalibrated');
    expect(failed.snapshot.baseline).toBeNull();
    expect(failed.events).toEqual([
      {
        from: 'calibrating',
        timestampMs: 10_200,
        to: 'uncalibrated',
        type: 'state-change',
      },
      {
        reason: 'timeout',
        timestampMs: 10_200,
        type: 'calibration-failed',
      },
    ]);
  });

  it('enforces the 8s grace period, episode bad-posture, repeat reminders, and posture-recovered', () => {
    const machine = createPostureStateMachine({
      emaAlpha: 1,
      gracePeriodMs: 8000,
      reminderCooldownMs: 60_000,
    });
    calibrateMachine(machine, 0);

    const upright = buildPose();
    const slouched = buildPose({ noseY: 0.45 });

    const warningStart = machine.processFrame(slouched, 5000);
    expect(warningStart.snapshot.state).toBe('warning');
    expect(warningStart.snapshot.activeViolations).toEqual(['slouch']);
    expect(warningStart.snapshot.graceElapsedMs).toBe(0);
    expect(warningStart.snapshot.graceRemainingMs).toBe(8000);
    expect(warningStart.events).toEqual([
      {
        from: 'good',
        timestampMs: 5000,
        to: 'warning',
        type: 'state-change',
      },
    ]);

    const warningMid = machine.processFrame(slouched, 9000);
    expect(warningMid.snapshot.state).toBe('warning');
    expect(warningMid.snapshot.graceElapsedMs).toBe(4000);
    expect(warningMid.snapshot.graceRemainingMs).toBe(4000);
    expect(warningMid.events).toEqual([]);

    const badEnter = machine.processFrame(slouched, 13_000);
    expect(badEnter.snapshot.state).toBe('bad');
    expect(badEnter.snapshot.graceRemainingMs).toBe(0);
    expect(badEnter.snapshot.badDurationMs).toBe(0);
    expect(badEnter.events).toEqual([
      {
        from: 'warning',
        timestampMs: 13_000,
        to: 'bad',
        type: 'state-change',
      },
      {
        isReminder: false,
        timestampMs: 13_000,
        type: 'bad-posture',
        violations: ['slouch'],
      },
    ]);

    const beforeCooldown = machine.processFrame(slouched, 72_800);
    expect(beforeCooldown.snapshot.state).toBe('bad');
    expect(beforeCooldown.snapshot.badDurationMs).toBe(59_800);
    expect(beforeCooldown.events).toEqual([]);

    const reminder = machine.processFrame(slouched, 73_000);
    expect(reminder.snapshot.state).toBe('bad');
    expect(reminder.events).toEqual([
      {
        isReminder: true,
        timestampMs: 73_000,
        type: 'bad-posture',
        violations: ['slouch'],
      },
    ]);

    const recovered = machine.processFrame(upright, 78_000);
    expect(recovered.snapshot.state).toBe('good');
    expect(recovered.snapshot.activeViolations).toEqual([]);
    expect(recovered.snapshot.badDurationMs).toBe(0);
    expect(recovered.events).toEqual([
      {
        from: 'bad',
        timestampMs: 78_000,
        to: 'good',
        type: 'state-change',
      },
      {
        durationMs: 65_000,
        timestampMs: 78_000,
        type: 'posture-recovered',
      },
    ]);
  });

  it('recovers immediately from warning without emitting bad-posture or posture-recovered', () => {
    const machine = createPostureStateMachine({ emaAlpha: 1 });
    calibrateMachine(machine, 0);

    machine.processFrame(buildPose({ noseY: 0.45 }), 5000);
    expect(machine.getSnapshot().state).toBe('warning');

    const recovered = machine.processFrame(buildPose(), 7000);
    expect(recovered.snapshot.state).toBe('good');
    expect(recovered.snapshot.graceElapsedMs).toBe(0);
    expect(recovered.events).toEqual([
      {
        from: 'warning',
        timestampMs: 7000,
        to: 'good',
        type: 'state-change',
      },
    ]);
  });

  it('supports zero grace period and disabled repeat reminders', () => {
    const machine = createPostureStateMachine({
      emaAlpha: 1,
      gracePeriodMs: 0,
      reminderCooldownMs: 0,
    });
    calibrateMachine(machine, 0);

    const immediateBad = machine.processFrame(buildPose({ noseY: 0.45 }), 5000);
    expect(immediateBad.snapshot.state).toBe('bad');
    expect(immediateBad.events).toEqual([
      {
        from: 'good',
        timestampMs: 5000,
        to: 'bad',
        type: 'state-change',
      },
      {
        isReminder: false,
        timestampMs: 5000,
        type: 'bad-posture',
        violations: ['slouch'],
      },
    ]);

    const muchLater = machine.processFrame(buildPose({ noseY: 0.45 }), 300_000);
    expect(muchLater.snapshot.state).toBe('bad');
    expect(muchLater.events).toEqual([]);
  });

  it('holds state during transient <1s flicker without resetting grace, and enters idle at >=1s with EMA reset on return', () => {
    const machine = createPostureStateMachine({
      emaAlpha: 0.3,
      gracePeriodMs: 8000,
      idleDebounceMs: 1000,
    });
    calibrateMachine(machine, 0);

    const slouched = buildPose({ noseY: 0.52 });
    let warningTime = 4000;
    for (let t = 4000; t <= 5000; t += 200) {
      const step = machine.processFrame(slouched, t);
      if (step.snapshot.state === 'warning') {
        warningTime = t;
        break;
      }
    }
    expect(machine.getSnapshot().state).toBe('warning');

    const flicker1 = machine.processFrame(null, warningTime + 2000);
    expect(flicker1.snapshot.state).toBe('warning');
    expect(flicker1.snapshot.hasCorePresence).toBe(false);

    const flicker2 = machine.processFrame(null, warningTime + 2800);
    expect(flicker2.snapshot.state).toBe('warning');

    const resumed = machine.processFrame(slouched, warningTime + 3000);
    expect(resumed.snapshot.state).toBe('warning');
    expect(resumed.snapshot.graceElapsedMs).toBe(3000);
    expect(resumed.snapshot.graceRemainingMs).toBe(5000);

    machine.processFrame(null, warningTime + 4000);
    const enteredIdle = machine.processFrame(null, warningTime + 5000);
    expect(enteredIdle.snapshot.state).toBe('idle');
    expect(enteredIdle.snapshot.activeViolations).toEqual([]);
    expect(enteredIdle.snapshot.graceElapsedMs).toBe(0);
    expect(enteredIdle.events).toEqual([
      {
        from: 'warning',
        timestampMs: warningTime + 5000,
        to: 'idle',
        type: 'state-change',
      },
    ]);

    const freshUpright = buildPose({ noseY: 0.35 });
    const returned = machine.processFrame(freshUpright, warningTime + 20_000);
    expect(returned.snapshot.state).toBe('good');
    expect(returned.snapshot.landmarks?.nose?.y).toBeCloseTo(0.35, 10);
    expect(returned.events).toEqual([
      {
        from: 'idle',
        timestampMs: warningTime + 20_000,
        to: 'good',
        type: 'state-change',
      },
    ]);
  });

  it('transitions directly from idle to warning if posture violates on return and never emits posture-recovered when leaving bad to idle', () => {
    const machine = createPostureStateMachine({
      emaAlpha: 1,
      gracePeriodMs: 2000,
      idleDebounceMs: 1000,
    });
    calibrateMachine(machine, 0);

    const slouched = buildPose({ noseY: 0.45 });
    machine.processFrame(slouched, 5000);
    machine.processFrame(slouched, 7000);
    expect(machine.getSnapshot().state).toBe('bad');

    machine.processFrame(null, 8000);
    const toIdle = machine.processFrame(null, 9000);
    expect(toIdle.snapshot.state).toBe('idle');
    expect(toIdle.events).toEqual([
      {
        from: 'bad',
        timestampMs: 9000,
        to: 'idle',
        type: 'state-change',
      },
    ]);

    const returnSlouched = machine.processFrame(slouched, 15_000);
    expect(returnSlouched.snapshot.state).toBe('warning');
    expect(returnSlouched.snapshot.graceRemainingMs).toBe(2000);
    expect(returnSlouched.events).toEqual([
      {
        from: 'idle',
        timestampMs: 15_000,
        to: 'warning',
        type: 'state-change',
      },
    ]);
  });

  it('keeps monitoring with degraded ear tracking when one ear is occluded', () => {
    const machine = createPostureStateMachine({ emaAlpha: 1 });
    calibrateMachine(machine, 0);

    const earOccludedTorsoClose = buildPose({
      leftEarVisibility: 0.2,
      noseY: 0.7 - 0.35 * 1.25,
      shoulderHalfWidth: 0.25,
    });
    const result = machine.processFrame(earOccludedTorsoClose, 5000);

    expect(result.snapshot.hasCorePresence).toBe(true);
    expect(result.snapshot.hasEarPresence).toBe(false);
    expect(result.snapshot.state).toBe('warning');
    expect(result.snapshot.activeViolations).toEqual(['forward-head']);
    expect(result.snapshot.metrics?.earWidth).toBeNull();
    expect(result.snapshot.metrics?.headTiltDeg).toBeNull();
  });

  it('applies live updateConfig changes to thresholds, gracePeriodMs, and emaAlpha', () => {
    const machine = createPostureStateMachine({
      emaAlpha: 1,
      gracePeriodMs: 8000,
      thresholds: POSTURE_SENSITIVITY_PRESETS.relaxed,
    });
    calibrateMachine(machine, 0);

    const mildSlouch = buildPose({ noseY: 0.4 });
    expect(machine.processFrame(mildSlouch, 5000).snapshot.state).toBe('good');

    machine.updateConfig({
      gracePeriodMs: 4000,
      thresholds: POSTURE_SENSITIVITY_PRESETS.strict,
    });

    const stricter = machine.processFrame(mildSlouch, 6000);
    expect(stricter.snapshot.state).toBe('warning');
    expect(stricter.snapshot.gracePeriodMs).toBe(4000);
    expect(stricter.snapshot.graceRemainingMs).toBe(4000);

    const updatedGrace = machine.updateConfig({
      emaAlpha: 0.5,
      gracePeriodMs: 2500,
    });
    expect(updatedGrace.gracePeriodMs).toBe(2500);
    expect(updatedGrace.graceRemainingMs).toBe(2500);
    expect(machine.getConfig().emaAlpha).toBe(0.5);
  });

  it('maintains hysteresis stability inside [exit, enter) band without jitter', () => {
    const machine = createPostureStateMachine({
      emaAlpha: 1,
      gracePeriodMs: 2000,
    });
    calibrateMachine(machine, 0);

    const baselineSlouch = machine.getSnapshot().baseline?.slouchRatio ?? 0;
    const enterSlouchPose = buildPose({ noseY: 0.42 });
    const midBandPose = buildPose({
      noseY: 0.7 - (baselineSlouch * 0.875 * 128) / 240,
    });
    const belowExitPose = buildPose({
      noseY: 0.7 - (baselineSlouch * 0.93 * 128) / 240,
    });

    expect(machine.processFrame(enterSlouchPose, 5000).snapshot.state).toBe(
      'warning',
    );
    expect(machine.processFrame(midBandPose, 6000).snapshot.state).toBe(
      'warning',
    );
    const bad = machine.processFrame(midBandPose, 7000);
    expect(bad.snapshot.state).toBe('bad');
    expect(machine.processFrame(midBandPose, 8000).snapshot.state).toBe('bad');

    const recovered = machine.processFrame(belowExitPose, 9000);
    expect(recovered.snapshot.state).toBe('good');
    expect(recovered.events).toEqual([
      {
        from: 'bad',
        timestampMs: 9000,
        to: 'good',
        type: 'state-change',
      },
      {
        durationMs: 2000,
        timestampMs: 9000,
        type: 'posture-recovered',
      },
    ]);
  });

  it('resets EMA on startCalibration and on mid-calibration visibility drop', () => {
    const machine = createPostureStateMachine({ emaAlpha: 0.3 });
    machine.setState('initializing', 0);
    machine.setState('uncalibrated', 100);
    machine.processFrame(buildPose({ noseY: 0.55 }), 200);

    machine.startCalibration(1000);
    const firstCalib = machine.processFrame(buildPose({ noseY: 0.3 }), 1000);
    expect(firstCalib.snapshot.landmarks?.nose?.y).toBeCloseTo(0.3, 10);

    machine.processFrame(buildPose({ noseY: 0.3 }), 1200);
    const dropped = machine.processFrame(null, 1400);
    expect(dropped.snapshot.calibrationProgress).toBe(0);
    expect(dropped.snapshot.state).toBe('calibrating');

    let step = machine.processFrame(buildPose({ noseY: 0.36 }), 2000);
    expect(step.snapshot.landmarks?.nose?.y).toBeCloseTo(0.36, 10);
    for (let t = 2200; t <= 5000; t += 200) {
      step = machine.processFrame(buildPose({ noseY: 0.36 }), t);
    }
    expect(step.snapshot.state).toBe('good');
    expect(step.snapshot.baseline?.slouchRatio).toBeCloseTo(
      ((0.7 - 0.36) * 240) / (0.4 * 320),
      6,
    );
  });

  it('supports recalibration, idle-to-bad with zero grace, and defensive snapshot copies', () => {
    const machine = createPostureStateMachine({
      emaAlpha: 1,
      gracePeriodMs: 0,
      idleDebounceMs: 1000,
    });
    calibrateMachine(machine, 0);

    const snapshot = machine.getSnapshot();
    snapshot.activeViolations.push('slouch');
    snapshot.activeFlags.slouch = true;
    expect(machine.getSnapshot().activeViolations).toEqual([]);
    expect(machine.getSnapshot().activeFlags.slouch).toBe(false);

    machine.processFrame(null, 4000);
    machine.processFrame(null, 5000);
    expect(machine.getSnapshot().state).toBe('idle');

    const immediateBad = machine.processFrame(
      buildPose({ noseY: 0.45 }),
      10_000,
    );
    expect(immediateBad.snapshot.state).toBe('bad');
    expect(immediateBad.events.map((event) => event.type)).toEqual([
      'state-change',
      'bad-posture',
    ]);

    const recalibrating = machine.startCalibration(12_000);
    expect(recalibrating.snapshot.state).toBe('calibrating');
    expect(recalibrating.snapshot.baseline).toBeNull();
    expect(recalibrating.snapshot.activeViolations).toEqual([]);

    const stopped = machine.setState('stopped', 13_000);
    expect(stopped.snapshot.state).toBe('stopped');
  });

  it('exposes derived cervical lean and screen distance estimates when calibrated and clears them when idle or stopped', () => {
    const machine = createPostureStateMachine({
      emaAlpha: 1,
      idleDebounceMs: 1000,
    });

    expect(machine.getSnapshot().estimatedCervicalLeanDeg).toBeNull();
    expect(machine.getSnapshot().estimatedScreenDistanceCm).toBeNull();

    const calibrated = calibrateMachine(machine, 1000);
    expect(calibrated.snapshot.estimatedCervicalLeanDeg).toBe(12);
    expect(calibrated.snapshot.estimatedScreenDistanceCm).toBe(60);

    const leaningCloser = machine.processFrame(
      buildPose({ noseY: 0.44, shoulderHalfWidth: 0.25 }),
      5000,
    );
    expect(leaningCloser.snapshot.estimatedCervicalLeanDeg).toBeGreaterThan(12);
    expect(leaningCloser.snapshot.estimatedScreenDistanceCm).toBe(48);

    machine.processFrame(null, 6000);
    const idled = machine.processFrame(null, 7000);
    expect(idled.snapshot.state).toBe('idle');
    expect(idled.snapshot.estimatedCervicalLeanDeg).toBeNull();
    expect(idled.snapshot.estimatedScreenDistanceCm).toBeNull();

    const stopped = machine.stop(8000);
    expect(stopped.snapshot.estimatedCervicalLeanDeg).toBeNull();
    expect(stopped.snapshot.estimatedScreenDistanceCm).toBeNull();
  });
});
