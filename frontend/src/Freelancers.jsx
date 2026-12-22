import { useRef, useState } from 'react'
import { linkTo } from './catalogApi'
import useCatalog from './useCatalog'

const filters = new URLSearchParams(location.search)
const query = filters.get('q')?.trim() || ''
const primary = 'rounded-xl bg-brand px-5 py-3 text-sm font-bold text-white hover:bg-pink-800 disabled:opacity-50'
const fa = n => n.toLocaleString('fa-IR', { maximumFractionDigits: 1 })

function Invitation({ member, projects, session }) {
  const dialog = useRef(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  if (member.self) return <a className="account-link" href="/profile/">ویرایش پروفایل</a>
  if (!session.data?.user) return <a className="account-link" href="/login/">ورود برای دعوت</a>
  if (sent) return <span role="status" className="text-sm font-bold text-teal-800">دعوت ارسال شد</span>

  async function send(event) {
    event.preventDefault()
    if (pending) return
    const body = new FormData(event.currentTarget)
    body.set('freelancer_id', member.id)
    setPending(true)
    setError('')
    try {
      const response = await fetch('/api/freelancers/', {
        method: 'POST', headers: { 'X-CSRFToken': session.data.csrfToken }, body,
      })
      const data = await response.json()
      if (response.ok && data.sent) {
        dialog.current.close()
        setSent(true)
      } else setError(data.error || 'دعوت ارسال نشد.')
    } catch {
      setError('وضعیت ارسال مشخص نیست. پیام‌هایت را بررسی کن.')
    } finally {
      setPending(false)
    }
  }

  return <>
    <button className={primary} onClick={() => dialog.current.showModal()}>دعوت به همکاری</button>
    <dialog ref={dialog} aria-label="دعوت به همکاری" onCancel={e => pending && e.preventDefault()}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl p-6 text-right text-slate-900 backdrop:bg-slate-950/40">
      <form className="space-y-5 text-sm" onSubmit={send}>
        <h3 className="text-lg font-bold">دعوت از {member.name}</h3>
        {projects.length > 0 && <label className="block">پروژه
          <select className="account-input" name="project_id">
            <option value="">بدون انتخاب پروژه</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </label>}
        <label className="block">متن دعوت
          <textarea className="account-input" name="message" rows={4} defaultValue="سلام، از شما برای همکاری دعوت می‌کنم." required/>
        </label>
        {error && <p role="alert" className="text-brand">{error}</p>}
        <div className="flex items-center gap-6">
          <button disabled={pending} className={primary}>{pending ? 'در حال ارسال…' : 'ارسال دعوت'}</button>
          <button type="button" disabled={pending} onClick={() => dialog.current.close()}>انصراف</button>
        </div>
      </form>
    </dialog>
  </>
}

function Member({ member, django, projects, session }) {
  const url = django + '/users/' + member.id + '/'
  return <article className="flex flex-col gap-5 p-5 [overflow-wrap:anywhere] sm:flex-row sm:p-7">
    <div className="min-w-0 flex-1 space-y-4">
      <div className="flex items-center gap-4">
        <a href={url} aria-label={'پروفایل ' + member.name}
          className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-pink-50 text-xl font-bold text-brand ring-1 ring-pink-100">
          {member.avatar ? <img src={new URL(member.avatar, django).href} alt="" className="size-full object-cover"/> : member.initials}
        </a>
        <div>
          <h2 className="text-lg font-extrabold"><a href={url} className="hover:text-brand">{member.name}</a></h2>
          <div className="mt-1 flex flex-wrap gap-x-3 text-sm text-slate-600">
            {member.title && <span>{member.title}</span>}
            {member.username && <bdi dir="ltr">@{member.username}</bdi>}
            {member.location && <span>{member.location}</span>}
          </div>
        </div>
      </div>
      {member.bio && <p className="max-w-2xl text-sm leading-7 text-slate-700">{member.bio}</p>}
      {member.skills.length > 0 && <div className="flex flex-wrap gap-2">
        {member.skills.map(skill => <a key={skill} className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm hover:bg-pink-50 hover:text-brand"
          href={'/projects/?q=' + encodeURIComponent(skill)}>{skill}</a>)}
      </div>}
      {member.images.length > 0 && <div className="flex gap-3 overflow-x-auto p-1">
        {member.images.map(image => <a key={image.url} href={url + '#portfolio'} className="shrink-0">
          <img className="h-20 w-28 rounded-xl object-cover" loading="lazy" src={new URL(image.url, django).href} alt={image.title}/>
        </a>)}
      </div>}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 sm:flex-col sm:items-end sm:justify-center">
      {member.reviews > 0 && <span className="text-sm"><span className="text-amber-600">★</span> {fa(member.rating)} ({fa(member.reviews)} نظر)</span>}
      <a href={url} className="account-link">مشاهده پروفایل</a>
      <Invitation member={member} projects={projects} session={session}/>
    </div>
  </article>
}

export default function Freelancers({ session, django }) {
  const { data, error } = useCatalog('/api/freelancers/?' + filters)
  return <main className="site-width py-8 sm:py-12">
    <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
      <h1 className="text-3xl font-extrabold">فریلنسرها</h1>
      <form role="search" action="/freelancers/" className="flex w-full max-w-xl gap-2 rounded-2xl border border-pink-100 bg-white p-2 shadow-sm focus-within:border-brand">
        <input type="search" name="q" defaultValue={query} aria-label="جستجوی فریلنسر" placeholder="نام، عنوان شغلی یا مهارت" className="min-w-0 flex-1 px-2 text-sm focus-visible:outline-none"/>
        <button className={primary}>جستجو</button>
      </form>
    </div>
    {error ? <p role="alert" className="py-8">دریافت فهرست ممکن نشد. <a className="account-link" href="">تلاش دوباره</a></p>
      : !data ? <p role="status" className="py-8">در حال دریافت فهرست…</p> : <>
        <div className="mb-4 mt-8 flex items-center justify-between gap-3 text-sm text-slate-600">
          <span>{fa(data.count)} فریلنسر</span>
          {query ? <a href="/freelancers/" className="account-link">حذف جستجو</a> : <span>جدیدترین‌ها</span>}
        </div>
        <div className="divide-y divide-slate-100 rounded-3xl border border-slate-100 bg-white shadow-sm">
          {data.results.map(member => <Member key={member.id} member={member} projects={data.projects} session={session} django={django}/>)}
          {!data.count && <p className="p-10 text-center">فریلنسری پیدا نشد. نام یا مهارت دیگری رو جستجو کن.</p>}
        </div>
        {data.pages > 1 && <nav aria-label="صفحات فریلنسرها" className="mt-6 flex items-center justify-center gap-6 text-sm">
          {data.page > 1 && <a className="account-link" href={linkTo(filters, {page: data.page - 1})}>قبلی</a>}
          صفحه {fa(data.page)} از {fa(data.pages)}
          {data.page < data.pages && <a className="account-link" href={linkTo(filters, {page: data.page + 1})}>بعدی</a>}
        </nav>}
      </>}
  </main>
}
