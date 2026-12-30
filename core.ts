export type Penalty = '' | '+2' | 'DNF';
export type Solve = { id: string; ms: number; penalty: Penalty; scramble: string; date: number; case?: string }; // case: the practice case, for practice times only

/** Result in ms; Infinity means DNF, so it sorts as the slowest. */
export const result = (s: Solve) => (s.penalty === 'DNF' ? Infinity : s.ms + (s.penalty === '+2' ? 2000 : 0));

export function formatMs(ms: number | null): string {
  if (ms === null) return '–';
  if (ms === Infinity) return 'DNF';
  const cs = Math.floor(ms / 10);
  const pad = (n: number) => String(n).padStart(2, '0');
  const min = Math.floor(cs / 6000);
  const sec = Math.floor(cs / 100) % 60;
  return `${min ? `${min}:${pad(sec)}` : sec}.${pad(cs % 100)}`;
}

export const formatSolve = (s: Solve) => formatMs(result(s)) + (s.penalty === '+2' ? '+' : '');

/** "12.34", "1:02.34", or digits only like a stackmat: "1234" is 12.34. Null if not a time. */
export function parseTime(text: string): number | null {
  const t = text.trim().replace(',', '.');
  let ms: number;
  if (/^\d{1,7}$/.test(t)) {
    const n = Number(t);
    if (Math.floor(n / 100) % 100 > 59 && n >= 10000) return null;
    ms = (Math.floor(n / 10000) * 60 + (Math.floor(n / 100) % 100)) * 1000 + (n % 100) * 10;
  } else {
    const m = /^(?:(\d{1,3}):([0-5]?\d)|(\d{1,4}))\.(\d{1,3})$/.exec(t);
    if (!m) return null;
    const sec = m[3] ? Number(m[3]) : Number(m[1]) * 60 + Number(m[2]);
    ms = sec * 1000 + Math.floor(Number(m[4].padEnd(3, '0')) / 10) * 10;
  }
  return ms > 0 ? ms : null;
}

/** WCA inspection: over 15 s is +2, over 17 s is DNF. */
export const inspectionPenalty = (ms: number): Penalty => (ms > 17000 ? 'DNF' : ms > 15000 ? '+2' : '');

/** Every average of n in order (oldest first). Drops the best and worst 5%, at least one each. */
export function rollingAverages(times: number[], n: number): number[] {
  const trim = Math.ceil(n * 0.05);
  const sorted: number[] = [];
  const out: number[] = [];
  const slot = (v: number) => {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid] < v) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  times.forEach((t, i) => {
    if (i >= n) sorted.splice(slot(times[i - n]), 1);
    sorted.splice(slot(t), 0, t);
    if (i < n - 1) return;
    let sum = 0;
    for (let k = trim; k < n - trim; k++) sum += sorted[k];
    out.push(sum === Infinity ? Infinity : Math.round(sum / (n - 2 * trim) / 10) * 10);
  });
  return out;
}

export const currentAverage = (times: number[], n: number) => rollingAverages(times.slice(-n), n)[0] ?? null;

export const best = (times: number[]) => times.reduce<number | null>((a, b) => (a === null || b < a ? b : a), null);

export function mean(times: number[]): number | null {
  const ok = times.filter(Number.isFinite);
  return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null;
}

/** Reads a backup file. Throws if it is not one, so a bad file never touches saved solves. */
export function parseBackup(text: string): Solve[] {
  const data = JSON.parse(text);
  const ok = (s: any) =>
    s && typeof s.id === 'string' && s.id && Number.isFinite(s.ms) && s.ms > 0 && Number.isFinite(s.date) &&
    typeof s.scramble === 'string' && ['', '+2', 'DNF'].includes(s.penalty) &&
    (s.case === undefined || (typeof s.case === 'string' && s.case));
  if (!Array.isArray(data?.solves) || !data.solves.every(ok)) throw new Error('Not a Cube Timer backup');
  return data.solves.map(({ id, ms, penalty, scramble, date, case: c }: Solve) => ({ id, ms, penalty, scramble, date, ...(c && { case: c }) }));
}

export type V = [number, number, number];
export type Face = 'U' | 'R' | 'F' | 'D' | 'L' | 'B';
// Each face: outward normal, then the directions of "right" and "down" when looking at it.
export const FACES: Record<Face, [V, V, V]> = {
  U: [[0, 1, 0], [1, 0, 0], [0, 0, 1]],
  R: [[1, 0, 0], [0, 0, -1], [0, -1, 0]],
  F: [[0, 0, 1], [1, 0, 0], [0, -1, 0]],
  D: [[0, -1, 0], [1, 0, 0], [0, 0, -1]],
  L: [[-1, 0, 0], [0, 0, 1], [0, -1, 0]],
  B: [[0, 0, -1], [-1, 0, 0], [0, -1, 0]],
};
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Turns v clockwise as seen from outside along axis n: a quarter, or any angle from its cosine and sine. */
export const turn = (n: V, v: V, cos = 0, sin = 1): V => {
  const d = dot(n, v) * (1 - cos);
  const side = cross(n, v);
  return v.map((x, k) => n[k] * d + x * cos - side[k] * sin) as V;
};
export const STICKERS = (Object.keys(FACES) as Face[]).flatMap((face) => {
  const [n, r, d] = FACES[face];
  return Array.from({ length: 9 }, (_, i) => ({
    face,
    n,
    r,
    d,
    p: n.map((x, k) => x + ((i % 3) - 1) * r[k] + (Math.floor(i / 3) - 1) * d[k]) as V,
  }));
});
// + 0 turns -0 into 0
const place = (p: V, n: V) => [...p, ...n].map((x) => x + 0).join();
const SLOTS = STICKERS.map((s) => place(s.p, s.n));

const SOLVED = STICKERS.map((_, i) => i);
/** For each quarter turn: the place that the sticker now at place i came from. */
const QUARTER = Object.fromEntries(Object.entries(FACES).map(([face, [axis]]) => {
  const at = new Map(STICKERS.map((s, i) => (dot(s.p, axis) === 1 ? [place(turn(axis, s.p), turn(axis, s.n)), i] : [SLOTS[i], i])));
  return [face, SLOTS.map((k) => at.get(k)!)];
}));

/** Which sticker is at each of the 54 places after some moves, in order U R F D L B, each row by row. */
export function moveStickers(moves: string, start = SOLVED): number[] {
  let at = start;
  for (const move of moves.split(/\s+/).filter(Boolean)) {
    if (!/^[URFDLB][2']?$/.test(move)) throw new Error(`Unknown move ${move}`);
    const from = QUARTER[move[0]];
    const times = move[1] === '2' ? 2 : move[1] === "'" ? 3 : 1;
    for (let i = 0; i < times; i++) at = from.map((k) => at[k]);
  }
  return at;
}

/** Colours of the 54 stickers after a scramble. */
export const applyScramble = (scramble: string): Face[] => moveStickers(scramble).map((i) => STICKERS[i].face);

/** Which places show a sticker that does not matter in a practice case: the last layer in F2L, and slots that are still open. */
export function greyed(name: string, at: number[]): boolean[] {
  const inPlace = (x: number, z: number) => STICKERS.every(({ p }, i) => p[0] !== x || p[2] !== z || p[1] === 1 || at[i] === i);
  return at.map((k) => {
    const { face, p: [x, y, z] } = STICKERS[k];
    if (y === 1 && (x || z)) return name.startsWith('OLL') ? face !== 'U' : name.includes('F2L');
    return !!x && !!z && !(x === 1 && z === 1) && !inPlace(x, z);
  });
}
