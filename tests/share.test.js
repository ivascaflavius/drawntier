import test from 'node:test';
import assert from 'node:assert/strict';
import { share } from '../js/share.js';

const result = { title: 'Game', text: 'I scored 12.', url: 'https://example.com/' };
const no = (name) => async () => { throw Object.assign(new Error(name), { name }); };
const clipboard = () => { const c = { text: '', writeText: async (t) => { c.text = t; } }; return c; };

test('a phone opens the share menu', async () => {
  let sent;
  assert.equal(await share(result, { nav: { share: async (d) => { sent = d; } }, touch: true }), 'shared');
  assert.deepEqual(sent, result);
});
test('a computer copies, even when it has a share menu', async () => {
  const c = clipboard();
  assert.equal(await share(result, { nav: { share: no('Error'), clipboard: c }, touch: false }), 'copied');
  assert.equal(c.text, 'I scored 12. https://example.com/');
});
test('closing the share menu copies nothing', async () => {
  const c = clipboard();
  assert.equal(await share(result, { nav: { share: no('AbortError'), clipboard: c }, touch: true }), 'cancelled');
  assert.equal(c.text, '');
});
test('it copies when sharing is refused, and says when that fails too', async () => {
  assert.equal(await share(result, { nav: { share: no('NotAllowedError'), clipboard: clipboard() }, touch: true }), 'copied');
  assert.equal(await share(result, { nav: {}, touch: true }), 'failed');
});
test('a picture goes along only where it is accepted', async () => {
  const image = new Blob(['x'], { type: 'image/png' });
  for (const can of [true, false]) {
    let sent;
    await share({ ...result, image }, { nav: { canShare: () => can, share: async (d) => { sent = d; } }, touch: true });
    assert.equal(!!sent.files, can);
  }
});
