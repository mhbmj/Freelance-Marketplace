import { useEffect, useState } from 'react'

const groups = [
  ['count', 'proposalId', 'پیشنهادهای منتظر بررسی', 'پیشنهاد جدید', 'announcements'],
  ['messages', 'messageId', 'پیام‌های خوانده‌نشده', 'پیام جدید', 'messages'],
  ['updates', 'updateId', 'قراردادها و تغییرات پروژه', 'اطلاعیه جدید پروژه', 'announcements'],
]
const fa = value => value.toLocaleString('fa-IR')

export default function Notifications({ trigger, expanded, toggle, alerts, onAlerts }) {
  const [notice, setNotice] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let request
    let previous
    let revision = 0
    const latest = {}
    async function refresh() {
      if (document.hidden) return
      request?.abort()
      request = new AbortController()
      const { signal } = request
      try {
        const response = await fetch('/api/dashboard/proposal-alerts/', { signal })
        if (response.status === 401) {
          onAlerts(null)
          setNotice(null)
          setFailed(true)
          return
        }
        if (!response.ok) throw new Error()
        const next = await response.json()
        if (signal.aborted) return
        setFailed(false)
        const fresh = groups.filter(([, id]) => next[id] > (latest[id] || 0))
        for (const [, id] of groups) latest[id] = Math.max(latest[id] || 0, next[id] || 0)
        if (previous && fresh.length) setNotice(fresh)
        if (previous && groups.some(([key, id]) => key !== 'messages' &&
          (next[key] !== previous[key] || next[id] !== previous[id]))) {
          window.dispatchEvent(new Event('project-alerts-changed'))
        }
        if (!previous || groups.some(([key, id]) => next[key] !== previous[key] || next[id] !== previous[id])) {
          if (previous) revision++
          previous = next
          onAlerts({ ...next, revision })
        }
      } catch {
        if (!signal.aborted) setFailed(true)
      }
    }
    refresh()
    const timer = setInterval(refresh, 10000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('proposal-reviewed', refresh)
    window.addEventListener('chat-read', refresh)
    return () => {
      request?.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('proposal-reviewed', refresh)
      window.removeEventListener('chat-read', refresh)
    }
  }, [onAlerts])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(timer)
  }, [notice])

  const total = groups.reduce((sum, [key]) => sum + (alerts?.[key] || 0), 0)
  return <div className="shrink-0 lg:relative">
    <button ref={trigger} type="button" aria-controls="notifications" aria-expanded={expanded}
      aria-label={total ? fa(total) + ' اعلان' : 'اعلان‌ها'} onClick={toggle}
      className="relative grid size-10 place-items-center rounded-full text-slate-700 hover:bg-slate-50 hover:text-brand">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M18 9a6 6 0 0 0-12 0c0 5-2 6-3 8h18c-1-2-3-3-3-8ZM10 21a3 3 0 0 0 4 0"/>
      </svg>
      {total > 0 && <span dir="ltr" className="absolute end-0 -top-1 min-w-5 rounded-full bg-brand px-1 text-xs font-bold leading-5 text-white ring-2 ring-white">
        {total > 99 ? '۹۹+' : fa(total)}
      </span>}
    </button>
    <section id="notifications" hidden={!expanded} aria-label="اعلان‌ها"
      className="absolute left-4 top-full max-h-[calc(100dvh-7rem)] w-80 max-w-[calc(100vw-2rem)] overflow-auto rounded-2xl border border-slate-100 bg-white p-3 text-sm shadow-xl shadow-slate-900/10 lg:left-0 lg:mt-3">
      <h2 className="mb-1 border-b border-slate-100 px-2 pb-3 pt-1 font-extrabold">اعلان‌ها</h2>
      {failed ? <p className="p-2 text-amber-800">به‌روزرسانی اعلان‌ها انجام نشد.</p>
        : !alerts ? <p className="p-2">در حال دریافت…</p>
        : !total && <p className="p-2 text-slate-500">اعلان جدیدی نداری.</p>}
      {groups.map(([key, , label, , section]) => <a key={key} href={'/dashboard/?section=' + section + (key === 'updates' ? '#project-updates' : '')}
        className="flex items-center justify-between gap-2 rounded-xl px-2 py-3 hover:bg-pink-50 hover:text-brand">
        {label}
        <span className={alerts?.[key] ? 'font-bold text-brand' : 'text-slate-500'}>{alerts ? fa(alerts[key]) : '–'}</span>
      </a>)}
    </section>
    <div role="status" className="fixed bottom-5 left-4 z-50 max-w-[calc(100vw-2rem)]">
      {notice && <div className="flex items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg">
        <div className="grid gap-2">
          {notice.map(([key, , , label, section]) => <a className="hover:underline" key={key}
            href={'/dashboard/?section=' + section + (key === 'updates' ? '#project-updates' : '')}>{label} ←</a>)}
        </div>
        <button type="button" aria-label="بستن اعلان" className="size-8 text-xl" onClick={() => setNotice(null)}>×</button>
      </div>}
    </div>
  </div>
}
