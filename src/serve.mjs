// Serves the page on this machine only. Usage: npm start   (PORT to change the port)
// node src/serve.mjs derived/hosted   tries the hosted copy before it is uploaded
import process from 'node:process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DERIVED_DIR, PROJECT_DIR } from './config.mjs';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const WEB = path.join(PROJECT_DIR, 'web');

/** Only the files in web/ and the one data file can be served. */
export function fileFor(url, root = WEB) {
  const name = new URL(url, 'http://localhost').pathname;
  if (name === '/data/app.json') return root === WEB ? path.join(DERIVED_DIR, 'app.json') : path.join(root, 'data', 'app.json');
  const file = name === '/' ? 'index.html' : name.slice(1);
  return /^[\w-]+\.(html|js|css|svg)$/.test(file) ? path.join(root, file) : null;
}

export const createServer = root => http.createServer((req, res) => {
  const file = fileFor(req.url, root);
  if (!file || !fs.existsSync(file)) return res.writeHead(404).end('Not found');
  res.writeHead(200, {
    'content-type': `${TYPES[path.extname(file)]}; charset=utf-8`,
    'cache-control': 'no-store'
  });
  fs.createReadStream(file).pipe(res);
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.argv[2] && path.resolve(process.argv[2]);
  if (!fs.existsSync(root ? path.join(root, 'index.html') : path.join(DERIVED_DIR, 'app.json'))) {
    console.error('No page data yet. Run "npm run build" first (see README.md).');
    process.exit(1);
  }
  const port = Number(process.env.PORT ?? 4173);
  createServer(root).listen(port, '127.0.0.1', () => console.log(`Tell is running at http://localhost:${port}`));
}
