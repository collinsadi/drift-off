import { levelForListening } from './mastering';

// Plain WAV, 16-bit mono. Browsers record in their own formats (WebM in Chrome, MP4 in Safari), and Chrome's
// carry no length, so a player cannot scrub them. Recordings are re-encoded as WAV for playing and for the
// download; the original stays in storage untouched.

export interface Recording {
  buf: ArrayBuffer;
  type: string;
  ms: number;
}

/** The file extension for a recording's type. */
export const fileExtension = (type: string): string =>
  /wav/.test(type) ? 'wav' : /mp4/.test(type) ? 'm4a' : /ogg/.test(type) ? 'ogg' : 'webm';

export function encodeWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  ascii(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); // size of the format block
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // one channel
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // bytes a second
  view.setUint16(32, 2, true); // bytes a sample
  view.setUint16(34, 16, true); // bits a sample
  ascii(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), true);
  }
  return buffer;
}

/**
 * Decodes whatever the browser recorded and returns it as 16 kHz mono WAV. Throws if it cannot be decoded.
 * With `listenAt`, a loudness in LUFS, it is also levelled for listening back; the download leaves it as it was.
 */
export async function toWav(recording: Pick<Recording, 'buf'>, listenAt?: number): Promise<Recording> {
  const Offline =
    window.OfflineAudioContext ??
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  // An offline context decodes without needing a tap first, and resamples to its own rate.
  let context: OfflineAudioContext | null = null;
  for (const rate of [16_000, 22_050, 44_100]) {
    try {
      context = new Offline(1, 1, rate);
      break;
    } catch {
      // This browser does not offer that rate: try the next.
    }
  }
  if (!context) throw new Error('This browser cannot decode audio.');
  const audio = await context.decodeAudioData(recording.buf.slice(0));
  const mono = new Float32Array(audio.length);
  for (let channel = 0; channel < audio.numberOfChannels; channel++) {
    const data = audio.getChannelData(channel);
    for (let i = 0; i < data.length; i++) mono[i] += data[i] / audio.numberOfChannels;
  }
  const samples = listenAt === undefined ? mono : levelForListening(mono, audio.sampleRate, listenAt);
  return { buf: encodeWav(samples, audio.sampleRate), type: 'audio/wav', ms: Math.round(audio.duration * 1000) };
}
