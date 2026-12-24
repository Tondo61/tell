import fs from 'node:fs';
import path from 'node:path';
import { DERIVED_DIR } from './config.mjs';

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function loadCallouts() {
  const maps = JSON.parse(fs.readFileSync(path.join(DERIVED_DIR, 'callouts.json'), 'utf8'));
  return new Map(maps.map(m => [m.map, m.callouts]));
}

/** Super-region (A, B, C, Mid, Attacker Side, Defender Side) of the nearest callout. */
export function zoneOf(pos, callouts) {
  if (!pos || pos.x == null) return null;
  return callouts.reduce((best, c) => (!best || dist(c, pos) < dist(best, pos) ? c : best), null).zone;
}

/** Plant site: nearest "Site" callout. */
export function siteOf(pos, callouts) {
  return zoneOf(pos, callouts.filter(c => c.name === 'Site'));
}
