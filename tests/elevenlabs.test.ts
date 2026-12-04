import { afterEach, describe, expect, it, vi } from 'vitest';
import { credits, ElevenLabsError, listVoices, speak, transcribe } from '../src/lib/elevenlabs';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const calls: { url: string; init?: RequestInit }[] = [];

function answer(...responses: (Response | Error)[]) {
  calls.length = 0;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const next = responses.shift();
    if (!next || next instanceof Error) throw next ?? new Error('no answer queued');
    return next;
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('listVoices', () => {
  it('asks for the voices the API can speak with, and sends the key', async () => {
    answer(
      json({
        voices: [
          { voice_id: 'v1', name: 'George', category: 'premade', labels: { accent: 'British', descriptive: 'warm', gender: 'male' } },
          { voice_id: 'v2', category: 'generated', description: 'A calm narrator made with Voice Design' }
        ]
      })
    );
    const voices = await listVoices('sk_key');
    expect(calls[0].url).toBe('https://api.elevenlabs.io/v2/voices?page_size=100&voice_type=non-community&include_total_count=false');
    expect((calls[0].init?.headers as Record<string, string>)['xi-api-key']).toBe('sk_key');
    expect(voices).toEqual([
      { id: 'v1', name: 'George', category: 'premade', about: 'British, warm, male' },
      { id: 'v2', name: 'Unnamed voice', category: 'generated', about: 'A calm narrator made with Voice Design' }
    ]);
  });
});

describe('speak', () => {
  it('sends the text with its audio tags to Eleven v4 and returns the audio', async () => {
    answer(new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'audio/mpeg' } }));
    const speech = await speak('sk_key', 'voice 1', '[whispers] Remember to think of a tree.');
    expect(calls[0].url).toBe('https://api.elevenlabs.io/v1/text-to-speech/voice%201?output_format=mp3_44100_128');
    expect(JSON.parse(calls[0].init?.body as string)).toEqual({ text: '[whispers] Remember to think of a tree.', model_id: 'eleven_v4' });
    expect(speech).toMatchObject({ type: 'audio/mpeg', model: 'eleven_v4' });
    expect(new Uint8Array(speech.audio)).toEqual(new Uint8Array([1, 2, 3]));
  });
  it('falls back to Eleven v3 when the account cannot use v4', async () => {
    answer(
      json({ detail: { status: 'model_not_found', message: 'Model eleven_v4 is not available.' } }, 400),
      new Response(new Uint8Array([9]), { headers: { 'content-type': 'audio/mpeg' } })
    );
    const speech = await speak('sk_key', 'v1', 'hello');
    expect(speech.model).toBe('eleven_v3');
    expect(calls).toHaveLength(2);
  });
  it('does not retry problems that another model cannot fix', async () => {
    answer(json({ detail: { status: 'paid_plan_required', message: 'Free users cannot use library voices via the API.' } }, 402));
    await expect(speak('sk_key', 'v1', 'hello')).rejects.toMatchObject({ problem: 'plan', status: 402 });
    expect(calls).toHaveLength(1);
  });
});

describe('errors', () => {
  it('names a refused key', async () => {
    answer(json({ detail: { status: 'invalid_api_key', message: 'Invalid API key' } }, 401));
    await expect(listVoices('bad')).rejects.toMatchObject({
      problem: 'key',
      message: 'ElevenLabs refused the key. ElevenLabs says: Invalid API key'
    });
  });
  it('names an empty balance, a busy service and a dead connection', async () => {
    answer(json({ detail: { status: 'quota_exceeded', message: 'You have 3 credits left.' } }, 401));
    await expect(speak('k', 'v', 't')).rejects.toMatchObject({ problem: 'credits' });
    answer(json({ detail: 'Too many requests' }, 429));
    await expect(speak('k', 'v', 't')).rejects.toMatchObject({ problem: 'busy' });
    answer(new TypeError('Failed to fetch'));
    await expect(speak('k', 'v', 't')).rejects.toMatchObject({ problem: 'network' });
  });
  it('reads validation errors', async () => {
    answer(json({ detail: [{ loc: ['body', 'text'], msg: 'field required', type: 'missing' }] }, 422));
    const error = await speak('k', 'v', '').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ElevenLabsError);
    expect((error as ElevenLabsError).message).toContain('field required');
  });
});

describe('credits and transcripts', () => {
  it("reads the month's credits, or nothing when the key may not", async () => {
    answer(json({ tier: 'free', character_count: 1200, character_limit: 10_000 }));
    expect(await credits('k')).toEqual({ tier: 'free', used: 1200, limit: 10_000 });
    answer(json({ detail: { status: 'missing_permissions', message: 'no' } }, 401));
    expect(await credits('k')).toBeNull();
  });
  it('sends a recording to Scribe and returns its text', async () => {
    answer(json({ text: '  a tree by the road ' }));
    expect(await transcribe('k', new Blob([new Uint8Array(4)], { type: 'audio/wav' }), 'night-1.wav')).toBe('a tree by the road');
    const form = calls[0].init?.body as FormData;
    expect(calls[0].url).toBe('https://api.elevenlabs.io/v1/speech-to-text');
    expect(form.get('model_id')).toBe('scribe_v2');
    expect((form.get('file') as File).name).toBe('night-1.wav');
  });
});
