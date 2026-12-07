/** TR-174：`sel=pass:jianmen` 深链（TASKS 4.3 🤖）。 */
import { withQueryParams } from '../url';

const PASS_SEL = /^pass:[a-z0-9-]+$/;

export function parsePassSelParam(search: string): string | null {
  const raw = new URLSearchParams(search).get('sel')?.trim() ?? '';
  if (!raw || !PASS_SEL.test(raw)) return null;
  return raw;
}

export function withPassSelParam(search: string, passId: string | null): string {
  const trimmed = passId?.trim() ?? '';
  return withQueryParams(search, { sel: trimmed === '' ? null : trimmed });
}

/** Optional pitch override `p=60` used with pass presets. */
export function parsePitchParam(search: string): number | null {
  const raw = new URLSearchParams(search).get('p')?.trim() ?? '';
  if (!/^\d+(\.\d+)?$/.test(raw)) return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > 85) return null;
  return value;
}
