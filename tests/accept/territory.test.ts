import { describe, it } from 'vitest';

describe('@m1 territory acceptance', () => {
  // 当 PR10 落地疆域数据后，此 todo 变为真实断言：expect(validateTerritory(undefined, { strictCoverage: true }).filter(e => e.level === 'error')).toEqual([])
  it.todo(
    '@m1 疆域层非空，validateTerritory(ROOT_DIR, { strictCoverage: true }) 无 error：907–1279 逐年覆盖以 ERROR 模式通过（PR10）',
  );

  it.todo('@m1 t=920 有晋、岐（PR8）');
  it.todo('@m1 t=944 有殷与闽两个政权（PR8）');
  it.todo('@m1 t=960 有北宋、无后周（PR8/PR9）');
  it.todo('@m1 t=1095 有大中国、无大理（PR9）');
  it.todo('@m1 t=1127 无北宋，有南宋（1127 年五月起）与金（PR9）');
  it.todo('@m1 t=1127 有张邦昌楚且带 subYear 角标（PR9）');
  it.todo('@m1 t=1130 有刘豫齐（PR9）');
  it.todo('@m1 t=1207 有吴曦蜀（subYear 角标）（PR9）');
  it.todo('@m1 t=1234 无金（PR9）');
  it.todo('@m1 t=1278 有南宋与元（PR9）');
  it.todo('@m1 t=1279 无南宋、有元（PR9）');
});
