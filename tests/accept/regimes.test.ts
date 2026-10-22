import { describe, expect, it } from 'vitest';
import { ROOT_DIR } from '../../scripts/lib/io';
import { PENDING_FILE, loadPending } from '../../scripts/lib/regimes';
import { validateRegimes } from '../../scripts/validate/regimes';

describe('@m1 regimes acceptance', () => {
  it('@m1 pending.yaml 为空（暂缓收录必须在 M1 验收前清空）', () => {
    const pending = loadPending(ROOT_DIR);

    expect(pending.issues).toEqual([]);
    expect(pending.items).toEqual([]);
  });

  it('@m1 BUILD_KIND=release 时 regimes 门禁无 pending 错误', () => {
    const issues = validateRegimes(ROOT_DIR, { env: { BUILD_KIND: 'release' } });
    expect(issues.filter((i) => i.level === 'error' && i.file === PENDING_FILE)).toEqual([]);
  });
});
