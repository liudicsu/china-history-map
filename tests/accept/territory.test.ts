import { describe, expect, it } from 'vitest';
import { validateTerritory } from '../../scripts/validate/territory';

describe('@m1 territory acceptance', () => {
  it('@m1 territory.ts passes for every year 907–1279 on repo data', () => {
    const errors = validateTerritory().filter((issue) => issue.level === 'error');
    expect(errors).toEqual([]);
  });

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
