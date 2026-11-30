# make-assets

**One SVG in, every icon out.** `make-assets` is an interactive CLI that turns a single
SVG logo into the complete favicon / PWA / app-icon set for your project — and prints the
exact HTML you need to paste into your `<head>`.

## Why

Favicon setup is boring and easy to get wrong: dozens of formats, maskable padding rules,
Apple quirks, manifest wiring. This tool asks you a handful of short questions and does
all of it in one pass, writing the files right next to your logo.

## Install

```bash
npm install -g make-assets

# or run it ad hoc
npx make-assets path/to/logo.svg
```

Requires Node.js **20.12+**. Your logo should be a vector SVG, ideally square-ish with a
transparent background — any viewBox works, everything is letterboxed automatically.

## Usage

```bash
make-assets ./logo.svg
```

The CLI walks you through a short quiz:

| Question | Default | Used for |
| --- | --- | --- |
| App / project name | file name | `site.webmanifest` → `name` |
| Short name | first word of the name | home-screen label (`short_name`) |
| What to generate | favicon + PWA | website favicon, PWA/app icons, Windows tiles |
| Background color | dominant color of your logo | backdrop behind the logo on app icons / tiles / Apple icon |
| Rounded corners + radius | yes, 20% | corner radius of the app-icon backdrop |
| Logo size on the tile | 80% | padding around the logo on app icons |
| Theme color | background color | browser UI + `theme_color` |
| Manifest background | background color | splash screens (`background_color`) |
| Tile color (Windows) | background color | `msapplication-TileColor` |
| Output directory | the logo's folder | where all files are written |

When the quiz is done you get:

```
favicon.ico                 favicon-16x16.png           favicon-32x32.png
favicon-96x96.png           favicon.svg                 apple-touch-icon.png
android-chrome-192x192.png  android-chrome-512x512.png
maskable-icon-192x192.png   maskable-icon-512x512.png
site.webmanifest            mstile-150x150.png          browserconfig.xml
```

…plus a ready-made snippet right in your terminal:

```html
<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-96x96.png" sizes="96x96" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#2563eb">
<link rel="manifest" href="/site.webmanifest">
```

Paths in the snippet assume the icons are served from the site root (`/`) — which is what
`site.webmanifest` and `browserconfig.xml` expect as well. If you keep assets in a
subfolder, adjust the paths to match.

## How the icons are built

- **Favicons** (`favicon.ico` with 16/32/48, `favicon-16x16/32x32/96x96.png`,
  `favicon.svg`) keep full transparency — your logo fills the tile edge to edge, exactly
  as browsers expect.
- **`apple-touch-icon.png`** (180×180) is opaque: the logo sits at 80% on your background
  color, because iOS composites transparent home-screen icons on white. iOS rounds the
  corners itself, so this tile is square.
- **`android-chrome-*.png`** put the logo on your background with the rounded corners and
  padding you chose in the quiz.
- **`maskable-icon-*.png`** are full-bleed squares (no rounded corners — Android applies
  its own mask) with the logo inside the adaptive-icon safe zone, so nothing important
  ever gets cropped.
- **`mstile-150x150.png`** is a full-bleed square tile for Windows, wired up through
  `browserconfig.xml`.

## Non-interactive use (CI)

Every quiz answer has a flag; `--yes` skips the prompts entirely:

```bash
make-assets logo.svg \
  --yes \
  --name "My App" \
  --bg "#2563eb" \
  --theme "#2563eb" \
  --padding 80 \
  --radius 20
```

```
-o, --out <dir>        output directory (default: the logo's directory)
-n, --name <name>      app name for the web manifest
    --short-name <n>   home-screen label
    --bg <hex>         background behind the logo (also the default for theme/tile colors)
    --theme <hex>      browser / theme color
    --padding <10-100> share of the tile the logo fills (default 80)
    --radius <0-50>    corner radius, % of icon size (default 20)
    --mstile           also generate Windows tiles
    --no-manifest      favicons only — skip PWA icons and site.webmanifest
-c, --config <path>    config file to use instead of the quiz
-y, --yes              no prompts, use defaults / flags
-V, --version          print version
-h, --help             help
```

## Config file (.assetsmake)

If a `.assetsmake` file exists next to the logo or in the current directory,
the interactive quiz is skipped and all settings come from this YAML file.
Every field is required and CLI flags are ignored. A ready example lives in
[examples/assetsmake.example.yml](examples/assetsmake.example.yml); any file
can also be passed explicitly with `--config <path>`.

```yaml
name: My App               # manifest name
shortName: MyApp           # home-screen label
favicon: true              # favicon.ico / PNG / favicon.svg / apple-touch-icon
pwa: true                  # android-chrome, maskable icons, site.webmanifest
mstile: false              # Windows tiles + browserconfig.xml
background: "#0ea5e9"      # color behind the logo
themeColor: "#0ea5e9"      # browser UI / manifest theme_color
backgroundColor: "#0f172a" # manifest background_color (splash screen)
tileColor: "#0f172a"       # Windows tile color
radius: 20                 # corner radius, % of icon size (0–50)
padding: 80                # share of the tile filled by the logo, % (10–100)
outDir: ./public/icons     # output directory
```

Missing or unknown fields are reported as errors, so typos don't silently
fall back to defaults.

## По-русски

`make-assets` — CLI-утилита: получает путь к SVG-логотипу, в интерактивном режиме задаёт
вопросы (цвет подложки, скругление углов, отступы, тема и т.д.), генерирует все нужные
файлы для favicon/PWA рядом с логотипом и печатает HTML-код для `<head>`. Для app-иконок
логотип кладётся на подложку со скруглёнными углами; цвет подложки спрашивается в квизе.

```bash
npm i -g make-assets
make-assets ./logo.svg
```

Если рядом с логотипом или в корне проекта лежит файл `.assetsmake` (YAML, все поля
обязательны), интерактивный квиз пропускается и все настройки берутся из него —
шаблон: `examples/assetsmake.example.yml`.

## Development

```bash
npm install
npm run smoke   # generates a full icon set from examples/logo.svg into .smoke-test/
```

## Releasing

Publishing runs through GitHub Actions (`.github/workflows/publish.yml`) using
npm trusted publishing (OIDC) — no `NPM_TOKEN` secret is involved:

1. One-time setup on npmjs.com: open the package → **Settings → Trusted
   Publisher** → **GitHub Actions** and fill in:
   - Owner / Repository: `BronyDust/make-assets`
   - Workflow filename: `publish.yml`
2. Bump the version and push the tag:

   ```bash
   npm version patch   # or minor / major
   git push --follow-tags
   ```

3. The workflow verifies the tag matches `package.json`, runs a smoke test and
   publishes. Auth is a short-lived OIDC token bound to this repo + workflow
   file; provenance is attached automatically (public repos).

A freshly added trusted publisher must complete its first successful publish
within 48 hours, otherwise the configuration expires.

Manual re-publishes (same version rules apply) are possible via the
**Run workflow** button — `workflow_dispatch`.

The published package contains only `bin/`, `src/`, `README.md` and `LICENSE`
(see the `files` field in `package.json`).

## License

[MIT](./LICENSE)
