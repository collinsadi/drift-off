import type { LucideIcon } from 'lucide-react';

/** A Lucide icon at the stroke the Duet app draws its icons with. */
export function Icon({ as: Glyph, size = 20, className }: { as: LucideIcon; size?: number; className?: string }) {
  return <Glyph size={size} strokeWidth={1.7} className={className} aria-hidden />;
}
