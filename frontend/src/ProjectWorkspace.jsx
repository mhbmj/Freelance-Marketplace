import { useConfirm } from './ConfirmDialog'
import Attachment from './Attachment'
import { useState } from 'react'
import ProjectChat from './ProjectChat'
import ThreeDot from './ThreeDot'
import ValidatedForm, { Control, FieldError } from './ValidatedForm'
import { fetchCatalog } from './catalogApi'
import useCatalog, { useProjectUpdates } from './useCatalog'

const fa = n => Number(n).toLocaleString('fa-IR')
const date = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })
const notices = {
  submit: 'خروجی برای بررسی ارسال شد.',
  revise: 'درخواست اصلاح ارسال شد.',
  approve: 'تحویل تأیید و پروژه تکمیل شد.',
  review_project: 'نظر شما ثبت شد.',
}

function ActionForm({ action, send, pending, label, children }) {
  return <ValidatedForm className="space-y-4 text-sm" onSubmit={(event, setErrors) => send(action, event.currentTarget, setErrors)}>
    <fieldset className="min-w-0 space-y-4" disabled={!!pending}>
      {children}
      <FieldError name="__all__"/>
      <button className="btn-primary">{pending === action ? <ThreeDot inverse label="در حال ارسال"/> : label}</button>
    </fieldset>
  </ValidatedForm>
}

function Status({ status, label }) {
  const color = status === 'REVISION_REQUESTED' ? 'bg-amber-50 text-amber-800'
    : ['SUBMITTED', 'PENDING'].includes(status) ? 'bg-indigo-50 text-indigo-700' : 'bg-teal-50 text-teal-800'
  return <span className={'inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold ' + color}>
    <span className="size-1.5 rounded-full bg-current"/>{label}
  </span>
}

function Details({ data }) {
  return <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
      <h2 className="text-lg font-extrabold">جزئیات همکاری</h2>
      <span className="text-sm text-slate-500">{data.hourly ? 'پرداخت ساعتی' : 'مبلغ ثابت'}</span>
    </div>
    <div className="space-y-5 p-5 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        {[[data.employer, 'کارفرما'], [data.freelancer, 'فریلنسر منتخب']].map(([person, role]) =>
          <a key={role} href={'/users/' + person.id + '/'} className="group flex min-w-0 items-center gap-3">
            <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-pink-50 text-lg font-bold text-brand">{Array.from(person.name)[0]}</span>
            <span className="min-w-0">
              <span className="block text-xs text-slate-500">{role}</span>
              <bdi className="mt-1 block text-right text-sm font-bold group-hover:text-brand">{person.name}</bdi>
            </span>
          </a>)}
      </div>
      <dl className="grid gap-4 rounded-2xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="flex items-center gap-2 text-slate-600">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h5"/>
            </svg>
            مبلغ توافق‌شده
          </dt>
          <dd className="mt-2 font-semibold text-teal-800"><strong className="text-lg">{fa(data.amount)}</strong> تومان{data.hourly && ' در ساعت'}</dd>
        </div>
        <div>
          <dt className="flex items-center gap-2 text-slate-600">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>
            </svg>
            {data.contract ? 'مدت قرارداد' : 'مدت تخمینی'}
          </dt>
          <dd className="mt-2 font-semibold">{data.duration ? <><strong className="text-lg">{fa(data.duration)}</strong> روز</> : 'تعیین نشده'}</dd>
        </div>
      </dl>
      {data.contract && <section className="space-y-2 text-sm [overflow-wrap:anywhere]">
        <h3 className="font-bold">قرارداد شماره {fa(data.contract.id)}</h3>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
          <span>تاریخ عقد · {date.format(new Date(data.contract.created))}</span>
          <span>مهلت تحویل · {date.format(new Date(data.contract.deadline))}</span>
        </div>
        <p className="whitespace-pre-wrap leading-7">{data.contract.terms}</p>
      </section>}
      {data.description && <div>
        <h3 className="text-sm font-bold">شرح پروژه</h3>
        <p className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-600">{data.description}</p>
      </div>}
    </div>
  </section>
}

function Deliveries({ data, actions }) {
  const latest = data.submissions[0]
  return <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
    <h2 className="text-lg font-extrabold">تحویل کار</h2>
    {!latest && <p className="text-sm text-slate-600">هنوز خروجی‌ای تحویل داده نشده است.</p>}
    {data.submissions.map((item, index) => <article key={item.id} className="space-y-3 rounded-2xl border border-slate-200 p-4 text-sm first-of-type:border-pink-100 first-of-type:bg-pink-50/30">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">نسخه {fa(data.submissions.length - index)}</h3>
        <Status status={item.status} label={item.label}/>
        <time className="text-xs text-slate-500 sm:ms-auto" dateTime={item.date}>{date.format(new Date(item.date))}</time>
      </div>
      <p className="whitespace-pre-line leading-7">{item.description}</p>
      <div className="flex flex-wrap gap-x-4 gap-y-2 empty:hidden">
        {item.url && <a className="account-link" href={item.url} target="_blank" rel="noopener noreferrer">مشاهده خروجی ↗</a>}
        {item.file && <a className="account-link" href={'/api/submissions/' + item.id + '/attachment/'}>دانلود <bdi>{item.file}</bdi></a>}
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

export default function ProjectWorkspace({ id }) {
  const url = '/api/projects/' + id + '/workspace/'
  const liveUrl = url + '?live=1'
  const { data: initial, error } = useCatalog(liveUrl)
  const [updated, setUpdated] = useState(null)
  const [pending, setPending] = useState('')
  const [notice, setNotice] = useState('')
  const [warning, setWarning] = useState('')
  const data = updated || initial
  useProjectUpdates(liveUrl, pending, setUpdated, setNotice, setWarning)

  async function refresh() {
    setPending('refresh')
    setWarning('')
    try {
      setUpdated(await fetchCatalog(liveUrl))
    } catch {
      setWarning('دریافت آخرین وضعیت ممکن نشد. صفحه را تازه کنید.')
    } finally {
      setPending('')
    }
  }

  const confirm = useConfirm()
  async function send(action, form, setErrors) {
    if (pending) return
    if (action === 'approve' && !await confirm({
      title: 'تأیید نهایی تحویل', action: 'تأیید و تکمیل پروژه',
      message: 'با تأیید این نسخه، پروژه تکمیل می‌شود و دیگر امکان درخواست اصلاح وجود ندارد.',
    })) return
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
  return <main className="site-width space-y-4 py-5 sm:space-y-5 sm:py-8 [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold"><bdi>{data.title}</bdi></h1>
        <Status status={data.status} label={data.label}/>
      </div>
      <div className="flex w-full flex-wrap items-center justify-between gap-2 lg:w-auto">
        <a className="account-link lg:hidden" href="#project-chat">گفت‌وگو ↓</a>
        <a className="account-link" href="/dashboard/?tab=in_progress">بازگشت به داشبورد ←</a>
      </div>
    </div>
    {notice && <p role="status" className="feedback-success">{notice}</p>}
    {warning && <p role="alert" className="feedback-error">{warning}</p>}
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="min-w-0 space-y-5">
        <Details data={data}/>
        <Deliveries data={data} actions={actions}/>
        {data.status === 'COMPLETED' && <Feedback review={data.review} actions={actions}/>}
      </div>
      <section id="project-chat" tabIndex={-1} className="min-w-0 scroll-mt-20 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <h2 className="px-5 pt-5 text-lg font-extrabold">گفت‌وگو با {data.partnerId === data.employer.id ? data.employer.name : data.freelancer.name}</h2>
        <ProjectChat projectId={id} partner={data.partnerId} token={data.csrfToken} initial={data.messages}/>
      </section>
    </div>
  </main>
}
