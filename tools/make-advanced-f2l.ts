// Prints the advanced F2L lines of algs.txt: the front right pair with its corner, its edge or both stuck in another slot.
// Run it with: node tools/make-advanced-f2l.ts
import { moveStickers, STICKERS } from '../core.ts';
import { SLOTS, solvePair } from '../solver.ts';

// Back slots without B turns, which are awkward to do.
const [target, ...holders] = SLOTS.map((s) => ({ ...s, turns: s.turns.filter(({ t }) => t[0][0] !== 'B') }));
const NAMES = ['front left', 'back left', 'back right'];
const TOP = ['', 'U', 'U2', "U'"].map((u) => moveStickers(u));

/** All stickers of the piece that a sticker is on. */
const piece = (i: number) => STICKERS.flatMap((s, k) => (String(s.p) === String(STICKERS[i].p) ? [k] : []));
/** Joins turns of the same face, such as F' F' into F2. The search never leaves two that cancel out. */
const joined = (moves: string[]) => moves.reduce<string[]>((out, m) => {
  const last = out[out.length - 1];
  if (last?.[0] !== m[0]) return [...out, m];
  const quarters = (x: string) => (x[1] === '2' ? 2 : x[1] ? 3 : 1);
  return [...out.slice(0, -1), m[0] + ['', '', '2', "'"][(quarters(last) + quarters(m)) % 4]];
}, []);
const [topCorner, topEdge] = [piece(8), piece(7)];
let n = 0;
for (const [kind, corners, edges] of [
  ['Corner', piece, () => topEdge],
  ['Edge', () => topCorner, piece],
  ['Both', piece, piece],
] as const)
  holders.forEach((holder, h) => {
    for (const c of corners(holder.corner))
      for (const e of edges(holder.edge)) {
        // A piece on top may start above any slot, so take the one with the shortest answer.
        const ways = (kind === 'Both' ? TOP.slice(0, 1) : TOP).map((turn) => {
          const at: number[] = [];
          at[kind === 'Edge' ? turn.indexOf(c) : c] = target.corner;
          at[kind === 'Corner' ? turn.indexOf(e) : e] = target.edge;
          return joined(solvePair(at, target, [target, holder]));
        });
        const best = ways.reduce((a, b) => (b.length < a.length ? b : a));
        console.log(`AF2L ${++n}|${kind} in ${NAMES[h]}|${best.join(' ')}`);
      }
  });
