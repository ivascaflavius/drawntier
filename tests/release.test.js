// What a release depends on. A module missing from a hand-written list would
// otherwise only show up as a blank page for somebody who is offline.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { APP_VERSION } from '../js/version.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const exists = (path) => existsSync(new URL(`../${path}`, import.meta.url));
const sw = read('sw.js');
const listed = [...sw.match(/FILES = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const workflow = read('.github/workflows/pages.yml');
const copied = workflow.match(/cp -r (.*?) _site/)[1].split(' ');

test('the version is the same everywhere', () => {
  assert.match(APP_VERSION, /^\d+\.\d+\.\d+$/);
  assert.equal(JSON.parse(read('package.json')).version, APP_VERSION);
});

test('the offline copy holds every file', () => {
  const code = readdirSync(new URL('../js', import.meta.url), { recursive: true }).map((f) => `js/${f.replaceAll('\\', '/')}`).filter((f) => f.endsWith('.js'));
  assert.deepEqual(code.filter((f) => !listed.includes(f)), [], 'missing from sw.js');
  assert.deepEqual(listed.filter((f) => f !== './' && !exists(f)), [], 'listed but not there');
  for (const { src } of JSON.parse(read('manifest.webmanifest')).icons) assert.ok(listed.includes(src), src);
});

test('publishing copies everything, and stamps the build', () => {
  assert.deepEqual([...listed, 'sw.js'].map((f) => f.split('/')[0]).filter((f) => f !== '.' && !copied.includes(f)), []);
  assert.match(sw, /const BUILD = 'dev';/);
  assert.ok(workflow.includes("s/const BUILD = 'dev'/"));
});

test('the picture shown when the link is shared exists and gets published', () => {
  const image = read('index.html').match(/og:image" content="https:\/\/[^/]+\/[^/]+\/([^"]+)"/)[1];
  assert.ok(exists(image), image);
  assert.ok(copied.includes(image.split('/')[0]) || workflow.includes(`cp ${image} _site/`), image);
});

test('browsers are told not to darken the light look themselves', () => {
  const schemes = [...read('style.css').matchAll(/color-scheme: ([a-z ]+);/g)].map((m) => m[1]);
  assert.deepEqual(schemes, ['dark', 'only light', 'only light']);
});

test('the automatic light look is the same as the chosen one', () => {
  const css = read('style.css');
  const values = (start) => css.slice(css.indexOf(start) + start.length).split('}')[0].match(/--[\w-]+: [^;]+/g);
  assert.deepEqual(values(':root:not([data-theme]) {'), values(":root[data-theme='light'] {"));
});

test('the text on the colours can be read', () => {
  const css = read('style.css');
  const light = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const start of [':root {', ":root[data-theme='light'] {"]) {
    const block = css.slice(css.indexOf(start)).split('}')[0];
    const of = (name) => light(block.match(new RegExp(`--${name}: (#[0-9a-f]{6});`))[1]);
    for (const [ink, back] of [['ink', 'panel'], ['muted', 'panel'], ['muted', 'panel-2'], ['muted', 'bg'], ['accent', 'panel'], ['accent', 'bg'], ['accent-ink', 'accent'], ['real', 'panel'], ['real', 'bg'], ['danger', 'panel'], ['on-mark', 'good'], ['on-mark', 'danger']]) {
      const [a, b] = [of(ink), of(back)].sort((x, y) => y - x);
      assert.ok((a + 0.05) / (b + 0.05) >= 4.5, `${start} ${ink} on ${back}: ${((a + 0.05) / (b + 0.05)).toFixed(2)}`);
    }
  }
});
