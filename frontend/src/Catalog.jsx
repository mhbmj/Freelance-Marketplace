import useLiveSearch from './useLiveSearch'
import ProjectProposals from './ProjectProposals'
import ThreeDot from './ThreeDot'
import useCatalog from './useCatalog'
import { catalogRoute, linkTo } from './catalogApi.js'

const number = new Intl.NumberFormat('fa-IR')
const date = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeZone: 'Asia/Tehran' })
const field = 'min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm'

function Filters({ filters, update }) {
  const { data, error } = useCatalog('/api/categories/')
  const selected = filters.get('category') || ''
  return (
    <form role="search" onSubmit={event => event.preventDefault()} onChange={event => update(event.target.name, event.target.value)} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_12rem_11rem]">
      <input type="search" name="q" maxLength={200} defaultValue={filters.get('q') || ''}
        className={field + " sm:col-span-2 lg:col-span-1"} aria-label="جست‌وجوی پروژه" placeholder="عنوان، مهارت یا نام کارفرما" />
      <select id="category" name="category" aria-label="دسته‌بندی" className={field}
        key={data ? 'ready' : 'loading'} defaultValue={selected}>
        <option value="">همه دسته‌بندی‌ها</option>
        {selected && !data?.some(c => String(c.id) === selected) &&
          <option value={selected}>دسته انتخاب‌شده</option>}
        {data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <select name="pricing_type" className={field} aria-label="نوع پرداخت" defaultValue={filters.get('pricing_type') || ''}>
        <option value="">همه روش‌های پرداخت</option>
        <option value="FIXED_PRICE">قیمت ثابت</option>
        <option value="HOURLY">ساعتی</option>
      </select>
      {!data && !error && <ThreeDot label="در حال دریافت دسته‌بندی‌ها"/>}
      {error && <p className="col-span-full text-brand" role="alert">دریافت دسته‌بندی‌ها ممکن نشد. <a className="underline" href="">تلاش دوباره</a></p>}
    </form>
  )
}

function Project({ project, detail, filters }) {
  const Heading = detail ? 'h1' : 'h2'
  return (
    <article className="flex min-w-0 flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 [overflow-wrap:anywhere] sm:p-7">
      <div className="flex flex-wrap justify-between gap-2 text-sm text-slate-600">
        <span>{project.categories.map(c => c.name).join('، ')}</span>
        <span>انتشار {date.format(new Date(project.created_at))}</span>
      </div>
      <Heading className="text-xl font-extrabold">{project.title}</Heading>
      {detail && <p>کارفرما · {project.employer}</p>}
      <p className={'whitespace-pre-line leading-8 text-slate-700 ' + (detail ? '' : 'line-clamp-2')}>{project.description}</p>
      <ul className="flex flex-wrap gap-2 text-sm">
        {project.skills.map(skill => <li key={skill.id} className="rounded-lg bg-slate-100 px-3 py-1">{skill.name}</li>)}
      </ul>
      {project.deadline && <p className="text-sm text-slate-600">
        مهلت پروژه · {date.format(new Date(project.deadline))}
        {Date.parse(project.deadline) <= Date.now() && <strong className="text-brand"> (گذشته)</strong>}
      </p>}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <strong>{number.format(project.budget)} تومان {project.pricing_type === 'HOURLY' ? 'در ساعت' : 'ثابت'}</strong>
        {detail
          ? <span className="rounded-lg bg-teal-50 px-3 py-1 text-sm font-bold text-teal-800">باز برای پیشنهاد</span>
          : <a className="py-2 font-bold text-brand hover:underline" href={linkTo(filters, { project: project.id })}
              aria-label={'جزئیات ' + project.title}>جزئیات پروژه ←</a>}
      </div>
    </article>
  )
}

export default function Catalog({ django }) {
  const [params, update] = useLiveSearch()
  const { filters, detail, url } = catalogRoute(params, location.pathname)
  const { data, error } = useCatalog(url)
  const page = Number(filters.get('page') || 1)
  const missing = !url || (error?.cause === 404 && (detail || filters.has('page')))
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
      {detail ? <a className="mb-6 inline-block font-bold text-brand" href={'/projects/' + (filters.size ? linkTo(filters) : '')}>→ بازگشت به نتایج</a> : <>
        <h1 className="mb-6 text-3xl font-extrabold">جست‌وجوی پروژه‌ها</h1>
        <Filters filters={filters} update={update} />
      </>}
      {missing || error ? (
        <div role="alert" className="my-10 space-y-4">
          <p>{missing ? 'پروژه یا صفحه پیدا نشد.' : error.cause === 400 ? 'فیلترهای جست‌وجو معتبر نیستند.' : 'دریافت اطلاعات پروژه‌ها ممکن نشد.'}</p>
          <a href="/projects/" className="text-brand">همه پروژه‌ها</a>
          {!missing && <button className="ms-5 underline" onClick={() => window.location.reload()}>تلاش دوباره</button>}
        </div>
      ) : !data ? <div className="my-8"><ThreeDot label="در حال دریافت اطلاعات…"/></div>
        : detail ? <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_23rem]">
          <Project project={data} detail />
          <ProjectProposals key={data.id} project={data} django={django} />
        </div> : <>
          <div className="my-6 flex justify-between text-sm">
            <p role="status">{data.count ? number.format(data.count) + ' پروژه' : 'پروژه‌ای پیدا نشد. عبارت جست‌وجو را تغییر بده.'}</p>
            {filters.size > 0 && <a className="shrink-0 text-brand" href="/projects/">پاک کردن فیلترها</a>}
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            {data.results.map(project => <Project key={project.id} project={project} filters={filters} />)}
          </div>
          {(data.previous || data.next) && <nav aria-label="صفحه‌بندی" className="mt-8 flex justify-center gap-6 text-brand">
            {data.previous && <a href={linkTo(filters, { page: page - 1 })}>قبلی</a>}
            <span>صفحه {number.format(page)}</span>
            {data.next && <a href={linkTo(filters, { page: page + 1 })}>بعدی</a>}
          </nav>}
        </>}
    </main>
  )
}
