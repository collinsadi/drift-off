import { nightTheme, nightThemes } from './plan';
import type { Night, Plan, Round, Theme, ThemeId } from './types';

/** "tree, Trees , leaf" → ["tree", "trees", "leaf"] */
export function parseWords(list: string): string[] {
  return list
    .split(',')
    .map((word) => word.trim().toLowerCase())
    .filter(Boolean);
}

const escapeForPattern = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** True when `text` contains one of the words as a whole word. "tree" matches "a tree." and not "street". */
export function mentions(text: string, words: string): boolean {
  return parseWords(words).some((word) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeForPattern(word)}(?![\\p{L}\\p{N}])`, 'iu').test(text));
}

/** The themes a report names, by their word lists. The lists are fixed before the first night, so this cannot drift. */
export function themesIn(text: string, themes: Theme[]): ThemeId[] {
  return themes.filter((theme) => mentions(text, theme.words)).map((theme) => theme.id);
}

const hasReport = (round: Round) => Boolean(round.transcript?.trim());

/** True once every wake-up of the night has its words typed up and its sleep state answered. */
export const isWrittenUp = (night: Night): boolean => night.rounds.every((round) => hasReport(round) && round.state);
const drowsy = (round: Round) => round.state === 'halfway' || round.state === 'asleep';

export interface NightScore {
  number: number;
  themeId: ThemeId;
  /** Reports that have been typed up. */
  reports: number;
  /** Of those, the ones given when at least half asleep. */
  drowsy: number;
  /** Reports that name the night's own theme. */
  cued: number;
  cuedDrowsy: number;
  /** How many times a report named a theme the night was not cued with. */
  uncued: number;
  /** The same, in reports given at least half asleep. */
  uncuedDrowsy: number;
  /** Whether the theme is in the morning's dream log. */
  morning: 'named' | 'absent' | 'unlogged';
  /** Chances the other themes had to be named in drowsy reports: those reports times the other themes. */
  uncuedChances: number;
  /** A blind night only: whether the word typed before the reveal was the one said. */
  caught?: 'it' | 'another' | 'nothing';
  met: boolean;
}

/**
 * The bar for one night: at least two reports given half asleep or asleep, the cued theme named in at
 * least half of them, and the other themes named no more than once all night. A blind night is held to the
 * same bar, with the four words drawn with its word as the others.
 */
export function scoreNight(night: Night, plan: Plan): NightScore {
  const reports = night.rounds.filter(hasReport);
  const sleepy = reports.filter(drowsy);
  const cue = nightTheme(night, plan);
  const others = nightThemes(night, plan).filter((theme) => theme.id !== night.themeId);
  const strays = (rounds: Round[]) =>
    rounds.reduce((sum, round) => sum + others.filter((theme) => mentions(round.transcript ?? '', theme.words)).length, 0);
  const names = (round: Round) => mentions(round.transcript ?? '', cue.words);
  const cuedDrowsy = sleepy.filter(names).length;
  const uncued = strays(reports);
  const text = night.morning.text?.trim() ?? '';
  const morning: NightScore['morning'] = !text ? 'unlogged' : mentions(text, cue.words) ? 'named' : 'absent';
  const caught = night.draw ? (!night.caught?.trim() ? 'nothing' : mentions(night.caught, cue.words) ? 'it' : 'another') : undefined;
  return {
    number: night.number,
    themeId: night.themeId,
    reports: reports.length,
    drowsy: sleepy.length,
    cued: reports.filter(names).length,
    cuedDrowsy,
    uncued,
    uncuedDrowsy: strays(sleepy),
    morning,
    uncuedChances: sleepy.length * others.length,
    caught,
    met: sleepy.length >= 2 && cuedDrowsy * 2 >= sleepy.length && uncued <= 1
  };
}

export interface Results {
  nights: NightScore[];
  reports: number;
  drowsy: number;
  cued: number;
  cuedDrowsy: number;
  uncued: number;
  uncuedDrowsy: number;
  /** Chances an uncued theme had to be named in a drowsy report: those reports times the other themes. */
  uncuedChances: number;
  met: number;
  /** For each night, how many reports named each of its themes, in the order `nightThemes` gives them. */
  matrix: number[][];
}

export function scoreAll(nights: Night[], plan: Plan): Results {
  const scores = nights.map((night) => scoreNight(night, plan));
  const sum = (pick: (score: NightScore) => number) => scores.reduce((total, score) => total + pick(score), 0);
  const drowsy = sum((score) => score.drowsy);
  return {
    nights: scores,
    reports: sum((score) => score.reports),
    drowsy,
    cued: sum((score) => score.cued),
    cuedDrowsy: sum((score) => score.cuedDrowsy),
    uncued: sum((score) => score.uncued),
    uncuedDrowsy: sum((score) => score.uncuedDrowsy),
    uncuedChances: sum((score) => score.uncuedChances),
    met: scores.filter((score) => score.met).length,
    matrix: nights.map((night) =>
      nightThemes(night, plan).map(
        (theme) => night.rounds.filter((round) => hasReport(round) && mentions(round.transcript ?? '', theme.words)).length
      )
    )
  };
}

/** The bar for the whole experiment: four nights in five must meet theirs. */
export const nightsNeeded = (planned: number): number => Math.ceil(planned * 0.8);

export interface TimingAdvice {
  awake: number;
  rated: number;
  /** Minutes to add to tonight's waits. */
  addMinutes: number;
}

/** After a morning that found the sleeper awake at half the wake-ups or more, wait three minutes longer. */
export function timingAdvice(night: Night): TimingAdvice | null {
  const rated = night.rounds.filter((round) => round.state);
  if (rated.length < 2) return null;
  const awake = rated.filter((round) => round.state === 'awake').length;
  return awake * 2 >= rated.length ? { awake, rated: rated.length, addMinutes: 3 } : null;
}
