// Small helpers for putting numbers and times into words on the screens.

export const minutes = (ms: number): number => Math.round(ms / 60_000);

export const clockTime = (ms: number): string => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export const weekday = (ms: number): string => new Date(ms).toLocaleDateString([], { weekday: 'long' });

/** "1 report", "3 reports" */
export const count = (n: number, noun: string): string => `${n} ${noun}${n === 1 ? '' : 's'}`;

export const percent = (part: number, whole: number): number => (whole ? Math.round((part / whole) * 100) : 0);

const SPELLED = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

/** A small number as a word, to start a sentence: "Four wake-ups". */
export const spelled = (n: number): string => SPELLED[n] ?? String(n);

export const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : 'Something went wrong. Try again.');
