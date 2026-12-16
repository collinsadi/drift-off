import { levelGain } from '../domain/levels';
import { cueLine, type LineId } from '../domain/lines';
import { countedNights, reshuffleRemaining, shuffled, themeForNight, voicedThemes } from '../domain/plan';
import { drawBlind } from '../domain/pool';
import { sessionPlan, type SessionPlan } from '../domain/schedule';
import { parseWords } from '../domain/scoring';
import type { Night, Theme } from '../domain/types';
import { apiKey } from '../lib/api-key';
import { sound, type Meter } from '../lib/audio';
import { microphone } from '../lib/recorder';
import { reportKey, saveReport } from '../lib/reports';
import { deviceVoice } from '../lib/speech';
import { store } from '../lib/store';
import { onTick, sleep } from '../lib/ticker';
import { wakeLock } from '../lib/wake-lock';
import type { Recording } from '../lib/wav';
import { ANSWER_MS, RoomListener } from './answer';
import { runNight, Stopped, type Phase, type Stage } from './engine';
import { HoldSensor } from './hold';
import { hiddenClip, prepareVoice, type PreparedVoice } from './voice';

// The running session, as the screen sees it. This is where the engine meets the browser: it opens the
// microphone, keeps the screen on, loads the voice, and writes each wake-up into the saved state.

export type StartProblem = 'microphone-refused' | 'microphone-unavailable' | 'no-voice' | 'key-locked' | 'unexpected';

export interface SessionView {
  /** True from the tap that starts a session until the first cue is ready, or the start fails. */
  starting: boolean;
  active: boolean;
  rehearsal: boolean;
  night: number;
  round: number;
  wakeUps: number;
  phase: Phase;
  /** By hand: whether the sensor is waiting for a hold, and whether it has one. */
  hand: 'off' | 'waiting' | 'held';
  recording: boolean;
  /** Set when the session is over and its screen is still up. */
  outcome: 'finished' | 'ended' | null;
  /** How many wake-ups were reached. */
  reports: number;
  /** False when the night ended before anything was reported, so it will be run again. */
  counted: boolean;
  problem: StartProblem | null;
  /** What a rehearsal recorded, to play back afterwards. */
  takes: Recording[];
  plan: SessionPlan | null;
}

export interface BeginOptions {
  /** Run the two-minute rehearsal instead of a night. Nothing is saved. */
  rehearsal?: boolean;
  /** Run without recording, for a browser that cannot or may not use the microphone. */
  withoutMicrophone?: boolean;
}

const idle: SessionView = {
  starting: false,
  active: false,
  rehearsal: false,
  night: 0,
  round: 1,
  wakeUps: 0,
  phase: 'settle',
  hand: 'off',
  recording: false,
  outcome: null,
  reports: 0,
  counted: false,
  problem: null,
  takes: [],
  plan: null
};

const listeners = new Set<() => void>();
const hold = new HoldSensor();
let view: SessionView = idle;
let ending: AbortController | null = null;
/** The microphone's level, read all night, so a wake-up can tell an answer from the room. */
let ear: { meter: Meter; room: RoomListener; stop: () => void } | null = null;

function set(patch: Partial<SessionView>) {
  view = { ...view, ...patch };
  listeners.forEach((listener) => listener());
}

hold.onArmed = () => sound.tick(levelGain('tick', store.get().sound.level));
hold.onChange = () => set({ hand: !hold.listening ? 'off' : hold.down ? 'held' : 'waiting' });

/** `?speed=60` runs a night sixty times faster. For testing only; the screen says so. */
export const speed = Math.max(1, Number(new URLSearchParams(location.search).get('speed')) || 1);

const cryptoRandom = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

async function leaveFullScreen() {
  if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
}

/** Starts reading the room through the open microphone. Without one, every wake-up counts as answered. */
function listenToRoom() {
  const meter = microphone.stream ? sound.meter(microphone.stream) : null;
  if (!meter) return;
  const room = new RoomListener();
  const stopReading = onTick(() => room.hear(meter.level()));
  ear = {
    meter,
    room,
    stop() {
      stopReading();
      meter.close();
    }
  };
}

/** Waits up to `ms` for a voice that stands out of the room. True as soon as one is heard. */
function heardAnswer(ms: number): Promise<boolean> {
  const listening = ear;
  if (!listening) return Promise.resolve(true);
  return new Promise((resolve) => {
    const start = Date.now();
    let voiced = 0;
    const poll = setInterval(() => {
      const elapsed = Date.now() - start;
      // The line's own echo dies away before the room is listened to.
      if (elapsed < 250) return;
      if (listening.room.isVoice(listening.meter.level())) voiced += 50;
      if (voiced >= ANSWER_MS || elapsed >= ms || ear !== listening) {
        clearInterval(poll);
        resolve(voiced >= ANSWER_MS);
      }
    }, 50);
  });
}

function release() {
  ear?.stop();
  ear = null;
  microphone.close();
  wakeLock.off();
  sound.keepAlive(false);
  sound.hush();
  deviceVoice.stop();
  hold.ignore();
}

/** Settles with `work`, or rejects the moment the night is ended, so ending never waits for a line to finish. */
function untilEnded<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    work.then(resolve, reject);
  });
}

interface Prepared {
  night: Night;
  cue: LineId;
  plan: SessionPlan;
  voice: PreparedVoice;
}

/** Puts in place everything a session needs before its first cue. Returns the problem if it cannot start. */
async function prepare(rehearsal: boolean, withoutMicrophone: boolean): Promise<Prepared | StartProblem> {
  // Everything the browser ties to the tap is asked for before the first await.
  const unlocking = sound.unlock();
  sound.keepAlive(true);
  deviceVoice.prime();
  const opening = withoutMicrophone ? Promise.resolve(null) : microphone.open('session');
  const waking = wakeLock.on();
  if (window.matchMedia('(pointer: fine)').matches) void document.documentElement.requestFullscreen?.().catch(() => undefined);
  const [, micProblem] = await Promise.all([unlocking, opening, waking]);
  if (micProblem) return micProblem === 'refused' ? 'microphone-refused' : 'microphone-unavailable';

  // A sealed plan draws its order when the first real night starts.
  if (!rehearsal && store.get().plan.mode === 'sealed' && store.get().plan.order.length === 0) {
    store.update((draft) => {
      draft.plan.order = shuffled(
        draft.plan.themes.map((theme) => theme.id),
        cryptoRandom
      );
    });
  }

  const state = store.get();
  const index = countedNights(state.nights).length;
  const blind = state.plan.mode === 'blind';
  let cue: LineId = 'rehearsal';
  let themeId = '';
  let themes = voicedThemes(state.plan);
  let draw: Theme[] | undefined;
  if (!rehearsal && blind) {
    // Drawn here, out of sight, from words no earlier night has used and none of the plan's own.
    const used = new Set(state.nights.flatMap((night) => night.draw?.map((theme) => theme.id) ?? []));
    const drawn = drawBlind(
      used,
      state.plan.themes.flatMap((theme) => parseWords(theme.words)),
      cryptoRandom
    );
    draw = drawn.draw;
    themes = drawn.draw;
    themeId = drawn.target.id;
  } else if (!rehearsal) {
    themeId = themeForNight(state.plan, index).id;
  }
  if (themeId) cue = cueLine(themeId);
  const voice = await prepareVoice(state, [cue, 'wake', 'check', 'back', 'end'], themes);
  if (draw) {
    // The word is made now, in the chosen voice, and heard by no one until it is said in the night.
    const clip = await hiddenClip(state, cue, draw);
    if (clip) voice.use(cue, clip);
    else if (!deviceVoice.available && apiKey.status() === 'locked') return 'key-locked';
  }
  // The rehearsal cue may go unsaid. Anything else unsaid would leave the sleeper waiting in silence.
  if (voice.silent.some((line) => line !== 'rehearsal')) return 'no-voice';

  const night: Night = {
    id: `night-${Date.now().toString(36)}`,
    number: index + 1,
    themeId,
    draw,
    startedAt: Date.now(),
    running: true,
    endedEarly: false,
    counted: false,
    recorded: !withoutMicrophone,
    timing: { ...state.timing },
    sound: { ...state.sound },
    rounds: [],
    morning: {}
  };
  return { night, cue, voice, plan: sessionPlan(state.timing, { rehearsal, speed, blind }) };
}

export const session = {
  get: (): SessionView => view,

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  /** Starts a night, or a rehearsal. Call it straight from a tap: sound and the microphone need one. */
  async begin(options: BeginOptions = {}): Promise<void> {
    if (view.active || view.starting) return;
    const rehearsal = Boolean(options.rehearsal);
    set({ starting: true, problem: null, outcome: null, rehearsal });

    let prepared: Prepared | StartProblem;
    try {
      prepared = await prepare(rehearsal, Boolean(options.withoutMicrophone));
    } catch (error) {
      console.error(error);
      prepared = 'unexpected';
    }
    if (typeof prepared === 'string') {
      release();
      await leaveFullScreen();
      return set({ starting: false, problem: prepared });
    }

    const { night, cue, plan, voice } = prepared;
    if (!rehearsal) {
      store.update((draft) => void draft.nights.push(night));
      await store.save();
    }

    ending = new AbortController();
    const signal = ending.signal;
    listenToRoom();
    const takes: Recording[] = [];
    let reports = 0;
    set({ ...idle, active: true, rehearsal, night: night.number, wakeUps: plan.wakeUps, plan });

    const stage: Stage = {
      now: Date.now,
      wait: (ms) => sleep(ms, signal),
      random: Math.random,
      say: (line, level, raises) => untilEnded(voice.say(line, level, raises), signal),
      chime: () => untilEnded(sound.chime(levelGain('chime', night.sound?.level ?? 0)), signal),
      listen: (ms) => untilEnded(heardAnswer(ms), signal),
      hold,
      show: (phase, round) => set({ phase, round }),
      startRecording() {
        const recording = microphone.start();
        set({ recording });
        return recording;
      },
      async stopRecording() {
        const taken = await microphone.stop();
        set({ recording: false });
        return taken;
      },
      async keep(round, recording) {
        if (rehearsal) return void takes.push(recording);
        const key = reportKey(night.id, round);
        await saveReport(key, recording);
        return key;
      },
      async record(round) {
        reports++;
        if (rehearsal) return;
        // At test speed the wait was shorter than the night it stands for: keep the real length.
        store.update(
          (draft) =>
            void draft.nights.find((saved) => saved.id === night.id)?.rounds.push({ ...round, driftMs: (round.driftMs ?? 0) * speed })
        );
        await store.save();
      }
    };

    let endedEarly = false;
    try {
      await runNight(plan, cue, stage);
    } catch (error) {
      endedEarly = true;
      if (!(error instanceof Stopped)) console.error(error);
    }

    let counted = false;
    if (!rehearsal) {
      store.update((draft) => {
        const saved = draft.nights.find((candidate) => candidate.id === night.id);
        if (!saved) return;
        saved.running = false;
        saved.endedAt = Date.now();
        saved.endedEarly = endedEarly;
        saved.counted = counted = saved.rounds.some((round) => round.recording || round.finished);
        // A night that does not count may still have given its theme away, so the rest are drawn again.
        if (!counted) draft.plan.order = reshuffleRemaining(draft.plan.order, countedNights(draft.nights).length, cryptoRandom);
      });
      await store.save();
    }
    release();
    set({ active: false, recording: false, hand: 'off', outcome: endedEarly ? 'ended' : 'finished', reports, counted, takes });
  },

  /** Ends the night now. What was recorded so far is kept. */
  end(): void {
    ending?.abort(new Stopped());
  },

  /** Closes the screen left up after a session. */
  async dismiss(): Promise<void> {
    await leaveFullScreen();
    set({ outcome: null, takes: [] });
  },

  clearProblem(): void {
    set({ problem: null });
  },

  /** A key went down or a finger touched the screen. */
  press(source: string): void {
    if (view.active) hold.press(source, Date.now());
  },

  release(source: string): void {
    hold.release(source, Date.now());
  }
};
