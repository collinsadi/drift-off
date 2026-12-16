import { Bell, Ear, Play, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { clampStep, LEVEL_MAX, LEVEL_MIN } from '../../domain/levels';
import { store } from '../../lib/store';
import { hearWakeUp, hearWhisper, hushVoice, rampWhisper } from '../../session/voice';
import { Button, TextButton } from '../components/buttons';
import { Notice } from '../components/display';
import { LevelSetting } from '../components/LevelSetting';
import { Sheet } from '../components/Sheet';

type Sample = 'whisper' | 'wake-up';

const setLevel = (step: number) => store.update((draft) => void (draft.sound.level = clampStep(step)));

/** Full volume, one level for everything, a way to find that level, and a way to hear both ends of it. */
export function SoundSheet({ onClose }: { onClose: () => void }) {
  const [playing, setPlaying] = useState<Sample | null>(null);
  /** While finding the level: the step whose whisper is playing. */
  const [finding, setFinding] = useState<number | null>(null);
  const [found, setFound] = useState<'set' | 'top' | null>(null);
  const ramp = useRef<AbortController | null>(null);
  const step = useRef(LEVEL_MIN);

  // Closing the sheet part of the way through stops the whisper.
  useEffect(
    () => () => {
      if (!ramp.current) return;
      ramp.current.abort();
      hushVoice();
    },
    []
  );

  async function hear(sample: Sample) {
    setPlaying(sample);
    try {
      await (sample === 'whisper' ? hearWhisper : hearWakeUp)(store.get());
    } finally {
      setPlaying(null);
    }
  }

  async function find() {
    const controller = new AbortController();
    ramp.current = controller;
    setFound(null);
    setFinding(LEVEL_MIN);
    await rampWhisper(
      store.get(),
      (next) => {
        step.current = next;
        setFinding(next);
      },
      controller.signal
    );
    if (!controller.signal.aborted) {
      setLevel(LEVEL_MAX);
      setFound('top');
    }
    ramp.current = null;
    setFinding(null);
  }

  function stop() {
    ramp.current?.abort();
    hushVoice();
  }

  function heard() {
    stop();
    // One step over the first whisper made out clearly: soft awake, and still there when drowsy.
    setLevel(step.current + 1);
    setFound('set');
  }

  return (
    <Sheet title="Sound" onClose={onClose}>
      <div className="form">
        <Notice icon={Volume2}>
          <p>
            Turn this device’s volume all the way up, and leave it there. Drift-off sets every sound from that point: the whisper stays a
            whisper, and a wake-up starts soft and rises only if you don’t answer.
          </p>
        </Notice>
        {finding === null ? (
          <div className="card">
            <LevelSetting />
            {found && (
              <p className="caption">
                {found === 'set'
                  ? 'Set one step over where you first made out the words.'
                  : 'It reached the top before you made out the words, so it is set to the loudest. This speaker may be too quiet for a whisper.'}
              </p>
            )}
            <div className="actions">
              <Button small icon={Ear} disabled={playing !== null} onClick={() => void find()}>
                Find my level
              </Button>
              <Button small icon={Play} busy={playing === 'whisper'} disabled={playing !== null} onClick={() => void hear('whisper')}>
                Hear the whisper
              </Button>
              <Button small icon={Bell} busy={playing === 'wake-up'} disabled={playing !== null} onClick={() => void hear('wake-up')}>
                Hear the wake-up
              </Button>
            </div>
          </div>
        ) : (
          <div className="card finder">
            <p>
              Lie where you sleep. The whisper starts too soft to hear and grows a little each time. Tap as soon as you can make out the
              words.
            </p>
            <Button tone="primary" wide onClick={heard}>
              I can make out the words
            </Button>
            <div className="finder__foot">
              <TextButton onClick={stop}>Stop</TextButton>
              <span className="caption">
                Step {finding - LEVEL_MIN + 1} of {LEVEL_MAX - LEVEL_MIN + 1}
              </span>
            </div>
          </div>
        )}
        <p className="caption">
          Find my level takes under a minute: do it lying where you sleep. On a phone, press volume up while a sound is playing, so the
          buttons change the right volume.
        </p>
      </div>
    </Sheet>
  );
}
