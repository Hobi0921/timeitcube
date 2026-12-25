import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import {
  best, currentAverage, formatMs, formatSolve, inspectionPenalty, parseTime, result, type Penalty, type Solve,
} from './core';
import type { Settings } from './store';
import { Button, CubeNet, themed, useTheme } from './ui';

const HOLD_MS = 300;
type Phase = 'idle' | 'inspecting' | 'running';

type Props = {
  solves: Solve[];
  scramble: string | null;
  settings: Settings;
  onSolve: (ms: number, penalty: Penalty) => void;
  onPenalty: (s: Solve, p: Penalty) => void;
  onNewScramble: () => void;
  onBusy: (busy: boolean) => void;
  // Only used for practice
  onDelete?: (id: string) => void;
  yellowTop?: boolean;
  note?: string;
  picture?: ReactNode; // shown instead of the unfolded cube
  children?: ReactNode; // replaces typed times and the averages
};

export function Timer({ solves, scramble, settings, onSolve, onPenalty, onNewScramble, onBusy, onDelete, yellowTop, note, picture, children }: Props) {
  const C = useTheme();
  const s = styles(C);
  const { width, height } = useWindowDimensions();
  const [phase, setPhase] = useState<Phase>('idle');
  const [hold, setHold] = useState<'none' | 'holding' | 'ready'>('none');
  const [now, setNow] = useState(0);
  const [typed, setTyped] = useState<string | null>(null);
  const [typedError, setTypedError] = useState(false);
  const inspectStart = useRef(0);
  const solveStart = useRef(0);
  const penalty = useRef<Penalty>('');
  const ignoreRelease = useRef(false);
  const holdTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const reset = () => {
    clearTimeout(holdTimer.current);
    setHold('none');
    setPhase('idle');
  };

  useEffect(() => {
    onBusy(phase !== 'idle');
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

  const press = () => {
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

  const release = () => {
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
    } else if (hold === 'ready') {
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
  const times = solves.slice(-12).map(result);
  const inspected = now - inspectStart.current;
  const over = inspectionPenalty(inspected);
  const display =
    phase === 'running' ? (settings.hideTime ? 'Solving' : formatMs(Math.max(0, now - solveStart.current)))
    : phase === 'inspecting' ? over || String(Math.ceil((15000 - inspected) / 1000))
    : hold !== 'none' ? '0.00'
    : last ? formatSolve(last) : '0.00';
  const hint =
    phase === 'running' ? 'Tap anywhere to stop'
    : hold === 'ready' ? 'Release to start'
    : hold === 'holding' ? 'Keep holding'
    : settings.inspection && phase === 'idle' ? 'Tap to start inspection'
    : 'Hold, then release to start';
  const color = hold === 'ready' ? C.accent : hold === 'holding' ? C.red : phase === 'inspecting' ? C.amber : C.text;
  const idle = phase === 'idle';

  return (
    <View style={{ flex: 1 }}>
      {idle && (
        <View style={s.top}>
          <Text style={s.scramble} selectable accessibilityLabel={scramble ? `Scramble: ${scramble}` : undefined}>
            {scramble ?? 'Making a scramble…'}
          </Text>
          <View style={s.row}>
            <Button label="New scramble" onPress={onNewScramble} />
            {children ?? <Button label={typed === null ? 'Type a time' : 'Close'} onPress={() => { setTyped(typed === null ? '' : null); setTypedError(false); }} />}
          </View>
          {typed !== null && (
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
          )}
          {typedError && <Text style={{ color: C.red }}>Enter a time like 12.34 or 1:02.34</Text>}
        </View>
      )}

      <View
        testID="pad"
        accessible
        accessibilityRole="button"
        accessibilityLabel={`${display}. ${hint}`}
        style={s.pad}
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={press}
        onResponderRelease={release}
        onResponderTerminate={cancelTouch}>
        <Text style={[s.time, { color, fontSize: Math.min(96, width / 4.6) }]} numberOfLines={1} adjustsFontSizeToFit>{display}</Text>
        <Text style={s.hint}>{hint}</Text>
      </View>

      {phase === 'inspecting' && <View style={s.cancel}><Button label="Cancel" onPress={reset} /></View>}

      {idle && typed === null && (
        <View style={s.bottom}>
          {!!note && <Text selectable style={{ color: C.dim, textAlign: 'center' }}>{note}</Text>}
          {last && (
            <View style={s.row}>
              {(['', '+2', 'DNF'] as const).map((p) => (
                <Button key={p} label={p || 'OK'} on={last.penalty === p} onPress={() => onPenalty(last, p)} />
              ))}
              {onDelete && <Button label="Delete" color={C.red} onPress={() => onDelete(last.id)} />}
            </View>
          )}
          {!children && <View style={s.row}>
            {([['Best', best(times.length ? solves.map(result) : [])], ['Ao5', currentAverage(times, 5)], ['Ao12', currentAverage(times, 12)]] as const).map(([k, v]) => (
              <View key={k} style={{ alignItems: 'center', minWidth: 80 }}>
                <Text style={{ color: C.dim, fontSize: 13 }}>{k}</Text>
                <Text style={s.stat}>{formatMs(v)}</Text>
              </View>
            ))}
          </View>}
          {picture || (scramble && <CubeNet scramble={scramble} yellowTop={yellowTop} size={Math.min(width * 0.6, height * 0.26, 260)} />)}
        </View>
      )}
    </View>
  );
}

const styles = themed((C) => StyleSheet.create({
  top: { padding: 16, gap: 12, alignItems: 'center' },
  bottom: { padding: 12, gap: 12, alignItems: 'center' },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' },
  scramble: { color: C.text, fontSize: 20, lineHeight: 30, textAlign: 'center', fontWeight: '500' },
  pad: { flex: 1, minHeight: 120, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  time: { fontWeight: '700', fontVariant: ['tabular-nums'] },
  hint: { color: C.dim, fontSize: 15 },
  cancel: { alignItems: 'center', padding: 24 },
  stat: { color: C.text, fontSize: 18, fontWeight: '600', fontVariant: ['tabular-nums'] },
  input: { flex: 1, minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, color: C.text, fontSize: 18, paddingHorizontal: 14 },
}));
