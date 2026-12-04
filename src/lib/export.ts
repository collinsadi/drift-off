import { countedNights } from '../domain/plan';
import { reportsCsv, summaryText } from '../domain/summary';
import type { AppState } from '../domain/types';
import { loadReport } from './reports';
import { fileExtension, toWav } from './wav';
import { zip, type ZipEntry } from './zip';

/** Everything in one archive: the state, a readable summary, a table of reports, and every recording as WAV. */
async function buildArchive(state: AppState): Promise<Uint8Array<ArrayBuffer>> {
  const text = new TextEncoder();
  const entries: ZipEntry[] = [
    { name: 'data.json', data: text.encode(JSON.stringify({ app: 'drift-off', exportedAt: new Date().toISOString(), state }, null, 2)) },
    { name: 'summary.txt', data: text.encode(summaryText(state)) },
    { name: 'reports.csv', data: text.encode(reportsCsv(state)) }
  ];
  for (const night of countedNights(state.nights)) {
    for (const round of night.rounds) {
      if (!round.recording) continue;
      const original = await loadReport(round.recording);
      if (!original) continue;
      const audio = await toWav(original).catch(() => original);
      entries.push({
        name: `recordings/night-${night.number}-wake-up-${round.index}.${fileExtension(audio.type)}`,
        data: new Uint8Array(audio.buf)
      });
    }
  }
  return zip(entries);
}

function saveFile(name: string, data: BlobPart, type: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([data], { type }));
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

export async function downloadEverything(state: AppState): Promise<void> {
  saveFile(`drift-off-${new Date().toISOString().slice(0, 10)}.zip`, await buildArchive(state), 'application/zip');
}
