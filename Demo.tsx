import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { Case } from './cases';
import { moveStickers } from './core';
import { drawCube, parseTurn, playStates } from './cube3d';
import { countMoves } from './solver';
import { Button, caseColours, Cube, IconButton, Label, themed, useTheme, VIEW } from './ui';

const MOVE_MS = 650;

/** Plays the algorithm of a case on a cube you can drag around. */
export function Demo({ of, onClose, onPractise }: { of: Case; onClose: () => void; onPractise: () => void }) {
  const C = useTheme();
  const s = styles(C);
  const { width, height } = useWindowDimensions();
  const wide = width > height;
  const size = Math.min(wide ? height - 90 : width - 100, wide ? width * 0.4 : height * 0.45, 340);

  const moves = of.alg.split(' ');
  const { turns, states, colours } = useMemo(() => {
    const at = moveStickers(of.setup);
    const colours: string[] = [];
    caseColours(of.name, at).forEach((c, place) => { colours[at[place]] = c; });
    const turns = of.alg.split(' ').map(parseTurn);
    return { turns, states: playStates(at, turns), colours };
  }, [of]);

  // Counted in moves: 2.5 is halfway through the third one. The cube always runs from `pos` towards `target`.
  const end = moves.length;
  const now = useRef(0);
  const [pos, setPos] = useState(0);
  const [target, setTarget] = useState(0); // waits for you to press play
  useEffect(() => {
    let last: number | undefined;
    const step = (time: number) => {
      const by = (time - (last ?? time)) / MOVE_MS;
      last = time;
      const left = target - now.current;
      now.current = Math.abs(left) <= by ? target : now.current + Math.sign(left) * by;
      setPos(now.current);
      if (now.current !== target) frame = requestAnimationFrame(step);
    };
    let frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  const go = (from: number, to: number) => { now.current = from; setPos(from); setTarget(to); };
  const playing = target === end && pos < end;

  const [view, setView] = useState(VIEW);
  const held = useRef(view);
  const drag = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) => setView({ yaw: held.current.yaw - g.dx / 90, pitch: Math.max(-1.4, Math.min(1.4, held.current.pitch + g.dy / 90)) }),
    onPanResponderRelease: () => setView((v) => (held.current = v)),
  }), []);

  const at = Math.min(Math.floor(pos), end - 1);
  const part = pos - at;
  const eased = part * part * (3 - 2 * part);
  const current = Math.ceil(pos) - 1;

  // Kept between frames, so only the cube is drawn again while it turns.
  const side = useMemo(() => (
    <View style={[s.side, wide && { flex: 1, maxHeight: height - 66 }]}>
      <Text accessibilityRole="header" style={s.name}>{of.name}</Text>
      <Label>{`${countMoves(of.alg)} MOVES · ${of.group.toUpperCase()}`}</Label>
      <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={s.moves}>
        {moves.map((m, i) => (
          <Pressable key={i} accessibilityRole="button" accessibilityLabel={`Move ${i + 1}: ${m}`} onPress={() => go(i, i + 1)} style={[s.move, i === current && { backgroundColor: C.accent }]}>
            <Text style={{ color: i === current ? C.bg : C.text, fontSize: 17, fontWeight: '700' }}>{m}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row' }}>
        <IconButton icon="left" label="One move back" onPress={() => setTarget(Math.max(0, Math.ceil(now.current) - 1))} />
        <IconButton
          icon={playing ? 'pause' : 'play'}
          label={playing ? 'Pause' : 'Play'}
          color={C.accent}
          onPress={() => (playing ? setTarget(Math.ceil(now.current)) : go(now.current === end ? 0 : now.current, end))}
        />
        <IconButton icon="right" label="One move forward" onPress={() => setTarget(Math.min(end, Math.floor(now.current) + 1))} />
        <IconButton icon="refresh" label="See the other side" onPress={() => setView((v) => (held.current = { ...v, yaw: v.yaw + Math.PI }))} />
        <IconButton icon="close" label="Close" onPress={onClose} />
      </View>
      <Text selectable style={{ color: C.text, fontSize: 14, textAlign: 'center' }}><Text style={{ color: C.dim }}>Setup: </Text>{of.setup}</Text>
      <Button label="Practise this case" color={C.accent} onPress={onPractise} />
      {!wide && <Text style={{ color: C.dim, fontSize: 13, textAlign: 'center' }}>Drag the cube to look around it.</Text>}
    </View>
  ), [of, C, wide, height, current, playing]);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']} statusBarTranslucent navigationBarTranslucent>
      <View style={s.back}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close demonstration" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[s.sheet, wide && { flexDirection: 'row', maxWidth: 720 }]}>
          <View {...drag.panHandlers} accessible accessibilityRole="image" accessibilityLabel={`${of.name} on a cube. Drag to look around it`}>
            <Cube paths={drawCube(states[at], colours, turns[at], eased, view.yaw, view.pitch)} size={size} />
          </View>
          {side}
        </View>
      </View>
    </Modal>
  );
}

const styles = themed((C) => StyleSheet.create({
  back: { flex: 1, backgroundColor: '#000a', alignItems: 'center', justifyContent: 'center', padding: 16 },
  sheet: { maxWidth: 420, maxHeight: '100%', alignItems: 'center', gap: 12, padding: 16, borderRadius: 26, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  side: { alignItems: 'center', gap: 8, flexShrink: 1 },
  name: { color: C.text, fontSize: 20, fontWeight: '800' },
  moves: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 2 },
  move: { minWidth: 40, minHeight: 40, paddingHorizontal: 6, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
}));
