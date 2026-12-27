import test from 'node:test'
import assert from 'node:assert/strict'
import { resist, settle } from '../src/split.js'

test('the divider stops at the middle, never jumps or reverses, and stays in range', () => {
  assert.equal(resist(0.5), 0.5)
  assert.equal(resist(0.54), 0.5)
  assert.equal(resist(0.46), 0.5)
  assert.ok(resist(0.56) > 0.5, 'lets go when pulled')
  assert.equal(resist(0.6), 0.6)
  let last = resist(0)
  for (let at = 0; at <= 1; at += 0.001) {
    const now = resist(at)
    assert.ok(now >= last - 1e-9 && now - last < 0.004 && now >= 0.28 && now <= 0.72)
    last = now
  }
  assert.equal(settle(0.48), 0.5)
  assert.equal(settle(0.54), 0.54)
})
