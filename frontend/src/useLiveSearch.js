import { useState } from 'react'

export default function useLiveSearch() {
  const [filters, setFilters] = useState(() => new URLSearchParams(location.search))
  function update(name, value) {
    const next = new URLSearchParams(filters)
    next.delete('page')
    if (value) next.set(name, value)
    else next.delete(name)
    window.history.replaceState(window.history.state, '', location.pathname + (next.size ? '?' + next : ''))
    setFilters(next)
  }
  return [filters, update]
}
