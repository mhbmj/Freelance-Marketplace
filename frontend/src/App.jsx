import ProjectWorkspace from './ProjectWorkspace'
import ProjectEditor from './ProjectEditor'
import Dashboard from './Dashboard'
import PublicProfile from './PublicProfile'
import Account, { accountTitles } from './Account'
import Auth, { postAuth } from './Auth'
import useCatalog from './useCatalog'
import { useEffect, useRef, useState } from 'react'
import logo from '../../static/images/logo.png'
import Freelancers from './Freelancers'
import Terms from './Terms'
import Categories from './Categories'
import Home from './Home'
import Catalog from './Catalog'

const django = import.meta.env.VITE_DJANGO_ORIGIN || 'http://127.0.0.1:8001'
const publicId = /^\/users\/(\d+)\/?$/.exec(location.pathname)?.[1]
const dashboard = /^\/dashboard(?:\/(?:messages|notifications))?\/?$/.test(location.pathname)
const terms = /^\/terms\/?$/.test(location.pathname)
const categories = /^\/categories\/?$/.test(location.pathname)
const directory = /^\/freelancers\/?$/.test(location.pathname)
const workspace = /^\/projects\/(\d+)\/workspace\/?$/.exec(location.pathname)
const editor = /^\/projects\/(?:new|(\d+)\/edit)\/?$/.exec(location.pathname)
const catalog = !workspace && !editor && location.pathname.startsWith('/projects') ||
  location.pathname === '/' && ['q', 'category', 'pricing_type', 'page', 'project'].some(key => new URLSearchParams(location.search).has(key))

const accountPage = location.pathname.replace(/^\/|\/$/g, '')
const accountTitle = Object.hasOwn(accountTitles, accountPage) && accountTitles[accountPage]
const authPage = /^\/(login|signup)\/?$/.exec(location.pathname)?.[1]

function ProposalAlerts() {
  const [count, setCount] = useState(0)
  useEffect(() => {
    let request
    async function refresh() {
      if (document.hidden) return
      request?.abort()
      request = new AbortController()
      try {
        const response = await fetch('/api/dashboard/proposal-alerts/', { signal: request.signal })
        if (response.ok) setCount((await response.json()).count)
        else if (response.status === 401) setCount(0)
      } catch {
        // Keep the last known count until the next refresh.
      }
    }
    refresh()
    const timer = setInterval(refresh, 30000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('proposal-reviewed', refresh)
    return () => {
      request?.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('proposal-reviewed', refresh)
    }
  }, [])

  const label = count ? count.toLocaleString('fa-IR') + ' پیشنهاد در انتظار بررسی' : 'اطلاعیه‌ها'
  return <a className="relative order-1 ms-auto grid size-10 shrink-0 place-items-center rounded-xl bg-pink-50 text-brand hover:bg-pink-100 lg:ms-0"
    href="/dashboard/?section=announcements" aria-label={label} title={label}>
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 9a6 6 0 0 0-12 0c0 5-2 6-3 8h18c-1-2-3-3-3-8ZM10 21a3 3 0 0 0 4 0"/>
    </svg>
    <span className="sr-only" aria-live="polite">{label}</span>
    {count > 0 && <span className="absolute -end-1.5 -top-1.5 min-w-5 rounded-full bg-brand px-1 text-center text-xs font-bold leading-5 text-white ring-2 ring-white">
      {count > 99 ? '۹۹+' : count.toLocaleString('fa-IR')}
    </span>}
  </a>
}

function Navbar({ session }) {
  const [logoutError, setLogoutError] = useState(false)
  const user = session.data?.user
  async function signOut() {
    try {
      await postAuth('logout', session.data.csrfToken)
      location.replace('/')
    } catch {
      setLogoutError(true)
    }
  }

  const [open, setOpen] = useState(false)
  const trigger = useRef(null)
  const header = useRef(null)

  useEffect(() => {
    if (!open) return
    const wide = matchMedia('(min-width: 1024px)')
    const close = () => setOpen(false)
    function outside(event) {
      if (!header.current?.contains(event.target)) close()
    }
    wide.addEventListener('change', close)
    document.addEventListener('pointerdown', outside)
    return () => {
      wide.removeEventListener('change', close)
      document.removeEventListener('pointerdown', outside)
    }
  }, [open])

  return (
    <header ref={header} className="sticky top-0 z-20 border-b border-slate-100 bg-white"
      onKeyDown={event => {
        if (event.key === 'Escape' && open) {
          setOpen(false)
          trigger.current.focus()
        }
      }}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}>
      <div className="site-width flex h-[68px] items-center gap-2 lg:h-20 lg:gap-4 xl:gap-8">
        <a href="/" className="flex items-center gap-2 font-extrabold sm:text-xl">
          <img src={logo} alt="" className="size-7 object-contain sm:size-9" />
          <span className="whitespace-nowrap max-[380px]:sr-only">فریلنس‌مارکت</span>
        </a>
        {user && <ProposalAlerts/>}
        <a href="/projects/new/" className={'order-2 shrink-0 rounded-xl bg-brand px-3 py-3 text-sm font-bold text-white hover:bg-pink-800 sm:px-5 lg:ms-0' + (user ? '' : ' ms-auto')}>
          ثبت پروژه
        </a>
        <button ref={trigger} type="button" aria-expanded={open} aria-controls="navigation"
          className="order-3 grid size-11 place-items-center rounded-xl bg-slate-50 lg:hidden"
          aria-label={open ? 'بستن منو' : 'باز کردن منو'} onClick={() => setOpen(!open)}>
          <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d={open ? 'M5 5L19 19M5 19L19 5' : 'M3 5H21M3 12H21M3 19H21'} />
          </svg>
        </button>
        <nav id="navigation" aria-label="اصلی" onClick={event => { if (event.target.closest("a")) setOpen(false) }}
          className={(open ? 'flex' : 'hidden') + ' absolute inset-x-0 top-full max-h-[calc(100dvh-68px)] flex-col overflow-auto border-y bg-white px-5 py-3 text-sm font-medium shadow-lg lg:static lg:flex lg:flex-1 lg:flex-row lg:items-center lg:gap-4 xl:gap-7 lg:overflow-visible lg:border-0 lg:p-0 lg:shadow-none'}>
          <a aria-current={!terms && !categories && !workspace && !editor && !dashboard && !publicId && !directory && !catalog && !authPage && !accountTitle ? 'page' : undefined} href="/">خانه</a>
          <a aria-current={catalog ? 'page' : undefined} href="/projects/">پروژه‌ها</a>
          <a aria-current={directory || publicId ? 'page' : undefined} href="/freelancers/">فریلنسرها</a>
          <a aria-current={categories ? 'page' : undefined} href="/categories/">دسته‌بندی‌ها</a>
          <div className="flex flex-wrap items-center gap-4 lg:ms-auto">
            {user ? <>
              <a className="max-w-36 truncate" href={user.needs_role ? '/select-role/' : '/profile/'}>
                {user.needs_role ? 'تکمیل حساب' : user.name || 'داشبورد'}
              </a>
              {!user.needs_role && <a aria-current={dashboard ? 'page' : undefined} href="/dashboard/">داشبورد</a>}
              <button className="py-3 text-brand" onClick={signOut}>خروج</button>
              {logoutError && <span role="alert">خروج ناموفق بود. صفحه را تازه کن.</span>}
            </> : session.data ? <>
              <a href="/login/">ورود</a>
              <a href="/signup/">ثبت‌نام</a>
            </> : <a href="/dashboard/">حساب کاربری</a>}
          </div>
        </nav>
      </div>
    </header>
  )
}

export default function App() {
  const session = useCatalog('/api/auth/session/')
  useEffect(() => {
    document.title = 'فریلنس‌مارکت | ' + (accountTitle || (terms ? 'قوانین و مقررات' : categories ? 'دسته‌بندی‌ها و مهارت‌ها' : workspace ? 'فضای کاری' : authPage === 'login' ? 'ورود' : authPage === 'signup' ? 'ثبت‌نام' : editor ? (editor[1] ? 'ویرایش پروژه' : 'ثبت پروژه') : dashboard ? 'داشبورد' : publicId ? 'پروفایل عمومی' : directory ? 'فریلنسرها' : catalog ? 'پروژه‌ها' : 'خانه'))
  }, [])
  return (
    <>
      <Navbar session={session} />
      {accountTitle ? <Account page={accountPage} session={session} django={django} />
        : workspace ? <ProjectWorkspace id={workspace[1]} django={django} />
        : editor ? <ProjectEditor session={session} id={editor[1]} />
        : dashboard ? <Dashboard session={session} django={django} />
        : publicId ? <PublicProfile id={publicId} django={django} />
        : terms ? <Terms />
        : categories ? <Categories />
        : directory ? <Freelancers django={django} session={session} profileBase="/users/" />
        : authPage ? <Auth signup={authPage === 'signup'} session={session} /> : catalog ? <Catalog /> : <Home />}
      <footer className="site-width flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 py-5 text-sm text-slate-600">
        <a href="/" className="font-bold hover:text-brand">فریلنس‌مارکت</a>
        <a href="/terms/" aria-current={terms ? 'page' : undefined} className="py-2 hover:text-brand">قوانین و مقررات</a>
      </footer>
    </>
  )
}
