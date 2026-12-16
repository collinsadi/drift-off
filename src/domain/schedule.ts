import type { Detection, Pace, Timing } from './types';

/** A session's waits, in milliseconds, ready for the engine. */
export interface SessionPlan {
  rehearsal: boolean;
  detection: Detection;
  wakeUps: number;
  /** Time to lie down before the first cue. */
  leadMs: number;
  /** The first wait for sleep is drawn from this window. */
  latencyMinMs: number;
  latencyMaxMs: number;
  backToSleepMs: number;
  sleepMs: number;
  reportMs: number;
  /** Time to answer "And were you asleep?". */
  answerMs: number;
  /** By hand: how long past the expected wait before giving up on a hand that never lets go. */
  limitMs: number;
  /** By hand: letting go earlier than this is fidgeting, not sleep. First round, then later rounds. */
  earliestOnsetMs: [number, number];
  /** By hand: how long the hand must stay off. */
  releaseMs: number;
  softCue: boolean;
  /** A blind night: the word is said only once sleep should have begun, never to someone awake. */
  blind: boolean;
  /** How long a wake-up waits for an answer before it is said again, louder. Real time, at any test speed. */
  answerWaitMs: number;
}

/** Minutes to fall asleep at the start of the night, by how the sleeper describes themselves. */
const PACE_WINDOW: Record<Pace, [number, number]> = { fast: [5, 10], average: [10, 15], slow: [15, 25] };

const MINUTE = 60_000;

export function latencyWindow(timing: Timing): [number, number] {
  const [min, max] = PACE_WINDOW[timing.pace];
  return [min + timing.extraMin, max + timing.extraMin];
}

export function backToSleepMinutes(timing: Timing): number {
  return timing.backToSleepMin + Math.round((timing.extraMin * 2) / 3);
}

/**
 * Turns the settings into a session. A rehearsal runs the same sequence in about two minutes.
 * `speed` divides every wait, for testing a whole night in seconds.
 */
export function sessionPlan(timing: Timing, options: { rehearsal?: boolean; speed?: number; blind?: boolean } = {}): SessionPlan {
  const blind = Boolean(options.blind);
  if (options.rehearsal) {
    return {
      rehearsal: true,
      detection: timing.detection,
      wakeUps: 2,
      leadMs: 3000,
      latencyMinMs: 10_000,
      latencyMaxMs: 12_000,
      backToSleepMs: 9000,
      sleepMs: 7000,
      reportMs: 9000,
      answerMs: 3500,
      limitMs: 12_000,
      earliestOnsetMs: [3000, 3000],
      releaseMs: 2000,
      softCue: timing.softCue,
      blind,
      answerWaitMs: 6000
    };
  }
  const k = 1 / Math.max(1, options.speed ?? 1);
  const [min, max] = latencyWindow(timing);
  return {
    rehearsal: false,
    detection: timing.detection,
    wakeUps: timing.wakeUps,
    leadMs: 20_000 * k,
    latencyMinMs: min * MINUTE * k,
    latencyMaxMs: max * MINUTE * k,
    backToSleepMs: backToSleepMinutes(timing) * MINUTE * k,
    sleepMs: timing.sleepMin * MINUTE * k,
    reportMs: timing.reportSec * 1000 * k,
    answerMs: 6000 * k,
    limitMs: 10 * MINUTE * k,
    earliestOnsetMs: [2 * MINUTE * k, MINUTE * k],
    releaseMs: Math.max(300, 3000 * k),
    softCue: timing.softCue,
    blind,
    answerWaitMs: 8000
  };
}

export interface Estimate {
  wakeUps: { round: number; onsetMs: number; wakeMs: number }[];
  totalMs: number;
}

// Roughly how long each spoken part takes. Only used to draw the night line and to say how long a session runs.
const CUE_MS = 4000;
/** The wake-up notes, before the voice comes in. */
const CHIME_MS = 5000;
const WAKE_MS = 8000;
const CHECK_MS = 3000;
const BACK_MS = 8000;

/** Where each wake-up falls if the first wait lands in the middle of its window. */
export function estimate(plan: SessionPlan): Estimate {
  const wakeUps: Estimate['wakeUps'] = [];
  let t = plan.leadMs + CUE_MS;
  for (let round = 1; round <= plan.wakeUps; round++) {
    t += round === 1 ? (plan.latencyMinMs + plan.latencyMaxMs) / 2 : plan.backToSleepMs;
    const onsetMs = t;
    if (plan.softCue) t += CUE_MS;
    t += plan.sleepMs;
    wakeUps.push({ round, onsetMs, wakeMs: t });
    t += CHIME_MS + WAKE_MS + plan.reportMs + CHECK_MS + plan.answerMs + BACK_MS;
  }
  return { wakeUps, totalMs: t };
}
