import { AudioLines, Mic, Volume2 } from 'lucide-react';
import type { VoiceSource } from '../../domain/types';
import { store } from '../../lib/store';
import { Option } from '../components/inputs';
import { useAppState } from '../hooks';
import { DeviceVoicePanel } from './DeviceVoicePanel';
import { ElevenLabsPanel } from './ElevenLabsPanel';
import { OwnVoicePanel } from './OwnVoicePanel';

const choose = (source: VoiceSource) => store.update((draft) => void (draft.voice.source = source));

/** The three voices, and under them whatever the chosen one needs. */
export function VoiceSetup() {
  const { voice } = useAppState();
  return (
    <>
      <div className="options" role="radiogroup" aria-label="Voice">
        <Option
          icon={AudioLines}
          title="ElevenLabs"
          note="A natural voice that can whisper. Uses your own API key."
          checked={voice.source === 'elevenlabs'}
          onClick={() => choose('elevenlabs')}
        />
        <Option
          icon={Mic}
          title="Your own voice"
          note="Record a few short lines. Nothing leaves this device."
          checked={voice.source === 'own'}
          onClick={() => choose('own')}
        />
        <Option
          icon={Volume2}
          title="This device"
          note="Ready now. Plainer, and a little robotic."
          checked={voice.source === 'device'}
          onClick={() => choose('device')}
        />
      </div>
      <div className="voice-panel">
        {voice.source === 'elevenlabs' && <ElevenLabsPanel />}
        {voice.source === 'own' && <OwnVoicePanel />}
        {voice.source === 'device' && <DeviceVoicePanel />}
      </div>
    </>
  );
}
