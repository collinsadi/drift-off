import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { lineText, type LineId } from '../domain/lines';
import type { Theme, VoiceSource } from '../domain/types';
import { apiKey } from '../lib/api-key';
import { clips, type ClipState } from '../lib/clips';
import { deviceVoice } from '../lib/speech';
import { store } from '../lib/store';
import { session } from '../session/session';

export const useAppState = () => useSyncExternalStore(store.subscribe, store.get);
export const useSession = () => useSyncExternalStore(session.subscribe, session.get);
export const useKeyStatus = () => useSyncExternalStore(apiKey.subscribe, apiKey.status);
export const useDeviceVoice = () => useSyncExternalStore(deviceVoice.subscribe, () => deviceVoice.available);

/**
 * For each line, whether the chosen voice has a clip for it, and whether that clip still says the right
 * words. The device's own voice needs no clips, so every line of it is ready.
 */
export function useClipStates(source: VoiceSource, lines: LineId[], themes: Theme[]): Record<string, ClipState> {
  const version = useSyncExternalStore(clips.subscribe, clips.version);
  const [states, setStates] = useState<Record<string, ClipState>>({});
  // The arrays are rebuilt on every render; this says when their contents really changed.
  const wanted = JSON.stringify(lines.map((id) => ({ id, text: lineText(id, themes) })));

  useEffect(() => {
    let current = true;
    const expected = JSON.parse(wanted) as { id: LineId; text: string }[];
    const looking =
      source === 'device'
        ? Promise.resolve(Object.fromEntries(expected.map((line) => [line.id, 'ready' as const])))
        : clips.states(source, expected);
    void looking.then((next) => current && setStates(next));
    return () => {
      current = false;
    };
  }, [source, wanted, version]);

  return states;
}

export type Route = 'tonight' | 'morning' | 'results' | 'settings';
const ROUTES: Route[] = ['tonight', 'morning', 'results', 'settings'];
const currentRoute = (): Route => ROUTES.find((route) => location.hash === `#/${route}`) ?? 'tonight';

/** The open screen, kept in the address after the #, so the back button and a reload both work. */
export function useRoute(): [Route, (route: Route) => void] {
  const [route, setRoute] = useState(currentRoute);
  useEffect(() => {
    const onChange = () => {
      setRoute(currentRoute());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  const go = useCallback((next: Route) => {
    location.hash = `#/${next}`;
  }, []);
  return [route, go];
}
