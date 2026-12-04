import { Clock, Hand } from 'lucide-react';
import { estimate, latencyWindow, sessionPlan } from '../../domain/schedule';
import type { Pace, Timing } from '../../domain/types';
import { store } from '../../lib/store';
import { TextButton } from '../components/buttons';
import { Labelled, Option, Segmented, Setting, Stepper } from '../components/inputs';
import { NightLine } from '../components/NightLine';
import { Sheet } from '../components/Sheet';
import { minutes } from '../format';
import { useAppState } from '../hooks';

const PACES: Pace[] = ['fast', 'average', 'slow'];

const change = (patch: Partial<Timing>) => store.update((draft) => void Object.assign(draft.timing, patch));

/** The three things about a night that differ from one sleeper to the next. The rest is the published protocol. */
export function TimingSheet({ onClose }: { onClose: () => void }) {
  const { timing } = useAppState();
  const plan = sessionPlan(timing);
  const paces = PACES.map((pace) => {
    const [min, max] = latencyWindow({ ...timing, pace });
    return { value: pace, label: `${min} to ${max} min` };
  });

  return (
    <Sheet title="Timing" onClose={onClose}>
      <div className="form">
        <div className="card">
          <NightLine plan={plan} />
          <p className="caption">About {minutes(estimate(plan).totalMs)} minutes from lying down. Then you sleep on.</p>
        </div>
        <Labelled label="You usually fall asleep in">
          <Segmented label="You usually fall asleep in" value={timing.pace} options={paces} onChange={(pace) => change({ pace })} />
        </Labelled>
        <Labelled label="How falling asleep is caught">
          <div className="options" role="radiogroup" aria-label="How falling asleep is caught">
            <Option
              icon={Clock}
              title="By the clock"
              note="Wakes you a few minutes after you would usually be asleep."
              checked={timing.detection === 'clock'}
              onClick={() => change({ detection: 'clock' })}
            />
            <Option
              icon={Hand}
              title="By your hand"
              note="Hold the space bar, or rest a finger on the screen. When sleep lets go, the app knows."
              checked={timing.detection === 'hand'}
              onClick={() => change({ detection: 'hand' })}
            />
          </div>
        </Labelled>
        <Setting name="Wake-ups">
          <Stepper label="Wake-ups" value={timing.wakeUps} min={2} max={6} onChange={(wakeUps) => change({ wakeUps })} />
        </Setting>
        {timing.extraMin > 0 && (
          <Setting name="Longer waits" note={`${timing.extraMin} minutes added after a wakeful night`}>
            <TextButton onClick={() => change({ extraMin: 0 })}>Remove</TextButton>
          </Setting>
        )}
      </div>
    </Sheet>
  );
}
