import { Sheet } from '../components/Sheet';
import { VoiceSetup } from '../voice/VoiceSetup';

export function VoiceSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Voice" onClose={onClose}>
      <VoiceSetup />
    </Sheet>
  );
}
