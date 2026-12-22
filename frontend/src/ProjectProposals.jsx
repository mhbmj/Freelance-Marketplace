import { cleanAmount, digits } from './validation'
import ValidatedForm, { Control } from './ValidatedForm'
import { useState } from 'react'
import ThreeDot from './ThreeDot'
import useCatalog from './useCatalog'

const button = 'block w-full rounded-xl bg-brand px-4 py-3 text-center font-bold text-white hover:bg-pink-800 disabled:opacity-50'
const fa = value => Number(value).toLocaleString('fa-IR')

export default function ProjectProposals({ project, django }) {
  const url = '/api/projects/' + project.id + '/proposals/'
  const { data, error } = useCatalog(url)
  const [saved, setSaved] = useState(null)
  const [pending, setPending] = useState(false)
  const [warning, setWarning] = useState('')
  const bids = saved || data
  const hourly = project.pricing_type === 'HOURLY'

  async function submit(event, setErrors) {
    event.preventDefault()
    if (pending) return
    const body = new FormData(event.currentTarget)
    body.set('bid_amount', cleanAmount(body.get('bid_amount')))
    body.set('estimated_duration', digits(body.get('estimated_duration')))
    setPending(true)
    setWarning('')
    try {
      const response = await fetch(url, {
        method: 'POST', headers: { 'X-CSRFToken': bids.csrfToken }, body,
      })
      if (response.status === 404) return setWarning('این پروژه دیگر باز نیست.')
      const result = await response.json()
      if (response.ok) setSaved(result)
      else if (result.errors) setErrors(result.errors)
      else setWarning(result.error || 'ثبت پیشنهاد ممکن نشد.')
    } catch {
      setWarning('ثبت پیشنهاد تأیید نشد. صفحه را تازه کنید و وضعیت پیشنهاد را ببینید.')
    } finally {
      setPending(false)
    }
  }

  if (error) return <p role="alert">دریافت پیشنهادها ممکن نشد. <a className="account-link" href="">تلاش دوباره</a></p>
  if (!bids) return <ThreeDot label="در حال دریافت پیشنهادها"/>
  return <section className="min-w-0 space-y-5 rounded-2xl border border-slate-200 bg-white p-5 text-sm leading-7 [overflow-wrap:anywhere] sm:p-6">
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-lg font-extrabold">{bids.canSubmit ? 'ثبت پیشنهاد' : bids.owner || !bids.results.length ? 'پیشنهادها' : 'پیشنهاد شما'}</h2>
      <span className="rounded-lg bg-slate-100 px-3 text-slate-700">{fa(bids.count)} پیشنهاد</span>
    </div>
    {saved && <p role="status" className="text-teal-800">پیشنهاد شما ثبت شد.</p>}
    {bids.guest && <a className={button} href="/login/">ورود برای ثبت پیشنهاد</a>}
    {bids.owner && <div className="flex flex-wrap justify-between gap-2">
      <a className="account-link" href={'/projects/' + project.id + '/edit/'}>ویرایش پروژه</a>
      {bids.count > 0 && <a className="account-link" href={django + '/projects/' + project.id + '/'}>پذیرش یا رد پیشنهادها</a>}
    </div>}
    {bids.owner && !bids.count && <p>هنوز پیشنهادی دریافت نکرده‌اید.</p>}
    {!bids.guest && !bids.owner && !bids.canSubmit && !bids.results.length && <p>ثبت پیشنهاد با حساب فریلنسری امکان‌پذیر است.</p>}
    {bids.results.map(bid => <article key={bid.id} className="space-y-2 border-t pt-4">
      <div className="flex flex-wrap justify-between gap-2">
        {bids.owner && <a className="account-link" href={'/users/' + bid.freelancerId + '/'}>{bid.name}</a>}
        <span className="text-slate-600">{bid.label}</span>
      </div>
      <p className="font-bold">{fa(bid.amount)} تومان{hourly && ' در ساعت'}{bid.duration && ' · ' + fa(bid.duration) + ' روز'}</p>
      <p className="whitespace-pre-line">{bid.letter}</p>
    </article>)}
    {bids.canSubmit && <ValidatedForm className="space-y-4" onSubmit={submit}>
      <label className="block">مبلغ پیشنهادی (تومان{hourly && ' در ساعت'})
        <Control className="account-input" name="bid_amount" inputMode="decimal" dir="ltr" required/>
      </label>
      <label className="block">مدت انجام (روز، اختیاری)
        <Control className="account-input" name="estimated_duration" inputMode="numeric" dir="ltr"/>
      </label>
      <label className="block">توضیحات (اختیاری)
        <Control as="textarea" className="account-input" name="cover_letter" rows={4} placeholder="چطور این پروژه را انجام می‌دهید؟"/>
      </label>
      {warning && <p role="alert" className="text-brand">{warning}</p>}
      <button className={button} disabled={pending}>{pending ? 'در حال ارسال…' : 'ارسال پیشنهاد'}</button>
    </ValidatedForm>}
  </section>
}
