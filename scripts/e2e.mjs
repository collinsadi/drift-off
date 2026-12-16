// An end-to-end run of the built app in Chrome: the first visit, a bring-your-own-key voice, a rehearsal,
// two nights at test speed, the morning write-up, the results and the download, then a new experiment with
// a blind night, whose word is drawn out of sight and shown only after the write-up.
//
// ElevenLabs is stood in for by canned answers, so no key is needed and nothing leaves the machine. The
// microphone is Chrome's built-in fake one.
//
//   npm run e2e                      build, then run
//   SCREENSHOTS=shots npm run e2e    also save a picture of each screen
//   CHROME_PATH=/path/to/chrome      use a particular Chrome

import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

// How many times faster than life the two nights run. The night by hand runs slower, so a hold has time to count.
const SPEED = 120;
const HAND_SPEED = 40;
const KEY = 'sk_test_0123456789abcdef';
const PASSPHRASE = 'correct horse battery';
const ELEVENLABS = 'https://api.elevenlabs.io';
const shots = process.env.SCREENSHOTS;

/** A short tone as a WAV file: what the stand-in ElevenLabs "speaks". */
function tone(seconds = 0.4, rate = 22_050) {
  const samples = Math.floor(seconds * rate);
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) wav.writeInt16LE(Math.round(Math.sin((i / rate) * 2 * Math.PI * 330) * 9000), 44 + i * 2);
  return wav;
}

const server = await preview({ preview: { port: 0, strictPort: false }, logLevel: 'silent' });
const origin = server.resolvedUrls.local[0].replace(/\/$/, '');
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required']
});
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  hasTouch: false,
  permissions: ['microphone'],
  acceptDownloads: true
});
const page = await context.newPage();

// Everything the page says, asks for and sends is kept, to be checked at the end.
const problems = [];
const requested = new Set();
const spoken = [];
let transcribed = 0;
page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
page.on('pageerror', (error) => problems.push(String(error)));
page.on('request', (request) => requested.add(new URL(request.url()).origin));

const cors = { 'access-control-allow-origin': '*' };
await context.route(`${ELEVENLABS}/**`, async (route) => {
  const request = route.request();
  const { pathname } = new URL(request.url());
  assert.equal(request.headers()['xi-api-key'], KEY, 'every request carries the key');
  if (pathname === '/v2/voices') {
    const voices = [
      { voice_id: 'voice-1', name: 'Marlow', category: 'generated', labels: { accent: 'British', descriptive: 'calm' } },
      { voice_id: 'voice-2', name: 'Ines', category: 'cloned', labels: {} }
    ];
    return route.fulfill({ json: { voices }, headers: cors });
  }
  if (pathname === '/v1/user/subscription')
    return route.fulfill({ json: { tier: 'free', character_count: 1240, character_limit: 10_000 }, headers: cors });
  if (pathname.startsWith('/v1/text-to-speech/')) {
    spoken.push({ voice: pathname.split('/').pop(), ...request.postDataJSON() });
    return route.fulfill({ body: tone(), contentType: 'audio/mpeg', headers: cors });
  }
  if (pathname === '/v1/speech-to-text') {
    transcribed++;
    return route.fulfill({ json: { text: 'Something about a long road, and rain.' }, headers: cors });
  }
  return route.fulfill({ status: 404, json: { detail: 'Not found' }, headers: cors });
});

let shot = 0;
async function picture(name) {
  if (!shots) return;
  await mkdir(shots, { recursive: true });
  await page.screenshot({ path: `${shots}/${String(++shot).padStart(2, '0')}-${name}.png` });
}

async function step(name, run) {
  process.stdout.write(`${name} … `);
  await run();
  console.log('ok');
}

/** The saved state, read straight from the browser's database. */
const savedState = () =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const opening = indexedDB.open('drift-off');
        opening.onerror = () => reject(opening.error);
        opening.onsuccess = () => {
          const reading = opening.result.transaction('state').objectStore('state').get('app');
          reading.onsuccess = () => resolve(reading.result);
          reading.onerror = () => reject(reading.error);
        };
      })
  );

const status = (text) => page.getByRole('status').filter({ hasText: text });
const slide = (name) => page.getByRole('button', { name });

/** Drags a slide's knob from its start to `share` of the way across, and lets go. On the way it checks that the fill has followed the knob. */
async function drag(name, share) {
  const box = await slide(name).boundingBox();
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 30, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 30 + (box.width - 60) * share, y, { steps: 10 });
  const ends = await slide(name).evaluate((control) => ({
    knob: control.querySelector('.slide__knob').getBoundingClientRect().right,
    fill: control.querySelector('.slide__fill').getBoundingClientRect().right
  }));
  assert.ok(Math.abs(ends.knob - ends.fill) < 1, 'the fill ends where the knob does');
  assert.ok(Math.abs(ends.knob - (box.x + 54 + (box.width - 60) * share)) < 2, 'and the knob is under the pointer');
  await picture(`slide-${Math.round(share * 100)}`);
  await page.mouse.up();
}
/** Waits for a status that may only last a moment at test speed. */
const brief = (text) =>
  page.waitForFunction((wanted) => document.querySelector('[role="status"]')?.textContent.includes(wanted), text, {
    polling: 50,
    timeout: 60_000
  });

try {
  await step('The first visit explains itself', async () => {
    await page.goto(`${origin}/?speed=${SPEED}`);
    await page.getByRole('heading', { name: 'Can a whisper steer what you dream?' }).waitFor();
    await picture('welcome');
    await page.getByRole('button', { name: 'Set it up' }).click();
    await page.getByRole('heading', { name: 'Choose the voice' }).waitFor();
    await picture('voice');
  });

  await step('A key is checked, then kept only as ciphertext', async () => {
    await page.getByRole('radio', { name: /ElevenLabs/ }).click();
    await page.getByLabel('ElevenLabs API key').fill(KEY);
    await page.getByRole('switch', { name: 'Keep the key on this device' }).click();
    await page.getByLabel('Passphrase').fill(PASSPHRASE);
    await picture('key');
    await page.getByRole('button', { name: 'Connect' }).click();
    await page.getByRole('combobox', { name: 'ElevenLabs voice' }).waitFor();
    const kept = await page.evaluate(() => localStorage.getItem('drift-off:elevenlabs-key'));
    assert.ok(kept, 'the key is kept on the device');
    assert.ok(!kept.includes(KEY), 'and not in the clear');
    assert.equal(JSON.parse(kept).kdf, 'PBKDF2-SHA-256');
    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), ['drift-off:elevenlabs-key']);
  });

  await step('The lines are made with audio tags', async () => {
    await page.getByRole('combobox', { name: 'ElevenLabs voice' }).selectOption('voice-1');
    await page.getByRole('button', { name: 'Make the lines' }).click();
    await page.getByText('10 of 10 ready').waitFor();
    assert.equal(spoken.length, 10);
    assert.ok(spoken.every((request) => request.voice === 'voice-1' && request.model_id === 'eleven_v4'));
    assert.match(spoken[0].text, /^\[whispers\] Remember to think of /);
    assert.ok(spoken.some((request) => request.text === "[softly] You're falling asleep. Tell me what's going through your mind."));
    await page.getByText('1,240 of 10,000 used this month').waitFor();
    await picture('voice-made');
    await page.getByRole('button', { name: 'Continue' }).click();
    await picture('rehearse');
    await page.getByRole('button', { name: 'Skip it for now' }).click();
    await page.getByRole('heading', { name: 'Tonight' }).waitFor();
    await picture('tonight');
  });

  await step('After a reload the key is locked until the passphrase is given', async () => {
    await page.reload();
    await page.getByRole('button', { name: 'Settings' }).click();
    await picture('settings');
    await page.getByRole('button', { name: /^Voice/ }).click();
    await page.getByLabel('Passphrase').fill('not the passphrase');
    await page.getByRole('button', { name: 'Unlock' }).click();
    await page.getByText('That passphrase does not open the key.').waitFor();
    await page.getByLabel('Passphrase').fill(PASSPHRASE);
    await page.getByRole('button', { name: 'Unlock' }).click();
    await page.getByRole('combobox', { name: 'ElevenLabs voice' }).waitFor();
    await picture('voice-sheet');
  });

  await step('A line can be recorded in your own voice', async () => {
    await page.getByRole('radio', { name: /Your own voice/ }).click();
    await page.getByRole('button', { name: 'Record the 9 lines' }).click();
    await page.getByText('Line 1 of 9').waitFor();
    await page.getByRole('button', { name: 'Start recording' }).click();
    await page.waitForTimeout(1200);
    await picture('recording-a-line');
    await page.getByRole('button', { name: 'Stop recording' }).click();
    await page.getByRole('button', { name: 'Keep it' }).click();
    await page.getByText('Line 2 of 9').waitFor();
    await page.getByRole('button', { name: 'Finish later' }).click();
    await page.getByText('1 of 9 ready').waitFor();
    await page.getByRole('button', { name: 'Record 8 lines' }).waitFor();
    await page.getByRole('radio', { name: /ElevenLabs/ }).click();
    await page.getByText('10 of 10 ready').waitFor();
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Back' }).click();
  });

  await step('A rehearsal runs and can be ended', async () => {
    await page.getByRole('button', { name: 'Rehearse for two minutes' }).click();
    await status('Let yourself fall asleep').waitFor();
    await picture('night-rehearsal');
    // Half a slide ends nothing; a whole one does.
    await drag('End the rehearsal', 0.5);
    await page.waitForTimeout(600);
    await status('Let yourself fall asleep').waitFor();
    await drag('End the rehearsal', 1);
    await page.getByRole('heading', { name: 'That is a night, in two minutes' }).waitFor();
    await page.getByRole('button', { name: 'Close' }).click();
    assert.equal((await savedState()).nights.length, 0, 'a rehearsal saves nothing');
  });

  let cue = '';
  await step('A night by the clock wakes the sleeper four times', async () => {
    await slide('Good night').click();
    await brief('Recording');
    await picture('night-recording');
    await page.getByRole('heading', { name: 'Sleep well' }).waitFor({ timeout: 120_000 });
    await page.getByText('4 reports saved').waitFor();
    await picture('night-done');
    await page.getByRole('button', { name: 'Close' }).click();
    const [night] = (await savedState()).nights;
    assert.equal(night.rounds.length, 4);
    assert.ok(night.rounds.every((round) => round.onsetBy === 'clock' && round.recording && round.finished));
    // Chrome's fake microphone beeps, which a wake-up takes as an answer, so none of them had to rise.
    assert.deepEqual(
      night.rounds.map((round) => round.wakeTries),
      [1, 1, 1, 1]
    );
    assert.equal(night.counted, true);
  });

  await step('The morning is written up, with one report transcribed', async () => {
    await page.getByRole('button', { name: 'Morning', exact: true }).click();
    const reveal = await page.getByText(/^The theme was /).textContent();
    cue = reveal.replace('The theme was ', '');
    await page.getByRole('button', { name: 'Transcribe with ElevenLabs' }).first().click();
    await assertValue('What you said at wake-up 1', 'Something about a long road, and rain.');
    for (const index of [2, 3, 4])
      await page.getByLabel(`What you said at wake-up ${index}`).fill(`I was looking at ${cue}, quite clearly.`);
    for (const group of await page.getByRole('radiogroup', { name: 'Were you asleep?' }).all())
      await group.getByRole('radio', { name: 'Asleep', exact: true }).click();
    await page.getByLabel('Dreams from the rest of the night').fill('A long corridor. Nothing else.');
    assert.equal(transcribed, 1);
    await page
      .getByText(/^Names /)
      .first()
      .waitFor();
    await picture('morning');
  });

  await step('The results count it, and everything downloads as one zip', async () => {
    await page.getByRole('button', { name: 'Results', exact: true }).click();
    await page.getByText('of your half-asleep reports named the theme of the night.').waitFor();
    assert.equal((await page.locator('.numeral').textContent()).trim(), '75%');
    await page.getByText('3 of 4 reports').waitFor();
    await page.getByText('0 of 16 chances').waitFor();
    await page.getByText('Met', { exact: true }).waitFor();
    await picture('results');
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download everything' }).click();
    const download = await downloading;
    assert.match(download.suggestedFilename(), /^drift-off-\d{4}-\d\d-\d\d\.zip$/);
    const zip = (await readFile(await download.path())).toString('latin1');
    for (const name of ['data.json', 'summary.txt', 'reports.csv', 'recordings/night-1-wake-up-4.wav'])
      assert.ok(zip.includes(name), `${name} is in the zip`);
    assert.ok(!zip.includes(KEY), 'the key is not in the download');
  });

  await step('A night by hand takes a let-go space bar as sleep', async () => {
    await page.getByRole('button', { name: 'Tonight', exact: true }).click();
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('button', { name: /^Timing/ }).click();
    await page.getByRole('radio', { name: /By your hand/ }).click();
    await picture('timing');
    await page.getByRole('button', { name: 'Close' }).click();
    await page.goto(`${origin}/?speed=${HAND_SPEED}`);
    // Dragged this time, not tapped: let go early and nothing starts; dragged across, the night does.
    await drag('Good night', 0.4);
    await page.waitForTimeout(600);
    await page.getByRole('heading', { name: 'Tonight' }).waitFor();
    await drag('Good night', 1);
    await status('Hold the space bar').waitFor({ timeout: 30_000 });
    // With the way out focused, the space bar must still be the sensor and not press it.
    await slide('End the night').focus();
    await page.keyboard.down('Space');
    await status('Holding').waitFor();
    await picture('night-holding');
    await page.waitForTimeout(4000);
    await page.keyboard.up('Space');
    await brief('Recording');
    await slide('End the night').click();
    await page.getByRole('heading', { name: 'The night is ended' }).waitFor();
    await page.getByText('1 report saved').waitFor();
    await page.getByRole('button', { name: 'Close' }).click();
    const night = (await savedState()).nights[1];
    assert.equal(night.rounds[0].onsetBy, 'hand');
    assert.equal(night.endedEarly, true);
    assert.equal(night.counted, true);
  });

  await step('A new experiment drops the nights and keeps the voice and the key', async () => {
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('button', { name: /^Your data/ }).click();
    await page.getByRole('button', { name: /^Start a new experiment/ }).click();
    await page.getByRole('button', { name: 'Start a new experiment', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    const state = await savedState();
    assert.equal(state.nights.length, 0);
    assert.equal(state.voice.source, 'elevenlabs');
    assert.ok(await page.evaluate(() => localStorage.getItem('drift-off:elevenlabs-key')), 'the key is still kept');
  });

  await step('A blind night says a word drawn out of sight, and shows it only after the write-up', async () => {
    await page.getByRole('button', { name: /^Timing/ }).click();
    await page.getByRole('radio', { name: /By the clock/ }).click();
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: /^Themes/ }).click();
    await page.getByRole('radio', { name: /^Blind/ }).click();
    // By the clock, the word could come while still awake: the sheet says so.
    await page.getByText(/By the clock, the word can come while you are still awake/).waitFor();
    await picture('themes-blind');
    await page.getByRole('button', { name: 'Close' }).click();
    await page.goto(`${origin}/?speed=${SPEED}`);
    await page.getByText('Tonight’s word is hidden until morning').waitFor();
    // The word is made as the night starts, so the key must be open; after the reload it is locked.
    await page.getByText(/Unlock your ElevenLabs key before you start/).waitFor();
    await page.getByRole('button', { name: 'Unlock' }).click();
    await page.getByLabel('Passphrase').fill(PASSPHRASE);
    await page.getByRole('dialog').getByRole('button', { name: 'Unlock' }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await picture('tonight-blind');

    const before = spoken.length;
    await slide('Good night').click();
    await page.getByRole('heading', { name: 'Sleep well' }).waitFor({ timeout: 120_000 });
    // One line was made for the night: the drawn word, whispered, and none of the plan's own themes.
    const made = spoken.slice(before);
    assert.equal(made.length, 1);
    const [, cue] = made[0].text.match(/^\[whispers\] Remember to think of (.+)\.$/) ?? [];
    assert.ok(cue, 'the word is whispered');
    assert.ok(!['a tree', 'a fork', 'an elephant', 'snow', 'a lighthouse'].includes(cue));
    const word = cue.replace(/^(a|an) /, '');
    await page.getByRole('button', { name: 'Close' }).click();

    await page.getByRole('button', { name: 'Morning', exact: true }).click();
    await page.getByText('The word is still hidden').waitFor();
    assert.ok(!(await page.locator('main').textContent()).toLowerCase().includes(word), 'the word is not on the screen');
    const reveal = page.getByRole('button', { name: 'Reveal the word' });
    assert.ok(await reveal.isDisabled(), 'nothing is revealed before the reports are typed');
    await page.getByLabel('A word you caught in the night').fill('a spoon');
    await page.getByLabel('What you said at wake-up 1').fill(`There was a ${word} on the table.`);
    for (const index of [2, 3, 4]) await page.getByLabel(`What you said at wake-up ${index}`).fill('A long corridor.');
    for (const group of await page.getByRole('radiogroup', { name: 'Were you asleep?' }).all())
      await group.getByRole('radio', { name: 'Asleep', exact: true }).click();
    await picture('morning-blind');
    await reveal.click();
    await page.getByText(`The word was ${cue}`).waitFor();
    await page.getByText(/Drawn with it and never said: /).waitFor();
    await page.getByText(/You thought you caught “a spoon”, which was not it/).waitFor();
    assert.notEqual(await page.getByLabel('What you said at wake-up 1').getAttribute('readonly'), null, 'the reports are fixed');
    await picture('morning-revealed');

    await page.getByRole('button', { name: 'Results', exact: true }).click();
    await page.getByText('of your half-asleep reports named the hidden word.').waitFor();
    assert.equal((await page.locator('.numeral').textContent()).trim(), '25%');
    await page.getByText('0 of 16 chances').waitFor();
    await picture('results-blind');
  });

  await step('Erasing leaves nothing behind', async () => {
    await page.getByRole('button', { name: 'Tonight', exact: true }).click();
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('button', { name: /^Your data/ }).click();
    await page.getByRole('button', { name: 'Erase everything' }).click();
    await picture('erase');
    await page.getByRole('button', { name: 'Erase everything' }).click();
    await page.getByRole('heading', { name: 'Can a whisper steer what you dream?' }).waitFor();
    assert.equal(await page.evaluate(() => localStorage.length), 0);
    assert.equal(await savedState(), undefined);
  });

  await step('Nothing went wrong, and nothing went anywhere else', async () => {
    assert.deepEqual(problems, []);
    assert.deepEqual(
      [...requested].filter((visited) => visited !== origin && visited !== ELEVENLABS && visited !== 'null'),
      []
    );
  });

  console.log('\nAll steps passed.');
} catch (error) {
  await picture('failure');
  console.log('failed\n');
  console.error(error);
  if (problems.length) console.error('\nThe page reported:\n', problems.join('\n '));
  process.exitCode = 1;
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}

async function assertValue(label, expected) {
  await page.waitForFunction(([name, value]) => document.querySelector(`[aria-label="${name}"]`)?.value === value, [label, expected]);
}
