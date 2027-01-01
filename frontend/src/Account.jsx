import RecordAction from './RecordAction'
import ChoicePicker from './ChoicePicker'
import ThreeDot from './ThreeDot'
import { useEffect, useState } from 'react'
import { Control, FieldError } from './ValidatedForm'
import { Field, LogoutButton } from './Auth'
import AccountForm from './AccountForm'
import useCatalog from './useCatalog'
import PortfolioCreate from './PortfolioCreate'
import Profile from './Profile'

export const accountTitles = {
  welcome: 'حساب کاربری',
  'coming-soon': 'به‌زودی',
  'forgot-password': 'بازیابی رمز عبور',
  'password-reset': 'تعیین رمز جدید',
  'password-reset/done': 'درخواست ارسال شد',
  logout: 'خروج از حساب',
  'select-role': 'انتخاب نقش',
  'onboarding/categories': 'حوزه‌های فعالیت',
  'onboarding/skills': 'مهارت‌ها',
  profile: 'پروفایل من',
  'profile/portfolio/new': 'ثبت نمونه‌کار',
}

const joined = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })

function AccountOverview({ comingSoon, token, needsRole }) {
  const { data, error } = useCatalog(comingSoon ? null : '/api/auth/account/')
  if (error?.cause === 401) return <a className="account-link" href="/login/">ورود دوباره به حساب</a>
  if (error) return <Retry/>
  if (!comingSoon && !data) return <ThreeDot label="در حال دریافت اطلاعات حساب"/>
  const rows = comingSoon ? [] : [
    ['نام کاربری', data.username, 'ltr'], ['نقش', data.role],
    ['ایمیل', data.email, 'ltr'], ['شماره موبایل', data.phone, 'ltr'],
    ['تاریخ عضویت', joined.format(new Date(data.joined))], ['وضعیت نشست', 'فعال'],
  ]
  return <div className="space-y-5 text-sm [overflow-wrap:anywhere]">
    {comingSoon ? <p className="leading-8 text-slate-700">این بخش هنوز در حال توسعه است. برای پیگیری پروژه‌ها و پیشنهادها به داشبورد برو.</p> : <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{data.name ? data.name + '، خوش آمدی!' : 'خوش آمدی!'}</h2>
        <span className="rounded-full bg-teal-50 px-3 py-1 text-teal-800">حساب {data.status}</span>
      </div>
      <dl className="divide-y divide-slate-100">
        {rows.map(([label, value, dir]) => value && <div key={label} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3">
          <dt className="text-slate-600">{label}</dt>
          <dd className="min-w-0 font-medium" dir={dir}>{value}</dd>
        </div>)}
      </dl>
    </>}
    <a className="btn-primary w-full"
      href={needsRole ? '/select-role/' : '/dashboard/'}>{needsRole ? 'تکمیل حساب کاربری' : 'ورود به داشبورد'}</a>
    <div className="flex flex-wrap items-center justify-between gap-x-4">
      {comingSoon ? <a className="account-link" href="/welcome/">بازگشت به حساب کاربری</a>
        : <RecordAction target="پروفایل" href="/profile/"/>}
      <LogoutButton token={token}>خروج از حساب</LogoutButton>
    </div>
  </div>
}

function Recovery({ page, token }) {
  const reset = page === 'password-reset'
  const [done, setDone] = useState(false)
  const [uid, key] = location.hash.slice(1).split('/')
  const [link, setLink] = useState('checking')
  useEffect(() => {
    if (!reset || !uid || !key || done) return
    const controller = new AbortController()
    async function check() {
      try {
        const response = await fetch('/api/auth/password-reset/', {
          method: 'POST', signal: controller.signal, headers: { 'X-CSRFToken': token },
          body: new URLSearchParams({ uid, token: key, check_only: '1' }),
        })
        const result = await response.json()
        if (!controller.signal.aborted) setLink(result.valid ? 'valid' : response.status === 400 ? 'invalid' : 'error')
      } catch {
        if (!controller.signal.aborted) setLink('error')
      }
    }
    check()
    return () => controller.abort()
  }, [reset, uid, key, token, done])
  if (done || page === 'password-reset/done') return <div role="status" className="space-y-5 leading-8">
    <p>{reset ? 'رمز عبورت تغییر کرد. حالا با رمز جدید وارد شو.' : 'اگر حسابی با این ایمیل وجود داشته باشه، لینک بازیابی برات ارسال می‌شه. لینک تا ۳۰ دقیقه معتبره.'}</p>
    <div className="flex flex-wrap gap-5">
      <a className="account-link" href="/login/">بازگشت به ورود ←</a>
      {!reset && <a className="account-link" href="/forgot-password/">درخواست دوباره</a>}
    </div>
  </div>
  if (reset && (!uid || !key || link === 'invalid')) return <div role="alert" className="feedback-error">
    <p>لینک بازیابی نامعتبر یا منقضی شده است.</p>
    <a className="account-link mt-3" href="/forgot-password/">درخواست لینک جدید ←</a>
  </div>
  if (reset && link === 'checking') return <ThreeDot label="در حال بررسی لینک بازیابی"/>
  if (reset && link === 'error') return <p role="alert" className="feedback-error">بررسی لینک ممکن نشد. <button className="account-link" onClick={() => location.reload()}>تلاش دوباره</button></p>

  return <AccountForm token={token} endpoint={page} submit={reset ? 'ذخیره رمز جدید' : 'ارسال لینک بازیابی'}
    onSaved={() => {
      if (!reset) return location.replace('/password-reset/done/')
      history.replaceState(null, '', location.pathname)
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
  return <p role="alert" className="feedback-error">دریافت اطلاعات ممکن نشد. <button className="account-link" onClick={() => location.reload()}>تلاش دوباره</button></p>
}

export default function Account({ page, session, django }) {
  const { user, csrfToken } = session.data || {}
  const portfolio = page === 'profile/portfolio/new'
  const profile = page === 'profile'
  const overview = page === 'welcome' || page === 'coming-soon'
  const recovery = ['password-reset', 'password-reset/done', 'forgot-password'].includes(page)
  function content() {
    if (session.error) return <Retry/>
    if (!session.data) return <div><ThreeDot label="در حال بررسی حساب…"/></div>
    if (recovery) return <Recovery page={page} token={csrfToken}/>
    if (!user) return <a className="account-link" href="/login/">برای ادامه وارد حساب شو ←</a>
    if (page === 'logout') return <div className="flex items-center justify-between">
      <LogoutButton token={csrfToken}>تأیید خروج از حساب</LogoutButton>
      <a className="account-link" href="/dashboard/">لغو</a>
    </div>
    if (overview) return <AccountOverview comingSoon={page === 'coming-soon'} token={csrfToken} needsRole={user.needs_role}/>
    if (page === 'select-role' || user.needs_role) return <Role user={user} token={csrfToken}/>
    if (portfolio) return <PortfolioCreate token={csrfToken}/>
    return <PrivatePage page={page} token={csrfToken} user={user} django={django}/>
  }
  const width = profile && user && !user.needs_role ? 'site-width' : 'mx-auto px-4 max-w-3xl'
  return <main className={profile || portfolio ? width + ' py-5 sm:py-7' : 'mx-auto px-4 py-8 sm:py-12 ' + (page.startsWith('onboarding/') ? 'max-w-2xl' : 'max-w-xl')}>
    <section className={profile || portfolio ? '' : 'account-panel'}>
      <div className={'flex flex-wrap items-center justify-between gap-2 ' + (profile ? 'mb-4' : 'mb-6')}>
        <h1 className="text-2xl font-extrabold">{user?.needs_role && !recovery && !overview && page !== 'logout' ? accountTitles['select-role'] : accountTitles[page]}</h1>
        {profile && user && <a className="account-link" href="/welcome/">مشخصات حساب ←</a>}
      </div>
      {content()}
    </section>
  </main>
}
