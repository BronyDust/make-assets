import * as p from '@clack/prompts';
import { isHex, normalizeHex } from './colors.js';

function guard(value) {
  if (p.isCancel(value)) {
    p.cancel('Operation cancelled.');
    process.exit(0);
  }
  return value;
}

function colorValidator(value) {
  return isHex(value) ? undefined : 'Enter a hex color, e.g. #2563eb';
}

function percentValidator(min, max) {
  return (value) => {
    const parsed = Number(String(value).trim());
    return Number.isFinite(parsed) && parsed >= min && parsed <= max
      ? undefined
      : `Enter a number between ${min} and ${max}`;
  };
}

function percentValue(value, fallback) {
  const parsed = Number(String(value).trim());
  return Number.isFinite(parsed) ? parsed : fallback;
}

async function askColor(message, fallback) {
  const answer = guard(
    await p.text({
      message,
      placeholder: fallback,
      defaultValue: fallback,
      validate: colorValidator,
    }),
  );
  return normalizeHex(answer) ?? fallback;
}

/** Interactive quiz. Returns a full generation config. */
export async function runQuiz(defs) {
  const name = guard(
    await p.text({
      message: 'App / project name (goes into the web manifest)',
      placeholder: defs.name,
      defaultValue: defs.name,
    }),
  );

  const shortName = guard(
    await p.text({
      message: 'Short name (shown on the home screen)',
      placeholder: defs.shortName,
      defaultValue: defs.shortName,
    }),
  );

  const targets = guard(
    await p.multiselect(
      {
        message: 'What should be generated?',
        required: true,
        initialValues: defs.targets,
        options: [
          { value: 'favicon', label: 'Website favicon', hint: 'favicon.ico, PNG, favicon.svg, apple-touch-icon' },
          { value: 'pwa', label: 'PWA / app icons', hint: 'Android Chrome icons, maskable icons, site.webmanifest' },
          { value: 'mstile', label: 'Windows tiles', hint: 'mstile-150x150.png, browserconfig.xml' },
        ],
      },
    ),
  );

  const wantsPwa = targets.includes('pwa');
  const wantsMstile = targets.includes('mstile');

  const bgColor = await askColor(
    'Background color behind the logo (app icons, tiles, Apple touch icon)',
    defs.bgColor,
  );

  let radius = 0;
  let padding = 1 - defs.paddingPercent / 100;
  if (wantsPwa) {
    const rounded = guard(
      await p.confirm({
        message: 'Round the corners of the app icon background?',
        initialValue: defs.rounded,
      }),
    );
    if (rounded) {
      const radiusPercent = percentValue(
        guard(
          await p.text({
            message: 'Corner radius, % of icon size (0–50)',
            placeholder: String(defs.radiusPercent),
            defaultValue: String(defs.radiusPercent),
            validate: percentValidator(0, 50),
          }),
        ),
        defs.radiusPercent,
      );
      radius = radiusPercent / 100;
    }
    const paddingPercent = percentValue(
      guard(
        await p.text({
          message: 'How much of the tile should the logo fill, % (10–100)?',
          placeholder: String(defs.paddingPercent),
          defaultValue: String(defs.paddingPercent),
          validate: percentValidator(10, 100),
        }),
      ),
      defs.paddingPercent,
    );
    padding = 1 - paddingPercent / 100;
  }

  const themeColor = await askColor('Theme color (browser UI / manifest theme_color)', bgColor);

  const backgroundColor = wantsPwa
    ? await askColor('Manifest background_color (splash screen background)', bgColor)
    : themeColor;

  const tileColor = wantsMstile ? await askColor('Windows tile color', bgColor) : bgColor;

  const outDir = guard(
    await p.text({
      message: 'Output directory (files are written here, next to your logo by default)',
      placeholder: defs.outDir,
      defaultValue: defs.outDir,
    }),
  );

  p.note(
    [
      `Name        ${name}`,
      `Short name  ${shortName}`,
      `Generating  ${targets.join(', ')}`,
      `Background  ${bgColor}${wantsPwa ? ` · radius ${Math.round(radius * 100)}% · logo ${Math.round((1 - padding) * 100)}%` : ''}`,
      `Theme       ${themeColor}`,
      `Output      ${outDir}`,
    ].join('\n'),
    'Summary',
  );

  return {
    name,
    shortName,
    favicon: targets.includes('favicon'),
    pwa: wantsPwa,
    mstile: wantsMstile,
    bgColor,
    radius,
    padding,
    themeColor,
    backgroundColor,
    tileColor,
    outDir,
  };
}
