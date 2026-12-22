import ThreeDot from './ThreeDot'
import { useState } from 'react'
import { passwordStrength } from './passwordStrength'

const strengthLevels = {
  weak: { label: 'ضعیف', bar: 'w-1/3 bg-red-500', text: 'text-red-700' },
  medium: { label: 'متوسط', bar: 'w-2/3 bg-amber-500', text: 'text-amber-800' },
  strong: { label: 'قوی', bar: 'w-full bg-emerald-500', text: 'text-emerald-700' },
}

export async function postAuth(action, token, body) {
  const response = await fetch('/api/auth/' + action + '/', {
    method: 'POST',
    headers: { 'X-CSRFToken': token },
    body,
  })
  if (response.status === 403) throw new Error('صفحه رو تازه کن و دوباره تلاش کن.')
  const result = await response.json()
  if (!response.ok && !result.errors) throw new Error()
  return result
}

export function Field({ name, label, errors, type = 'text', ...props }) {
  const [visible, setVisible] = useState(false)
  const error = errors[name]?.[0]
  return (
    <div className="min-w-0">
      <label className="mb-1.5 block text-sm font-medium" htmlFor={name}>{label}</label>
      <div className="relative">
        <input id={name} name={name} type={visible ? 'text' : type} required
          className={'w-full rounded-xl border border-slate-300 px-3 py-3 ' + (type === 'password' ? 'pl-20' : '')}
          aria-invalid={Boolean(error)} aria-describedby={error ? name + '-error' : undefined} {...props} />
        {type === 'password' && <button type="button" className="absolute inset-y-0 left-1 px-2 text-sm text-brand"
          aria-label={(visible ? 'پنهان کردن ' : 'نمایش ') + label} onClick={() => setVisible(!visible)}>
          {visible ? 'پنهان' : 'نمایش'}
        </button>}
      </div>
      {error && <p role="alert" className="mt-1 text-sm text-brand" id={name + '-error'}>{error}</p>}
    </div>
  )
}

export default function Auth({ signup, session, django }) {
  const [strength, setStrength] = useState(null)
  const level = strengthLevels[strength]
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const { data, error } = session
  async function submit(event) {
    event.preventDefault()
    if (busy || !data) return
    setBusy(true)
    setErrors({})
    try {
      const result = await postAuth(signup ? 'signup' : 'login', data.csrfToken, new FormData(event.currentTarget))
      if (result.errors) setErrors(result.errors)
      else location.assign(result.user.needs_role ? '/select-role/' : '/')
    } catch (reason) {
      setErrors({ __all__: [reason.message?.startsWith('صفحه') ? reason.message : 'ارتباط با سرور برقرار نشد. دوباره تلاش کن.'] })
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="mx-auto max-w-lg px-4 py-8 sm:py-12">
      <section className="rounded-3xl border border-pink-100 bg-white p-6 shadow-xl shadow-pink-900/5 sm:p-9">
        <h1 className="mb-6 text-2xl font-extrabold">{data?.user ? 'حساب کاربری' : signup ? 'ساخت حساب کاربری' : 'ورود به فریلنس‌مارکت'}</h1>
        {error ? <p role="alert">اتصال به سرور برقرار نشد. <a className="text-brand" href="">تلاش دوباره</a></p>
          : !data ? <div><ThreeDot label="در حال بررسی حساب…"/></div>
          : data.user ? <a className="text-brand" href={data.user.needs_role ? '/select-role/' : django + '/dashboard/'}>{data.user.needs_role ? 'تکمیل حساب کاربری' : 'رفتن به داشبورد'} ←</a>
          : <>
            <form method="post" className="space-y-4" onSubmit={submit}>
              {signup && <div className="grid gap-4 sm:grid-cols-2">
                <Field name="first_name" label="نام" autoComplete="given-name" maxLength={50} errors={errors}/>
                <Field name="last_name" label="نام خانوادگی" autoComplete="family-name" maxLength={50} errors={errors}/>
              </div>}
              <Field name="email" label={signup ? 'ایمیل' : 'ایمیل یا نام کاربری'} type={signup ? 'email' : 'text'}
                autoComplete={signup ? 'email' : 'username'} dir="ltr" maxLength={signup ? 100 : 254} errors={errors}/>
              {signup && <Field name="phone_number" label="شماره تلفن (اختیاری)" required={false} type="tel" dir="ltr" autoComplete="tel" maxLength={20} errors={errors}/>}
              <Field name="password" label="رمز عبور" type="password" dir="ltr" autoComplete={signup ? 'new-password' : 'current-password'} errors={errors}
                onChange={signup ? event => setStrength(passwordStrength(event.target.value)) : undefined}/>
              {signup ? <>
                <div className="space-y-2 text-sm text-slate-600">
                  {level && <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className={'h-full rounded-full motion-safe:transition-all ' + level.bar}/>
                  </div>}
                  <div className="flex flex-wrap justify-between gap-1">
                    <span>حداقل ۸ کاراکتر شامل حروف و عدد</span>
                    <span role="status" aria-atomic="true">
                      {level && <strong className={level.text}>قدرت رمز: {level.label}</strong>}
                    </span>
                  </div>
                </div>
                <Field name="password_confirm" label="تکرار رمز عبور" type="password" dir="ltr" autoComplete="new-password" errors={errors}/>
              </> : <div className="flex flex-wrap justify-between gap-3 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-brand" name="remember_me"/>مرا به خاطر بسپار</label>
                <a className="text-brand" href="/forgot-password/">فراموشی رمز عبور</a>
              </div>}
              {errors.__all__ && <p role="alert" className="text-brand">{errors.__all__[0]}</p>}
              <button disabled={busy} className="w-full rounded-xl bg-brand py-3 font-bold text-white hover:bg-pink-800 disabled:opacity-60">
                {busy ? <ThreeDot inverse label="در حال ارسال"/> : signup ? 'ثبت‌نام' : 'ورود'}
              </button>
            </form>
            <p className="mt-6 text-center text-sm">{signup ? 'قبلاً ثبت‌نام کردی؟' : 'حساب نداری؟'}{' '}
              <a className="font-bold text-brand" href={signup ? '/login/' : '/signup/'}>{signup ? 'ورود' : 'ثبت‌نام'}</a>
            </p>
          </>}
      </section>
    </main>
  )
}
