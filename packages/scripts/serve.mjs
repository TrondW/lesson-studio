#!/usr/bin/env node
/**
 * Lesson Studio · Zero-Dependency Local HTTP Dev Server (serve.mjs)
 *
 * Serves any static site directory with full MIME support (incl. `.mjs`, `.webp`,
 * `.m4a`, `.mp4`, `.vtt`), HTTP byte-range streaming for audio/video scrubbing,
 * CORS headers, and clean SPA/lesson routes (`/player`, `/lesson-hub`, `/quiz`,
 * `/homework`, `/watch`, `/exam` -> `<route>.html` or `<route>/index.html`).
 *
 * Usage:
 *   node packages/scripts/serve.mjs [--root <dir>] [--port <num>] [--host <addr>]
 */

import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.vtt': 'text/vtt; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.avif': 'image/avif',
  '.ktx2': 'image/ktx2',
  '.hdr': 'application/octet-stream',
  '.gltf': 'model/gltf+json',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
  '.gz': 'application/gzip',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.wasm': 'application/wasm',
  '.csv': 'text/csv; charset=utf-8',
  '.pdf': 'application/pdf',
});

function isFile(filePath) {
  try {
    return statSync(filePath).isFile();
  } catch {
    return false;
  }
}

export function resolveStaticFile(roots, pathname) {
  const clean = String(pathname || '/').replace(/^\/+/, '');
  for (const root of roots) {
    const base = join(root, clean);
    const candidates = clean === ''
      ? [join(root, 'index.html')]
      : [base, `${base}.html`, join(base, 'index.html')];
    for (const candidate of candidates) {
      if (isFile(candidate)) return candidate;
    }
  }
  return null;
}

export function createDevServer({ roots = [process.cwd()], spaFallback = false } = {}) {
  const resolvedRoots = roots.map((r) => resolve(r));

  return createServer((req, res) => {
    let pathname;
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      pathname = normalize(decodeURIComponent(url.pathname));
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Request');
      return;
    }

    if (pathname.includes('..')) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    let file = resolveStaticFile(resolvedRoots, pathname);
    if (!file && spaFallback && !extname(pathname)) {
      file = resolveStaticFile(resolvedRoots, '/index.html');
    }

    const headers = {
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
      'Accept-Ranges': 'bytes',
    };

    if (!file) {
      const notFound = resolveStaticFile(resolvedRoots, '/404.html');
      res.writeHead(404, { ...headers, 'Content-Type': 'text/html; charset=utf-8' });
      if (notFound && req.method !== 'HEAD') {
        createReadStream(notFound).pipe(res);
      } else {
        res.end('<h1>404 Not Found</h1>');
      }
      return;
    }

    const size = statSync(file).size;
    const contentType = MIME_TYPES[extname(file).toLowerCase()] || 'application/octet-stream';
    const rangeMatch = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');

    if (rangeMatch) {
      const start = rangeMatch[1] === ''
        ? Math.max(0, size - Number(rangeMatch[2]))
        : Number(rangeMatch[1]);
      const end = rangeMatch[1] !== '' && rangeMatch[2] !== ''
        ? Math.min(Number(rangeMatch[2]), size - 1)
        : size - 1;
      if (start > end || start >= size) {
        res.writeHead(416, { ...headers, 'Content-Range': `bytes */${size}` });
        res.end();
        return;
      }
      res.writeHead(206, {
        ...headers,
        'Content-Type': contentType,
        'Content-Length': end - start + 1,
        'Content-Range': `bytes ${start}-${end}/${size}`,
      });
      if (req.method === 'HEAD') res.end();
      else createReadStream(file, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      ...headers,
      'Content-Type': contentType,
      'Content-Length': size,
    });
    if (req.method === 'HEAD') res.end();
    else createReadStream(file).pipe(res);
  });
}

function parseArgs(argv) {
  const opts = {
    roots: [],
    port: Number(process.env.PORT || 8745),
    host: '127.0.0.1',
    spaFallback: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--root' && argv[i + 1]) opts.roots.push(argv[++i]);
    else if (arg === '--port' && argv[i + 1]) opts.port = Number(argv[++i]);
    else if (arg === '--host' && argv[i + 1]) opts.host = argv[++i];
    else if (arg === '--spa') opts.spaFallback = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (/^\d+$/.test(arg)) opts.port = Number(arg);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (opts.roots.length === 0) opts.roots.push(process.cwd());
  return opts;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
      console.log('Usage: node packages/scripts/serve.mjs [--root <dir>] [--port 8745] [--host 127.0.0.1] [--spa]');
      process.exit(0);
    }
    const server = createDevServer({ roots: opts.roots, spaFallback: opts.spaFallback });
    server.listen({ port: opts.port, host: opts.host, backlog: 1024 }, () => {
      console.log(`Lesson Studio dev server (${opts.roots.map((r) => resolve(r)).join(' + ')}): http://${opts.host}:${opts.port}`);
    });
  } catch (err) {
    console.error(`ERROR [serve]: ${err.message}`);
    process.exit(1);
  }
}
