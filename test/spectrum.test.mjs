import test from 'node:test'
import assert from 'node:assert/strict'
import { stepTo } from '../src/spectrum.js'

test('chart keys move the reading, stay on the chart and leave other keys alone', () => {
  assert.equal(stepTo('ArrowRight', 40, 385), 41)
  assert.equal(stepTo('ArrowLeft', 0, 385), 0)
  assert.equal(stepTo('PageUp', 380, 385), 385)
  assert.equal(stepTo('Home', 200, 385), 0)
  assert.equal(stepTo('End', 200, 385), 385)
  assert.equal(stepTo('Tab', 200, 385), undefined)
})
