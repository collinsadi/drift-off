import type { Recording } from './wav';

// The microphone. One stream is opened when a session starts and kept until it ends, so the browser asks
// for permission once and never in the middle of the night.

export type MicProblem = 'unavailable' | 'refused';

const FORMATS = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];

let stream: MediaStream | null = null;
let recorder: MediaRecorder | null = null;
let chunks: Blob[] = [];
let startedAt = 0;

export const microphone = {
  get stream(): MediaStream | null {
    return stream;
  },

  /**
   * Opens the microphone. For a session, echo cancellation keeps the app's own voice out of the report;
   * for recording a voice line it is left off, which keeps the voice fuller.
   */
  async open(purpose: 'session' | 'voice-line'): Promise<MicProblem | null> {
    if (stream?.active) return null;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return 'unavailable';
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: purpose === 'session', noiseSuppression: true, autoGainControl: true }
      });
      return null;
    } catch {
      stream = null;
      return 'refused';
    }
  },

  close(): void {
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
  },

  start(): boolean {
    if (!stream) return false;
    const mimeType = FORMATS.find((format) => MediaRecorder.isTypeSupported(format));
    try {
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunks = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      startedAt = Date.now();
      recorder.start(1000);
      return true;
    } catch {
      recorder = null;
      return false;
    }
  },

  stop(): Promise<Recording | null> {
    const active = recorder;
    recorder = null;
    if (!active || active.state === 'inactive') return Promise.resolve(null);
    const ms = Date.now() - startedAt;
    return new Promise((resolve) => {
      let settled = false;
      const finish = async () => {
        if (settled) return;
        settled = true;
        const type = (active.mimeType || 'audio/webm').split(';')[0];
        const blob = new Blob(chunks, { type });
        resolve(blob.size ? { buf: await blob.arrayBuffer(), type, ms } : null);
      };
      active.onstop = () => void finish();
      try {
        active.stop();
      } catch {
        void finish();
      }
      setTimeout(() => void finish(), 3000);
    });
  }
};
