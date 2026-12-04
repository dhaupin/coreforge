// The shell's structural surfaces: the files that SHIP the identity and the
// placeholders the shell owns. Page body copy (web/src/pages/*) and docs prose
// (docs/*.md, README, CHANGELOG) are the adopter's own writing and are
// deliberately out of scope, so a site may talk about FORGE-TODO without
// tripping the residue gate.
export const SURFACES = [
  'web/index.html',
  'web/ssr.config.js',
  'web/vite.config.js',
  'web/src/App.jsx',
  'web/src/AppIslands.jsx',
  'web/src/AppLayout.jsx',
  'web/src/main.jsx',
  'web/src/islands.js',
  'web/src/site.js',
  'web/src/theme.js',
  'web/src/components/Nav.jsx',
  'web/src/components/Footer.jsx',
  'web/src/components/navItems.js',
  'web/src/components/ThemeSwitch.jsx',
  'web/src/components/SchemeSwitch.jsx',
  'web/src/hooks/usePageMeta.js',
  'web/public/site.webmanifest',
  'docs/_config.yml',
  'docs/freestruct.config.yml',
  'docs/_layouts/default.html',
  'docs/_data/nav.yml',
]
