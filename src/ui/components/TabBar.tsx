import { ChartNoAxesColumn, Moon, Sunrise, type LucideIcon } from 'lucide-react';
import type { Route } from '../hooks';
import { Icon } from './Icon';

const TABS: { route: Route; label: string; icon: LucideIcon }[] = [
  { route: 'tonight', label: 'Tonight', icon: Moon },
  { route: 'morning', label: 'Morning', icon: Sunrise },
  { route: 'results', label: 'Results', icon: ChartNoAxesColumn }
];

/** The glass capsule at the foot of the screen. Only the open tab spells its name. */
export function TabBar({ route, onGo }: { route: Route; onGo: (route: Route) => void }) {
  return (
    <nav className="tabbar glass" aria-label="Sections">
      {TABS.map((tab) => {
        const open = tab.route === route;
        return (
          <button
            key={tab.route}
            type="button"
            className="tabbar__tab"
            aria-current={open ? 'page' : undefined}
            aria-label={open ? undefined : tab.label}
            title={open ? undefined : tab.label}
            onClick={() => onGo(tab.route)}
          >
            <Icon as={tab.icon} size={22} />
            {open && tab.label}
          </button>
        );
      })}
    </nav>
  );
}
