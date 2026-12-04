import { ExternalLink, Eye, EyeOff, KeyRound, TriangleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiKey } from '../../lib/api-key';
import { listVoices } from '../../lib/elevenlabs';
import { MIN_PASSPHRASE } from '../../lib/vault';
import { Button, IconButton } from '../components/buttons';
import { Notice } from '../components/display';
import { Icon } from '../components/Icon';
import { Field, Setting, Switch } from '../components/inputs';
import { errorMessage } from '../format';

const KEYS_PAGE = 'https://elevenlabs.io/app/settings/api-keys';

/** Takes an ElevenLabs key, checks it, and keeps it for the visit, or on the device under a passphrase. */
export function KeyForm() {
  const [key, setKey] = useState('');
  const [shown, setShown] = useState(false);
  const [keep, setKeep] = useState(false);
  const [passphrase, setPassphrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const complete = key.trim().length > 0 && (!keep || passphrase.length >= MIN_PASSPHRASE);

  async function connect(event: FormEvent) {
    event.preventDefault();
    if (!complete || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      // Listing the voices proves the key works before it is used or kept.
      await listVoices(key.trim());
      await apiKey.use(key, keep ? passphrase : undefined);
    } catch (error) {
      setProblem(errorMessage(error));
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={(event) => void connect(event)}>
      <Field label="ElevenLabs API key" hint="It stays in this browser and is sent only to ElevenLabs.">
        <span className="input-with-button">
          <input
            className="input"
            type={shown ? 'text' : 'password'}
            value={key}
            onChange={(event) => setKey(event.target.value)}
            placeholder="sk_…"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <IconButton icon={shown ? EyeOff : Eye} label={shown ? 'Hide the key' : 'Show the key'} flat onClick={() => setShown(!shown)} />
        </span>
      </Field>
      <Setting name="Keep it on this device" note="Encrypted with a passphrase you choose">
        <Switch label="Keep the key on this device" checked={keep} onChange={setKeep} />
      </Setting>
      {keep && (
        <Field
          label="Passphrase"
          hint={`At least ${MIN_PASSPHRASE} characters. It opens the key each time you come back, and is never stored.`}
        >
          <input
            className="input"
            type="password"
            value={passphrase}
            onChange={(event) => setPassphrase(event.target.value)}
            autoComplete="new-password"
          />
        </Field>
      )}
      {problem && (
        <Notice icon={TriangleAlert} problem>
          {problem}
        </Notice>
      )}
      <Button type="submit" tone="primary" wide icon={KeyRound} busy={busy} disabled={!complete}>
        {busy ? 'Checking the key' : 'Connect'}
      </Button>
      <a className="text-button" href={KEYS_PAGE} target="_blank" rel="noreferrer">
        Get a key from ElevenLabs
        <Icon as={ExternalLink} size={16} />
      </a>
    </form>
  );
}
