import type { LineId } from '../domain/lines';
import type { SessionPlan } from '../domain/schedule';
import type { OnsetBy, Round } from '../domain/types';
import type { Recording } from '../lib/wav';
import type { HoldSensor } from './hold';

// One night, start to finish. The engine knows the order of events and nothing about the browser: sound,
// the microphone, the clock and storage are handed to it as a Stage, which is what lets it be tested.

export type Phase = 'settle' | 'cue' | 'drift' | 'soft-cue' | 'sleep' | 'wake' | 'report' | 'check' | 'back' | 'end';

export interface Stage {
  now(): number;
  /** Waits `ms`, or throws Stopped when the night is ended. */
  wait(ms: number): Promise<void>;
  /** A number in [0, 1). */
  random(): number;
  /** Speaks a line at `gain` (1 is full level) and resolves when it ends. */
  say(line: LineId, gain: number): Promise<void>;
  chime(): Promise<void>;
  startRecording(): boolean;
  stopRecording(): Promise<Recording | null>;
  /** Stores a report and returns where it was put. */
  keep(round: number, recording: Recording): Promise<string | undefined>;
  hold: HoldSensor;
  /** Tells the screen where the night is. */
  show(phase: Phase, round: number): void;
  /** Called when a wake-up is over, with everything known about it. */
  record(round: Round): Promise<void> | void;
}

export class Stopped extends Error {
  constructor() {
    super('The night was ended.');
    this.name = 'Stopped';
  }
}

/** The cue is said again at half level as sleep starts: loud enough to hear, quiet enough to sleep through. */
const SOFT_GAIN = 0.5;
const POLL_MS = 200;

async function waitForSleep(stage: Stage, plan: SessionPlan, round: number): Promise<{ by: OnsetBy; ms: number }> {
  const start = stage.now();
  const expected = round === 1 ? plan.latencyMinMs + stage.random() * (plan.latencyMaxMs - plan.latencyMinMs) : plan.backToSleepMs;
  const byHand = plan.detection === 'hand';
  if (byHand) stage.hold.listen(start + plan.earliestOnsetMs[round === 1 ? 0 : 1], start);
  try {
    for (;;) {
      const now = stage.now();
      stage.hold.poll(now);
      if (byHand && stage.hold.armed) {
        if (stage.hold.letGo(now, plan.releaseMs)) return { by: 'hand', ms: now - start };
        // A hand that never lets go is awake, or resting on the key: stop waiting.
        if (now - start >= expected + plan.limitMs) return { by: 'limit', ms: now - start };
      } else if (now - start >= expected) {
        // By the clock. Also where a by-hand night lands when the hand was never on.
        return { by: 'clock', ms: now - start };
      }
      await stage.wait(POLL_MS);
    }
  } finally {
    stage.hold.ignore();
  }
}

/** Runs the session: the cue, the wait for sleep, a few minutes of sleep, the wake-up and report, and again. */
export async function runNight(plan: SessionPlan, cue: LineId, stage: Stage): Promise<void> {
  stage.show('settle', 1);
  await stage.wait(plan.leadMs);

  for (let index = 1; index <= plan.wakeUps; index++) {
    const round: Round = { index };

    if (index === 1) {
      stage.show('cue', index);
      await stage.say(cue, 1);
    }

    stage.show('drift', index);
    const onset = await waitForSleep(stage, plan, index);
    round.onsetBy = onset.by;
    round.driftMs = onset.ms;

    if (plan.softCue) {
      stage.show('soft-cue', index);
      await stage.say(cue, SOFT_GAIN);
    }

    stage.show('sleep', index);
    await stage.wait(plan.sleepMs);

    round.wokenAt = stage.now();
    stage.show('wake', index);
    await stage.chime();
    const recording = stage.startRecording();
    try {
      await stage.say('wake', 1);
      stage.show('report', index);
      await stage.wait(plan.reportMs);
      stage.show('check', index);
      await stage.say('check', 1);
      await stage.wait(plan.answerMs);
      round.finished = true;
    } finally {
      // Whatever was said is kept, even when the night is ended in the middle of a report.
      if (recording) {
        const taken = await stage.stopRecording();
        if (taken) {
          round.recording = await stage.keep(index, taken);
          round.recordingMs = taken.ms;
        }
      }
      await stage.record(round);
    }

    if (index < plan.wakeUps) {
      stage.show('back', index);
      await stage.say(cue, 1);
      await stage.say('back', 1);
    } else {
      stage.show('end', index);
      await stage.say('end', 1);
    }
  }
}
