import { describe, expect, it } from 'vitest';
import { defaultState } from '../src/domain/defaults';
import { allLines, directedText, lineText, recordableLines } from '../src/domain/lines';
import { plannedNights, reshuffleRemaining, shuffled, suggestWords, themeForNight, themeName } from '../src/domain/plan';
import { backToSleepMinutes, estimate, latencyWindow, sessionPlan } from '../src/domain/schedule';

describe('the plan', () => {
  it('names a theme without its article', () => {
    expect(themeName({ cue: 'a tree' })).toBe('tree');
    expect(themeName({ cue: 'An elephant ' })).toBe('elephant');
    expect(themeName({ cue: 'snow' })).toBe('snow');
  });
  it('shuffles without losing or repeating anything', () => {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const out = shuffled(['a', 'b', 'c', 'd', 'e'], random);
    expect([...out].sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(out).not.toEqual(['a', 'b', 'c', 'd', 'e']);
  });
  it('draws the themes still to come again and leaves the nights already done alone', () => {
    const order = ['t3', 't1', 't5', 't2', 't4'];
    const last = () => 0.999;
    expect(reshuffleRemaining(order, 2, last)).toEqual(order);
    const first = () => 0;
    const redrawn = reshuffleRemaining(order, 2, first);
    expect(redrawn.slice(0, 2)).toEqual(['t3', 't1']);
    expect([...redrawn.slice(2)].sort()).toEqual(['t2', 't4', 't5']);
    expect(redrawn).not.toEqual(order);
    expect(reshuffleRemaining([], 0, first)).toEqual([]);
  });
  it('gives each night its theme from the hidden order', () => {
    const plan = { ...defaultState().plan, order: ['t3', 't1', 't5', 't2', 't4'] };
    expect(themeForNight(plan, 0).cue).toBe('an elephant');
    expect(themeForNight(plan, 4).cue).toBe('snow');
    expect(themeForNight(plan, 5).cue).toBe('an elephant');
    expect(plannedNights(plan)).toBe(5);
  });
  it('uses one theme every night in a single-theme plan', () => {
    const plan = { ...defaultState().plan, mode: 'single' as const, singleThemeId: 't4', nights: 3 };
    expect(themeForNight(plan, 0).cue).toBe('snow');
    expect(themeForNight(plan, 2).cue).toBe('snow');
    expect(plannedNights(plan)).toBe(3);
  });
  it('suggests a word list from the last word of a theme', () => {
    expect(suggestWords('a mountain')).toBe('mountain, mountains');
    expect(suggestWords("my grandmother's kitchen")).toBe('kitchen, kitchens');
    expect(suggestWords('stairs')).toBe('stairs');
    expect(suggestWords('  ')).toBe('');
  });
});

describe('the spoken lines', () => {
  const { themes } = defaultState().plan;
  it('builds each cue from its theme', () => {
    expect(lineText('cue:t1', themes)).toBe('Remember to think of a tree.');
    expect(lineText('wake', themes)).toMatch(/^You're falling asleep/);
  });
  it('lists nine lines to record and ten to generate', () => {
    expect(recordableLines(themes)).toHaveLength(9);
    expect(allLines(themes)).toHaveLength(10);
    expect(allLines(themes)).toContain('rehearsal');
  });
  it('puts the right direction in front of each line', () => {
    expect(directedText('cue:t2', themes, 'whisper')).toBe('[whispers] Remember to think of a fork.');
    expect(directedText('wake', themes, 'whisper')).toMatch(/^\[softly\] You're/);
    expect(directedText('back', themes, 'warm')).toBe('[warmly, unhurried] You can fall back asleep now.');
  });
});

describe('the schedule', () => {
  const timing = defaultState().timing;
  it("draws the first wait from the window for the sleeper's pace", () => {
    expect(latencyWindow(timing)).toEqual([10, 15]);
    expect(latencyWindow({ ...timing, pace: 'fast' })).toEqual([5, 10]);
    expect(latencyWindow({ ...timing, pace: 'slow', extraMin: 3 })).toEqual([18, 28]);
    expect(backToSleepMinutes({ ...timing, extraMin: 3 })).toBe(9);
  });
  it('turns the settings into milliseconds', () => {
    const plan = sessionPlan(timing);
    expect(plan).toMatchObject({
      rehearsal: false,
      wakeUps: 4,
      latencyMinMs: 600_000,
      latencyMaxMs: 900_000,
      backToSleepMs: 420_000,
      sleepMs: 180_000,
      reportMs: 60_000
    });
  });
  it('shrinks every wait at test speed', () => {
    const plan = sessionPlan(timing, { speed: 60 });
    expect(plan.latencyMinMs).toBe(10_000);
    expect(plan.sleepMs).toBe(3000);
    expect(plan.releaseMs).toBe(300);
  });
  it('runs a rehearsal in about two minutes', () => {
    const plan = sessionPlan(timing, { rehearsal: true });
    expect(plan.wakeUps).toBe(2);
    expect(estimate(plan).totalMs).toBeLessThan(150_000);
  });
  it('estimates a default night at about 52 minutes, with four wake-ups in order', () => {
    const { wakeUps, totalMs } = estimate(sessionPlan(timing));
    expect(Math.round(totalMs / 60_000)).toBe(52);
    expect(wakeUps.map((wake) => Math.round(wake.wakeMs / 60_000))).toEqual([16, 27, 39, 50]);
  });
});
