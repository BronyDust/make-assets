import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { isHex, normalizeHex } from './colors.js';

export const CONFIG_FILE = '.assetsmake';

const STRING_FIELDS = ['name', 'shortName', 'outDir'];
const BOOLEAN_FIELDS = ['favicon', 'pwa', 'mstile'];
const COLOR_FIELDS = ['background', 'themeColor', 'backgroundColor', 'tileColor'];
const FIELDS = [...STRING_FIELDS, ...BOOLEAN_FIELDS, ...COLOR_FIELDS, 'radius', 'padding'];

/** Look for `.assetsmake` next to the logo, then in the current directory. */
export function findConfigFile(inputDir, cwd) {
  for (const dir of [inputDir, cwd]) {
    const candidate = path.join(dir, CONFIG_FILE);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function fail(source, message) {
  throw new Error(`invalid ${CONFIG_FILE} (${source}): ${message}`);
}

function percentValue(raw, field, min, max, source) {
  const parsed = Number(String(raw).trim());
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    fail(source, `${field} must be a number between ${min} and ${max}`);
  }
  return parsed;
}

/**
 * Parse and strictly validate a config file. Every field must be present —
 * the file is meant to fully replace the interactive quiz.
 * Returns a generation config (radius/padding as fractions, colors normalized).
 */
export function parseConfig(text, source) {
  let raw;
  try {
    raw = parse(text);
  } catch (error) {
    fail(source, `YAML parse error — ${String(error.message).split('\n')[0]}`);
  }
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    fail(source, 'expected a YAML mapping listing every setting');
  }

  const unknown = Object.keys(raw).filter((key) => !FIELDS.includes(key));
  if (unknown.length) fail(source, `unknown fields: ${unknown.join(', ')}`);

  const missing = FIELDS.filter((key) => !(key in raw));
  if (missing.length) fail(source, `missing fields: ${missing.join(', ')}`);

  for (const key of STRING_FIELDS) {
    if (typeof raw[key] !== 'string' || !raw[key].trim()) {
      fail(source, `${key} must be a non-empty string`);
    }
  }
  for (const key of BOOLEAN_FIELDS) {
    if (typeof raw[key] !== 'boolean') fail(source, `${key} must be true or false`);
  }
  if (!BOOLEAN_FIELDS.some((key) => raw[key])) {
    fail(source, 'nothing to generate — enable at least one of favicon, pwa or mstile');
  }
  const colors = {};
  for (const key of COLOR_FIELDS) {
    if (!isHex(raw[key])) fail(source, `${key} must be a hex color, e.g. "#2563eb"`);
    colors[key] = normalizeHex(raw[key]);
  }

  const radiusPercent = percentValue(raw.radius, 'radius', 0, 50, source);
  const paddingPercent = percentValue(raw.padding, 'padding', 10, 100, source);

  return {
    name: raw.name.trim(),
    shortName: raw.shortName.trim(),
    favicon: raw.favicon,
    pwa: raw.pwa,
    mstile: raw.mstile,
    bgColor: colors.background,
    radius: radiusPercent / 100,
    padding: 1 - paddingPercent / 100,
    themeColor: colors.themeColor,
    backgroundColor: colors.backgroundColor,
    tileColor: colors.tileColor,
    outDir: raw.outDir.trim(),
  };
}
