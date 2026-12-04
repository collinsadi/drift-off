import { estimate, type SessionPlan } from '../../domain/schedule';
import { minutes } from '../format';

const WIDTH = 362;
const LEFT = 7;
const RIGHT = 355;

/** The session as one line: now on the left, each stretch of sleep lit in clay, a tick and a time at each wake-up. */
export function NightLine({ plan }: { plan: SessionPlan }) {
  const { wakeUps, totalMs } = estimate(plan);
  const x = (ms: number) => LEFT + (RIGHT - LEFT) * Math.min(1, ms / totalMs);
  return (
    <div
      className="night-line"
      role="img"
      aria-label={`Wake-ups at about ${wakeUps.map((wake) => minutes(wake.wakeMs)).join(', ')} minutes`}
    >
      <div className="night-line__labels">
        <span>Now</span>
        <strong>
          {wakeUps.length} wake-up{wakeUps.length === 1 ? '' : 's'}
        </strong>
      </div>
      <svg viewBox={`0 0 ${WIDTH} 52`} fill="none">
        <path d={`M3 16H${WIDTH - 6}`} stroke="var(--track)" strokeWidth="6" strokeLinecap="round" />
        {wakeUps.map((wake) => (
          <g key={wake.round}>
            <path d={`M${x(wake.onsetMs)} 16H${x(wake.wakeMs)}`} stroke="var(--accent)" strokeWidth="12" strokeLinecap="round" />
            <path d={`M${x(wake.wakeMs)} 28V34`} stroke="rgb(255 255 255 / 0.5)" strokeWidth="1.5" strokeLinecap="round" />
            <text x={x(wake.wakeMs)} y="49" textAnchor="middle" fontSize="11" fill="rgb(255 255 255 / 0.5)">
              {minutes(wake.wakeMs)}
              {wake.round === wakeUps.length ? ' min' : ''}
            </text>
          </g>
        ))}
        <circle cx={LEFT} cy="16" r="7" fill="#fff" />
      </svg>
    </div>
  );
}
