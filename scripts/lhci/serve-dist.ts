/**
 * Lightweight static server for Lighthouse CI.
 *
 * Serves dist/ mounted at /china-history-map/ (matching GitHub Pages),
 * resolves directory paths to index.html with HTTP 200, supports HTTP Range
 * requests for .pmtiles (206 Partial Content), and applies gzip compression
 * for text/JSON/JS/CSS assets when accepted by the client.
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { createGzip } from 'node:zlib';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.pmtiles': 'application/octet-stream',
  '.pbf': 'application/x-protobuf',
  '.geojson': 'application/geo+json; charset=utf-8',
};

const COMPRESSIBLE_EXTS = new Set([
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.xml',
  '.txt',
  '.svg',
  '.geojson',
]);

function parseArgs(argv: string[]): { port: number; distDir: string; basePath: string } {
  let port = 4175;
  let distDir = resolve(process.cwd(), 'dist');
  let basePath = '/china-history-map';

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--port' && argv[i + 1]) {
      port = Number(argv[++i]);
    } else if (arg === '--dist' && argv[i + 1]) {
      distDir = resolve(argv[++i]);
    } else if (arg === '--base' && argv[i + 1]) {
      basePath = argv[++i].replace(/\/+$/, '');
    }
  }
  return { port, distDir, basePath };
}

function resolveFilePath(distDir: string, basePath: string, rawUrl: string): string | null {
  const urlPath = rawUrl.split('?')[0] ?? '/';
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }

  let relPath: string;
  if (decoded === basePath || decoded === `${basePath}/`) {
    relPath = 'index.html';
  } else if (decoded.startsWith(`${basePath}/`)) {
    relPath = decoded.slice(basePath.length + 1);
  } else if (decoded === '/robots.txt' && existsSync(join(distDir, 'robots.txt'))) {
    relPath = 'robots.txt';
  } else {
    return null;
  }

  const normalized = normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
  let fullPath = resolve(distDir, normalized);
  if (!fullPath.startsWith(distDir)) return null;

  if (existsSync(fullPath) && statSync(fullPath).isDirectory()) {
    fullPath = join(fullPath, 'index.html');
  }
  if (!existsSync(fullPath) || !statSync(fullPath).isFile()) {
    return null;
  }
  return fullPath;
}

function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  distDir: string,
  basePath: string,
): void {
  const method = req.method ?? 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  const filePath = resolveFilePath(distDir, basePath, req.url ?? '/');
  if (!filePath) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const stat = statSync(filePath);
  const ext = extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
  const cacheControl = filePath.includes(`${join('dist', 'assets')}`)
    ? 'public, max-age=31536000, immutable'
    : 'public, max-age=600';

  const rangeHeader = req.headers.range;
  if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
    const [startStr, endStr] = rangeHeader.replace(/^bytes=/, '').split('-');
    const start = startStr ? Number(startStr) : 0;
    const end = endStr ? Math.min(Number(endStr), stat.size - 1) : stat.size - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= stat.size) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return;
    }
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Type': contentType,
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': String(chunkSize),
      'Cache-Control': cacheControl,
    });
    if (method === 'HEAD') {
      res.end();
      return;
    }
    createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  const acceptEncoding = String(req.headers['accept-encoding'] ?? '');
  const useGzip = COMPRESSIBLE_EXTS.has(ext) && acceptEncoding.includes('gzip');

  if (useGzip) {
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Encoding': 'gzip',
      'Accept-Ranges': 'bytes',
      'Cache-Control': cacheControl,
      Vary: 'Accept-Encoding',
    });
    if (method === 'HEAD') {
      res.end();
      return;
    }
    createReadStream(filePath)
      .pipe(createGzip({ level: 6 }))
      .pipe(res);
    return;
  }

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': String(stat.size),
    'Accept-Ranges': 'bytes',
    'Cache-Control': cacheControl,
  });
  if (method === 'HEAD') {
    res.end();
    return;
  }
  createReadStream(filePath).pipe(res);
}

const { port, distDir, basePath } = parseArgs(process.argv.slice(2));
const server = createServer((req, res) => handleRequest(req, res, distDir, basePath));

server.listen(port, '127.0.0.1', () => {
  console.log(`LHCI_SERVER_READY http://127.0.0.1:${port}${basePath}/`);
});

function shutdown(): void {
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
