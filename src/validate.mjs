// Checks extracted games against meta/games.csv. Usage: node src/validate.mjs [seriesId ...]
import process from 'node:process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SET_DIR } from './sets.mjs';
import { readTable } from './io.mjs';

export function compareGame(parsed, row) {
  const issues = [];
  if (!parsed) return ['game missing from feed'];
  if (!row) return ['game missing from meta/games.csv'];
  if (parsed.map !== row.map) issues.push(`map ${parsed.map} != ${row.map}`);
  if ((parsed.winner ?? '') !== row.winner_team_id) issues.push(`winner ${parsed.winner} != ${row.winner_team_id}`);
  if (String(parsed.sessionValid) !== row.session_valid.toLowerCase()) issues.push('session_valid differs');
  for (const n of [1, 2]) {
    const t = parsed.teams.find(x => x.id === row[`team${n}_id`]);
    const score = Number(row[`team${n}_score`]);
    if (t?.score !== score) issues.push(`team${n} score ${t?.score} != ${score}`);
    const won = parsed.rounds.filter(r => r.winner === row[`team${n}_id`]).length;
    if (won !== score) issues.push(`team${n} usable rounds won ${won} != ${score}`);
  }
  if (parsed.rounds.some(r => !r.winnerAgrees)) issues.push('stream winner disagrees with final state');
  return issues;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = SET_DIR;
  const only = process.argv.slice(2);
  const ids = only.length ? only : fs.readdirSync(dir).map(f => f.replace('.json', ''));
  const rows = readTable('meta/games.csv').filter(r => r.title === 'val' && ids.includes(r.series_id));
  const parsed = ids.flatMap(id => JSON.parse(fs.readFileSync(path.join(dir, `${id}.json`))).games);
  const key = (s, sess, g) => `${s}|${sess}|${g}`;
  const byKey = new Map(parsed.map(g => [key(g.seriesId, g.session, g.gameId), g]));
  const seen = new Set();
  let clean = 0;
  for (const r of rows) {
    const k = key(r.series_id, r.session, r.game_id);
    seen.add(k);
    const issues = compareGame(byKey.get(k), r);
    if (issues.length) console.log(`${r.series_id} game ${r.game_number} ${r.map}: ${issues.join('; ')}`); else clean++;
    if (only.length) console.log(`${r.map} ${r.team1_name} ${r.team1_score}-${r.team2_score} ${r.team2_name}: ${issues.length ? 'MISMATCH' : 'ok'}, ${byKey.get(k)?.rounds.length} rounds, ${byKey.get(k)?.rounds.filter(x => x.plant).length} plants`);
  }
  for (const k of byKey.keys()) if (!seen.has(k)) console.log(`extra game ${k}`);
  console.log(`${clean}/${rows.length} games match maps, winners, scores and round-by-round results`);
}
