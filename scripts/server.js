// Server locale per provare l'app: imita GitHub Pages servendo i file sotto /spese-voce/.
// Uso: npm run serve  →  http://localhost:8080/spese-voce/
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RADICE = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORTA = Number(process.env.PORT || 8080);
const BASE = '/spese-voce/';
const TIPI = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith(BASE)) {
    res.writeHead(302, { Location: BASE });
    return res.end();
  }
  let percorso = decodeURIComponent(url.pathname.slice(BASE.length)) || 'index.html';
  if (percorso.endsWith('/')) percorso += 'index.html';
  const file = normalize(join(RADICE, percorso));
  if (!file.startsWith(RADICE) || /node_modules|\.git/.test(file)) { res.writeHead(403); return res.end(); }
  try {
    const dati = await readFile(file);
    res.writeHead(200, { 'Content-Type': TIPI[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(dati);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Non trovato');
  }
}).listen(PORTA, () => console.log(`Spese a voce: http://localhost:${PORTA}${BASE}`));
