/**
 * Pure helpers for PMTiles Range request caching in Cache Storage (M6 6.4).
 *
 * Cache Storage forbids `cache.put()` with HTTP 206 Partial Content responses
 * (throws TypeError). We therefore:
 *   1. Normalize cache keys by URL + byte range.
 *   2. Wrap response bytes as HTTP 200 OK with metadata headers for Cache Storage.
 *   3. Re-assemble standard HTTP 206 Partial Content responses on cache hit with
 *      exact Content-Range, Content-Length, and Accept-Ranges: bytes headers.
 */

export const CHM_RANGE_PARAM = '__chm_range';
export const HDR_ORIGINAL_STATUS = 'x-chm-original-status';
export const HDR_CONTENT_RANGE = 'x-chm-content-range';
export const HDR_RANGE_START = 'x-chm-range-start';
export const HDR_TOTAL_SIZE = 'x-chm-total-size';
export const HDR_BYTE_LENGTH = 'x-chm-byte-length';
export const HDR_ETAG = 'x-chm-etag';
export const HDR_LAST_MODIFIED = 'x-chm-last-modified';

export type ByteRange = {
  start: number;
  end: number | null;
};

export type ContentRangeInfo = {
  start: number;
  end: number;
  total: number;
};

export function isPmtilesUrl(input: string | URL): boolean {
  try {
    // 只判断路径是否以 .pmtiles 结尾：去掉 query / hash 后比较，相对路径无需借助占位 base URL 解析。
    const path = typeof input === 'string' ? (input.split(/[?#]/, 1)[0] ?? '') : input.pathname;
    return path.toLowerCase().endsWith('.pmtiles');
  } catch {
    return false;
  }
}

/**
 * Parse a single byte range header (`bytes=start-end` or `bytes=start-`).
 * Returns null for missing, multi-range, suffix-only, or malformed headers.
 */
export function parseByteRange(rangeHeader: string | null | undefined): ByteRange | null {
  if (!rangeHeader) return null;
  const trimmed = rangeHeader.trim();
  const match = /^bytes=(\d+)-(\d*)$/i.exec(trimmed);
  if (!match) return null;
  const start = Number(match[1]);
  const end = match[2].length > 0 ? Number(match[2]) : null;
  if (!Number.isSafeInteger(start) || start < 0) return null;
  if (end !== null && (!Number.isSafeInteger(end) || end < start)) return null;
  return { start, end };
}

export function parseContentRange(header: string | null | undefined): ContentRangeInfo | null {
  if (!header) return null;
  const match = /^bytes\s+(\d+)-(\d+)\/(\d+)$/i.exec(header.trim());
  if (!match) return null;
  const start = Number(match[1]);
  const end = Number(match[2]);
  const total = Number(match[3]);
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    !Number.isSafeInteger(total) ||
    start < 0 ||
    end < start ||
    total <= end
  ) {
    return null;
  }
  return { start, end, total };
}

/**
 * Normalize a PMTiles request URL + Range header into a deterministic cache key URL.
 */
export function normalizePmtilesCacheKey(
  requestUrl: string,
  rangeHeader: string | null | undefined,
): string {
  const url = new URL(requestUrl);
  url.hash = '';
  url.searchParams.delete(CHM_RANGE_PARAM);
  const parsed = parseByteRange(rangeHeader);
  if (parsed) {
    const token = parsed.end !== null ? `${parsed.start}-${parsed.end}` : `${parsed.start}-`;
    url.searchParams.set(CHM_RANGE_PARAM, token);
  }
  return url.href;
}

/**
 * Wrap an upstream 200 or 206 PMTiles response into a 200 OK Response safe for Cache.put().
 */
export function wrapPmtilesResponseForCache(
  upstream: Response,
  bodyBytes: ArrayBuffer,
  rangeHeader: string | null | undefined,
): Response {
  const headers = new Headers();
  headers.set('content-type', upstream.headers.get('content-type') || 'application/octet-stream');
  headers.set('accept-ranges', 'bytes');
  headers.set(HDR_ORIGINAL_STATUS, String(upstream.status));
  headers.set(HDR_BYTE_LENGTH, String(bodyBytes.byteLength));

  const etag = upstream.headers.get('etag');
  if (etag) headers.set(HDR_ETAG, etag);
  const lastModified = upstream.headers.get('last-modified');
  if (lastModified) headers.set(HDR_LAST_MODIFIED, lastModified);

  const crHeader = upstream.headers.get('content-range');
  const parsedCr = parseContentRange(crHeader);
  if (parsedCr) {
    headers.set(HDR_CONTENT_RANGE, `bytes ${parsedCr.start}-${parsedCr.end}/${parsedCr.total}`);
    headers.set(HDR_RANGE_START, String(parsedCr.start));
    headers.set(HDR_TOTAL_SIZE, String(parsedCr.total));
  } else {
    const reqRange = parseByteRange(rangeHeader);
    if (upstream.status === 206 && reqRange) {
      const end = reqRange.start + Math.max(0, bodyBytes.byteLength - 1);
      const total = end + 1;
      headers.set(HDR_CONTENT_RANGE, `bytes ${reqRange.start}-${end}/${total}`);
      headers.set(HDR_RANGE_START, String(reqRange.start));
      headers.set(HDR_TOTAL_SIZE, String(total));
    } else {
      headers.set(HDR_RANGE_START, '0');
      headers.set(HDR_TOTAL_SIZE, String(bodyBytes.byteLength));
    }
  }

  return new Response(bodyBytes, {
    status: 200,
    statusText: 'OK',
    headers,
  });
}

/**
 * Re-assemble an HTTP 206 Partial Content (or 200 OK for non-Range requests)
 * from a 200-wrapped Cache Storage entry.
 */
export async function buildPmtilesResponseFromCache(
  cached: Response,
  rangeHeader: string | null | undefined,
): Promise<Response> {
  const buf = await cached.arrayBuffer();
  const contentType = cached.headers.get('content-type') || 'application/octet-stream';
  const etag = cached.headers.get(HDR_ETAG);
  const lastModified = cached.headers.get(HDR_LAST_MODIFIED);

  const baseHeaders = new Headers();
  baseHeaders.set('content-type', contentType);
  baseHeaders.set('accept-ranges', 'bytes');
  if (etag) baseHeaders.set('etag', etag);
  if (lastModified) baseHeaders.set('last-modified', lastModified);

  if (!rangeHeader) {
    baseHeaders.set('content-length', String(buf.byteLength));
    return new Response(buf, { status: 200, statusText: 'OK', headers: baseHeaders });
  }

  const reqRange = parseByteRange(rangeHeader);
  if (!reqRange) {
    return new Response(null, {
      status: 416,
      statusText: 'Range Not Satisfiable',
      headers: baseHeaders,
    });
  }

  const cachedStart = Number(cached.headers.get(HDR_RANGE_START) ?? '0');
  const totalSize = Number(cached.headers.get(HDR_TOTAL_SIZE) ?? String(buf.byteLength));
  if (!Number.isSafeInteger(cachedStart) || !Number.isSafeInteger(totalSize) || totalSize <= 0) {
    return new Response(null, {
      status: 416,
      statusText: 'Range Not Satisfiable',
      headers: baseHeaders,
    });
  }

  const actualEnd = reqRange.end !== null ? Math.min(reqRange.end, totalSize - 1) : totalSize - 1;
  const relStart = reqRange.start - cachedStart;
  const relEnd = actualEnd - cachedStart;

  if (relStart < 0 || relEnd < relStart || relEnd >= buf.byteLength) {
    baseHeaders.set('content-range', `bytes */${totalSize}`);
    return new Response(null, {
      status: 416,
      statusText: 'Range Not Satisfiable',
      headers: baseHeaders,
    });
  }

  const slice = buf.slice(relStart, relEnd + 1);
  baseHeaders.set('content-range', `bytes ${reqRange.start}-${actualEnd}/${totalSize}`);
  baseHeaders.set('content-length', String(slice.byteLength));

  return new Response(slice, {
    status: 206,
    statusText: 'Partial Content',
    headers: baseHeaders,
  });
}
