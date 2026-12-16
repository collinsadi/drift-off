import { Captions, ChevronLeft, ChevronRight, Eye, KeyRound, Lock, Sunrise, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { countedNights, isRevealed, nightTheme, nightThemes, themeName } from '../../domain/plan';
import { isWrittenUp, mentions, themesIn } from '../../domain/scoring';
import type { Night, Plan, Round, SleepState } from '../../domain/types';
import { apiKey } from '../../lib/api-key';
import { transcribeReport } from '../../lib/reports';
import { store } from '../../lib/store';
import { Button, IconButton, TextButton } from '../components/buttons';
import { Empty, Notice } from '../components/display';
import { Icon } from '../components/Icon';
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

const editNight = (nightId: string, recipe: (night: Night) => void) =>
  store.update((draft) => {
    const night = draft.nights.find((candidate) => candidate.id === nightId);
    if (night) recipe(night);
  });

const editMorning = (nightId: string, text: string) => editNight(nightId, (night) => void (night.morning = { text, loggedAt: Date.now() }));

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
  const revealed = isRevealed(night);
  // A blind night's reports are fixed once its word is shown, so nothing typed can lean towards it.
  const fixed = Boolean(night.draw && revealed);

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
        {revealed ? (
          <p className="display">
            {night.draw ? 'The word was' : 'The theme was'} {nightTheme(night, state.plan).cue}
          </p>
        ) : (
          <p className="display">The word is still hidden</p>
        )}
        {night.draw && revealed && <Revealed night={night} plan={state.plan} />}
      </section>

      {night.draw && !revealed && (
        <section className="card report">
          <h2 className="heading">Before you see it</h2>
          <input
            className="input"
            aria-label="A word you caught in the night"
            placeholder="A word you caught in the night, if any"
            autoCapitalize="off"
            value={night.caught ?? ''}
            onChange={(event) => editNight(night.id, (draft) => void (draft.caught = event.target.value))}
          />
          <p className="caption">If you think you heard the word in the night, type it now. Leave it empty if nothing came through.</p>
        </section>
      )}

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
          <Report
            key={round.index}
            night={night}
            round={round}
            plan={state.plan}
            canTranscribe={keyStatus === 'ready' && !fixed}
            showThemes={revealed}
            fixed={fixed}
          />
        ))}
        <section className="card report">
          <h2 className="heading">The rest of the night</h2>
          <textarea
            className="input"
            aria-label="Dreams from the rest of the night"
            placeholder="Any dream you remember from later on. Leave it empty if there was none."
            value={night.morning.text ?? ''}
            readOnly={fixed}
            onChange={(event) => editMorning(night.id, event.target.value)}
          />
        </section>
        {night.draw && !revealed && (
          <section className="card report">
            <Button
              tone="primary"
              wide
              icon={Eye}
              disabled={!isWrittenUp(night)}
              onClick={() => editNight(night.id, (draft) => void (draft.revealedAt = Date.now()))}
            >
              Reveal the word
            </Button>
            <p className="caption">
              {isWrittenUp(night)
                ? 'Once you see it, what you typed is fixed, so none of it can lean towards the word.'
                : 'Type every report and say whether you were asleep first, along with any dream from later on.'}
            </p>
          </section>
        )}
      </div>
    </main>
  );
}

/** What a blind night's reveal adds: the four words never said, and whether the word was caught in the night. */
function Revealed({ night, plan }: { night: Night; plan: Plan }) {
  const word = nightTheme(night, plan);
  const others = nightThemes(night, plan).filter((theme) => theme.id !== night.themeId);
  const caught = night.caught?.trim();
  return (
    <>
      <p className="lead">Drawn with it and never said: {others.map((theme) => themeName(theme)).join(', ')}.</p>
      <p className="caption">
        <Icon as={Lock} size={14} />{' '}
        {!caught
          ? 'You caught no word in the night.'
          : mentions(caught, word.words)
            ? `You caught it in the night: “${caught}”.`
            : `You thought you caught “${caught}”, which was not it.`}{' '}
        The reports are fixed.
      </p>
    </>
  );
}

interface ReportProps {
  night: Night;
  round: Round;
  plan: Plan;
  canTranscribe: boolean;
  /** False while a blind night's word is hidden: the tags would give it away. */
  showThemes: boolean;
  /** True once a blind night is revealed: nothing more can be changed. */
  fixed: boolean;
}

/** One wake-up: the recording, what was said, and whether the sleeper was asleep. */
function Report({ night, round, plan, canTranscribe, showThemes, fixed }: ReportProps) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const transcript = round.transcript ?? '';
  const named = showThemes ? themesIn(transcript, nightThemes(night, plan)) : [];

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
        {round.wokenAt && (
          <span className="caption">
            {clockTime(round.wokenAt)}
            {(round.wakeTries ?? 1) > 1 && `, woken on try ${round.wakeTries}`}
          </span>
        )}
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
        readOnly={fixed}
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
              Names {themeName(nightThemes(night, plan).find((theme) => theme.id === id) ?? { cue: id })}
            </span>
          ))}
        </div>
      )}
      <Labelled label="Were you asleep?">
        <Segmented
          label="Were you asleep?"
          value={round.state}
          options={STATES}
          disabled={fixed}
          onChange={(state) => editRound(night.id, round.index, { state })}
        />
      </Labelled>
    </article>
  );
}
