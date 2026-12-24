// countries.js
// Which countries are in the game, and their shapes, from Natural Earth's data.

import {
  DEG, bbox, cleanRing, polygonArea, polygonCentroid, projectAround, unwrapRing,
} from './geometry.js';
import { PLACES } from './places.js';

/** "Neighbours": visible area = country's size × this. */
const NEIGHBOUR_FRAME = 1.7;

/* ---------- Country pool rules ---------- */
const MIN_MAINLAND_AREA = 0.4;      // in cos(lat)-scaled square degrees
const MIN_MAINLAND_POINTS = 9;      // vertices at 110m; below this the shape is too crude
const MIN_MAINLAND_SHARE = 0.65;    // mainland must be this share of the country's land
// Only UN member states are included. These entries in the Natural Earth data are not
// UN members (territories, dependencies, a continent, observer or partially recognised states).
// This is a neutral inclusion rule, not a political position.
const NOT_UN_MEMBERS = new Set([
  'Antarctica', 'Falkland Is.', 'Fr. S. Antarctic Lands', 'Greenland', 'Kosovo', 'N. Cyprus',
  'New Caledonia', 'Palestine', 'Puerto Rico', 'Somaliland', 'Taiwan', 'W. Sahara',
]);

// Easy: big or very recognisable shapes. Medium adds most countries people can place on a map.
// Hard: every eligible country (see the rules above).
const EASY_LIST = [
  'Russia', 'China', 'Canada', 'Brazil', 'United States of America', 'Australia', 'India',
  'Argentina', 'Mexico', 'Saudi Arabia', 'Iran', 'Egypt', 'South Africa', 'Chile', 'Peru',
  'Colombia', 'Turkey', 'France', 'Spain', 'Italy', 'Germany', 'United Kingdom', 'Sweden',
  'Norway', 'Ukraine', 'Madagascar', 'Mongolia', 'Kazakhstan', 'Algeria', 'Iceland',
  'Japan', 'Portugal', 'Greece', 'Ireland', 'Poland', 'Finland', 'Romania', 'Switzerland', 'Austria',
  'Cuba', 'Venezuela', 'Bolivia', 'Thailand', 'Vietnam', 'Pakistan', 'Afghanistan', 'Iraq',
  'South Korea', 'Sri Lanka', 'Nigeria', 'Morocco', 'Libya', 'Somalia', 'Ethiopia', 'Kenya',
];
const MEDIUM_EXTRA = [
  'Sudan', 'S. Sudan', 'Tanzania', 'Angola', 'Namibia', 'Mozambique', 'Dem. Rep. Congo', 'Mali',
  'Niger', 'Chad', 'Zambia', 'Zimbabwe', 'Botswana', 'Cameroon', 'Ghana', 'Senegal', 'Uganda',
  'Tunisia', 'Malawi', "Côte d'Ivoire", 'Mauritania',
  'Ecuador', 'Paraguay', 'Uruguay', 'Panama', 'Costa Rica', 'Guatemala', 'Dominican Rep.', 'Haiti',
  'Jamaica', 'Guyana',
  'Myanmar', 'Syria', 'Yemen', 'Oman', 'North Korea', 'Nepal', 'Bangladesh', 'Laos', 'Cambodia',
  'Israel', 'Jordan', 'United Arab Emirates', 'Uzbekistan', 'Turkmenistan', 'Georgia', 'Armenia',
  'Azerbaijan', 'Papua New Guinea', 'Cyprus',
  'Czechia', 'Hungary', 'Belarus', 'Netherlands', 'Belgium', 'Denmark', 'Bulgaria', 'Serbia',
  'Croatia', 'Slovakia', 'Estonia', 'Latvia', 'Lithuania',
];

export const REGIONS = ['world', 'europe', 'africa', 'americas', 'asia'];
export const REGION_MEMBERS = {
  europe: [
    'Albania', 'Austria', 'Belarus', 'Belgium', 'Bosnia and Herz.', 'Bulgaria', 'Croatia', 'Cyprus',
    'Czechia', 'Denmark', 'Estonia', 'Finland', 'France', 'Germany', 'Greece', 'Hungary', 'Iceland',
    'Ireland', 'Italy', 'Latvia', 'Lithuania', 'Luxembourg', 'Macedonia', 'Moldova', 'Montenegro',
    'Netherlands', 'Norway', 'Poland', 'Portugal', 'Romania', 'Russia', 'Serbia', 'Slovakia',
    'Slovenia', 'Spain', 'Sweden', 'Switzerland', 'Ukraine', 'United Kingdom',
  ],
  africa: [
    'Algeria', 'Angola', 'Benin', 'Botswana', 'Burkina Faso', 'Burundi', 'Cameroon',
    'Central African Rep.', 'Chad', 'Congo', "Côte d'Ivoire", 'Dem. Rep. Congo', 'Djibouti', 'Egypt',
    'Eq. Guinea', 'Eritrea', 'eSwatini', 'Ethiopia', 'Gabon', 'Gambia', 'Ghana', 'Guinea',
    'Guinea-Bissau', 'Kenya', 'Lesotho', 'Liberia', 'Libya', 'Madagascar', 'Malawi', 'Mali',
    'Mauritania', 'Morocco', 'Mozambique', 'Namibia', 'Niger', 'Nigeria', 'Rwanda', 'S. Sudan',
    'Senegal', 'Sierra Leone', 'Somalia', 'South Africa', 'Sudan', 'Tanzania', 'Togo', 'Tunisia',
    'Uganda', 'Zambia', 'Zimbabwe',
  ],
  americas: [
    'Argentina', 'Bahamas', 'Belize', 'Bolivia', 'Brazil', 'Canada', 'Chile', 'Colombia',
    'Costa Rica', 'Cuba', 'Dominican Rep.', 'Ecuador', 'El Salvador', 'Guatemala', 'Guyana', 'Haiti',
    'Honduras', 'Jamaica', 'Mexico', 'Nicaragua', 'Panama', 'Paraguay', 'Peru', 'Suriname',
    'Trinidad and Tobago', 'United States of America', 'Uruguay', 'Venezuela',
  ],
  asia: [
    'Afghanistan', 'Armenia', 'Australia', 'Azerbaijan', 'Bangladesh', 'Bhutan', 'Brunei',
    'Cambodia', 'China', 'Fiji', 'Georgia', 'India', 'Indonesia', 'Iran', 'Iraq', 'Israel', 'Japan',
    'Jordan', 'Kazakhstan', 'Kuwait', 'Kyrgyzstan', 'Laos', 'Lebanon', 'Malaysia', 'Mongolia',
    'Myanmar', 'Nepal', 'New Zealand', 'North Korea', 'Oman', 'Pakistan', 'Papua New Guinea',
    'Philippines', 'Qatar', 'Saudi Arabia', 'Solomon Is.', 'South Korea', 'Sri Lanka', 'Syria',
    'Tajikistan', 'Thailand', 'Timor-Leste', 'Turkey', 'Turkmenistan', 'United Arab Emirates',
    'Uzbekistan', 'Vanuatu', 'Vietnam', 'Yemen',
  ],
};
export const REGION_OF = new Map();
for (const [r, names] of Object.entries(REGION_MEMBERS)) for (const n of names) REGION_OF.set(n, r);

export function buildCountries(topology, topojsonLib) {
  const fc = topojsonLib.feature(topology, topology.objects.countries);
  const all = [];
  const land = []; // every landmass of every feature, for the "Neighbours" assist
  for (const f of fc.features) {
    const g = f.geometry;
    const name = f.properties && f.properties.name;
    if (!g || !name) continue;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    let best = null, bestArea = -1, total = 0;
    for (const poly of polys) {
      const ring = cleanRing(unwrapRing(poly[0]));
      if (ring.length < 3) continue;
      land.push({ name, ring, meanLon: ring.reduce((s, p) => s + p[0], 0) / ring.length });
      const lat = polygonCentroid(ring)[1];
      const a = Math.abs(polygonArea(ring)) * Math.cos(lat * DEG);
      total += a;
      if (a > bestArea) { bestArea = a; best = ring; }
    }
    if (!best || NOT_UN_MEMBERS.has(name)) continue;
    const lons = best.map((p) => p[0]);
    const lonSpan = Math.max(...lons) - Math.min(...lons);
    const eligible = best.length >= MIN_MAINLAND_POINTS && bestArea >= MIN_MAINLAND_AREA &&
      bestArea / total >= MIN_MAINLAND_SHARE && lonSpan < 180;
    if (!eligible) continue;
    const center = polygonCentroid(best);
    all.push({
      name,
      ...PLACES[name], // iso, ro, capital, capitalRo, at
      region: REGION_OF.get(name),
      center,
      shape: projectAround(best, center[0], center[1]),
      norm: null, normSamples: null, neighbours: null,
    });
  }
  all.sort((a, b) => a.name.localeCompare(b.name));
  const byName = new Map(all.map((c) => [c.name, c]));
  const pick = (list) => list.map((n) => byName.get(n)).filter(Boolean);
  return {
    all,
    byName,
    byIso: new Map(all.map((c) => [c.iso, c])),
    land,
    pools: { easy: pick(EASY_LIST), medium: pick(EASY_LIST.concat(MEDIUM_EXTRA)), hard: all.slice() },
  };
}

export function poolFor(data, difficulty, region) {
  const pool = data.pools[difficulty] || data.pools.easy;
  return region && region !== 'world' ? pool.filter((c) => c.region === region) : pool.slice();
}

/**
 * Surrounding land for the "Neighbours" assist, in 0..1 canvas units.
 * The country itself is left out, so its shape shows as a gap between its neighbours.
 */
export function neighbourContext(country, land) {
  if (country.neighbours) return country.neighbours;
  const b = bbox(country.shape);
  const side = Math.max(b.w, b.h) * NEIGHBOUR_FRAME;
  const x0 = b.minX + b.w / 2 - side / 2, y0 = b.minY + b.h / 2 - side / 2;
  const [lon0, lat0] = country.center;
  const rings = [];
  for (const piece of land) {
    if (piece.name === country.name) continue;
    const shift = Math.round((lon0 - piece.meanLon) / 360) * 360;
    const ring = projectAround(piece.ring.map(([lon, lat]) => [lon + shift, lat]), lon0, lat0)
      .map(([x, y]) => [(x - x0) / side, (y - y0) / side]);
    const rb = bbox(ring);
    if (rb.maxX < 0 || rb.minX > 1 || rb.maxY < 0 || rb.minY > 1) continue;
    rings.push(ring);
  }
  country.neighbours = { rings };
  return country.neighbours;
}
