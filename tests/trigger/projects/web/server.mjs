import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatPrice } from './app.js';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PORT = Number(process.env.PORT) || 4173;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

export function orderTotal(prices) {
  const cents = prices.reduce((sum, price) => sum + price, 0);
  return formatPrice(cents);
}

export function createStaticServer() {
  return createServer(async (request, response) => {
    if (request.url === '/api/total') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ total: orderTotal([1450, 1300]) }));
      return;
    }

    let name = 'index.html';
    try {
      const pathname = new URL(request.url, 'http://localhost').pathname;
      name = normalize(decodeURIComponent(pathname)).replace(/^[/\\]+/, '') || 'index.html';
    } catch {
      response.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Bad request');
      return;
    }

    if (name.split(/[/\\]/).includes('..')) {
      response.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Forbidden');
      return;
    }

    try {
      const body = await readFile(join(ROOT, name));
      response.writeHead(200, { 'content-type': TYPES[extname(name)] ?? 'application/octet-stream' });
      response.end(body);
    } catch {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Not found');
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  createStaticServer().listen(PORT, () => {
    console.log(`Harborlight Coffee is running at http://localhost:${PORT}`);
  });
}
