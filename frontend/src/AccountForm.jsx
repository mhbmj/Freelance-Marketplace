import ValidatedForm, { FieldError } from './ValidatedForm'
import ThreeDot from './ThreeDot'
import { useState } from 'react'
import { postAuth } from './Auth'

export default function AccountForm({ token, endpoint = 'profile', action, children, submit, onSaved, disabled, errorState }) {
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
        setSaved(true)
        onSaved?.(body)
      }
    } catch (error) {
      setErrors({ __all__: [error.message.startsWith('صفحه') ? error.message : 'ارتباط با سرور برقرار نشد. دوباره تلاش کن.'] })
    } finally {
      setPending(false)
    }
  }
  return <ValidatedForm errorState={errorState} method="post" className="space-y-4" onSubmit={send} onChange={() => setSaved(false)}>
    {children()}
    <FieldError name="__all__"/>
    {['categories', 'skills'].includes(action) && <FieldError name={action}/>}
    {saved && <p role="status" className="text-teal-800">ذخیره شد.</p>}
    <button disabled={pending || disabled} className="w-full rounded-xl bg-brand px-5 py-3 font-bold text-white hover:bg-pink-800 disabled:opacity-50">
      {pending ? <ThreeDot inverse label="در حال ارسال"/> : submit}
    </button>
  </ValidatedForm>
}
