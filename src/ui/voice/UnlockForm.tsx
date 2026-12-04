import { KeyRound, TriangleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiKey } from '../../lib/api-key';
import { Button, TextButton } from '../components/buttons';
import { Notice } from '../components/display';
import { Field } from '../components/inputs';

/** Opens a key that is kept on this device. Also used alone, where a locked key is all that stands in the way. */
export function UnlockForm() {
  const [passphrase, setPassphrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);

  async function unlock(event: FormEvent) {
    event.preventDefault();
    if (!passphrase || busy) return;
    setBusy(true);
    setWrong(false);
    try {
      await apiKey.unlock(passphrase);
    } catch {
      setWrong(true);
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={(event) => void unlock(event)}>
      <Field label="Passphrase" hint="Your ElevenLabs key is kept on this device, encrypted. The passphrase opens it for this visit.">
        <input
          className="input"
          type="password"
          value={passphrase}
          onChange={(event) => setPassphrase(event.target.value)}
          autoComplete="current-password"
        />
      </Field>
      {wrong && (
        <Notice icon={TriangleAlert} problem>
          That passphrase does not open the key.
        </Notice>
      )}
      <Button type="submit" tone="primary" wide icon={KeyRound} busy={busy} disabled={!passphrase}>
        Unlock
      </Button>
      <TextButton onClick={() => apiKey.forget()}>Use another key</TextButton>
    </form>
  );
}
