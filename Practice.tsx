import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, SectionList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { CASES, type Case } from './cases';
import { best, formatMs, mean, result, type Penalty, type Solve } from './core';
import { Demo } from './Demo';
import { countMoves } from './solver';
import type { Settings } from './store';
import { Timer } from './Timer';
import { Button, CasePicture, glass, IconButton, Label, Menu, themed, useNavSpace, useTheme } from './ui';

export const SETS = ['F2L', 'AF2L', 'OLL', 'PLL'] as const;
export type SetName = (typeof SETS)[number];
const inSet = (name: string, set: SetName) => name.startsWith(`${set} `);
const STUCK = [
  { value: 'All cases', title: 'All cases', sub: 'Any piece stuck in another slot' },
  { value: 'Corner', title: 'Corner stuck', sub: 'The edge is on top' },
  { value: 'Edge', title: 'Edge stuck', sub: 'The corner is on top' },
  { value: 'Both', title: 'Both stuck', sub: 'Corner and edge in the same wrong slot' },
] as const;
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

type Props = {
  set: SetName;
  header: ReactNode;
  nav: ReactNode;
  solves: Solve[];
  settings: Settings;
  onSettings: (s: Settings) => void;
  onSolve: (ms: number, penalty: Penalty, scramble: string, practiceCase: string) => void;
  onPenalty: (s: Solve, p: Penalty) => void;
  onDelete: (s: Solve) => void;
  onBusy: (busy: boolean) => void;
};

export function Practice(props: Props) {
  const { set, header, nav, solves, settings, onSettings } = props;
  const C = useTheme();
  const s = styles(C);
  const navSpace = useNavSpace();
  const [training, setTraining] = useState(true);
  const [demo, setDemo] = useState<Case | null>(null);
  const [repeat, setRepeat] = useState<Case | null>(null); // one case over and over, from its setup moves
  const train = (c: Case | null) => { setRepeat(c); setDemo(null); setTraining(true); };
  useEffect(() => {
    if (training && !repeat) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { setTraining(!training); setRepeat(null); return true; });
    return () => back.remove();
  }, [training, repeat]);

  const f2l = set.endsWith('F2L');
  const { width, height } = useWindowDimensions();
  const wide = width > height;
  const cases = CASES.filter((c) => inSet(c.name, set)
    && (!f2l || !settings.short || countMoves(c.alg) <= 8)
    && (set !== 'AF2L' || settings.stuck === 'All cases' || c.group.startsWith(settings.stuck)));
  const chosen = cases.filter((c) => settings.cases.includes(c.name));
  const sections = [...new Set(cases.map((c) => c.group))].map((title) => ({ title, data: cases.filter((c) => c.group === title) }));
  const inThisSet = useMemo(() => solves.filter((x) => inSet(x.case!, set)), [solves, set]);
  const times = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const x of inThisSet) m.set(x.case!, [...(m.get(x.case!) ?? []), result(x)]);
    return m;
  }, [inThisSet]);

  if (training) return <Training key={repeat?.name} {...props} solves={inThisSet} cases={repeat ? [repeat] : chosen.length ? chosen : cases} repeat={!!repeat} onRepeat={train} onClose={() => { setTraining(false); setRepeat(null); }} />;

  const toggle = (name: string) =>
    onSettings({ ...settings, cases: settings.cases.includes(name) ? settings.cases.filter((x) => x !== name) : [...settings.cases, name] });

  return (
    <View style={{ flex: 1 }}>
      {header}
      <View style={[{ flex: 1 }, navSpace]}>
      <View style={s.list}>
      <View style={wide ? { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 } : { gap: 12 }}>
      <Button label={chosen.length ? `PRACTISE ${chosen.length} CHOSEN` : `PRACTISE ALL ${cases.length}`} color={C.accent} onPress={() => train(null)} />
      {f2l && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          <Button label="8 moves or less" on={settings.short} onPress={() => onSettings({ ...settings, short: !settings.short })} />
          {set === 'AF2L' && <Menu label="Stuck piece" value={settings.stuck} items={STUCK} onPick={(stuck) => onSettings({ ...settings, stuck })} />}
        </View>
      )}
      <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 24 }, wide && { flex: 1, minWidth: 130 }]}>
        <Text style={{ color: C.text, flex: 1 }}>{chosen.length ? `${chosen.length} of ${cases.length} chosen` : 'Tap cases to practise only those'}</Text>
        {chosen.length > 0 && (
          <Pressable accessibilityRole="button" hitSlop={14} onPress={() => onSettings({ ...settings, cases: settings.cases.filter((x) => !inSet(x, set)) })}>
            <Text style={{ color: C.accent, fontWeight: '600' }}>Clear</Text>
          </Pressable>
        )}
      </View>
      </View>
      <SectionList
        sections={sections}
        keyExtractor={(c) => c.name}
        initialNumToRender={8}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => <View accessibilityRole="header" style={s.group}><Label>{section.title.toUpperCase()}</Label></View>}
        renderItem={({ item: c }) => {
          const t = times.get(c.name) ?? [];
          const on = settings.cases.includes(c.name);
          return (
            <View style={[s.case, on && { borderColor: C.accent }]}>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggle(c.name)} style={s.pick}>
              <CasePicture of={c} size={f2l ? 92 : 72} />
              <View style={{ flex: 1, gap: 3 }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                  <Text style={s.name}>{c.name}{on ? '  ✓' : ''}</Text>
                  <Text style={s.count}>{countMoves(c.alg)} moves</Text>
                </View>
                <Text style={{ color: C.text, fontSize: 16, lineHeight: 22, fontWeight: '600' }}>{c.alg}</Text>
                <Text style={{ color: C.dim, fontSize: 13, lineHeight: 18 }}>Setup: {c.setup}</Text>
                <Text style={{ color: C.dim, fontSize: 13 }}>
                  {t.length ? `${t.length} timed · best ${formatMs(best(t))} · mean ${formatMs(mean(t))}` : 'Not timed yet'}
                </Text>
              </View>
            </Pressable>
            <IconButton icon="play" label={`Show how to do ${c.name}`} color={C.accent} onPress={() => setDemo(c)} />
            </View>
          );
        }}
      />
      </View>
      </View>
      {nav}
      {demo && <Demo of={demo} onClose={() => setDemo(null)} onPractise={() => train(demo)} />}
    </View>
  );
}

function Training({ header, nav, cases, solves, settings, onSettings, onSolve, onPenalty, onDelete, onBusy, repeat, onRepeat, onClose }: Props & { cases: Case[]; repeat: boolean; onRepeat: (c: Case) => void; onClose: () => void }) {
  const C = useTheme();
  const s = styles(C);
  const draw = (not?: Case) => {
    const c = pick(cases.length > 1 ? cases.filter((x) => x !== not) : cases);
    return { c, scramble: repeat ? c.setup : pick(c.scrambles) };
  };
  const [now, setNow] = useState(() => draw());
  const { height } = useWindowDimensions();
  const [shown, setShown] = useState(false);
  const [demo, setDemo] = useState(false);
  const next = () => { setNow(draw(now.c)); setShown(repeat && shown); };

  const last = solves[solves.length - 1];
  const lastCase = last && CASES.find((c) => c.name === last.case);

  return (
    <>
      <Timer
        yellowTop
        solves={solves}
        scramble={now.scramble}
        settings={{ ...settings, inspection: false }}
        onSolve={(ms, penalty) => { onSolve(ms, penalty, now.scramble, now.c.name); next(); }}
        onPenalty={onPenalty}
        onDelete={onDelete}
        onNewScramble={next}
        onBusy={onBusy}
        onToggleRecent={() => onSettings({ ...settings, recent: !settings.recent })}
        header={header}
        nav={nav}
        note={repeat ? `Repeating ${now.c.name}. Do these setup moves, then solve it.` : lastCase && `Last: ${lastCase.name}   ${lastCase.alg}`}
        picture={shown && (
          <View style={s.row}>
            <CasePicture of={now.c} size={(height < 520 ? 60 : 84) * (now.c.name.includes('F2L') ? 1.25 : 1)} />
            <View style={s.answer}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                <Text style={s.name}>{now.c.name}</Text>
                <Text style={s.count}>{countMoves(now.c.alg)} moves</Text>
              </View>
              <Text selectable style={{ color: C.text, fontSize: 15, lineHeight: 21 }}>{now.c.alg}</Text>
              {!repeat && <Text style={{ color: C.dim, fontSize: 13 }}>Turn the top until it matches the picture.</Text>}
            </View>
          </View>
        )}>
        <Button label="CASES" onPress={onClose} />
        <Button label={shown ? 'HIDE' : 'SHOW'} onPress={() => setShown(!shown)} />
        {shown && <Button label="DEMO" color={C.accent} onPress={() => setDemo(true)} />}
      </Timer>
      {demo && <Demo of={now.c} onClose={() => setDemo(false)} onPractise={() => { setDemo(false); onRepeat(now.c); }} />}
    </>
  );
}

const styles = themed((C) => StyleSheet.create({
  list: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 12, gap: 12 },
  row: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 10 },
  answer: { flex: 1, minWidth: 180, gap: 4, padding: 12, borderRadius: 20, backgroundColor: glass(C) },
  group: { paddingLeft: 6, paddingTop: 12, paddingBottom: 8 },
  pick: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12 },
  case: { flexDirection: 'row', alignItems: 'center', marginBottom: 8, borderRadius: 22, backgroundColor: glass(C), borderWidth: 1, borderColor: C.line },
  name: { color: C.text, fontSize: 17, fontWeight: '700' },
  count: { color: C.accent, fontSize: 12, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
}));
