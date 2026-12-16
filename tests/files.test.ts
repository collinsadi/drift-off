import { describe, expect, it } from 'vitest';
import { defaultState } from '../src/domain/defaults';
import { reportsCsv, summaryText } from '../src/domain/summary';
import type { AppState } from '../src/domain/types';
import { encodeWav } from '../src/lib/wav';
import { crc32, zip } from '../src/lib/zip';

const text = (value: string) => new TextEncoder().encode(value);

describe('zip', () => {
  it('computes the standard CRC-32', () => {
    expect(crc32(text('123456789'))).toBe(0xcbf43926);
  });
  it('writes an archive another tool can walk', () => {
    const entries = [
      { name: 'data.json', data: text('{"a":1}') },
      { name: 'recordings/night-1-wake-up-1.wav', data: new Uint8Array([1, 2, 3, 4, 5]) }
    ];
    const archive = zip(entries, new Date(2026, 11, 4, 10, 30, 0));
    const view = new DataView(archive.buffer);
    // The end record, then the central directory it points at, then each file where the directory says it is.
    const end = archive.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 10, true)).toBe(2);
    let at = view.getUint32(end + 16, true);
    for (const entry of entries) {
      expect(view.getUint32(at, true)).toBe(0x02014b50);
      const nameLength = view.getUint16(at + 28, true);
      const local = view.getUint32(at + 42, true);
      expect(new TextDecoder().decode(archive.subarray(at + 46, at + 46 + nameLength))).toBe(entry.name);
      expect(view.getUint32(local, true)).toBe(0x04034b50);
      expect(view.getUint32(local + 14, true)).toBe(crc32(entry.data));
      const start = local + 30 + nameLength;
      expect([...archive.subarray(start, start + entry.data.length)]).toEqual([...entry.data]);
      at += 46 + nameLength;
    }
  });
});

describe('wav', () => {
  it('writes a 16-bit mono header and clips samples to range', () => {
    const view = new DataView(encodeWav(new Float32Array([0, 0.5, -0.5, 2, -2]), 16_000));
    expect(String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3))).toBe('RIFF');
    expect(view.getUint32(24, true)).toBe(16_000);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(40, true)).toBe(10);
    expect(view.getInt16(46, true)).toBe(16384);
    expect(view.getInt16(50, true)).toBe(32767);
    expect(view.getInt16(52, true)).toBe(-32767);
  });
});

describe('the summary and the table', () => {
  const state: AppState = {
    ...defaultState(),
    nights: [
      {
        id: 'n1',
        number: 1,
        themeId: 't1',
        startedAt: Date.UTC(2026, 11, 4, 22),
        running: false,
        endedEarly: false,
        counted: true,
        recorded: true,
        timing: defaultState().timing,
        rounds: [
          {
            index: 1,
            onsetBy: 'clock',
            driftMs: 720_000,
            wokenAt: Date.UTC(2026, 11, 4, 22, 16),
            transcript: 'a tree, "huge",\nby the road',
            state: 'asleep'
          }
        ],
        morning: { text: 'a forest', loggedAt: Date.UTC(2026, 11, 5, 7) }
      },
      {
        id: 'n2',
        number: 2,
        themeId: 't2',
        startedAt: 0,
        running: false,
        endedEarly: true,
        counted: false,
        recorded: true,
        timing: defaultState().timing,
        rounds: [],
        morning: {}
      }
    ]
  };
  it('describes each counted night in plain text', () => {
    const summary = summaryText(state);
    expect(summary).toContain('Night 1 (2026-12-04), cued: a tree.');
    expect(summary).toContain('Wake-up 1 [asleep; by clock; 12 min]: a tree, "huge", by the road');
    expect(summary).toContain('Morning: a forest');
    expect(summary).not.toContain('Night 2');
  });
  it('writes one row per report, quoting what needs it', () => {
    const rows = reportsCsv(state).replace('﻿', '').split('\r\n');
    expect(rows[0]).toBe(
      'night,date,cued_theme,wake_up,woken_at,sleep_caught_by,wait_min,wake_tries,asleep,names_tree,names_fork,names_elephant,names_snow,names_lighthouse,transcript'
    );
    expect(rows[1]).toContain('1,2026-12-04,tree,1,2026-12-04T22:16:00.000Z,clock,12.0,,asleep,yes,,,,,"a tree, ""huge"",');
    expect(rows.at(-1)).toBe('1,2026-12-04,tree,morning,2026-12-05T07:00:00.000Z,,,,,yes,,,,,a forest');
  });
});
