import type { AppState, Night, Plan, Theme, ThemeId } from './types';

/** "a tree" → "tree": the theme without its article, for labels and tables. */
export const themeName = (theme: Pick<Theme, 'cue'>): string => theme.cue.trim().replace(/^(a|an|the)\s+/i, '');

export const themeById = (plan: Plan, id: ThemeId): Theme => plan.themes.find((theme) => theme.id === id) ?? plan.themes[0];

export const countedNights = (nights: Night[]): Night[] => nights.filter((night) => night.counted);

export const plannedNights = (plan: Plan): number => (plan.mode === 'sealed' ? plan.themes.length : plan.nights);

/** Once a night counts, the themes and the plan are fixed: changing them would change what the nights mean. */
export const isLocked = (state: AppState): boolean => countedNights(state.nights).length > 0;

/** A fair shuffle (Fisher-Yates). `random` returns a number in [0, 1). */
export function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Draws again the themes still to come, leaving the nights already done as they were. Used after a night
 * that did not count: the sleeper may have heard its theme, and should not know when it will return.
 */
export function reshuffleRemaining(order: readonly ThemeId[], done: number, random: () => number): ThemeId[] {
  return [...order.slice(0, done), ...shuffled(order.slice(done), random)];
}

/** The theme for the night at `index` (0 for the first). A sealed plan needs its order drawn first. */
export function themeForNight(plan: Plan, index: number): Theme {
  if (plan.mode === 'single' || plan.order.length === 0) return themeById(plan, plan.singleThemeId);
  return themeById(plan, plan.order[index % plan.order.length]);
}

/** A starting word list for a theme: its last word and that word's plural. */
export function suggestWords(cue: string): string {
  const head = themeName({ cue }).toLowerCase().split(/\s+/).pop() ?? '';
  if (!head) return '';
  return head.endsWith('s') ? head : `${head}, ${head}s`;
}
