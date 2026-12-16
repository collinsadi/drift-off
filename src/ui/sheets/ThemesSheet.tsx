import { ChevronRight, EyeOff, Hand, Lock, Repeat } from 'lucide-react';
import { useState } from 'react';
import { isLocked, suggestWords } from '../../domain/plan';
import { POOL } from '../../domain/pool';
import type { Plan, PlanMode, Theme } from '../../domain/types';
import { store } from '../../lib/store';
import { Button } from '../components/buttons';
import { Notice, Row } from '../components/display';
import { Field, Option, Setting, Stepper } from '../components/inputs';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { useAppState } from '../hooks';

const MODES: { value: PlanMode; icon: typeof Lock; title: string; note: string }[] = [
  {
    value: 'blind',
    icon: EyeOff,
    title: 'Blind',
    note: `Each night it picks a word you have never seen, from ${POOL.length}, and says it only once you are asleep. You learn it in the morning. The strongest test.`
  },
  {
    value: 'sealed',
    icon: Lock,
    title: 'Your themes, in a hidden order',
    note: 'A different one of your themes each night. You hear it as you lie down, so you know it before you sleep.'
  },
  {
    value: 'single',
    icon: Repeat,
    title: 'One theme every night',
    note: 'You know the theme all along, so a hit is the weakest evidence. The other themes stay as the comparison.'
  }
];

const changePlan = (patch: Partial<Plan>) => store.update((draft) => void Object.assign(draft.plan, patch));

/** Which test the nights run, and the themes for the two that use your own. */
export function ThemesSheet({ onClose }: { onClose: () => void }) {
  const state = useAppState();
  const { plan, timing } = state;
  const locked = isLocked(state);
  const [editing, setEditing] = useState<Theme | null>(null);

  if (editing) {
    return (
      <Sheet title="Theme" onClose={() => setEditing(null)}>
        <ThemeEditor theme={editing} onDone={() => setEditing(null)} />
      </Sheet>
    );
  }

  return (
    <Sheet title="Themes" onClose={onClose}>
      <div className="form">
        {locked && (
          <Notice icon={Lock}>
            The plan is fixed once a night counts. To change it, start a new experiment under Your data: your voice and settings stay.
          </Notice>
        )}
        <div className="options" role="radiogroup" aria-label="Plan">
          {MODES.map((mode) => (
            <Option
              key={mode.value}
              icon={mode.icon}
              title={mode.title}
              note={mode.note}
              checked={plan.mode === mode.value}
              disabled={locked}
              onClick={() => changePlan({ mode: mode.value })}
            />
          ))}
        </div>

        {plan.mode === 'blind' ? (
          <>
            <p className="caption">
              The list stays hidden. Each night draws five words from it: one is said, once, as sleep begins, and the other four are never
              said, so they show how often a word turns up by chance. Your reports are typed before the word is shown. The word is said in
              your ElevenLabs voice, made as the night starts, or else by this device’s voice.
            </p>
            {timing.detection === 'clock' && (
              <Notice icon={Hand}>
                <p>
                  By the clock, the word can come while you are still awake, and then you know it. By your hand, it waits until you let go.
                </p>
                <div className="actions">
                  <Button small onClick={() => store.update((draft) => void (draft.timing.detection = 'hand'))}>
                    Catch sleep by my hand
                  </Button>
                </div>
              </Notice>
            )}
            <NightsSetting plan={plan} locked={locked} />
          </>
        ) : (
          <>
            <div className="group">
              {plan.themes.map((theme) => (
                <Row
                  key={theme.id}
                  title={theme.cue}
                  value={theme.words}
                  end={!locked && <Icon as={ChevronRight} />}
                  onClick={locked ? undefined : () => setEditing(theme)}
                />
              ))}
            </div>
            {plan.mode === 'single' && (
              <>
                <Field label="The theme for every night">
                  <select
                    className="input"
                    value={plan.singleThemeId}
                    disabled={locked}
                    onChange={(event) => changePlan({ singleThemeId: event.target.value })}
                  >
                    {plan.themes.map((theme) => (
                      <option key={theme.id} value={theme.id}>
                        {theme.cue}
                      </option>
                    ))}
                  </select>
                </Field>
                <NightsSetting plan={plan} locked={locked} />
              </>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}

function NightsSetting({ plan, locked }: { plan: Plan; locked: boolean }) {
  return (
    <Setting name="Nights">
      <Stepper label="Nights" value={plan.nights} min={3} max={14} disabled={locked} onChange={(nights) => changePlan({ nights })} />
    </Setting>
  );
}

/** One theme: how the voice says it, and which words in a report count as naming it. */
function ThemeEditor({ theme, onDone }: { theme: Theme; onDone: () => void }) {
  const [cue, setCue] = useState(theme.cue);
  const [words, setWords] = useState(theme.words);
  const [wordsEdited, setWordsEdited] = useState(Boolean(theme.wordsEdited));

  function rename(next: string) {
    setCue(next);
    // Until the word list is typed by hand, it follows the theme's name.
    if (!wordsEdited) setWords(suggestWords(next));
  }

  function save() {
    store.update((draft) => {
      const saved = draft.plan.themes.find((candidate) => candidate.id === theme.id);
      if (saved) Object.assign(saved, { cue: cue.trim(), words, wordsEdited });
    });
    onDone();
  }

  return (
    <div className="form">
      <Field label="Theme" hint={`The voice will say: “Remember to think of ${cue.trim() || '…'}.”`}>
        <input className="input" value={cue} maxLength={40} onChange={(event) => rename(event.target.value)} />
      </Field>
      <Field label="Words that count" hint="A report names this theme when it has one of these words. Separate them with commas.">
        <input
          className="input"
          value={words}
          autoCapitalize="off"
          onChange={(event) => {
            setWords(event.target.value);
            setWordsEdited(true);
          }}
        />
      </Field>
      <Button tone="primary" wide disabled={!cue.trim() || !words.trim()} onClick={save}>
        Save
      </Button>
    </div>
  );
}
