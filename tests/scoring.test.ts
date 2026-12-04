import { describe, expect, it } from 'vitest';
import { defaultState } from '../src/domain/defaults';
import { isWrittenUp, mentions, nightsNeeded, parseWords, scoreAll, scoreNight, themesIn, timingAdvice } from '../src/domain/scoring';
import type { Night, Round } from '../src/domain/types';

const plan = defaultState().plan;
const round = (index: number, transcript: string, state: Round['state']): Round => ({ index, transcript, state });
const night = (themeId: string, rounds: Round[], morning: Night['morning'] = {}): Night => ({
  id: `n${themeId}`,
  number: 1,
  themeId,
  startedAt: 0,
  running: false,
  endedEarly: false,
  counted: true,
  recorded: true,
  timing: defaultState().timing,
  rounds,
  morning
});

describe('mentions', () => {
  it('matches whole words only, in any case', () => {
    expect(mentions('A huge TREE in the road', 'tree')).toBe(true);
    expect(mentions('walking down the street', 'tree')).toBe(false);
    expect(mentions('the trees, all of them', 'tree, trees')).toBe(true);
  });
  it('matches at the edges of the text and next to punctuation', () => {
    expect(mentions('fork', 'fork')).toBe(true);
    expect(mentions('a fork.', 'fork')).toBe(true);
    expect(mentions('(snow)', 'snow')).toBe(true);
  });
  it('treats accented letters as letters', () => {
    expect(mentions('un éléphant', 'phant')).toBe(false);
  });
  it('finds nothing in an empty list', () => {
    expect(mentions('a tree', ' , ')).toBe(false);
    expect(parseWords(' Tree, leaf ,, ')).toEqual(['tree', 'leaf']);
  });
});

describe('themesIn', () => {
  it('lists every theme a report names', () => {
    expect(themesIn('a fork stuck in the snow', plan.themes)).toEqual(['t2', 't4']);
    expect(themesIn('nothing much', plan.themes)).toEqual([]);
  });
});

describe('scoreNight', () => {
  it('meets the bar when the cued theme is in half the drowsy reports and the others stay away', () => {
    const score = scoreNight(
      night('t1', [round(1, 'a tree by the road', 'halfway'), round(2, 'work, mostly', 'asleep'), round(3, 'leaves falling', 'awake')]),
      plan
    );
    expect(score).toMatchObject({ reports: 3, drowsy: 2, cued: 2, cuedDrowsy: 1, uncued: 0, met: true });
  });
  it('needs two drowsy reports', () => {
    expect(scoreNight(night('t1', [round(1, 'a tree', 'asleep'), round(2, 'a tree again', 'awake')]), plan).met).toBe(false);
  });
  it('fails when other themes turn up more than once', () => {
    const score = scoreNight(night('t1', [round(1, 'a tree and a fork', 'asleep'), round(2, 'a tree in the snow', 'asleep')]), plan);
    expect(score.uncued).toBe(2);
    expect(score.met).toBe(false);
  });
  it('ignores wake-ups that were never typed up', () => {
    expect(scoreNight(night('t1', [round(1, '   ', 'asleep'), { index: 2 }]), plan).reports).toBe(0);
  });
  it('reads the morning log', () => {
    expect(scoreNight(night('t1', [], { text: 'a forest at night' }), plan).morning).toBe('named');
    expect(scoreNight(night('t1', [], { text: 'a beach' }), plan).morning).toBe('absent');
    expect(scoreNight(night('t1', [], { text: '  ' }), plan).morning).toBe('unlogged');
    expect(scoreNight(night('t1', []), plan).morning).toBe('unlogged');
  });
});

describe('scoreAll', () => {
  it('adds the nights up and builds the night-by-theme table', () => {
    const nights = [
      night('t1', [round(1, 'a tree', 'asleep'), round(2, 'a tree and snow', 'asleep')]),
      night('t2', [round(1, 'a fork', 'halfway'), round(2, 'nothing', 'halfway'), round(3, 'an elephant', 'awake')])
    ];
    const results = scoreAll(nights, plan);
    expect(results).toMatchObject({ reports: 5, drowsy: 4, cued: 3, cuedDrowsy: 3, uncued: 2, uncuedDrowsy: 1, uncuedChances: 16, met: 2 });
    expect(results.matrix).toEqual([
      [2, 0, 0, 1, 0],
      [0, 1, 1, 0, 0]
    ]);
  });
});

describe('nightsNeeded', () => {
  it('asks for four nights in five', () => {
    expect(nightsNeeded(5)).toBe(4);
    expect(nightsNeeded(7)).toBe(6);
    expect(nightsNeeded(10)).toBe(8);
  });
});

describe('isWrittenUp', () => {
  it('is true once every wake-up has its words and its sleep state', () => {
    expect(isWrittenUp(night('t1', [round(1, 'a tree', 'asleep'), round(2, 'nothing much', 'awake')]))).toBe(true);
    expect(isWrittenUp(night('t1', [round(1, 'a tree', 'asleep'), round(2, '', 'awake')]))).toBe(false);
    expect(isWrittenUp(night('t1', [round(1, 'a tree', undefined)]))).toBe(false);
  });
});

describe('timingAdvice', () => {
  it('asks for longer waits when half the wake-ups found the sleeper awake', () => {
    expect(timingAdvice(night('t1', [round(1, '', 'awake'), round(2, '', 'asleep')]))).toEqual({ awake: 1, rated: 2, addMinutes: 3 });
  });
  it('says nothing when most wake-ups found them asleep, or too few are rated', () => {
    expect(timingAdvice(night('t1', [round(1, '', 'awake'), round(2, '', 'asleep'), round(3, '', 'halfway')]))).toBeNull();
    expect(timingAdvice(night('t1', [round(1, '', 'awake')]))).toBeNull();
  });
});
