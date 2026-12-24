// Gets public map callout coordinates from valorant-api.com (unofficial) into derived/ (git-ignored).
import fs from 'node:fs';
import path from 'node:path';
import { DERIVED_DIR } from './config.mjs';

const res = await fetch('https://valorant-api.com/v1/maps');
if (!res.ok) throw new Error(`valorant-api.com answered ${res.status}`);
const maps = (await res.json()).data.filter(m => m.callouts).map(m => ({
  map: m.displayName.toLowerCase(),
  callouts: m.callouts.map(c => ({ zone: c.superRegionName, name: c.regionName, x: c.location.x, y: c.location.y })),
}));
fs.mkdirSync(DERIVED_DIR, { recursive: true });
fs.writeFileSync(path.join(DERIVED_DIR, 'callouts.json'), JSON.stringify(maps));
console.log(`${maps.length} maps saved`);
