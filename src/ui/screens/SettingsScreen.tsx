import { ArrowLeft, AudioLines, ChevronRight, Database, Info, Shapes, Timer, Volume2 } from 'lucide-react';
import { stepLabel } from '../../domain/levels';
import { themeById } from '../../domain/plan';
import type { AppState } from '../../domain/types';
import { IconButton } from '../components/buttons';
import { Row } from '../components/display';
import { Icon } from '../components/Icon';
import { count, spelled } from '../format';
import { useAppState } from '../hooks';
import type { SheetName } from '../sheets/Sheets';

function voiceSummary({ voice }: AppState): string {
  if (voice.source === 'own') return 'Your own voice';
  if (voice.source === 'device') return 'This device';
  return voice.elevenlabs ? `ElevenLabs, ${voice.elevenlabs.voiceName}` : 'ElevenLabs';
}

function themesSummary({ plan }: AppState): string {
  if (plan.mode === 'single') return `${themeById(plan, plan.singleThemeId).cue}, every night`;
  return `${spelled(plan.themes.length)} themes, in a sealed order`;
}

const soundSummary = ({ sound }: AppState): string =>
  sound.level === 0 ? 'Full volume, default levels' : `Full volume, ${stepLabel(sound.level)}`;

const timingSummary = ({ timing }: AppState): string =>
  `${count(timing.wakeUps, 'wake-up')}, ${timing.detection === 'hand' ? 'by your hand' : 'by the clock'}`;

/** Everything that can be changed, each behind one row. */
export function SettingsScreen({ onBack, onOpen }: { onBack: () => void; onOpen: (sheet: SheetName) => void }) {
  const state = useAppState();
  const chevron = <Icon as={ChevronRight} />;

  return (
    <main className="screen screen--plain">
      <header className="screen__head screen__head--start">
        <IconButton icon={ArrowLeft} label="Back" onClick={onBack} />
        <h1 className="title">Settings</h1>
      </header>
      <div className="group">
        <Row icon={AudioLines} title="Voice" value={voiceSummary(state)} end={chevron} onClick={() => onOpen('voice')} />
        <Row icon={Volume2} title="Sound" value={soundSummary(state)} end={chevron} onClick={() => onOpen('sound')} />
        <Row icon={Shapes} title="Themes" value={themesSummary(state)} end={chevron} onClick={() => onOpen('themes')} />
        <Row icon={Timer} title="Timing" value={timingSummary(state)} end={chevron} onClick={() => onOpen('timing')} />
      </div>
      <div className="group">
        <Row icon={Database} title="Your data" value="Download or erase" end={chevron} onClick={() => onOpen('data')} />
        <Row icon={Info} title="About" value="The method, privacy, version" end={chevron} onClick={() => onOpen('about')} />
      </div>
    </main>
  );
}
