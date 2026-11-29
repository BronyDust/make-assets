import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildIco } from './ico.js';
import { buildBrowserconfig, buildHtmlSnippet, buildManifest } from './snippets.js';
import { makeIcon } from './svg.js';

// Adaptive-icon safe zone: Android may crop maskable icons down to a circle whose
// diameter is 80% of the icon size, so the logo box is kept at 56% of the tile.
const MASKABLE_PADDING = 0.44;
// iOS composites transparent home-screen icons on white and rounds corners itself,
// so the Apple tile is opaque, square and pre-padded.
const APPLE_PADDING = 0.2;
const MSTILE_PADDING = 0.2;

export async function generateAssets(cfg, { svgBuffer }, onFile = () => {}) {
  const outDir = path.resolve(cfg.outDir);
  await mkdir(outDir, { recursive: true });

  const files = [];
  const emit = async (name, data) => {
    await writeFile(path.join(outDir, name), data);
    files.push(name);
    onFile(name);
  };
  const render = (options) => makeIcon(svgBuffer, options);

  if (cfg.favicon) {
    for (const size of [16, 32, 96]) {
      await emit(`favicon-${size}x${size}.png`, await render({ size }));
    }
    const icoEntries = await Promise.all(
      [16, 32, 48].map(async (size) => ({ size, buffer: await render({ size }) })),
    );
    await emit('favicon.ico', buildIco(icoEntries));
    await emit('favicon.svg', svgBuffer);
    await emit('apple-touch-icon.png', await render({ size: 180, background: cfg.bgColor, padding: APPLE_PADDING, radius: 0 }));
  }

  if (cfg.pwa) {
    for (const size of [192, 512]) {
      await emit(
        `android-chrome-${size}x${size}.png`,
        await render({ size, background: cfg.bgColor, padding: cfg.padding, radius: cfg.radius }),
      );
    }
    for (const size of [192, 512]) {
      await emit(
        `maskable-icon-${size}x${size}.png`,
        await render({ size, background: cfg.bgColor, padding: MASKABLE_PADDING, radius: 0 }),
      );
    }
    await emit('site.webmanifest', buildManifest(cfg));
  }

  if (cfg.mstile) {
    await emit('mstile-150x150.png', await render({ size: 150, background: cfg.bgColor, padding: MSTILE_PADDING, radius: 0 }));
    await emit('browserconfig.xml', buildBrowserconfig(cfg));
  }

  return { outDir, files, html: buildHtmlSnippet(cfg) };
}
