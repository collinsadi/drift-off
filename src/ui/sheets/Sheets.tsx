import { AboutSheet } from './AboutSheet';
import { DataSheet } from './DataSheet';
import { ThemesSheet } from './ThemesSheet';
import { TimingSheet } from './TimingSheet';
import { UnlockSheet } from './UnlockSheet';
import { VoiceSheet } from './VoiceSheet';

const SHEETS = {
  voice: VoiceSheet,
  themes: ThemesSheet,
  timing: TimingSheet,
  data: DataSheet,
  about: AboutSheet,
  unlock: UnlockSheet
};

export type SheetName = keyof typeof SHEETS;

/** The open sheet, if there is one. */
export function Sheets({ open, onClose }: { open: SheetName | null; onClose: () => void }) {
  if (!open) return null;
  const Open = SHEETS[open];
  return <Open onClose={onClose} />;
}
