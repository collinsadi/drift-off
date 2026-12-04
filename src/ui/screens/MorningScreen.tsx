import { Captions, ChevronLeft, ChevronRight, KeyRound, Sunrise, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { countedNights, themeById, themeName } from '../../domain/plan';
import { themesIn } from '../../domain/scoring';
import type { Night, Plan, Round, SleepState } from '../../domain/types';
import { apiKey } from '../../lib/api-key';
import { transcribeReport } from '../../lib/reports';
import { store } from '../../lib/store';
import { Button, IconButton, TextButton } from '../components/buttons';
import { Empty, Notice } from '../components/display';
import { Labelled, Segmented } from '../components/inputs';
import { Player } from '../components/Player';
import { clockTime, errorMessage, weekday } from '../format';
import { useAppState, useKeyStatus } from '../hooks';
import type { SheetName } from '../sheets/Sheets';

const STATES: { value: SleepState; label: string }[] = [
  { value: 'awake', label: 'Awake' },
  { value: 'halfway', label: 'Half asleep' },
  { value: 'asleep', label: 'Asleep' }
];

const editRound = (nightId: string, index: number, patch: Partial<Round>) =>
  store.update((draft) => {
    const round = draft.nights.find((night) => night.id === nightId)?.rounds.find((candidate) => candidate.index === index);
    if (round) Object.assign(round, patch);
  });

const editMorning = (nightId: string, text: string) =>
  store.update((draft) => {
    const night = draft.nights.find((candidate) => candidate.id === nightId);
    if (night) night.morning = { text, loggedAt: Date.now() };
  });

/** Where a night is written up: each report typed out, and whether you were asleep when you gave it. */
export function MorningScreen({ onOpen }: { onOpen: (sheet: SheetName) => void }) {
  const state = useAppState();
  const keyStatus = useKeyStatus();
  const nights = countedNights(state.nights);
  const [chosen, setChosen] = useState<string | null>(null);
  const night = nights.find((candidate) => candidate.id === chosen) ?? nights.at(-1);

  if (!night) {
    return (
      <main className="screen">
        <header className="screen__head">
          <h1 className="title">Morning</h1>
        </header>
        <Empty icon={Sunrise} title="Nothing to write up yet">
          After a night, the reports you recorded wait here to be typed up.
        </Empty>
      </main>
    );
  }

  const at = nights.indexOf(night);
  const untyped = night.rounds.some((round) => round.recording && !round.transcript?.trim());

  return (
    <main className="screen">
      <header className="screen__head">
        <h1 className="title">Morning</h1>
        {nights.length > 1 && (
          <div className="pager">
            <IconButton icon={ChevronLeft} label="The night before" disabled={at === 0} onClick={() => setChosen(nights[at - 1].id)} />
            <IconButton
              icon={ChevronRight}
              label="The night after"
              disabled={at === nights.length - 1}
              onClick={() => setChosen(nights[at + 1].id)}
            />
          </div>
        )}
      </header>

      <section className="reveal">
        <p className="caption">
          Night {night.number}, {weekday(night.startedAt)}
        </p>
        <p className="display">The theme was {themeById(state.plan, night.themeId).cue}</p>
      </section>

      {keyStatus === 'locked' && untyped && (
        <Notice icon={KeyRound}>
          <p>Unlock your ElevenLabs key to have the recordings transcribed for you.</p>
          <div className="actions">
            <Button small onClick={() => onOpen('unlock')}>
              Unlock
            </Button>
          </div>
        </Notice>
      )}

      <div className="reports">
        {night.rounds.map((round) => (
          <Report key={round.index} night={night} round={round} plan={state.plan} canTranscribe={keyStatus === 'ready'} />
        ))}
        <section className="card report">
          <h2 className="heading">The rest of the night</h2>
          <textarea
            className="input"
            aria-label="Dreams from the rest of the night"
            placeholder="Any dream you remember from later on. Leave it empty if there was none."
            value={night.morning.text ?? ''}
            onChange={(event) => editMorning(night.id, event.target.value)}
          />
        </section>
      </div>
    </main>
  );
}

/** One wake-up: the recording, what was said, and whether the sleeper was asleep. */
function Report({ night, round, plan, canTranscribe }: { night: Night; round: Round; plan: Plan; canTranscribe: boolean }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const transcript = round.transcript ?? '';
  const named = themesIn(transcript, plan.themes);

  async function transcribe() {
    const key = apiKey.get();
    if (!key || !round.recording) return;
    setBusy(true);
    setProblem(null);
    try {
      editRound(night.id, round.index, { transcript: await transcribeReport(key, round.recording) });
    } catch (error) {
      setProblem(errorMessage(error));
    }
    setBusy(false);
  }

  return (
    <article className="card report">
      <header className="report__head">
        <h2 className="heading">Wake-up {round.index}</h2>
        {round.wokenAt && <span className="caption">{clockTime(round.wokenAt)}</span>}
      </header>
      {round.recording ? (
        <Player source={round.recording} label={`wake-up ${round.index}`} />
      ) : (
        <p className="caption">Nothing was recorded. Write what you remember saying.</p>
      )}
      <textarea
        className="input"
        aria-label={`What you said at wake-up ${round.index}`}
        placeholder="Type what you said, word for word"
        value={transcript}
        onChange={(event) => editRound(night.id, round.index, { transcript: event.target.value })}
      />
      {canTranscribe && round.recording && !transcript.trim() && (
        <TextButton accent icon={Captions} busy={busy} onClick={() => void transcribe()}>
          {busy ? 'Transcribing' : 'Transcribe with ElevenLabs'}
        </TextButton>
      )}
      {problem && (
        <Notice icon={TriangleAlert} problem>
          <p>{problem}</p>
        </Notice>
      )}
      {named.length > 0 && (
        <div className="report__tags">
          {named.map((id) => (
            <span key={id} className={`tag${id === night.themeId ? '' : ' tag--quiet'}`}>
              Names {themeName(themeById(plan, id))}
            </span>
          ))}
        </div>
      )}
      <Labelled label="Were you asleep?">
        <Segmented
          label="Were you asleep?"
          value={round.state}
          options={STATES}
          onChange={(state) => editRound(night.id, round.index, { state })}
        />
      </Labelled>
    </article>
  );
}
