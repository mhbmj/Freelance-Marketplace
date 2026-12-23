import ValidatedForm, { Control } from './ValidatedForm'
import { cleanAmount, digits } from './validation'

const fa = n => Number(n).toLocaleString('fa-IR')
const date = value => new Date(value).toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })

export default function OfferPanel({ bid, owner, open, hourly, pending, review }) {
  const active = open && bid.status === 'PENDING'
  const waiting = bid.offers.some(item => item.status === 'PENDING')

  function send(event, setErrors) {
    const body = new FormData(event.currentTarget)
    body.set('amount', cleanAmount(body.get('amount')))
    body.set('duration', digits(body.get('duration')))
    review(bid, 'issue', null, body, setErrors)
  }

  return <>
    {owner && active && !waiting && <details className="pt-2">
      <summary className="btn-primary w-full cursor-pointer">پیشنهاد قرارداد</summary>
      <ValidatedForm className="mt-4 space-y-3" onSubmit={send}>
        <label className="block">{hourly ? 'نرخ ساعتی' : 'مبلغ نهایی'} (تومان)
          <Control name="amount" className="account-input" inputMode="decimal" dir="ltr" defaultValue={bid.amount} required/>
        </label>
        <label className="block">مدت انجام از زمان تأیید (روز)
          <Control name="duration" className="account-input" inputMode="numeric" dir="ltr" defaultValue={bid.duration ?? ''} required/>
        </label>
        <label className="block">شرایط و توضیحات قرارداد
          <Control name="terms" as="textarea" className="account-input" rows={4} required
            placeholder="خروجی مورد انتظار، مراحل تحویل و تعهدات طرفین"/>
        </label>
        <p className="text-xs leading-6 text-slate-600">با اولین تأیید، پروژه شروع و سایر قراردادهای معلق باطل می‌شوند.</p>
        <button disabled={pending} className="btn-primary w-full">ارسال پیشنهاد قرارداد</button>
      </ValidatedForm>
    </details>}
    {bid.offers.map(item => <details key={item.id} open={item.status === 'PENDING' || item.status === 'ACCEPTED'}
      className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <summary className="cursor-pointer font-bold">پیشنهاد قرارداد · <span className="text-brand">{item.label}</span></summary>
      <p className="mt-2 text-xs text-slate-500">ارسال · {date(item.created)}</p>
      {item.responded && <p className="mt-1 text-xs text-slate-500">پاسخ · {date(item.responded)}</p>}
      <p className="mt-3 font-semibold">{fa(item.amount)} تومان{item.hourly && ' در ساعت'} · {fa(item.duration)} روز</p>
      <p className="mt-2 whitespace-pre-wrap">{item.terms}</p>
      {!owner && active && item.status === 'PENDING' && <div className="mt-4 flex flex-wrap gap-2">
        <button disabled={pending} className="btn-primary grow" onClick={() => review(bid, 'accept', item)}>تأیید قرارداد</button>
        <button disabled={pending} className="btn-reject grow" onClick={() => review(bid, 'decline', item)}>رد قرارداد</button>
      </div>}
    </details>)}
  </>
}
