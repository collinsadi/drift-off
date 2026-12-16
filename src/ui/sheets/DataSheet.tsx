import { Download, RotateCcw, Trash2, TriangleAlert } from 'lucide-react';
import { countedNights } from '../../domain/plan';
import { useState } from 'react';
import { apiKey } from '../../lib/api-key';
import { db } from '../../lib/db';
import { downloadEverything } from '../../lib/export';
import { store } from '../../lib/store';
import { Button } from '../components/buttons';
import { Notice, Row } from '../components/display';
import { Sheet } from '../components/Sheet';
import { useAppState } from '../hooks';

/** Removes the nights and their recordings, and frees the plan. The voice, the key and the settings stay. */
async function startNewExperiment() {
  const keys = await db.keys('audio');
  await Promise.all(keys.filter((key) => key.startsWith('report:')).map((key) => db.remove('audio', key)));
  store.update((draft) => {
    draft.nights = [];
    draft.plan.order = [];
  });
  await store.save();
}

/** Taking everything out of the browser, starting again, and erasing it. */
export function DataSheet({ onClose }: { onClose: () => void }) {
  const state = useAppState();
  const [confirming, setConfirming] = useState<'restart' | 'erase' | null>(null);
  const [busy, setBusy] = useState(false);
  const nights = countedNights(state.nights).length;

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
        {confirming === 'restart' && (
          <div className="card">
            <p>
              Remove {nights === 1 ? 'the night' : `all ${nights} nights`} and {nights === 1 ? 'its' : 'their'} recordings, so you can
              choose a new plan? Your voice, key, themes and settings stay. Download everything first to keep the nights. This cannot be
              undone.
            </p>
            <div className="actions">
              <Button tone="danger" icon={RotateCcw} onClick={() => void startNewExperiment().then(onClose)}>
                Start a new experiment
              </Button>
              <Button onClick={() => setConfirming(null)}>Keep them</Button>
            </div>
          </div>
        )}
        {confirming === 'erase' && (
          <div className="card">
            <p>Erase every night, recording and voice line, and the saved key? This cannot be undone.</p>
            <div className="actions">
              <Button tone="danger" icon={Trash2} onClick={() => void erase()}>
                Erase everything
              </Button>
              <Button onClick={() => setConfirming(null)}>Keep it</Button>
            </div>
          </div>
        )}
        {confirming === null && (
          <div className="group">
            {nights > 0 && (
              <Row
                icon={RotateCcw}
                title="Start a new experiment"
                value="Removes the nights; keeps your voice and settings"
                onClick={() => setConfirming('restart')}
              />
            )}
            <Row icon={Trash2} title="Erase everything" danger onClick={() => setConfirming('erase')} />
          </div>
        )}
      </div>
    </Sheet>
  );
}
