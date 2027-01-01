import ThreeDot from './ThreeDot'

const time = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })

export default function Message({ item, submit, pending, inbox }) {
  return <article className={inbox
    ? 'w-fit max-w-[88%] space-y-1 px-4 py-2.5 text-sm sm:max-w-[75%] ' +
      (item.mine ? 'rounded-2xl rounded-tr-sm bg-pink-50' : 'ms-auto rounded-2xl rounded-tl-sm bg-white ring-1 ring-slate-100')
    : 'w-fit max-w-[95%] space-y-2 rounded-2xl p-4 text-sm sm:max-w-[85%] ' + (item.mine ? 'bg-pink-50' : 'ms-auto bg-slate-50')}>
    {item.subject && <h3 className="font-bold">{item.subject}</h3>}
    <p className="whitespace-pre-line leading-7">{item.content}</p>
    {item.file && <a className="account-link" href={'/api/dashboard/messages/' + item.id + '/attachment/'}>دانلود <bdi>{item.file}</bdi></a>}
    <div className="flex flex-wrap items-center gap-3">
      <time className="text-xs text-slate-500" dateTime={item.date} title={time.format(new Date(item.date))}>{time.format(new Date(item.date))}</time>
      {item.mine && item.read != null && <span className="text-xs text-slate-600">{inbox
        ? <span className={item.read ? 'text-teal-700' : ''} title={item.read ? 'خوانده‌شده' : 'خوانده‌نشده'}>
          <span aria-hidden="true">{item.read ? '✓✓' : '✓'}</span>
          <span className="sr-only">{item.read ? 'خوانده‌شده' : 'خوانده‌نشده'}</span>
        </span> : item.read ? 'خوانده‌شده' : 'خوانده‌نشده'}</span>}
      {item.unread && submit && <button className="account-link" disabled={!!pending} onClick={() => submit('read', item.id)}>
        {pending === 'read' + item.id ? <ThreeDot/> : 'علامت‌گذاری به‌عنوان خوانده‌شده'}
      </button>}
    </div>
  </article>
}
