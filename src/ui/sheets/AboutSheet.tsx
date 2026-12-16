import { version } from '../../../package.json';
import { Sheet } from '../components/Sheet';

const SOURCES = [
  {
    name: 'Haar Horowitz and others, 2020',
    about: 'the Dormio study this follows',
    href: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7590944'
  },
  {
    name: 'Bellaiche and others, 2024',
    about: 'the at-home version, by timer alone',
    href: 'https://www.frontiersin.org/journals/sleep/articles/10.3389/frsle.2024.1258345/full'
  },
  {
    name: 'Lacaux and others, 2021',
    about: 'a hand letting go as the sign of sleep',
    href: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8654287'
  }
];

export function AboutSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="About" onClose={onClose}>
      <div className="prose">
        <p>
          Drift-off tests dream incubation on one person: you. A voice names a theme as you fall asleep, wakes you a few minutes later, and
          keeps what you say. Over five nights you see whether the theme of the night turns up more than the others.
        </p>

        <h3 className="heading">Where the method comes from</h3>
        <p>The words and the timing follow Dormio, from the MIT Media Lab, which cues people at the edge of sleep rather than in REM.</p>
        <ul>
          {SOURCES.map((source) => (
            <li key={source.href}>
              <a href={source.href} target="_blank" rel="noreferrer">
                {source.name}
              </a>
              : {source.about}
            </li>
          ))}
        </ul>

        <h3 className="heading">How it sounds</h3>
        <p>
          Every line is cleaned and brought to one loudness before the night, and each moment has its own level: the theme is whispered,
          said again at half that as sleep begins, and each wake-up opens with soft notes that rise from near silence before the voice. A
          wake-up you don’t answer is said again, a little louder, twice at most. The levels assume the device is at full volume.
        </p>

        <h3 className="heading">What it keeps, and where</h3>
        <p>
          There is no account and no server. Your nights and recordings stay in this browser. If you use ElevenLabs, your key and the lines
          to be spoken go to ElevenLabs, and a recording goes there only when you press Transcribe.
        </p>

        <h3 className="heading">Before you use it</h3>
        <p>
          It breaks up the first hour of your sleep, on purpose. The studies it follows screened out people with a sleep disorder or a
          psychiatric condition; if that is you, talk to a clinician first. It is an experiment, not a medical device.
        </p>

        <p className="caption">Drift-off {version}, by Duet Dreaming. Free software under the MIT licence.</p>
      </div>
    </Sheet>
  );
}
