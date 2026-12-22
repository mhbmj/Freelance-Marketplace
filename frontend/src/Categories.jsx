import ThreeDot from './ThreeDot'
import useCatalog from './useCatalog'
import useLiveSearch from './useLiveSearch'
import { filterGroups } from './skillSearch'

const fa = n => n.toLocaleString('fa-IR')

function SkillGroup({ group }) {
  return <section className="min-w-0 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
    <header className="flex items-center gap-3 border-b border-pink-100 bg-pink-50/60 p-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white text-xl shadow-sm" aria-hidden="true">{group.icon}</span>
      <h2 className="font-extrabold leading-7">{group.name}</h2>
      <span className="ms-auto shrink-0 text-xs text-slate-600">{fa(group.skills.length)} مهارت</span>
    </header>
    <ul className="divide-y divide-slate-100 px-5 py-2">
      {group.skills.map(skill => <li key={skill}>
        <a className="group flex items-center justify-between gap-3 rounded-lg py-3 text-sm leading-6 text-slate-700 hover:text-brand"
          href={'/projects/?q=' + encodeURIComponent(skill)}>
          <bdi>{skill}</bdi>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            className="shrink-0 text-slate-400 group-hover:text-brand" aria-hidden="true">
            <path d="m15 6-6 6 6 6" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </a>
      </li>)}
    </ul>
  </section>
}

export default function Categories() {
  const { data, error } = useCatalog('/api/categories/skills/')
  const [filters, update] = useLiveSearch()
  const query = filters.get('q') || ''
  const groups = filterGroups(data?.groups || [], query)
  const count = groups.reduce((sum, group) => sum + group.skills.length, 0)
  return <main className="site-width py-8 sm:py-12">
    <header className="mx-auto max-w-2xl text-center">
      <h1 className="text-2xl font-extrabold sm:text-3xl">دسته‌بندی‌ها و مهارت‌ها</h1>
      <p className="mt-3 text-sm leading-7 text-slate-600">برای دیدن پروژه‌های مرتبط، یک مهارت انتخاب کن.</p>
      <div role="search" className="mt-5 flex items-center gap-3 rounded-2xl border border-pink-200 bg-white px-4 shadow-sm focus-within:border-brand focus-within:ring-4 focus-within:ring-pink-100">
        <svg width="22" height="22" className="shrink-0 text-brand" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
        </svg>
        <input type="search" name="q" value={query} onChange={event => update('q', event.target.value)}
          aria-label="جست‌وجوی دسته‌بندی یا مهارت" placeholder="جست‌وجوی دسته‌بندی یا مهارت"
          className="min-w-0 flex-1 py-4 text-sm focus-visible:outline-none sm:text-base"/>
      </div>
    </header>
    {error ? <p className="mt-10 text-center" role="alert">دریافت دسته‌بندی‌ها ممکن نشد. <a className="account-link" href="">تلاش دوباره</a></p>
      : !data ? <div className="mt-10"><ThreeDot label="در حال دریافت مهارت‌ها"/></div>
      : <>
        <div className="mb-4 mt-8 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
          <p role="status">{count ? fa(count) + ' مهارت در ' + fa(groups.length) + ' دسته' : 'دسته‌بندی یا مهارتی با این عبارت پیدا نشد.'}</p>
          {query && <button className="account-link" onClick={() => update('q', '')}>پاک کردن جست‌وجو</button>}
        </div>
        <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2 lg:grid-cols-3">
          {groups.map(group => <SkillGroup key={group.name} group={group}/>)}
        </div>
      </>}
  </main>
}
