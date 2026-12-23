import Attachment from './Attachment'
import ValidatedForm, { Control } from './ValidatedForm'
import { useEffect, useRef } from 'react'
import ThreeDot from './ThreeDot'

const time = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })

export function Message({ item, submit, pending }) {
  return <article className={'w-fit max-w-[95%] space-y-2 rounded-2xl p-4 text-sm sm:max-w-[85%] ' + (item.mine ? 'bg-pink-50' : 'ms-auto bg-slate-50')}>
    {item.subject && <h3 className="font-bold">{item.subject}</h3>}
    <p className="whitespace-pre-line leading-7">{item.content}</p>
    {item.file && <a className="account-link" href={'/api/dashboard/messages/' + item.id + '/attachment/'}>دانلود <bdi>{item.file}</bdi></a>}
    <div className="flex flex-wrap items-center gap-3">
      <time className="text-xs text-slate-600" dateTime={item.date}>{time.format(new Date(item.date))}</time>
      {item.mine && item.read != null && <span className="text-xs text-slate-600">{item.read ? 'خوانده‌شده' : 'خوانده‌نشده'}</span>}
      {item.unread && <button className="account-link" disabled={!!pending} onClick={() => submit('read', item.id)}>
        {pending === 'read' + item.id ? <ThreeDot/> : 'علامت‌گذاری به‌عنوان خوانده‌شده'}
      </button>}
    </div>
  </article>
}

export function Notices(props) {
  return <section className="account-panel">
    <h1 className="mb-5 text-xl font-extrabold">اطلاعیه‌ها</h1>
    {props.data.pendingProposals.length > 0 && <section className="mb-6 space-y-3">
      <h2 className="font-bold">پیشنهادهای در انتظار بررسی ({props.data.pendingCount.toLocaleString('fa-IR')})</h2>
      {props.data.pendingProposals.map(bid => <a key={bid.id} id={'review-' + bid.id}
        href={'/projects/?project=' + bid.projectId + '#proposal-' + bid.id}
        className="block scroll-mt-24 rounded-2xl border border-pink-100 bg-pink-50/50 target:border-brand p-4 hover:border-pink-300">
        <strong>{bid.title}</strong>
        <p className="mt-1 text-sm text-slate-700">پیشنهاد {bid.name}</p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <time className="text-xs text-slate-600" dateTime={bid.date}>{time.format(new Date(bid.date))}</time>
          <span className="text-sm font-bold text-brand">بررسی پیشنهاد ←</span>
        </div>
      </a>)}
    </section>}
    {!props.data.pendingCount && !props.data.notices.length && <p>هنوز اطلاعیه‌ای نداری.</p>}
    <div id="project-updates" className="scroll-mt-24 space-y-5">{props.data.notices.map(item => <div key={item.id}>
      <Message {...props} item={item}/>
      {item.projectId && <a className="account-link" href={'/projects/' + item.projectId + '/workspace/'}>مشاهده فضای کاری پروژه ←</a>}
    </div>)}</div>
  </section>
}

export function Inbox(props) {
  const { data, submit, pending } = props
  const active = data.threads.find(t => t.key === data.selected)
  const projectId = data.messages[0]?.projectId
  const history = useRef(null)
  useEffect(() => {
    if (history.current) history.current.scrollTop = history.current.scrollHeight
  }, [data.selected])
  function send(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    fields.set('partner', active.partnerId)
    submit('reply', projectId, fields)
  }
  return <section>
    <h1 className="mb-5 text-2xl font-extrabold">پیام‌ها</h1>
    {!active ? <p className="account-panel">هنوز گفت‌وگویی نداری.</p> :
      <div className="grid grid-cols-1 overflow-hidden rounded-3xl border bg-white shadow-sm md:grid-cols-[13rem_minmax(0,1fr)]">
        <nav className="max-h-48 divide-y overflow-auto border-b md:max-h-[70vh] md:border-b-0 md:border-e" aria-label="گفت‌وگوها">
          {data.threads.map(t => <a key={t.key} href={'/dashboard/?section=messages&conversation=' + t.key}
            aria-current={t.key === active.key ? 'page' : undefined}
            className={'block space-y-1 p-4 text-sm ' + (t.key === active.key ? 'bg-pink-50' : 'hover:bg-slate-50')}>
            <strong>{t.partner}</strong>
            {t.unread > 0 && <span className="ms-2 rounded-full bg-brand px-2 text-xs text-white">{t.unread.toLocaleString('fa-IR')}</span>}
            <p className="truncate text-slate-600">{t.project || t.preview}</p>
          </a>)}
        </nav>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3">
            <a href={'/users/' + active.partnerId + '/'} className="font-bold hover:text-brand">{active.partner}</a>
            {projectId && <a className="account-link" href={'/projects/' + projectId + (data.canReply ? '/workspace/' : '/')}>{active.project}</a>}
          </div>
          <div ref={history} className="max-h-[48vh] space-y-3 overflow-y-auto p-4" role="log" aria-label="پیام‌های گفتگو">
            {data.messages.map(item => <Message key={item.id} item={item} {...props}/>)}
          </div>
          {data.canReply && <ValidatedForm className="space-y-3 border-t p-4" onSubmit={send}>
            <Control as="textarea" name="content" rows={2} maxLength={4000} className="account-input" placeholder="پیامت رو بنویس…" aria-label="متن پیام"/>
            <Attachment/>
            <button disabled={!!pending} className="rounded-xl bg-brand px-6 py-2 font-bold text-white hover:bg-pink-800">
              {pending === 'reply' + projectId ? <ThreeDot inverse/> : 'ارسال پیام'}
            </button>
          </ValidatedForm>}
        </div>
      </div>}
  </section>
}
