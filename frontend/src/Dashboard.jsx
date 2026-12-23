import RecordAction from './RecordAction'
import { rememberSuccess } from './SuccessNotice'
import { useEffect, useState } from 'react'
import ThreeDot from './ThreeDot'
import useCatalog from './useCatalog'
import Workspace from './DashboardWorkspace'
import { Inbox, Notices } from './DashboardMessages'

const navigation = [
  ['workspace', 'اتاق کار', 'M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v6H3z M14 15h7v6h-7z'],
  ['messages', 'پیام‌ها', 'M4 4h16v13H9l-5 4z M8 9h8 M8 13h5'],
  ['announcements', 'اطلاعیه‌ها', 'M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3z M10 20q2 3 4 0'],
  ['clinic', 'کلینیک پروفایل', 'M4 12h4l3-7 3 14 3-7h4'],
]
const params = new URLSearchParams(location.search)
const route = location.pathname.split('/')[2]
const requested = params.get('section') || ({ messages: 'messages', notifications: 'announcements' })[route]
const section = navigation.find(([key]) => key === requested)?.[0] || 'workspace'
const api = '/api/dashboard/?' + new URLSearchParams({ section, conversation: params.get('conversation') || '' })

function Sidebar({ data, user, django, alerts }) {
  const employer = user.role === 'EMPLOYER'
  const badges = alerts
    ? { messages: alerts.messages, announcements: alerts.updates + alerts.count }
    : { messages: data.unread, announcements: data.updates + data.pendingCount }
  return <aside className="min-w-0 overflow-hidden rounded-3xl border border-pink-100 bg-white shadow-sm">
    <div className={employer ? 'profile-identity p-4 lg:p-5' : 'border-b border-teal-100 bg-gradient-to-bl from-teal-50 to-white p-4 lg:p-5'}>
      <div className="flex items-center gap-3">
        <a href="/profile/" aria-label="ویرایش پروفایل" className="dashboard-avatar">
          {data.avatar ? <img className="size-full object-cover" alt="" src={new URL(data.avatar, django).href}/> : data.initials}
        </a>
        <div className="min-w-0"><h2 className="truncate font-extrabold">{data.name}</h2>
          <a className="account-link" href="/select-role/">{user.role === 'EMPLOYER' ? 'کارفرما' : 'فریلنسر'} · تغییر نقش</a>
        </div>
      </div>
      <a href="/profile/" className="mt-3 flex justify-between text-sm lg:mt-5"><span>تکمیل پروفایل</span><strong>{data.percent.toLocaleString('fa-IR')}٪</strong></a>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white"><div className={'h-full rounded-full ' + (employer ? 'bg-brand' : 'bg-teal-600')} style={{width: data.percent + '%'}}/></div>
    </div>
    <nav aria-label="بخش‌های داشبورد" className="grid grid-cols-2 gap-1 p-1.5 sm:grid-cols-4 lg:grid-cols-1 lg:p-3">
      {navigation.map(([key, title, icon]) => <a key={key} href={'/dashboard/?section=' + key}
        aria-current={section === key ? 'page' : undefined}
        className={'flex min-h-11 items-center gap-1.5 rounded-xl px-1.5 py-2 text-xs sm:px-2 sm:py-3 sm:text-sm lg:px-4 ' + (section === key ? 'bg-pink-50 font-bold text-brand' : 'hover:bg-slate-50')}>
        <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round"><path d={icon}/></svg>
        {key === 'workspace' ? (employer ? 'مدیریت پروژه‌ها' : 'میز کار') : title}
        {badges[key] > 0 && <span className="ms-auto rounded-full bg-brand px-2 py-0.5 text-xs text-white">{badges[key].toLocaleString('fa-IR')}</span>}
      </a>)}
    </nav>
    {employer ? <div className="flex flex-wrap gap-x-4 gap-y-2 border-t px-4 py-3 text-xs sm:text-sm lg:grid lg:gap-4 lg:px-5 lg:py-4">
      <strong className="hidden lg:block">دسترسی سریع</strong>
      <a className="hover:text-brand" href="/freelancers/">جستجوی فریلنسر</a>
      <a className="hover:text-brand" href="/dashboard/?tab=my_projects&subtab=draft">پیش‌نویس پروژه‌ها</a>
      <RecordAction target="پروفایل" caption="پروفایل" className="justify-self-start" href="/profile/"/>
    </div> : <div className="border-t px-4 py-2 text-sm lg:px-5 lg:py-5">
      <div className="flex items-center justify-between lg:mb-3"><strong>مهارت‌های من</strong><RecordAction target="مهارت‌ها" href="/onboarding/skills/"/></div>
      <div className="hidden flex-wrap gap-2 text-sm lg:flex">{data.skills.map(skill => <a className="rounded-lg bg-slate-100 px-2 py-1 hover:text-brand" key={skill} href={'/projects/?q=' + encodeURIComponent(skill)}>{skill}</a>)}</div>
    </div>}
  </aside>
}

function Clinic({ data }) {
  const checks = [
    [data.username, 'نام کاربری', '/select-role/'], [data.avatar, 'عکس پروفایل', '/profile/'],
    [data.bio, 'درباره من', '/profile/'], [data.location, 'محل زندگی', '/profile/'],
    [data.skills.length, 'مهارت‌ها', '/onboarding/skills/'],
  ]
  return <section className="account-panel">
    <h1 className="text-xl font-extrabold">کلینیک پروفایل</h1>
    <p className="my-4 text-sm text-slate-600">{data.percent === 100 ? 'همه بخش‌های اصلی پروفایل تکمیل شده.' : 'برای تکمیل پروفایل، بخش‌های باقی‌مانده رو پر کن.'}</p>
    {checks.map(([done, title, url]) => <a key={title} className="flex justify-between border-t py-4 text-sm" href={url}>
      {title}<span className={done ? 'text-teal-700' : 'font-bold text-brand'}>{done ? '✓ تکمیل شده' : 'تکمیل ←'}</span>
    </a>)}
    {data.skills.length < 3 && <a className="account-link" href="/onboarding/skills/">برای معرفی بهتر، حداقل سه مهارت تخصصی اضافه کن.</a>}
  </section>
}

export default function Dashboard({ session, django, alerts }) {
  const user = session.data?.user
  const refresh = section === 'clinic' ? undefined : alerts?.revision
  const { data, error } = useCatalog(user ? api : null, refresh)
  useEffect(() => {
    if (data && section === 'messages' && location.hash === '#conversation') {
      document.getElementById('conversation')?.scrollIntoView({ block: 'start' })
    } else if (data && (location.hash === '#project-updates' || /^#(entry|review)-\d+$/.test(location.hash))) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'center' })
    }
  }, [!!data])
  const [pending, setPending] = useState('')
  const [failure, setFailure] = useState('')
  async function submit(action, id, fields = new FormData(), destination = location.href) {
    if (pending) return
    fields.set('action', action)
    fields.set('id', id)
    setPending(action + id)
    setFailure('')
    try {
      const response = await fetch('/api/dashboard/', {
        method: 'POST', headers: { 'X-CSRFToken': session.data.csrfToken }, body: fields,
      })
      const result = await response.json()
      if (response.ok && result.saved) {
        if (action === 'publish') rememberSuccess('پروژه منتشر شد.')
        if (action === 'withdraw') rememberSuccess('پیشنهاد شما پس گرفته شد.')
        if (destination === location.href) location.reload()
        else location.assign(destination)
        return
      }
      setFailure(result.error || 'درخواست انجام نشد.')
    } catch {
      setFailure('نتیجه درخواست مشخص نیست. صفحه را تازه کن.')
    }
    setPending('')
  }
  const props = { data, django, pending, submit, token: session.data?.csrfToken }
  return <main className={'site-width py-4 ' + (section === 'messages' ? 'sm:py-5' : 'sm:py-10')}>
    {error?.cause === 401 || (session.data && !user) ? <a href="/login/" className="account-link">برای مشاهده داشبورد وارد شو ←</a>
      : section === 'messages' && error?.cause === 404 ? <p className="feedback-error" role="alert">
        این گفت‌وگو در دسترس نیست. <a className="account-link" href="/dashboard/messages/">بازگشت به پیام‌ها</a>
      </p>
      : session.error || error ? <p role="alert" className="feedback-error">داشبورد بارگذاری نشد. <a className="account-link" href="">تلاش دوباره</a></p>
      : !data ? <div className="py-16 text-center"><ThreeDot label="در حال دریافت داشبورد"/></div>
      : <div className={section === 'messages' ? '' : 'dashboard-layout'}>
        {section !== 'messages' && <Sidebar alerts={alerts} data={data} user={user} django={django}/>}
        <div className="min-w-0">
          {failure && <p role="alert" className="feedback-error sticky top-20 z-10 mb-3">{failure}</p>}
          {section === 'clinic' ? <Clinic data={data}/> : section === 'messages' ? <Inbox {...props}/>
            : section === 'announcements' ? <Notices {...props}/> : <Workspace {...props} employer={user.role === 'EMPLOYER'}/>}
        </div>
      </div>}
  </main>
}
