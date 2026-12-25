import { useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { CASES, type Case } from './cases';
import { best, formatMs, mean, result, type Penalty, type Solve } from './core';
import type { Settings } from './store';
import { Timer } from './Timer';
import { Button, CasePicture, themed, useTheme } from './ui';

export const SETS = ['F2L', 'OLL', 'PLL'] as const;
type SetName = (typeof SETS)[number];
const inSet = (name: string, set: SetName) => name.startsWith(`${set} `);
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

type Props = {
  solves: Solve[];
  settings: Settings;
  onSettings: (s: Settings) => void;
  onSolve: (ms: number, penalty: Penalty, scramble: string, practiceCase: string) => void;
  onPenalty: (s: Solve, p: Penalty) => void;
  onDelete: (id: string) => void;
  onBusy: (busy: boolean) => void;
};

export function Practice(props: Props) {
  const { solves, settings, onSettings } = props;
  const C = useTheme();
  const s = styles(C);
  const [set, setSet] = useState<SetName>('PLL');
  const [training, setTraining] = useState(false);

  const cases = CASES.filter((c) => inSet(c.name, set));
  const chosen = cases.filter((c) => settings.cases.includes(c.name));
  const sections = [...new Set(cases.map((c) => c.group))].map((title) => ({ title, data: cases.filter((c) => c.group === title) }));
  const inThisSet = useMemo(() => solves.filter((x) => inSet(x.case!, set)), [solves, set]);
  const times = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const x of inThisSet) m.set(x.case!, [...(m.get(x.case!) ?? []), result(x)]);
    return m;
  }, [inThisSet]);

  if (training) return <Training {...props} set={set} solves={inThisSet} cases={chosen.length ? chosen : cases} onClose={() => setTraining(false)} />;

  const toggle = (name: string) =>
    onSettings({ ...settings, cases: settings.cases.includes(name) ? settings.cases.filter((x) => x !== name) : [...settings.cases, name] });

  return (
    <View style={{ flex: 1, padding: 16, paddingBottom: 0, gap: 12 }}>
      <View style={s.row}>
        {SETS.map((x) => <Button key={x} label={x} on={x === set} onPress={() => setSet(x)} />)}
      </View>
      <Button label={chosen.length ? `Practise ${chosen.length} chosen` : `Practise all ${cases.length}`} color={C.accent} onPress={() => setTraining(true)} />
      <View style={[s.row, { minHeight: 24 }]}>
        <Text style={{ color: C.dim, flex: 1 }}>{chosen.length ? `${chosen.length} of ${cases.length} chosen` : 'Tap cases to practise only those'}</Text>
        {chosen.length > 0 && (
          <Pressable accessibilityRole="button" hitSlop={14} onPress={() => onSettings({ ...settings, cases: settings.cases.filter((x) => !inSet(x, set)) })}>
            <Text style={{ color: C.accent, fontWeight: '600' }}>Clear</Text>
          </Pressable>
        )}
      </View>
      <SectionList
        key={set}
        sections={sections}
        keyExtractor={(c) => c.name}
        initialNumToRender={8}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => <Text accessibilityRole="header" style={s.group}>{section.title}</Text>}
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
  );
}

function Training({ set, cases, solves, settings, onSolve, onPenalty, onDelete, onBusy, onClose }: Props & { set: SetName; cases: Case[]; onClose: () => void }) {
  const C = useTheme();
  const s = styles(C);
  const draw = (not?: Case) => {
    const c = pick(cases.length > 1 ? cases.filter((x) => x !== not) : cases);
    return { c, scramble: pick(c.scrambles) };
  };
  const [now, setNow] = useState(() => draw());
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const next = () => { setNow(draw(now.c)); setShown(false); };

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => back.remove();
  }, []);

  const last = solves[solves.length - 1];
  const lastCase = last && CASES.find((c) => c.name === last.case);

  return (
    <View style={{ flex: 1 }}>
      {!busy && (
        <View style={[s.row, { paddingHorizontal: 16, paddingTop: 12 }]}>
          <Button label="‹ Cases" onPress={onClose} />
          <Text style={{ color: C.dim, flex: 1 }}>Start with a solved cube, yellow on top and green in front.</Text>
        </View>
      )}
      <Timer
        yellowTop
        solves={solves}
        scramble={now.scramble}
        settings={{ ...settings, inspection: false }}
        onSolve={(ms, penalty) => { onSolve(ms, penalty, now.scramble, now.c.name); next(); }}
        onPenalty={onPenalty}
        onDelete={onDelete}
        onNewScramble={next}
        onBusy={(b) => { setBusy(b); onBusy(b); }}
        note={lastCase && `Last: ${lastCase.name}   ${lastCase.alg}`}
        picture={shown && (
          <View style={[s.row, { paddingHorizontal: 8 }]}>
            <CasePicture of={now.c} size={96} />
            <View style={{ flexShrink: 1, gap: 4 }}>
              <Text style={s.name}>{now.c.name}</Text>
              <Text selectable style={{ color: C.text, fontSize: 17, lineHeight: 24 }}>{now.c.alg}</Text>
              <Text style={{ color: C.dim, fontSize: 13 }}>Turn the top until it matches the picture.</Text>
            </View>
          </View>
        )}>
        <Button label={shown ? 'Hide algorithm' : 'Show algorithm'} onPress={() => setShown(!shown)} />
      </Timer>
    </View>
  );
}

const styles = themed((C) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  group: { color: C.dim, fontSize: 14, fontWeight: '600', paddingTop: 12, paddingBottom: 8 },
  case: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, marginBottom: 8, borderRadius: 14, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  name: { color: C.text, fontSize: 17, fontWeight: '700' },
}));
