import { useConfirm } from './ConfirmDialog'
import { dashboardModel, nextDelivery } from './dashboardModel'
import ThreeDot from './ThreeDot'
import useLiveSearch from './useLiveSearch'
import { linkTo } from './catalogApi'

const fa = n => Number(n).toLocaleString('fa-IR')
const date = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeZone: 'Asia/Tehran' })
const tabs = { my_projects: 'پروژه‌های من', in_progress: 'در حال انجام', proposals: 'پیشنهادهای من', products: 'محصولات' }
const projectFilters = { all: 'همه', open: 'باز', submitted: 'تحویل‌شده', draft: 'پیش‌نویس', in_progress: 'در حال انجام', completed: 'تکمیل‌شده' }
const proposalFilters = { active: 'فعال', pending: 'در انتظار', accepted: 'پذیرفته‌شده', inactive: 'غیرفعال', all: 'همه' }

function Entry({ item, kind, submit, pending, owned }) {
  const bid = kind === 'proposals'
  const own = kind === 'my_projects'
  const path = '/projects/' + (bid ? item.projectId : item.id) + '/'
  const action = bid ? 'withdraw' : 'publish'
  const label = bid ? 'پس گرفتن پیشنهاد' : 'انتشار پروژه'
  const confirm = useConfirm()
  async function confirmAction() {
    if (await confirm({
      title: label, action: label, danger: bid,
      message: bid ? `پیشنهاد شما برای پروژهٔ «${item.title}» از فهرست پیشنهادهای فعال خارج می‌شود.`
        : `پس از انتشار، فریلنسرها می‌توانند برای پروژهٔ «${item.title}» پیشنهاد بفرستند.`,
    })) {
      submit(action, item.id, undefined, bid ? '/dashboard/?tab=proposals&subtab=inactive' : '/dashboard/?tab=my_projects&subtab=open')
    }
  }
  return <article id={kind === 'explore' ? undefined : 'entry-' + item.id} className="scroll-mt-24 space-y-3 py-5 target:bg-pink-50 first:pt-0 last:pb-0">
    <div className="flex flex-wrap items-center gap-2">
      <h3 className="font-extrabold hover:text-brand"><a href={path}>{item.title}</a></h3>
      <span className={'rounded-lg px-2 py-1 text-xs ' + (item.status === 'REVISION_REQUESTED' || item.status === 'PENDING' ? 'bg-amber-50 text-amber-800' : item.active || ['ACCEPTED', 'OPEN'].includes(item.status) ? 'bg-teal-50 text-teal-800' : 'bg-slate-100 text-slate-600')}>{item.label}</span>
      <strong className="ms-auto text-sm text-teal-800">{fa(bid ? item.amount : item.budget)} تومان{item.hourly && ' در ساعت'}</strong>
    </div>
    <p className="whitespace-pre-line text-sm leading-7 text-slate-600">{bid ? item.letter : item.description}</p>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-600">
      {own && <span>{fa(item.bids)} پیشنهاد</span>}
      {own && item.status === 'OPEN' && item.shortlistedCount > 0 &&
        <a className="account-link" href={path + '?shortlist=1#shortlist'}>{fa(item.shortlistedCount)} فریلنسر منتخب ←</a>}
      {!own && !bid && !owned && <a className="hover:text-brand" href={'/users/' + item.employerId + '/'}>کارفرما · {item.employer}</a>}
      {item.created && <span>ثبت · {date.format(new Date(item.created))}</span>}
      {item.deadline && <span>مهلت · {date.format(new Date(item.deadline))}</span>}
      {bid && item.duration != null && <span>مدت تخمینی · {fa(item.duration)} روز</span>}
    </div>
    <div className="flex flex-wrap items-center gap-4">
      {(item.workspace || (bid && item.status === 'ACCEPTED')) && <a className="btn-primary" href={path + 'workspace/'}>ورود به فضای کاری</a>}
      {((own && item.status === 'DRAFT') || (bid && item.status === 'PENDING')) &&
        <button disabled={!!pending} className={bid ? 'btn-reject' : 'btn-primary'} onClick={confirmAction}>
          {pending === action + item.id ? <ThreeDot inverse/> : label}
        </button>}
      {own && ['OPEN', 'DRAFT'].includes(item.status) && <a className="text-sm font-bold" href={'/projects/' + item.id + '/edit/'}>ویرایش</a>}
      <a className="account-link" href={path}>{kind === 'explore' ? 'مشاهده و ثبت پیشنهاد' : own && item.status === 'OPEN' ? 'بررسی پیشنهادها' : 'جزئیات پروژه'}</a>
    </div>
  </article>
}

const symbols = {
  folder: 'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  check: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
  inbox: 'M3 13l3-9h12l3 9v7H3zM3 13h5l2 3h4l2-3h5',
}

function Metric({ icon, label, value, href, tone }) {
  return <a href={href} className="group rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm transition-colors hover:border-pink-300 sm:p-4">
    <div className="flex items-center justify-between gap-1">
      <strong className="text-xl tabular-nums sm:text-3xl">{fa(value)}</strong>
      <svg className={tone} width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={symbols[icon]}/>
      </svg>
    </div>
    <div className="mt-2 text-xs leading-5 text-slate-600 group-hover:text-brand sm:text-sm">{label}</div>
  </a>
}

function EmployerOverview({ data, current }) {
  const submitted = current.filter(project => project.status === 'SUBMITTED')
  const review = '/dashboard/?section=announcements'
  return <>
    <div className="grid grid-cols-3 gap-2 sm:gap-4">
      <Metric icon="inbox" tone="text-brand" value={data.pendingCount} label="پیشنهاد در انتظار بررسی" href={review}/>
      <Metric icon="folder" tone="text-indigo-600" value={current.length} label="پروژه در جریان" href="?tab=in_progress&subtab=assigned"/>
      <Metric icon="check" tone="text-teal-700" value={submitted.length} label="در انتظار تأیید تحویل" href="?tab=my_projects&subtab=submitted"/>
    </div>
    {data.pendingCount > 0 ? <a href={review} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-pink-100 bg-pink-50 px-5 py-4 text-sm text-pink-950">
      <strong>{fa(data.pendingCount)} پیشنهاد منتظر بررسی شماست.</strong>
      <span className="font-bold text-brand">بررسی پیشنهادها ←</span>
    </a> : submitted.length > 0 && <a className="account-link" href={'/projects/' + submitted[0].id + '/workspace/'}>بررسی تحویل «{submitted[0].title}» ←</a>}
  </>
}

function FreelancerOverview({ data, current }) {
  const next = nextDelivery(current)
  const pending = data.proposals.filter(bid => bid.status === 'PENDING').length
  const accepted = data.proposals.filter(bid => bid.status === 'ACCEPTED').length
  return <>
    <div className="grid grid-cols-3 gap-2 sm:gap-4">
      <Metric icon="folder" tone="text-teal-700" value={current.length} label="پروژه در جریان" href="?tab=in_progress&subtab=assigned"/>
      <Metric icon="clock" tone="text-amber-700" value={pending} label="پیشنهاد در انتظار پاسخ" href="?tab=proposals&subtab=pending"/>
      <Metric icon="check" tone="text-indigo-600" value={accepted} label="پیشنهاد پذیرفته‌شده" href="?tab=proposals&subtab=accepted"/>
    </div>
    {next && <a href={'/projects/' + next.id + '/workspace/'} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-100 bg-teal-50 px-5 py-4 text-sm text-teal-950">
      <div className="min-w-0 basis-full sm:flex-1">
        <strong>{next.status === 'REVISION_REQUESTED' ? 'درخواست اصلاح' : 'تحویل بعدی'} · {next.title}</strong>
        {next.deadline && <p className="mt-1 text-xs">{Date.parse(next.deadline) < Date.now() ? 'مهلت گذشته' : 'مهلت تحویل'} · {date.format(new Date(next.deadline))}</p>}
      </div>
      <span className="font-bold text-teal-800">فضای کاری ←</span>
    </a>}
  </>
}

export default function Workspace(props) {
  const { data, employer } = props
  const [params, update] = useLiveSearch()
  const { current, owned, tabs: visible, initial } = dashboardModel(data, employer)
  const tab = Object.hasOwn(tabs, params.get('tab')) ? params.get('tab') : initial
  const mixed = current.length !== data.in_progress.length
  const activeFilters = { assigned: employer ? 'در نقش کارفرما' : 'در نقش فریلنسر', all: 'همه نقش‌ها' }
  const filters = tab === 'proposals' ? proposalFilters : tab === 'my_projects' ? projectFilters
    : tab === 'in_progress' && mixed ? activeFilters : {}
  const sub = Object.hasOwn(filters, params.get('subtab')) ? params.get('subtab')
    : tab === 'in_progress' && params.has('tab') ? 'all' : Object.keys(filters)[0]
  const shownTabs = visible.includes(tab) ? visible : [...visible, tab]
  const query = params.get('q') || ''
  const active = sub === 'assigned' || (tab !== 'in_progress' && current.length) ? current : data.in_progress
  const source = tab === 'in_progress' ? active : data[tab] || []
  const submittedIds = new Set(data.proposals.filter(bid => bid.status === 'PENDING').map(bid => bid.projectId))
  const explore = employer ? [] : data.explore.filter(project => !submittedIds.has(project.id))
  const entries = source.filter(item => {
    if (!item.title.toLowerCase().includes(query.trim().toLowerCase())) return false
    if (!sub || ['all', 'assigned'].includes(sub)) return true
    if (tab === 'proposals' && ['active', 'inactive'].includes(sub)) return ['PENDING', 'ACCEPTED'].includes(item.status) === (sub === 'active')
    return sub === 'in_progress' ? item.active : item.status.toLowerCase() === sub
  })
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-xl font-extrabold sm:text-2xl">{employer ? 'داشبورد کارفرما' : 'داشبورد فریلنسر'}</h1>
      {employer ? <a className="btn-primary" href="/projects/new/">＋ ثبت پروژه</a>
        : <a className="btn-primary" href="/projects/">یافتن پروژه ←</a>}
    </div>
    {data.proposals.filter(bid => bid.pendingOffer).map(bid =>
      <a key={bid.id} href={'/projects/' + bid.projectId + '/#proposal-' + bid.id}
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-pink-200 bg-white p-4 text-sm [overflow-wrap:anywhere]">
        <span>پیشنهاد قرارداد برای «{bid.title}» منتظر پاسخ شماست.</span>
        <strong className="account-link">بررسی و پاسخ ←</strong>
      </a>)}
    {employer ? <EmployerOverview data={data} current={current}/> : <FreelancerOverview data={data} current={current}/>}
    <section className="overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
      <nav aria-label="اتاق کار" className="flex gap-1 overflow-x-auto border-b px-2 text-xs sm:gap-7 sm:px-5 sm:text-sm">
        {shownTabs.map(key => <a key={key} href={'/dashboard/?tab=' + key + (key === 'in_progress' && current.length && mixed ? '&subtab=assigned' : '')}
          aria-current={tab === key ? 'page' : undefined}
          className={'flex flex-1 flex-col items-center justify-center gap-1 border-b-2 py-3 text-center sm:flex-none sm:flex-row sm:gap-2 sm:py-4 ' + (tab === key ? 'border-brand font-bold text-brand' : 'border-transparent text-slate-600 hover:text-brand')}>
          {tabs[key]}{data[key] && <span className="rounded-lg bg-pink-50 px-1.5 text-xs text-brand">{fa(key === 'in_progress' ? active.length : data[key].length)}</span>}
        </a>)}
      </nav>
      {tab === 'products' ? <p className="p-8 text-center text-slate-600">مدیریت محصولات هنوز در دسترس نیست.</p> :
        <div className="p-5 sm:p-6">
          <input type="search" value={query} onChange={event => update('q', event.target.value)}
            aria-label="جستجو در عنوان پروژه" placeholder="جستجو در عنوان پروژه…" className="form-field w-full"/>
          <div className="my-4 flex flex-wrap gap-2">
            {Object.entries(filters).map(([key, label]) => <a key={key} href={linkTo(params, {tab, subtab:key})}
              aria-current={key === sub ? 'page' : undefined}
              className={'rounded-lg px-3 py-2 text-sm ' + (key === sub ? 'bg-pink-50 font-bold text-brand' : 'text-slate-600 hover:bg-slate-50')}>{label}</a>)}
          </div>
          <div className="divide-y">
            {entries.map(item => <Entry key={item.id} kind={tab} owned={owned.has(item.id)} item={item} {...props}/>)}
          </div>
          {!entries.length && <div className="space-y-4 py-7 text-center text-sm text-slate-600">
            <p role="status">{query ? 'پروژه‌ای با این عنوان پیدا نشد.' : tab === 'proposals' ? 'در این بخش پیشنهادی نداری.' : 'در این بخش پروژه‌ای نداری.'}</p>
            {query ? <button className="account-link" onClick={() => update('q', '')}>حذف جستجو</button>
              : tab === 'my_projects' || (employer && tab === 'in_progress') ? <a className="btn-primary" href="/projects/new/">ثبت پروژه جدید</a>
                : <a className="account-link" href="/projects/">مشاهده پروژه‌های باز</a>}
          </div>}
        </div>}
    </section>
    {explore.length > 0 && <section className="account-panel">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">تازه‌ترین پروژه‌ها</h2><a href="/projects/" className="account-link">مشاهده همه ←</a></div>
      <div className="divide-y">{explore.map(item => <Entry key={item.id} kind="explore" item={item} {...props}/>)}</div>
    </section>}
  </div>
}
