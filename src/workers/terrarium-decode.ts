/**
 * Terrarium encoding (Mapbox / AWS / Mapterhorn): elev = R*256 + G + B/256 − 32768.
 * Pure helpers shared by the worker and unit tests — no DOM.
 */

export function decodeTerrariumRgb(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768;
}

/** Web-mercator tile x/y/pixel for lng/lat at integer zoom (tileSize 256 or 512). */
export function lngLatToTilePixel(
  lng: number,
  lat: number,
  zoom: number,
  tileSize: number,
): { x: number; y: number; pixelX: number; pixelY: number } {
  const z = Math.min(Math.max(0, Math.floor(zoom)), 22);
  const n = 2 ** z;
  const xMerc = ((lng + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const yMerc = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  const x = Math.floor(xMerc);
  const y = Math.floor(yMerc);
  const pixelX = Math.min(tileSize - 1, Math.max(0, Math.floor((xMerc - x) * tileSize)));
  const pixelY = Math.min(tileSize - 1, Math.max(0, Math.floor((yMerc - y) * tileSize)));
  return { x, y, pixelX, pixelY };
}

export function terrariumTileUrl(template: string, z: number, x: number, y: number): string {
  return template.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));
}
