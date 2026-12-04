/**
 * Sleep onset by hand. The sleeper holds a key or keeps a finger on the screen; muscle tone drops as sleep
 * starts, the hand lets go, and that moment is taken as sleep onset. The Dormio glove reads the same signal.
 */
export class HoldSensor {
  /** True while the sensor is waiting for a release to mean something. */
  listening = false;
  /** True once the hand has been on long enough to count. A tick tells the sleeper. */
  armed = false;
  onChange?: () => void;
  onArmed?: () => void;

  private readonly sources = new Set<string>();
  private pressedAt = 0;
  private releasedAt = 0;
  private earliest = 0;

  /** How long a hold must last before it arms the sensor. */
  static readonly ARM_MS = 800;

  get down(): boolean {
    return this.sources.size > 0;
  }

  /** A key went down or a finger touched. `source` tells them apart, so two fingers are one hold. */
  press(source: string, now: number): void {
    const wasDown = this.down;
    this.sources.add(source);
    if (wasDown) return;
    this.pressedAt = now;
    this.onChange?.();
  }

  release(source: string, now: number): void {
    if (!this.sources.delete(source) || this.down) return;
    this.releasedAt = now;
    // Letting go this early is fidgeting, not sleep: the hold starts again.
    if (this.listening && this.armed && now < this.earliest) this.armed = false;
    this.onChange?.();
  }

  /** Starts a wait for sleep. A release before `earliest` does not count. */
  listen(earliest: number, now: number): void {
    this.listening = true;
    this.armed = false;
    this.earliest = earliest;
    if (this.down) this.pressedAt = now;
    this.onChange?.();
  }

  ignore(): void {
    this.listening = false;
    this.onChange?.();
  }

  /** Called a few times a second during a wait. */
  poll(now: number): void {
    if (!this.listening || !this.down || this.armed || now - this.pressedAt < HoldSensor.ARM_MS) return;
    this.armed = true;
    this.onArmed?.();
    this.onChange?.();
  }

  /** True when the hand let go and has stayed off for `releaseMs`. */
  letGo(now: number, releaseMs: number): boolean {
    return this.armed && !this.down && now - this.releasedAt >= releaseMs;
  }
}
