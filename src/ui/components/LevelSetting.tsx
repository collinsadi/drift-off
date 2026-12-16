import { LEVEL_MAX, LEVEL_MIN, stepLabel } from '../../domain/levels';
import { store } from '../../lib/store';
import { useAppState } from '../hooks';
import { Setting, Stepper } from './inputs';

const change = (level: number) => store.update((draft) => void (draft.sound.level = level));

/** The one sound setting: every sound of the night, softer or louder together, with the device at full volume. */
export function LevelSetting() {
  const { sound } = useAppState();
  return (
    <Setting name="Level" note="Moves every sound together">
      <Stepper
        label="Level"
        value={sound.level}
        min={LEVEL_MIN}
        max={LEVEL_MAX}
        format={stepLabel}
        names={['Softer', 'Louder']}
        onChange={change}
      />
    </Setting>
  );
}
