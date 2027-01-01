import { useEffect, useState } from 'react'

const storageKey = 'market:success'

// Save only the confirmation text, never form data or account details.
export function rememberSuccess(message) {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify({ message, expires: Date.now() + 30000 }))
  } catch {
    // A blocked storage API must not interrupt a successful submission.
  }
}

export default function SuccessNotice() {
  const [message, setMessage] = useState('')
  useEffect(() => {
    try {
      const notice = JSON.parse(sessionStorage.getItem(storageKey))
      sessionStorage.removeItem(storageKey)
      if (notice?.expires > Date.now() && typeof notice.message === 'string') setMessage(notice.message)
    } catch {
      // Storage is optional.
    }
  }, [])
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 5000)
    return () => clearTimeout(timer)
  }, [message])

  return <div role="status" className="fixed inset-x-4 bottom-5 z-40 mx-auto w-fit max-w-[calc(100%-2rem)]">
    {message && <div className="feedback-success flex items-center gap-3 shadow-lg">
      <svg className="shrink-0" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>
      </svg>
      {message}
      <button type="button" className="size-8 shrink-0 rounded-lg text-xl hover:bg-teal-100" aria-label="بستن پیام" onClick={() => setMessage('')}>×</button>
    </div>}
  </div>
}
