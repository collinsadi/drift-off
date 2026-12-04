import { useEffect, useRef } from 'react';
import { sound } from '../../lib/audio';

const AMBER = { line: '#ffc892', glow: 'rgb(255 178 122 / 0.6)' };
const RED = { line: '#ff5a45', glow: 'rgb(255 90 69 / 0.6)' };

/**
 * The room's sound as one line. With a microphone it moves with what the room hears; without one it
 * breathes slowly, so the night screen is never a dead picture. It turns red while a report is recorded.
 */
export function SoundWave({ stream, recording = false }: { stream: MediaStream | null; recording?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // Kept in a ref, so a change of colour does not restart the drawing.
  const colour = useRef(AMBER);
  useEffect(() => {
    colour.current = recording ? RED : AMBER;
  }, [recording]);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context) return;
    const meter = stream ? sound.meter(stream) : null;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let level = 0;

    const draw = (time: number) => {
      const ratio = window.devicePixelRatio || 1;
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (element.width !== Math.round(width * ratio) || element.height !== Math.round(height * ratio)) {
        element.width = Math.round(width * ratio);
        element.height = Math.round(height * ratio);
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);

      // Smoothed, so the line swells and settles instead of twitching.
      if (meter) level += (Math.min(1, meter.level() * 9) - level) * 0.12;
      const breath = still ? 0.2 : 0.2 + 0.1 * Math.sin(time / 1900);
      const swell = Math.min(1, breath + level * 0.8) * (height / 2 - 6);
      const drift = still ? 0 : time / 1400;

      context.beginPath();
      for (let x = 0; x <= width; x += 2) {
        const along = x / width;
        // Pinned at both ends, fullest in the middle.
        const envelope = Math.sin(Math.PI * along) ** 1.4;
        const y = height / 2 + envelope * swell * (0.62 * Math.sin(along * 9 + drift) + 0.38 * Math.sin(along * 17 - drift * 1.7));
        if (x === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.lineWidth = 2;
      context.lineCap = 'round';
      context.lineJoin = 'round';
      context.strokeStyle = colour.current.line;
      context.shadowColor = colour.current.glow;
      context.shadowBlur = 10;
      context.stroke();
      if (!still) frame = requestAnimationFrame(draw);
    };

    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      meter?.close();
    };
  }, [stream]);

  return <canvas ref={canvas} className="sound-wave" aria-hidden />;
}
