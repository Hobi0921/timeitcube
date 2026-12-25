import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, SectionList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { CASES, type Case } from './cases';
import { best, formatMs, mean, result, type Penalty, type Solve } from './core';
import type { Settings } from './store';
import { Timer } from './Timer';
import { Button, CasePicture, glass, Label, themed, useNavSpace, useTheme } from './ui';

export const SETS = ['F2L', 'OLL', 'PLL'] as const;
export type SetName = (typeof SETS)[number];
const inSet = (name: string, set: SetName) => name.startsWith(`${set} `);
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
  useEffect(() => {
    if (training) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { setTraining(true); return true; });
    return () => back.remove();
  }, [training]);

  const cases = CASES.filter((c) => inSet(c.name, set));
  const chosen = cases.filter((c) => settings.cases.includes(c.name));
  const sections = [...new Set(cases.map((c) => c.group))].map((title) => ({ title, data: cases.filter((c) => c.group === title) }));
  const inThisSet = useMemo(() => solves.filter((x) => inSet(x.case!, set)), [solves, set]);
  const times = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const x of inThisSet) m.set(x.case!, [...(m.get(x.case!) ?? []), result(x)]);
    return m;
  }, [inThisSet]);

  if (training) return <Training {...props} solves={inThisSet} cases={chosen.length ? chosen : cases} onClose={() => setTraining(false)} />;

  const toggle = (name: string) =>
    onSettings({ ...settings, cases: settings.cases.includes(name) ? settings.cases.filter((x) => x !== name) : [...settings.cases, name] });

  return (
    <View style={{ flex: 1 }}>
      {header}
      <View style={[{ flex: 1 }, navSpace]}>
      <View style={s.list}>
      <Button label={chosen.length ? `PRACTISE ${chosen.length} CHOSEN` : `PRACTISE ALL ${cases.length}`} color={C.accent} onPress={() => setTraining(true)} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 24 }}>
        <Text style={{ color: C.text, flex: 1 }}>{chosen.length ? `${chosen.length} of ${cases.length} chosen` : 'Tap cases to practise only those'}</Text>
        {chosen.length > 0 && (
          <Pressable accessibilityRole="button" hitSlop={14} onPress={() => onSettings({ ...settings, cases: settings.cases.filter((x) => !inSet(x, set)) })}>
            <Text style={{ color: C.accent, fontWeight: '600' }}>Clear</Text>
          </Pressable>
        )}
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
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggle(c.name)} style={[s.case, on && { borderColor: C.accent }]}>
              <CasePicture of={c} size={72} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.name}>{c.name}{on ? '  ✓' : ''}</Text>
                <Text style={{ color: C.text, fontSize: 15 }}>{c.alg}</Text>
                <Text style={{ color: C.dim, fontSize: 13 }}>
                  {t.length ? `${t.length} timed · best ${formatMs(best(t))} · mean ${formatMs(mean(t))}` : 'Not timed yet'}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
      </View>
      </View>
      {nav}
    </View>
  );
}

function Training({ header, nav, cases, solves, settings, onSettings, onSolve, onPenalty, onDelete, onBusy, onClose }: Props & { cases: Case[]; onClose: () => void }) {
  const C = useTheme();
  const s = styles(C);
  const draw = (not?: Case) => {
    const c = pick(cases.length > 1 ? cases.filter((x) => x !== not) : cases);
    return { c, scramble: pick(c.scrambles) };
  };
  const [now, setNow] = useState(() => draw());
  const { height } = useWindowDimensions();
  const [shown, setShown] = useState(false);
  const next = () => { setNow(draw(now.c)); setShown(false); };

  const last = solves[solves.length - 1];
  const lastCase = last && CASES.find((c) => c.name === last.case);

  return (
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
        note={lastCase && `Last: ${lastCase.name}   ${lastCase.alg}`}
        picture={shown && (
          <View style={s.row}>
            <CasePicture of={now.c} size={height < 520 ? 60 : 84} />
            <View style={s.answer}>
              <Text style={s.name}>{now.c.name}</Text>
              <Text selectable style={{ color: C.text, fontSize: 15, lineHeight: 21 }}>{now.c.alg}</Text>
              <Text style={{ color: C.dim, fontSize: 13 }}>Turn the top until it matches the picture.</Text>
            </View>
          </View>
        )}>
        <Button label="CASES" onPress={onClose} />
        <Button label={shown ? 'HIDE' : 'SHOW'} onPress={() => setShown(!shown)} />
      </Timer>
  );
}

const styles = themed((C) => StyleSheet.create({
  list: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 12, gap: 12 },
  row: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 10 },
  answer: { flex: 1, minWidth: 180, gap: 4, padding: 12, borderRadius: 20, backgroundColor: glass(C) },
  group: { paddingLeft: 6, paddingTop: 12, paddingBottom: 8 },
  case: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, marginBottom: 8, borderRadius: 22, backgroundColor: glass(C), borderWidth: 1, borderColor: C.line },
  name: { color: C.text, fontSize: 17, fontWeight: '700' },
}));
