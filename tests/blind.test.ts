import { describe, expect, it } from 'vitest';
import { defaultState } from '../src/domain/defaults';
import { isRevealed, nightTheme, scoredNights, voicedThemes } from '../src/domain/plan';
import { DRAWN, drawBlind, POOL } from '../src/domain/pool';
import { parseWords, scoreAll, scoreNight } from '../src/domain/scoring';
import { reportsCsv, summaryText } from '../src/domain/summary';
import type { AppState, Night, Round } from '../src/domain/types';
import { RoomListener } from '../src/session/answer';

function seeded(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

describe('the hidden words', () => {
  it('holds over a hundred words, each with its own id', () => {
    expect(POOL.length).toBeGreaterThanOrEqual(120);
    expect(new Set(POOL.map((theme) => theme.id)).size).toBe(POOL.length);
  });
  it('never puts one word in two lists, so one report cannot name two of them', () => {
    const seen = new Map<string, string>();
    for (const theme of POOL)
      for (const word of parseWords(theme.words)) {
        expect(seen.get(word), `"${word}" is in ${seen.get(word)} and ${theme.id}`).toBeUndefined();
        seen.set(word, theme.id);
      }
  });
  it('lists the word itself among the words that count', () => {
    for (const theme of POOL) expect(parseWords(theme.words)).toContain(theme.cue.replace(/^(a|an)\s+/i, '').toLowerCase());
  });
  it('keeps clear of the default themes', () => {
    const own = new Set(defaultState().plan.themes.flatMap((theme) => parseWords(theme.words)));
    for (const theme of POOL) for (const word of parseWords(theme.words)) expect(own.has(word)).toBe(false);
  });
});

describe('drawing a blind night', () => {
  it('draws five different words, the one to say among them, in an order that gives nothing away', () => {
    const { target, draw } = drawBlind(new Set(), [], seeded(3));
    expect(draw).toHaveLength(DRAWN);
    expect(new Set(draw.map((theme) => theme.id)).size).toBe(DRAWN);
    expect(draw).toContainEqual(target);
    expect(draw.map((theme) => theme.id)).toEqual([...draw.map((theme) => theme.id)].sort());
  });
  it('never draws a word an earlier night drew, or one that is in the plan’s own lists', () => {
    const used = new Set(POOL.slice(0, 100).map((theme) => theme.id));
    const { draw } = drawBlind(used, ['zebra', 'kite'], seeded(5));
    for (const theme of draw) {
      expect(used.has(theme.id)).toBe(false);
      expect(['w-zebra', 'w-kite']).not.toContain(theme.id);
    }
  });
  it('spreads its choice across the whole list', () => {
    const random = seeded(11);
    const said = new Set(Array.from({ length: 400 }, () => drawBlind(new Set(), [], random).target.id));
    expect(said.size).toBeGreaterThan(POOL.length * 0.8);
  });
});

const round = (index: number, transcript: string, state: Round['state']): Round => ({ index, transcript, state, wokenAt: 1 });

function blindNight(rounds: Round[], extra: Partial<Night> = {}): Night {
  const { target, draw } = drawBlind(new Set(), [], seeded(7));
  return {
    id: 'n1',
    number: 1,
    themeId: target.id,
    draw,
    startedAt: 0,
    running: false,
    endedEarly: false,
    counted: true,
    recorded: true,
    timing: defaultState().timing,
    rounds,
    morning: {},
    ...extra
  };
}

describe('a blind night’s results', () => {
  const plan = { ...defaultState().plan, mode: 'blind' as const };
  const sample = blindNight([]);
  const word = nightTheme(sample, plan);
  const decoy = sample.draw!.find((theme) => theme.id !== word.id)!;
  const head = (theme: { cue: string }) => theme.cue.replace(/^(a|an)\s+/i, '');

  it('scores the word against the four drawn with it', () => {
    const night = blindNight([
      round(1, `I was holding ${head(word)}`, 'asleep'),
      round(2, `there was ${head(word)} again`, 'halfway'),
      round(3, `${head(decoy)}, I think`, 'asleep')
    ]);
    const score = scoreNight(night, plan);
    expect(score).toMatchObject({ drowsy: 3, cuedDrowsy: 2, uncuedDrowsy: 1, uncuedChances: 12, met: true });
  });
  it('says whether the word was caught in the night', () => {
    expect(scoreNight(blindNight([], { caught: head(word) }), plan).caught).toBe('it');
    expect(scoreNight(blindNight([], { caught: 'a spoon' }), plan).caught).toBe('another');
    expect(scoreNight(blindNight([]), plan).caught).toBe('nothing');
  });
  it('keeps a night out of the results, and out of the summary, until its word is revealed', () => {
    // The report itself says nothing of the word, so anything naming it would have come from the app.
    const hidden = blindNight([round(1, 'a long corridor', 'asleep')]);
    const shown = { ...hidden, id: 'n2', revealedAt: 5 };
    expect(isRevealed(hidden)).toBe(false);
    expect(scoredNights([hidden, shown])).toEqual([shown]);
    expect(scoreAll(scoredNights([hidden]), plan).drowsy).toBe(0);
    const state: AppState = { ...defaultState(), plan, nights: [hidden] };
    expect(summaryText(state)).toContain('word still hidden');
    expect(summaryText(state)).not.toContain(head(word));
    expect(reportsCsv(state)).not.toContain(word.id);
    expect(reportsCsv(state).split('\r\n')[1]).toContain('hidden');
  });
  it('names the word and the four never said once it is revealed', () => {
    const state: AppState = { ...defaultState(), plan, nights: [blindNight([round(1, 'nothing', 'asleep')], { revealedAt: 5 })] };
    expect(summaryText(state)).toContain(`word: ${word.cue}`);
    expect(summaryText(state)).toContain(head(decoy));
  });
  it('needs no recorded lines for the themes: the word is made on the night', () => {
    expect(voicedThemes(plan)).toEqual([]);
    expect(voicedThemes(defaultState().plan)).toHaveLength(5);
  });
});

describe('hearing an answer', () => {
  const rms = (db: number) => 10 ** (db / 20);

  it('takes the room’s level from its quiet end, and hears a voice well above it', () => {
    const room = new RoomListener();
    for (let i = 0; i < 100; i++) room.hear(rms(i % 10 === 0 ? -30 : -55));
    expect(room.floorDb).toBeCloseTo(-55, 0);
    expect(room.isVoice(rms(-40))).toBe(true);
    expect(room.isVoice(rms(-50))).toBe(false);
  });
  it('treats near-silence as silence, however quiet the room', () => {
    const room = new RoomListener();
    for (let i = 0; i < 50; i++) room.hear(rms(-100));
    expect(room.isVoice(rms(-75))).toBe(false);
    expect(room.isVoice(rms(-60))).toBe(true);
  });
});
