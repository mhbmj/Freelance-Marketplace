import ThreeDot from './ThreeDot'
import useCatalog from './useCatalog'
import illustration from './workspace.svg'

const money = new Intl.NumberFormat('fa-IR')

export default function Home() {
  const categories = useCatalog('/api/categories/')
  const projects = useCatalog('/api/projects/')
  return (
    <main>
      <section className="hero">
        <div className="site-width grid grid-cols-1 items-center gap-6 py-7 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:py-12 lg:gap-12">
          <div className="min-w-0">
            <h1 className="text-[clamp(1.85rem,3.35vw,3rem)] font-extrabold leading-[1.55]">
              پروژه بعدی‌ات رو<br/>همین‌جا پیدا کن
            </h1>
            <p className="mt-3 leading-8 text-slate-600">مهارتت رو جست‌وجو کن، بودجه‌ها رو مقایسه کن و پیشنهاد بده.</p>
            <form role="search" method="get" action="/projects/" className="mt-7 flex items-center gap-2 rounded-2xl border border-pink-100 bg-white p-2 shadow-lg shadow-pink-900/5 focus-within:border-brand">
              <svg width="22" height="22" className="ms-2 shrink-0 text-slate-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
              </svg>
              <input aria-label="جست‌وجوی پروژه" name="q" maxLength={200} type="search" placeholder="عنوان یا مهارت" className="min-w-0 flex-1 p-1 text-sm sm:text-base"/>
              <button className="shrink-0 rounded-xl bg-brand px-3 py-3 text-sm font-bold text-white hover:bg-pink-800 sm:px-7">جست‌وجو</button>
            </form>
            <div id="categories" className="mt-5 flex scroll-mt-24 flex-wrap items-center gap-2 text-sm">
              <span className="me-1 text-slate-600">دسته‌بندی‌ها</span>
              {!categories.data && !categories.error && <ThreeDot label="در حال دریافت دسته‌بندی‌ها"/>}
              {categories.data?.map(item => <a key={item.id} className="max-w-full rounded-full border border-pink-200 bg-white/80 px-3 py-2 hover:border-brand hover:text-brand"
                href={'/projects/?category=' + item.id}>{item.name}</a>)}
              <a className="account-link" href="/categories/">همه دسته‌بندی‌ها و مهارت‌ها ←</a>
            </div>
          </div>
          <img src={illustration} width="500" height="376" alt="" className="mx-auto hidden w-full max-w-[500px] md:block" />
        </div>
      </section>
      <section className="site-width py-9 md:py-12">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold md:text-2xl">تازه‌ترین پروژه‌ها</h2>
          <a href="/projects/" className="py-2 text-sm font-bold text-brand hover:underline">مشاهده همه ←</a>
        </div>
        {projects.error ? <p role="alert">پروژه‌ها بارگذاری نشدن. <a className="text-brand underline" href="/">تلاش دوباره</a></p>
          : !projects.data ? <div><ThreeDot label="در حال دریافت پروژه‌ها…"/></div>
          : !projects.data.count ? <p>هنوز پروژه‌ای ثبت نشده.</p>
          : <ul className="grid gap-4 md:grid-cols-3">
            {projects.data.results.slice(0, 3).map(project => (
              <li key={project.id} className="min-w-0">
                <a className="flex h-full flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 hover:border-pink-300 hover:shadow-md [overflow-wrap:anywhere]"
                  href={'/projects/?project=' + project.id}>
                  <span className="text-sm text-slate-600">{project.categories[0]?.name || project.skills[0]?.name || 'سایر پروژه‌ها'}</span>
                  <h3 className="text-lg font-bold">{project.title}</h3>
                  <p className="line-clamp-2 text-sm leading-7 text-slate-600">{project.description}</p>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-sm">
                    <strong>{money.format(project.budget)} تومان {project.pricing_type === 'HOURLY' && 'در ساعت'}</strong>
                    <span className="font-bold text-brand">جزئیات ←</span>
                  </div>
                </a>
              </li>
            ))}
          </ul>}
      </section>
    </main>
  )
}
