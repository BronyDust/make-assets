import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import * as p from '@clack/prompts';
import { normalizeHex } from './colors.js';
import { CONFIG_FILE, findConfigFile, parseConfig } from './config.js';
import { generateAssets } from './generate.js';
import { runQuiz } from './quiz.js';
import { readSvgMeta, suggestColor } from './svg.js';

const require = createRequire(import.meta.url);
const { version } = require('../package.json');

const USAGE = `make-assets — one SVG in, every icon out
Turn a single SVG logo into a complete favicon / PWA / app-icon set.

Usage
  make-assets <path-to-logo.svg> [options]

Options
  -o, --out <dir>          Output directory (default: the logo's directory)
  -n, --name <name>        App name for the web manifest
      --short-name <name>  Home-screen label
      --bg <hex>           Background behind the logo (e.g. "#2563eb")
      --theme <hex>        Browser / theme color
      --padding <10-100>   Share of the tile filled by the logo (default 80)
      --radius <0-50>      Corner radius, % of icon size (default 20)
      --mstile             Also generate Windows tiles (mstile + browserconfig.xml)
      --no-manifest        Favicons only — skip PWA icons and site.webmanifest
  -c, --config <path>      Config file to use instead of the quiz
  -y, --yes                Skip the interactive quiz, use defaults / flags
  -V, --version            Print version
  -h, --help               Show this help

If a ${CONFIG_FILE} file (YAML, all fields required — see README) exists next
to the logo or in the current directory, it replaces the quiz entirely and
CLI flags are ignored. Without it the CLI asks a few questions, writes
everything next to your logo (favicon.ico, favicon-*.png, favicon.svg,
apple-touch-icon.png, android-chrome-*.png, maskable-icon-*.png,
site.webmanifest, optionally mstile-150x150.png + browserconfig.xml) and
prints the HTML for your <head>.

Examples
  make-assets logo.svg
  make-assets logo.svg --yes --bg "#0ea5e9" --name "My App"
  make-assets logo.svg --config ./assetsmake.yml
`;

function printUsage() {
  console.log(USAGE);
}

function clampNumber(raw, min, max, fallback) {
  if (raw == null) return fallback;
  const value = Number(String(raw).trim());
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function prettifyName(stem) {
  const cleaned = stem.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (cleaned || 'My App').replace(/(^|\s)\S/g, (ch) => ch.toUpperCase());
}

export async function run(argv) {
  let values;
  let positionals;
  try {
    ({ values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        out: { type: 'string', short: 'o' },
        name: { type: 'string', short: 'n' },
        'short-name': { type: 'string' },
        bg: { type: 'string' },
        theme: { type: 'string' },
        padding: { type: 'string' },
        radius: { type: 'string' },
        mstile: { type: 'boolean' },
        'no-manifest': { type: 'boolean' },
        config: { type: 'string', short: 'c' },
        yes: { type: 'boolean', short: 'y' },
        version: { type: 'boolean', short: 'V' },
        help: { type: 'boolean', short: 'h' },
      },
    }));
  } catch (error) {
    console.error(`error: ${error.message}`);
    printUsage();
    process.exitCode = 1;
    return;
  }

  if (values.version) {
    console.log(`make-assets ${version}`);
    return;
  }
  if (values.help || positionals.length === 0) {
    printUsage();
    if (!values.help) process.exitCode = 1;
    return;
  }

  const input = path.resolve(positionals[0]);
  const stat = fs.statSync(input, { throwIfNoEntry: false });
  if (!stat) {
    console.error(`error: file not found: ${input}`);
    process.exitCode = 1;
    return;
  }
  if (!stat.isFile()) {
    console.error(`error: not a file: ${input}`);
    process.exitCode = 1;
    return;
  }
  if (!/\.svg$/i.test(input)) {
    console.error(`error: expected an .svg logo, got: ${path.basename(input)}`);
    process.exitCode = 1;
    return;
  }

  const svgBuffer = fs.readFileSync(input);
  try {
    readSvgMeta(svgBuffer.toString('utf8'));
  } catch (error) {
    console.error(`error: ${error.message}`);
    process.exitCode = 1;
    return;
  }

  let fileConfig = null;
  const configPath = values.config
    ? path.resolve(values.config)
    : findConfigFile(path.dirname(input), process.cwd());
  if (values.config && !fs.existsSync(configPath)) {
    console.error(`error: config file not found: ${configPath}`);
    process.exitCode = 1;
    return;
  }
  if (configPath) {
    try {
      fileConfig = parseConfig(fs.readFileSync(configPath, 'utf8'), configPath);
    } catch (error) {
      console.error(`error: ${error.message}`);
      process.exitCode = 1;
      return;
    }
  }

  p.intro(`make-assets ${version} — one SVG in, every icon out`);

  if (!values.yes && !fileConfig && !process.stdout.isTTY) {
    p.log.warn('Interactive prompts need a TTY. Re-run with --yes, or add a .assetsmake config file, for non-interactive mode.');
    p.outro('Aborted.');
    process.exitCode = 1;
    return;
  }

  const suggestedColor = await suggestColor(svgBuffer);
  const name = values.name ?? prettifyName(path.basename(input, path.extname(input)));

  const targets = values['no-manifest'] ? ['favicon'] : ['favicon', 'pwa'];
  if (values.mstile && !targets.includes('mstile')) targets.push('mstile');

  const defs = {
    name,
    shortName: values['short-name'] ?? name.split(' ')[0].slice(0, 12),
    targets,
    bgColor: normalizeHex(values.bg) ?? suggestedColor,
    rounded: true,
    radiusPercent: clampNumber(values.radius, 0, 50, 20),
    paddingPercent: clampNumber(values.padding, 10, 100, 80),
    outDir: values.out ?? path.dirname(input),
  };

  let cfg;
  if (fileConfig) {
    const ignoredFlags = ['out', 'name', 'short-name', 'bg', 'theme', 'padding', 'radius', 'mstile', 'no-manifest', 'yes']
      .filter((flag) => values[flag] !== undefined);
    if (ignoredFlags.length) {
      p.log.warn(
        `Ignoring CLI flags (${ignoredFlags.map((flag) => `--${flag}`).join(' ')}) — ` +
          `settings come from ${path.relative(process.cwd(), configPath)}`,
      );
    }
    cfg = fileConfig;
    p.log.info(
      `Config mode: targets ${[cfg.favicon && 'favicon', cfg.pwa && 'pwa', cfg.mstile && 'mstile'].filter(Boolean).join(', ')} · ` +
        `bg ${cfg.bgColor} · radius ${Math.round(cfg.radius * 100)}% · logo ${Math.round((1 - cfg.padding) * 100)}%`,
    );
  } else if (values.yes) {
    cfg = {
      name: defs.name,
      shortName: defs.shortName,
      favicon: true,
      pwa: defs.targets.includes('pwa'),
      mstile: defs.targets.includes('mstile'),
      bgColor: defs.bgColor,
      radius: defs.radiusPercent / 100,
      padding: 1 - defs.paddingPercent / 100,
      themeColor: normalizeHex(values.theme) ?? defs.bgColor,
      backgroundColor: defs.bgColor,
      tileColor: defs.bgColor,
      outDir: defs.outDir,
    };
    p.log.info(
      `Non-interactive mode: bg ${cfg.bgColor} · radius ${defs.radiusPercent}% · ` +
        `logo ${defs.paddingPercent}% · targets ${defs.targets.join(', ')}`,
    );
  } else {
    cfg = await runQuiz(defs);
  }

  const spinner = p.spinner();
  spinner.start('Generating icons…');
  let result;
  try {
    result = await generateAssets(cfg, { svgBuffer }, (file) => {
      spinner.message(`Generating icons… ${file}`);
    });
  } catch (error) {
    spinner.error('Generation failed');
    p.log.error(error?.message ?? String(error));
    process.exitCode = 1;
    return;
  }
  spinner.stop(`Generated ${result.files.length} files in ${result.outDir}`);

  p.note(result.files.map((file) => `  ${file}`).join('\n'), 'Files');
  p.note(result.html, 'Add to your HTML <head>');
  p.log.info('Paths assume the icons are served from the site root — tweak href/src if you keep them elsewhere.');

  p.outro('Done. Your icons are ready.');
}
