import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, BackHandler, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Clock, ScrambleText } from './Clock';
import {
  best, currentAverage, formatMs, formatSolve, inspectionPenalty, mean, parseTime, result, type Penalty, type Solve,
} from './core';
import type { Settings } from './store';
import { SolveSheet } from './Records';
import { BAR, Button, CubeNet, floating, glass, Icon, IconButton, Label, themed, useNavSpace, useTheme } from './ui';

const HOLD_MS = 300;
type Phase = 'idle' | 'inspecting' | 'running';

type Props = {
  solves: Solve[];
  scramble: string | null;
  settings: Settings;
  header: ReactNode;
  nav: ReactNode;
  onSolve: (ms: number, penalty: Penalty) => void;
  onPenalty: (s: Solve, p: Penalty) => void;
  onDelete: (s: Solve) => void;
  onNewScramble: () => void;
  onBusy: (busy: boolean) => void;
  onToggleRecent: () => void;
  // Only used for practice
  yellowTop?: boolean;
  note?: string;
  picture?: ReactNode; // shown instead of the unfolded cube and the averages
  children?: ReactNode; // replaces typed times
};

export function Timer({ solves, scramble, settings, header, nav, onSolve, onPenalty, onDelete, onNewScramble, onBusy, onToggleRecent, yellowTop, note, picture, children }: Props) {
  const C = useTheme();
  const s = styles(C);
  const { width, height } = useWindowDimensions();
  const wide = width > height;
  const insets = useSafeAreaInsets();
  const navSpace = useNavSpace();
  const [openId, setOpenId] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [hold, setHold] = useState<'none' | 'holding' | 'ready'>('none');
  const [now, setNow] = useState(0);
  const [typed, setTyped] = useState<string | null>(null);
  const [typedError, setTypedError] = useState(false);
  const inspectStart = useRef(0);
  const solveStart = useRef(0);
  const penalty = useRef<Penalty>('');
  const ignoreRelease = useRef(false);
  const pressedAt = useRef(0);
  const holdTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const reset = () => {
    clearTimeout(holdTimer.current);
    setHold('none');
    setPhase('idle');
  };

  // Everything but the clock hides while you hold and solve, then fades back in. Its buttons wait for the
  // fade, so a second tap right after stopping cannot hit Delete.
  const resting = phase === 'idle' && hold === 'none';
  const [touchable, setTouchable] = useState(true);
  const fade = useRef(new Animated.Value(1)).current;
  const fill = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    onBusy(!resting);
    if (!resting) {
      fade.setValue(0);
      setTouchable(false);
      return;
    }
    const a = Animated.timing(fade, { toValue: 1, duration: 200, useNativeDriver: true });
    a.start(({ finished }) => { if (finished) setTouchable(true); });
    return () => a.stop();
  }, [resting]);
  const filling = settings.fill && hold !== 'none';
  useEffect(() => {
    Animated.timing(fill, { toValue: filling ? 1 : 0, duration: filling ? 900 : 200, useNativeDriver: true }).start();
  }, [filling]);

  useEffect(() => {
    if (phase === 'idle') return;
    // Failing to keep the screen on must not break the timer.
    activateKeepAwakeAsync('solve').catch(() => {});
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      reset();
      return true;
    });
    let frame = requestAnimationFrame(function tick() {
      setNow(performance.now());
      frame = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(frame);
      back.remove();
      deactivateKeepAwake('solve').catch(() => {});
    };
  }, [phase]);
  useEffect(() => () => clearTimeout(holdTimer.current), []);

  const press = (e: GestureResponderEvent) => {
    pressedAt.current = scramble ? e.nativeEvent.timestamp : Infinity;
    const t = performance.now();
    if (phase === 'running') {
      ignoreRelease.current = true;
      reset();
      onSolve(Math.max(10, Math.floor((t - solveStart.current) / 10) * 10), penalty.current);
      return;
    }
    if (!scramble) return;
    if (settings.inspection && phase === 'idle') return; // inspection starts on release
    setHold('holding');
    holdTimer.current = setTimeout(() => setHold('ready'), HOLD_MS);
  };

  const release = (e: GestureResponderEvent) => {
    const t = performance.now();
    clearTimeout(holdTimer.current);
    if (ignoreRelease.current) {
      ignoreRelease.current = false;
      return;
    }
    if (!scramble) return;
    if (settings.inspection && phase === 'idle') {
      inspectStart.current = t;
      setNow(t);
      setPhase('inspecting');
      // Ask the touches themselves how long the hold was: on a busy phone both can arrive late, before the colour changes.
    } else if (e.nativeEvent.timestamp - pressedAt.current >= HOLD_MS) {
      penalty.current = phase === 'inspecting' ? inspectionPenalty(t - inspectStart.current) : '';
      solveStart.current = t;
      setNow(t);
      setPhase('running');
    }
    setHold('none');
  };

  // The system took the touch away (a call, a gesture): do not start anything.
  const cancelTouch = () => {
    clearTimeout(holdTimer.current);
    ignoreRelease.current = false;
    setHold('none');
  };

  const submitTyped = () => {
    const ms = parseTime(typed ?? '');
    if (ms === null) return setTypedError(true);
    onSolve(ms, '');
    setTyped(null);
  };

  const last = solves[solves.length - 1];
  const idle = phase === 'idle';
  const inspected = now - inspectStart.current;
  const over = inspectionPenalty(inspected);
  const display =
    phase === 'running' ? (settings.hideTime ? 'SOLVING' : formatMs(Math.max(0, now - solveStart.current)))
    : phase === 'inspecting' ? over || String(Math.ceil((15000 - inspected) / 1000))
    : hold !== 'none' ? '0.00'
    : last ? formatSolve(last) : '0.00';
  const hint =
    phase === 'running' ? 'TAP ANYWHERE TO STOP'
    : hold === 'ready' ? 'RELEASE TO START'
    : hold === 'holding' ? 'KEEP HOLDING'
    : settings.inspection && idle ? 'TAP TO START INSPECTION'
    : 'HOLD TO START';
  // Without the filling colour, the digits show when you can let go.
  const signal =
    !settings.fill && hold !== 'none' ? (hold === 'ready' ? C.accent : C.red)
    : phase === 'inspecting' && over ? C.red
    : idle && hold === 'none' && last?.penalty === 'DNF' ? C.red : undefined;

  const showRecent = settings.recent && !!last;
  const net = Math.min(Math.max(Math.min(width, height) * 0.3, 96), 190);
  const side = wide ? (picture ? 206 : net + 28) + (showRecent ? RECENT + 10 : 0) : 0; // the corner beside the clock
  const clockWidth = width - 2 * Math.max(side, 20);
  const tight = wide && height < 520;
  const togglePenalty = (p: Penalty) => onPenalty(last, last.penalty === p ? '' : p);
  const scrambleSize = wide ? Math.min(22, (width * 0.9) / ((scramble?.length ?? 60) * 0.78)) : Math.min(width / 21, 24);

  // The touch pad keeps its place in this tree in every phase and orientation, so turning the phone never restarts a solve.
  return (
    <View style={{ flex: 1 }}>
      <View
        testID="pad"
        accessible
        accessibilityRole="button"
        accessibilityLabel={`${display}. ${hint}`}
        style={[s.pad, tight && { top: 26 }]}
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={press}
        onResponderRelease={release}
        onResponderTerminate={cancelTouch}>
        <Clock text={display} ink={settings.ink} color={signal} width={clockWidth} height={wide ? Math.min(height * 0.27, 260) : Math.min(height * 0.17, 200)} />
        {/* Always takes its space, so the clock does not move */}
        <Text style={[s.hint, floating(C)]}>{hold !== 'none' || (idle && !last) ? hint : ' '}</Text>
      </View>

      {idle && (
        <Animated.View
          style={[StyleSheet.absoluteFill, { opacity: fade, pointerEvents: touchable ? 'box-none' : 'none' }]}
          importantForAccessibility={resting ? 'auto' : 'no-hide-descendants'}>
          <View style={s.top}>
            {scramble ? (
              <ScrambleText scramble={scramble} ink={settings.ink} style={{ ...s.scramble, fontSize: scrambleSize, lineHeight: scrambleSize * 1.45 }} />
            ) : <Text style={[s.scramble, { color: C.dim, fontSize: 15 }]}>Making a scramble…</Text>}
            <View style={{ flexDirection: tight ? 'row' : 'column', alignItems: 'center', columnGap: 8, pointerEvents: 'box-none' }}>
              <View style={[s.row, { flexWrap: 'wrap', justifyContent: 'center' }]}>
                <IconButton icon="refresh" label="New scramble" color={C.accent} onPress={onNewScramble} />
                {children ?? <IconButton icon="keyboard" label={typed === null ? 'Type a time' : 'Close typing'} color={C.accent} onPress={() => { setTyped(typed === null ? '' : null); setTypedError(false); }} />}
              </View>
              {typed !== null && !children ? (
                <View style={s.row}>
                  <TextInput
                    autoFocus
                    value={typed}
                    onChangeText={(t) => { setTyped(t); setTypedError(false); }}
                    onSubmitEditing={submitTyped}
                    keyboardType="numbers-and-punctuation"
                    placeholder="12.34 or 1:02.34"
                    placeholderTextColor={C.dim}
                    accessibilityLabel="Solve time"
                    style={s.input}
                  />
                  <Button label="Save" onPress={submitTyped} />
                </View>
              ) : last && (
                <View style={s.row}>
                  {(['+2', 'DNF'] as const).map((p) => <Button key={p} label={p} on={last.penalty === p} onPress={() => togglePenalty(p)} />)}
                  <Button label="DELETE" color={C.red} onPress={() => onDelete(last)} />
                </View>
              )}
            </View>
            {typedError && <Text accessibilityLiveRegion="polite" style={[{ color: C.red, fontWeight: '700' }, floating(C)]}>Enter a time like 12.34 or 1:02.34</Text>}
          </View>

          {typed === null && (
            <View style={wide ? s.cornerWide : [s.cornerTall, { bottom: navSpace.paddingBottom }]}>
              {!wide && last && <Recent {...{ solves, wide, onToggleRecent }} open={showRecent} onOpen={setOpenId} />}
              {!wide && !!note && <Text style={[s.note, floating(C)]}>{note}</Text>}
              <View style={[s.corner, wide ? { flexDirection: 'column', alignItems: 'flex-start', maxWidth: Math.max(net + 16, 190) } : { flexDirection: 'row-reverse' }]}>
                {picture || (scramble && (
                  <>
                    <CubeNet scramble={scramble} yellowTop={yellowTop} size={net} />
                    {yellowTop ? <Text style={[s.note, floating(C), { flexShrink: 1, textAlign: 'left' }]}>Start with a solved cube, yellow on top and green in front.</Text> : <Averages solves={solves} />}
                  </>
                ))}
              </View>
              {wide && last && <Recent {...{ solves, wide, onToggleRecent }} open={showRecent} onOpen={setOpenId} />}
            </View>
          )}
          {wide && !!note && !picture && typed === null && <Text style={[s.note, s.noteWide, floating(C)]}>{note}</Text>}
          {nav}
        </Animated.View>
      )}

      {phase === 'inspecting' && <Text accessibilityRole="header" style={[s.inspecting, floating(C)]}>INSPECTING</Text>}
      {phase === 'inspecting' && hold === 'none' && <View style={s.cancel}><Button label="CANCEL" onPress={reset} /></View>}
      {(resting || phase === 'running') && <View style={{ pointerEvents: resting && touchable ? 'box-none' : 'none' }}>{header}</View>}
      <Animated.View
        testID="fill"
        style={{ position: 'absolute', pointerEvents: 'none', backgroundColor: C.accent, opacity: fill, top: -insets.top, bottom: -insets.bottom, left: -insets.left, right: -insets.right }}
      />
      <SolveSheet solve={solves.find((x) => x.id === openId)} onClose={() => setOpenId(null)} {...{ onPenalty, onDelete }} />
    </View>
  );
}

function Averages({ solves }: { solves: Solve[] }) {
  const C = useTheme();
  const s = styles(C);
  const times = useMemo(() => solves.map(result), [solves]);
  const lines = [['SOLVES', String(times.length)], ['MEAN', formatMs(mean(times))], ['BEST', formatMs(best(times))], ['AO5', formatMs(currentAverage(times.slice(-5), 5))], ['AO12', formatMs(currentAverage(times.slice(-12), 12))]];
  return (
    <View>
      {lines.map(([k, v]) => <Text key={k} maxFontSizeMultiplier={1.2} style={[s.stat, floating(C)]}><Text style={{ color: C.dim }}>{k}: </Text>{v}</Text>)}
    </View>
  );
}

/** The last 12 solves behind a small arrow: a column at the right edge, or a strip in portrait. */
function Recent({ solves, wide, open, onToggleRecent, onOpen }: { solves: Solve[]; wide: boolean; open: boolean; onToggleRecent: () => void; onOpen: (id: string) => void }) {
  const C = useTheme();
  const s = styles(C);
  const arrow = (
    <Pressable accessibilityRole="button" accessibilityLabel={open ? 'Hide recent solves' : 'Show recent solves'} onPress={onToggleRecent} hitSlop={6} style={s.arrow}>
      <Icon name={open ? 'right' : 'left'} size={20} />
    </Pressable>
  );
  if (!open) return <View style={wide ? s.arrowWide : { alignItems: 'flex-end', pointerEvents: 'box-none' }}>{arrow}</View>;
  return (
    <View style={wide ? s.recentWide : s.recentTall}>
      {wide && <View style={s.recentTop}><Label>RECENT</Label>{arrow}</View>}
      <ScrollView horizontal={!wide} showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false}>
        {solves.slice(-12).reverse().map((x) => (
          <Pressable key={x.id} accessibilityRole="button" onPress={() => onOpen(x.id)} style={({ pressed }) => [s.time, pressed && { opacity: 0.6 }]}>
            <Text style={[s.stat, { fontSize: 14 }, x.penalty === 'DNF' && { color: C.red }]}>{formatSolve(x)}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {!wide && arrow}
    </View>
  );
}

const RECENT = 92;
const styles = themed((C) => StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  pad: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  hint: { color: C.text, fontSize: 12, fontWeight: '800', letterSpacing: 1.6, height: 20, marginTop: 14, marginBottom: -34 },
  top: { marginTop: BAR, alignItems: 'center', paddingHorizontal: 16, rowGap: 2, pointerEvents: 'box-none' },
  scramble: { fontWeight: '700', letterSpacing: 0.8, textAlign: 'center', ...floating(C) },
  corner: { justifyContent: 'space-between', alignItems: 'flex-end', gap: 10, pointerEvents: 'box-none' },
  cornerTall: { position: 'absolute', left: 16, right: 16, gap: 10, pointerEvents: 'box-none' },
  cornerWide: { position: 'absolute', right: 12, bottom: 10, top: BAR, flexDirection: 'row', alignItems: 'flex-end', gap: 10, pointerEvents: 'box-none' },
  stat: { color: C.text, fontSize: 12, lineHeight: 17, fontWeight: '700', letterSpacing: 0.4, fontVariant: ['tabular-nums'] },
  note: { color: C.text, fontSize: 13, lineHeight: 18, textAlign: 'center' },
  noteWide: { position: 'absolute', bottom: 12, left: '25%', right: '30%' },
  inspecting: { position: 'absolute', top: 14, alignSelf: 'center', color: C.accent, fontSize: 24, fontWeight: '800', letterSpacing: 2 },
  cancel: { position: 'absolute', bottom: 20, alignSelf: 'center' },
  arrow: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  arrowWide: { position: 'absolute', right: -12, top: 20 },
  recentTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 10 },
  recentWide: { width: RECENT, maxHeight: '100%', borderRadius: 22, overflow: 'hidden', backgroundColor: glass(C), borderWidth: 1, borderColor: C.line },
  recentTall: { flexDirection: 'row', alignItems: 'center', paddingLeft: 8, borderRadius: 24, overflow: 'hidden', backgroundColor: glass(C), borderWidth: 1, borderColor: C.line },
  time: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  input: { width: 170, minHeight: 44, borderRadius: 22, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, color: C.text, fontSize: 16, paddingHorizontal: 16 },
}));
