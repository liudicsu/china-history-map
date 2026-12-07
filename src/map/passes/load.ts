/** TR-174：加载关隘预设 bundle（public/data/core/passes.json）。 */
export const PASSES_PATH = 'data/core/passes.json';

export type PassCameraPreset = {
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
};

export type PassRecord = {
  id: string;
  type: 'pass';
  name: string;
  cameraPreset: PassCameraPreset;
  profileLine: [number, number][];
  annotations?: { at: number; text: string }[];
  versions: { from: number; to: number; lng: number; lat: number; note?: string }[];
  whyHere: unknown[];
  battles: string[];
};

export type PassesBundle = { passes: PassRecord[] };

export async function loadPasses(
  baseHref: string,
  fetchImpl: typeof fetch = fetch,
): Promise<PassRecord[]> {
  const url = new URL(PASSES_PATH, baseHref).toString();
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`关隘加载失败（${PASSES_PATH}）HTTP ${res.status}`);
  const body: unknown = await res.json();
  if (typeof body !== 'object' || body === null || !Array.isArray((body as PassesBundle).passes)) {
    throw new Error(`关隘加载失败（${PASSES_PATH}）：根对象须含 passes 数组`);
  }
  return (body as PassesBundle).passes;
}

export function findPass(passes: readonly PassRecord[], id: string): PassRecord | null {
  return passes.find((pass) => pass.id === id) ?? null;
}
