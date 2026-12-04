import { ChartNoAxesColumn, Check, Copy, Download } from 'lucide-react';
import { useState } from 'react';
import { countedNights, plannedNights, themeById, themeName } from '../../domain/plan';
import { nightsNeeded, scoreAll } from '../../domain/scoring';
import { summaryText } from '../../domain/summary';
import { downloadEverything } from '../../lib/export';
import { Button } from '../components/buttons';
import { Empty, Row } from '../components/display';
import { count, percent, spelled } from '../format';
import { useAppState } from '../hooks';

/** What the nights add up to: how often the theme of the night was named, against how often the others were. */
export function ResultsScreen() {
  const state = useAppState();
  const { plan } = state;
  const nights = countedNights(state.nights);
  const results = scoreAll(nights, plan);
  const planned = plannedNights(plan);
  const columns = Array.from({ length: Math.max(planned, nights.length) }, (_, index) => index + 1);
  const [copied, setCopied] = useState(false);
  const [packing, setPacking] = useState(false);

  if (results.drowsy === 0) {
    return (
      <main className="screen">
        <header className="screen__head">
          <h1 className="title">Results</h1>
        </header>
        <Empty icon={ChartNoAxesColumn} title="No results yet">
          {nights.length === 0
            ? 'They appear once your first night is typed up.'
            : 'Type up a night in Morning and say whether you were asleep at each wake-up. Only reports given half asleep or asleep are counted.'}
        </Empty>
      </main>
    );
  }

  async function copy() {
    await navigator.clipboard.writeText(summaryText(state));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function download() {
    setPacking(true);
    await downloadEverything(state).finally(() => setPacking(false));
  }

  return (
    <main className="screen">
      <header className="screen__head">
        <h1 className="title">Results</h1>
      </header>

      <section className="results__hero">
        <p className="numeral">
          {percent(results.cuedDrowsy, results.drowsy)}
          <span className="numeral__unit">%</span>
        </p>
        <p className="lead">of your half-asleep reports named the theme of the night.</p>
        <Compare label="The theme of the night" part={results.cuedDrowsy} whole={results.drowsy} unit="reports" accent />
        <Compare label="Any other theme" part={results.uncuedDrowsy} whole={results.uncuedChances} unit="chances" />
      </section>

      <section className="section">
        <div className="section__head">
          <h2 className="heading">Nights</h2>
          <span className="caption">
            {results.met} of {planned} met the bar
          </span>
        </div>
        <div className="group">
          {results.nights.map((score) => (
            <Row
              key={score.number}
              title={`Night ${score.number}, ${themeName(themeById(plan, score.themeId))}`}
              value={score.drowsy ? `Named in ${score.cuedDrowsy} of ${count(score.drowsy, 'half-asleep report')}` : 'Not typed up yet'}
              end={score.drowsy > 0 && <span className={`tag${score.met ? '' : ' tag--quiet'}`}>{score.met ? 'Met' : 'Not met'}</span>}
            />
          ))}
        </div>
        <p className="caption">
          A night meets the bar with two or more half-asleep reports, its theme in at least half of them, and the other themes named once at
          most. {spelled(nightsNeeded(planned))} nights of {spelled(planned).toLowerCase()} make the case.
        </p>
      </section>

      <section className="section">
        <h2 className="heading">What came up, night by night</h2>
        <div className="grid-scroll">
          <table className="grid">
            <thead>
              <tr>
                <th scope="col">Night</th>
                {columns.map((number) => (
                  <th key={number} scope="col">
                    {number}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {plan.themes.map((theme, column) => (
                <tr key={theme.id}>
                  <th scope="row">{themeName(theme)}</th>
                  {columns.map((number, row) => {
                    const night = nights.at(row);
                    // A night still to come has no numbers yet.
                    if (!night) return <td key={number} />;
                    const cued = night.themeId === theme.id;
                    const hits = results.matrix[row][column];
                    const kind = cued ? (hits ? 'hit' : 'miss') : hits ? 'stray' : 'none';
                    return (
                      <td key={number}>
                        <span className={`grid__cell grid__cell--${kind}`}>{hits}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="caption">How many of each night’s reports named each theme. The circle marks the theme that night was cued with.</p>
      </section>

      <div className="actions">
        <Button wide icon={Download} busy={packing} onClick={() => void download()}>
          Download everything
        </Button>
        <Button wide icon={copied ? Check : Copy} onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy the summary'}
        </Button>
      </div>
    </main>
  );
}

/** One side of the comparison: a count, and a bar as long as its share. */
function Compare({
  label,
  part,
  whole,
  unit,
  accent = false
}: {
  label: string;
  part: number;
  whole: number;
  unit: string;
  accent?: boolean;
}) {
  const share = whole ? (part / whole) * 100 : 0;
  return (
    <div className="compare">
      <div className="compare__text">
        <span>{label}</span>
        <span className="muted">
          {part} of {whole} {unit}
        </span>
      </div>
      <div className="compare__track">
        {/* A count above zero always shows, however small its share. */}
        <div className={`compare__fill${accent ? ' compare__fill--accent' : ''}`} style={{ width: `${part ? Math.max(share, 2) : 0}%` }} />
      </div>
    </div>
  );
}
