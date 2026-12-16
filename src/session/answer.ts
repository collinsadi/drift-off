// Hearing an answer to a wake-up. The microphone's level is read a few times a second all night, so the app
// knows how loud the room is on its own: the quiet end of the last half minute. A voice is anything that
// stands well above that and lasts a moment. Getting it wrong is safe either way: a cough heard as an answer
// leaves the wake-up soft, and a whispered answer missed gets the line once more, a little louder.

/** Readings kept for the room's level: half a minute at four a second. */
const HISTORY = 120;
/** How far over the room a voice must be, in dB. */
const MARGIN_DB = 10;
/** Anything quieter than this is silence, however quiet the room. */
const SILENCE_DB = -70;
/** How long a voice must be heard, all told, to count as an answer. */
export const ANSWER_MS = 300;

const db = (rms: number) => 20 * Math.log10(rms + 1e-9);

export class RoomListener {
  private readonly levels: number[] = [];

  /** Takes in one reading of the microphone's level, as RMS from 0 to about 1. */
  hear(rms: number): void {
    this.levels.push(db(rms));
    if (this.levels.length > HISTORY) this.levels.shift();
  }

  /** The room's own level, in dB: the 20th percentile of the last half minute. */
  get floorDb(): number {
    if (this.levels.length === 0) return SILENCE_DB - MARGIN_DB;
    const sorted = [...this.levels].sort((a, b) => a - b);
    return sorted[Math.floor((sorted.length - 1) * 0.2)];
  }

  /** Whether a reading stands out of the room as a voice would. */
  isVoice(rms: number): boolean {
    const level = db(rms);
    return level > SILENCE_DB && level >= this.floorDb + MARGIN_DB;
  }
}
