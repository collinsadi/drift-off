import { LoaderCircle, type LucideIcon } from 'lucide-react';
import type { ButtonHTMLAttributes } from 'react';
import { Icon } from './Icon';

type NativeButton = ButtonHTMLAttributes<HTMLButtonElement>;

interface ActionProps extends NativeButton {
  icon?: LucideIcon;
  /** True while the action is under way: the icon becomes a spinner and the button cannot be pressed. */
  busy?: boolean;
}

interface ButtonProps extends ActionProps {
  tone?: 'plain' | 'primary' | 'danger';
  wide?: boolean;
  small?: boolean;
}

export function Button({ tone = 'plain', wide = false, small = false, icon, busy = false, disabled, children, ...rest }: ButtonProps) {
  const classes = ['button', tone !== 'plain' && `button--${tone}`, wide && 'button--wide', small && 'button--small']
    .filter(Boolean)
    .join(' ');
  return (
    <button type="button" className={classes} disabled={disabled || busy} {...rest}>
      {busy ? <Icon as={LoaderCircle} size={18} className="spin" /> : icon && <Icon as={icon} size={18} />}
      {children}
    </button>
  );
}

/** A quiet action: words alone, for the second thing a screen offers. */
export function TextButton({ accent = false, icon, busy = false, disabled, children, ...rest }: ActionProps & { accent?: boolean }) {
  return (
    <button type="button" className={`text-button${accent ? ' text-button--accent' : ''}`} disabled={disabled || busy} {...rest}>
      {busy ? <Icon as={LoaderCircle} size={16} className="spin" /> : icon && <Icon as={icon} size={16} />}
      {children}
    </button>
  );
}

interface IconButtonProps extends NativeButton {
  icon: LucideIcon;
  /** What the button does, for screen readers and the tooltip. */
  label: string;
  size?: 'regular' | 'small';
  /** Flat buttons sit inside content. The default is glass, for buttons that float over a screen. */
  flat?: boolean;
  busy?: boolean;
}

/** A round button that is only an icon. */
export function IconButton({ icon, label, size = 'regular', flat = false, busy = false, disabled, ...rest }: IconButtonProps) {
  const classes = ['icon-button', flat ? 'icon-button--flat' : 'glass', size === 'small' && 'icon-button--small'].filter(Boolean).join(' ');
  return (
    <button type="button" className={classes} aria-label={label} title={label} disabled={disabled || busy} {...rest}>
      <Icon as={busy ? LoaderCircle : icon} size={size === 'small' ? 18 : 20} className={busy ? 'spin' : undefined} />
    </button>
  );
}
