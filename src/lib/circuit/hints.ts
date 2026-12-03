// 명세서 7-3: 막혔을 때 힌트를 언제, 어떤 것을 보여 줄지.
import type { HintKey, JudgeResult, Level } from '@/lib/types';

/** 마우스·터치·키 입력과 회로 변경이 없는 채 이만큼 지나면 "힌트 보기"를 보여 준다 */
export const HINT_DELAY_MS = 5000;

export type { HintKey };

/**
 * 지금 회로 상태에서 (마우스가 충분히 멈춰 있었다면) 보여 줄 힌트. 없으면 null.
 *
 * 명세서는 "스위치를 5초 이상 닫아 두었을 때" 힌트를 보여 주라고 하지만,
 * 그러면 미션에 막 들어와 아무것도 안 한 상태(전선 없음 + 스위치 열림)에서는 힌트가 절대 나오지 않는다.
 * 그래서 스위치가 열려 있든 닫혀 있든, 회로가 아직 작동하지 않으면 늘 그 이유에 맞는 힌트를 준다.
 * (판정 순서상 SWITCH_OPEN은 연결이 다 맞고 스위치만 열렸을 때만 나온다)
 *
 * 예외: 버저를 거꾸로 이었는데 스위치가 열려 있으면 "스위치를 닫아 보세요"부터.
 * 아직 울려 보지도 않았는데 "전선을 바꾸어 이어 보세요"를 먼저 말하면, 학생이 직접 닫아 보고
 * 안 울리는 걸 확인한 뒤 반대로 이어 보며 알아내는 흐름(지도서 288쪽)을 건너뛰게 된다.
 *
 * ONE_BATTERY: B 회로판(전지 2개)인데 전지 1개만 이어서 작동(레벨 1)하면, 판정은 OK지만
 * 미션을 마칠 수 없으므로 힌트를 준다. required는 그 회로판이 바라는 레벨(REQUIRED_LEVEL).
 */
export function hintFor(result: JudgeResult, switchClosed: boolean, required: Level = 1): HintKey | null {
  if (result.reason === 'OK') {
    // 작동은 하지만 회로판이 바라는 밝기(B 회로판은 레벨 2)에 못 미침 → 전지 1개만 이은 것
    return result.level < required ? 'ONE_BATTERY' : null;
  }
  if (result.reason === 'BUZZER_REVERSED' && !switchClosed) return 'SWITCH_OPEN';
  return result.reason;
}
