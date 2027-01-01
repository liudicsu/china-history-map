/**
 * TR-227 P1-1：模式切换（mode-actions）与深链示例（deep-link-intent）首次懒加载期间的请求序号。
 * 两者共用同一个单调递增序号：任何新的用户意图（再次点击模式、打开课程、关闭面板、浏览器前进/后退）
 * 都会推进序号，迟到的过期异步回调据此被丢弃，不会覆写用户更新后的意图。
 */
let intentSeq = 0;

/** 开始一次新的意图，返回该意图的序号。 */
export function beginIntent(): number {
  intentSeq += 1;
  return intentSeq;
}

/** 同步发生的竞争操作（开课、关闭、返回等）推进序号，使仍在等待的异步意图过期。 */
export function invalidateIntent(): void {
  intentSeq += 1;
}

/** 该序号是否仍是最新意图。 */
export function isCurrentIntent(token: number): boolean {
  return token === intentSeq;
}
