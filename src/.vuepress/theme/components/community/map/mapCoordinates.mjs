import { S5_MAP_WIDTH, S5_MAP_HEIGHT } from '../../../../../shared/mapRelease.mjs';

// Match a whole shortcut or the map's #tile-x,y hash. Numbers embedded in
// release dates, scene titles and other text are never tile coordinates.
const coordinates = /^(?:#?tile(?:-|\s*[#:,]?\s*))?(\d{1,3})(?:\s*,\s*|\s+)(\d{1,3})$/i;

export function parseTileQuery(value) {
  const match = coordinates.exec(String(value ?? '').trim());
  if (!match) return null;
  const x = Number(match[1]);
  const y = Number(match[2]);
  return x < S5_MAP_WIDTH && y < S5_MAP_HEIGHT ? { key: `${x},${y}` } : null;
}

export function tileQueryError(value) {
  const input = String(value ?? '').trim();
  if (parseTileQuery(input)) return '';
  if (!/^(?:#?tile[\s#:,]*-?\d|-?\d{1,3}(?:\s*,\s*|\s+)-?\d{1,3}$)/i.test(input)) return '';
  return `Use tile x,y with x from 0 to ${S5_MAP_WIDTH - 1} and y from 0 to ${S5_MAP_HEIGHT - 1}.`;
}
