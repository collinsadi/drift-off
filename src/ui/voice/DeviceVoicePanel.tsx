import { Play, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { store } from '../../lib/store';
import { sayLine } from '../../session/voice';
import { Button } from '../components/buttons';
import { Notice } from '../components/display';
import { useDeviceVoice } from '../hooks';

/** The device's own voice needs no setting up: it can only be heard. */
export function DeviceVoicePanel() {
  const available = useDeviceVoice();
  const [playing, setPlaying] = useState(false);

  if (!available) {
    return (
      <Notice icon={TriangleAlert} problem>
        This browser has no voice of its own. Choose one of the other two.
      </Notice>
    );
  }

  async function hear() {
    setPlaying(true);
    try {
      await sayLine(store.get(), 'wake');
    } finally {
      setPlaying(false);
    }
  }

  return (
    <Button icon={Play} wide disabled={playing} onClick={() => void hear()}>
      Hear it
    </Button>
  );
}
