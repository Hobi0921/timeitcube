import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, FlatList, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Clock } from './Clock';
import { best, formatMs, formatSolve, result, type Penalty, type Solve } from './core';
import { Button, CubeNet, glass, Label, themed, useTheme } from './ui';

type Actions = { onPenalty: (s: Solve, p: Penalty) => void; onDelete: (s: Solve) => void };

export function Records({ solves, onPenalty, onDelete }: { solves: Solve[] } & Actions) {
  const C = useTheme();
  const s = styles(C);
  const [byTime, setByTime] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const rows = useMemo(() => {
    const r = solves.map((solve, i) => ({ solve, n: i + 1 })).reverse();
    // Infinity - Infinity is NaN, so compare instead of subtracting
    return byTime ? r.sort((a, b) => { const x = result(a.solve), y = result(b.solve); return x < y ? -1 : x > y ? 1 : 0; }) : r;
  }, [solves, byTime]);
  const finished = useMemo(() => solves.map(result).filter(Number.isFinite), [solves]);

  return (
    <View style={s.page}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {([['FASTEST', best(finished)], ['SLOWEST', finished.length ? finished.reduce((a, b) => Math.max(a, b)) : null], ['SOLVES', null]] as const).map(([k, v]) => (
          <View key={k} style={s.extreme}>
            <Label>{k}</Label>
            <Clock text={k === 'SOLVES' ? String(solves.length) : formatMs(v)} height={24} color={C.text} />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Button label="NEWEST" on={!byTime} onPress={() => setByTime(false)} />
        <Button label="FASTEST" on={byTime} onPress={() => setByTime(true)} />
        <Text style={{ color: C.dim, flex: 1, textAlign: 'right' }}>Swipe left to delete</Text>
      </View>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.solve.id}
        contentContainerStyle={{ gap: 8, paddingBottom: 12 }}
        ListEmptyComponent={<Text style={s.empty}>No solves yet. Your times will show up here.</Text>}
        renderItem={({ item: { solve, n } }) => (
          <SwipeRow onDelete={() => onDelete(solve)}>
            <Pressable accessibilityRole="button" onPress={() => setOpenId(solve.id)} style={s.solve}>
              <View style={s.number}><Text style={{ color: C.dim, fontSize: 13, fontWeight: '700' }}>{n}</Text></View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
                  <Text style={[s.time, solve.penalty === 'DNF' && { color: C.red }]}>{formatSolve(solve)}</Text>
                  <Text style={{ color: C.dim, fontSize: 13 }}>{new Date(solve.date).toLocaleDateString()}</Text>
                </View>
                <Text style={{ color: C.dim, fontSize: 13 }} numberOfLines={1}>{solve.scramble}</Text>
              </View>
            </Pressable>
          </SwipeRow>
        )}
      />
      <SolveSheet solve={solves.find((x) => x.id === openId)} onClose={() => setOpenId(null)} {...{ onPenalty, onDelete }} />
    </View>
  );
}

function SwipeRow({ onDelete, children }: { onDelete: () => void; children: ReactNode }) {
  const C = useTheme();
  const s = styles(C);
  const x = useRef(new Animated.Value(0)).current;
  const width = useRef(1);
  const remove = useRef(onDelete);
  remove.current = onDelete;
  const back = () => Animated.spring(x, { toValue: 0, bounciness: 0, useNativeDriver: true }).start();
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dx < -12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) => x.setValue(Math.min(0, g.dx)),
    onPanResponderRelease: (_, g) => {
      if (g.dx > -width.current * 0.3) return back();
      Animated.timing(x, { toValue: -width.current, duration: 150, useNativeDriver: true }).start(() => remove.current());
    },
    onPanResponderTerminate: back,
  })).current;
  return (
    <View style={s.swipe} onLayout={(e) => { width.current = e.nativeEvent.layout.width; }}>
      <Text style={s.swipeText}>Delete</Text>
      <Animated.View style={{ transform: [{ translateX: x }] }} {...pan.panHandlers}>{children}</Animated.View>
    </View>
  );
}

/** Details of one solve. Open while `solve` is set. */
export function SolveSheet({ solve, onClose, onPenalty, onDelete }: { solve?: Solve; onClose: () => void } & Actions) {
  const C = useTheme();
  const s = styles(C);
  const { width, height } = useWindowDimensions();
  return (
    <Modal visible={!!solve} transparent animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']} statusBarTranslucent navigationBarTranslucent>
      {solve && (
        <View style={s.backdrop}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={onClose} />
          <ScrollView style={s.sheet} contentContainerStyle={{ padding: 20, gap: 14, alignItems: 'center' }}>
            {solve.case && <Label>{solve.case}</Label>}
            <Clock text={formatSolve(solve)} height={56} width={240} color={solve.penalty === 'DNF' ? C.red : C.accent} />
            <Text style={{ color: C.dim }}>{new Date(solve.date).toLocaleString()}</Text>
            <Text selectable style={{ color: C.text, fontSize: 17, lineHeight: 26, textAlign: 'center' }}>{solve.scramble}</Text>
            <CubeNet scramble={solve.scramble} yellowTop={/^(A?F2L|OLL|PLL) /.test(solve.case ?? '')} size={Math.min(width * 0.6, height * 0.4, 240)} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
              {(['+2', 'DNF'] as const).map((p) => <Button key={p} label={p} on={solve.penalty === p} onPress={() => onPenalty(solve, solve.penalty === p ? '' : p)} />)}
              <Button label="DELETE" color={C.red} onPress={() => { onDelete(solve); onClose(); }} />
              <Button label="CLOSE" onPress={onClose} />
            </View>
          </ScrollView>
        </View>
      )}
    </Modal>
  );
}

const styles = themed((C) => StyleSheet.create({
  page: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 12, gap: 12 },
  empty: { color: C.dim, fontSize: 16, textAlign: 'center', padding: 32 },
  extreme: { flex: 1, padding: 14, gap: 8, borderRadius: 22, backgroundColor: glass(C), borderWidth: 1, borderColor: C.line },
  swipe: { borderRadius: 22, overflow: 'hidden', justifyContent: 'center', backgroundColor: C.red },
  swipeText: { position: 'absolute', right: 20, color: C.bg, fontSize: 15, fontWeight: '700' },
  solve: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 14, backgroundColor: C.card },
  number: { minWidth: 36, height: 36, paddingHorizontal: 6, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  time: { color: C.text, fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  backdrop: { flex: 1, backgroundColor: '#000a', alignItems: 'center', justifyContent: 'center', padding: 20 },
  sheet: { flexGrow: 0, width: '100%', maxWidth: 460, backgroundColor: C.bg, borderRadius: 26, borderWidth: 1, borderColor: C.line },
}));
