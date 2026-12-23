import SuccessNotice from './SuccessNotice'
import Notifications from './Notifications'
import Footer from './Footer'
import ProjectWorkspace from './ProjectWorkspace'
import ProjectEditor from './ProjectEditor'
import Management from './Management'
import Dashboard from './Dashboard'
import PublicProfile from './PublicProfile'
import Account, { accountTitles } from './Account'
import Auth, { LogoutButton } from './Auth'
import useCatalog from './useCatalog'
import { useEffect, useRef, useState } from 'react'
import logo from '../../static/images/logo.png'
import Freelancers from './Freelancers'
import Terms from './Terms'
import Categories from './Categories'
import Home from './Home'
import Catalog from './Catalog'

const django = window.location.origin
const publicId = /^\/users\/(\d+)\/?$/.exec(location.pathname)?.[1]
const management = /^\/management\/?$/.test(location.pathname)
const dashboard = /^\/dashboard(?:\/(?:messages|notifications))?\/?$/.test(location.pathname)
const messagesPage = dashboard && (location.pathname.startsWith('/dashboard/messages') ||
  new URLSearchParams(location.search).get('section') === 'messages')
const terms = /^\/terms\/?$/.test(location.pathname)
const categories = /^\/categories\/?$/.test(location.pathname)
const directory = /^\/freelancers\/?$/.test(location.pathname)
const workspace = /^\/projects\/(\d+)\/workspace\/?$/.exec(location.pathname)
const editor = /^\/projects\/(?:new|(\d+)\/edit)\/?$/.exec(location.pathname)
const catalog = !workspace && !editor && /^\/projects(?:\/\d+)?\/?$/.test(location.pathname) ||
  location.pathname === '/' && ['q', 'category', 'pricing_type', 'page', 'project'].some(key => new URLSearchParams(location.search).has(key))

const accountPage = location.pathname.replace(/^\/|\/$/g, '')
const home = location.pathname === '/' && !catalog
const accountTitle = Object.hasOwn(accountTitles, accountPage) && accountTitles[accountPage]
const authPage = /^\/(login|signup)\/?$/.exec(location.pathname)?.[1]

function AccountMenu({ user, token, expanded, toggle, trigger }) {
  // Different loopback hostnames give each local account its own session and CSRF cookies.
  const secondAccount = new URL('/login/', location.origin)
  const local = ['127.0.0.1', 'localhost'].includes(location.hostname)
  if (local) secondAccount.hostname = location.hostname === 'localhost' ? '127.0.0.1' : 'localhost'
  const name = user.name?.trim() || user.username || 'حساب کاربری'
  const [failedAvatar, setFailedAvatar] = useState(null)
  const avatar = user.avatar && user.avatar !== failedAvatar
    ? <img src={user.avatar} alt="" className="size-10 shrink-0 rounded-full object-cover" onError={() => setFailedAvatar(user.avatar)}/>
    : <span className="grid size-10 shrink-0 place-items-center rounded-full bg-pink-50 text-lg font-bold text-brand group-hover:bg-pink-100" aria-hidden="true">
        {Array.from(name)[0]}
      </span>
  const item = 'flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-slate-50 hover:text-brand'
  return <div className="relative shrink-0">
    <button ref={trigger} type="button" aria-expanded={expanded} aria-controls="account-menu"
      aria-label={`حساب کاربری ${name}`} onClick={toggle}
      className="group flex items-center gap-2 rounded-full text-start lg:rounded-xl lg:p-1 lg:hover:bg-slate-50">
      {avatar}
      <bdi className="header-name hidden max-w-28 truncate text-sm font-bold lg:block 2xl:max-w-36">{name}</bdi>
      <svg className={'hidden text-slate-500 lg:block' + (expanded ? ' rotate-180' : '')} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="m6 9 6 6 6-6"/>
      </svg>
    </button>
    <div id="account-menu" hidden={!expanded}
      className="absolute -left-11 top-full sm:-left-12 mt-2 max-h-[calc(100dvh-7rem)] w-60 max-w-[calc(100vw-4rem)] overflow-auto rounded-2xl border border-slate-100 bg-white p-2 text-sm font-medium shadow-xl shadow-slate-900/10 lg:left-0">
      <div className="mx-3 mb-1 flex items-center gap-3 border-b border-slate-100 py-3">
        {avatar}
        <bdi className="block font-bold [overflow-wrap:anywhere]">{name}</bdi>
      </div>
      {user.isAdmin && <a className={item + ' font-bold text-brand'} href="/management/">مدیریت پلتفرم</a>}
      {user.needs_role ? <a className={item} href="/select-role/">تکمیل حساب</a> : <>
        <a className={item} aria-current={dashboard ? 'page' : undefined} href="/dashboard/">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>
          </svg>
          داشبورد
        </a>
        <a className={item} href="/profile/">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="7" r="4"/><path d="M4 21v-1a8 6 0 0 1 16 0v1"/>
          </svg>
          پروفایل من
        </a>
      </>}
      <div className="mt-1 border-t border-slate-100 pt-1 [&_button]:flex [&_button]:w-full [&_button]:items-center [&_button]:gap-3 [&_button]:rounded-xl [&_button]:px-3 [&_button:hover]:bg-pink-50">
        {local && <a className={item} href={secondAccount.href} target="_blank" rel="noopener noreferrer">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
            <circle cx="9" cy="7" r="4"/><path d="M2 21v-1a7 6 0 0 1 14 0v1M19 8v6m-3-3h6"/>
          </svg>
          حساب دوم در تب جدید
        </a>}
        <LogoutButton token={token}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M10 4H4v16h6M10 12h11m-5-5 5 5-5 5"/>
          </svg>
          خروج از حساب
        </LogoutButton>
      </div>
    </div>
  </div>
}

function Navbar({ session, alerts, onAlerts }) {
  const user = session.data?.user
  const [open, setOpen] = useState(null)
  const navigation = useRef(null)
  const account = useRef(null)
  const bell = useRef(null)
  const navOpen = open === 'navigation'
  const toggle = menu => setOpen(current => current === menu ? null : menu)

  useEffect(() => {
    if (!open) return
    const wide = matchMedia('(min-width: 1024px)')
    const close = () => setOpen(null)
    function outside(event) {
      if (!event.target.closest(`#${open}, [aria-controls="${open}"]`)) close()
    }
    wide.addEventListener('change', close)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      wide.removeEventListener('change', close)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])

  return (
    <header className="site-header sticky top-0 z-20 border-b border-slate-100 bg-white"
      onKeyDown={event => {
        if (event.key === 'Escape' && open) {
          setOpen(null)
          const trigger = navOpen ? navigation : open === 'notifications' ? bell : account
          trigger.current?.focus()
        }
      }}>
      <div className="site-width flex h-[68px] items-center gap-1 sm:gap-2 lg:h-20 lg:gap-3 xl:gap-4">
        <a href="/" aria-label="فریلنس‌مارکت" className="flex shrink-0 items-center gap-2 font-extrabold sm:text-xl">
          <img src={logo} alt="" className="size-7 object-contain sm:size-9" />
          <span className={user ? 'brand-title whitespace-nowrap' : 'guest-title whitespace-nowrap'}>فریلنس‌مارکت</span>
        </a>
        <button ref={navigation} type="button" aria-expanded={navOpen} aria-controls="navigation"
          className="order-last grid size-10 shrink-0 place-items-center rounded-full hover:bg-slate-50 lg:hidden"
          aria-label={navOpen ? 'بستن منو' : 'باز کردن منو'} onClick={() => toggle('navigation')}>
          <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d={navOpen ? 'M5 5L19 19M5 19L19 5' : 'M3 5H21M3 12H21M3 19H21'} />
          </svg>
        </button>
        <nav id="navigation" aria-label="اصلی" onClick={event => { if (event.target.closest("a")) setOpen(null) }}
          className={(navOpen ? 'flex' : 'hidden') + ' absolute inset-x-0 top-full max-h-[calc(100dvh-68px)] flex-col overflow-auto border-y bg-white px-5 py-3 text-sm font-medium shadow-lg lg:static lg:flex lg:flex-1 lg:flex-row lg:items-center lg:gap-3 xl:gap-5 lg:overflow-visible lg:border-0 lg:p-0 lg:shadow-none'}>
          <a aria-current={home ? 'page' : undefined} href="/">خانه</a>
          <a aria-current={catalog ? 'page' : undefined} href="/projects/">پروژه‌ها</a>
          <a aria-current={directory || publicId ? 'page' : undefined} href="/freelancers/">فریلنسرها</a>
          <a aria-current={categories ? 'page' : undefined} href="/categories/">دسته‌بندی‌ها</a>
          {user && <a href="/dashboard/messages/" aria-current={messagesPage ? 'page' : undefined}
            title="پیام‌ها" className="flex items-center gap-1.5 whitespace-nowrap">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
              strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
              <path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 3V6a2 2 0 0 1 1-2ZM8 9h9M8 13h5"/>
            </svg>
            <span className="lg:sr-only xl:not-sr-only">پیام‌ها</span>
            {alerts?.messages > 0 && <span className="rounded-full bg-brand px-1.5 text-xs leading-5 text-white">
              {alerts.messages > 99 ? '۹۹+' : alerts.messages.toLocaleString('fa-IR')}
            </span>}
          </a>}
          {!user && <div className="flex items-center gap-4 lg:ms-auto">
            {session.data ? <>
              <a href="/login/">ورود</a>
              <a href="/signup/">ثبت‌نام</a>
            </> : <a href="/dashboard/">حساب کاربری</a>}
          </div>}
        </nav>
        <div className="ms-auto flex shrink-0 items-center gap-1.5 sm:gap-3">
          {user?.isAdmin ? <a className="btn-primary px-3" href="/management/">مدیریت</a> :
          <a href="/projects/new/" aria-label="ثبت پروژه" title="ثبت پروژه" className="new-project btn-primary gap-1.5 px-2.5 sm:px-4">
            <svg className="hidden sm:block" width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14"/>
            </svg>
            <span>ثبت پروژه</span>
          </a>}
          {user && <>
            <Notifications alerts={alerts} trigger={bell} expanded={open === 'notifications'}
              toggle={() => toggle('notifications')} onAlerts={onAlerts}/>
            <span className="hidden h-7 w-px bg-slate-200 lg:block" aria-hidden="true"/>
            <AccountMenu user={user} token={session.data.csrfToken} expanded={open === 'account-menu'}
              toggle={() => toggle('account-menu')} trigger={account}/>
          </>}
        </div>
      </div>
    </header>
  )
}

export default function App() {
  const [alerts, setAlerts] = useState(null)
  const session = useCatalog('/api/auth/session/')
  useEffect(() => {
    document.title = 'فریلنس‌مارکت | ' + (management ? 'مدیریت پلتفرم' : accountTitle || (terms ? 'قوانین و مقررات' : categories ? 'دسته‌بندی‌ها و مهارت‌ها' : workspace ? 'فضای کاری' : authPage === 'login' ? 'ورود' : authPage === 'signup' ? 'ثبت‌نام' : editor ? (editor[1] ? 'ویرایش پروژه' : 'ثبت پروژه') : dashboard ? 'داشبورد' : publicId ? 'پروفایل عمومی' : directory ? 'فریلنسرها' : catalog ? 'پروژه‌ها' : home ? 'خانه' : 'صفحه پیدا نشد'))
  }, [])
  return (
    <>
      <link rel="icon" type="image/png" href={logo}/>
      <Navbar alerts={alerts} session={session} onAlerts={setAlerts} />
      {management ? <Management session={session}/> : accountTitle ? <Account page={accountPage} session={session} django={django} />
        : workspace ? <ProjectWorkspace id={workspace[1]} />
        : editor ? <ProjectEditor session={session} id={editor[1]} />
        : dashboard ? <Dashboard alerts={alerts} session={session} django={django} />
        : publicId ? <PublicProfile id={publicId} django={django} session={session} />
        : terms ? <Terms />
        : categories ? <Categories />
        : directory ? <Freelancers django={django} session={session} />
        : authPage ? <Auth signup={authPage === 'signup'} session={session} /> : catalog ? <Catalog /> : home ? <Home />
        : <main className="site-width py-12 text-center">
          <h1 className="mb-4 text-xl font-bold">صفحه پیدا نشد.</h1>
          <a className="account-link" href="/">بازگشت به خانه</a>
        </main>}
      <SuccessNotice/>
      <Footer logo={logo} isTerms={terms}/>
    </>
  )
}
