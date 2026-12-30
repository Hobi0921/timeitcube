import { createContext, useContext, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import type { Case } from './cases';
import { drawCube, playStates } from './cube3d';
import { HOLDS, type Cross, type Step } from './solver';
import { applyScramble, greyed, moveStickers, STICKERS, type Face } from './core';

export const THEMES = {
  Dark: { light: false, bg: '#0f1115', card: '#1a1e26', line: '#2b313d', text: '#f1f5f9', dim: '#9aa5b5', accent: '#4ade80', red: '#f87171', amber: '#fbbf24' },
  Black: { light: false, bg: '#000000', card: '#101114', line: '#2a2d34', text: '#f5f5f5', dim: '#a1a5ad', accent: '#facc15', red: '#f87171', amber: '#fb923c' },
  Light: { light: true, bg: '#f4f6f8', card: '#ffffff', line: '#cfd6df', text: '#14181f', dim: '#566070', accent: '#15703a', red: '#b91c1c', amber: '#a14607' },
  Ocean: { light: false, bg: '#0a1a2b', card: '#12273e', line: '#254464', text: '#ecf5fc', dim: '#9fb7ce', accent: '#38bdf8', red: '#fb7185', amber: '#fbbf24' },
  Grape: { light: false, bg: '#170f2b', card: '#231940', line: '#3f3168', text: '#f4f0fd', dim: '#b8abd8', accent: '#c4a1ff', red: '#fb7185', amber: '#fbbf24' },
  Crimson: { light: false, bg: '#0d0709', card: '#24141a', line: '#4d2a34', text: '#f9eef0', dim: '#c4a5ac', accent: '#ff4460', red: '#ff9a9a', amber: '#fbbf24' },
};
export type ThemeName = keyof typeof THEMES;
export type Colors = (typeof THEMES)[ThemeName];

const Theme = createContext<Colors>(THEMES.Dark);
export const ThemeProvider = Theme.Provider;
export const useTheme = () => useContext(Theme);
/** Styles that depend on the theme, made once per theme. */
export function themed<T>(make: (c: Colors) => T) {
  const made = new Map<Colors, T>();
  return (c: Colors) => {
    if (!made.has(c)) made.set(c, make(c));
    return made.get(c)!;
  };
}

/** Panels let a little of the background picture through. */
export const glass = (C: Colors) => `${C.card}c4`;
/** Keeps words that sit straight on a picture readable. */
export const floating = (C: Colors) => ({ textShadowColor: C.bg, textShadowRadius: 6, textShadowOffset: { width: 0, height: 0 } });

type Scheme = Record<Face, string>;
const WHITE_TOP: Scheme = { U: '#f8fafc', R: '#ef4444', F: '#22c55e', D: '#facc15', L: '#f97316', B: '#3b82f6' };
// The same cube turned over, with green still in front
const YELLOW_TOP: Scheme = { ...WHITE_TOP, U: WHITE_TOP.D, D: WHITE_TOP.U, R: WHITE_TOP.L, L: WHITE_TOP.R };
// Face index (U R F D L B) at each cell of the unfolded cube, 4 wide by 3 high.
const NET = [[-1, 0, -1, -1], [4, 2, 1, 5], [-1, 3, -1, -1]];

export function CubeNet({ scramble, size, yellowTop }: { scramble: string; size: number; yellowTop?: boolean }) {
  const colours = yellowTop ? YELLOW_TOP : WHITE_TOP;
  return <Net colours={applyScramble(scramble).map((s) => colours[s])} size={size} label="Picture of the scrambled cube" />;
}

/** The cube just before a step, with only the pieces that matter in colour. */
export function StepPicture({ step, cross, size }: { step: Step; cross: Cross; size: number }) {
  const colours = step.at.map((s, i) => (step.keep[i] ? WHITE_TOP[HOLDS[cross].faces[Math.floor(s / 9)] as Face] : '#343a45'));
  return <Net colours={colours} size={size} label={`Picture of the cube before ${step.name}`} />;
}

function Net({ colours, size, label }: { colours: string[]; size: number; label: string }) {
  const cell = Math.floor(size / 12);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label}>
      {NET.map((faces, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {faces.map((f, c) => (
            <View key={c} style={{ width: cell * 3 + 2, height: cell * 3 + 2, margin: 1, padding: 1, borderRadius: 3, flexDirection: 'row', flexWrap: 'wrap', backgroundColor: f >= 0 ? '#0b0d10' : undefined }}>
              {f >= 0 && colours.slice(f * 9, f * 9 + 9).map((colour, i) => (
                <View key={i} style={{ width: cell - 2, height: cell - 2, margin: 1, borderRadius: cell / 7, backgroundColor: colour }} />
              ))}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

// Seen from above: sticker index, then column and row in a 5 by 5 grid whose outer ring is the sides.
const TOP: [number, number, number][] = [
  ...Array.from({ length: 9 }, (_, i): [number, number, number] => [i, (i % 3) + 1, Math.floor(i / 3) + 1]),
  ...[0, 1, 2].flatMap((i): [number, number, number][] => [[18 + i, i + 1, 4], [9 + i, 4, 3 - i], [45 + i, 3 - i, 0], [36 + i, 0, i + 1]]),
];

const GREY = '#7d8694';
/** The colour of each sticker in a practice case, by the place it is at. */
export const caseColours = (name: string, at: number[]) => {
  const grey = greyed(name, at);
  return at.map((k, i) => (grey[i] ? GREY : YELLOW_TOP[STICKERS[k].face]));
};

/** Where a cube is looked at from: above, with the front and right sides equally visible. */
export const VIEW = { yaw: 0.72, pitch: 0.5 };
const SOLVED_CUBE = playStates(STICKERS.map((_, i) => i), [])[0]; // sticker i is at place i, so colours can be given by place
export function Cube({ paths, size }: { paths: [string, string][]; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="-2.95 -2.95 5.9 5.9" pointerEvents="none">
      {paths.map(([colour, d], i) => <Path key={i} d={d} fill={colour} />)}
    </Svg>
  );
}

/** The case as it looks when you start its algorithm. F2L is a cube in 3D, and the others are seen from above. */
export function CasePicture({ of, size, step, cross }: { of: Case; size: number; step?: Step; cross?: Cross }) {
  const C = useTheme();
  const at = step?.at ?? moveStickers(of.setup);
  const colours = caseColours(of.name, at);
  const f2l = of.name.includes('F2L');
  const fill = (i: number) => (cross && colours[i] !== GREY ? WHITE_TOP[HOLDS[cross].faces[Math.floor(at[i] / 9)] as Face] : colours[i]);
  if (f2l) return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Picture of ${of.name}`} style={{ alignItems: 'center' }}>
      <Cube paths={drawCube(SOLVED_CUBE, colours, undefined, 0, VIEW.yaw, VIEW.pitch)} size={size} />
      {of.group.endsWith('back left') && ( // that slot is hidden from the front
        <>
          <Cube paths={drawCube(SOLVED_CUBE, colours, undefined, 0, VIEW.yaw + Math.PI, VIEW.pitch)} size={size * 0.75} />
          <Text style={{ color: C.dim, fontSize: 11 }}>from behind</Text>
        </>
      )}
    </View>
  );
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Picture of ${of.name}`}>
      <Svg width={size} height={size} viewBox="0.45 0.45 4.1 4.1">
        {TOP.map(([i, x, y]) => {
          // the sides are thin strips
          const thin = (v: number) => (v === 0 ? [0.55, 0.35] : v === 4 ? [4.1, 0.35] : [v + 0.04, 0.92]);
          const [[left, w], [top, h]] = [thin(x), thin(y)];
          return <Rect key={i} x={left} y={top} width={w} height={h} rx={0.1} fill={fill(i)} stroke="#0006" strokeWidth={0.04} />;
        })}
      </Svg>
    </View>
  );
}

export function Button({ label, onPress, on, color }: { label: string; onPress: () => void; on?: boolean; color?: string }) {
  const C = useTheme();
  const s = styles(C);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={on === undefined ? undefined : { selected: on }}
      onPress={onPress}
      style={({ pressed }) => [s.button, on && s.buttonOn, pressed && { opacity: 0.6 }]}>
      <Text style={[s.buttonText, { color: on ? C.bg : color ?? C.text }]}>{label}</Text>
    </Pressable>
  );
}

const ICONS = {
  timer: 'M12 21a7.5 7.5 0 1 0 0-15a7.5 7.5 0 0 0 0 15M9.5 2.5h5M12 9.5v4.5M18 6.5l1.5-1.5',
  records: 'M4 12a8 8 0 1 0 2.6-5.9L4 8.5M4 4v4.5h4.5M12 8v4.5l3 2',
  stats: 'M3.5 17.5l5.5-6l4 3.5l7.5-9M15.5 6h5v5',
  settings: 'M4 8h9M19 8h1M4 16h1M11 16h9M16 5.5v5M8 13.5v5',
  refresh: 'M19 12a7 7 0 1 1-2-4.9M19.5 3.5v4.5H15',
  keyboard: 'M3 6.5h18v11h-18zM7 10h.01M10.3 10h.01M13.7 10h.01M17 10h.01M8 14h8',
  down: 'M6 9l6 6 6-6',
  up: 'M6 15l6-6 6 6',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  play: 'M7 5l12 7-12 7z',
  pause: 'M8 5v14M16 5v14',
  close: 'M6 6l12 12M18 6L6 18',
};
export function Icon({ name, size = 24, color }: { name: keyof typeof ICONS; size?: number; color?: string }) {
  const C = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={ICONS[name]} fill="none" stroke={color ?? C.text} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function IconButton({ icon, label, onPress, color }: { icon: keyof typeof ICONS; label: string; onPress: () => void; color?: string }) {
  const s = styles(useTheme());
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [s.icon, pressed && { opacity: 0.6 }]}>
      <Icon name={icon} color={color} />
    </Pressable>
  );
}

/** A button that opens a short list to choose from. Shows the current choice. */
export function Menu<T extends string>({ label, value, items, onPick }: {
  label: string; value: T; items: readonly { value: T; title: string; sub: string }[]; onPick: (v: T) => void;
}) {
  const C = useTheme();
  const s = styles(C);
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} hitSlop={8} onPress={() => setOpen(true)} style={({ pressed }) => [s.picker, pressed && { opacity: 0.6 }]}>
        <Text style={{ color: C.accent, fontSize: 15, fontWeight: '800', letterSpacing: 1.2 }}>{value.toUpperCase()}</Text>
        <Icon name="down" size={14} color={C.accent} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={close} supportedOrientations={['portrait', 'landscape']} statusBarTranslucent navigationBarTranslucent>
        <View style={s.menuBack}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close menu" style={StyleSheet.absoluteFill} onPress={close} />
          <ScrollView style={s.menu}>
            {items.map((x) => (
              <Pressable
                key={x.value}
                accessibilityRole="menuitem"
                accessibilityState={{ selected: x.value === value }}
                onPress={() => { close(); onPick(x.value); }}
                style={({ pressed }) => [s.menuItem, pressed && { backgroundColor: C.line }]}>
                <Text style={{ color: x.value === value ? C.accent : C.text, fontSize: 17, fontWeight: '700' }}>{x.title}</Text>
                <Text style={{ color: C.dim }}>{x.sub}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

/** App name on the left, and what you are looking at in the middle. */
export function TopBar({ children }: { children: ReactNode }) {
  const C = useTheme();
  const s = styles(C);
  return (
    <View style={s.bar}>
      <View style={{ flex: 1 }}><Text style={[s.brand, floating(C)]} maxFontSizeMultiplier={1.2} numberOfLines={1}>CUBE TIMER</Text></View>
      {children}
      <View style={{ flex: 1 }} />
    </View>
  );
}

export const BAR = 48;
const NAV = 52;
/** Space that keeps a page clear of the menu: a bar along the bottom, or down the left side when the phone is on its side. */
export function useNavSpace() {
  const { width, height } = useWindowDimensions();
  return width > height ? { paddingLeft: NAV + 20 } : { paddingBottom: NAV + 20 };
}

export function Nav<T extends string>({ value, items, onPick }: { value: T; items: readonly { value: T; icon: keyof typeof ICONS }[]; onPick: (v: T) => void }) {
  const C = useTheme();
  const s = styles(C);
  const { width, height } = useWindowDimensions();
  return (
    <View style={[s.nav, width > height ? { left: 12, bottom: 10, width: NAV } : { bottom: 10, alignSelf: 'center', flexDirection: 'row', height: NAV, paddingHorizontal: 8 }]}>
      {items.map((x) => (
        <Pressable
          key={x.value}
          accessibilityRole="button"
          accessibilityLabel={x.value}
          accessibilityState={{ selected: x.value === value }}
          onPress={() => onPick(x.value)}
          style={({ pressed }) => [s.navItem, pressed && { opacity: 0.6 }]}>
          <Icon name={x.icon} color={x.value === value ? C.accent : C.dim} />
        </Pressable>
      ))}
    </View>
  );
}

/** Small capitals above a group. */
export function Label({ children }: { children: ReactNode }) {
  return <Text style={{ color: useTheme().dim, fontSize: 12, fontWeight: '700', letterSpacing: 1.2 }}>{children}</Text>;
}

const styles = themed((C) => StyleSheet.create({
  button: { minHeight: 44, minWidth: 52, paddingHorizontal: 16, borderRadius: 22, backgroundColor: glass(C), borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  buttonOn: { backgroundColor: C.accent, borderColor: C.accent },
  buttonText: { fontSize: 14, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  icon: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
  bar: { height: BAR, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 },
  brand: { color: C.accent, fontSize: 15, fontWeight: '800', letterSpacing: 1.6 },
  picker: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 16, backgroundColor: glass(C), borderWidth: 1, borderColor: C.line },
  nav: { position: 'absolute', borderRadius: NAV / 2, backgroundColor: glass(C), borderWidth: 1, borderColor: C.line, alignItems: 'center', paddingVertical: 4 },
  navItem: { width: 52, height: 44, alignItems: 'center', justifyContent: 'center' },
  menuBack: { flex: 1, backgroundColor: '#0008', alignItems: 'center', justifyContent: 'center', padding: 24 },
  menu: { flexGrow: 0, width: '100%', maxWidth: 340, borderRadius: 26, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  menuItem: { minHeight: 60, justifyContent: 'center', paddingHorizontal: 22, paddingVertical: 8 },
}));
