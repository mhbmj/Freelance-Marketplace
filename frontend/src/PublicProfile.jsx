import { useEffect } from 'react'
import { Certificate } from './Certificates'
import { ReportUser } from './Management'
import ThreeDot from './ThreeDot'
import useCatalog from './useCatalog'

const date = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeZone: 'Asia/Tehran' })
const fa = n => n.toLocaleString('fa-IR', { maximumFractionDigits: 1 })
const digits = text => text.replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[digit])

function Section({ title, children, id }) {
  return <section id={id} className="scroll-mt-24 py-6 first:pt-0 last:pb-0">
    <h2 className="mb-4 text-lg font-extrabold">{title}</h2>
    <div className="space-y-5 text-sm leading-7 text-slate-700">{children}</div>
  </section>
}

function History({ title, records }) {
  if (!records.length) return null
  return <Section title={title}>
    {records.map(item => <article key={item.id} className="border-s-2 border-pink-200 ps-4">
      <h3 className="font-bold text-slate-900">{item.title || item.degree}</h3>
      <p>{item.company || item.institution}</p>
      <p className="text-slate-500">{digits([item.start_date, item.is_current ? 'امروز' : item.end_date].filter(Boolean).join(' تا '))}</p>
      {item.description && <p className="whitespace-pre-line">{item.description}</p>}
    </article>)}
  </Section>
}

export default function PublicProfile({ id, django, session }) {
  const { data, error } = useCatalog('/api/users/' + id + '/')
  useEffect(() => {
    if (!data) return
    document.title = 'فریلنس‌مارکت | ' + data.name
    if (location.hash === '#portfolio') document.getElementById('portfolio')?.scrollIntoView()
  }, [data])

  if (error) return <main className="site-width py-12">
    <h1 role="alert" className="feedback-error">{error.cause === 404 ? 'این پروفایل در دسترس نیست.' : 'دریافت پروفایل ممکن نشد.'}</h1>
    {error.cause !== 404 && <button className="account-link me-6" onClick={() => location.reload()}>تلاش دوباره</button>}
    <a className="account-link" href="/freelancers/">فهرست فریلنسرها</a>
  </main>
  if (!data) return <main className="site-width py-16 text-center"><ThreeDot label="در حال دریافت پروفایل"/></main>

  return <main className="site-width py-7 [overflow-wrap:anywhere] sm:py-10">
    <a href="/freelancers/" className="account-link mb-5">→ فهرست فریلنسرها</a>
    <div className="grid items-start gap-6 md:grid-cols-[18rem_minmax(0,1fr)] lg:grid-cols-[21rem_minmax(0,1fr)]">
      <aside className="overflow-hidden rounded-3xl border border-pink-100 bg-white shadow-sm">
        <div className="profile-identity h-24"/>
        <div className="-mt-14 px-6 pb-6">
          <div className="grid size-24 place-items-center overflow-hidden rounded-full bg-pink-100 text-2xl font-black text-brand shadow-sm ring-4 ring-white">
            {data.avatar ? <img src={new URL(data.avatar, django).href} className="size-full object-cover" alt=""/> : data.initials}
          </div>
          <h1 className="mt-4 text-2xl font-extrabold">{data.name}</h1>
          {data.username && <bdi dir="ltr" className="text-sm text-slate-500">@{data.username}</bdi>}
          {data.title && <p className="mt-3 font-bold">{data.title}</p>}
          {data.location && <p className="mt-1 text-sm text-slate-600">{data.location}</p>}
          <dl className="my-5 space-y-3 border-y py-4 text-sm">
            <div className="flex justify-between"><dt>پروژه‌های تکمیل‌شده</dt><dd className="font-bold">{data.completed
              ? <a href="#completed" className="account-link" aria-label="مشاهده پروژه‌های تکمیل‌شده">{fa(data.completed)}</a> : '۰'}</dd></div>
            <div className="flex justify-between"><dt>امتیاز</dt><dd>{data.rating
              ? <><span className="text-amber-600">★</span> {fa(data.rating)} از ۵</> : 'بدون امتیاز'}</dd></div>
          </dl>
          <h2 className="mb-3 font-bold">مهارت‌ها</h2>
          <div className="flex flex-wrap gap-2 text-sm">
            {data.skills.map(skill => <a key={skill} href={'/projects/?q=' + encodeURIComponent(skill)}
              className="rounded-lg bg-slate-100 px-3 py-1.5 hover:bg-pink-50 hover:text-brand">{skill}</a>)}
            {!data.skills.length && <span className="text-slate-500">مهارتی ثبت نشده.</span>}
          </div>
          {session.data?.user && session.data.user.id !== Number(id) &&
            <ReportUser key={id} id={id} token={session.data.csrfToken}/>}
        </div>
      </aside>
      <div className="account-panel min-w-0 divide-y divide-slate-100">
        <Section title="درباره من"><p className="whitespace-pre-line">{data.bio || 'هنوز معرفی ثبت نشده است.'}</p></Section>
        <Section id="portfolio" title="نمونه‌کارها">
          {data.portfolio.length ? <div className="grid gap-4 lg:grid-cols-2">
            {data.portfolio.map(item => <article className="overflow-hidden rounded-2xl border" key={item.id}>
              {item.image && <a href={new URL(item.image, django).href} target="_blank" rel="noopener noreferrer">
                <img className="aspect-video w-full object-cover" loading="lazy" src={new URL(item.image, django).href} alt={item.title}/>
              </a>}
              <div className="space-y-1 p-4">
                <h3 className="font-bold text-slate-900">{item.title}</h3>
                {item.role && <p>{item.role}</p>}
                {item.description && <p className="whitespace-pre-line">{item.description}</p>}
                {item.skills && <p className="text-slate-500">{item.skills}</p>}
                {item.document && <a className="account-link me-4" href={new URL(item.document, django).href} target="_blank" rel="noopener noreferrer">مشاهده فایل ↗</a>}
                {item.url && <a className="account-link" href={item.url} target="_blank" rel="noopener noreferrer">مشاهده نمونه‌کار ↗</a>}
              </div>
            </article>)}
          </div> : <p>هنوز نمونه‌کاری ثبت نشده.</p>}
        </Section>
        <History title="سوابق کاری" records={data.experience}/>
        <History title="تحصیلات" records={data.education}/>
        {data.certificates.length > 0 && <Section title="گواهینامه‌ها">
          {data.certificates.map(item => <Certificate key={item.id} item={item}/>)}
        </Section>}
        {data.completedProjects.length > 0 && <Section title="پروژه‌های تکمیل‌شده" id="completed">
          <ul className="divide-y divide-slate-100">
            {data.completedProjects.map(project => <li key={project.id} className="flex items-start justify-between gap-3 py-3 first:pt-0">
              <strong className="min-w-0 text-slate-900">{project.title}</strong>
              <span className="shrink-0 rounded-lg bg-slate-50 px-3 text-xs leading-7">{project.asEmployer ? 'کارفرما' : 'فریلنسر'}</span>
            </li>)}
          </ul>
        </Section>}
        <Section title={'نظرات (' + fa(data.reviews.length) + ')'}>
          {!data.reviews.length && <p>هنوز نظری ثبت نشده.</p>}
          {data.reviews.map(review => <article key={review.id}>
            <div className="flex flex-wrap items-center gap-x-3">
              <a className="account-link" href={'/users/' + review.authorId + '/'}>{review.author}</a>
              <span><span className="text-amber-600">★</span> {fa(review.rating)} از ۵</span>
              <time className="ms-auto text-slate-500" dateTime={review.date}>{date.format(new Date(review.date))}</time>
            </div>
            <p className="whitespace-pre-line">{review.feedback}</p>
          </article>)}
        </Section>
      </div>
    </div>
  </main>
}
