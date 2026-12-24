import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import readline from 'node:readline';
import { DATA_DIR } from './config.mjs';

export async function* readJsonlZst(file) {
  const input = fs.createReadStream(file).pipe(zlib.createZstdDecompress());
  for await (const line of readline.createInterface({ input, crlfDelay: Infinity })) {
    if (line) yield JSON.parse(line);
  }
}

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (c !== '\r') cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  const [header, ...body] = rows;
  header[0] = header[0].replace(/^\uFEFF/, '');
  return body.map(r => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}

export const readTable = rel => parseCsv(fs.readFileSync(path.join(DATA_DIR, rel), 'utf8'));
