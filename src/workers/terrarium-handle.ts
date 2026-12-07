/**
 * Worker-side terrarium elevation sampling (DESIGN §10).
 * Fetches allowlisted DEM tile URLs only — never invents hosts.
 */
import { decodeTerrariumRgb, lngLatToTilePixel, terrariumTileUrl } from './terrarium-decode';

export type TerrariumPoint = { lng: number; lat: number };

export type TerrariumWorkerRequest = {
  type: 'sample';
  id: number;
  points: TerrariumPoint[];
  /** Ordered tile templates (Mapterhorn then AWS). */
  templates: { url: string; tileSize: number; maxzoom: number }[];
};

export type TerrariumWorkerResponse =
  | { type: 'sample'; id: number; elevations: (number | null)[]; providerIndex: number }
  | { type: 'error'; id: number; message: string };

export type TerrariumPost = (message: TerrariumWorkerResponse) => void;

type TileKey = string;

async function readPixel(
  template: { url: string; tileSize: number; maxzoom: number },
  lng: number,
  lat: number,
  cache: Map<TileKey, ImageData | null>,
): Promise<number | null> {
  const z = template.maxzoom;
  const { x, y, pixelX, pixelY } = lngLatToTilePixel(lng, lat, z, template.tileSize);
  const key = `${template.url}|${z}/${x}/${y}`;
  let image = cache.get(key);
  if (image === undefined) {
    const url = terrariumTileUrl(template.url, z, x, y);
    try {
      const res = await fetch(url);
      if (!res.ok) {
        cache.set(key, null);
        return null;
      }
      const blob = await res.blob();
      const bitmap = await createImageBitmap(blob);
      const canvas = new OffscreenCanvas(template.tileSize, template.tileSize);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        cache.set(key, null);
        bitmap.close();
        return null;
      }
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      image = ctx.getImageData(0, 0, template.tileSize, template.tileSize);
      cache.set(key, image);
    } catch {
      cache.set(key, null);
      return null;
    }
  }
  if (!image) return null;
  const idx = (pixelY * template.tileSize + pixelX) * 4;
  const r = image.data[idx]!;
  const g = image.data[idx + 1]!;
  const b = image.data[idx + 2]!;
  return decodeTerrariumRgb(r, g, b);
}

export function createTerrariumHandler(
  post: TerrariumPost,
): (request: TerrariumWorkerRequest) => void {
  return (request: TerrariumWorkerRequest) => {
    if (request.type !== 'sample') return;
    void (async () => {
      try {
        let providerIndex = -1;
        let elevations: (number | null)[] = request.points.map(() => null);
        for (let t = 0; t < request.templates.length; t++) {
          const template = request.templates[t]!;
          const cache = new Map<TileKey, ImageData | null>();
          const next: (number | null)[] = [];
          let ok = 0;
          for (const p of request.points) {
            const elev = await readPixel(template, p.lng, p.lat, cache);
            next.push(elev);
            if (elev !== null && Number.isFinite(elev)) ok += 1;
          }
          elevations = next;
          providerIndex = t;
          if (ok > 0) break;
        }
        post({ type: 'sample', id: request.id, elevations, providerIndex });
      } catch (error) {
        post({
          type: 'error',
          id: request.id,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    })();
  };
}
