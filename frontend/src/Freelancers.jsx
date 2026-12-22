import ThreeDot from './ThreeDot'
import { useRef, useState } from 'react'
import { linkTo } from './catalogApi'
import useCatalog from './useCatalog'
import useLiveSearch from './useLiveSearch'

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
          <button disabled={pending} className={primary}>{pending ? <ThreeDot inverse label="در حال ارسال"/> : 'ارسال دعوت'}</button>
          <button type="button" disabled={pending} onClick={() => dialog.current.close()}>انصراف</button>
        </div>
      </form>
    </dialog>
  </>
}

function Member({ member, django, projects, session, profileBase }) {
  const url = profileBase + member.id + '/'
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

export default function Freelancers({ session, django, profileBase = django + '/users/' }) {
  const [filters, update] = useLiveSearch()
  const query = filters.get('q') || ''
  const { data, error } = useCatalog('/api/freelancers/?' + filters)
  return <main className="site-width py-8 sm:py-12">
    <h1 className="text-center text-3xl font-extrabold">فریلنسرها</h1>
    <div role="search" className="mx-auto mt-5 flex max-w-2xl items-center gap-3 rounded-2xl border border-pink-200 bg-white px-4 shadow-sm focus-within:border-brand focus-within:ring-4 focus-within:ring-pink-100">
      <svg width="22" height="22" className="shrink-0 text-brand" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
      </svg>
      <input type="search" name="q" value={query} onChange={event => update('q', event.target.value)}
        aria-label="جستجوی فریلنسر" placeholder="نام، عنوان شغلی یا مهارت" className="min-w-0 flex-1 py-4 focus-visible:outline-none"/>
      {!data && !error && <ThreeDot label="در حال جستجوی فریلنسرها"/>}
    </div>
    {error ? <p role="alert" className="py-8">دریافت فهرست ممکن نشد. <a className="account-link" href="">تلاش دوباره</a></p>
      : data && <>
        <div className="mb-4 mt-8 flex items-center justify-between gap-3 text-sm text-slate-600">
          <span role="status">{fa(data.count)} فریلنسر</span>
          {query ? <button onClick={() => update('q', '')} className="account-link">حذف جستجو</button> : <span>جدیدترین‌ها</span>}
        </div>
        <div className="divide-y divide-slate-100 rounded-3xl border border-slate-100 bg-white shadow-sm">
          {data.results.map(member => <Member key={member.id} profileBase={profileBase} member={member} projects={data.projects} session={session} django={django}/>)}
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
