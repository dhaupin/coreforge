export default {
  name: 'Gistory',
  url: 'https://gistory.creadev.org',
  repo: 'https://github.com/dhaupin/gistory',
  description: 'On-device, encrypted prompt history and mounts for AI workflows, built for local-first teams.',
  tagline: 'The prompt keeper that trusts you with the keys.',
  author: 'dhaupin',
  keywords: 'prompts, history, encryption, local-first',
  web: {
    mode: 'external',
    root: '.',
    dist: 'dist',
    identityView: 'src/site.config.js',
    tokens: 'src/themes/active.css',
    build: 'build',
  },
  integrations: [],
}
