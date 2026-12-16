import { Sunrise } from 'lucide-react';
import { useEffect, useState, type PointerEvent } from 'react';
import { microphone } from '../../lib/recorder';
import { onTick } from '../../lib/ticker';
import type { Phase } from '../../session/engine';
import { session, speed, type SessionView } from '../../session/session';
import { Button } from '../components/buttons';
import { LevelSetting } from '../components/LevelSetting';
import { Player } from '../components/Player';
import { Slide } from '../components/Slide';
import { SoundWave } from '../components/SoundWave';
import { clockTime, count } from '../format';
import { useSession } from '../hooks';

const STATUS: Record<Phase, string> = {
  settle: 'Lie back and close your eyes',
  cue: 'Listen',
  drift: 'Let yourself fall asleep',
  'soft-cue': 'Whispering the theme',
  sleep: 'Leaving you to sleep',
  wake: 'Waking you',
  report: 'Recording. Say what was in your mind.',
  check: 'Were you asleep?',
  back: 'Back to sleep',
  end: 'Sleep well'
};

const touch = window.matchMedia('(pointer: coarse)').matches;

function statusOf(view: SessionView): string {
  if (view.phase === 'drift' && view.hand === 'waiting') return touch ? 'Rest a finger on the screen' : 'Hold the space bar';
  if (view.phase === 'drift' && view.hand === 'held') return 'Holding. Sleep will let go for you.';
  return STATUS[view.phase];
}

/** The time of day, redrawn when the minute changes. */
function useClock(): string {
  const [time, setTime] = useState(() => clockTime(Date.now()));
  useEffect(() => onTick(() => setTime(clockTime(Date.now()))), []);
  return time;
}

/** While a night runs by hand, the space bar is the sensor: it must not scroll the page or press a button. */
function useSpaceBar(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== 'Space') return;
      event.preventDefault();
      if (event.type === 'keyup') session.release('space');
      else if (!event.repeat) session.press('space');
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
      session.release('space');
    };
  }, [enabled]);
}

/** The screen a session runs on: black, with the time, what is happening, and the way out. */
export function NightScreen() {
  const view = useSession();
  const time = useClock();
  const byHand = view.active && view.plan?.detection === 'hand';
  useSpaceBar(byHand);

  if (view.outcome) return <Outcome view={view} />;

  // A finger on the screen is the sensor too. The slide is the way out, so it does not count as a hold.
  const onSlide = (event: PointerEvent) => (event.target as Element).closest('.slide') !== null;
  const finger = (event: PointerEvent) => `pointer-${event.pointerId}`;

  return (
    <main
      className="night night--live"
      onPointerDown={(event) => byHand && !onSlide(event) && session.press(finger(event))}
      onPointerUp={(event) => session.release(finger(event))}
      onPointerCancel={(event) => session.release(finger(event))}
    >
      <div className="night__column">
        <header className="night__head">
          <span>{view.rehearsal ? 'Rehearsal' : `Night ${view.night}${speed > 1 ? `, test speed ×${speed}` : ''}`}</span>
          <span>
            Wake-up {view.round} of {view.wakeUps}
          </span>
        </header>
        <div className="night__centre">
          <p className="numeral night__clock">{time}</p>
          <p className="night__status" role="status">
            {statusOf(view)}
          </p>
          <SoundWave stream={microphone.stream} recording={view.recording} />
        </div>
        <Slide tone="amber" label={view.rehearsal ? 'End the rehearsal' : 'End the night'} icon={Sunrise} onDone={() => session.end()} />
      </div>
    </main>
  );
}

function outcomeText(view: SessionView): { title: string; text: string } {
  if (view.rehearsal) {
    const level =
      'Too loud or too soft? Keep the volume all the way up and change the level here, or let Find my level in Settings set it, then rehearse again.';
    return {
      title: 'That is a night, in two minutes',
      text: view.takes.length > 0 ? `This is what the microphone heard. ${level}` : level
    };
  }
  if (!view.counted)
    return {
      title: 'The night is ended',
      text: 'It ended before the first report, so it does not count. The themes still to come have been shuffled again.'
    };
  return {
    title: view.outcome === 'finished' ? 'Sleep well' : 'The night is ended',
    text: `${count(view.reports, 'report')} saved. Type ${view.reports === 1 ? 'it' : 'them'} up in the morning.`
  };
}

/** What stays on the screen after a session, until it is closed. */
function Outcome({ view }: { view: SessionView }) {
  const { title, text } = outcomeText(view);
  return (
    <main className="night">
      <div className="night__column">
        <div className="night__centre night__centre--outcome">
          <h1 className="title">{title}</h1>
          <p className="lead">{text}</p>
          {view.takes.map((take, index) => (
            <Player key={index} source={take} label={`report ${index + 1}`} />
          ))}
          {view.rehearsal && (
            <div className="card">
              <LevelSetting />
            </div>
          )}
        </div>
        <Button wide onClick={() => void session.dismiss()}>
          Close
        </Button>
      </div>
    </main>
  );
}
