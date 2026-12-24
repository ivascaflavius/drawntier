// share.js
// Sends a result: the share menu on a phone, a copy on a computer. Call it
// straight from the tap. Browsers refuse after a wait, so make a picture before.

/**
 * `image` is an optional PNG blob, `name` its file name.
 * Returns 'shared', 'copied', 'cancelled' or 'failed'. After 'failed', show the text so it can be copied by hand.
 */
export async function share({ title, text, url, image = null, name = 'result.png' }, { nav = navigator, touch = matchMedia('(pointer: coarse)').matches } = {}) {
  if (touch && nav.share) {
    const data = { title, text, url };
    const files = image ? [new File([image], name, { type: 'image/png' })] : null;
    try {
      await nav.share(files && nav.canShare?.({ files }) ? { ...data, files } : data);
      return 'shared';
    } catch (err) { if (err.name === 'AbortError') return 'cancelled'; }
  }
  try {
    await nav.clipboard.writeText(`${text} ${url}`);
    return 'copied';
  } catch (err) { return 'failed'; }
}
