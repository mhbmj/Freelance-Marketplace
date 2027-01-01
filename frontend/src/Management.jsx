import RecordAction from './RecordAction'
import { useState } from 'react'
import { useConfirm } from './ConfirmDialog'
import useCatalog from './useCatalog'
import ThreeDot from './ThreeDot'
import ValidatedForm, { Control } from './ValidatedForm'

const tabs = { overview: 'نمای کلی', users: 'کاربران', categories: 'دسته‌بندی‌ها', skills: 'مهارت‌ها', reports: 'گزارش‌های تخلف' }
const totals = { users: 'کاربران', projects: 'پروژه‌ها', proposals: 'پیشنهادها', contracts: 'قراردادها' }
const statuses = { ACTIVE: 'فعال', INACTIVE: 'غیرفعال', SUSPENDED: 'مسدود' }
const reports = { OPEN: 'در انتظار بررسی', RESOLVED: 'رسیدگی شده', DISMISSED: 'رد شده' }
const fa = n => n.toLocaleString('fa-IR')
const date = value => new Date(value).toLocaleDateString('fa-IR', { timeZone: 'Asia/Tehran' })

function useMutation(url, token, done) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  async function send(body, setErrors) {
    if (pending) return
    setPending(true)
    setError('')
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'X-CSRFToken': token }, body })
      if (response.status === 403 || response.status === 401) return setError('دسترسی ندارید. دوباره وارد حساب شوید.')
      if (response.status === 404) return setError('موردی پیدا نشد. صفحه را تازه کنید.')
      const result = await response.json()
      if (response.ok) done()
      else if (result.errors && setErrors) setErrors(result.errors)
      else setError(result.error || 'ذخیره تغییرات ممکن نشد.')
    } catch {
      setError('ارتباط با سرور برقرار نشد. صفحه را تازه کنید.')
    } finally {
      setPending(false)
    }
  }
  return { send, pending, error }
}

export function ReportUser({ id, token }) {
  const [saved, setSaved] = useState(false)
  const { send, pending, error } = useMutation('/api/users/' + id + '/reports/', token, () => setSaved(true))
  return <details className="mt-5 border-t pt-4 text-sm">
    <summary className="cursor-pointer text-slate-600 hover:text-brand">گزارش تخلف</summary>
    {saved ? <p className="feedback-success mt-3" role="status">گزارش برای بررسی به مدیر ارسال شد.</p> :
      <ValidatedForm className="mt-3 space-y-3" onSubmit={(event, errors) => send(new FormData(event.currentTarget), errors)}>
        <label className="block">شرح تخلف
          <Control as="textarea" name="details" required maxLength={2000} rows={4} className="account-input" placeholder="اتفاقی که افتاده را توضیح دهید…"/>
        </label>
        {error && <p role="alert" className="feedback-error">{error}</p>}
        <button disabled={pending} className="btn-primary">ارسال گزارش</button>
      </ValidatedForm>}
  </details>
}

function Overview({ data }) {
  return <div className="space-y-5">
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {Object.entries(totals).map(([key, title]) => <div key={key} className="rounded-2xl border bg-white p-5">
        <dt className="text-sm text-slate-600">{title}</dt>
        <dd className="mt-3 text-3xl font-extrabold">{fa(data.totals[key])}</dd>
      </div>)}
    </dl>
    <a className="flex items-center justify-between rounded-2xl bg-teal-50 p-4 text-sm font-bold text-teal-900" href="?section=reports">
      {fa(data.pending)} گزارش در انتظار بررسی <span>مشاهده ←</span>
    </a>
    <div className="grid items-start gap-4 lg:grid-cols-3">
      {Object.entries(data.charts).map(([key, rows], i) => <section key={key} className="space-y-4 rounded-2xl border bg-white p-5">
        <h2 className="font-bold">وضعیت {totals[key]}</h2>
        {rows.map(row => <div key={row.label}>
          <div className="mb-2 flex justify-between text-sm"><span>{row.label}</span><strong>{fa(row.value)}</strong></div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
            <div className={'h-full rounded-full ' + ['bg-brand', 'bg-teal-600', 'bg-indigo-500'][i]}
              style={{ width: (100 * row.value / (data.totals[key] || 1)) + '%' }}/>
          </div>
        </div>)}
      </section>)}
    </div>
  </div>
}

function Member({ row, pending, send }) {
  const confirm = useConfirm()
  const [status, setStatus] = useState(row.status)
  async function update() {
    if (await confirm({ title: 'تغییر وضعیت حساب', message: 'حساب «' + row.name + '» ' + statuses[status] + ' شود؟',
      action: 'تأیید تغییر', danger: status !== 'ACTIVE' })) {
      send(new URLSearchParams({ action: 'status', id: row.id, status }))
    }
  }
  return <article className="flex flex-wrap items-center justify-between gap-4 py-4">
    <div className="min-w-0 space-y-1">
      <strong>{row.name}</strong> · {row.admin ? 'مدیر' : row.role === 'EMPLOYER' ? 'کارفرما' : row.role === 'FREELANCER' ? 'فریلنسر' : 'بدون نقش'}
      <p className="text-slate-600"><bdi>{row.email}</bdi> {row.username && <bdi dir="ltr">@{row.username}</bdi>}</p>
      <p className="text-xs text-slate-500">عضویت {date(row.joined)} · {statuses[row.status]}</p>
    </div>
    {!row.admin && <div className="flex flex-wrap items-center gap-3">
      <select className="rounded-xl border bg-white p-3" aria-label={'وضعیت ' + row.name} value={status} onChange={event => setStatus(event.target.value)}>
        {Object.entries(statuses).map(([k, v]) => <option value={k} key={k}>{v}</option>)}
      </select>
      <button className="account-link disabled:opacity-40" disabled={pending || status === row.status} onClick={update}>اعمال تغییر</button>
    </div>}
  </article>
}

function Report({ row, pending, send, viewer }) {
  const involved = [row.target.id, row.reporter.id].includes(viewer)
  return <article className="space-y-3 py-5">
    <div className="flex flex-wrap justify-between gap-2">
      <strong>گزارش {row.reporter.name} دربارهٔ <a className="account-link" href={'/users/' + row.target.id + '/'}>{row.target.name}</a> (شناسه {fa(row.target.id)})</strong>
      <span className="text-slate-500">{date(row.created)} · {reports[row.status]}</span>
    </div>
    <p className="whitespace-pre-wrap leading-7">{row.details}</p>
    <a className="account-link" href={'?section=users&user=' + row.target.id} target="_blank" rel="noopener noreferrer">بررسی حساب کاربر ↗</a>
    {row.status !== 'OPEN' ? <div className="rounded-xl bg-slate-50 p-3">
      <strong>{row.reviewer?.name} · {date(row.reviewed)}</strong>
      <p className="whitespace-pre-wrap">{row.note}</p>
    </div> : involved ? <p>مدیر دیگری باید این گزارش را بررسی کند.</p> :
      <ValidatedForm className="space-y-3" onSubmit={(event, errors) => send(new FormData(event.currentTarget), errors)}>
        <input type="hidden" name="action" value="review"/>
        <input type="hidden" name="id" value={row.id}/>
        <label className="block">نتیجه بررسی
          <Control as="textarea" rows={2} className="account-input" name="note" maxLength={1000} required/>
        </label>
        <div className="flex flex-wrap gap-3">
          <select className="rounded-xl border bg-white p-3" name="status" aria-label="تصمیم مدیر">
            <option value="RESOLVED">رسیدگی شد</option><option value="DISMISSED">رد گزارش</option>
          </select>
          <button className="btn-primary" disabled={pending}>ثبت نتیجه</button>
        </div>
      </ValidatedForm>}
  </article>
}

function CatalogForm({ item, send, pending, cancel }) {
  return <ValidatedForm className="space-y-3 rounded-xl bg-slate-50 p-4" onSubmit={(event, errors) => send(new FormData(event.currentTarget), errors)}>
    <input type="hidden" name="action" value={item.id ? 'edit' : 'create'}/>
    {item.id && <input type="hidden" name="id" value={item.id}/>}
    <label className="block">نام<Control className="account-input" name="name" defaultValue={item.name} required maxLength={50}/></label>
    <label className="block">توضیحات (اختیاری)<Control as="textarea" className="account-input" rows={2} name="description" defaultValue={item.description || ''}/></label>
    <div className="flex flex-wrap items-center gap-4">
      <button className="btn-primary" disabled={pending}>ذخیره</button>
      <button type="button" disabled={pending} onClick={cancel}>لغو</button>
    </div>
  </ValidatedForm>
}

function ManageSection({ section, session }) {
  const confirm = useConfirm()
  const catalog = ['categories', 'skills'].includes(section)
  const filters = section === 'reports' ? reports : statuses
  const [status, setStatus] = useState(section === 'reports' ? 'OPEN' : '')
  const [user, setUser] = useState(() => section === 'users' ? new URLSearchParams(location.search).get('user') || '' : '')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState(null)
  const [revision, setRevision] = useState(0)
  const [notice, setNotice] = useState('')
  const path = '/api/management/' + section + '/'
  const { data, error } = useCatalog(path + '?' + new URLSearchParams({ q: query, status, page, user }), revision)
  const mutation = useMutation(path + 'change/', session.csrfToken, () => {
    setEditing(null)
    setNotice('تغییرات ثبت شد.')
    setRevision(n => n + 1)
  })

  function reset() {
    setEditing(null)
    setPage(1)
    setNotice('')
  }

  async function remove(row) {
    if (await confirm({ title: 'حذف از فهرست', message: '«' + row.name + '» حذف شود؟', action: 'حذف', danger: true })) {
      mutation.send(new URLSearchParams({ action: 'delete', id: row.id }))
    }
  }

  if (error) return <p role="alert" className="feedback-error">بارگذاری ممکن نشد. دسترسی مدیریت را بررسی و صفحه را تازه کنید.</p>
  if (section === 'overview') return data ? <Overview data={data}/> : <ThreeDot label="دریافت آمار"/>
  return <section className="space-y-4 rounded-2xl border bg-white p-4 text-sm sm:p-6">
    <div className="flex flex-wrap items-center gap-3">
      <h2 className="text-lg font-bold">{tabs[section]} {data && '· ' + fa(data.count)}</h2>
      {user && <a className="account-link" href="?section=users">همه کاربران</a>}
      {section !== 'reports' && <input className="form-field min-w-0 flex-1 basis-52" type="search" maxLength={150}
        placeholder={catalog ? 'جستجو در نام…' : 'نام، نام کاربری یا ایمیل…'} aria-label="جستجو" value={query}
        onChange={event => { reset(); setUser(''); setQuery(event.target.value) }}/>}
      {catalog ? <button className="btn-primary" disabled={mutation.pending} onClick={() => { setEditing({}); setNotice('') }}>
        {section === 'skills' ? 'افزودن مهارت' : 'افزودن دسته‌بندی'}
      </button> : <select className="rounded-xl border bg-white p-3" aria-label="فیلتر وضعیت" value={status}
        onChange={event => { reset(); setStatus(event.target.value) }}>
        <option value="">همه وضعیت‌ها</option>
        {Object.entries(filters).map(([k, v]) => <option value={k} key={k}>{v}</option>)}
      </select>}
    </div>
    {mutation.error ? <p className="feedback-error" role="alert">{mutation.error}</p> :
      notice && <p className="feedback-success" role="status">{notice}</p>}
    {editing && !editing.id && <CatalogForm item={editing} {...mutation} cancel={() => setEditing(null)}/>}
    {!data ? <ThreeDot label="بارگذاری"/> : <>
      {!data.count && <p className="py-8 text-center text-slate-500">موردی پیدا نشد.</p>}
      <div className="divide-y">
        {data.results.map(row => section === 'users' ? <Member key={row.id + row.status} row={row} {...mutation}/> :
          section === 'reports' ? <Report key={row.id} row={row} viewer={session.user.id} {...mutation}/> :
          editing?.id === row.id ? <CatalogForm key={row.id} item={row} {...mutation} cancel={() => setEditing(null)}/> :
          <article key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="min-w-0 flex-1">
              <strong>{row.name}</strong>
              {row.description && <p className="mt-1 whitespace-pre-line text-slate-600">{row.description}</p>}
            </div>
            <div className="ms-auto flex items-center">
              <RecordAction target={row.name} disabled={mutation.pending} onClick={() => { setEditing(row); setNotice('') }}/>
              <RecordAction remove target={row.name} disabled={mutation.pending} onClick={() => remove(row)}/>
            </div>
          </article>)}
      </div>
      {data.pages > 1 && <div className="flex items-center justify-center gap-4 border-t pt-4">
        <button className="account-link disabled:opacity-40" disabled={data.page <= 1} onClick={() => { reset(); setPage(data.page - 1) }}>قبلی</button>
        {fa(data.page)} از {fa(data.pages)}
        <button className="account-link disabled:opacity-40" disabled={data.page >= data.pages} onClick={() => { reset(); setPage(data.page + 1) }}>بعدی</button>
      </div>}
    </>}
  </section>
}

export default function Management({ session }) {
  const requested = new URLSearchParams(location.search).get('section')
  const section = Object.hasOwn(tabs, requested) ? requested : 'overview'
  return <main className="site-width space-y-6 py-7">
    <h1 className="text-2xl font-extrabold">مدیریت پلتفرم</h1>
    {session.error ? <p role="alert">دریافت حساب ممکن نشد.</p> : !session.data ? <ThreeDot label="بررسی دسترسی"/> :
      !session.data.user?.isAdmin ? <p>این بخش مخصوص مدیران است.</p> : <>
        <nav className="flex flex-wrap gap-2" aria-label="بخش‌های مدیریت">
          {Object.entries(tabs).map(([key, label]) => <a key={key} href={'?section=' + key}
            aria-current={section === key ? 'page' : undefined}
            className={'rounded-xl px-4 py-3 text-sm font-bold ' + (section === key ? 'bg-brand text-white' : 'text-slate-600 hover:bg-pink-50')}>{label}</a>)}
        </nav>
        <ManageSection section={section} session={session.data}/>
      </>}
  </main>
}
