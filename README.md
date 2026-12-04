# Drift-off

Find out whether a word spoken at the edge of sleep gets into what you dream.

Drift-off runs a five-night experiment on one person: you. It works in a browser, on a laptop or a phone by the bed, with no sensor, no account and no server.

<p>
  <img src="docs/tonight.png" alt="The Tonight screen: night 2 of 5, about 52 minutes, four wake-ups, and a slide to start" width="250" />
  <img src="docs/night.png" alt="The night screen: black, with the time in amber and a line that moves with the room's sound" width="250" />
  <img src="docs/results.png" alt="The Results screen: the share of half-asleep reports that named the night's theme" width="250" />
</p>

## What a night is

1. You slide **Good night** and lie down. A voice says "Remember to think of…" and names the night's theme.
2. The app waits for you to fall asleep, either by the clock or until your hand lets go of the space bar or the screen.
3. Three minutes into sleep it wakes you softly, asks what was going through your mind, and records your answer.
4. It does that four times in about fifty minutes. Then you sleep on.

In the morning you type up what you said, and mark whether you were awake, half asleep or asleep each time.

There are five themes, one a night, in a random order the app keeps from you: you learn tonight's theme when the voice says it. Every report is checked against all five themes' word lists, so the four you were not cued with are the control. A night counts as a hit when it has at least two half-asleep reports, the night's theme is in at least half of them, and the other themes are named once at most. Four such nights out of five make the case.

The method is sleep-onset dream incubation, as done with [Dormio](https://christinatchen.github.io/dormio/timer.html) at the MIT Media Lab. This is an independent implementation and is not affiliated with that project. The sources are at the end.

## Run it

You need Node 22.12 or newer.

```sh
npm install
npm run dev
```

Open <http://localhost:5190>. Browsers only give a page the microphone on `localhost` or over https.

## The voice

| Voice          | What it takes                                                              |
| -------------- | -------------------------------------------------------------------------- |
| This device    | Nothing. The browser's built-in voice: plain, a little robotic.            |
| Your own voice | Recording nine short lines in the app.                                     |
| ElevenLabs     | Your own API key. A natural voice that whispers, directed with audio tags. |

### ElevenLabs, with your own key

1. Create an API key in your ElevenLabs settings. A restricted key is best: let it use text to speech and read your voices, and give it a credit limit. Allow speech to text as well if you want the app to transcribe your reports, and reading your subscription if you want to see your credit balance.
2. In the app, choose **ElevenLabs**, paste the key, pick a voice and how it should speak, and press **Make the lines**.

The app makes ten short lines once and keeps the audio in your browser, so nights need no connection and cost nothing more. It shows an estimate before you press the button: about 450 credits, counting one credit per character.

On ElevenLabs' free plan, voices from their Voice Library cannot be used through the API, but a voice you make yourself with Voice Design can. The app lists only the voices your key can use.

The three ways of speaking are pairs of audio tags, such as `[whispers]` for the lines said as you fall asleep and `[softly]` for the ones that wake you. They live in `DELIVERIES` in [`src/domain/lines.ts`](src/domain/lines.ts) if you want others.

### What happens to your key

- It goes from your browser straight to `api.elevenlabs.io`. There is no server in this project for it to pass through.
- By default it is held in memory and is gone when you close the tab.
- If you turn on **Keep it on this device**, it is encrypted with AES-256-GCM, under a key derived from your passphrase with PBKDF2-SHA-256 (600,000 rounds, a random salt), and stored in `localStorage`. The passphrase is never stored; you type it when you come back.
- The built page carries a Content-Security-Policy that allows connections to its own address and `api.elevenlabs.io` only, and runs no inline or third-party script.

Know the limits. A key used in a browser can be read by anything that runs in that page or that browser profile, such as a malicious extension, or by someone at your unlocked computer while the key is open. Encryption protects the copy at rest, not a key in use. So use a restricted key with a credit limit, and revoke it if you are ever unsure. If you use a copy of this app that someone else deployed, you are also trusting that their copy is unmodified.

## Deploy it

It is a static site: `npm run build` writes it to `dist/`.

- **Vercel**: import the repository, or run `npx vercel --prod`. No settings are needed. [`vercel.json`](vercel.json) adds a few security headers.
- **Anywhere else**: serve `dist/` over https.

## Your data

Nights, recordings and voice lines are kept in your browser (IndexedDB) and nowhere else. **Download everything** gives you one zip with the data as JSON, a readable summary, a table of reports as CSV, and each recording as WAV. **Erase everything** removes it all, the saved key included.

Two things can leave the browser, both only with ElevenLabs chosen: the lines to be spoken, and a recording when you press **Transcribe** on it.

## How it is built

React, TypeScript and Vite, with plain CSS. Three runtime dependencies: React, [Lucide](https://lucide.dev) icons and the [Onest](https://fonts.google.com/specimen/Onest) typeface.

```
src/
  domain/    The experiment: themes, the schedule, scoring, the words the voice says. No browser code.
  lib/       The browser: storage, sound, the microphone, the ElevenLabs client, the key vault, the export.
  session/   One night: the engine that orders its events, and the glue that runs it in a page.
  ui/        The screens, the sheets, the voice setup and the components they share.
  styles/    Design tokens, then base, component and screen styles.
tests/       Unit tests.
scripts/     The end-to-end run.
```

The engine in [`src/session/engine.ts`](src/session/engine.ts) knows the order of a night and nothing about the browser. Sound, the microphone, the clock and storage are handed to it, which is how the tests run a whole night in milliseconds.

## Checks

| Command             | What it does                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------ |
| `npm test`          | Unit tests: scoring, the schedule, the engine on a virtual clock, the key vault, the export, the API client. |
| `npm run e2e`       | Builds the app and drives it in Chrome, from the first visit through two nights to the results.              |
| `npm run lint`      | ESLint.                                                                                                      |
| `npm run typecheck` | TypeScript.                                                                                                  |
| `npm run format`    | Prettier.                                                                                                    |

The end-to-end run uses Chrome's fake microphone and canned answers in place of ElevenLabs, so it needs no key. Set `CHROME_PATH` if Chrome is somewhere unusual, and `SCREENSHOTS=some-folder` to keep a picture of each screen.

Add `?speed=60` to the address to run a night sixty times faster. The screen says when that is on.

**Not yet tested:** the live ElevenLabs API (the client follows their documentation and is tested against canned answers), real speakers and a real microphone, Safari, and iPhone.

## Before you use it

Drift-off breaks up the first hour of your sleep, on purpose. The studies it follows screened out people with a sleep disorder or a psychiatric condition; if that is you, talk to a clinician first. It is an experiment, not a medical device.

## Sources

- Haar Horowitz and others (2020), [Dormio: a targeted dream incubation device](https://pmc.ncbi.nlm.nih.gov/articles/PMC7590944). The protocol and the spoken prompts.
- Bellaiche and others (2024), [the at-home version, by timer alone](https://www.frontiersin.org/journals/sleep/articles/10.3389/frsle.2024.1258345/full). The timings.
- Lacaux and others (2021), [a hand letting go as the sign of sleep onset](https://pmc.ncbi.nlm.nih.gov/articles/PMC8654287). The idea behind catching sleep by hand.

## Licence

[MIT](LICENSE). Lucide is under the ISC licence and Onest under the SIL Open Font Licence.
