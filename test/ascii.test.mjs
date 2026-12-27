import test from 'node:test'
import assert from 'node:assert/strict'
import { gearText } from '../src/ascii.js'

const at = (turn, tumble, partly) => gearText(120, 60, turn, tumble, partly)
const differ = (a, b) => a.join('').split('').filter((mark, i) => mark !== b.join('')[i]).length

test('the text gear fills its frame from every side, turns and tumbles', () => {
  for (let i = 0; i < 12; i++) {
    const tumble = (i * Math.PI) / 6
    const lines = at(0.1, tumble)
    assert.equal(lines.length, 60)
    assert.ok(lines.every((line) => line.length === 120))
    assert.ok(lines.join('').replaceAll(' ', '').length > 1500, `the gear shows at step ${i}`)
    // 45 teeth and 6 holes both repeat every third of a turn
    assert.ok(differ(lines, at(0.1 + (2 * Math.PI) / 3, tumble)) < 120, `wobbles at step ${i}`)
  }
  assert.ok(differ(at(0.1, 0), at(0.15, 0)) > 0, 'it turns')
  assert.ok(differ(at(0.1, 0), at(0.1, 0.5)) > 500, 'it tumbles')
  assert.ok(differ(at(0.1, 0), at(0.1, 2 * Math.PI)) < 60, 'a full tumble ends where it began')
  // looking exactly along the face
  assert.ok(at(0.1, -0.2 - Math.PI / 2).join('').trim())
  assert.ok(at(0.1, 0, true).join('').includes('.'), 'the unfinished gear has a sketched part')
})
