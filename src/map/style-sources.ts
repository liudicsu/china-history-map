import type { StyleSpecification } from 'maplibre-gl';
import { BASELINE_SOURCE_LAYERS } from './style';

/** DEM 允许清单（DESIGN §17 H1）。 */
export const DEM_ALLOWLIST = [
  'https://tiles.mapterhorn.com/',
  'https://s3.amazonaws.com/elevation-tiles-prod/',
] as const;

const PMTILES_PREFIX = 'pmtiles://';

function parseAbsoluteUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function isSameOriginPmtiles(
  value: string,
  appOrigin: string,
  requirePmtilesExtension = true,
): boolean {
  if (!value.startsWith(PMTILES_PREFIX)) return false;
  const inner = parseAbsoluteUrl(value.slice(PMTILES_PREFIX.length));
  if (!inner) return false;
  if (inner.origin !== appOrigin) return false;
  return !requirePmtilesExtension || inner.pathname.endsWith('.pmtiles');
}

function isSameOriginAbsolute(value: string, appOrigin: string): boolean {
  const url = parseAbsoluteUrl(value);
  return url !== null && url.origin === appOrigin;
}

function isAllowedDemTile(tile: unknown): boolean {
  if (typeof tile !== 'string') return false;
  const normalised = parseAbsoluteUrl(tile.replaceAll('{', '%7B').replaceAll('}', '%7D'));
  if (!normalised) return false;
  return DEM_ALLOWLIST.some((prefix) => normalised.href.startsWith(prefix));
}

function checkSameOriginAsset(
  value: string,
  appOrigin: string,
  label: string,
  errors: string[],
): void {
  if (!isSameOriginAbsolute(value, appOrigin)) {
    errors.push(`${label} 必须是同源绝对 URL`);
  }
}

/**
 * 检查 style 的 source 是否满足同源与 DEM 白名单要求
 * （DESIGN §17 C3 + H1）。返回中文错误信息，不抛异常。
 */
export function checkStyleSources(style: StyleSpecification, appOrigin: string): string[] {
  const errors: string[] = [];

  for (const [id, source] of Object.entries(style.sources ?? {})) {
    const record = source as { type?: unknown; url?: unknown; tiles?: unknown };
    const type = record.type;

    if (type === 'vector') {
      if (Array.isArray(record.tiles)) {
        errors.push(`vector 来源 "${id}" 不得使用 tiles，必须使用 pmtiles:// URL`);
      }
      if (typeof record.url !== 'string') {
        errors.push(`vector 来源 "${id}" 缺少 pmtiles:// URL`);
      } else if (!isSameOriginPmtiles(record.url, appOrigin)) {
        errors.push(`vector 来源 "${id}" 的 url 必须是同源绝对 pmtiles://…pmtiles URL`);
      }
      continue;
    }

    if (type === 'raster-dem') {
      const hasUrl = typeof record.url === 'string';
      const hasTiles = Array.isArray(record.tiles) && record.tiles.length > 0;

      if (hasUrl) {
        if (!isSameOriginPmtiles(record.url as string, appOrigin, false)) {
          errors.push(`raster-dem 来源 "${id}" 的 url 必须是同源绝对 pmtiles:// URL`);
        }
      }

      if (hasTiles) {
        const allowed = (record.tiles as unknown[]).every(isAllowedDemTile);
        if (!allowed) {
          errors.push(`raster-dem 来源 "${id}" 的 tiles 必须全部以 DEM 白名单前缀开头`);
        }
      }

      if (!hasUrl && !hasTiles) {
        errors.push(`raster-dem 来源 "${id}" 必须提供同源 pmtiles:// url 或白名单 tiles`);
      }
      continue;
    }

    const label = typeof type === 'string' ? type : '未知';
    errors.push(`来源 "${id}" 的类型 ${label} 不受支持；仅允许 vector 与 raster-dem`);
  }

  if (style.glyphs !== undefined) {
    checkSameOriginAsset(style.glyphs, appOrigin, 'glyphs', errors);
  }

  if (style.sprite !== undefined) {
    if (Array.isArray(style.sprite)) {
      for (const entry of style.sprite) {
        checkSameOriginAsset(entry.url, appOrigin, 'sprite', errors);
      }
    } else {
      checkSameOriginAsset(style.sprite, appOrigin, 'sprite', errors);
    }
  }

  return errors;
}

function isVectorSource(style: StyleSpecification, sourceId: string | undefined): boolean {
  if (!sourceId) return false;
  const source = style.sources?.[sourceId] as { type?: unknown } | undefined;
  return source?.type === 'vector';
}

/**
 * 检查 fill / fill-extrusion 图层是否把基线来源图层当作陆地填充。
 * 返回中文错误信息，不抛异常。
 */
export function checkStyleFills(style: StyleSpecification): string[] {
  const errors: string[] = [];
  const baselineSourceLayers = new Set<string>(BASELINE_SOURCE_LAYERS);

  for (const layer of style.layers ?? []) {
    if (layer.type !== 'fill' && layer.type !== 'fill-extrusion') continue;

    const sourceLayer = layer['source-layer'];
    if (typeof sourceLayer === 'string') {
      if (baselineSourceLayers.has(sourceLayer)) {
        errors.push(
          `图层 "${layer.id}" 不得以 fill 填充基线来源图层 ${sourceLayer}（领海基线不是陆地）`,
        );
      }
      continue;
    }

    if (isVectorSource(style, layer.source)) {
      errors.push(`图层 "${layer.id}" 为 vector fill 却未声明 source-layer`);
    }
  }

  return errors;
}
