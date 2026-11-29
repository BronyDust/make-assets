const HEX_RE = /^[0-9a-f]{6}$/;

/** Normalize any hex color (`abc`, `#abc`, `aabbcc`, `#AABBCC`) to lowercase `#rrggbb`. */
export function normalizeHex(input, fallback = null) {
  if (typeof input !== 'string') return fallback;
  let value = input.trim().replace(/^#/, '');
  if (value.length === 3) value = [...value].map((c) => c + c).join('');
  if (!HEX_RE.test(value)) return fallback;
  return `#${value.toLowerCase()}`;
}

export function isHex(input) {
  return normalizeHex(input) !== null;
}

export function rgbToHex({ r, g, b }) {
  const channel = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}
