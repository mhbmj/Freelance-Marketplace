import test from 'node:test'
import assert from 'node:assert/strict'
import { dashboardModel, nextDelivery } from './dashboardModel.js'

const owned = { id: 1, status: 'SUBMITTED' }
const assigned = { id: 2, status: 'IN_PROGRESS' }
const mixed = { my_projects: [owned], in_progress: [owned, assigned], proposals: [{ projectId: 2 }] }

test('employer sees own active projects and keeps previous bids accessible', () => {
  const view = dashboardModel(mixed, true)
  assert.equal(view.initial, 'my_projects')
  assert.deepEqual(view.current, [owned])
  assert.ok(view.tabs.includes('proposals'))
})

test('freelancer sees assigned work separately from projects they posted', () => {
  const view = dashboardModel(mixed, false)
  assert.equal(view.initial, 'in_progress')
  assert.deepEqual(view.current, [assigned])
  assert.ok(view.tabs.includes('my_projects'))
})

test('empty profiles have role-specific tabs', () => {
  const empty = { my_projects: [], in_progress: [], proposals: [] }
  assert.equal(dashboardModel(empty, false).initial, 'proposals')
  assert.ok(!dashboardModel(empty, true).tabs.includes('proposals'))
  assert.ok(!dashboardModel(empty, false).tabs.includes('my_projects'))
})

test('delivery priority skips submitted projects and orders revisions by deadline', () => {
  const urgent = { status: 'REVISION_REQUESTED', deadline: '2026-10-01' }
  const projects = [assigned, { ...owned, deadline: '2026-09-01' }, { ...assigned, deadline: '2026-11-02' }, urgent]
  assert.equal(nextDelivery(projects), urgent)
  assert.equal(nextDelivery([owned]), undefined)
  assert.equal(nextDelivery([assigned]), assigned)
})
