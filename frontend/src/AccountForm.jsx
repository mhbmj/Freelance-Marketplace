import { rememberSuccess } from './SuccessNotice'
import ValidatedForm, { FieldError } from './ValidatedForm'
import ThreeDot from './ThreeDot'
import { useState } from 'react'
import { postAuth } from './Auth'

export default function AccountForm({ token, endpoint = 'profile', action, children, submit, onSaved, disabled, errorState, sidebar }) {
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState(false)
  async function send(event, setErrors) {
    event.preventDefault()
    if (pending || disabled) return
    const body = new FormData(event.currentTarget)
    if (action) body.set('action', action)
    setPending(true)
    setSaved(false)
    try {
      const result = await postAuth(endpoint, token, body)
      if (result.errors) setErrors(result.errors)
      else {
        if (onSaved && endpoint === 'profile') rememberSuccess('تغییرات پروفایل ذخیره شد.')
        if (onSaved && endpoint === 'portfolio') rememberSuccess('نمونه‌کار ثبت شد.')
        setSaved(true)
        onSaved?.(body)
      }
    } catch (error) {
      setErrors({ __all__: [error.message.startsWith('صفحه') ? error.message : 'ارتباط با سرور برقرار نشد. دوباره تلاش کن.'] })
    } finally {
      setPending(false)
    }
  }
  const fields = <>
    {children()}
    <FieldError name="__all__"/>
    {['categories', 'skills'].includes(action) && <FieldError name={action}/>}
    {saved && <p role="status" className="feedback-success">ذخیره شد.</p>}
    <button disabled={pending || disabled} className="btn-primary w-full">
      {pending ? <ThreeDot inverse label="در حال ارسال"/> : submit}
    </button>
  </>
  return <ValidatedForm errorState={errorState} method="post" className={sidebar ? 'contents' : 'space-y-4'} onSubmit={send} onChange={() => setSaved(false)}>
    {sidebar}
    {sidebar ? <section className="profile-editor min-w-0 space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">{fields}</section> : fields}
  </ValidatedForm>
}
