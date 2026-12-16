import { Minus, Plus, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { IconButton } from './buttons';
import { Icon } from './Icon';

interface SegmentedProps<T extends string> {
  label: string;
  value: T | undefined;
  options: { value: T; label: string }[];
  disabled?: boolean;
  onChange: (value: T) => void;
}

/** One choice among a few, side by side. */
export function Segmented<T extends string>({ label, value, options, disabled = false, onChange }: SegmentedProps<T>) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          className="segmented__item"
          aria-checked={value === option.value}
          disabled={disabled}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

interface OptionProps {
  icon: LucideIcon;
  title: string;
  note: string;
  checked: boolean;
  disabled?: boolean;
  onClick: () => void;
}

/** One choice among a few, as a card with room to say what the choice means. */
export function Option({ icon, title, note, checked, disabled = false, onClick }: OptionProps) {
  return (
    <button type="button" role="radio" className="option" aria-checked={checked} disabled={disabled} onClick={onClick}>
      <span className="option__icon">
        <Icon as={icon} size={20} />
      </span>
      <span className="option__text">
        <span className="option__title">{title}</span>
        <span className="option__note">{note}</span>
      </span>
    </button>
  );
}

interface StepperProps {
  label: string;
  value: number;
  min: number;
  max: number;
  disabled?: boolean;
  /** How the value is shown, when a bare number would not say enough. */
  format?: (value: number) => string;
  /** What the two buttons are called, when "Fewer" and "More" would not fit. */
  names?: [string, string];
  onChange: (value: number) => void;
}

/** A whole number, stepped up and down between two limits. */
export function Stepper({ label, value, min, max, disabled = false, format, names, onChange }: StepperProps) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <IconButton
        icon={Minus}
        label={names ? names[0] : `Fewer: ${label}`}
        size="small"
        flat
        disabled={disabled || value <= min}
        onClick={() => onChange(value - 1)}
      />
      <span className={`stepper__value${format ? ' stepper__value--words' : ''}`} aria-live="polite">
        {format ? format(value) : value}
      </span>
      <IconButton
        icon={Plus}
        label={names ? names[1] : `More: ${label}`}
        size="small"
        flat
        disabled={disabled || value >= max}
        onClick={() => onChange(value + 1)}
      />
    </div>
  );
}

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <button type="button" role="switch" className="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} />
  );
}

/** A text input with its label above and an optional hint below. The hint stays out of the label, so the input's name is short. */
export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="field">
      <label>
        <span className="field__label">{label}</span>
        {children}
      </label>
      {hint && <span className="field__hint">{hint}</span>}
    </div>
  );
}

/** A visible label over a control that already names itself to screen readers, such as a set of choices. */
export function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="field">
      <span className="field__label" aria-hidden>
        {label}
      </span>
      {children}
    </div>
  );
}

/** A named control on one line: the name on the left, the control on the right. */
export function Setting({ name, note, children }: { name: string; note?: string; children: ReactNode }) {
  return (
    <div className="setting">
      <span className="setting__name">
        {name}
        {note && <span className="setting__note">{note}</span>}
      </span>
      {children}
    </div>
  );
}
