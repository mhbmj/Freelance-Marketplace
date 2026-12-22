import { useEffect, useState } from 'react'
import { fetchCatalog } from './catalogApi'

export default function useCatalog(url) {
  const [result, setResult] = useState({})
  useEffect(() => {
    if (!url) return
    const controller = new AbortController()
    fetchCatalog(url, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ url, data })
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ url, error })
    })
    return () => controller.abort()
  }, [url])
  return result.url === url ? result : {}
}
