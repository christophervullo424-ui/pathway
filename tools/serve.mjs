/*
  A tiny local web server for PATHWAY, using only Node's built-in modules.
  Run: node tools/serve.mjs [port]   (default 8000), then open http://localhost:8000
  Browsers block JavaScript modules opened straight from a folder, so the
  site needs to be served like this (or with any other static server).
*/
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.env.PORT ?? process.argv[2] ?? 8000);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

async function fileFor(urlPath) {
  const clean = normalize(decodeURIComponent(urlPath.split('?')[0])).replace(/^([/\\])+/, '');
  let path = join(ROOT, clean);
  if (!path.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep) && path !== ROOT.replace(/[/\\]$/, '')) return null;
  try {
    if ((await stat(path)).isDirectory()) path = join(path, 'index.html');
    return path;
  } catch {
    return null;
  }
}

createServer(async (req, res) => {
  let path = null;
  try {
    path = await fileFor(req.url ?? '/');
  } catch {
    path = null;
  }
  let status = 200;
  let body;
  try {
    body = await readFile(path);
  } catch {
    status = 404;
    path = join(ROOT, '404.html');
    body = await readFile(path);
  }
  res.writeHead(status, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
  res.end(body);
}).listen(PORT, '127.0.0.1', () => console.log(`PATHWAY is running at http://localhost:${PORT}`));
