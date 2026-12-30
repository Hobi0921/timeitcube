import { cross, dot, FACES, STICKERS, turn, type Face, type V } from './core.ts';

/** A turn: the axis it is clockwise around, which of the three layers along that axis move, and how many quarters. */
type Turn = { axis: V; layers: number[]; quarters: number };
/** A sticker in space. `id` is the place it has on a solved cube. */
type Sticker = { id: number; p: V; n: V; r: V; d: V };

const MIDDLE: Record<string, Face> = { M: 'L', E: 'D', S: 'F' };
const WHOLE: Record<string, Face> = { x: 'R', y: 'U', z: 'F' };

export function parseTurn(move: string): Turn {
  if (!/^[URFDLBurfdlbMESxyz][2']?$/.test(move)) throw new Error(`Unknown move ${move}`);
  const [base, mod] = move;
  const face = MIDDLE[base] ?? WHOLE[base] ?? (base.toUpperCase() as Face);
  return {
    axis: FACES[face][0],
    layers: MIDDLE[base] ? [0] : WHOLE[base] ? [-1, 0, 1] : base === face ? [1] : [1, 0],
    quarters: mod === '2' ? 2 : mod ? -1 : 1,
  };
}

/** The cube before each move of an algorithm, and after the last. `at`: which sticker is at each place at the start. */
export function playStates(at: number[], turns: Turn[]): Sticker[][] {
  const states: Sticker[][] = [STICKERS.map(({ p, n, r, d }, i) => ({ id: at[i], p, n, r, d }))];
  for (const { axis, layers, quarters } of turns) {
    const spin = (v: V) => (quarters === 2 ? turn(axis, turn(axis, v)) : turn(axis, v, 0, quarters));
    states.push(states[states.length - 1].map((s) => (layers.includes(dot(s.p, axis)) ? { id: s.id, p: spin(s.p), n: spin(s.n), r: spin(s.r), d: spin(s.d) } : s)));
  }
  return states;
}

const EYE = 11; // distance from the middle of the cube, in pieces
const sum = (...parts: [V, number][]) => [0, 1, 2].map((k) => parts.reduce((t, [v, by]) => t + v[k] * by, 0)) as V;

/**
 * SVG paths of the cube, back to front, with `part` (0 to 1) of a turn done.
 * The cube is three layers along the turning axis. Each is a box, so drawing the furthest first needs no other sorting.
 */
export function drawCube(state: Sticker[], colours: string[], move: Turn | undefined, part: number, yaw: number, pitch: number) {
  const toward: V = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const right: V = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = cross(toward, right);
  const eye = sum([toward, EYE]);
  const axis = move?.axis ?? FACES.U[0];
  const angle = move ? (part * move.quarters * Math.PI) / 2 : 0;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  /** A square with its middle at p, or nothing if it faces away. */
  const square = (spin: (v: V) => V, p: V, n: V, r: V, d: V, w: number, h: number) => {
    const [P, N, R, D] = [p, n, r, d].map(spin);
    if (dot(N, sum([eye, 1], [P, -1])) <= 0) return '';
    return `M${[[-w, -h], [w, -h], [w, h], [-w, h]].map(([a, b]) => {
      const v = sum([P, 1], [R, a], [D, b]);
      const scale = EYE / (EYE - dot(toward, v));
      return `${(dot(right, v) * scale).toFixed(3)} ${(-dot(up, v) * scale).toFixed(3)}`;
    }).join('L')}Z`;
  };
  const from = dot(eye, axis);
  return [-1, 0, 1].sort((a, b) => Math.abs(b - from) - Math.abs(a - from)).flatMap((layer) => {
    const spin = move?.layers.includes(layer) ? (v: V) => turn(axis, v, cos, sin) : (v: V) => v;
    const box = Object.values(FACES).map(([n, r, d]) => {
      const along = (v: V) => (dot(v, axis) ? 0.5 : 1.5); // half the size of this layer in a direction
      return square(spin, sum([axis, layer], [n, along(n)]), n, r, d, along(r), along(d));
    }).join('');
    const paths = new Map([['#0b0d10', box]]);
    for (const { id, p, n, r, d } of state)
      if (dot(p, axis) === layer) paths.set(colours[id], (paths.get(colours[id]) ?? '') + square(spin, sum([p, 1], [n, 0.5]), n, r, d, 0.44, 0.44));
    return [...paths].filter(([, path]) => path);
  });
}
