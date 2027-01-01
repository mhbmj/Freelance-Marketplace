import test from 'node:test'
import assert from 'node:assert/strict'
import { destination } from './legacyRoutes.js'

test('old reset links move credentials into a fragment without redirecting the new form', () => {
  assert.equal(destination('/password-reset/MQ/abc-123/'), '/password-reset/#MQ/abc-123')
  for (const path of ['/password-reset/', '/password-reset/done/', '/password-reset/MQ/abc/extra/', '/login/']) {
    assert.equal(destination(path), null)
  }
})

test('old actions open the correct screen without performing mutations', () => {
  assert.equal(destination('/dashboard/messages/6/attachment/'), '/api/dashboard/messages/6/attachment/')
  assert.equal(destination('/submissions/9/attachment/'), '/api/submissions/9/attachment/')
  assert.equal(destination('/switch-role/'), '/select-role/')
  assert.equal(destination('/projects/12/publish/'), '/dashboard/?tab=my_projects&subtab=draft#entry-12')
  assert.equal(destination('/proposals/54/withdraw/'), '/dashboard/?tab=proposals#entry-54')
  assert.equal(destination('/proposals/77/review/'), '/dashboard/?section=announcements#review-77')
  assert.equal(destination('/logout/'), null)
})
