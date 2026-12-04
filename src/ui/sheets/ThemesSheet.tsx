import { ChevronRight, Lock } from 'lucide-react';
import { useState } from 'react';
import { isLocked, suggestWords } from '../../domain/plan';
import type { PlanMode, Theme } from '../../domain/types';
import { store } from '../../lib/store';
import { Button } from '../components/buttons';
import { Notice, Row } from '../components/display';
import { Field, Segmented, Setting, Stepper } from '../components/inputs';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { useAppState } from '../hooks';

const MODES: { value: PlanMode; label: string }[] = [
  { value: 'sealed', label: 'New each night' },
  { value: 'single', label: 'Same every night' }
];

const ABOUT_MODE: Record<PlanMode, string> = {
  sealed: 'The order is drawn in secret when the first night starts. You learn each night’s theme when the voice says it.',
  single: 'You will know the theme before you sleep, so a hit is weaker evidence. The other four stay as the comparison.'
};

/** The themes, and whether they come in a sealed order or one is used every night. */
export function ThemesSheet({ onClose }: { onClose: () => void }) {
  const state = useAppState();
  const { plan } = state;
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
        {locked && <Notice icon={Lock}>The plan is fixed once a night counts. To start again, erase everything under Your data.</Notice>}
        <Segmented
          label="Plan"
          value={plan.mode}
          options={MODES}
          disabled={locked}
          onChange={(mode) => store.update((draft) => void (draft.plan.mode = mode))}
        />
        <p className="caption">{ABOUT_MODE[plan.mode]}</p>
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
                onChange={(event) => store.update((draft) => void (draft.plan.singleThemeId = event.target.value))}
              >
                {plan.themes.map((theme) => (
                  <option key={theme.id} value={theme.id}>
                    {theme.cue}
                  </option>
                ))}
              </select>
            </Field>
            <Setting name="Nights">
              <Stepper
                label="Nights"
                value={plan.nights}
                min={3}
                max={14}
                disabled={locked}
                onChange={(nights) => store.update((draft) => void (draft.plan.nights = nights))}
              />
            </Setting>
          </>
        )}
      </div>
    </Sheet>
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
