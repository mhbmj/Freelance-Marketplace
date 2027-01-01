import { useEffect, useRef, useState } from 'react'
import { fetchCatalog } from './catalogApi'

// Keep open forms mounted. If an alert arrives during a write, refresh after it finishes.
export function useProjectUpdates(url, pending, setData, setNotice, setWarning) {
  const dirty = useRef(false)
  useEffect(() => {
    let controller
    function refresh() {
      dirty.current = true
      if (pending) return
      controller?.abort()
      controller = new AbortController()
      const { signal } = controller
      fetchCatalog(url, signal).then(data => {
        if (signal.aborted) return
        dirty.current = false
        setData(data)
        setNotice('')
      }).catch(() => {
        if (!signal.aborted) setWarning('دریافت آخرین وضعیت ممکن نشد. صفحه را تازه کنید.')
      })
    }
    if (dirty.current) refresh()
    window.addEventListener('project-alerts-changed', refresh)
    return () => {
      controller?.abort()
      window.removeEventListener('project-alerts-changed', refresh)
    }
  }, [url, pending, setData, setNotice, setWarning])
}

export default function useCatalog(url, refresh = 0) {
  const [result, setResult] = useState({})
  useEffect(() => {
    if (!url) return
    const controller = new AbortController()
    fetchCatalog(url, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ url, data })
    }).catch(error => {
      if (!controller.signal.aborted) setResult(previous => previous.url === url && previous.data && error.cause !== 401 ? previous : { url, error })
    })
    return () => controller.abort()
  }, [url, refresh])
  return result.url === url ? result : {}
}
