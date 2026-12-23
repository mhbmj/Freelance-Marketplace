import RecordAction from './RecordAction'
import { useState } from 'react'
import { postAuth } from './Auth'
import { useConfirm } from './ConfirmDialog'
import ValidatedForm, { Control, FieldError } from './ValidatedForm'

const date = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeZone: 'Asia/Tehran' })

export function Certificate({ item, children }) {
  return <article className="space-y-1 text-sm leading-7 [overflow-wrap:anywhere]">
    <h3 className="font-bold text-slate-900">{item.title}</h3>
    <p className="text-slate-600">{item.issuing_organization} · <time dateTime={item.issue_date}>{date.format(new Date(item.issue_date))}</time></p>
    <div className="flex flex-wrap items-center gap-x-4">
      {item.credential_url && <a className="account-link" href={item.credential_url} target="_blank" rel="noopener noreferrer">مشاهده گواهینامه ↗</a>}
      {children}
    </div>
  </article>
}

export function Certificates({ initial, today, token }) {
  const confirm = useConfirm()
  const [records, setRecords] = useState(initial)
  const [editing, setEditing] = useState(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  function start(item) {
    setEditing(item)
    setError('')
    setNotice('')
  }

  async function change(body, setErrors) {
    if (pending) return
    setPending(true)
    setNotice('')
    setError('')
    try {
      const result = await postAuth('profile', token, body)
      if (result.errors) {
        if (setErrors) setErrors(result.errors)
        else setError(result.errors.__all__?.[0] || 'حذف گواهینامه ممکن نشد.')
        return
      }
      setRecords(result.certificates)
      setEditing(null)
      setNotice(body.get('action') === 'delete_certificate' ? 'گواهینامه حذف شد.' : 'گواهینامه ذخیره شد.')
    } catch {
      setError('ذخیره تغییرات ممکن نشد. صفحه را تازه کنید و دوباره تلاش کنید.')
    } finally {
      setPending(false)
    }
  }

  async function remove(item) {
    if (!await confirm({ title: 'حذف گواهینامه', message: 'گواهینامه «' + item.title + '» حذف شود؟', action: 'حذف', danger: true })) return
    change(new URLSearchParams({ action: 'delete_certificate', id: item.id }))
  }

  function save(event, setErrors) {
    const body = new FormData(event.currentTarget)
    body.set('action', editing.id ? 'edit_certificate' : 'certificate')
    if (editing.id) body.set('id', editing.id)
    change(body, setErrors)
  }

  return <details className="group px-4 sm:px-5">
    <summary className="flex cursor-pointer list-none items-center gap-2 py-4 font-bold hover:text-brand [&::-webkit-details-marker]:hidden">
      گواهینامه‌ها <span className="text-sm font-normal text-slate-500">({records.length.toLocaleString('fa-IR')})</span>
      <svg className="ms-auto group-open:rotate-180" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </summary>
    <div className="space-y-4 pb-4">
      {error && <p className="feedback-error" role="alert">{error}</p>}
      {notice && <p className="feedback-success" role="status">{notice}</p>}
      {editing ? <ValidatedForm onSubmit={save}>
        <fieldset disabled={pending} className="grid min-w-0 gap-4 text-sm lg:grid-cols-2">
          <legend className="mb-3 font-bold">{editing.id ? 'ویرایش گواهینامه' : 'افزودن گواهینامه'}</legend>
          <label className="min-w-0">عنوان گواهینامه
            <Control className="account-input" name="title" defaultValue={editing.title} maxLength={150} required/>
          </label>
          <label className="min-w-0">سازمان صادرکننده
            <Control className="account-input" name="issuing_organization" defaultValue={editing.issuing_organization} maxLength={150} required/>
          </label>
          <label className="min-w-0">تاریخ صدور (میلادی)
            <Control className="account-input min-w-0" name="issue_date" type="date" dir="ltr" defaultValue={editing.issue_date} max={today} required/>
          </label>
          <label className="min-w-0">لینک اعتبارسنجی (اختیاری)
            <Control className="account-input" name="credential_url" type="url" dir="ltr" placeholder="https://" defaultValue={editing.credential_url || ''} maxLength={255}/>
          </label>
          <FieldError name="__all__"/>
          <div className="col-span-full flex flex-wrap items-center gap-4">
            <button type="submit" className="btn-primary">{pending ? 'در حال ذخیره…' : 'ذخیره گواهینامه'}</button>
            <button type="button" className="btn-secondary" onClick={() => start(null)}>لغو</button>
          </div>
        </fieldset>
      </ValidatedForm> : <>
        {records.map(item => <Certificate key={item.id} item={item}>
          <div className="flex items-center">
            <RecordAction target={item.title} disabled={pending} onClick={() => start(item)}/>
            <RecordAction remove target={item.title} disabled={pending} onClick={() => remove(item)}/>
          </div>
        </Certificate>)}
        <button type="button" className="account-link text-sm" disabled={pending} onClick={() => start({})}>＋ افزودن گواهینامه</button>
      </>}
    </div>
  </details>
}
