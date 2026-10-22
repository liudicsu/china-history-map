import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function run(command: string, timeout: number) {
  try {
    const stdout = execSync(command, {
      cwd: process.cwd(),
      encoding: 'utf8',
      stdio: 'pipe',
      timeout,
      maxBuffer: 32 * 1024 * 1024,
    });
    return { status: 0, stdout, stderr: '' };
  } catch (error) {
    const failure = error as {
      status?: number | null;
      stdout?: string | Buffer;
      stderr?: string | Buffer;
      message?: string;
    };
    return {
      status: failure.status ?? 1,
      stdout: failure.stdout?.toString() ?? '',
      stderr: failure.stderr?.toString() ?? failure.message ?? '',
    };
  }
}

describe('@m0 repository checks', () => {
  it('@m0 npm run check exits successfully', () => {
    const result = run('npm run check', 600_000);

    if (result.status !== 0) {
      console.error(result.stdout);
      console.error(result.stderr);
    }

    expect(result.status).toBe(0);
  }, 600_000);

  it('@m0 setup-tools check reports all tools installed', () => {
    const result = run('bash scripts/setup-tools.sh --check', 180_000);

    if (result.status !== 0) {
      console.error(result.stdout);
      console.error(result.stderr);
    }

    expect(
      result.status,
      `setup-tools.sh --check failed — 先运行 bash scripts/setup-tools.sh\n${result.stdout}\n${result.stderr}`,
    ).toBe(0);
    expect(result.stdout).toContain('tippecanoe');
  }, 180_000);

  it('@m0 setup-tools check fails on a pinned-version mismatch and tells you to run setup-tools.sh', () => {
    const result = run('TIPPECANOE_VERSION=0.0.0 bash scripts/setup-tools.sh --check', 180_000);
    expect(result.status).not.toBe(0);
    expect(result.stdout).toContain('VERSION MISMATCH');
    expect(result.stderr).toContain('先运行 bash scripts/setup-tools.sh');
  }, 180_000);

  it('@m0 setup-tools check fails when the GDAL major.minor pin does not match', () => {
    const result = run('GDAL_MAJOR_MINOR=0.0 bash scripts/setup-tools.sh --check', 180_000);
    expect(result.status).not.toBe(0);
    expect(result.stdout).toContain('VERSION MISMATCH');
    expect(result.stdout).toContain('expected GDAL 0.0');
  }, 180_000);

  it('@m0 setup-tools check rejects an unknown platform unless pins are overridden', () => {
    const unknown = resolve(process.cwd(), 'tests/fixtures/os-release/unknown');
    const result = run(
      `OS_RELEASE_FILE="${unknown}" bash scripts/setup-tools.sh --check`,
      180_000,
    );
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('无法识别平台');
    expect(result.stderr).toContain('GDAL_MAJOR_MINOR');
  }, 180_000);
});
