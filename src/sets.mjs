// A set is a group of series kept apart from the others. Choose it with TELL_SET.
// "series" = phase 1 (MIBR GC). "gcna" = phase 2 (Game Changers NA). "vct" = phase 3 (VCT Americas).
import process from 'node:process';
import path from 'node:path';
import { DERIVED_DIR, EXCLUDED_SERIES, TEAM_ID } from './config.mjs';
import { readTable } from './io.mjs';

export const SET = process.env.TELL_SET ?? 'series';
export const SET_DIR = path.join(DERIVED_DIR, SET);

const PICK = {
  series: () => readTable('meta/games.csv').filter(g => g.title === 'val' && [g.team1_id, g.team2_id].includes(TEAM_ID)).map(g => g.series_id),
  gcna: () => readTable('val/series.csv').filter(s => s.event.startsWith('Game Changers NA')).map(s => s.series_id),
  vct: () => readTable('val/series.csv').filter(s => s.event.startsWith('VCT Americas')).map(s => s.series_id),
};
if (!PICK[SET]) throw new Error(`unknown TELL_SET: ${SET}`);

export const seriesIds = () => [...new Set(PICK[SET]())].filter(id => !EXCLUDED_SERIES.has(id));
