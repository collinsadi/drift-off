import { Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { listeningLufs } from '../../domain/levels';
import { loadReport } from '../../lib/reports';
import { toWav, type Recording } from '../../lib/wav';
import { useAppState } from '../hooks';
import { IconButton } from './buttons';

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/**
 * Plays one recording, with a bar to move through it. `source` is a recording, or the key a report is
 * stored under. The audio is re-encoded as WAV first, because what Chrome records carries no length and
 * cannot be scrubbed, and levelled for listening, so a mumbled report is clear and none of them is loud.
 */
export function Player({ source, label }: { source: string | Recording; label: string }) {
  const listenAt = listeningLufs(useAppState().sound.level);
  const audio = useRef<HTMLAudioElement>(null);
  const [url, setUrl] = useState<string>();
  const [missing, setMissing] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [length, setLength] = useState(0);

  useEffect(() => {
    let made: string | undefined;
    let current = true;
    void (async () => {
      const original = typeof source === 'string' ? await loadReport(source) : source;
      if (!current) return;
      if (!original) return setMissing(true);
      const playable = await toWav(original, listenAt).catch(() => original);
      if (!current) return;
      made = URL.createObjectURL(new Blob([playable.buf], { type: playable.type }));
      setLength(playable.ms / 1000);
      setUrl(made);
    })();
    return () => {
      current = false;
      // The element lets go of the address before it is revoked, so it never plays from a dead one.
      setUrl(undefined);
      setPosition(0);
      if (made) URL.revokeObjectURL(made);
    };
  }, [source, listenAt]);

  if (missing) return <p className="caption">This recording is not in this browser.</p>;

  return (
    <div className="player">
      <audio
        ref={audio}
        src={url}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => Number.isFinite(event.currentTarget.duration) && setLength(event.currentTarget.duration)}
      />
      <IconButton
        icon={playing ? Pause : Play}
        label={playing ? `Pause ${label}` : `Play ${label}`}
        flat
        disabled={!url}
        onClick={() => (playing ? audio.current?.pause() : void audio.current?.play())}
      />
      <input
        type="range"
        aria-label={`Position in ${label}`}
        min={0}
        max={Math.max(length, 0.1)}
        step={0.1}
        value={position}
        disabled={!url}
        onChange={(event) => {
          const next = Number(event.target.value);
          setPosition(next);
          if (audio.current) audio.current.currentTime = next;
        }}
      />
      <span className="player__time">{clock(playing || position > 0 ? position : length)}</span>
    </div>
  );
}
