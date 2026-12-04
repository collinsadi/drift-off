import { Check, ChevronRight, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Icon } from './Icon';

type Phase = 'rest' | 'dragging' | 'going' | 'done';

/** Where the knob is: how many pixels along the track, and what share of the way, from 0 to 1. */
interface Position {
  offset: number;
  progress: number;
}

const START: Position = { offset: 0, progress: 0 };
const KNOB = 48;
const INSET = 6;
const TRAVEL_MS = 380;
/** How far the knob must be dragged, as a share of the track, for letting go to count. */
const COMMIT_AT = 0.6;

interface SlideProps {
  label: string;
  icon: LucideIcon;
  tone?: 'accent' | 'amber';
  /** True while what the slide started is still getting ready. The knob waits at the far end. */
  pending?: boolean;
  /** Called from the tap or drag itself, so the action may open sound and the microphone. */
  onDone: () => void;
}

/**
 * Slide to act. The knob is dragged across, or the control is tapped and the knob travels by itself, and
 * a fill follows it along the track. It is the app's way of starting or ending a night on purpose, and is
 * used for nothing else.
 */
export function Slide({ label, icon, tone = 'accent', pending = false, onDone }: SlideProps) {
  const control = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ id: number; startX: number; moved: boolean } | null>(null);
  const [phase, setPhase] = useState<Phase>('rest');
  const [{ offset, progress }, setPosition] = useState(START);

  /** Puts the knob `px` along the track, kept between its two ends. */
  function moveTo(px: number) {
    const travel = Math.max(0, (control.current?.clientWidth ?? 0) - KNOB - INSET * 2);
    const next = Math.min(travel, Math.max(0, px));
    setPosition({ offset: next, progress: travel ? next / travel : 0 });
  }

  const rest = () => {
    setPhase('rest');
    setPosition(START);
  };

  useEffect(() => {
    if (phase !== 'going') return;
    const timer = window.setTimeout(() => setPhase('done'), TRAVEL_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  // If the screen is still here once the action has settled (it was refused, say), the knob goes back.
  useEffect(() => {
    if (phase !== 'done' || pending) return;
    const timer = window.setTimeout(rest, 900);
    return () => clearTimeout(timer);
  }, [phase, pending]);

  function commit() {
    if (phase === 'going' || phase === 'done') return;
    setPhase('going');
    moveTo(Infinity);
    onDone();
  }

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (phase !== 'rest') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, startX: event.clientX, moved: false };
  }

  function onPointerMove(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    const dx = event.clientX - current.startX;
    if (Math.abs(dx) > 6) current.moved = true;
    if (!current.moved) return;
    setPhase('dragging');
    moveTo(dx);
  }

  function onPointerUp(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    drag.current = null;
    if (!current || current.id !== event.pointerId) return;
    // A tap counts as much as a full drag; a drag let go early does not.
    if (!current.moved || progress >= COMMIT_AT) commit();
    else rest();
  }

  const classes = ['slide', 'glass', tone === 'amber' && 'slide--amber', phase === 'dragging' && 'is-dragging'].filter(Boolean).join(' ');

  return (
    <button
      ref={control}
      type="button"
      className={classes}
      // The label and the chevrons fade as the knob nears them; the stylesheet reads how far it has come.
      style={{ '--slide-progress': progress } as CSSProperties}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        drag.current = null;
        if (phase === 'dragging') rest();
      }}
      // A click with no pointer behind it came from the keyboard or a screen reader.
      onClick={(event) => event.detail === 0 && commit()}
    >
      <span className="slide__rail" aria-hidden>
        {/* As long as the rail, and drawn in from the left so that its right end stays under the knob. */}
        <span className="slide__fill" style={{ transform: `translateX(calc(${offset}px - 100% + ${KNOB}px))` }} />
      </span>
      <span className="slide__label">{label}</span>
      <span className="slide__chevrons" aria-hidden>
        <Icon as={ChevronRight} size={18} />
        <Icon as={ChevronRight} size={18} />
        <Icon as={ChevronRight} size={18} />
      </span>
      <span className="slide__knob" style={{ transform: `translateX(${offset}px)` }}>
        <Icon as={phase === 'done' ? Check : icon} size={22} />
      </span>
    </button>
  );
}
