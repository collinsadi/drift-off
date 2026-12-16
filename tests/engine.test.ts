import { describe, expect, it } from 'vitest';
import { defaultState } from '../src/domain/defaults';
import { sessionPlan, type SessionPlan } from '../src/domain/schedule';
import type { Round } from '../src/domain/types';
import { runNight, Stopped, type Stage } from '../src/session/engine';
import { HoldSensor } from '../src/session/hold';

// A stage on a made-up clock: waiting moves the clock and nothing else, so a whole night runs in an instant.
// `answers` says, in turn, whether each wait for an answer to a wake-up hears one; after the list, it does.
function stageFor(
  options: { script?: (now: number, hold: HoldSensor) => void; stopAt?: number; microphone?: boolean; answers?: boolean[] } = {}
) {
  const answers = [...(options.answers ?? [])];
  let now = 0;
  const log: string[] = [];
  const rounds: Round[] = [];
  const hold = new HoldSensor();
  const stage: Stage = {
    now: () => now,
    async wait(ms) {
      if (options.stopAt !== undefined && now + ms >= options.stopAt) {
        now = options.stopAt;
        throw new Stopped();
      }
      now += ms;
      options.script?.(now, hold);
    },
    random: () => 0.5,
    async say(line, level, raises) {
      log.push(`say ${line} at ${level}${raises ? ` +${raises}` : ''}`);
      now += 2000;
    },
    async listen(ms) {
      const heard = answers.length ? answers.shift()! : true;
      log.push(heard ? 'heard' : 'silence');
      now += heard ? 1500 : ms;
      return heard;
    },
    async chime() {
      log.push('chime');
      now += 2300;
    },
    startRecording() {
      log.push('recording on');
      return options.microphone !== false;
    },
    async stopRecording() {
      log.push('recording off');
      return { buf: new ArrayBuffer(8), type: 'audio/webm', ms: 61_000 };
    },
    keep: async (round) => `report:${round}`,
    hold,
    show: (phase, round) => void log.push(`${phase} ${round}`),
    record: (round) => void rounds.push(round)
  };
  return { stage, log, rounds, clock: () => now };
}

const timing = defaultState().timing;
const minutes = (ms: number | undefined) => Math.round((ms ?? 0) / 6000) / 10;

describe('a night by the clock', () => {
  it('runs the cue, the wait, the soft cue, the sleep, the wake-up and the report, four times', async () => {
    const { stage, log, rounds } = stageFor();
    await runNight(sessionPlan(timing), 'cue:t1', stage);
    expect(log.slice(0, 17)).toEqual([
      'settle 1',
      'cue 1',
      'say cue:t1 at cue',
      'drift 1',
      'soft-cue 1',
      'say cue:t1 at soft',
      'sleep 1',
      'wake 1',
      'chime',
      'recording on',
      'say wake at wake',
      'heard',
      'report 1',
      'check 1',
      'say check at wake',
      'recording off',
      'back 1'
    ]);
    expect(log.slice(17, 19)).toEqual(['say cue:t1 at cue', 'say back at cue']);
    expect(log.at(-1)).toBe('say end at last');
    expect(rounds).toHaveLength(4);
    expect(rounds.map((round) => round.onsetBy)).toEqual(['clock', 'clock', 'clock', 'clock']);
    // The first wait is drawn from the 10 to 15 minute window (here its middle); later ones are 7 minutes.
    expect(rounds.map((round) => minutes(round.driftMs))).toEqual([12.5, 7, 7, 7]);
    expect(rounds.map((round) => round.wakeTries)).toEqual([1, 1, 1, 1]);
    expect(rounds.every((round) => round.finished && round.recording === `report:${round.index}` && round.recordingMs === 61_000)).toBe(
      true
    );
  });
  it('leaves the soft cue out when it is switched off', async () => {
    const { stage, log } = stageFor();
    await runNight(sessionPlan({ ...timing, softCue: false }), 'cue:t1', stage);
    expect(log).not.toContain('soft-cue 1');
  });
  it('runs without a microphone, and still marks each wake-up finished', async () => {
    const { stage, log, rounds } = stageFor({ microphone: false });
    await runNight(sessionPlan({ ...timing, wakeUps: 1 }), 'cue:t1', stage);
    expect(log).not.toContain('recording off');
    expect(rounds[0]).toMatchObject({ finished: true });
    expect(rounds[0].recording).toBeUndefined();
  });
});

describe('a night by hand', () => {
  const plan: SessionPlan = sessionPlan({ ...timing, detection: 'hand' });

  it('takes sleep onset from the moment the hand lets go', async () => {
    let driftStart = -1;
    const { stage, rounds } = stageFor({
      script(now, hold) {
        if (!hold.listening) return void (driftStart = -1);
        if (driftStart < 0) driftStart = now;
        const into = now - driftStart;
        if (into >= 1000 && into < 300_000) hold.press('space', now);
        if (into >= 300_000) hold.release('space', now);
      }
    });
    await runNight({ ...plan, wakeUps: 2 }, 'cue:t1', stage);
    expect(rounds.map((round) => round.onsetBy)).toEqual(['hand', 'hand']);
    // Let go five minutes in; onset is called once the hand has stayed off for three seconds.
    expect(rounds.map((round) => minutes(round.driftMs))).toEqual([5.1, 5.1]);
  });
  it('falls back to the clock when the hand was never on', async () => {
    const { stage, rounds } = stageFor();
    await runNight({ ...plan, wakeUps: 1 }, 'cue:t1', stage);
    expect(rounds[0]).toMatchObject({ onsetBy: 'clock' });
    expect(minutes(rounds[0].driftMs)).toBe(12.5);
  });
  it('treats letting go in the first two minutes as fidgeting', async () => {
    let driftStart = -1;
    const { stage, rounds } = stageFor({
      script(now, hold) {
        if (!hold.listening) return void (driftStart = -1);
        if (driftStart < 0) driftStart = now;
        const into = now - driftStart;
        if (into >= 1000 && into < 60_000) hold.press('space', now);
        if (into >= 60_000) hold.release('space', now);
      }
    });
    await runNight({ ...plan, wakeUps: 1 }, 'cue:t1', stage);
    expect(rounds[0].onsetBy).toBe('clock');
  });
  it('stops waiting for a hand that never lets go', async () => {
    const { stage, rounds } = stageFor({ script: (now, hold) => void (hold.listening && hold.press('space', now)) });
    await runNight({ ...plan, wakeUps: 1 }, 'cue:t1', stage);
    expect(rounds[0].onsetBy).toBe('limit');
    expect(minutes(rounds[0].driftMs)).toBe(22.5);
  });
});

describe('ending the night early', () => {
  it('keeps what was said when it ends in the middle of a report', async () => {
    // 20 s to settle, 2 s cue, 12.5 min wait, 2 s soft cue, 3 min sleep, 2.3 s chime, 2 s wake line, 1.5 s to hear
    // the answer, then 30 s into the report.
    const stopAt = 20_000 + 2000 + 750_000 + 2000 + 180_000 + 2300 + 2000 + 1500 + 30_000;
    const { stage, rounds, log } = stageFor({ stopAt });
    await expect(runNight(sessionPlan(timing), 'cue:t1', stage)).rejects.toBeInstanceOf(Stopped);
    expect(log.at(-1)).toBe('recording off');
    expect(rounds).toHaveLength(1);
    expect(rounds[0]).toMatchObject({ index: 1, recording: 'report:1' });
    expect(rounds[0].finished).toBeUndefined();
  });
  it('records nothing when it ends before the first wake-up', async () => {
    const { stage, rounds } = stageFor({ stopAt: 60_000 });
    await expect(runNight(sessionPlan(timing), 'cue:t1', stage)).rejects.toBeInstanceOf(Stopped);
    expect(rounds).toHaveLength(0);
  });
});

describe('a wake-up nobody answers', () => {
  const plan = sessionPlan({ ...timing, wakeUps: 1 });

  it('is said again, 6 dB louder, and asks "were you asleep?" at the level that woke them', async () => {
    const { stage, log, rounds } = stageFor({ answers: [false, true] });
    await runNight(plan, 'cue:t1', stage);
    const from = log.indexOf('recording on');
    expect(log.slice(from, from + 7)).toEqual([
      'recording on',
      'say wake at wake',
      'silence',
      'say wake at wake +1',
      'heard',
      'report 1',
      'check 1'
    ]);
    expect(log).toContain('say check at wake +1');
    expect(rounds[0].wakeTries).toBe(2);
  });
  it('rises at most twice, then waits for the report all the same', async () => {
    const { stage, log, rounds } = stageFor({ answers: [false, false, false, false] });
    await runNight(plan, 'cue:t1', stage);
    expect(log.filter((entry) => entry.startsWith('say wake'))).toEqual(['say wake at wake', 'say wake at wake +1', 'say wake at wake +2']);
    expect(log.filter((entry) => entry === 'silence')).toHaveLength(2);
    expect(rounds[0]).toMatchObject({ wakeTries: 3, finished: true });
  });
});

describe('a blind night', () => {
  const plan = sessionPlan(timing, { blind: true });

  it('never says its word to someone awake: not as they lie down, and not after a report', async () => {
    const { stage, log, rounds } = stageFor();
    await runNight(plan, 'cue:w-pineapple', stage);
    const cues = log.filter((entry) => entry.startsWith('say cue:'));
    // Once a round, at the whisper's level, right after sleep onset.
    expect(cues).toEqual(Array(4).fill('say cue:w-pineapple at cue'));
    expect(log.slice(0, 4)).toEqual(['settle 1', 'drift 1', 'soft-cue 1', 'say cue:w-pineapple at cue']);
    const back = log.indexOf('back 1');
    expect(log.slice(back, back + 3)).toEqual(['back 1', 'say back at cue', 'drift 2']);
    expect(rounds).toHaveLength(4);
  });
});
