import ThreeDot from './ThreeDot'
import useLiveSearch from './useLiveSearch'
import { linkTo } from './catalogApi'

const fa = n => Number(n).toLocaleString('fa-IR')
const date = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeZone: 'Asia/Tehran' })
const tabs = { my_projects: 'پروژه‌های من', in_progress: 'در حال انجام', proposals: 'پیشنهادهای من', products: 'محصولات' }
const projectFilters = { all: 'همه', open: 'باز', draft: 'پیش‌نویس', in_progress: 'در حال انجام', completed: 'تکمیل‌شده' }
const proposalFilters = { active: 'فعال', inactive: 'غیرفعال', all: 'همه' }
const button = 'rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white hover:bg-pink-800 disabled:opacity-60'

function Entry({ item, kind, django, submit, pending }) {
  const bid = kind === 'proposals'
  const own = kind === 'my_projects'
  const path = '/projects/' + (bid ? item.projectId : item.id) + '/'
  const legacyUrl = django + path
  const url = !bid && item.status === 'OPEN' ? '/projects/?project=' + item.id : legacyUrl
  const action = bid ? 'withdraw' : 'publish'
  const label = bid ? 'پس گرفتن پیشنهاد' : 'انتشار پروژه'
  function confirmAction() {
    if (window.confirm(label + ' برای «' + item.title + '» را تأیید می‌کنی؟')) {
      submit(action, item.id, undefined, bid ? '/dashboard/?tab=proposals&subtab=inactive' : '/dashboard/?tab=my_projects&subtab=open')
    }
  }
  return <article className="space-y-3 py-5 first:pt-0 last:pb-0">
    <div className="flex flex-wrap items-center gap-2">
      <h3 className="font-extrabold hover:text-brand"><a href={url}>{item.title}</a></h3>
      <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs">{item.label}</span>
      <strong className="ms-auto text-sm text-teal-800">{fa(bid ? item.amount : item.budget)} تومان{item.hourly && ' در ساعت'}</strong>
    </div>
    <p className="whitespace-pre-line text-sm leading-7 text-slate-600">{bid ? item.letter : item.description}</p>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-600">
      {own && <span>{fa(item.bids)} پیشنهاد</span>}
      {!own && !bid && <a className="hover:text-brand" href={'/users/' + item.employerId + '/'}>کارفرما · {item.employer}</a>}
      {item.created && <span>ثبت · {date.format(new Date(item.created))}</span>}
      {item.deadline && <span>مهلت · {date.format(new Date(item.deadline))}</span>}
      {bid && item.duration != null && <span>مدت تخمینی · {fa(item.duration)} روز</span>}
    </div>
    <div className="flex flex-wrap items-center gap-4">
      {(item.workspace || (bid && item.status === 'ACCEPTED')) && <a className={button} href={path + 'workspace/'}>ورود به فضای کاری</a>}
      {((own && item.status === 'DRAFT') || (bid && item.status === 'PENDING')) &&
        <button disabled={!!pending} className={button} onClick={confirmAction}>
          {pending === action + item.id ? <ThreeDot inverse/> : label}
        </button>}
      {own && ['OPEN', 'DRAFT'].includes(item.status) && <a className="text-sm font-bold" href={'/projects/' + item.id + '/edit/'}>ویرایش</a>}
      <a className="account-link" href={url}>{kind === 'explore' ? 'مشاهده و ثبت پیشنهاد' : own && item.status === 'OPEN' ? 'بررسی پیشنهادها' : 'جزئیات پروژه'}</a>
    </div>
  </article>
}

export default function Workspace(props) {
  const { data } = props
  const [params, update] = useLiveSearch()
  const tab = Object.hasOwn(tabs, params.get('tab')) ? params.get('tab') : 'my_projects'
  const filters = tab === 'proposals' ? proposalFilters : tab === 'my_projects' ? projectFilters : {}
  const sub = Object.hasOwn(filters, params.get('subtab')) ? params.get('subtab') : Object.keys(filters)[0]
  const query = params.get('q') || ''
  const entries = (data[tab] || []).filter(item => {
    if (!item.title.toLowerCase().includes(query.trim().toLowerCase())) return false
    if (!sub || sub === 'all') return true
    if (tab === 'proposals') return ['PENDING', 'ACCEPTED'].includes(item.status) === (sub === 'active')
    return sub === 'in_progress' ? item.active : item.status.toLowerCase() === sub
  })
  return <div className="space-y-6">
    <div className="flex items-center justify-between">
      <h1 className="text-2xl font-extrabold">اتاق کار</h1>
      <a className="account-link" href="/projects/">پیدا کردن پروژه ←</a>
    </div>
    <section className="overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
      <nav aria-label="اتاق کار" className="flex flex-wrap gap-x-5 border-b px-5 text-sm sm:gap-x-7">
        {Object.entries(tabs).map(([key, title]) => <a key={key} href={'/dashboard/?tab=' + key}
          aria-current={tab === key ? 'page' : undefined}
          className={'flex items-center gap-2 border-b-2 py-4 ' + (tab === key ? 'border-brand font-bold text-brand' : 'border-transparent text-slate-600 hover:text-brand')}>
          {title}{data[key] && <span className="rounded-lg bg-pink-50 px-1.5 text-xs text-brand">{fa(data[key].length)}</span>}
        </a>)}
      </nav>
      {tab === 'products' ? <p className="p-8 text-center text-slate-600">مدیریت محصولات هنوز در دسترس نیست.</p> :
        <div className="p-5 sm:p-6">
          <input type="search" value={query} onChange={event => update('q', event.target.value)}
            aria-label="جستجو در عنوان پروژه" placeholder="جستجو در عنوان پروژه…" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm"/>
          <div className="my-4 flex flex-wrap gap-2">
            {Object.entries(filters).map(([key, label]) => <a key={key} href={linkTo(params, {tab, subtab:key})}
              aria-current={key === sub ? 'page' : undefined}
              className={'rounded-lg px-3 py-2 text-sm ' + (key === sub ? 'bg-pink-50 font-bold text-brand' : 'text-slate-600 hover:bg-slate-50')}>{label}</a>)}
          </div>
          <div className="divide-y">
            {entries.map(item => <Entry key={item.id} kind={tab} item={item} {...props}/>)}
          </div>
          {!entries.length && <div className="space-y-4 py-7 text-center text-sm text-slate-600">
            <p role="status">{query ? 'پروژه‌ای با این عنوان پیدا نشد.' : tab === 'proposals' ? 'در این بخش پیشنهادی نداری.' : 'در این بخش پروژه‌ای نداری.'}</p>
            {query ? <button className="account-link" onClick={() => update('q', '')}>حذف جستجو</button>
              : tab === 'my_projects' ? <a className={'inline-block ' + button} href="/projects/new/">ثبت پروژه جدید</a>
                : <a className="account-link" href="/projects/">مشاهده پروژه‌های باز</a>}
          </div>}
        </div>}
    </section>
    {data.explore.length > 0 && <section className="account-panel">
      <div className="mb-5 flex items-center justify-between"><h2 className="text-lg font-bold">تازه‌ترین پروژه‌ها</h2><a href="/projects/" className="account-link">مشاهده همه ←</a></div>
      <div className="divide-y">{data.explore.map(item => <Entry key={item.id} kind="explore" item={item} {...props}/>)}</div>
    </section>}
  </div>
}
