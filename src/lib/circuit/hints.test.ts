import { describe, expect, it } from 'vitest';
import { boardComponents } from '@/data/boards';
import { hintFor } from './hints';
import { judge } from './judge';
import { planFixes } from './nextFix';

const W = (pairs: [string, string][]) => pairs.map(([from, to], i) => ({ id: `w${i}`, from, to }));
const oneBattery = W([['bat1.plus', 'load.a'], ['load.b', 'sw.a'], ['sw.b', 'bat1.minus']]);

describe('hintFor', () => {
  it('B 회로판에 전지 1개만 이어 작동하면 ONE_BATTERY 힌트', () => {
    const r = judge({ components: boardComponents('B', 'bulb'), wires: oneBattery, switchClosed: true });
    expect(r).toMatchObject({ reason: 'OK', level: 1 });
    expect(hintFor(r, true, 2)).toBe('ONE_BATTERY');
  });

  it('A 회로판은 전지 1개로 작동하면 힌트 없음', () => {
    const r = judge({ components: boardComponents('A', 'bulb'), wires: oneBattery, switchClosed: true });
    expect(hintFor(r, true, 1)).toBeNull();
  });

  it('전지 1개 회로에서 스위치만 열려 있으면 먼저 스위치 힌트', () => {
    const r = judge({ components: boardComponents('B', 'bulb'), wires: oneBattery, switchClosed: false });
    expect(hintFor(r, false, 2)).toBe('SWITCH_OPEN');
  });

  it('아무것도 안 한 처음 상태(전선 없음 + 스위치 열림)에서도 힌트가 나온다', () => {
    const r = judge({ components: boardComponents('A', 'bulb'), wires: [], switchClosed: false });
    expect(hintFor(r, false, 1)).toBe('NO_WIRES');
  });

  it('스위치가 열린 채 고리가 끊겨 있어도 끊김 힌트가 나온다', () => {
    const r = judge({ components: boardComponents('A', 'bulb'), wires: W([['bat1.plus', 'load.a']]), switchClosed: false });
    expect(hintFor(r, false, 1)).toBe('BROKEN');
  });

  it('버저를 거꾸로 이었는데 스위치가 열려 있으면 스위치부터, 닫으면 그때 바꾸어 이으라는 힌트', () => {
    const reversed = W([['bat1.plus', 'load.b'], ['load.a', 'sw.a'], ['sw.b', 'bat1.minus']]);
    const open = judge({ components: boardComponents('A', 'buzzer'), wires: reversed, switchClosed: false });
    expect(open.reason).toBe('BUZZER_REVERSED');
    expect(hintFor(open, false, 1)).toBe('SWITCH_OPEN');
    const closed = judge({ components: boardComponents('A', 'buzzer'), wires: reversed, switchClosed: true });
    expect(hintFor(closed, true, 1)).toBe('BUZZER_REVERSED');
  });

  it('전지 1개 회로의 시범은 두 번째 전지까지 이어 끝까지 안내한다', () => {
    const plan = planFixes('B', 'bulb', { wires: oneBattery, switchClosed: true });
    expect(plan.length).toBeGreaterThan(0);
    let wires = [...oneBattery];
    plan.forEach((f, i) => {
      if (f.kind === 'remove') wires = wires.filter((w) => w.id !== f.wireId);
      if (f.kind === 'add') wires = [...wires, { id: `n${i}`, from: f.from, to: f.to }];
    });
    expect(judge({ components: boardComponents('B', 'bulb'), wires, switchClosed: true })).toMatchObject({ reason: 'OK', level: 2 });
  });
});
