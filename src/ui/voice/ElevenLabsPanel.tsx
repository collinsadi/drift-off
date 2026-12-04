import { useKeyStatus } from '../hooks';
import { KeyForm } from './KeyForm';
import { UnlockForm } from './UnlockForm';
import { VoiceMaker } from './VoiceMaker';

/** Bring your own key: first the key, then a voice and how it should speak, then the lines. */
export function ElevenLabsPanel() {
  const status = useKeyStatus();
  if (status === 'none') return <KeyForm />;
  if (status === 'locked') return <UnlockForm />;
  return <VoiceMaker />;
}
