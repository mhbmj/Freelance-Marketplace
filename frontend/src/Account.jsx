import ChoicePicker from './ChoicePicker'
import ThreeDot from './ThreeDot'
import { useState } from 'react'
import { Control, FieldError } from './ValidatedForm'
import { Field } from './Auth'
import AccountForm from './AccountForm'
import useCatalog from './useCatalog'
import PortfolioCreate from './PortfolioCreate'
import Profile from './Profile'

export const accountTitles = {
  'forgot-password': 'بازیابی رمز عبور',
  'password-reset': 'تعیین رمز جدید',
  'select-role': 'انتخاب نقش',
  'onboarding/categories': 'حوزه‌های فعالیت',
  'onboarding/skills': 'مهارت‌ها',
  profile: 'پروفایل من',
  'profile/portfolio/new': 'ثبت نمونه‌کار',
}

function Recovery({ page, token }) {
  const reset = page === 'password-reset'
  const [done, setDone] = useState(false)
  const [uid, key] = location.hash.slice(1).split('/')
  if (done) return <div role="status" className="space-y-5 leading-8">
    <p>{reset ? 'رمز عبورت تغییر کرد. حالا با رمز جدید وارد شو.' : 'اگر حسابی با این ایمیل وجود داشته باشه، لینک بازیابی برات ارسال می‌شه. لینک تا ۳۰ دقیقه معتبره.'}</p>
    <a className="account-link" href="/login/">بازگشت به ورود ←</a>
  </div>
  if (reset && (!uid || !key)) return <a className="account-link" href="/forgot-password/">لینک ناقصه. درخواست لینک جدید ←</a>

  return <AccountForm token={token} endpoint={page} submit={reset ? 'ذخیره رمز جدید' : 'ارسال لینک بازیابی'}
    onSaved={() => {
      if (reset) history.replaceState(null, '', location.pathname)
      setDone(true)
    }}>
    {() => reset ? <>
      <input type="hidden" name="uid" value={uid}/>
      <input type="hidden" name="token" value={key}/>
      <p className="text-sm text-slate-600">رمز جدید باید حداقل ۸ کاراکتر و ترکیبی از حروف و عدد باشه.</p>
      <Field name="new_password" label="رمز جدید" type="password" dir="ltr" autoComplete="new-password"/>
      <Field name="new_password_confirm" label="تکرار رمز جدید" type="password" dir="ltr" autoComplete="new-password"/>
      <a className="account-link" href="/forgot-password/">درخواست لینک جدید</a>
    </> : <>
      <p className="leading-7 text-slate-600">ایمیلی رو وارد کن که باهاش ثبت‌نام کردی.</p>
      <Field name="email" label="ایمیل حساب" type="email" dir="ltr" autoComplete="email"/>
      <a className="account-link" href="/login/">بازگشت به ورود</a>
    </>}
  </AccountForm>
}

function Role({ user, token }) {
  return <AccountForm token={token} action="role" submit="ذخیره و ادامه"
    onSaved={body => location.assign(body.get('role') === 'FREELANCER' ? '/onboarding/categories/' : '/profile/')}>
    {() => <>
      <Field label="نام کاربری" name="username" dir="ltr" autoComplete="username" defaultValue={user.username || ''} maxLength={50}/>
      <p className="text-sm text-slate-600">از حروف انگلیسی، عدد و زیرخط استفاده کن.</p>
      <fieldset className="grid gap-3">
        <legend className="mb-3 font-bold">چطور می‌خوای همکاری کنی؟</legend>
        {[['FREELANCER', 'فریلنسر هستم', 'پروژه پیدا می‌کنم و پیشنهاد می‌دم.'],
          ['EMPLOYER', 'کارفرما هستم', 'پروژه ثبت می‌کنم و متخصص پیدا می‌کنم.']].map(([value, name, hint]) =>
          <label key={value} className="choice">
            <Control separateError type="radio" name="role" value={value} required defaultChecked={value === user.role}/>
            <span><strong>{name}</strong><span className="mt-1 block text-sm text-slate-600">{hint}</span></span>
          </label>)}
        <FieldError name="role"/>
      </fieldset>
    </>}
  </AccountForm>
}

function Selection({ page, data, token }) {
  const categories = page === 'onboarding/categories'
  const name = categories ? 'categories' : 'skills'
  const options = categories ? data.categoryOptions : data.skillOptions
  const [selected, setSelected] = useState(data[name])
  return <AccountForm token={token} action={name} disabled={!selected.length}
    submit={categories ? 'ادامه به مهارت‌ها' : 'ذخیره مهارت‌ها'}
    onSaved={() => location.assign(categories ? '/onboarding/skills/' : '/profile/')}>
    {() => <>
      <p className="text-sm text-slate-600">حداقل یک {categories ? 'حوزه فعالیت' : 'مهارت'} انتخاب کن.</p>
      {selected.map(id => <input key={id} type="hidden" name={name} value={id}/>)}
      <ChoicePicker categories={categories} options={options} selected={selected} onChange={setSelected}/>
      {!categories && <a className="account-link" href="/onboarding/categories/">بازگشت به حوزه‌ها</a>}
    </>}
  </AccountForm>
}

function PrivatePage({ page, user, token, django }) {
  const { data, error } = useCatalog('/api/auth/profile/')
  if (error) return <Retry />
  if (!data) return <div><ThreeDot label="در حال دریافت پروفایل…"/></div>
  return page === 'profile'
    ? <Profile data={data} user={user} token={token} django={django} />
    : <Selection page={page} data={data} token={token}/>
}

function Retry() {
  return <p role="alert">دریافت اطلاعات ممکن نشد. <button className="account-link" onClick={() => location.reload()}>تلاش دوباره</button></p>
}

export default function Account({ page, session, django }) {
  const { user, csrfToken } = session.data || {}
  const portfolio = page === 'profile/portfolio/new'
  const profile = page === 'profile'
  const recovery = page === 'password-reset' || page === 'forgot-password'
  function content() {
    if (session.error) return <Retry/>
    if (!session.data) return <div><ThreeDot label="در حال بررسی حساب…"/></div>
    if (recovery) return <Recovery page={page} token={csrfToken}/>
    if (!user) return <a className="account-link" href="/login/">برای ادامه وارد حساب شو ←</a>
    if (page === 'select-role' || user.needs_role) return <Role user={user} token={csrfToken}/>
    if (portfolio) return <PortfolioCreate token={csrfToken}/>
    return <PrivatePage page={page} token={csrfToken} user={user} django={django}/>
  }
  return <main className={'mx-auto px-4 ' + (profile || portfolio ? 'max-w-3xl py-5 sm:py-7' : 'py-8 sm:py-12 ' + (page.startsWith('onboarding/') ? 'max-w-2xl' : 'max-w-xl'))}>
    <section className={profile || portfolio ? '' : 'account-panel'}>
      <h1 className={'text-2xl font-extrabold ' + (profile ? 'mb-4' : 'mb-6')}>{user?.needs_role && !recovery ? accountTitles['select-role'] : accountTitles[page]}</h1>
      {content()}
    </section>
  </main>
}
