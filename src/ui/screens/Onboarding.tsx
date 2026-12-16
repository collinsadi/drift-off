import { ArrowLeft, Ear, Lock, Mic, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { store } from '../../lib/store';
import { session } from '../../session/session';
import { Button, IconButton, TextButton } from '../components/buttons';
import { Dots } from '../components/display';
import { DuetMark } from '../components/DuetMark';
import { Icon } from '../components/Icon';
import { VoiceSetup } from '../voice/VoiceSetup';

const STEPS = 3;

const POINTS: { icon: LucideIcon; text: string }[] = [
  { icon: Ear, text: 'As you fall asleep, a voice names a theme.' },
  { icon: Mic, text: 'A few minutes later it wakes you and records what was in your mind. Four times, in the first hour.' },
  { icon: Lock, text: 'The theme changes each night, in an order you are not told, so a hit cannot be a guess.' }
];

const finish = () => store.update((draft) => void (draft.onboarded = true));

/** The first visit: what this is, which voice, and a rehearsal. */
export function Onboarding() {
  const [step, setStep] = useState(0);
  const next = () => setStep(step + 1);

  return (
    <main className="screen screen--plain">
      <header className="screen__head">
        {step === 0 ? <DuetMark /> : <IconButton icon={ArrowLeft} label="Back" onClick={() => setStep(step - 1)} />}
        <Dots count={STEPS} at={step} />
      </header>

      {step === 0 && (
        <>
          <h1 className="title">Can a whisper steer what you dream?</h1>
          <p className="lead onboarding__lead">Five nights will tell you. Drift-off runs the experiment, and you are the subject.</p>
          <ul className="points">
            {POINTS.map((point) => (
              <li key={point.text}>
                <Icon as={point.icon} size={22} />
                <span>{point.text}</span>
              </li>
            ))}
          </ul>
          <footer className="screen__foot">
            <Button tone="primary" wide onClick={next}>
              Set it up
            </Button>
          </footer>
        </>
      )}

      {step === 1 && (
        <>
          <h1 className="title">Choose the voice</h1>
          <p className="lead onboarding__lead">It names the theme and wakes you. You can change it later.</p>
          <VoiceSetup />
          <footer className="screen__foot">
            <Button tone="primary" wide onClick={next}>
              Continue
            </Button>
          </footer>
        </>
      )}

      {step === 2 && (
        <>
          <h1 className="title">Rehearse it once</h1>
          <p className="lead onboarding__lead">
            Two minutes, start to finish: the cue, two wake-ups, and what you said played back. First turn this device’s volume all the way
            up: Drift-off keeps every sound soft from there.
          </p>
          <p className="small muted">Your browser will ask to use the microphone. Recordings stay on this device.</p>
          <footer className="screen__foot">
            <Button
              tone="primary"
              wide
              onClick={() => {
                finish();
                void session.begin({ rehearsal: true });
              }}
            >
              Start the rehearsal
            </Button>
            <TextButton onClick={finish}>Skip it for now</TextButton>
          </footer>
        </>
      )}
    </main>
  );
}
