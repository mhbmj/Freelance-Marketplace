import ThreeDot from './ThreeDot'
import { useState } from 'react'
import { postAuth } from './Auth'

export default function AccountForm({ token, endpoint = 'profile', action, children, submit, onSaved, disabled }) {
  const [errors, setErrors] = useState({})
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState(false)
  async function send(event) {
    event.preventDefault()
    if (pending || disabled) return
    const body = new FormData(event.currentTarget)
    if (action) body.set('action', action)
    setPending(true)
    setErrors({})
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
  // Field already renders these errors next to the corresponding input.
  const inline = ['username', 'new_password', 'new_password_confirm', 'email']
  const summary = Object.entries(errors).filter(([field]) => !inline.includes(field))
  return <form method="post" className="space-y-4" onSubmit={send} onChange={() => setSaved(false)}>
    {children(errors)}
    {summary.length > 0 && <div role="alert" className="text-sm text-brand">
      {summary.map(([field, messages]) => <p key={field}>{messages[0]}</p>)}
    </div>}
    {saved && <p role="status" className="text-teal-800">ذخیره شد.</p>}
    <button disabled={pending || disabled} className="w-full rounded-xl bg-brand px-5 py-3 font-bold text-white hover:bg-pink-800 disabled:opacity-50">
      {pending ? <ThreeDot inverse label="در حال ارسال"/> : submit}
    </button>
  </form>
}
