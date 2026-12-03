'use client';

import { useCallback, useEffect, useState } from 'react';
import { HINT_DELAY_MS, type HintKey, hintFor } from '@/lib/circuit/hints';
import type { BoardState, JudgeResult, Level } from '@/lib/types';

/**
 * 막혔을 때 두 단계 힌트.
 * - 회로가 아직 작동하지 않는데 5초 동안 마우스를 움직이지 않으면(클릭·터치·키 입력도 없고 회로도 그대로면)
 *   "힌트 보기" 버튼을 띄운다(ready). 움직이면 5초를 처음부터 다시 센다. 누르면 글 힌트가 펼쳐진다(hint).
 *   버튼이 뜬 뒤에는 마우스를 움직여도 사라지지 않는다(눌러야 하니까).
 * - 글 힌트를 펼친 뒤 5초가 지나도 회로를 고치지 못했으면 "시범 보기"를 띄운다(demoReady).
 *   누르면 다음 동작 하나를 회로판 위에서 보여 준다 (S4Mission). 회로가 바뀌면 시범은 끝나고 다시 처음부터.
 * 힌트를 펼칠 때마다 onShown을 부른다(hintCount 기록).
 * 회로가 바뀌면(lastChangedAt이 바뀌면) 버튼과 힌트는 사라지고 타이머가 다시 시작된다.
 */
export function useHint(
  board: BoardState,
  result: JudgeResult,
  active: boolean,
  onShown: () => void,
  /** 이 회로판이 바라는 작동 레벨 (B 회로판은 2) */
  required: Level = 1,
): { ready: boolean; hint: HintKey | null; demoReady: boolean; reveal: () => void; revealDemo: () => void } {
  const candidate = active ? hintFor(result, board.switchClosed, required) : null;
  const [readyAt, setReadyAt] = useState<number | null>(null);
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const [demoAt, setDemoAt] = useState<number | null>(null);
  /** 글 힌트를 펼친 시각 (시범 보기 타이머 기준) */
  const [openedTime, setOpenedTime] = useState(0);
  const [demoReadyAt, setDemoReadyAt] = useState<number | null>(null);

  // 힌트를 줄 상황이면 5초를 센다. 이 기기에서 마우스를 움직이거나 누르거나 키를 치면 처음부터 다시 센다.
  // (회로가 바뀌면 lastChangedAt이 바뀌어 이 effect가 다시 시작되므로 그때도 처음부터)
  useEffect(() => {
    if (!candidate || readyAt === board.lastChangedAt) return;
    const at = board.lastChangedAt;
    let timer = setTimeout(() => setReadyAt(at), HINT_DELAY_MS);
    const restart = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setReadyAt(at), HINT_DELAY_MS);
    };
    const events = ['pointermove', 'pointerdown', 'keydown', 'wheel'] as const;
    events.forEach((e) => window.addEventListener(e, restart, { passive: true }));
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, restart));
    };
  }, [candidate, readyAt, board.lastChangedAt]);

  const ready = candidate !== null && readyAt === board.lastChangedAt;
  const opened = ready && openedAt === board.lastChangedAt;

  // 글 힌트를 펼친 채 5초가 지나도 회로가 그대로(아직 못 고침)면 "시범 보기"를 띄운다
  useEffect(() => {
    if (!opened || demoReadyAt === board.lastChangedAt) return;
    const wait = Math.max(0, HINT_DELAY_MS - (Date.now() - openedTime));
    const timer = setTimeout(() => setDemoReadyAt(board.lastChangedAt), wait);
    return () => clearTimeout(timer);
  }, [opened, demoReadyAt, openedTime, board.lastChangedAt]);
  const demoReady = opened && demoReadyAt === board.lastChangedAt;
  const reveal = useCallback(() => {
    if (openedAt === board.lastChangedAt) return;
    setOpenedAt(board.lastChangedAt);
    setOpenedTime(Date.now());
    onShown();
  }, [openedAt, board.lastChangedAt, onShown]);
  const revealDemo = useCallback(() => {
    if (demoAt === board.lastChangedAt) return;
    setDemoAt(board.lastChangedAt);
    onShown();
  }, [demoAt, board.lastChangedAt, onShown]);

  return { ready, hint: opened ? candidate : null, demoReady, reveal, revealDemo };
}
