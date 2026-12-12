// tests/headers-csp.test.cjs - the worker directive has to be in the policy.
//
// Both ways, per the house rule: the shipped policies must declare
// worker-src 'self', and a policy without it must read as missing - otherwise
// the guard proves nothing. default-src 'none' is the reason the directive is
// needed at all: with no worker-src, it blocks same-origin workers.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join, dirname, resolve } = require('node:path');

const REPO_ROOT = resolve(dirname(__filename), '..');
const SURFACES = ['web/public/_headers', 'templates/site/web/public/_headers'];

function cspDirectives(text) {
  const line = text.split('\n').find((l) => l.includes('Content-Security-Policy:'));
  if (!line) return null;
  const policy = line.slice(line.indexOf('Content-Security-Policy:') + 'Content-Security-Policy:'.length);
  const out = {};
  for (const part of policy.split(';')) {
    const t = part.trim();
    if (!t) continue;
    const [name, ...values] = t.split(/\s+/);
    out[name] = values;
  }
  return out;
}

test('every shipped CSP declares worker-src', () => {
  for (const rel of SURFACES) {
    const dirs = cspDirectives(readFileSync(join(REPO_ROOT, rel), 'utf8'));
    assert.ok(dirs, `${rel}: no Content-Security-Policy line`);
    assert.deepEqual(dirs['worker-src'], ["'self'"], `${rel}: worker-src must be 'self'`);
    assert.deepEqual(dirs['default-src'], ["'none'"], `${rel}: default-src must stay 'none'`);
  }
});

test('a policy without worker-src reads as missing', () => {
  const dirs = cspDirectives("  Content-Security-Policy: default-src 'none'; script-src 'self'");
  assert.equal(dirs['worker-src'], undefined);
});
