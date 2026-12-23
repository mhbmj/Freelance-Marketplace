import { useConfirm } from './ConfirmDialog'
import { cleanAmount, digits } from './validation'
import ValidatedForm, { Control } from './ValidatedForm'
import { useEffect, useState } from 'react'
import ThreeDot from './ThreeDot'
import useCatalog from './useCatalog'

const fa = value => Number(value).toLocaleString('fa-IR')

export default function ProjectProposals({ project }) {
  const url = '/api/projects/' + project.id + '/proposals/'
  const { data, error } = useCatalog(url)
  const [saved, setSaved] = useState(null)
  const [pending, setPending] = useState(false)
  const [warning, setWarning] = useState('')
  const confirm = useConfirm()
  const bids = saved || data
  const open = bids?.projectStatus === 'OPEN'
  const hourly = project.pricing_type === 'HOURLY'

  useEffect(() => {
    if (data?.owner && /^#proposal-\d+$/.test(location.hash)) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'center' })
    }
  }, [data])

  async function review(bid, action) {
    if (pending) return
    const accept = action === 'accept'
    if (!await confirm({
      title: accept ? 'پذیرش پیشنهاد' : 'رد پیشنهاد', danger: !accept,
      action: accept ? 'تأیید پذیرش' : 'تأیید رد',
      message: accept ? 'با پذیرش پیشنهاد «' + bid.name + '» پروژه شروع می‌شود و سایر پیشنهادهای در انتظار رد می‌شوند.'
        : 'پیشنهاد «' + bid.name + '» رد می‌شود. این تصمیم قابل بازگشت نیست.',
    })) return
    setPending(true)
    setWarning('')
    try {
      const response = await fetch(url + bid.id + '/review/', {
        method: 'POST', headers: { 'X-CSRFToken': bids.csrfToken },
        body: new URLSearchParams({ action }),
      })
      if ([401, 403, 404].includes(response.status)) {
        return setWarning('دسترسی به پیشنهاد ممکن نیست. صفحه را تازه کنید.')
      }
      const result = await response.json()
      if (!response.ok) return setWarning(result.error || 'ثبت تصمیم ممکن نشد.')
      setSaved(result)
      window.dispatchEvent(new Event('proposal-reviewed'))
    } catch {
      setWarning('نتیجه مشخص نیست. پیش از تلاش دوباره وضعیت پروژه را بررسی کنید.')
    } finally {
      setPending(false)
    }
  }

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

  if (error) return <p role="alert" className="feedback-error">دریافت پیشنهادها ممکن نشد. <a className="account-link" href="">تلاش دوباره</a></p>
  if (!bids) return <ThreeDot label="در حال دریافت پیشنهادها"/>
  return <section className="min-w-0 space-y-5 rounded-2xl border border-slate-200 bg-white p-5 text-sm leading-7 [overflow-wrap:anywhere] sm:p-6">
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-lg font-extrabold">{bids.canSubmit ? 'ثبت پیشنهاد' : bids.owner || !bids.results.length ? 'پیشنهادها' : 'پیشنهاد شما'}</h2>
      <span className="rounded-lg bg-slate-100 px-3 text-slate-700">{fa(bids.count)} پیشنهاد</span>
    </div>
    {bids.owner && warning && <p role="alert" className="feedback-error">{warning}</p>}
    <p className={saved ? 'feedback-success' : 'text-teal-800'} role="status">
      {saved ? (bids.owner ? (open ? 'پیشنهاد رد شد.' : 'پیشنهاد پذیرفته شد و پروژه شروع شد.') : 'پیشنهاد شما ثبت شد.')
        : open ? 'باز برای پیشنهاد' : 'وضعیت پروژه · ' + bids.projectLabel}
    </p>
    {bids.workspace && <a className="btn-primary w-full" href={'/projects/' + project.id + '/workspace/'}>ورود به فضای کاری</a>}
    {bids.guest && <a className="btn-primary w-full" href="/login/">ورود برای ثبت پیشنهاد</a>}
    {bids.owner && (open || bids.projectStatus === 'DRAFT') && <div>
      <a className="account-link" href={'/projects/' + project.id + '/edit/'}>ویرایش پروژه</a>
    </div>}
    {bids.owner && !bids.count && <p>هنوز پیشنهادی دریافت نکرده‌اید.</p>}
    {open && !bids.guest && !bids.owner && !bids.canSubmit && !bids.results.length && <p>ثبت پیشنهاد با حساب فریلنسری امکان‌پذیر است.</p>}
    {bids.results.map(bid => <article key={bid.id} id={'proposal-' + bid.id} className="scroll-mt-24 space-y-2 border-t pt-4 target:rounded-xl target:bg-pink-50/60 target:p-3">
      <div className="flex flex-wrap justify-between gap-2">
        {bids.owner && <a className="account-link" href={'/users/' + bid.freelancerId + '/'}>{bid.name}</a>}
        <span className="text-slate-600">{bid.label}</span>
      </div>
      <p className="font-bold">{fa(bid.amount)} تومان{hourly && ' در ساعت'}{bid.duration && ' · ' + fa(bid.duration) + ' روز'}</p>
      <p className="whitespace-pre-line">{bid.letter}</p>
      {bids.owner && open && bid.status === 'PENDING' && <div className="grid grid-cols-2 gap-3 pt-2">
        {['accept', 'reject'].map(action => <button key={action} type="button" disabled={pending}
          className={action === 'accept' ? 'btn-primary' : 'btn-reject'}
          onClick={() => review(bid, action)}>
          {action === 'accept' ? 'پذیرش' : 'رد پیشنهاد'}
        </button>)}
      </div>}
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
      {warning && <p role="alert" className="feedback-error">{warning}</p>}
      <button className="btn-primary w-full" disabled={pending}>{pending ? 'در حال ارسال…' : 'ارسال پیشنهاد'}</button>
    </ValidatedForm>}
  </section>
}
