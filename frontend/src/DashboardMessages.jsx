import ProjectChat from './ProjectChat'
import { useEffect, useRef, useState } from 'react'
import Message from './Message'

const time = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })

function ProjectNotice({ item, submit, pending }) {
  return <article className={'rounded-2xl border p-4 text-right sm:p-5 ' +
    (item.unread ? 'border-pink-200 bg-pink-50/40' : 'border-slate-200 bg-white')}>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <h2 className="font-bold">{item.subject || 'به‌روزرسانی پروژه'}</h2>
      {item.unread && <span className="rounded-full bg-pink-100 px-2 py-1 text-xs font-bold text-brand">جدید</span>}
      <time className="text-xs text-slate-500 sm:ms-auto" dateTime={item.date}>{time.format(new Date(item.date))}</time>
    </div>
    <p className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-700">{item.content}</p>
    {item.file && <a className="account-link" href={'/api/dashboard/messages/' + item.id + '/attachment/'}>دانلود <bdi>{item.file}</bdi></a>}
    {(item.projectId || item.unread) && <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-200/80 pt-3">
      {item.projectId && <a className="account-link" href={'/projects/' + item.projectId + (item.proposalId ? '/#proposal-' + item.proposalId : '/workspace/')}>
        {item.proposalId ? 'بررسی پیشنهاد قرارداد ←' : 'مشاهده فضای کاری پروژه ←'}
      </a>}
      {item.unread && <button className="flex items-center gap-1.5 py-1 text-sm font-medium text-slate-600 hover:text-brand disabled:opacity-60"
        disabled={!!pending} onClick={() => submit('read', item.id)}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m2 12 5 5L17 7m-5 9 2 2 8-10"/>
        </svg>
        {pending === 'read' + item.id ? 'در حال ثبت…' : 'علامت‌گذاری به‌عنوان خوانده‌شده'}
      </button>}
    </div>}
  </article>
}

export function Notices(props) {
  return <section dir="rtl" className="rounded-3xl border border-slate-200 bg-white p-4 text-right shadow-sm sm:p-6">
    <div className="mb-5 flex flex-wrap items-center gap-3">
      <h1 className="text-xl font-extrabold">اطلاعیه‌ها</h1>
      {props.data.updates > 0 && <span className="rounded-full bg-pink-50 px-3 py-1 text-xs font-bold text-brand">{props.data.updates.toLocaleString('fa-IR')} خوانده‌نشده</span>}
    </div>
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
    <div id="project-updates" className="scroll-mt-24 space-y-3">
      {props.data.notices.map(item => <ProjectNotice key={item.id} item={item} {...props}/>)}
    </div>
  </section>
}

export function Inbox(props) {
  const { data, token } = props
  // New activity may reorder threads. Never replace an open conversation or its draft.
  const [opened, setOpened] = useState(data)
  useEffect(() => {
    if (!opened.selected && data.selected) setOpened(data)
  }, [opened.selected, data])
  const thread = opened.selected && opened.selected !== data.selected ? opened : data
  const active = thread.threads.find(t => t.key === thread.selected)
  const projectId = active?.projectId
  const [liveMode, setLiveMode] = useState(null)
  const mode = liveMode || thread.mode
  const history = useRef(null)
  useEffect(() => {
    if (history.current) history.current.scrollTop = history.current.scrollHeight
  }, [thread.selected])
  return <section>
    <h1 className="mb-5 text-2xl font-extrabold">پیام‌ها</h1>
    {!active ? <p className="account-panel">هنوز گفت‌وگویی نداری.</p> :
      <div className="grid grid-cols-1 overflow-hidden rounded-3xl border bg-white shadow-sm md:grid-cols-[13rem_minmax(0,1fr)]">
        <nav className="max-h-36 divide-y sm:max-h-48 overflow-auto border-b md:max-h-[70vh] md:border-b-0 md:border-e" aria-label="گفت‌وگوها">
          {data.threads.map(t => <a key={t.key} href={'/dashboard/messages/?conversation=' + t.key + '#conversation'}
            aria-current={t.key === active.key ? 'page' : undefined}
            className={'block space-y-1 px-4 py-3 text-sm ' + (t.key === active.key ? 'bg-pink-50' : 'hover:bg-slate-50')}>
            <div className="flex items-center gap-2">
              <strong className="min-w-0 truncate">{t.partner}</strong>
              {t.unread > 0 && <span className="shrink-0 rounded-full bg-brand px-2 text-xs text-white">{t.unread.toLocaleString('fa-IR')}</span>}
            </div>
            <p className="truncate text-slate-600">{t.project || t.preview}</p>
            {t.project && t.preview && <p className="truncate text-xs text-slate-500">{t.preview}</p>}
          </a>)}
        </nav>
        <div id="conversation" className="min-w-0 scroll-mt-24">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3">
            <a href={'/users/' + active.partnerId + '/'} className="font-bold hover:text-brand">{active.partner}</a>
            {projectId && <a className="account-link" href={'/projects/' + projectId + (mode === 'workspace' ? '/workspace/' : '/')}>{active.project}</a>}
          </div>
          {mode === 'negotiation' && <p className="mx-4 mt-4 rounded-xl bg-indigo-50 px-3 py-2 text-sm leading-6 text-indigo-900">
            مذاکره پیش از قرارداد · این گفت‌وگو به معنی پذیرش پیشنهاد نیست.
          </p>}
          {mode === 'closed' && <p className="px-4 pt-3 text-sm text-slate-600">مذاکره پایان یافته و فقط تاریخچه قابل مشاهده است.</p>}
          {thread.canReply ? <ProjectChat closed={mode === 'closed'} onMode={setLiveMode} key={active.key} inbox projectId={projectId} partner={active.partnerId}
            token={token} initial={thread.messages}/> :
            <div ref={history} className="max-h-[48vh] space-y-3 overflow-y-auto p-4" role="log" aria-label="پیام‌های گفتگو">
              {thread.messages.map(item => <Message key={item.id} item={item} {...props}/>)}
            </div>}
        </div>
      </div>}
  </section>
}
