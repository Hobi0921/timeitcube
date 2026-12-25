import { createContext, useContext } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Polygon, Rect } from 'react-native-svg';
import type { Case } from './cases';
import { applyScramble, lastLayer, STICKERS, type Face } from './core';

export const THEMES = {
  Dark: { light: false, bg: '#0f1115', card: '#1a1e26', line: '#2b313d', text: '#f1f5f9', dim: '#9aa5b5', accent: '#4ade80', red: '#f87171', amber: '#fbbf24' },
  Black: { light: false, bg: '#000000', card: '#101114', line: '#2a2d34', text: '#f5f5f5', dim: '#a1a5ad', accent: '#facc15', red: '#f87171', amber: '#fb923c' },
  Light: { light: true, bg: '#f4f6f8', card: '#ffffff', line: '#cfd6df', text: '#14181f', dim: '#566070', accent: '#15703a', red: '#b91c1c', amber: '#a14607' },
  Ocean: { light: false, bg: '#0a1a2b', card: '#12273e', line: '#254464', text: '#ecf5fc', dim: '#9fb7ce', accent: '#38bdf8', red: '#fb7185', amber: '#fbbf24' },
  Grape: { light: false, bg: '#170f2b', card: '#231940', line: '#3f3168', text: '#f4f0fd', dim: '#b8abd8', accent: '#c4a1ff', red: '#fb7185', amber: '#fbbf24' },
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

type Scheme = Record<Face, string>;
const WHITE_TOP: Scheme = { U: '#f8fafc', R: '#ef4444', F: '#22c55e', D: '#facc15', L: '#f97316', B: '#3b82f6' };
// The same cube turned over, with green still in front
const YELLOW_TOP: Scheme = { ...WHITE_TOP, U: WHITE_TOP.D, D: WHITE_TOP.U, R: WHITE_TOP.L, L: WHITE_TOP.R };
// Face index (U R F D L B) at each cell of the unfolded cube, 4 wide by 3 high.
const NET = [[-1, 0, -1, -1], [4, 2, 1, 5], [-1, 3, -1, -1]];

export function CubeNet({ scramble, size, yellowTop }: { scramble: string; size: number; yellowTop?: boolean }) {
  const colours = yellowTop ? YELLOW_TOP : WHITE_TOP;
  const stickers = applyScramble(scramble);
  const cell = Math.floor(size / 12);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Picture of the scrambled cube">
      {NET.map((faces, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {faces.map((f, c) => (
            <View key={c} style={{ width: cell * 3, height: cell * 3, margin: 2, flexDirection: 'row', flexWrap: 'wrap' }}>
              {f >= 0 && stickers.slice(f * 9, f * 9 + 9).map((s, i) => (
                <View key={i} style={{ width: cell - 2, height: cell - 2, margin: 1, borderRadius: 3, borderWidth: 1, borderColor: '#0003', backgroundColor: colours[s] }} />
              ))}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const GREY = '#7d8694';
// Seen from above: sticker index, then column and row in a 5 by 5 grid whose outer ring is the sides.
const TOP: [number, number, number][] = [
  ...Array.from({ length: 9 }, (_, i): [number, number, number] => [i, (i % 3) + 1, Math.floor(i / 3) + 1]),
  ...[0, 1, 2].flatMap((i): [number, number, number][] => [[18 + i, i + 1, 4], [9 + i, 4, 3 - i], [45 + i, 3 - i, 0], [36 + i, 0, i + 1]]),
];

/** The case as it looks when you start its algorithm. F2L shows the top, front and right; the others are seen from above. */
export function CasePicture({ of, size }: { of: Case; size: number }) {
  const stickers = applyScramble(of.setup);
  const f2l = of.name.startsWith('F2L');
  const grey = f2l ? lastLayer(stickers) : stickers.map((s) => of.name.startsWith('OLL') && s !== 'U');
  const fill = (i: number) => (grey[i] ? GREY : YELLOW_TOP[stickers[i]]);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Picture of ${of.name}`}>
      {f2l ? (
        <Svg width={size} height={size} viewBox="-2.7 -3.1 5.4 6.2">
          {STICKERS.map(({ face, p, n, r, d }, i) => {
            if (!'UFR'.includes(face)) return null;
            const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
              const [x, y, z] = p.map((v, k) => v + n[k] / 2 + (a * r[k] + b * d[k]) * 0.46);
              return `${(x - z) * 0.866},${(x + z) / 2 - y}`;
            });
            return <Polygon key={i} points={corners.join(' ')} fill={fill(i)} stroke="#0006" strokeWidth={0.04} />;
          })}
        </Svg>
      ) : (
        <Svg width={size} height={size} viewBox="0.45 0.45 4.1 4.1">
          {TOP.map(([i, x, y]) => {
            // the sides are thin strips
            const thin = (v: number) => (v === 0 ? [0.55, 0.35] : v === 4 ? [4.1, 0.35] : [v + 0.04, 0.92]);
            const [[left, w], [top, h]] = [thin(x), thin(y)];
            return <Rect key={i} x={left} y={top} width={w} height={h} rx={0.1} fill={fill(i)} stroke="#0006" strokeWidth={0.04} />;
          })}
        </Svg>
      )}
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

const styles = themed((C) => StyleSheet.create({
  button: { minHeight: 48, paddingHorizontal: 16, borderRadius: 12, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  buttonOn: { backgroundColor: C.accent, borderColor: C.accent },
  buttonText: { fontSize: 15, fontWeight: '600' },
}));
