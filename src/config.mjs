import process from 'node:process';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

export const PROJECT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// The licensed data lives outside the project. Never copy it in here.
export const DATA_DIR = process.env.STL_DATA_DIR ?? path.join(os.homedir(), 'stl-hackathon-2026-grid-starter');
export const DERIVED_DIR = path.join(PROJECT_DIR, 'derived');
export const TEAM_ID = '53638'; // Made In Brazil (MIBR GC)
// GRID invalidated this series: it holds no match data.
export const EXCLUDED_SERIES = new Set(['2855902']);
// The official data repository, at the version Tell was built with.
export const DATA_REPO = 'cloud9esports/stl-hackathon-2026-grid-starter';
export const DATA_COMMIT = 'af2355877299e99b27e247951415e6fb5a40fc82';
