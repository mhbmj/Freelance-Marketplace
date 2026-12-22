import test from 'node:test'
import assert from 'node:assert/strict'
import { filterGroups } from './skillSearch.js'

const groups = [
  { name: 'هنر و خلاقیت', skills: ['طراحی گرافیک', 'رابط کاربری UI/UX'] },
  { name: 'نرم‌افزار', skills: ['طراحی سایت', 'توسعه وب'] },
]

test('category matches retain every skill and normalize Persian spaces', () => {
  assert.deepEqual(filterGroups(groups, ' نرم  افزار '), [groups[1]])
  assert.deepEqual(filterGroups(groups, '   '), groups)
})

test('skill matches narrow each group without mutating the directory', () => {
  assert.deepEqual(filterGroups(groups, 'طراحي').map(g => g.skills), [['طراحی گرافیک'], ['طراحی سایت']])
  assert.deepEqual(filterGroups(groups, 'گرافيك')[0].skills, ['طراحی گرافیک'])
  assert.deepEqual(filterGroups(groups, 'ui/ux')[0].skills, ['رابط کاربری UI/UX'])
  assert.deepEqual(filterGroups(groups, 'ناموجود'), [])
  assert.equal(groups[0].skills.length, 2)
})
