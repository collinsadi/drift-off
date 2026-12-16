import { backToSleepMinutes, latencyWindow } from './schedule';
import { countedNights, isRevealed, nightTheme, nightThemes, themeName } from './plan';
import { mentions, scoreNight } from './scoring';
import type { AppState, Night, Plan } from './types';

const date = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const oneLine = (text: string | undefined) => (text ?? '').trim().replace(/\s+/g, ' ');
const times = (n: number) => (n === 0 ? 'never' : n === 1 ? 'once' : `${n} times`);

const PLAN_LINE: Record<Plan['mode'], (plan: Plan) => string> = {
  blind: () =>
    'Plan: blind. Each night a word drawn from a hidden list, said only once sleep should have begun, with four more drawn and never said.',
  sealed: (plan) => `Plan: a different theme each night, in a hidden order. Themes: ${plan.themes.map((theme) => theme.cue).join(', ')}.`,
  single: (plan) => `Plan: the same theme every night. Themes: ${plan.themes.map((theme) => theme.cue).join(', ')}.`
};

/** What a night was cued with, as the summary says it. A blind night's word is said only once it is revealed. */
function cuedWith(night: Night, plan: Plan): string {
  if (!night.draw) return `cued: ${nightTheme(night, plan).cue}`;
  if (!isRevealed(night)) return 'blind, word still hidden';
  const others = nightThemes(night, plan).filter((theme) => theme.id !== night.themeId);
  const caught = night.caught?.trim();
  return `blind, word: ${nightTheme(night, plan).cue}; never said: ${others.map((theme) => themeName(theme)).join(', ')}; caught in the night: ${caught ? `"${caught}"` : 'nothing'}`;
}

/** The whole experiment as plain text, for pasting into a note or a chat. */
export function summaryText(state: AppState): string {
  const { plan } = state;
  const lines = ['Drift-off: results', PLAN_LINE[plan.mode](plan), ''];
  for (const night of countedNights(state.nights)) {
    const [min, max] = latencyWindow(night.timing);
    lines.push(
      `Night ${night.number} (${date(night.startedAt)}), ${cuedWith(night, plan)}. Sleep caught by ${night.timing.detection === 'hand' ? 'hand release' : 'the clock'}; ${min} to ${max} min to fall asleep, ${night.timing.sleepMin} min of sleep, ${backToSleepMinutes(night.timing)} min back to sleep.`
    );
    if (isRevealed(night)) {
      const score = scoreNight(night, plan);
      lines.push(
        `  Reports: ${score.reports}; at least half asleep: ${score.drowsy}; cued theme named in ${score.cued} of ${score.reports} (${score.cuedDrowsy} of ${score.drowsy} when drowsy); other themes named ${times(score.uncued)}. Bar ${score.met ? 'met' : 'not met'}.`
      );
    }
    for (const round of night.rounds) {
      if (!round.transcript?.trim()) continue;
      const tries = (round.wakeTries ?? 1) > 1 ? `; woken on try ${round.wakeTries}` : '';
      lines.push(
        `  Wake-up ${round.index} [${round.state ?? 'not rated'}; by ${round.onsetBy ?? '?'}; ${Math.round((round.driftMs ?? 0) / 60_000)} min${tries}]: ${oneLine(round.transcript)}`
      );
    }
    lines.push(`  Morning: ${oneLine(night.morning.text) || 'nothing logged'}`, '');
  }
  return lines.join('\n');
}

const cell = (value: unknown) => {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/**
 * One row per report, and one per morning log, for a spreadsheet. With the plan's own themes there is a
 * column for each; a blind plan has the word and its four never said, with a count for each side. A blind
 * night still hidden shows neither.
 */
export function reportsCsv(state: AppState): string {
  const { plan } = state;
  const blind = plan.mode === 'blind';
  const head = [
    'night',
    'date',
    'cued_theme',
    ...(blind ? ['never_said', 'caught_in_night'] : []),
    'wake_up',
    'woken_at',
    'sleep_caught_by',
    'wait_min',
    'wake_tries',
    'asleep',
    ...(blind ? ['names_cued', 'names_never_said'] : plan.themes.map((theme) => `names_${themeName(theme).replace(/\W+/g, '_')}`)),
    'transcript'
  ];
  const flags = (night: Night, text: string) => {
    if (!isRevealed(night)) return blind ? ['', ''] : plan.themes.map(() => '');
    if (!blind) return plan.themes.map((theme) => (mentions(text, theme.words) ? 'yes' : ''));
    const others = nightThemes(night, plan).filter((theme) => theme.id !== night.themeId);
    return [mentions(text, nightTheme(night, plan).words) ? 'yes' : '', others.filter((theme) => mentions(text, theme.words)).length];
  };
  const base = (night: Night) => {
    const shown = isRevealed(night);
    const cued = shown ? themeName(nightTheme(night, plan)) : 'hidden';
    if (!blind) return [night.number, date(night.startedAt), cued];
    const others = nightThemes(night, plan).filter((theme) => theme.id !== night.themeId);
    return [
      night.number,
      date(night.startedAt),
      cued,
      shown ? others.map((theme) => themeName(theme)).join('; ') : 'hidden',
      shown ? (night.caught?.trim() ?? '') : ''
    ];
  };
  const rows: unknown[][] = [head];
  for (const night of countedNights(state.nights)) {
    for (const round of night.rounds) {
      if (!round.wokenAt) continue;
      const text = round.transcript ?? '';
      rows.push([
        ...base(night),
        round.index,
        new Date(round.wokenAt).toISOString(),
        round.onsetBy ?? '',
        ((round.driftMs ?? 0) / 60_000).toFixed(1),
        round.wakeTries ?? '',
        round.state ?? '',
        ...flags(night, text),
        text
      ]);
    }
    const text = night.morning.text?.trim();
    if (text)
      rows.push([
        ...base(night),
        'morning',
        night.morning.loggedAt ? new Date(night.morning.loggedAt).toISOString() : '',
        '',
        '',
        '',
        '',
        ...flags(night, text),
        text
      ]);
  }
  return '﻿' + rows.map((row) => row.map(cell).join(',')).join('\r\n');
}
