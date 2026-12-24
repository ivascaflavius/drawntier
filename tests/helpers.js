// helpers.js
// The real map, and a way to fill shapes without a canvas.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { buildCountries } from '../js/countries.js';
import { setRasterMask } from '../js/scoring.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const page = {};
vm.runInNewContext(`${read('vendor/topojson-client.min.js')}`, page);
export const data = buildCountries(JSON.parse(read('data/countries-110m.json')), page.topojson);
export const flags = JSON.parse(read('data/flags.json'));

// Row by row, like a canvas filling with 'nonzero'.
setRasterMask((poly, size, t) => {
  const mask = new Uint8Array(size * size);
  const pts = poly.map(([x, y]) => [x * t.scale + t.ox, y * t.scale + t.oy]);
  for (let row = 0; row < size; row++) {
    const y = row + 0.5;
    const hits = [];
    pts.forEach(([ax, ay], i) => {
      const [bx, by] = pts[(i + 1) % pts.length];
      if ((ay > y) !== (by > y)) hits.push([ax + ((bx - ax) * (y - ay)) / (by - ay), by > ay ? 1 : -1]);
    });
    hits.sort((a, b) => a[0] - b[0]);
    let turns = 0;
    hits.forEach(([x, way], i) => {
      turns += way;
      if (turns) for (let col = Math.max(0, Math.ceil(x - 0.5)); col + 0.5 < hits[i + 1][0] && col < size; col++) mask[row * size + col] = 1;
    });
  }
  return mask;
});

export const settings = (change = {}) => ({
  game: 'draw', input: 'classic', assist: 'none', clue: 'name', pin: false, timer: 0,
  region: 'world', difficulty: 'easy', rounds: 5, players: 1, names: ['', '', '', ''], ...change,
});
