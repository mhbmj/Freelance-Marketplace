import { useEffect, useRef, useState } from 'react'
import logo from '../../static/images/logo.png'
import Home from './Home'
import Catalog from './Catalog'

const django = import.meta.env.VITE_DJANGO_ORIGIN || 'http://127.0.0.1:8001'
const catalog = location.pathname.startsWith('/projects') ||
  ['q', 'category', 'pricing_type', 'page', 'project'].some(key => new URLSearchParams(location.search).has(key))

function Navbar() {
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
      <div className="site-width flex h-[68px] items-center gap-2 lg:h-20 lg:gap-10">
        <a href="/" className="flex items-center gap-2 font-extrabold sm:text-xl">
          <img src={logo} alt="" className="size-7 object-contain sm:size-9" />
          فریلنس‌مارکت
        </a>
        <a href={django + '/projects/new/'} className="order-2 ms-auto rounded-xl bg-brand px-3 py-3 text-sm font-bold text-white hover:bg-pink-800 sm:px-5 lg:ms-0">
          ثبت پروژه
        </a>
        <button ref={trigger} type="button" aria-expanded={open} aria-controls="navigation"
          className="order-3 grid size-11 place-items-center rounded-xl bg-slate-50 lg:hidden"
          aria-label={open ? 'بستن منو' : 'باز کردن منو'} onClick={() => setOpen(!open)}>
          <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d={open ? 'M5 5L19 19M5 19L19 5' : 'M3 5H21M3 12H21M3 19H21'} />
          </svg>
        </button>
        <nav id="navigation" aria-label="اصلی" onClick={() => setOpen(false)}
          className={(open ? 'flex' : 'hidden') + ' absolute inset-x-0 top-full max-h-[calc(100dvh-68px)] flex-col overflow-auto border-y bg-white px-5 py-3 text-sm font-medium shadow-lg lg:static lg:flex lg:flex-1 lg:flex-row lg:items-center lg:gap-7 lg:overflow-visible lg:border-0 lg:p-0 lg:shadow-none'}>
          <a aria-current={!catalog ? 'page' : undefined} href="/">خانه</a>
          <a aria-current={catalog ? 'page' : undefined} href="/projects/">پروژه‌ها</a>
          <a href={django + '/freelancers/'}>فریلنسرها</a>
          <a href="/#categories">دسته‌بندی‌ها</a>
          <a className="flex items-center gap-2 lg:ms-auto" href={django + '/dashboard/'}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <circle cx="12" cy="7" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/>
            </svg>
            حساب کاربری
          </a>
        </nav>
      </div>
    </header>
  )
}

export default function App() {
  return (
    <>
      <Navbar />
      {catalog ? <Catalog django={django} /> : <Home django={django} />}
    </>
  )
}
