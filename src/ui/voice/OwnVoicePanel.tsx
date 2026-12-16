import { Mic, MicOff, Square } from 'lucide-react';
import { useEffect, useState } from 'react';
import { lineText, recordableLines, type LineId } from '../../domain/lines';
import { voicedThemes } from '../../domain/plan';
import type { Theme } from '../../domain/types';
import { microphone, type MicProblem } from '../../lib/recorder';
import { keepRecordedLine } from '../../lib/voice-lines';
import type { Recording } from '../../lib/wav';
import { Button, TextButton } from '../components/buttons';
import { Notice } from '../components/display';
import { Icon } from '../components/Icon';
import { Player } from '../components/Player';
import { count } from '../format';
import { useAppState, useClipStates } from '../hooks';
import { LinesList } from './LinesList';

const MIC_PROBLEM: Record<MicProblem, string> = {
  refused: 'The microphone is blocked. Allow it in the browser’s site settings, then try again.',
  unavailable: 'This browser cannot record. Try a current Chrome or Safari.'
};

/** Recording the lines in the person's own voice: all of them the first time, one at a time afterwards. */
export function OwnVoicePanel() {
  const { plan } = useAppState();
  const lines = recordableLines(voicedThemes(plan));
  const states = useClipStates('own', lines, voicedThemes(plan));
  const [queue, setQueue] = useState<LineId[] | null>(null);
  const [problem, setProblem] = useState<MicProblem | null>(null);
  const checked = Object.keys(states).length > 0;
  const waiting = lines.filter((line) => states[line] !== 'ready');

  useEffect(() => () => microphone.close(), []);

  async function record(wanted: LineId[]) {
    const failure = await microphone.open('voice-line');
    setProblem(failure);
    if (!failure) setQueue(wanted);
  }

  function finish() {
    microphone.close();
    setQueue(null);
  }

  if (queue) return <LineRecorder lines={queue} themes={voicedThemes(plan)} onDone={finish} />;
  if (!checked) return null;

  return (
    <>
      {problem && (
        <Notice icon={MicOff} problem>
          {MIC_PROBLEM[problem]}
        </Notice>
      )}
      {waiting.length > 0 && (
        <Button tone="primary" wide icon={Mic} onClick={() => void record(waiting)}>
          Record {waiting.length === lines.length ? `the ${lines.length} lines` : count(waiting.length, 'line')}
        </Button>
      )}
      {waiting.length < lines.length && (
        <LinesList source="own" redo={{ label: 'Record this line again', icon: Mic, run: (line) => void record([line]) }} />
      )}
    </>
  );
}

/** One line at a time: read it, say it, listen back, keep it or say it again. */
function LineRecorder({ lines, themes, onDone }: { lines: LineId[]; themes: Theme[]; onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const [recording, setRecording] = useState(false);
  const [take, setTake] = useState<Recording | null>(null);
  const line = lines[index];

  async function toggle() {
    if (!recording) return setRecording(microphone.start());
    setRecording(false);
    setTake(await microphone.stop());
  }

  async function keep() {
    if (!take) return;
    await keepRecordedLine(line, take, themes);
    setTake(null);
    if (index + 1 < lines.length) setIndex(index + 1);
    else onDone();
  }

  return (
    <div className="card recorder">
      <p className="caption">
        Line {index + 1} of {lines.length}
      </p>
      <p className="recorder__line">{lineText(line, themes)}</p>
      {take ? (
        <>
          <Player source={take} label="your take" />
          <div className="actions">
            <Button tone="primary" onClick={() => void keep()}>
              Keep it
            </Button>
            <Button onClick={() => setTake(null)}>Say it again</Button>
          </div>
        </>
      ) : (
        <>
          <button
            type="button"
            className={`record-button${recording ? ' is-recording' : ''}`}
            aria-label={recording ? 'Stop recording' : 'Start recording'}
            onClick={() => void toggle()}
          >
            <Icon as={recording ? Square : Mic} size={24} />
          </button>
          <p className="small muted">
            {recording
              ? 'Recording. Tap again when you have said it.'
              : 'Tap, then say it slowly and quietly, as you would to someone falling asleep.'}
          </p>
        </>
      )}
      <TextButton onClick={onDone}>Finish later</TextButton>
    </div>
  );
}
