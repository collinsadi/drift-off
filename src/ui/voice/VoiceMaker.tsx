import { AudioLines, RotateCcw, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { allLines, DELIVERIES, directedText, type LineId } from '../../domain/lines';
import type { DeliveryId, ElevenLabsVoice } from '../../domain/types';
import { apiKey } from '../../lib/api-key';
import { credits, listVoices, type Credits, type Voice } from '../../lib/elevenlabs';
import { store } from '../../lib/store';
import { generateLine } from '../../lib/voice-lines';
import { Button, TextButton } from '../components/buttons';
import { Notice } from '../components/display';
import { Field, Labelled, Segmented } from '../components/inputs';
import { errorMessage } from '../format';
import { voicedThemes } from '../../domain/plan';
import { useAppState, useClipStates } from '../hooks';
import { LinesList } from './LinesList';

const VOICE_DESIGN_PAGE = 'https://elevenlabs.io/app/voice-design';
const DELIVERY_OPTIONS = (Object.keys(DELIVERIES) as DeliveryId[]).map((value) => ({ value, label: DELIVERIES[value].label }));

/** With a key in hand: pick a voice, pick how it speaks, and have ElevenLabs make every line. */
export function VoiceMaker() {
  const { plan, voice } = useAppState();
  // A blind plan's words are made on the night itself, so only the shared lines are made here.
  const themes = voicedThemes(plan);
  const lines = allLines(themes);
  const states = useClipStates('elevenlabs', lines, themes);
  const [voices, setVoices] = useState<Voice[] | null>(null);
  const [usage, setUsage] = useState<Credits | null>(null);
  const [voiceId, setVoiceId] = useState(voice.elevenlabs?.voiceId ?? '');
  const [delivery, setDelivery] = useState<DeliveryId>(voice.elevenlabs?.delivery ?? 'whisper');
  const [making, setMaking] = useState<{ done: number; total: number } | null>(null);
  const [remaking, setRemaking] = useState<LineId | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const chosen = voices?.find((candidate) => candidate.id === voiceId);
  const made = lines.some((line) => states[line] === 'ready');
  const cost = lines.reduce((sum, line) => sum + directedText(line, themes, delivery).length, 0);

  // The voices are looked up when the panel opens, and again each time "Check again" is pressed.
  useEffect(() => {
    const key = apiKey.get();
    if (!key) return;
    let current = true;
    void (async () => {
      try {
        const found = await listVoices(key);
        if (!current) return;
        setVoices(found);
        setVoiceId((chosen) => (found.some((candidate) => candidate.id === chosen) ? chosen : (found[0]?.id ?? '')));
        setProblem(null);
        const used = await credits(key);
        if (current) setUsage(used);
      } catch (error) {
        if (!current) return;
        setVoices([]);
        setProblem(errorMessage(error));
      }
    })();
    return () => {
      current = false;
    };
  }, [attempt]);

  async function make(config: ElevenLabsVoice, wanted: LineId[]) {
    const key = apiKey.get();
    if (!key) return;
    setProblem(null);
    store.update((draft) => void (draft.voice.elevenlabs = config));
    try {
      for (const [index, line] of wanted.entries()) {
        if (wanted.length > 1) setMaking({ done: index, total: wanted.length });
        else setRemaking(line);
        await generateLine(key, config, line, themes);
      }
    } catch (error) {
      setProblem(errorMessage(error));
    }
    setMaking(null);
    setRemaking(null);
    setUsage(await credits(key));
  }

  if (!voices) return <p className="small muted">Looking up your voices…</p>;

  return (
    <div className="form">
      {voices.length === 0 && !problem && (
        <Notice icon={TriangleAlert}>
          This key has no voice it can use here. On the free plan, make one with{' '}
          <a href={VOICE_DESIGN_PAGE} target="_blank" rel="noreferrer">
            Voice Design
          </a>
          , then check again.
        </Notice>
      )}
      {voices.length > 0 && (
        <>
          <Field label="ElevenLabs voice">
            <select className="input" value={voiceId} onChange={(event) => setVoiceId(event.target.value)}>
              {voices.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.about ? `${candidate.name} (${candidate.about})` : candidate.name}
                </option>
              ))}
            </select>
          </Field>
          <Labelled label="How it speaks">
            <Segmented label="How it speaks" value={delivery} options={DELIVERY_OPTIONS} onChange={setDelivery} />
          </Labelled>
          <Button
            tone="primary"
            wide
            icon={AudioLines}
            busy={making !== null}
            disabled={!chosen || remaking !== null}
            onClick={() => chosen && void make({ voiceId: chosen.id, voiceName: chosen.name, delivery }, lines)}
          >
            {making ? `Making line ${making.done + 1} of ${making.total}` : made ? 'Make the lines again' : 'Make the lines'}
          </Button>
          <p className="caption">
            About {cost} credits.{usage ? ` ${usage.used.toLocaleString()} of ${usage.limit.toLocaleString()} used this month.` : ''}
          </p>
        </>
      )}
      {problem && (
        <Notice icon={TriangleAlert} problem>
          {problem}
        </Notice>
      )}
      {voices.length === 0 && <Button onClick={() => setAttempt(attempt + 1)}>Check again</Button>}
      {made && voice.elevenlabs && (
        <LinesList
          source="elevenlabs"
          busy={remaking}
          redo={{ label: 'Make this line again', icon: RotateCcw, run: (line) => voice.elevenlabs && void make(voice.elevenlabs, [line]) }}
        />
      )}
      <TextButton onClick={() => apiKey.forget()}>Forget the key</TextButton>
    </div>
  );
}
