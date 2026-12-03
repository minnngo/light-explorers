// 두 번째 힌트(직접 보여 주기): 지금 회로판에서 "다음에 할 한 가지"를 찾는다.
// 바르게 작동하는 고리 회로(정답 모양)를 모두 만들어 두고, 지금 전선과 가장 적게 다른 정답을 골라
// (똑같이 적게 다르면 전선이 X자로 덜 엇갈리는 정답, 그것도 같으면 전선 길이 합이 짧은 정답)
// 1) 필요 없는 전선 지우기 → 2) 모자란 전선 잇기 → 3) 스위치 닫기 순서로 하나만 알려 준다.
import { boardComponents, boardLayout, REQUIRED_LEVEL } from '@/data/boards';
import type { BoardId, BoardState, CircuitComponent, PartKind, TerminalId } from '@/lib/types';
import { judge } from './judge';

export type Fix =
  | { kind: 'remove'; wireId: string; from: TerminalId; to: TerminalId }
  | { kind: 'add'; from: TerminalId; to: TerminalId }
  | { kind: 'switch' };

type Edge = readonly [TerminalId, TerminalId];
const keyOf = (a: TerminalId, b: TerminalId) => (a < b ? `${a}|${b}` : `${b}|${a}`);

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((x, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [x, ...rest]));
}

/** 부품을 한 줄로 이어 한 바퀴 도는 고리. 부품마다 어느 단자로 들어가고 나오는지(방향)도 정한다 */
function loopEdges(order: CircuitComponent[], flips: boolean[]): Edge[] {
  const ends = order.map((c, i) => (flips[i] ? [c.terminals[1], c.terminals[0]] : [c.terminals[0], c.terminals[1]]));
  return ends.map((e, i) => [e[1], ends[(i + 1) % ends.length][0]] as const);
}

const cache = new Map<string, Edge[][]>();

type Point = { x: number; y: number };

/** 전선 길이 합 (단자 사이 직선 거리) */
function wireLength(edges: Edge[], pos: Map<TerminalId, Point>): number {
  return edges.reduce((sum, [a, b]) => sum + Math.hypot(pos.get(a)!.x - pos.get(b)!.x, pos.get(a)!.y - pos.get(b)!.y), 0);
}

/** 전선끼리 X자로 엇갈리는 곳 수 (단자 사이를 직선으로 보고, 같은 단자에서 갈라지는 건 세지 않는다) */
export function crossingCount(edges: readonly Edge[], pos: Map<TerminalId, Point>): number {
  const side = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  let count = 0;
  edges.forEach(([a1, a2], i) => edges.slice(i + 1).forEach(([b1, b2]) => {
    if (a1 === b1 || a1 === b2 || a2 === b1 || a2 === b2) return;
    const [p1, p2, q1, q2] = [a1, a2, b1, b2].map((t) => pos.get(t)!);
    if (side(p1, p2, q1) * side(p1, p2, q2) < 0 && side(q1, q2, p1) * side(q1, q2, p2) < 0) count++;
  }));
  return count;
}

/** 이 회로판에서 바르게 작동하는 정답 전선 모양들. 전선이 덜 엇갈리고 짧은 것부터 (nextFix는 비용이 같으면 앞의 것을 고른다).
 * 스위치처럼 어느 쪽 단자로 이어도 되는 부품은, 이렇게 고르지 않으면 전선이 X자로 엇갈리는 정답이 먼저 나올 수 있다 */
export function solutions(board: BoardId, part: PartKind): Edge[][] {
  const id = `${board}:${part}`;
  const hit = cache.get(id);
  if (hit) return hit;
  const components = boardComponents(board, part);
  const [first, ...others] = components;
  const seen = new Set<string>();
  const found: Edge[][] = [];
  for (const rest of permutations(others)) {
    const order = [first, ...rest];
    for (let mask = 0; mask < 1 << order.length; mask++) {
      const edges = loopEdges(order, order.map((_, i) => ((mask >> i) & 1) === 1));
      const sig = edges.map(([a, b]) => keyOf(a, b)).sort().join(',');
      if (seen.has(sig)) continue;
      seen.add(sig);
      const r = judge({ components, wires: edges.map(([from, to], i) => ({ id: `s${i}`, from, to })), switchClosed: true });
      if (r.reason === 'OK' && r.level === REQUIRED_LEVEL[board]) found.push(edges);
    }
  }
  // 회로판 위 단자 자리로 엇갈림 수와 전선 길이를 재서 보기 좋은 정답부터 둔다
  const pos = new Map(boardLayout(board, part).flatMap((l) => l.terminals.map((t) => [t.id, t] as const)));
  const score = (edges: Edge[]) => ({ edges, crossings: crossingCount(edges, pos), len: wireLength(edges, pos) });
  const sorted = found.map(score).sort((x, y) => x.crossings - y.crossings || x.len - y.len).map((x) => x.edges);
  cache.set(id, sorted);
  return sorted;
}

/** 지금 회로판에서 다음에 할 한 가지. 이미 바르게 작동하면 null */
export function nextFix(board: BoardId, part: PartKind, state: Pick<BoardState, 'wires' | 'switchClosed'>): Fix | null {
  let best: { extras: BoardState['wires']; missing: Edge[]; cost: number } | null = null;
  for (const target of solutions(board, part)) {
    const want = new Map(target.map((e) => [keyOf(e[0], e[1]), e]));
    const used = new Set<string>();
    const extras = state.wires.filter((w) => {
      const k = keyOf(w.from, w.to);
      if (want.has(k) && !used.has(k)) {
        used.add(k);
        return false;
      }
      return true; // 정답에 없는 전선이거나, 같은 두 단자를 또 이은 전선
    });
    const missing = [...want].filter(([k]) => !used.has(k)).map(([, e]) => e);
    const cost = extras.length + missing.length + (state.switchClosed ? 0 : 1);
    if (!best || cost < best.cost) best = { extras, missing, cost };
  }
  if (!best) return null;
  if (best.extras.length > 0) {
    const w = best.extras[0];
    return { kind: 'remove', wireId: w.id, from: w.from, to: w.to };
  }
  if (best.missing.length > 0) {
    const [from, to] = best.missing[0];
    return { kind: 'add', from, to };
  }
  return state.switchClosed ? null : { kind: 'switch' };
}

/** 지금부터 작동할 때까지 할 일 전체 (nextFix를 차례로 따라 한 순서). 이미 작동하면 빈 배열 */
export function planFixes(board: BoardId, part: PartKind, state: Pick<BoardState, 'wires' | 'switchClosed'>): Fix[] {
  const plan: Fix[] = [];
  let now = { wires: [...state.wires], switchClosed: state.switchClosed };
  for (let i = 0; i < 12; i++) {
    const fix = nextFix(board, part, now);
    if (!fix) break;
    plan.push(fix);
    if (fix.kind === 'remove') now = { ...now, wires: now.wires.filter((w) => w.id !== fix.wireId) };
    if (fix.kind === 'add') now = { ...now, wires: [...now.wires, { id: `plan${i}`, from: fix.from, to: fix.to }] };
    if (fix.kind === 'switch') now = { ...now, switchClosed: true };
  }
  return plan;
}
