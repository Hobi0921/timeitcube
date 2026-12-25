import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Line, Polyline } from 'react-native-svg';
import { Clock } from './Clock';
import { best, currentAverage, formatMs, mean, result, rollingAverages, type Solve } from './core';
import { glass, Label, themed, useTheme } from './ui';

export function Stats({ solves }: { solves: Solve[] }) {
  const C = useTheme();
  const s = styles(C);
  const { width, height } = useWindowDimensions();
  const [w, setW] = useState(0);
  const { times, averages } = useMemo(() => {
    const times = solves.map(result);
    return { times, averages: [5, 12, 50, 100].map((n) => [n, currentAverage(times, n), best(rollingAverages(times, n))] as const) };
  }, [solves]);
  if (!times.length) return <Text style={s.empty}>No solves yet. Finish a solve to see your stats.</Text>;

  const recent = times.slice(-100).filter(Number.isFinite);
  const h = 160;
  const lo = Math.min(...recent);
  const hi = Math.max(...recent);
  const points = recent.map((t, i) => `${(i / (recent.length - 1)) * w},${hi === lo ? h / 2 : h - 6 - ((t - lo) / (hi - lo)) * (h - 12)}`);
  const dnf = times.filter((t) => t === Infinity).length;
  const cards: [string, string, string][] = [
    ['BEST', formatMs(best(times)), 'Fastest solve'],
    ['MEAN', formatMs(mean(times)), `${times.length} solves, ${dnf} DNF`],
    ...averages.map(([n, now, top]): [string, string, string] => [`AO${n}`, formatMs(now), now === null ? `Needs ${n} solves` : `Best ${formatMs(top)}`]),
  ];

  return (
    <ScrollView contentContainerStyle={s.page}>
      <View style={s.grid}>
        {cards.map(([k, v, sub]) => (
          <View key={k} style={[s.card, { width: width > height ? '32%' : '48.5%' }]}>
            <Label>{k}</Label>
            <Clock text={v} height={34} width={120} color={k === 'BEST' ? C.accent : C.text} />
            <Text style={{ color: C.dim, fontSize: 13 }}>{sub}</Text>
          </View>
        ))}
      </View>
      <View style={s.card}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Label>LAST 100 SOLVES</Label>
          <Label>LATEST {formatMs(times[times.length - 1])}</Label>
        </View>
        {recent.length < 2 ? (
          <Text style={{ color: C.text, paddingTop: 10 }}>Finish at least 2 solves to see the graph.</Text>
        ) : (
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={`Graph of recent times, from ${formatMs(lo)} to ${formatMs(hi)}. Lower is faster.`}
            onLayout={(e) => setW(e.nativeEvent.layout.width)}>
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

const styles = themed((C) => StyleSheet.create({
  page: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 12, paddingBottom: 12, gap: 12 },
  empty: { color: C.dim, fontSize: 16, textAlign: 'center', padding: 32 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  card: { padding: 16, gap: 8, borderRadius: 22, backgroundColor: glass(C), borderWidth: 1, borderColor: C.line },
  axis: { color: C.dim, fontSize: 13, paddingVertical: 4 },
}));
