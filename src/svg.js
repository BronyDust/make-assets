import sharp from 'sharp';
import { rgbToHex } from './colors.js';

/** Parse the intrinsic size of an SVG document (viewBox, or pixel width/height). */
export function readSvgMeta(text) {
  const viewBoxMatch = text.match(/viewBox\s*=\s*["']([^"']+)["']/i);
  if (viewBoxMatch) {
    const parts = viewBoxMatch[1].trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts.every((n) => Number.isFinite(n)) && parts[2] > 0 && parts[3] > 0) {
      return { size: { width: parts[2], height: parts[3] } };
    }
  }
  const width = matchDimension(text, 'width');
  const height = matchDimension(text, 'height');
  if (width && height) return { size: { width, height } };
  throw new Error('the SVG must have a viewBox attribute (or pixel width/height)');
}

function matchDimension(text, attr) {
  const match = text.match(new RegExp(`\\b${attr}\\s*=\\s*["']\\s*([0-9]+(?:\\.[0-9]+)?)\\s*(?:px)?\\s*["']`, 'i'));
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

const ROOT_TAG_RE = /<svg\b[^>]*>/i;
const PLAIN_PX_RE = /^([0-9]+(?:\.[0-9]+)?)(?:px)?$/i;

/**
 * libvips derives the raster size of physical-unit SVGs (mm/cm/pt/%-width) from
 * the render DPI. At the low densities we use for small favicons that math
 * rounds down to zero and svgload fails with "zero-sized image". Rewriting the
 * offending root width/height attributes as plain pixel numbers (viewBox units)
 * makes rendering deterministic at any density.
 */
export function normalizeSvgUnits(text) {
  const rootMatch = text.match(ROOT_TAG_RE);
  if (!rootMatch) return null;
  const tag = rootMatch[0];

  const attrValue = (name) => {
    const match = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'));
    return match ? (match[2] ?? match[3]).trim() : null;
  };
  const pixelSize = (value) => {
    const match = typeof value === 'string' ? value.match(PLAIN_PX_RE) : null;
    return match ? Number(match[1]) : null;
  };

  const width = attrValue('width');
  const height = attrValue('height');
  // Absent attributes are fine (librsvg falls back to the viewBox); only
  // physical/percentage/zero sizes need patching.
  const widthOk = width === null || (pixelSize(width) ?? 0) > 0;
  const heightOk = height === null || (pixelSize(height) ?? 0) > 0;
  if (widthOk && heightOk) return null;

  const viewBoxMatch = text.match(/viewBox\s*=\s*["']([^"']+)["']/i);
  if (!viewBoxMatch) return null;
  const parts = viewBoxMatch[1].trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || !parts.every(Number.isFinite) || parts[2] <= 0 || parts[3] <= 0) return null;
  const [, , w, h] = parts;

  const setAttr = (source, name, value) => {
    const attrRe = new RegExp(`\\b${name}\\s*=\\s*("[^"]*"|'[^']*'|[^\\s>]+)`, 'i');
    return attrRe.test(source)
      ? source.replace(attrRe, `${name}="${value}"`)
      : source.replace(/<svg\b/i, (m) => `${m} ${name}="${value}"`);
  };
  // Apply each replacement to the result of the previous one.
  let patched = tag;
  if (!widthOk) patched = setAttr(patched, 'width', w);
  if (!heightOk) patched = setAttr(patched, 'height', h);
  return text.replace(rootMatch[0], patched);
}

function prepareRenderBuffer(svgBuffer) {
  const normalized = normalizeSvgUnits(svgBuffer.toString('utf8'));
  return normalized ? Buffer.from(normalized) : svgBuffer;
}

/** Rasterize the SVG so it fits into a `boxSize` × `boxSize` square (transparent padding). */
export async function renderLogoPng(svgBuffer, boxSize) {
  const buffer = prepareRenderBuffer(svgBuffer);
  const { size } = readSvgMeta(buffer.toString('utf8'));
  const base = Math.max(size.width, size.height);
  // Render slightly above the target size, then downscale — keeps edges crisp.
  // For extremely elongated logos, keep the thin axis above ~2px pre-resize so
  // the raster never collapses to zero.
  const density = Math.min(
    10_000,
    Math.max(0.1, (72 * boxSize * 1.05) / base, (72 * 2) / Math.min(size.width, size.height)),
  );
  return sharp(buffer, { density, limitInputPixels: false })
    .resize(boxSize, boxSize, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
}

/**
 * Render one square icon.
 * - without `background`: the logo fills the whole tile, everything else is transparent;
 * - with `background`: the logo is centered on a backdrop. `padding` is the share of the
 *   tile left empty around the logo (0.2 → the logo box is 80% of the tile) and `radius`
 *   is the corner radius as a fraction of the tile size (0.2 → 20%).
 */
export async function makeIcon(svgBuffer, { size, background = null, padding = 0, radius = 0 }) {
  if (!background) return renderLogoPng(svgBuffer, size);

  const contentSize = Math.max(1, Math.round(size * (1 - padding)));
  const logo = await renderLogoPng(svgBuffer, contentSize);
  const cornerRadius = Math.min(Math.round(size / 2), Math.round(size * radius));
  const backdrop = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">` +
      `<rect width="${size}" height="${size}" rx="${cornerRadius}" fill="${background}"/>` +
      `</svg>`,
  );
  const base = await sharp(backdrop).png().toBuffer();
  return sharp(base).composite([{ input: logo, gravity: 'centre' }]).png().toBuffer();
}

/** Best-effort guess of a fitting background color: the logo's dominant color. */
export async function suggestColor(svgBuffer) {
  try {
    const thumb = await sharp(prepareRenderBuffer(svgBuffer), { density: 72 })
      .flatten({ background: { r: 255, g: 255, b: 255 } })
      .resize(64, 64, { fit: 'inside' })
      .png()
      .toBuffer();
    const { dominant } = await sharp(thumb).stats();
    if (dominant && (dominant.r > 0 || dominant.g > 0 || dominant.b > 0)) return rgbToHex(dominant);
  } catch {
    // fall through to the default
  }
  return '#111827';
}
