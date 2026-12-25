import { Directory, File } from 'expo-file-system';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { Appearance, FlatList, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Line, Polyline } from 'react-native-svg';
import { Scrambow } from 'scrambow';
import { best, currentAverage, formatMs, formatSolve, mean, parseBackup, result, rollingAverages, type Penalty, type Solve } from './core';
import { Practice } from './Practice';
import { DEFAULTS, load, removeSolve, saveSettings, saveSolves, type Settings } from './store';
import { Timer } from './Timer';
import { Button, CubeNet, THEMES, themed, ThemeProvider, useTheme, type ThemeName } from './ui';

const TABS = ['Timer', 'Practice', 'Records', 'Stats', 'Settings'] as const;
const scrambler = new Scrambow();
const makeScramble = () => scrambler.get(1)[0].scramble_string.trim().split(/\s+/).join(' ');

export default function App() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Timer');
  const [all, setAll] = useState<Solve[] | null>(null);
  const [settings, setSettings] = useState(DEFAULTS);
  const [scramble, setScramble] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const C = THEMES[settings.theme] ?? THEMES.Dark;
  const s = styles(C);
  // Practice times never count as real solves.
  const [solves, practice] = useMemo(() => [(all ?? []).filter((x) => !x.case), (all ?? []).filter((x) => x.case)], [all]);

  // Keyboard, dialogs and system buttons follow the theme too. The web version has no such call.
  useEffect(() => Appearance.setColorScheme?.(C.light ? 'light' : 'dark'), [C]);

  // The first scramble builds lookup tables, so let the screen draw first.
  const newScramble = () => {
    setScramble(null);
    setTimeout(() => setScramble(makeScramble()), 30);
  };

  useEffect(() => {
    newScramble();
    load().then(
      (d) => { setSettings(d.settings); setAll(d.solves); },
      (e) => setNotice(`Could not read your saved solves. They have not been changed. Close and reopen the app. (${e.message})`),
    );
  }, []);

  const saved = (p: Promise<unknown>) => p.catch((e) => setNotice(`Not saved: ${e.message}`));

  const changeSettings = (next: Settings) => { setSettings(next); saved(saveSettings(next)); };

  const record = (ms: number, penalty: Penalty, scramble: string, practiceCase?: string) => {
    const date = Date.now();
    const solve: Solve = { id: `${date}-${Math.random().toString(36).slice(2, 8)}`, ms, penalty, scramble, date, ...(practiceCase && { case: practiceCase }) };
    const before = best((practiceCase ? practice.filter((x) => x.case === practiceCase) : solves).map(result));
    setAll([...all!, solve]);
    saved(saveSolves([solve]));
    setNotice(before !== null && result(solve) < before ? `New best${practiceCase ? ` for ${practiceCase}` : ''}: ${formatSolve(solve)}` : null);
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
  const onDelete = (id: string) => {
    setAll(all!.filter((x) => x.id !== id));
    setNotice(null);
    saved(removeSolve(id));
  };
  const onImport = async (incoming: Solve[]) => {
    const have = new Set(all!.map((x) => x.id));
    const added = [...new Map(incoming.map((x) => [x.id, x])).values()].filter((x) => !have.has(x.id));
    if (added.length) await saveSolves(added);
    setAll([...all!, ...added].sort((a, b) => a.date - b.date));
    return added.length;
  };

  return (
    <ThemeProvider value={C}>
    <SafeAreaProvider>
      <StatusBar style={C.light ? 'dark' : 'light'} />
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        {notice && !busy && (
          <Pressable accessibilityRole="button" accessibilityHint="Dismisses this message" onPress={() => setNotice(null)} style={s.notice}>
            <Text accessibilityLiveRegion="polite" style={{ color: C.text, textAlign: 'center' }}>{notice}</Text>
          </Pressable>
        )}
        <View style={{ flex: 1 }}>
          {!all ? (
            <Text style={s.empty}>Loading…</Text>
          ) : tab === 'Timer' ? (
            <Timer {...{ solves, scramble, settings, onSolve, onPenalty }} onNewScramble={newScramble} onBusy={setBusy} />
          ) : tab === 'Practice' ? (
            <Practice solves={practice} onSettings={changeSettings} onSolve={record} onBusy={setBusy} {...{ settings, onPenalty, onDelete }} />
          ) : tab === 'Records' ? (
            <Records {...{ solves, onPenalty, onDelete }} />
          ) : tab === 'Stats' ? (
            <Stats solves={solves} />
          ) : (
            <SettingsScreen
              {...{ settings, onImport }}
              solves={all}
              onChange={changeSettings}
            />
          )}
        </View>
        {!busy && (
          <View style={s.tabs} accessibilityRole="tablist">
            {TABS.map((t) => (
              <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: t === tab }} onPress={() => setTab(t)} style={s.tab}>
                <Text style={{ color: t === tab ? C.accent : C.dim, fontSize: 15, fontWeight: '600' }}>{t}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
    </ThemeProvider>
  );
}

function Records({ solves, onPenalty, onDelete }: { solves: Solve[]; onPenalty: (s: Solve, p: Penalty) => void; onDelete: (id: string) => void }) {
  const C = useTheme();
  const s = styles(C);
  const [byTime, setByTime] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const { width } = useWindowDimensions();
  const rows = useMemo(() => {
    const r = solves.map((solve, i) => ({ solve, n: i + 1 })).reverse();
    // Infinity - Infinity is NaN, so compare instead of subtracting
    return byTime ? r.sort((a, b) => { const x = result(a.solve), y = result(b.solve); return x < y ? -1 : x > y ? 1 : 0; }) : r;
  }, [solves, byTime]);
  const open = solves.find((x) => x.id === openId);
  const close = () => { setOpenId(null); setConfirm(false); };

  return (
    <View style={{ flex: 1, padding: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Newest" on={!byTime} onPress={() => setByTime(false)} />
        <Button label="Fastest" on={byTime} onPress={() => setByTime(true)} />
      </View>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.solve.id}
        ListEmptyComponent={<Text style={s.empty}>No solves yet. Your times will show up here.</Text>}
        renderItem={({ item: { solve, n } }) => (
          <Pressable accessibilityRole="button" onPress={() => setOpenId(solve.id)} style={s.solve}>
            <Text style={{ color: C.dim, width: 52 }}>{n}</Text>
            <Text style={[s.solveTime, solve.penalty === 'DNF' && { color: C.red }]}>{formatSolve(solve)}</Text>
            <Text style={{ color: C.dim }}>{new Date(solve.date).toLocaleDateString()}</Text>
          </Pressable>
        )}
      />
      <Modal visible={!!open} transparent animationType="fade" onRequestClose={close}>
        {open && (
          <View style={s.backdrop}>
            <ScrollView style={s.sheet} contentContainerStyle={{ padding: 20, gap: 16, alignItems: 'center' }}>
              <Text style={{ color: C.text, fontSize: 40, fontWeight: '700' }}>{formatSolve(open)}</Text>
              <Text style={{ color: C.dim }}>{new Date(open.date).toLocaleString()}</Text>
              <Text selectable style={{ color: C.text, fontSize: 17, lineHeight: 26, textAlign: 'center' }}>{open.scramble}</Text>
              <CubeNet scramble={open.scramble} size={Math.min(width * 0.6, 240)} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {(['', '+2', 'DNF'] as const).map((p) => (
                  <Button key={p} label={p || 'OK'} on={open.penalty === p} onPress={() => onPenalty(open, p)} />
                ))}
              </View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button
                  label={confirm ? 'Tap again to delete' : 'Delete'}
                  color={C.red}
                  onPress={() => { if (confirm) { onDelete(open.id); close(); } else setConfirm(true); }}
                />
                <Button label="Close" onPress={close} />
              </View>
            </ScrollView>
          </View>
        )}
      </Modal>
    </View>
  );
}

function Stats({ solves }: { solves: Solve[] }) {
  const C = useTheme();
  const s = styles(C);
  const { width } = useWindowDimensions();
  const { times, rows } = useMemo(() => {
    const times = solves.map(result);
    return {
      times,
      rows: [5, 12, 50, 100].map((n) => [`Ao${n}`, currentAverage(times, n), best(rollingAverages(times, n))] as const),
    };
  }, [solves]);
  if (!times.length) return <Text style={s.empty}>No solves yet. Finish a solve to see your stats.</Text>;

  const recent = times.slice(-100).filter(Number.isFinite);
  const w = Math.min(width - 64, 560);
  const h = 160;
  const lo = Math.min(...recent);
  const hi = Math.max(...recent);
  const points = recent.map((t, i) => `${(i / (recent.length - 1)) * w},${hi === lo ? h / 2 : h - 6 - ((t - lo) / (hi - lo)) * (h - 12)}`);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
      <View style={s.card}>
        <Row cells={['', 'Current', 'Best']} head />
        <Row cells={['Single', formatMs(times[times.length - 1]), formatMs(best(times))]} />
        {rows.map(([k, cur, b]) => <Row key={k} cells={[k, formatMs(cur), formatMs(b)]} />)}
      </View>
      <View style={s.card}>
        <Row cells={['Solves', '', String(times.length)]} />
        <Row cells={['DNF', '', String(times.filter((t) => t === Infinity).length)]} />
        <Row cells={['Mean', '', formatMs(mean(times))]} />
      </View>
      <View style={s.card}>
        <Text style={{ color: C.dim, marginBottom: 10 }}>Last 100 solves, without DNFs (lower is faster)</Text>
        {recent.length < 2 ? (
          <Text style={{ color: C.text }}>Finish at least 2 solves to see the graph.</Text>
        ) : (
          <View accessible accessibilityRole="image" accessibilityLabel={`Graph of recent times, from ${formatMs(lo)} to ${formatMs(hi)}`}>
            <Text style={s.axis}>{formatMs(hi)}</Text>
            <Svg width={w} height={h}>
              {[1, h / 2, h - 1].map((y) => <Line key={y} x1={0} x2={w} y1={y} y2={y} stroke={C.line} />)}
              <Polyline points={points.join(' ')} fill="none" stroke={C.accent} strokeWidth={2} strokeLinejoin="round" />
            </Svg>
            <Text style={s.axis}>{formatMs(lo)}</Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const Row = ({ cells, head }: { cells: string[]; head?: boolean }) => {
  const C = useTheme();
  return (
  <View style={{ flexDirection: 'row', paddingVertical: 7 }}>
    {cells.map((c, i) => (
      <Text key={i} style={{ flex: 1, textAlign: i ? 'right' : 'left', color: head || !i ? C.dim : C.text, fontSize: 16, fontVariant: ['tabular-nums'] }}>{c}</Text>
    ))}
  </View>
  );
};

function SettingsScreen({ solves, settings, onChange, onImport }: {
  solves: Solve[]; settings: Settings; onChange: (s: Settings) => void; onImport: (s: Solve[]) => Promise<number>;
}) {
  const C = useTheme();
  const s = styles(C);
  const [message, setMessage] = useState('');

  const backup = async () => {
    let dir: Directory;
    try {
      dir = await Directory.pickDirectoryAsync();
    } catch {
      return setMessage('No folder chosen, so no backup was made.');
    }
    try {
      const file = dir.createFile(`cube-timer-${Date.now()}.json`, 'application/json');
      await file.write(JSON.stringify({ version: 1, solves }));
      setMessage(`Saved ${solves.length} solves to ${file.name}`);
    } catch (e) {
      setMessage(`Backup failed: ${(e as Error).message}`);
    }
  };
  const restore = async () => {
    try {
      const pick = await File.pickFileAsync();
      if (pick.canceled) return;
      const added = await onImport(parseBackup(await pick.result.text()));
      setMessage(`Added ${added} solves. Solves you already had were left alone.`);
    } catch (e) {
      setMessage(`Nothing was restored: ${e instanceof SyntaxError ? 'that file is not a Cube Timer backup' : (e as Error).message}`);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
      <View style={s.card}>
        {([['inspection', '15-second inspection', 'Adds +2 after 15 seconds and DNF after 17'], ['hideTime', 'Hide time while solving', 'The time shows when you stop']] as const).map(([k, title, sub]) => (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.text, fontSize: 16 }}>{title}</Text>
              <Text style={{ color: C.dim }}>{sub}</Text>
            </View>
            <Switch accessibilityLabel={title} value={settings[k]} onValueChange={(v) => onChange({ ...settings, [k]: v })} trackColor={{ true: C.accent, false: C.line }} thumbColor="#f8fafc" />
          </View>
        ))}
      </View>
      <View style={[s.card, { gap: 12 }]}>
        <Text style={{ color: C.text, fontSize: 16 }}>Theme</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {(Object.keys(THEMES) as ThemeName[]).map((t) => (
            <Button key={t} label={t} on={THEMES[t] === C} onPress={() => onChange({ ...settings, theme: t })} />
          ))}
        </View>
      </View>
      <View style={[s.card, { gap: 12 }]}>
        <Text style={{ color: C.text, fontSize: 16 }}>Backup</Text>
        <Text style={{ color: C.dim }}>Solves and practice times are kept only on this phone. Save a backup before you uninstall the app or change phones.</Text>
        <Button label="Save a backup file" onPress={backup} />
        <Button label="Restore from a file" onPress={restore} />
        {!!message && <Text accessibilityLiveRegion="polite" style={{ color: C.text }}>{message}</Text>}
      </View>
    </ScrollView>
  );
}

const styles = themed((C) => StyleSheet.create({
  notice: { margin: 12, marginBottom: 0, padding: 12, borderRadius: 12, backgroundColor: C.card, borderWidth: 1, borderColor: C.accent },
  empty: { color: C.dim, fontSize: 16, textAlign: 'center', padding: 32 },
  tabs: { flexDirection: 'row', borderTopWidth: 1, borderColor: C.line },
  tab: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: C.card, borderRadius: 16, padding: 16 },
  axis: { color: C.dim, fontSize: 13, paddingVertical: 4 },
  solve: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderBottomWidth: 1, borderColor: C.line },
  solveTime: { flex: 1, color: C.text, fontSize: 18, fontWeight: '600', fontVariant: ['tabular-nums'] },
  backdrop: { flex: 1, backgroundColor: '#000a', justifyContent: 'center', padding: 20 },
  sheet: { flexGrow: 0, backgroundColor: C.bg, borderRadius: 20, borderWidth: 1, borderColor: C.line },
}));
