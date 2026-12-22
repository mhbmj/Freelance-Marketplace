import { test } from 'node:test'
import assert from 'node:assert/strict'
import { catalogRoute, linkTo, fetchCatalog } from './catalogApi.js'

test('detail and return links preserve filters, Persian query and page', () => {
  const list = catalogRoute('?q=طراحی+وب&category=3&pricing_type=HOURLY&page=2')
  const detail = catalogRoute(linkTo(list.filters, { project: 17 }))
  assert.equal(detail.url, '/api/projects/17/')
  const back = catalogRoute(linkTo(detail.filters))
  assert.equal(back.url, list.url)
  assert.equal(back.filters.get('q'), 'طراحی وب')
  assert.equal(back.filters.get('page'), '2')
  assert.equal(back.detail, false)
})

test('pagination only changes the page and removes empty filters', () => {
  const { filters } = catalogRoute('?q=Python&category=&pricing_type=&page=2&extra=1')
  assert.equal(linkTo(filters, { page: 3 }), '?q=Python&page=3')
  assert.equal(linkTo(filters), '?q=Python&page=2')
})

test('direct project links preserve search filters and take precedence over query ids', () => {
  const route = catalogRoute('?project=2&q=React', '/projects/17/')
  assert.equal(route.url, '/api/projects/17/')
  assert.equal(route.filters.get('q'), 'React')
})

test('invalid project identifiers never form a request path', () => {
  for (const id of ['0', '-1', 'abc', '../categories', '']) {
    assert.equal(catalogRoute('?project=' + id).url, null)
  }
})

test('JSON fetch forwards the signal and preserves API errors', async t => {
  const signal = new AbortController().signal
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.signal, signal)
    assert.equal(options.headers.Accept, 'application/json')
    return url === '/api/categories/' ? Response.json([{ id: 1 }]) : new Response('', { status: 404 })
  })
  assert.deepEqual(await fetchCatalog('/api/categories/', signal), [{ id: 1 }])
  await assert.rejects(fetchCatalog('/api/projects/1/', signal), { cause: 404 })
})
