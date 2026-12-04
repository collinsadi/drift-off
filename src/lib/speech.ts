// The browser's built-in voice: the fallback for any line that has no recorded or generated clip.

let voices: SpeechSynthesisVoice[] = [];
const listeners = new Set<() => void>();
const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;

function load() {
  voices = speechSynthesis.getVoices();
  listeners.forEach((listener) => listener());
}

if (supported) {
  load();
  speechSynthesis.addEventListener?.('voiceschanged', load);
}

function pick(): SpeechSynthesisVoice | null {
  const english = voices.filter((voice) => /^en/i.test(voice.lang));
  // Voices on the device work without a connection; these few are the calmer ones on Apple devices.
  return (
    english.find((voice) => voice.localService && /Daniel|Samantha|Karen|Moira|Serena/i.test(voice.name)) ??
    english.find((voice) => voice.localService) ??
    english[0] ??
    voices[0] ??
    null
  );
}

export const deviceVoice = {
  get available(): boolean {
    return supported && voices.length > 0;
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  /** Browsers only let a page speak after a tap. Speaking nothing from that tap opens the way for later. */
  prime(): void {
    if (!supported) return;
    const nothing = new SpeechSynthesisUtterance(' ');
    nothing.volume = 0;
    speechSynthesis.speak(nothing);
  },

  /** Says `text` at `gain` (0 to 1), slowly, and resolves when it ends. */
  say(text: string, gain: number): Promise<void> {
    return new Promise((resolve) => {
      if (!deviceVoice.available) return void setTimeout(resolve, 250);
      const utterance = new SpeechSynthesisUtterance(text);
      const voice = pick();
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      }
      utterance.rate = 0.85;
      utterance.volume = Math.max(0, Math.min(1, gain));
      // Some browsers never report the end of an utterance: don't let that stall the night.
      const giveUp = setTimeout(resolve, (900 + text.length * 90) / utterance.rate + 2500);
      const done = () => {
        clearTimeout(giveUp);
        resolve();
      };
      utterance.onend = done;
      utterance.onerror = done;
      if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
      speechSynthesis.speak(utterance);
    });
  },

  stop(): void {
    if (supported) speechSynthesis.cancel();
  }
};
