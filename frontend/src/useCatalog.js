import { useEffect, useState } from 'react'
import { fetchCatalog } from './catalogApi'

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
