// A small client for the three ElevenLabs endpoints the app uses: list voices, make speech, transcribe.
// Requests go straight from the browser to api.elevenlabs.io with the person's own key.

const API = 'https://api.elevenlabs.io';

// Eleven v4 is the model ElevenLabs recommends for audio tags; v3 also acts on them.
const SPEECH_MODELS = ['eleven_v4', 'eleven_v3'] as const;
const TRANSCRIPT_MODEL = 'scribe_v2';

export interface Voice {
  id: string;
  name: string;
  /** premade, generated, cloned, professional… */
  category: string;
  /** A short line from the voice's labels and description, such as "British, calm". */
  about: string;
}

export interface Credits {
  tier: string;
  used: number;
  limit: number;
}

export type Problem = 'key' | 'plan' | 'credits' | 'busy' | 'network' | 'other';

export class ElevenLabsError extends Error {
  constructor(
    message: string,
    readonly problem: Problem,
    readonly status = 0
  ) {
    super(message);
    this.name = 'ElevenLabsError';
  }
}

/** ElevenLabs answers errors as { detail: "…" }, { detail: { status, message } } or a list of validation errors. */
function describe(body: unknown): { code: string; message: string } {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === 'string') return { code: '', message: detail };
  if (Array.isArray(detail))
    return {
      code: 'validation',
      message: detail
        .map((item) => (item as { msg?: string }).msg)
        .filter(Boolean)
        .join('; ')
    };
  if (detail && typeof detail === 'object') {
    const { status, message } = detail as { status?: string; message?: string };
    return { code: status ?? '', message: message ?? '' };
  }
  return { code: '', message: '' };
}

async function failure(response: Response): Promise<ElevenLabsError> {
  const { code, message } = describe(await response.json().catch(() => null));
  const said = message ? ` ElevenLabs says: ${message}` : '';
  // An empty balance is answered with 401 too, so it is told apart by its code before the key is blamed.
  if (code === 'quota_exceeded') return new ElevenLabsError(`The key is out of credits.${said}`, 'credits', response.status);
  if (response.status === 401) return new ElevenLabsError(`ElevenLabs refused the key.${said}`, 'key', 401);
  if (response.status === 402 || code === 'paid_plan_required')
    return new ElevenLabsError(`This voice or feature needs a paid ElevenLabs plan.${said}`, 'plan', response.status);
  if (response.status === 429) return new ElevenLabsError(`ElevenLabs is busy. Try again in a moment.${said}`, 'busy', 429);
  return new ElevenLabsError(`ElevenLabs answered ${response.status}.${said}`, 'other', response.status);
}

async function request(key: string, path: string, init: RequestInit = {}): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(API + path, { ...init, headers: { ...init.headers, 'xi-api-key': key } });
  } catch {
    throw new ElevenLabsError('ElevenLabs could not be reached. Check the connection and try again.', 'network');
  }
  if (!response.ok) throw await failure(response);
  return response;
}

interface RawVoice {
  voice_id: string;
  name?: string;
  category?: string;
  description?: string | null;
  labels?: Record<string, string> | null;
}

/**
 * The voices this key can speak with. Voice Library voices are left out: the free plan cannot use them
 * through the API, and they would only fail later.
 */
export async function listVoices(key: string): Promise<Voice[]> {
  const response = await request(key, '/v2/voices?page_size=100&voice_type=non-community&include_total_count=false');
  const body = (await response.json()) as { voices?: RawVoice[] };
  return (body.voices ?? []).map((voice) => {
    const labels = voice.labels ?? {};
    const about = [labels.accent, labels.descriptive ?? labels.description, labels.age, labels.gender].filter(Boolean).join(', ');
    return {
      id: voice.voice_id,
      name: voice.name ?? 'Unnamed voice',
      category: voice.category ?? '',
      about: about || (voice.description ?? '').slice(0, 80)
    };
  });
}

/** Credits used and allowed this month. Null when the key is not allowed to read them. */
export async function credits(key: string): Promise<Credits | null> {
  try {
    const response = await request(key, '/v1/user/subscription');
    const body = (await response.json()) as { tier?: string; character_count?: number; character_limit?: number };
    if (typeof body.character_count !== 'number' || typeof body.character_limit !== 'number') return null;
    return { tier: body.tier ?? '', used: body.character_count, limit: body.character_limit };
  } catch {
    return null;
  }
}

export interface Speech {
  audio: ArrayBuffer;
  type: string;
  model: string;
}

/** Speaks `text` in a voice. Audio tags in the text, such as [whispers], direct the delivery. */
export async function speak(key: string, voiceId: string, text: string): Promise<Speech> {
  let last: unknown;
  for (const model of SPEECH_MODELS) {
    try {
      const response = await request(key, `/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text, model_id: model })
      });
      return { audio: await response.arrayBuffer(), type: response.headers.get('content-type')?.split(';')[0] || 'audio/mpeg', model };
    } catch (error) {
      last = error;
      // Only a complaint about the model itself is worth a second try with the older one.
      const aboutModel = error instanceof ElevenLabsError && error.problem === 'other' && /model/i.test(error.message);
      if (!aboutModel) throw error;
    }
  }
  throw last;
}

/** Turns a recording into text. */
export async function transcribe(key: string, audio: Blob, filename: string): Promise<string> {
  const form = new FormData();
  form.set('model_id', TRANSCRIPT_MODEL);
  form.set('file', audio, filename);
  const response = await request(key, '/v1/speech-to-text', { method: 'POST', body: form });
  const body = (await response.json()) as { text?: string };
  return (body.text ?? '').trim();
}
