import { zoneOf, siteOf } from './zones.mjs';

export const CUTOFF = 25; // signals use the first 25 s
export const MIN_LEAD = 10; // and the plant must come at least 10 s later

const SMOKE = new Set(['dark-cover', 'nebula-dissipate', 'sky-smoke', 'poison-cloud', 'toxic-screen', 'ruse', 'cove', 'high-tide']);
const RECON = new Set(['recon-bolt', 'owl-drone', 'haunt', 'stealth-drone', 'zero-point', 'trailblazer']);
const FLASH = new Set(['flashpoint', 'paranoia', 'blindside', 'flash-drive', 'curveball', 'guiding-light', 'dizzy', 'arc-rose']);
const MOVEMENT = new Set(['high-gear', 'shrouded-step', 'tailwind', 'updraft', 'blast-pack', 'light-speed', 'refract', 'gatecrash']);

/** All attacking rounds of one team in one game, with signals and outcome. `prev` runs within a half. */
export function attackRounds(game, team, callouts) {
  const out = [];
  let prev = null, lastN = null;
  for (const r of game.rounds) {
    if (r.attacker !== team) {
      prev = null;
      continue;
    }
    if (lastN !== null && r.n !== lastN + 1) prev = null; // sides changed or a round is missing
    lastN = r.n;
    if (r.rolledBack) {
      prev = null;
      continue;
    }
    const site = r.plant ? siteOf(r.plant, callouts) : null;
    out.push({
      seriesId: game.seriesId, gameId: game.gameId, map: game.map, n: r.n, won: r.winner === team,
      site, plantT: r.plant?.t ?? null, eligible: !!site && r.plant.t >= CUTOFF + MIN_LEAD,
      signals: signalsOf(r, team, game, callouts, prev),
      zones: firstZones(r, team, callouts),
    });
    if (site) prev = { site, won: r.winner === team };
  }
  return out;
}

const early = (r, team) => r.casts.filter(c => c.team === team && c.t >= 0 && c.t < CUTOFF && !MOVEMENT.has(c.ability));
const firstKill = r => r.kills.find(k => k.t >= 0 && k.t < CUTOFF && k.killerTeam !== k.victimTeam);

export function firstZones(r, team, callouts) {
  const casts = early(r, team);
  const zoneFirst = set => {
    const c = casts.find(x => !set || set.has(x.ability));
    return c ? zoneOf(c.pos, callouts) : null;
  };
  const kill = firstKill(r);
  const ours = kill && (kill.killerTeam === team ? kill.killerPos : kill.victimPos); // where our player stood
  return {
    smoke: zoneFirst(SMOKE),
    recon: zoneFirst(RECON),
    flash: zoneFirst(FLASH),
    any: zoneFirst(null),
    kill: ours ? zoneOf(ours, callouts) : null
  };
}

export function signalsOf(r, team, game, callouts, prev) {
  const s = new Set(), casts = early(r, team), first = firstZones(r, team, callouts);
  for (const k of ['smoke', 'recon', 'flash', 'any']) if (first[k]) s.add(`first ${k} cast from ${first[k]}`);
  const byAgent = new Map(), byZone = new Map();
  for (const c of casts) {
    const zone = zoneOf(c.pos, callouts), agent = game.agents[c.player]?.agent;
    if (!zone) continue;
    if (agent && !byAgent.has(agent)) byAgent.set(agent, zone);
    if (!byZone.has(zone)) byZone.set(zone, new Set());
    byZone.get(zone).add(c.player);
  }
  for (const [agent, zone] of byAgent) s.add(`${agent} first ability from ${zone}`);
  for (const [zone, players] of byZone) if (players.size >= 2) s.add(`2+ casters in ${zone}`);
  if (!casts.length) s.add('no ability by cutoff');
  if (!casts.some(c => SMOKE.has(c.ability))) s.add('no smoke by cutoff');
  const kill = firstKill(r);
  if (kill) {
    const res = kill.killerTeam === team ? 'won' : 'lost';
    s.add(`first duel ${res}`);
    if (first.kill) s.add(`first duel ${res} in ${first.kill}`);
  } else s.add('no kill by cutoff');
  const load = r.loadout?.[team];
  if (load?.value != null) s.add(`loadout ${load.value < 10000 ? 'low' : load.value < 19000 ? 'mid' : 'full'}`);
  if (load?.operators.length) s.add('Operator held');
  if (prev) {
    s.add(`last plant was ${prev.site}`);
    s.add(`last plant was ${prev.site} and ${prev.won ? 'won' : 'lost'}`);
  }
  return s;
}
