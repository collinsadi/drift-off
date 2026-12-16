import { ChevronDown, ChevronUp, Play, Volume2, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { allLines, lineText, recordableLines, type LineId } from '../../domain/lines';
import type { ClipState } from '../../lib/clips';
import { store } from '../../lib/store';
import { sayLine } from '../../session/voice';
import { IconButton } from '../components/buttons';
import { Row } from '../components/display';
import { Icon } from '../components/Icon';
import { voicedThemes } from '../../domain/plan';
import { useAppState, useClipStates } from '../hooks';

interface LinesListProps {
  source: 'own' | 'elevenlabs';
  /** The button that makes one line again: what it is called, and what it does. */
  redo: { label: string; icon: LucideIcon; run: (line: LineId) => void };
  /** The line being made again right now, if any. */
  busy?: LineId | null;
}

const NOTE: Record<LinesListProps['source'], Record<ClipState, string | undefined>> = {
  own: { ready: undefined, stale: 'Out of date: the theme was renamed', missing: 'Not recorded yet' },
  elevenlabs: { ready: undefined, stale: 'Out of date: the theme was renamed', missing: 'Not made yet' }
};

/** Every line of a voice, folded away behind one row. Opened, each line can be played and made again. */
export function LinesList({ source, redo, busy = null }: LinesListProps) {
  const { plan } = useAppState();
  // A blind plan's words are made on the night itself, so only the shared lines are made here.
  const themes = voicedThemes(plan);
  const lines = source === 'own' ? recordableLines(themes) : allLines(themes);
  const states = useClipStates(source, lines, themes);
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState<LineId | null>(null);
  const ready = lines.filter((line) => states[line] === 'ready').length;

  async function play(line: LineId) {
    setPlaying(line);
    try {
      await sayLine(store.get(), line);
    } finally {
      setPlaying(null);
    }
  }

  return (
    <div className="group">
      <Row
        title="The lines"
        value={`${ready} of ${lines.length} ready`}
        end={<Icon as={open ? ChevronUp : ChevronDown} />}
        onClick={() => setOpen(!open)}
      />
      {open &&
        lines.map((line) => (
          <Row
            key={line}
            title={lineText(line, themes)}
            value={NOTE[source][states[line] ?? 'ready']}
            end={
              <>
                {states[line] === 'ready' && (
                  <IconButton
                    icon={playing === line ? Volume2 : Play}
                    label="Play this line"
                    size="small"
                    flat
                    disabled={playing !== null}
                    onClick={() => void play(line)}
                  />
                )}
                <IconButton
                  icon={redo.icon}
                  label={redo.label}
                  size="small"
                  flat
                  busy={busy === line}
                  disabled={busy !== null}
                  onClick={() => redo.run(line)}
                />
              </>
            }
          />
        ))}
    </div>
  );
}
