export default {
  name: 'Vant',
  url: 'https://vant.creadev.org',
  repo: 'https://github.com/dhaupin/vant',
  description: 'A memory-first agent OS with a durable brain, governed crews, and local-first persistence.',
  tagline: 'The agent OS that remembers its own work.',
  author: 'dhaupin',
  keywords: 'agent, memory, mcp, local-first',
  web: {
    mode: 'external',
    apps: [
      {
        name: 'home',
        root: 'web/home',
        dist: 'dist',
        identityView: 'src/site.config.js',
        tokens: 'src/themes/active.css',
        build: 'build:home',
      },
      {
        name: 'dashboard',
        root: 'web/dashboard',
        dist: 'dist',
        identityView: 'src/site.config.js',
        tokens: 'src/themes/active.css',
        build: 'build:dashboard',
      },
    ],
  },
  integrations: [],
}
