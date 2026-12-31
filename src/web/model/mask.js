// Masks pick items by name: "*.jpg" matches every JPG, "IMG_00??.jpg" the first
// hundred photos. * stands for any text and ? for any one character. Several masks
// are separated by ";". Letter case is ignored.

/**
 * A test that tells whether a name matches the masks.
 * @param {string} masks  Like "*.jpg; *.png"
 * @returns {(name: string) => boolean}
 */
export function matcher(masks) {
  const patterns = masks.split(';').map((mask) => mask.trim()).filter(Boolean).map(toPattern);
  return (name) => patterns.some((pattern) => pattern.test(name));
}

/** @param {string} mask */
function toPattern(mask) {
  // "*.*" means everything, as in Windows, even names without a dot (Google Docs have none).
  if (mask === '*.*') mask = '*';
  const text = [...mask].map((char) => {
    if (char === '*') return '.*';
    if (char === '?') return '.';
    return char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }).join('');
  return new RegExp(`^${text}$`, 'is');
}
