// The accent mask must follow --accent, not a fixed blue hue (issue #76).
'use strict'
const test = require('node:test')
const assert = require('node:assert')

test('the accent matcher follows --accent, not a fixed blue hue', async () => {
  const { accentMatcher } = await import('../templates/site/web/scripts/accent.mjs')
  const orange = accentMatcher('#f76006')
  assert.equal(orange(247, 96, 6), true)
  assert.equal(orange(9, 174, 160), false, 'the teal illustration must not be the accent')
  const blue = accentMatcher('#6d8cff')
  assert.equal(blue(109, 140, 255), true)
  assert.equal(blue(247, 96, 6), false)
})

test('the tolerance knob widens the accent band', async () => {
  const { accentMatcher } = await import('../templates/site/web/scripts/accent.mjs')
  assert.equal(accentMatcher('#f76006', 10)(247, 120, 6), false)
  assert.equal(accentMatcher('#f76006', 255)(247, 120, 6), true)
})
