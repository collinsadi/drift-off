import { backToSleepMinutes, latencyWindow } from './schedule';
import { countedNights, themeById, themeName } from './plan';
import { mentions, scoreNight } from './scoring';
import type { AppState, Night } from './types';

const date = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const oneLine = (text: string | undefined) => (text ?? '').trim().replace(/\s+/g, ' ');
const times = (n: number) => (n === 0 ? 'never' : n === 1 ? 'once' : `${n} times`);

/** The whole experiment as plain text, for pasting into a note or a chat. */
export function summaryText(state: AppState): string {
  const { plan } = state;
  const lines = [
    'Drift-off: results',
    `Plan: ${plan.mode === 'sealed' ? 'a different theme each night, in a hidden order' : 'the same theme every night'}. Themes: ${plan.themes.map((theme) => theme.cue).join(', ')}.`,
    ''
  ];
  for (const night of countedNights(state.nights)) {
    const score = scoreNight(night, plan);
    const [min, max] = latencyWindow(night.timing);
    lines.push(
      `Night ${night.number} (${date(night.startedAt)}), cued: ${themeById(plan, night.themeId).cue}. Sleep caught by ${night.timing.detection === 'hand' ? 'hand release' : 'the clock'}; ${min} to ${max} min to fall asleep, ${night.timing.sleepMin} min of sleep, ${backToSleepMinutes(night.timing)} min back to sleep.`,
      `  Reports: ${score.reports}; at least half asleep: ${score.drowsy}; cued theme named in ${score.cued} of ${score.reports} (${score.cuedDrowsy} of ${score.drowsy} when drowsy); other themes named ${times(score.uncued)}. Bar ${score.met ? 'met' : 'not met'}.`
    );
    for (const round of night.rounds) {
      if (!round.transcript?.trim()) continue;
      lines.push(
        `  Wake-up ${round.index} [${round.state ?? 'not rated'}; by ${round.onsetBy ?? '?'}; ${Math.round((round.driftMs ?? 0) / 60_000)} min]: ${oneLine(round.transcript)}`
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

/** One row per report, and one per morning log, for a spreadsheet. */
export function reportsCsv(state: AppState): string {
  const { plan } = state;
  const head = [
    'night',
    'date',
    'cued_theme',
    'wake_up',
    'woken_at',
    'sleep_caught_by',
    'wait_min',
    'asleep',
    ...plan.themes.map((theme) => `names_${themeName(theme).replace(/\W+/g, '_')}`),
    'transcript'
  ];
  const flags = (text: string) => plan.themes.map((theme) => (mentions(text, theme.words) ? 'yes' : ''));
  const base = (night: Night) => [night.number, date(night.startedAt), themeName(themeById(plan, night.themeId))];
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
        round.state ?? '',
        ...flags(text),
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
        ...flags(text),
        text
      ]);
  }
  return '﻿' + rows.map((row) => row.map(cell).join(',')).join('\r\n');
}
