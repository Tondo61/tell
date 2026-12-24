// Makes the copy of the page to put online. Usage: npm run hosted
// Output: derived/hosted/, a folder of static files. Nothing is uploaded.
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { DERIVED_DIR, PROJECT_DIR } from './config.mjs';

const FILES = ['index.html', 'app.js', 'logic.js', 'style.css', 'icon.svg'];
const source = path.join(DERIVED_DIR, 'app.json'), out = path.join(DERIVED_DIR, 'hosted');
if (!fs.existsSync(source)) {
  console.error('No page data yet. Run "npm run build" first.');
  process.exit(1);
}
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'data'), { recursive: true });
for (const f of FILES) fs.copyFileSync(path.join(PROJECT_DIR, 'web', f), path.join(out, f));
fs.copyFileSync(source, path.join(out, 'data', 'app.json'));
console.log(`Ready in ${out}: ${FILES.length + 1} files. Nothing was uploaded.\nTry it first: node src/serve.mjs derived/hosted`);
