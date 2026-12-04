import { X } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, type ReactNode } from 'react';
import { IconButton } from './buttons';

/** A panel that rises from the bottom of the screen for one job, and closes when the job is done. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  // Reads the newest onClose, so the effect below runs once however often the parent re-renders.
  const onEscape = useEffectEvent(onClose);

  useEffect(() => {
    const sheet = panel.current;
    if (!sheet) return;
    const previous = document.activeElement as HTMLElement | null;
    // While the sheet is open, the screen behind it neither scrolls nor takes focus.
    const behind = [...(sheet.parentElement?.children ?? [])].filter(
      (element) => element !== sheet && !element.classList.contains('scrim')
    ) as HTMLElement[];
    behind.forEach((element) => (element.inert = true));
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sheet.focus();
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onEscape();
    document.addEventListener('keydown', onKey);
    return () => {
      behind.forEach((element) => (element.inert = false));
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, []);

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div ref={panel} className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <div className="sheet__head">
          <h2 className="heading">{title}</h2>
          <IconButton icon={X} label="Close" flat onClick={onClose} />
        </div>
        <div className="sheet__body">{children}</div>
      </div>
    </>
  );
}
