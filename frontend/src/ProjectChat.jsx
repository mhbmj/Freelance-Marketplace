import { useEffect, useRef, useState } from 'react'
import Attachment from './Attachment'
import Message from './Message'
import ValidatedForm, { Control, FieldError } from './ValidatedForm'

export default function ProjectChat({ projectId, partner, token, initial, inbox = false, closed = false, onMode }) {
  const [messages, setMessages] = useState(initial)
  const [presence, setPresence] = useState('connecting')
  const [sending, setSending] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [unseen, setUnseen] = useState(false)
  const log = useRef(null)
  const follow = useRef(true)
  const after = useRef(initial.at(-1)?.id || 0)
  const acknowledged = useRef(0)
  const last = messages.at(-1)?.id

  function scrollDown() {
    follow.current = true
    log.current.scrollTop = log.current.scrollHeight
    setUnseen(false)
  }

  useEffect(() => {
    if (follow.current) scrollDown()
    else setUnseen(true)
  }, [last])

  useEffect(() => {
    if (closed) return
    const controller = new AbortController()
    const { signal } = controller
    let busy = false
    async function sync() {
      if (busy || document.hidden || signal.aborted) return
      busy = true
      const box = log.current.getBoundingClientRect()
      const visible = follow.current && box.bottom > 80 && box.bottom <= window.innerHeight
      const seen = visible && after.current > acknowledged.current ? after.current : 0
      const body = new URLSearchParams({ partner, inbox: inbox ? 1 : 0, after: after.current, seen })
      const timeout = setTimeout(() => {
        if (!signal.aborted) setRefresh(value => value + 1)
      }, 12000)
      try {
        const response = await fetch('/api/projects/' + projectId + '/chat/', {
          method: 'POST', headers: { 'X-CSRFToken': token }, body, signal,
        })
        if (response.status === 403 && inbox && !signal.aborted) {
          onMode('closed')
          return
        }
        if (!response.ok) throw new Error()
        const result = await response.json()
        if (signal.aborted) return
        onMode?.(result.mode)
        setPresence(result.online ? 'online' : 'away')
        if (seen) acknowledged.current = seen
        if (result.marked) window.dispatchEvent(new Event('chat-read'))
        const unread = new Set(result.unreadSent)
        const added = result.messages
        if (added.length) after.current = added.at(-1).id
        setMessages(previous => {
          const changed = item => item.mine && !item.read && !unread.has(item.id)
          if (!added.length && !previous.some(changed)) return previous
          return previous.map(item => changed(item) ? { ...item, read: true } : item).concat(added)
        })
      } catch {
        if (!signal.aborted) setPresence('retry')
      } finally {
        clearTimeout(timeout)
        busy = false
      }
    }
    sync()
    const timer = setInterval(sync, 3000)
    document.addEventListener('visibilitychange', sync)
    return () => {
      controller.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [projectId, partner, token, inbox, refresh, onMode, closed])

  async function send(event, setErrors) {
    event.preventDefault()
    if (sending) return
    const form = event.currentTarget
    const body = new FormData(form)
    body.set('action', 'reply')
    body.set('id', projectId)
    body.set('partner', partner)
    setSending(true)
    try {
      const response = await fetch('/api/dashboard/', { method: 'POST', headers: { 'X-CSRFToken': token }, body })
      const result = await response.json()
      if (!response.ok || !result.saved) {
        const field = result.error?.includes('فایل') && body.get('attachment')?.size ? 'attachment' : '__all__'
        setErrors({ [field]: [result.error || 'پیام ارسال نشد.'] })
        return
      }
      form.reset()
      follow.current = true
      setRefresh(value => value + 1)
    } catch {
      setRefresh(value => value + 1)
      setErrors({ __all__: ['نتیجه ارسال مشخص نیست. پیش از ارسال دوباره، پیام‌ها را بررسی کن.'] })
    } finally {
      setSending(false)
      requestAnimationFrame(() => form.elements.namedItem('content')?.focus({ preventScroll: true }))
    }
  }

  return <>
    {!closed && <div className={'flex items-center gap-2 text-xs text-slate-500 ' + (inbox ? 'px-4 pb-3 pt-1.5 sm:px-6' : 'px-5 py-3')} role="status">
      <span className={'size-2 rounded-full ' + (presence === 'online' ? 'bg-emerald-500' : 'bg-slate-300')}/>
      {presence === 'online' ? 'آنلاین در این گفت‌وگو' : presence === 'away' ? 'خارج از گفت‌وگو'
        : presence === 'retry' ? 'ارتباط قطع شده، در حال تلاش دوباره…' : 'در حال اتصال…'}
    </div>}
    <div ref={log} role="log" aria-label="پیام‌های گفتگو" tabIndex={0}
      className={'space-y-4 overflow-y-auto overscroll-contain border-y border-slate-100 p-4 [scrollbar-width:thin] ' +
        (inbox ? 'min-h-0 flex-1 bg-slate-50/50 sm:p-6' : 'max-h-[48vh] min-h-32')}
      onScroll={event => {
        const el = event.currentTarget
        follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 36
        if (follow.current) setUnseen(false)
      }}>
      {!messages.length && <p className="py-8 text-center text-sm text-slate-500">هنوز پیامی رد و بدل نشده است.</p>}
      {messages.map(item => <Message key={item.id} item={item} inbox={inbox}/>)}
    </div>
    {unseen && <button className="account-link mx-4 mt-2" onClick={scrollDown}>پیام جدید ↓</button>}
    {!closed && <ValidatedForm className={inbox ? 'max-h-[45%] shrink-0 overflow-y-auto p-2 sm:p-4' : 'p-4'} onSubmit={send}>
      <fieldset disabled={sending} className={inbox ? 'grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-end gap-1 sm:gap-2' : 'min-w-0 space-y-3'}>
        {inbox && <Attachment compact/>}
        <Control as="textarea" name="content" rows={inbox ? 1 : 2} maxLength={4000} separateError={inbox}
          className={inbox ? 'col-start-2 row-start-1 max-h-28 min-h-11 w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm leading-6 [field-sizing:content] aria-[invalid=true]:border-red-700' : 'account-input'}
          aria-label="متن پیام" placeholder={inbox ? 'پیام بنویس…' : 'پیام بنویس یا فایل بفرست…'}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && !event.repeat) {
              event.preventDefault()
              event.currentTarget.form.requestSubmit()
            }
          }}/>
        {inbox ? <>
          <button type="submit" className="col-start-3 row-start-1 grid size-11 place-items-center rounded-2xl bg-brand text-white hover:brightness-90 disabled:opacity-60"
            title="ارسال پیام" aria-label={sending ? 'در حال ارسال' : 'ارسال پیام'}>
            {sending ? '…' : <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
              <path d="M22 3 2 12l20 9-4-9 4-9ZM18 12H2"/>
            </svg>}
          </button>
          <div className="col-span-full empty:hidden">
            <FieldError name="content"/><FieldError name="attachment"/><FieldError name="__all__"/>
          </div>
        </> : <>
          <Attachment/>
          <FieldError name="__all__"/>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="hidden text-xs text-slate-500 lg:inline">خط جدید با <bdi>Shift + Enter</bdi></span>
            <button type="submit" className="btn-primary ms-auto">
              {sending ? 'در حال ارسال…' : 'ارسال پیام'}
            </button>
          </div>
        </>}
      </fieldset>
    </ValidatedForm>}
  </>
}
