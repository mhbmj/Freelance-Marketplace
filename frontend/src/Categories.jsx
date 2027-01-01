import ThreeDot from './ThreeDot'
import useCatalog from './useCatalog'
import useLiveSearch from './useLiveSearch'
import { filterGroups } from './skillSearch'

const fa = n => n.toLocaleString('fa-IR')

const icons = {
  '✒️': 'M14 5l5 5M3 21l3-10 10-9 6 6-9 10-10 3Zm0 0 6-6M12 13a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
  '💻': 'M4 17V5h16v12M2 17h20l-2 3H4l-2-3Zm8-9-3 3 3 3m4-6 3 3-3 3',
  '🎯': 'M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 6-6m0 0V3l3-2v3h2l-2 2h-3Z',
  '📄': 'M5 2h9l5 5v15H5V2Zm9 0v6h5M9 12h6m-6 4h6',
  '💼': 'M3 7h18v13H3V7Zm6 0V4h6v3M3 11l9 3 9-3m-9 2v3',
  '🏛️': 'M2 9l10-6 10 6H2Zm3 3v6m5-6v6m4-6v6m5-6v6M2 21h20',
}

function SkillGroup({ group }) {
  return <section className="min-w-0">
    <header className="flex items-center gap-3 border-b border-slate-200 py-4">
      <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="black" strokeWidth="1.7"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
        <path d={icons[group.icon] || icons['📄']}/>
      </svg>
      <h2 className="font-extrabold leading-7">{group.name}</h2>
    </header>
    <ul className="divide-y divide-slate-100 py-1">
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
    {error ? <p className="feedback-error mt-10" role="alert">دریافت دسته‌بندی‌ها ممکن نشد. <a className="account-link" href="">تلاش دوباره</a></p>
      : !data ? <div className="mt-10"><ThreeDot label="در حال دریافت مهارت‌ها"/></div>
      : <>
        <div className="mb-4 mt-8 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
          <p role="status">{count ? fa(count) + ' مهارت در ' + fa(groups.length) + ' دسته' : 'دسته‌بندی یا مهارتی با این عبارت پیدا نشد.'}</p>
          {query && <button className="account-link" onClick={() => update('q', '')}>پاک کردن جست‌وجو</button>}
        </div>
        <div className="grid grid-cols-1 items-start gap-y-6 md:grid-cols-2 md:gap-x-10 lg:grid-cols-3">
          {groups.map(group => <SkillGroup key={group.name} group={group}/>)}
        </div>
      </>}
  </main>
}
