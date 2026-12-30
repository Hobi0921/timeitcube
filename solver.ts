import { CASES, type Case } from './cases.ts';
import { moveStickers, STICKERS } from './core.ts';
import { invert } from './tools/face-turns.ts';

// How to hold the cube with each cross colour on the bottom.
// `faces`: which face of the scrambling position (white top, green front) is now at U R F D L B.
export const HOLDS = {
  White: { faces: 'DLFURB', sub: 'Yellow on top, green in front' },
  Yellow: { faces: 'URFDLB', sub: 'White on top, green in front' },
  Green: { faces: 'BRUFLD', sub: 'Blue on top, white in front' },
  Blue: { faces: 'FLUBRD', sub: 'Green on top, white in front' },
  Red: { faces: 'LUFRDB', sub: 'Orange on top, green in front' },
  Orange: { faces: 'RDFLUB', sub: 'Red on top, green in front' },
};
export type Cross = keyof typeof HOLDS;
const COLOUR: Record<string, string> = { U: 'white', R: 'red', F: 'green', D: 'yellow', L: 'orange', B: 'blue' };

/** `at` is the cube before the step, or for OLL and PLL when the algorithm itself starts; `keep` marks the stickers that matter in it. */
export type Step = { name: string; moves: string; count: number; at: number[]; keep: boolean[]; case?: Case };

const FACES = [...'URFDLB'];
const MOVES = FACES.flatMap((f) => [f, `${f}2`, `${f}'`]);
/** Where a sticker goes with each of the 18 turns. */
const GOES = MOVES.map((m) => { const at = moveStickers(m); return at.map((_, i) => at.indexOf(i)); });
const sequence = (t: string[]) => ({ t, goes: STICKERS.map((_, i) => t.reduce((at, m) => GOES[MOVES.indexOf(m)][at], i)) });

const CROSS = [28, 30, 32, 34]; // the D stickers of the four bottom edges
/** Turns needed to bring two cross edges home, ignoring the rest. Never more than the whole cross needs. */
const distances = ([a, b]: number[]) => {
  const d = new Map([[a * 54 + b, 0]]);
  for (const k of d.keys()) // a Map also visits what is added on the way, so this is breadth first
    for (const g of GOES) {
      const n = g[Math.floor(k / 54)] * 54 + g[k % 54];
      if (!d.has(n)) d.set(n, d.get(k)! + 1);
    }
  return d;
};
const FRONT_BACK = distances([CROSS[0], CROSS[3]]);
const LEFT_RIGHT = distances([CROSS[1], CROSS[2]]);

/** The fewest turns that solve the cross on D. */
export function solveCross(at: number[]): string {
  const path: number[] = [];
  const search = (a: number, b: number, c: number, d: number, left: number): boolean => {
    const need = Math.max(FRONT_BACK.get(a * 54 + d)!, LEFT_RIGHT.get(b * 54 + c)!);
    if (need > left) return false;
    if (need === 0) return true;
    const last = path.length ? Math.floor(path[path.length - 1] / 3) : -1;
    for (let m = 0; m < 18; m++) {
      const f = Math.floor(m / 3);
      if (f === last || f + 3 === last) continue; // the same face again, or opposite faces in the other order
      const g = GOES[m];
      path.push(m);
      if (search(g[a], g[b], g[c], g[d], left - 1)) return true;
      path.pop();
    }
    return false;
  };
  const [a, b, c, d] = CROSS.map((s) => at.indexOf(s));
  for (let depth = 0; !search(a, b, c, d, depth); depth++);
  return path.map((m) => MOVES[m]).join(' ');
}

// Each corner with its edge: one sticker of both, and the ways to open that slot, turn the top and close it again.
const TOP = [['U'], ['U2'], ["U'"]].map(sequence);
const slotTurns = (...open: string[]) => open.flatMap((x) => ['U', 'U2', "U'"].map((u) => sequence([x, u, invert(x)])));
export const SLOTS = [
  { corner: 29, edge: 23, turns: slotTurns('R', "F'") },
  { corner: 27, edge: 21, turns: slotTurns("L'", 'F') },
  { corner: 33, edge: 50, turns: slotTurns('L', "B'") },
  { corner: 35, edge: 48, turns: slotTurns("R'", 'B') },
];
type Slot = (typeof SLOTS)[number];

/** The shortest way to put one pair in, using only turns of the top and slots that are still open. */
export function solvePair(at: number[], slot: Slot, open: Slot[]): string[] {
  const turns = [...TOP, ...open.flatMap((o) => o.turns)];
  const start = at.indexOf(slot.corner) * 54 + at.indexOf(slot.edge);
  const home = slot.corner * 54 + slot.edge;
  const seen = new Set<number>();
  const byLength: [number, string[]][][] = [[[start, []]]];
  for (let n = 0; n < byLength.length; n++)
    for (const [k, path] of byLength[n] ?? []) {
      if (k === home) return path;
      if (seen.has(k)) continue;
      seen.add(k);
      for (const { t, goes } of turns)
        (byLength[n + t.length] ??= []).push([goes[Math.floor(k / 54)] * 54 + goes[k % 54], [...path, ...t]]);
    }
  throw new Error('No way to solve this pair');
}

/** The last layer algorithms, with where each takes its 54 stickers from. */
const lastLayer = (set: string) => CASES.filter((c) => c.name.startsWith(set)).map((c) => { const turns = invert(c.setup); return { c, turns, from: moveStickers(turns) }; });
const OLL = lastLayer('OLL');
const PLL = lastLayer('PLL');

const AUF = ['', 'U', 'U2', "U'"];
const join = (...parts: string[]) => parts.filter(Boolean).join(' ');
/** Turning the whole cube is not a move, and U2 is one. */
export const countMoves = (moves: string) => moves.split(' ').filter((m) => m && !/^[xyz]/.test(m)).length;

/** The cube after a WCA scramble, held with the cross colour on the bottom. */
export function holdCube(scramble: string, cross: Cross): number[] {
  const { faces } = HOLDS[cross];
  return moveStickers(scramble.replace(/[URFDLB]/g, (f) => FACES[faces.indexOf(f)]));
}

/** One full solve in steps: cross, four pairs, OLL, PLL. Steps that are already done are left out. */
export function solveCfop(scramble: string, cross: Cross): Step[] {
  const { faces } = HOLDS[cross];
  let at = holdCube(scramble, cross);
  const steps: Step[] = [];
  const done = new Set<string>(CROSS.map((s) => String(STICKERS[s].p)));
  /** `turns`: the same moves as plain turns of the six faces. */
  const add = (name: string, moves: string, turns = moves, of?: Case, look = at) => {
    if (moves) steps.push({ name, moves, count: countMoves(moves), at: look, keep: look.map((s) => STICKERS[s].p.filter((x) => x).length === 1 || done.has(String(STICKERS[s].p))), ...(of && { case: of }) });
    at = moveStickers(turns, at);
  };
  add('Cross', solveCross(at));

  let open = SLOTS;
  while (open.length) {
    const [slot, moves] = open.map((o) => [o, solvePair(at, o, open)] as const).reduce((a, b) => (b[1].length < a[1].length ? b : a));
    for (const s of [slot.corner, slot.edge]) done.add(String(STICKERS[s].p));
    const sides = [slot.edge, STICKERS.findIndex((s, i) => i !== slot.edge && String(s.p) === String(STICKERS[slot.edge].p))];
    const colours = sides.map((s) => COLOUR[faces[Math.floor(s / 9)]]).join(' and ');
    add(`Pair ${5 - open.length}: ${colours}`, moves.join(' '));
    open = open.filter((o) => o !== slot);
  }

  if (at.some((s, i) => i < 9 && s >= 9)) {
    for (const a of AUF) {
      const turned = moveStickers(a, at);
      const hit = OLL.find(({ from }) => from.every((k, i) => i >= 9 || turned[k] < 9));
      if (!hit) continue;
      add(hit.c.name, join(a, hit.c.alg), join(a, hit.turns), hit.c, turned);
      break;
    }
  }
  const solved = (x: number[]) => x.every((s, i) => s === i);
  const last = AUF.find((b) => solved(moveStickers(b, at)));
  if (last !== undefined) add('Turn the top', last);
  else {
    search: for (const a of AUF) {
      const turned = moveStickers(a, at);
      for (const { c, turns, from } of PLL) {
        const after = from.map((k) => turned[k]);
        const b = AUF.find((x) => solved(moveStickers(x, after)));
        if (b === undefined) continue;
        add(c.name, join(a, c.alg, b), join(a, turns, b), c, turned);
        break search;
      }
    }
  }
  if (!solved(at)) throw new Error('No full solution found');
  return steps;
}
