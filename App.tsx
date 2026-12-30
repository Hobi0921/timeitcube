import * as Orientation from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { Appearance, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Background } from './Background';
import { Cfop } from './Cfop';
import { best, formatSolve, result, type Penalty, type Solve } from './core';
import { Practice, type SetName } from './Practice';
import { Records } from './Records';
import { SCRAMBLES } from './scrambles';
import { SettingsSheet } from './SettingsSheet';
import { Stats } from './Stats';
import { DEFAULTS, load, removeSolve, saveSettings, saveSolves, type Settings } from './store';
import { Timer } from './Timer';
import { floating, Menu, Nav, THEMES, themed, ThemeProvider, TopBar, useNavSpace } from './ui';

const PAGES = [
  { value: 'Timer', icon: 'timer' },
  { value: 'Records', icon: 'records' },
  { value: 'Stats', icon: 'stats' },
  { value: 'Settings', icon: 'settings' },
] as const;
type Page = 'Timer' | 'Records' | 'Stats';
const MODES = [
  { value: '3x3', title: '3x3', sub: 'WCA scrambles' },
  { value: 'CFOP', title: 'CFOP practice', sub: 'Cross, pairs and last layer on WCA scrambles' },
  { value: 'F2L', title: 'F2L practice', sub: '41 first two layers cases' },
  { value: 'AF2L', title: 'Advanced F2L', sub: '54 cases with a corner or edge stuck in another slot' },
  { value: 'OLL', title: 'OLL practice', sub: '57 last layer orientation cases' },
  { value: 'PLL', title: 'PLL practice', sub: '21 last layer permutation cases' },
] as const;
type Notice = { text: string; undo?: Solve; stay?: boolean };

/** A WCA scramble that is not in your saved solves yet. */
const makeScramble = (all: Solve[]) => {
  const used = new Set(all.map((x) => x.scramble));
  const fresh = SCRAMBLES.filter((x) => !used.has(x));
  const from = fresh.length ? fresh : SCRAMBLES; // shortcut: repeats after 10,000 saved scrambles, add more with tools/Scrambles.java then
  return from[Math.floor(Math.random() * from.length)];
};
const byDate = (a: Solve, b: Solve) => a.date - b.date;

export default function App() {
  const [page, setPage] = useState<Page>('Timer');
  const [mode, setMode] = useState<'3x3' | 'CFOP' | SetName>('3x3');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [all, setAll] = useState<Solve[] | null>(null);
  const [settings, setSettings] = useState(DEFAULTS);
  const [scramble, setScramble] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const C = THEMES[settings.theme] ?? THEMES.Dark;
  const s = styles(C);
  const navSpace = useNavSpace();
  // Practice times never count as real solves.
  const [solves, practice] = useMemo(() => [(all ?? []).filter((x) => !x.case), (all ?? []).filter((x) => x.case)], [all]);

  // Keyboard, dialogs and system buttons follow the theme too. The web version has no such call.
  useEffect(() => Appearance.setColorScheme?.(C.light ? 'light' : 'dark'), [C]);

  const loaded = !!all;
  useEffect(() => {
    if (!loaded) return;
    const { PORTRAIT, LANDSCAPE } = Orientation.OrientationLock;
    // Some screens cannot be locked. The app works either way.
    (settings.rotation === 'Auto' ? Orientation.unlockAsync() : Orientation.lockAsync(settings.rotation === 'Portrait' ? PORTRAIT : LANDSCAPE)).catch(() => {});
  }, [settings.rotation, loaded]);

  useEffect(() => {
    if (page === 'Timer' && mode === '3x3') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { page === 'Timer' ? setMode('3x3') : setPage('Timer'); return true; });
    return () => back.remove();
  }, [page, mode]);

  useEffect(() => {
    if (!notice || notice.stay) return;
    const t = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  const newScramble = () => setScramble(makeScramble(all!));

  useEffect(() => {
    load().then(
      (d) => { setSettings(d.settings); setAll(d.solves); setScramble(makeScramble(d.solves)); },
      (e) => setNotice({ text: `Could not read your saved solves. They have not been changed. Close and reopen the app. (${e.message})`, stay: true }),
    );
  }, []);

  const saved = (p: Promise<unknown>) => p.catch((e) => setNotice({ text: `Not saved: ${e.message}`, stay: true }));
  const changeSettings = (next: Settings) => { setSettings(next); saved(saveSettings(next)); };

  const record = (ms: number, penalty: Penalty, scramble: string, practiceCase?: string) => {
    const date = Date.now();
    const solve: Solve = { id: `${date}-${Math.random().toString(36).slice(2, 8)}`, ms, penalty, scramble, date, ...(practiceCase && { case: practiceCase }) };
    const before = best((practiceCase ? practice.filter((x) => x.case === practiceCase) : solves).map(result));
    setAll([...all!, solve]);
    saved(saveSolves([solve]));
    setNotice(before !== null && result(solve) < before ? { text: `New best${practiceCase ? ` for ${practiceCase}` : ''}: ${formatSolve(solve)}` } : null);
  };
  const onSolve = (ms: number, penalty: Penalty) => {
    record(ms, penalty, scramble!);
    newScramble();
  };
  const onPenalty = (solve: Solve, penalty: Penalty) => {
    const next = { ...solve, penalty };
    setAll(all!.map((x) => (x.id === solve.id ? next : x)));
    setNotice(null);
    saved(saveSolves([next]));
  };
  const onDelete = (solve: Solve) => {
    setAll(all!.filter((x) => x.id !== solve.id));
    setNotice({ text: `Deleted ${formatSolve(solve)}`, undo: solve });
    saved(removeSolve(solve.id));
  };
  const undo = (solve: Solve) => {
    setAll([...all!, solve].sort(byDate));
    setNotice(null);
    saved(saveSolves([solve]));
  };
  const onImport = async (incoming: Solve[]) => {
    const have = new Set(all!.map((x) => x.id));
    const added = [...new Map(incoming.map((x) => [x.id, x])).values()].filter((x) => !have.has(x.id));
    if (added.length) await saveSolves(added);
    setAll([...all!, ...added].sort(byDate));
    return added.length;
  };

  const header = (
    <TopBar>
      {page === 'Timer' ? <Menu label="Mode" value={mode} items={MODES} onPick={setMode} /> : <Text accessibilityRole="header" style={s.title}>{page.toUpperCase()}</Text>}
    </TopBar>
  );
  const nav = <Nav value={page} items={PAGES} onPick={(p) => (p === 'Settings' ? setSettingsOpen(true) : setPage(p))} />;
  const shared = { settings, header, nav, onPenalty, onDelete, onBusy: setBusy };

  return (
    <ThemeProvider value={C}>
      <SafeAreaProvider style={{ backgroundColor: C.bg }}>
        <StatusBar style={C.light ? 'dark' : 'light'} />
        {settings.background && (
          <Background file={settings.background} dim={page === 'Timer' ? settings.dim : Math.max(settings.dim, 0.75)} onError={() => setNotice({ text: 'Could not show your background. Choose another one in Settings.' })} />
        )}
        <SafeAreaView style={{ flex: 1 }}>
          <View style={{ flex: 1 }}>
            {!all ? (
              <Text style={s.loading}>Loading…</Text>
            ) : page !== 'Timer' ? (
              <View style={{ flex: 1 }}>
                {header}
                <View style={[{ flex: 1 }, navSpace]}>
                  {page === 'Records' ? <Records {...{ solves, onPenalty, onDelete }} /> : <Stats solves={solves} />}
                </View>
                {nav}
              </View>
            ) : mode === '3x3' ? (
              <Timer {...shared} {...{ solves, scramble, onSolve }} onNewScramble={newScramble} onToggleRecent={() => changeSettings({ ...settings, recent: !settings.recent })} />
            ) : mode === 'CFOP' ? (
              <Cfop {...shared} solves={practice} makeScramble={() => makeScramble(all)} onSettings={changeSettings} onSolve={record} />
            ) : (
              <Practice key={mode} set={mode} {...shared} solves={practice} onSettings={changeSettings} onSolve={record} />
            )}
            {notice && !busy && (
              <View style={[s.notice, 'paddingLeft' in navSpace ? { bottom: 12, maxWidth: 290 } : { bottom: page !== 'Timer' ? navSpace.paddingBottom : settings.recent ? 252 : 200 }]}>
                <Pressable accessibilityRole="button" accessibilityHint="Dismisses this message" onPress={() => setNotice(null)} style={{ flex: 1, paddingHorizontal: 14, paddingVertical: 12 }}>
                  <Text accessibilityLiveRegion="polite" style={{ color: C.text, fontSize: 15 }}>{notice.text}</Text>
                </Pressable>
                {notice.undo && (
                  <Pressable accessibilityRole="button" onPress={() => undo(notice.undo!)} style={{ paddingHorizontal: 14, paddingVertical: 12 }}>
                    <Text style={{ color: C.accent, fontSize: 15, fontWeight: '700' }}>Undo</Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>
        </SafeAreaView>
        {all && <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} solves={all} settings={settings} onChange={changeSettings} onImport={onImport} />}
      </SafeAreaProvider>
    </ThemeProvider>
  );
}

const styles = themed((C) => StyleSheet.create({
  title: { color: C.text, fontSize: 15, fontWeight: '800', letterSpacing: 1.6, ...floating(C) },
  loading: { color: C.dim, fontSize: 16, textAlign: 'center', padding: 32 },
  notice: { position: 'absolute', alignSelf: 'center', width: '88%', maxWidth: 420, minHeight: 48, flexDirection: 'row', alignItems: 'center', borderRadius: 24, backgroundColor: C.card, borderWidth: 1, borderColor: C.accent },
}));
