import { useEffect, useState } from 'react'

const upcomingPages = ['حریم شخصی', 'راهنما', 'وبلاگ', 'درباره ما']
const socials = [
  ['تلگرام',
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>],
  ['اینستاگرام',
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg>],
  ['ایکس (توییتر)',
    <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"></path></svg>],
  ['لینکدین',
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"></path><rect x="2" y="9" width="4" height="12"></rect><circle cx="4" cy="4" r="2"></circle></svg>],
  ['یوتیوب',
    <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33z"></path><polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02"></polygon></svg>],
]

export default function Footer({ logo, isTerms }) {
  const [notice, setNotice] = useState(null)
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 2500)
    return () => clearTimeout(timer)
  }, [notice])

  return <footer className="mt-8 w-full border-t border-slate-100 bg-white">
    <div className="site-width pb-4 pt-7 sm:pt-8">
      <div className="flex flex-col items-center justify-between gap-5 pb-6 md:flex-row">
        <div>
          <div className="flex items-center justify-center gap-2.5 text-lg font-extrabold md:justify-start">
            <img src={logo} alt="" className="size-9 object-contain"/>
            فریلنس‌مارکت
          </div>
          <div className="mt-3 flex flex-wrap justify-center gap-x-5 text-sm font-semibold text-slate-600 md:justify-start">
            <a href="/terms/" aria-current={isTerms ? 'page' : undefined}
              className="py-2.5 transition-colors hover:text-brand aria-[current=page]:text-brand">قوانین و مقررات</a>
            {upcomingPages.map(label => <button key={label} type="button" onClick={() => setNotice({ label })}
              className="py-2.5 transition-colors hover:text-brand">{label}</button>)}
          </div>
        </div>
        <div className="relative flex shrink-0 items-center gap-2 rounded-xl border border-slate-200 px-5 py-3 text-xs font-semibold text-slate-600 md:flex-col md:pb-4 md:pt-6">
          <span className="absolute -top-2 right-1/2 translate-x-1/2 whitespace-nowrap bg-white px-2">مورد تأیید</span>
          <span className="grid size-10 place-items-center rounded-full bg-teal-50 text-teal-700 md:size-11">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4"/>
            </svg>
          </span>
          ضمانت پرداخت امن
        </div>
      </div>
      <div className="flex flex-col-reverse items-center justify-between gap-2 border-t border-dashed border-slate-200 pt-4 text-center text-xs text-slate-600 sm:flex-row sm:text-sm">
        <p>© تمام حقوق برای سامانه فریلنسری محفوظ است</p>
        <div className="flex gap-1">
          {socials.map(([label, icon]) => <button key={label} type="button" aria-label={label} title={label}
            onClick={() => setNotice({ label })} className="grid size-10 place-items-center rounded-lg transition-colors hover:bg-pink-50 hover:text-brand">
            {icon}
          </button>)}
        </div>
      </div>
    </div>
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-6 z-50 flex justify-center">
      {notice && <span className="rounded-xl bg-slate-900 px-5 py-3 text-sm text-white shadow-lg">
        «{notice.label}» به‌زودی در دسترس قرار می‌گیرد.
      </span>}
    </div>
  </footer>
}
