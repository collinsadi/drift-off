import { Download, Trash2, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { apiKey } from '../../lib/api-key';
import { db } from '../../lib/db';
import { downloadEverything } from '../../lib/export';
import { store } from '../../lib/store';
import { Button } from '../components/buttons';
import { Notice, Row } from '../components/display';
import { Sheet } from '../components/Sheet';
import { useAppState } from '../hooks';

/** Taking everything out of the browser, and erasing it. */
export function DataSheet({ onClose }: { onClose: () => void }) {
  const state = useAppState();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    await downloadEverything(state).finally(() => setBusy(false));
  }

  async function erase() {
    apiKey.forget();
    await store.reset();
    onClose();
  }

  return (
    <Sheet title="Your data" onClose={onClose}>
      <div className="form">
        <p className="small muted">Your nights, recordings and voice lines are kept in this browser, on this device, and nowhere else.</p>
        {!db.persistent && (
          <Notice icon={TriangleAlert} problem>
            This window cannot keep anything once it closes. Use an ordinary window, not a private one.
          </Notice>
        )}
        <div className="group">
          <Row
            icon={Download}
            title={busy ? 'Packing the zip…' : 'Download everything'}
            value="Recordings, a summary and a table, in one zip"
            onClick={busy ? undefined : () => void download()}
          />
        </div>
        {confirming ? (
          <div className="card">
            <p>Erase every night, recording and voice line, and the saved key? This cannot be undone.</p>
            <div className="actions">
              <Button tone="danger" icon={Trash2} onClick={() => void erase()}>
                Erase everything
              </Button>
              <Button onClick={() => setConfirming(false)}>Keep it</Button>
            </div>
          </div>
        ) : (
          <div className="group">
            <Row icon={Trash2} title="Erase everything" danger onClick={() => setConfirming(true)} />
          </div>
        )}
      </div>
    </Sheet>
  );
}
