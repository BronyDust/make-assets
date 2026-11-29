export function buildHtmlSnippet(cfg) {
  const lines = [
    '<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">',
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    '<link rel="icon" href="/favicon-96x96.png" sizes="96x96" type="image/png">',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    `<meta name="theme-color" content="${cfg.themeColor}">`,
  ];
  if (cfg.pwa) lines.push('<link rel="manifest" href="/site.webmanifest">');
  if (cfg.mstile) {
    lines.push(`<meta name="msapplication-TileColor" content="${cfg.tileColor}">`);
    lines.push('<meta name="msapplication-config" content="/browserconfig.xml">');
  }
  return lines.join('\n');
}

export function buildManifest(cfg) {
  const manifest = {
    id: '/',
    name: cfg.name,
    short_name: cfg.shortName,
    icons: [
      { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
      { src: '/maskable-icon-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    start_url: '/',
    display: 'standalone',
    background_color: cfg.backgroundColor,
    theme_color: cfg.themeColor,
  };
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

export function buildBrowserconfig(cfg) {
  return `<?xml version="1.0" encoding="utf-8"?>
<browserconfig>
  <msapplication>
    <tile>
      <square150x150logo src="/mstile-150x150.png"/>
      <TileColor>${cfg.tileColor}</TileColor>
    </tile>
  </msapplication>
</browserconfig>
`;
}
