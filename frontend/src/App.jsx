import { useRef, useState } from 'react'
import logo from '../../static/images/logo.png'

const django = import.meta.env.VITE_DJANGO_ORIGIN ?? 'http://127.0.0.1:8001'

function Navbar() {
  const [open, setOpen] = useState(false)
  const trigger = useRef(null)

  function closeOnEscape(event) {
    if (event.key === 'Escape' && open) {
      setOpen(false)
      trigger.current.focus()
    }
  }

  return (
    <header className="relative mx-auto flex max-w-6xl items-center gap-3 border-b border-pink-100 px-4 py-4 sm:px-8"
      onKeyDown={closeOnEscape}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}>
      <a href="/" className="flex items-center gap-2 font-extrabold sm:text-lg">
        <img src={logo} alt="" className="size-8 object-contain" />
        فریلنس‌مارکت
      </a>
      <button ref={trigger} type="button" aria-expanded={open} aria-controls="navigation"
        className="ms-auto flex size-11 items-center justify-center rounded-xl border border-pink-200 md:hidden"
        aria-label={open ? 'بستن منو' : 'باز کردن منو'} onClick={() => setOpen(!open)}>
        <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d={open ? 'M5 5L19 19M5 19L19 5' : 'M3 5H21M3 12H21M3 19H21'} />
        </svg>
      </button>
      <nav id="navigation" aria-label="اصلی"
        className={`${open ? 'flex' : 'hidden'} absolute inset-x-4 top-full z-10 flex-col rounded-xl bg-white p-3 font-medium shadow-lg md:static md:ms-6 md:flex md:flex-1 md:flex-row md:items-center md:gap-4 md:bg-transparent md:p-0 md:shadow-none`}>
        <a className="px-3 py-3 hover:text-brand" href={django + '/projects/'}>پروژه‌ها</a>
        <a className="px-3 py-3 hover:text-brand" href={django + '/freelancers/'}>فریلنسرها</a>
        <a className="px-3 py-3 hover:text-brand" href={django + '/categories/'}>دسته‌بندی‌ها</a>
        <a className="rounded-xl border border-pink-200 px-4 py-3 text-center font-bold text-brand hover:bg-pink-50 md:ms-auto"
          href={django + '/projects/new/'}>ثبت پروژه</a>
      </nav>
    </header>
  )
}

export default function App() {
  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-3xl px-5 py-20 text-center sm:py-32">
        <h1 className="text-balance text-3xl font-extrabold leading-relaxed sm:text-5xl sm:leading-relaxed">
          پروژه‌ای متناسب با مهارتت پیدا کن
        </h1>
        <form role="search" action={django + '/projects/'} method="get"
          className="mt-8 flex items-center gap-2 rounded-2xl border border-pink-200 bg-white p-2 shadow-lg shadow-pink-100/60 focus-within:border-brand">
          <label htmlFor="query" className="sr-only">عنوان پروژه یا مهارت</label>
          <input id="query" type="search" name="q" placeholder="عنوان پروژه یا مهارت"
            className="min-w-0 flex-1 rounded-lg px-2 py-3 sm:px-4" />
          <button className="rounded-xl bg-brand px-5 py-3 font-bold text-white hover:bg-pink-800 sm:px-8">جست‌وجو</button>
        </form>
        <a href={django + '/projects/'} className="mt-5 inline-block py-2 font-medium text-brand hover:underline">
          مشاهده همه پروژه‌ها ←
        </a>
      </main>
    </>
  )
}
