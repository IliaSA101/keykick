// Встроенный HTTP-сервер для замера скорости релизной сборки dist/ под префиксом /keykick/.
// Поддерживает gzip для текстовых и векторных ресурсов, ETag/304, Cache-Control и Range для видео.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';

const PREFIX = '/keykick/';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt']);

/** Политика кэширования, близкая к GitHub Pages / CDN. */
function cacheHeader(relPath) {
  if (relPath.startsWith('assets/')) return 'public, max-age=31536000, immutable';
  if (relPath === 'index.html' || relPath === '') return 'no-cache';
  return 'public, max-age=600';
}

/**
 * Поднимает локальный сервер на 127.0.0.1:0 (свободный эфемерный порт).
 * Кэширует сжатые буферы в памяти, чтобы не тратить CPU во время прогона.
 */
export function startPerfServer(distDir) {
  const cache = new Map();

  function loadEntry(filePath, relPath) {
    const hit = cache.get(filePath);
    if (hit) return hit;
    const raw = readFileSync(filePath);
    const ext = extname(filePath).toLowerCase();
    const mime = MIME[ext] ?? 'application/octet-stream';
    const gz = COMPRESSIBLE.has(ext) ? gzipSync(raw, { level: 6 }) : null;
    const etag = `"${createHash('sha1').update(raw).digest('hex').slice(0, 16)}"`;
    const entry = { raw, gz, mime, etag, cacheControl: cacheHeader(relPath) };
    cache.set(filePath, entry);
    return entry;
  }

  const server = createServer((req, res) => {
    const rawUrl = (req.url ?? '/').split('?')[0];
    let pathName;
    try {
      pathName = decodeURIComponent(rawUrl);
    } catch {
      res.writeHead(400).end();
      return;
    }

    if (pathName === '/keykick') {
      res.writeHead(301, { Location: PREFIX }).end();
      return;
    }
    if (!pathName.startsWith(PREFIX)) {
      res.writeHead(404).end('Not found');
      return;
    }

    let relPath = pathName.slice(PREFIX.length);
    let filePath = normalize(join(distDir, relPath));
    if (!filePath.startsWith(distDir)) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    if (existsSync(filePath) && statSync(filePath).isDirectory()) {
      filePath = join(filePath, 'index.html');
      relPath = relPath ? `${relPath.replace(/\/$/, '')}/index.html` : 'index.html';
    }
    if (!existsSync(filePath)) {
      res.writeHead(404).end('Not found');
      return;
    }

    const entry = loadEntry(filePath, relPath.replace(/\\/g, '/'));
    const headers = {
      'Content-Type': entry.mime,
      'Cache-Control': entry.cacheControl,
      ETag: entry.etag,
      Vary: 'Accept-Encoding',
      'Accept-Ranges': 'bytes',
    };

    if (req.headers['if-none-match'] === entry.etag) {
      res.writeHead(304, headers).end();
      return;
    }

    const range = req.headers.range;
    if (range && !entry.gz) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (m) {
        const total = entry.raw.length;
        const start = m[1] ? Number(m[1]) : 0;
        const end = m[2] ? Math.min(Number(m[2]), total - 1) : total - 1;
        if (start <= end && start < total) {
          const chunk = entry.raw.subarray(start, end + 1);
          res.writeHead(206, {
            ...headers,
            'Content-Range': `bytes ${start}-${end}/${total}`,
            'Content-Length': String(chunk.length),
          });
          res.end(chunk);
          return;
        }
      }
    }

    const accept = String(req.headers['accept-encoding'] ?? '');
    if (entry.gz && accept.includes('gzip')) {
      res.writeHead(200, {
        ...headers,
        'Content-Encoding': 'gzip',
        'Content-Length': String(entry.gz.length),
      });
      res.end(entry.gz);
      return;
    }

    res.writeHead(200, {
      ...headers,
      'Content-Length': String(entry.raw.length),
    });
    res.end(entry.raw);
  });

  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      ok({
        server,
        port,
        baseUrl: `http://127.0.0.1:${port}${PREFIX}`,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}
