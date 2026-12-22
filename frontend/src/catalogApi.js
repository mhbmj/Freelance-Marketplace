export function catalogRoute(search, pathname = '') {
  const params = new URLSearchParams(search)
  const filters = new URLSearchParams()
  for (const key of ['q', 'category', 'pricing_type', 'page']) {
    const value = params.get(key)?.trim()
    if (value) filters.set(key, value)
  }
  const id = /^\/projects\/(\d+)\/?$/.exec(pathname)?.[1] ?? params.get('project')
  const detail = id !== null
  const valid = !detail || /^[1-9][0-9]{0,17}$/.test(id)
  const url = detail ? '/api/projects/' + id + '/' : '/api/projects/?' + filters
  return { filters, detail, url: valid ? url : null }
}

export function linkTo(filters, changes = {}) {
  const next = new URLSearchParams(filters)
  for (const [key, value] of Object.entries(changes)) {
    if (value == null) next.delete(key)
    else next.set(key, value)
  }
  return '?' + next
}

export async function fetchCatalog(url, signal) {
  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } })
  if (!response.ok) throw new Error('Catalog request failed', { cause: response.status })
  return response.json()
}
