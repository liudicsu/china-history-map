/** §17 C4：剖面/读数取整 20 m，并标「示意」。 */

export const ELEVATION_QUANTUM_M = 20;

export function roundElevationM(meters: number): number {
  return Math.round(meters / ELEVATION_QUANTUM_M) * ELEVATION_QUANTUM_M;
}

export function formatElevationLabel(meters: number): string {
  const rounded = roundElevationM(meters);
  return `${rounded} m（示意）`;
}
