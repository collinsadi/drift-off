import { ChevronRight, EyeOff, Info, KeyRound, Lock, MicOff, Moon, Settings, Sunrise, TriangleAlert } from 'lucide-react';
import { recordableLines } from '../../domain/lines';
import { countedNights, isRevealed, plannedNights, themeById, voicedThemes } from '../../domain/plan';
import { estimate, sessionPlan } from '../../domain/schedule';
import { isWrittenUp, timingAdvice } from '../../domain/scoring';
import { db } from '../../lib/db';
import { deviceVoice } from '../../lib/speech';
import { store } from '../../lib/store';
import { session, speed, type StartProblem } from '../../session/session';
import { Button, IconButton, TextButton } from '../components/buttons';
import { Notice } from '../components/display';
import { Icon } from '../components/Icon';
import { NightLine } from '../components/NightLine';
import { Slide } from '../components/Slide';
import { count, minutes, spelled } from '../format';
import { useAppState, useClipStates, useKeyStatus, useSession, type Route } from '../hooks';
import type { SheetName } from '../sheets/Sheets';

interface TonightProps {
  onGo: (route: Route) => void;
  onOpen: (sheet: SheetName) => void;
}

/** The home screen: what tonight holds, and the one control that starts it. */
export function TonightScreen({ onGo, onOpen }: TonightProps) {
  const state = useAppState();
  const view = useSession();
  const done = countedNights(state.nights).length;
  const planned = plannedNights(state.plan);
  const plan = sessionPlan(state.timing, { blind: state.plan.mode === 'blind' });

  return (
    <main className="screen">
      <header className="screen__head">
        <h1 className="title">Tonight</h1>
        <IconButton icon={Settings} label="Settings" onClick={() => onGo('settings')} />
      </header>

      {done >= planned ? (
        <>
          <section className="tonight">
            <p className="tonight__night">{spelled(planned)} nights done</p>
            <p className="tonight__plan">The experiment is complete. See what the nights say.</p>
          </section>
          <Attention onGo={onGo} onOpen={onOpen} />
          <footer className="screen__foot">
            <Button tone="primary" wide onClick={() => onGo('results')}>
              See the results
            </Button>
          </footer>
        </>
      ) : (
        <>
          <section className="tonight">
            <p className="tonight__night">
              Night {done + 1} of {planned}
              {speed > 1 && <span className="tag tag--quiet">Test speed ×{speed}</span>}
            </p>
            <p className="tonight__plan">
              About {minutes(estimate(plan).totalMs)} minutes:{' '}
              <span className="nowrap">{spelled(plan.wakeUps).toLowerCase()} wake-ups</span> as you fall asleep, then you sleep on.
            </p>
            <NightLine plan={plan} />
            <button type="button" className="pill" onClick={() => onOpen('themes')}>
              <Icon as={PILL_ICON[state.plan.mode]} size={16} />
              {state.plan.mode === 'blind'
                ? 'Tonight’s word is hidden until morning'
                : state.plan.mode === 'sealed'
                  ? 'Tonight’s theme is sealed'
                  : `Tonight’s theme: ${themeById(state.plan, state.plan.singleThemeId).cue}`}
              <Icon as={ChevronRight} size={16} />
            </button>
          </section>
          <Attention onGo={onGo} onOpen={onOpen} />
          <footer className="screen__foot">
            <Slide label="Good night" icon={Moon} pending={view.starting} onDone={() => void session.begin()} />
            <TextButton disabled={view.starting} onClick={() => void session.begin({ rehearsal: true })}>
              Rehearse for two minutes
            </TextButton>
            <p className="caption">Volume all the way up, this screen left open, charger in.</p>
          </footer>
        </>
      )}
    </main>
  );
}

const PILL_ICON = { blind: EyeOff, sealed: Lock, single: Moon };

const START_PROBLEM: Record<StartProblem, string> = {
  'microphone-refused':
    'The microphone is blocked, so your reports cannot be recorded. Allow it in the browser’s site settings, then start again.',
  'microphone-unavailable': 'This browser cannot record. Use a current Chrome or Safari, on an https address.',
  'no-voice': 'This browser has no voice of its own, and the voice you chose is not ready.',
  'key-locked': 'Tonight’s word is made with ElevenLabs as the night starts, and your key is locked. Unlock it, then start again.',
  unexpected: 'The night could not start. Reload the page and try again.'
};

/** The one thing that most needs attention before tonight, if anything does. Never more than one. */
function Attention({ onGo, onOpen }: TonightProps) {
  const state = useAppState();
  const view = useSession();
  const keyStatus = useKeyStatus();
  const lines = recordableLines(voicedThemes(state.plan));
  const clips = useClipStates(state.voice.source, lines, voicedThemes(state.plan));
  const unready = lines.filter((line) => clips[line] && clips[line] !== 'ready').length;
  const last = countedNights(state.nights).at(-1);
  const advice = last && !last.adviceAnswered ? timingAdvice(last) : null;

  const answerAdvice = (addMinutes: number) =>
    store.update((draft) => {
      const night = draft.nights.find((candidate) => candidate.id === last?.id);
      if (night) night.adviceAnswered = true;
      draft.timing.extraMin += addMinutes;
    });

  if (view.problem) {
    const microphone = view.problem === 'microphone-refused' || view.problem === 'microphone-unavailable';
    return (
      <Notice icon={microphone ? MicOff : TriangleAlert} problem>
        <p>{START_PROBLEM[view.problem]}</p>
        {microphone && (
          <div className="actions">
            <Button small onClick={() => void session.begin({ rehearsal: view.rehearsal, withoutMicrophone: true })}>
              Start without recording
            </Button>
          </div>
        )}
        {view.problem === 'no-voice' && (
          <div className="actions">
            <Button small onClick={() => onOpen('voice')}>
              Choose a voice
            </Button>
          </div>
        )}
        {view.problem === 'key-locked' && (
          <div className="actions">
            <Button small onClick={() => onOpen('unlock')}>
              Unlock
            </Button>
          </div>
        )}
      </Notice>
    );
  }

  if (!db.persistent) {
    return (
      <Notice icon={TriangleAlert} problem>
        <p>This window cannot keep anything once it closes. Use an ordinary window, not a private one.</p>
      </Notice>
    );
  }

  if (last && (!isWrittenUp(last) || !isRevealed(last))) {
    return (
      <Notice icon={Sunrise}>
        <p>
          {isWrittenUp(last)
            ? 'Last night’s word is waiting to be revealed.'
            : last.draw
              ? 'Last night’s reports are waiting to be typed up. Then its word is revealed.'
              : 'Last night’s reports are waiting to be typed up.'}
        </p>
        <div className="actions">
          <Button small onClick={() => onGo('morning')}>
            Open Morning
          </Button>
        </div>
      </Notice>
    );
  }

  if (advice) {
    return (
      <Notice icon={Info}>
        <p>
          You were still awake at {advice.awake} of last night’s {advice.rated} wake-ups. Wait {advice.addMinutes} minutes longer tonight?
        </p>
        <div className="actions">
          <Button small onClick={() => answerAdvice(advice.addMinutes)}>
            Wait longer
          </Button>
          <Button small onClick={() => answerAdvice(0)}>
            Keep the timing
          </Button>
        </div>
      </Notice>
    );
  }

  // A blind night's word is made with ElevenLabs as the night starts, which needs the key open.
  if (state.plan.mode === 'blind' && state.voice.source !== 'device' && state.voice.elevenlabs && keyStatus === 'locked') {
    return (
      <Notice icon={KeyRound}>
        <p>
          Unlock your ElevenLabs key before you start, so it can say tonight’s hidden word.
          {deviceVoice.available ? ' If you don’t, this device’s voice will.' : ''}
        </p>
        <div className="actions">
          <Button small onClick={() => onOpen('unlock')}>
            Unlock
          </Button>
        </div>
      </Notice>
    );
  }

  if (unready > 0) {
    return (
      <Notice icon={Info}>
        <p>
          {count(unready, 'voice line')} {unready === 1 ? 'is' : 'are'} not ready, so this device’s voice will say{' '}
          {unready === 1 ? 'it' : 'them'}.
        </p>
        <div className="actions">
          <Button small onClick={() => onOpen('voice')}>
            Open Voice
          </Button>
        </div>
      </Notice>
    );
  }

  return null;
}
