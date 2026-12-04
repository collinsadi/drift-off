import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Icon } from './Icon';

interface RowProps {
  icon?: LucideIcon;
  title: string;
  value?: string;
  /** What sits at the right-hand end: a chevron, a tag, a pair of small buttons. */
  end?: ReactNode;
  danger?: boolean;
  /** With this, the whole row is a button. */
  onClick?: () => void;
}

/** One line in a grouped list. */
export function Row({ icon, title, value, end, danger = false, onClick }: RowProps) {
  const classes = `row${danger ? ' row--danger' : ''}`;
  const content = (
    <>
      {icon && <Icon as={icon} size={22} className="row__icon" />}
      <span className="row__text">
        <span className="row__title">{title}</span>
        {value && <span className="row__value">{value}</span>}
      </span>
      {end && <span className="row__end">{end}</span>}
    </>
  );
  return onClick ? (
    <button type="button" className={classes} onClick={onClick}>
      {content}
    </button>
  ) : (
    <div className={classes}>{content}</div>
  );
}

/** A short message set apart from the screen. A problem is read out by screen readers as soon as it appears. */
export function Notice({ icon, problem = false, children }: { icon: LucideIcon; problem?: boolean; children: ReactNode }) {
  return (
    <div className={`notice${problem ? ' notice--problem' : ''}`} role={problem ? 'alert' : undefined}>
      <Icon as={icon} size={18} />
      <div className="grow">{children}</div>
    </div>
  );
}

/** What a screen shows when it has nothing to show yet. */
export function Empty({ icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <div className="empty">
      <Icon as={icon} size={28} />
      <h2 className="heading">{title}</h2>
      <p className="small muted">{children}</p>
    </div>
  );
}

/** Where you are in a short run of steps. */
export function Dots({ count, at }: { count: number; at: number }) {
  return (
    <div className="dots" role="img" aria-label={`Step ${at + 1} of ${count}`}>
      {Array.from({ length: count }, (_, index) => (
        <span key={index} data-on={index === at} />
      ))}
    </div>
  );
}
