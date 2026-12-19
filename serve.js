// Tiny static server for the page.
import http from 'node:http';
import { readFile } from 'node:fs/promises';

const files = { '/': ['index.html', 'text/html'], '/src/sheet.js': ['src/sheet.js', 'text/javascript'] };
const port = Number(process.env.PORT ?? 3000);

http.createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  const entry = Object.hasOwn(files, path) && files[path];
  if (!entry) return res.writeHead(404).end('not found');
  res.writeHead(200, { 'content-type': `${entry[1]}; charset=utf-8` });
  res.end(await readFile(new URL(entry[0], import.meta.url)));
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
