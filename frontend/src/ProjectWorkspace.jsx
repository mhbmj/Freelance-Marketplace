import { useEffect, useRef, useState } from 'react'
import { Message } from './DashboardMessages'
import ThreeDot from './ThreeDot'
import ValidatedForm, { Control, FieldError } from './ValidatedForm'
import { fetchCatalog } from './catalogApi'
import useCatalog from './useCatalog'

const primary = 'rounded-xl bg-brand px-5 py-3 text-sm font-bold text-white hover:bg-pink-800 disabled:opacity-50'
const fa = n => Number(n).toLocaleString('fa-IR')
const date = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })
const notices = {
  submit: 'خروجی برای بررسی ارسال شد.',
  revise: 'درخواست اصلاح ارسال شد.',
  approve: 'تحویل تأیید و پروژه تکمیل شد.',
  review_project: 'نظر شما ثبت شد.',
  send_message: 'پیام ارسال شد.',
}

function Attachment() {
  return <label className="block text-sm">پیوست تا ۲۰ مگابایت
    <Control type="file" name="attachment" className="mt-2 block w-full rounded-lg text-sm"
      accept=".pdf,.docx,.xlsx,.pptx,.txt,.zip,.png,.jpg,.jpeg,.webp"/>
  </label>
}

function ActionForm({ action, send, pending, label, children }) {
  return <ValidatedForm className="space-y-4 text-sm" onSubmit={(event, setErrors) => send(action, event.currentTarget, setErrors)}>
    <fieldset className="min-w-0 space-y-4" disabled={!!pending}>
      {children}
      <FieldError name="__all__"/>
      <button className={primary}>{pending === action ? <ThreeDot inverse label="در حال ارسال"/> : label}</button>
    </fieldset>
  </ValidatedForm>
}

function Deliveries({ data, django, actions }) {
  const latest = data.submissions[0]
  return <section className="account-panel space-y-5">
    <h2 className="text-xl font-extrabold">تحویل کار</h2>
    {!latest && <p className="text-sm text-slate-600">هنوز خروجی‌ای تحویل داده نشده است.</p>}
    {data.submissions.map((item, index) => <article key={item.id} className="space-y-3 rounded-2xl border border-slate-200 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">نسخه {fa(data.submissions.length - index)} · {item.label}</h3>
        <time className="text-xs text-slate-600" dateTime={item.date}>{date.format(new Date(item.date))}</time>
      </div>
      <p className="whitespace-pre-line leading-7">{item.description}</p>
      <div className="flex flex-wrap gap-4">
        {item.url && <a className="account-link" href={item.url} target="_blank" rel="noopener noreferrer">مشاهده خروجی ↗</a>}
        {item.file && <a className="account-link" href={django + '/submissions/' + item.id + '/attachment/'}>دانلود <bdi>{item.file}</bdi></a>}
      </div>
      {item.revision && <div className="rounded-xl bg-amber-50 p-3 leading-7 text-amber-950">
        <strong>درخواست اصلاح</strong><p className="whitespace-pre-line">{item.revision}</p>
      </div>}
      {index === 0 && data.canReview && <div className="space-y-3 border-t pt-4">
        <ActionForm {...actions} action="approve" label="تأیید نهایی و تکمیل پروژه">
          <input type="hidden" name="submission_id" value={latest.id}/>
        </ActionForm>
        <details>
          <summary className="mb-3 cursor-pointer font-bold text-brand">درخواست اصلاح</summary>
          <ActionForm {...actions} action="revise" label="ارسال درخواست اصلاح">
            <input type="hidden" name="submission_id" value={latest.id}/>
            <label className="block">چه تغییراتی لازم است؟
              <Control as="textarea" className="account-input" name="description" rows={3} required/>
            </label>
          </ActionForm>
        </details>
      </div>}
    </article>)}
    {data.canSubmit && <ActionForm {...actions} action="submit" label="تحویل برای بررسی">
      <label className="block">توضیحات کار انجام‌شده
        <Control as="textarea" name="description" className="account-input" rows={3} required/>
      </label>
      <label className="block">لینک خروجی یا فایل تحویل
        <Control name="result_url" type="url" maxLength={1000} dir="ltr" className="account-input" placeholder="https://example.com"/>
      </label>
      <Attachment/>
    </ActionForm>}
  </section>
}

function Feedback({ review, actions }) {
  return <section className="account-panel space-y-4">
    <h2 className="text-lg font-extrabold">ارزیابی همکاری</h2>
    {review ? <>
      <strong>امتیاز شما {fa(review.rating)} از ۵</strong>
      <p className="whitespace-pre-line">{review.feedback}</p>
    </> : <ActionForm {...actions} action="review_project" label="ثبت نظر">
      <label className="block">امتیاز همکاری
        <Control as="select" name="rating" className="account-input bg-white" required>
          <option value="">یک امتیاز انتخاب کنید</option>
          {[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{fa(n)} از ۵</option>)}
        </Control>
      </label>
      <label className="block">نظر شما (اختیاری، تا ۲٬۰۰۰ حرف)
        <Control as="textarea" className="account-input" name="feedback" rows={3} maxLength={2000}/>
      </label>
    </ActionForm>}
  </section>
}

function Conversation({ data, django, actions, refresh }) {
  const history = useRef(null)
  useEffect(() => {
    history.current.scrollTop = history.current.scrollHeight
  }, [data.messages.at(-1)?.id])
  return <section className="account-panel space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-extrabold">گفت‌وگوی خصوصی</h2>
      <button className="account-link text-sm" disabled={!!actions.pending} onClick={refresh}>
        {actions.pending === 'refresh' ? 'در حال به‌روزرسانی…' : 'به‌روزرسانی'}
      </button>
    </div>
    {data.unread > 0 && <p className="text-sm text-teal-800">{fa(data.unread)} پیام جدید</p>}
    <div role="log" aria-label="پیام‌های پروژه" className="max-h-96 space-y-3 overflow-y-auto" ref={history}>
      {!data.messages.length && <p className="text-sm text-slate-600">هنوز پیامی رد و بدل نشده است.</p>}
      {data.messages.map(item => <Message key={item.id} item={item} django={django}/>)}
    </div>
    <ActionForm {...actions} action="send_message" label="ارسال پیام">
      <Control as="textarea" name="content" className="account-input" rows={3} maxLength={4000}
        aria-label="متن پیام" placeholder="پیام بنویسید یا فایل بفرستید…"/>
      <Attachment/>
    </ActionForm>
  </section>
}

export default function ProjectWorkspace({ id, django }) {
  const url = '/api/projects/' + id + '/workspace/'
  const { data: initial, error } = useCatalog(url)
  const [updated, setUpdated] = useState(null)
  const [pending, setPending] = useState('')
  const [notice, setNotice] = useState('')
  const [warning, setWarning] = useState('')
  const data = updated || initial

  async function refresh() {
    setPending('refresh')
    setWarning('')
    try {
      setUpdated(await fetchCatalog(url))
    } catch {
      setWarning('دریافت آخرین وضعیت ممکن نشد. صفحه را تازه کنید.')
    } finally {
      setPending('')
    }
  }

  async function send(action, form, setErrors) {
    if (pending) return
    if (action === 'approve' && !window.confirm('با تأیید این نسخه پروژه تکمیل می‌شود. ادامه می‌دهید؟')) return
    const body = new FormData(form)
    body.set('action', action)
    setPending(action)
    setNotice('')
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'X-CSRFToken': data.csrfToken }, body })
      if ([401, 403, 404].includes(response.status)) {
        return setErrors({ __all__: ['دسترسی به پروژه ممکن نیست. صفحه را تازه کنید.'] })
      }
      const result = await response.json()
      if (!response.ok || !result.saved) return setErrors(result.errors || { __all__: ['درخواست ثبت نشد.'] })
      form.reset()
      setNotice(notices[action])
      await refresh()
    } catch {
      setErrors({ __all__: ['نتیجه ارسال مشخص نیست. پیش از تلاش دوباره وضعیت پروژه را بررسی کنید.'] })
    } finally {
      setPending('')
    }
  }

  const actions = { pending, send }
  if (error) return <main className="site-width py-10" role="alert">
    {error.cause === 401 ? <a href="/login/" className="account-link">برای ورود به فضای کاری وارد حساب شوید</a>
      : error.cause === 404 ? 'پروژه پیدا نشد یا به این فضای کاری دسترسی ندارید.'
        : <a className="account-link" href="">دریافت اطلاعات ممکن نشد. تلاش دوباره</a>}
  </main>
  if (!data) return <main className="site-width py-10"><ThreeDot label="در حال دریافت فضای کاری"/></main>
  return <main className="site-width space-y-5 py-8 [overflow-wrap:anywhere]">
    <a className="account-link" href="/dashboard/?tab=in_progress">→ بازگشت به داشبورد</a>
    <div className="flex flex-wrap items-center gap-3">
      <h1 className="text-2xl font-extrabold">{data.title}</h1>
      <span className="rounded-xl bg-teal-50 px-3 py-2 text-sm font-bold text-teal-800">{data.label}</span>
    </div>
    {notice && <p role="status" className="text-teal-800">{notice}</p>}
    {warning && <p role="alert" className="field-error">{warning}</p>}
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="min-w-0 space-y-5">
        <section className="account-panel space-y-4">
          <h2 className="text-lg font-extrabold">جزئیات همکاری</h2>
          <dl className="grid grid-cols-2 gap-4 text-sm">
            {[[data.employer, 'کارفرما'], [data.freelancer, 'فریلنسر منتخب']].map(([person, role]) =>
              <div key={role}><dt className="text-slate-600">{role}</dt>
                <dd><a className="account-link" href={'/users/' + person.id + '/'}>{person.name}</a></dd>
              </div>)}
            <div><dt className="text-slate-600">مبلغ توافق‌شده</dt><dd className="font-bold">{fa(data.amount)} تومان{data.hourly && ' در ساعت'}</dd></div>
            <div><dt className="text-slate-600">مدت تخمینی</dt><dd>{data.duration ? fa(data.duration) + ' روز' : 'تعیین نشده'}</dd></div>
          </dl>
          <p className="whitespace-pre-line text-sm leading-7 text-slate-700">{data.description}</p>
        </section>
        <Deliveries data={data} django={django} actions={actions}/>
        {data.status === 'COMPLETED' && <Feedback review={data.review} actions={actions}/>}
      </div>
      <Conversation data={data} django={django} actions={actions} refresh={refresh}/>
    </div>
  </main>
}
