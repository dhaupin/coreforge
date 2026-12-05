#!/usr/bin/env node
'use strict'

// check-overlays - the overlay contracts, read from the primitive's source.
// A source-level gate (axe belongs to the eyestruct/crashtest lane later):
// what it can prove is that the code carries the contract at all.
//
//   Dialog  - role="dialog" + aria-modal="true" + aria-labelledby, Escape,
//             a Tab wrap, a scroll lock, and focus RETURNED on close
//   Toast   - role="status" + aria-live (a toast that is not announced is a
//             toast only sighted users get)
//   Popover - aria-expanded/aria-controls, Escape, outside press, focus back
//             to the toggle
//
// Plus the hygiene leg: no component ships its own `<style>` block. A
// component's CSS belongs to the themed stylesheet, where the pack reaches it
// - the apps menu carried one, and its radius/padding/shadow were literals no
// theme could retune.

const fs = require('node:fs')
const path = require('node:path')

const flag = (name) => {
  const i = process.argv.indexOf(name)
  return i === -1 ? null : process.argv[i + 1]
}
const ROOT = path.resolve(flag('--root') || path.join(__dirname, '..', '..'))
const SRC = path.join(ROOT, 'web', 'src')
const OVERLAY = path.join(SRC, 'components', 'Overlay.jsx')

const problems = []

function block(text, name) {
  const start = text.indexOf(`export function ${name}`)
  if (start === -1) return null
  const next = text.indexOf('export function ', start + 1)
  return text.slice(start, next === -1 ? text.length : next)
}

if (!fs.existsSync(OVERLAY)) {
  problems.push('web/src/components/Overlay.jsx is missing - the shell ships Dialog/Toast/Popover')
} else {
  const text = fs.readFileSync(OVERLAY, 'utf8')
  const dialog = block(text, 'Dialog')
  const toast = block(text, 'Toast')
  const popover = block(text, 'Popover')
  if (!dialog) problems.push('Overlay.jsx: no Dialog export')
  else {
    for (const [needle, why] of [
      ['role="dialog"', 'a dialog needs role="dialog"'],
      ['aria-modal="true"', 'a dialog needs aria-modal="true"'],
      ['aria-labelledby', 'a dialog must be labelled'],
      ["'Escape'", 'a dialog must close on Escape'],
      ["'Tab'", 'a dialog must trap Tab'],
      ['returnTo', 'a dialog must return focus to what opened it'],
      ['overflow', 'a dialog must lock the page scroll'],
    ]) {
      if (!dialog.includes(needle)) problems.push(`Overlay.jsx: Dialog ${why} (missing ${needle})`)
    }
  }
  if (!toast) problems.push('Overlay.jsx: no Toast export')
  else if (!/role="status"/.test(toast) || !/aria-live/.test(toast)) problems.push('Overlay.jsx: Toast must announce (role="status" + aria-live)')
  if (!popover) problems.push('Overlay.jsx: no Popover export')
  else {
    for (const [needle, why] of [
      ['aria-expanded', 'a popover must expose aria-expanded'],
      ['aria-controls', 'a popover must expose aria-controls'],
      ["'Escape'", 'a popover must close on Escape'],
      ['pointerdown', 'a popover must close on an outside press'],
      ['toggle.current?.focus', 'a popover must return focus to its toggle'],
    ]) {
      if (!popover.includes(needle)) problems.push(`Overlay.jsx: Popover ${why} (missing ${needle})`)
    }
  }
}

let components = 0
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(p)
    else if (entry.name.endsWith('.jsx')) {
      components++
      const raw = fs.readFileSync(p, 'utf8')
      const text = raw.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/^\s*\/\/.*$/gm, (m) => ' '.repeat(m.length))
      const hit = text.indexOf('<style>')
      if (hit !== -1) {
        const line = text.slice(0, hit).split('\n').length
        problems.push(`${path.relative(ROOT, p)}:${line}: ships a <style> block - move it to the themed stylesheet`)
      }
    }
  }
}

if (fs.existsSync(SRC)) walk(SRC)

if (problems.length) {
  console.error(`OVERLAYS: FAIL (${problems.length} problem(s))`)
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}
console.log(`OVERLAYS: PASS (Dialog/Toast/Popover contracts present, ${components} component(s) carry no inline <style>)`)
