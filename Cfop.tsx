import { useMemo, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { holdCube, HOLDS, solveCfop, solveCross, type Cross } from './solver';
import type { Penalty, Solve } from './core';
import type { Settings } from './store';
import { Timer } from './Timer';
import { Button, CasePicture, glass, Label, Menu, StepPicture, themed, useTheme } from './ui';

// Also the case names that these times are saved under.
const PARTS = [
  { value: 'Cross', title: 'Cross', sub: 'Time the cross' },
  { value: 'Pairs', title: 'Pairs', sub: 'Do the cross first, then time the four pairs' },
  { value: 'Cross + pairs', title: 'Cross + pairs', sub: 'Time the first two layers' },
  { value: 'Last layer', title: 'Last layer', sub: 'Do two layers first, then time OLL and PLL' },
] as const;
const COLOURS = (Object.keys(HOLDS) as Cross[]).map((value) => ({ value, title: `${value} cross`, sub: HOLDS[value].sub }));

type Props = {
  header: ReactNode;
  nav: ReactNode;
  solves: Solve[];
  settings: Settings;
  makeScramble: () => string;
  onSettings: (s: Settings) => void;
  onSolve: (ms: number, penalty: Penalty, scramble: string, practiceCase: string) => void;
  onPenalty: (s: Solve, p: Penalty) => void;
  onDelete: (s: Solve) => void;
  onBusy: (busy: boolean) => void;
};

export function Cfop({ solves, settings, makeScramble, onSettings, onSolve, ...rest }: Props) {
  const s = styles(useTheme());
  const { width, height } = useWindowDimensions();
  const [part, setPart] = useState<(typeof PARTS)[number]['value']>('Cross');
  const [scramble, setScramble] = useState(makeScramble);
  const [view, setView] = useState<'hidden' | 'shown' | 'after'>('hidden'); // after: opened by stopping the timer
  const { cross } = settings;
  const timed = useMemo(() => solves.filter((x) => x.case === part), [solves, part]);
  const fewest = useMemo(() => solveCross(holdCube(scramble, cross)).split(' ').filter(Boolean).length, [scramble, cross]);
  const steps = useMemo(() => (view === 'hidden' ? [] : solveCfop(scramble, cross)), [scramble, cross, view === 'hidden']);
  const next = () => { setScramble(makeScramble()); setView('hidden'); };
  const wide = width > height;

  return (
    <Timer
      {...rest}
      solves={timed}
      scramble={scramble}
      settings={part.startsWith('Cross') ? settings : { ...settings, inspection: false }}
      onSolve={(ms, penalty) => { onSolve(ms, penalty, scramble, part); setView('after'); }}
      onNewScramble={next}
      onToggleRecent={() => onSettings({ ...settings, recent: !settings.recent })}
      note={(view === 'hidden' ? `${PARTS.find((p) => p.value === part)!.sub}. Best cross: ${fewest} moves.\n` : '') + HOLDS[cross].sub}
      picture={view !== 'hidden' && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ flexGrow: wide ? 0 : 1, flexShrink: 1 }}>
          {steps.map((step) => (
            <View key={step.name} style={[s.card, wide ? { width: 186, flexDirection: 'column', padding: 8, gap: 6 } : { width: 292, flexDirection: 'row' }]}>
              {step.case ? <CasePicture of={step.case} step={step} cross={cross} size={wide ? 60 : 72} /> : <StepPicture step={step} cross={cross} size={wide ? 72 : 96} />}
              <View style={[s.text, !wide && { flex: 1 }]}>
                <Label>{step.name.toUpperCase()}</Label>
                <Text selectable style={s.moves}>{step.moves}</Text>
                <Text style={s.small}>{step.count} {step.count === 1 ? 'move' : 'moves'}{wide && step === steps[0] && ` · ${HOLDS[cross].sub}`}</Text>
              </View>
            </View>
          ))}
        </ScrollView>
      )}>
      <Menu label="Part to time" value={part} items={PARTS} onPick={setPart} />
      <Menu label="Cross colour" value={cross} items={COLOURS} onPick={(value) => onSettings({ ...settings, cross: value })} />
      {view === 'after' ? <Button label="NEXT" onPress={next} /> : <Button label={view === 'shown' ? 'HIDE' : 'SHOW'} onPress={() => setView(view === 'shown' ? 'hidden' : 'shown')} />}
    </Timer>
  );
}

const styles = themed((C) => StyleSheet.create({
  card: { padding: 10, gap: 10, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: glass(C), borderWidth: 1, borderColor: C.line },
  text: { gap: 2, alignItems: 'center' },
  moves: { color: C.text, fontSize: 14, lineHeight: 18, fontWeight: '700', textAlign: 'center' },
  small: { color: C.dim, fontSize: 12, textAlign: 'center' },
}));
