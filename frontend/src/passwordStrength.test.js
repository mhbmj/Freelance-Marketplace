import test from 'node:test'
import assert from 'node:assert/strict'
import { passwordStrength } from './passwordStrength.js'

test('clearing hides the meter and short or common passwords stay weak', () => {
  assert.equal(passwordStrength(''), null)
  for (const value of ['Aa2!', 'Password123', 'admin123', '123456789012', 'abcdefghijkl']) {
    assert.equal(passwordStrength(value), 'weak')
  }
})

test('strength follows length, case and symbols with Persian or Latin input', () => {
  assert.equal(passwordStrength('sample42'), 'medium')
  assert.equal(passwordStrength('Sample42'), 'strong')
  assert.equal(passwordStrength('sample42!'), 'strong')
  assert.equal(passwordStrength('samplelong42'), 'strong')
  assert.equal(passwordStrength('آزمایش۱۲'), 'medium')
})
