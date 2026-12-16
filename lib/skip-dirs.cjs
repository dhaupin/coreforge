'use strict'

// Directories that hold someone else's files. A gate that walks the tree for
// the site's own prose must not read a virtualenv, a dependency cache, or a
// build output: a third-party README's marketing copy is not this site's claim,
// and scanning it reds an honest tree. (mycelium's `.venv` carried a faiss
// README with a superlative performance claim, and the fiction gate failed the
// whole battery for it - the tree had done nothing wrong.)
const SKIP_DIRS = new Set([
  // dependencies and package caches
  'node_modules', 'vendor', '.bundle', 'site-packages',
  '.venv', 'venv', '.tox', '.nox', '__pycache__', '.pytest_cache', '.mypy_cache',
  // build products
  'target', 'dist', 'build', 'coverage', '.cache',
  '_site', '.prestruct', '.jekyll-cache',
  // vcs
  '.git',
])

module.exports = { SKIP_DIRS }
