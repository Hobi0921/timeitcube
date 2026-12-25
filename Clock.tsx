import { useEffect, useState } from 'react';
import { AccessibilityInfo, AppState, Text, View, type TextStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme, type Colors } from './ui';

export const INKS = ['Rainbow', 'Plain', 'Theme', 'Pink', 'Red'] as const;
export type Ink = (typeof INKS)[number];

/** Colour of the nth part. Each part of a rainbow is a little further along, and the whole of it moves. */
function useInk(ink: Ink, step: number) {
  const C = useTheme();
  const [turn, setTurn] = useState(0);
  const moving = ink === 'Rainbow';
  useEffect(() => {
    if (!moving) return;
    let id: ReturnType<typeof setInterval> | undefined;
    let gone = false;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((still) => {
      if (gone || still) return;
      id = setInterval(() => { if (AppState.currentState === 'active') setTurn((performance.now() % 6000) * 0.06); }, 100);
    });
    return () => { gone = true; clearInterval(id); };
  }, [moving]);
  return (n: number) => (moving ? `hsl(${Math.round(turn + n * step) % 360}, 100%, ${C.light ? 33 : 62}%)` : plainInk(C, ink));
}
const plainInk = (C: Colors, ink: Ink) =>
  ink === 'Theme' ? C.accent : ink === 'Pink' ? (C.light ? '#b0186f' : '#ff5fc8') : ink === 'Red' ? (C.light ? '#b91c2c' : '#ff4b5c') : C.text;

// One digit is 56 by 100. Bars are 13 thick with pointed ends, named a to g as on any digital clock.
const across = (y: number) => `M9 ${y}l6.5 -6.5h25l6.5 6.5l-6.5 6.5h-25z`;
const down = (x: number, y: number) => `M${x} ${y}l6.5 6.5v25.5l-6.5 6.5l-6.5 -6.5v-25.5z`;
const BARS: Record<string, string> = { a: across(6.5), g: across(50), d: across(93.5), f: down(6.5, 9), b: down(49.5, 9), e: down(6.5, 52.5), c: down(49.5, 52.5) };
const DIGITS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'].map((d) => [...d].map((b) => BARS[b]).join(''));
const SHAPES: Record<string, [width: number, path: string]> = {
  '.': [15, 'M1 87h13v13h-13z'],
  ':': [15, 'M1 27h13v13h-13zM1 65h13v13h-13z'],
  '+': [40, 'M15 32h10v13h13v10h-13v13h-10v-13h-13v-10h13z'],
};
const GAP = 10;
const SMALL = 0.85; // size of the decimals

function layout(text: string) {
  let x = text[0] === '1' ? -42 : 0; // a 1 only has its right side, so close the gap before it
  const dot = text.indexOf('.');
  const parts = [...text].map((ch, i) => {
    const [w, path] = SHAPES[ch] ?? [56, DIGITS[Number(ch)]];
    const scale = dot >= 0 && i > dot ? SMALL : 1;
    const part = { x, scale, path };
    x += (w + GAP) * scale;
    return part;
  });
  return { parts, units: x - GAP };
}
const TWO_DIGITS = layout('00.00').units;

/**
 * A time drawn like a digital clock. Words such as DNF are ordinary text.
 * It is as tall as `height` unless that is wider than `width`. Times under 10 seconds leave room for one more digit,
 * so the size does not jump during a solve.
 */
export function Clock({ text, height, width = Infinity, ink = 'Plain', color }: { text: string; height: number; width?: number; ink?: Ink; color?: string }) {
  const paint = useInk(color ? 'Plain' : ink, 35);
  if (!/^[\d.:+]+$/.test(text)) {
    return (
      <Text style={{ color: color ?? paint(0), fontSize: Math.min(height, width / (text.length * 0.95)), lineHeight: height, fontWeight: '800', letterSpacing: 1 }} maxFontSizeMultiplier={1} numberOfLines={1}>
        {text}
      </Text>
    );
  }
  const { parts, units } = layout(text);
  const h = Math.min(height, (width / Math.max(units, width === Infinity ? 0 : TWO_DIGITS)) * 100);
  return (
    <View accessible accessibilityLabel={text}>
      <Svg width={(units * h) / 100} height={h} viewBox={`0 0 ${units} 100`}>
        {parts.map((p, i) => <Path key={i} d={p.path} fill={color ?? paint(i)} transform={`translate(${p.x} ${100 - 100 * p.scale}) scale(${p.scale})`} />)}
      </Svg>
    </View>
  );
}

export function ScrambleText({ scramble, ink, style }: { scramble: string; ink: Ink; style: TextStyle }) {
  const paint = useInk(ink, 17);
  return (
    <Text style={[style, { color: paint(0) }]} selectable accessibilityLabel={`Scramble: ${scramble}`} maxFontSizeMultiplier={1.3}>
      {ink === 'Rainbow' ? scramble.split(' ').map((m, i) => <Text key={i} style={{ color: paint(i) }}>{i ? ' ' : ''}{m}</Text>) : scramble}
    </Text>
  );
}
