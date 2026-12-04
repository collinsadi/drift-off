import { useCallback, useState } from 'react';
import { TabBar } from './ui/components/TabBar';
import { useAppState, useRoute, useSession } from './ui/hooks';
import { MorningScreen } from './ui/screens/MorningScreen';
import { NightScreen } from './ui/screens/NightScreen';
import { Onboarding } from './ui/screens/Onboarding';
import { ResultsScreen } from './ui/screens/ResultsScreen';
import { SettingsScreen } from './ui/screens/SettingsScreen';
import { TonightScreen } from './ui/screens/TonightScreen';
import { Sheets, type SheetName } from './ui/sheets/Sheets';

export function App() {
  const state = useAppState();
  const view = useSession();
  const [route, go] = useRoute();
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const closeSheet = useCallback(() => setSheet(null), []);

  // A running session, and the note it leaves behind, take over the whole screen.
  if (view.active || view.outcome) return <NightScreen />;

  if (!state.onboarded) {
    return (
      <div className="app">
        <Onboarding />
      </div>
    );
  }

  return (
    <div className="app">
      {route === 'tonight' && <TonightScreen onGo={go} onOpen={setSheet} />}
      {route === 'morning' && <MorningScreen onOpen={setSheet} />}
      {route === 'results' && <ResultsScreen />}
      {route === 'settings' && <SettingsScreen onBack={() => go('tonight')} onOpen={setSheet} />}
      {route !== 'settings' && <TabBar route={route} onGo={go} />}
      <Sheets open={sheet} onClose={closeSheet} />
    </div>
  );
}
