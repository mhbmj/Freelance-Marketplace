import { useEffect, useRef, useState } from 'react'
import { Control, FieldError } from './ValidatedForm'
import AccountForm from './AccountForm'

const sections = {
  experience: ['سوابق کاری', 'سابقه کاری', 'title', 'عنوان شغلی', 'company', 'نام شرکت'],
  education: ['تحصیلات', 'سابقه تحصیلی', 'degree', 'مدرک یا رشته', 'institution', 'نام دانشگاه یا آموزشگاه'],
  portfolio: ['نمونه‌کارها', 'نمونه‌کار', 'title', 'عنوان نمونه‌کار', 'service_type', 'نوع خدمت'],
}

function Input({ label, ...props }) {
  return <label className="block min-w-0 text-sm">{label}
    <Control className="account-input" {...props}/>
  </label>
}

function Records({ kind, records, token }) {
  const [heading, item, first, label, second, other] = sections[kind]
  const [current, setCurrent] = useState(false)
  const portfolio = kind === 'portfolio'
  return <details id={kind} className="group scroll-mt-24 px-4 sm:px-5">
    <summary className="flex cursor-pointer list-none items-center gap-2 py-4 font-bold hover:text-brand [&::-webkit-details-marker]:hidden">
      {heading}
      <span className="text-sm font-normal text-slate-500">({records.length.toLocaleString('fa-IR')})</span>
      <svg className="ms-auto group-open:rotate-180" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </summary>
    {records.map(record => <article key={record.id} className="mb-3 border-b pb-3 [overflow-wrap:anywhere]">
      <strong>{record[first]}</strong> {record[second]}
      {!portfolio && <p className="text-sm text-slate-600">{[record.start_date, record.end_date].filter(Boolean).join(' تا ')}</p>}
      <p className="whitespace-pre-line text-sm leading-7 text-slate-700">{record.description}</p>
    </article>)}
    <details className="pb-4">
      <summary className="cursor-pointer py-2 text-sm font-bold text-brand">افزودن {item}</summary>
      <AccountForm token={token} action={kind} submit={'ثبت ' + item} onSaved={() => location.reload()}>
        {() => <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input required label={label} name={first} maxLength={150}/>
            <Input required={!portfolio} label={other} name={second} maxLength={portfolio ? 100 : 150}/>
            {portfolio ? <>
              <Input label="نقش من" name="user_role" maxLength={100}/>
              <Input label="مدت اجرا" name="duration" maxLength={50}/>
              <Input label="مهارت‌ها" name="skills" maxLength={255}/>
              <Input label="برچسب‌ها" name="tags" maxLength={255}/>
              <Input label="حداقل مبلغ (تومان)" type="number" min="0" max="999999999999" name="min_price"/>
              <Input label="حداکثر مبلغ (تومان)" type="number" min="0" max="999999999999" name="max_price"/>
              <Input label="لینک نمونه‌کار" type="url" maxLength={255} name="project_url" dir="ltr"/>
              <Input label="تصویر یا PDF تا ۵ مگابایت" name="file" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf"/>
            </> : <>
              <Input label="از تاریخ" name="start_date" maxLength={50} placeholder="مثلاً مهر ۱۴۰۲"/>
              <Input label="تا تاریخ" name="end_date" maxLength={50} disabled={current}/>
              <label className="flex items-center gap-2"><input className="accent-brand" name="is_current" type="checkbox" checked={current} onChange={event => setCurrent(event.target.checked)}/>تا امروز</label>
            </>}
          </div>
          <label className="block text-sm">توضیحات<Control as="textarea" className="account-input" name="description" rows={3}/></label>
        </>}
      </AccountForm>
    </details>
  </details>
}

const icons = {
  camera: 'M3 8a2 2 0 0 1 2-2h3l2-3h4l2 3h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  edit: 'M15 5l4 4M4 20l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L5 15Z',
  work: 'M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12l9 3 9-3M12 13v3M5 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z',
  pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  check: 'M5 12l4 4L19 6',
}

function Icon({ name }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={icons[name]}/>
  </svg>
}

function Avatar({ data, django }) {
  const input = useRef(null)
  const [preview, setPreview] = useState('')
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  const src = preview || (data.avatar && new URL(data.avatar, django).href)
  function change(event) {
    const file = event.target.files[0]
    if (!file) return setPreview('')
    const invalid = !file.size || file.size > 5 * 1024 * 1024 || !/\.(png|jpe?g|webp)$/i.test(file.name)
    setPreview(invalid ? '' : URL.createObjectURL(file))
  }
  return <div className="flex max-w-24 shrink-0 flex-col items-center gap-2">
    <label className="relative grid size-16 cursor-pointer place-items-center rounded-full bg-pink-100 text-3xl font-extrabold text-brand shadow-md shadow-pink-900/10 ring-4 ring-white focus-within:outline focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-brand sm:size-20">
      {src ? <img src={src} className="size-full rounded-full object-cover" alt=""/> : data.name[0]}
      <span className="absolute -bottom-1 -left-1 grid size-9 place-items-center rounded-full border-[3px] border-white bg-brand text-white hover:bg-pink-800"><Icon name="camera"/></span>
      <Control separateError ref={input} className="sr-only" type="file" name="avatar" aria-label="انتخاب عکس پروفایل"
        accept=".jpg,.jpeg,.png,.webp" onChange={change}/>
    </label>
    <FieldError name="avatar"/>
    {preview && <button type="button" className="mt-1 text-xs font-bold text-brand" onClick={() => {
      input.current.value = ''
      input.current.dispatchEvent(new Event('change', { bubbles: true }))
    }}>لغو تغییر عکس</button>}
  </div>
}

function ProfileEditor({ data, user, token, django }) {
  return <section className="profile-editor overflow-hidden rounded-3xl border border-pink-100 bg-white shadow-lg shadow-pink-900/5">
    <AccountForm token={token} action="profile" submit={<span className="flex items-center justify-center gap-2"><Icon name="check"/>ذخیره تغییرات</span>} onSaved={() => location.reload()}>
      {() => <>
        <div className="profile-identity flex flex-wrap items-center gap-3 p-4 sm:gap-5 sm:p-5">
          <Avatar data={data} django={django}/>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold [overflow-wrap:anywhere] sm:text-xl">{data.name}</h2>
              <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-brand ring-1 ring-pink-200">
                {user.role === 'EMPLOYER' ? 'کارفرما' : 'فریلنسر'}
              </span>
            </div>
            {user.username && <p dir="ltr" className="mt-1 truncate text-right text-sm text-slate-600">@{user.username}</p>}
            <a className="mt-2 inline-flex items-center gap-2 text-sm font-medium text-brand hover:underline" href="/select-role/">
              <Icon name="edit"/>ویرایش نقش و نام کاربری
            </a>
          </div>
          <div className="w-full sm:w-44 md:w-52">
            <div className="mb-2 flex items-center justify-between text-sm font-medium">
              <span>تکمیل پروفایل</span><strong className="text-base text-brand">{data.percent.toLocaleString('fa-IR')}٪</strong>
            </div>
            <div role="progressbar" aria-label="تکمیل پروفایل" aria-valuenow={data.percent} className="h-2.5 overflow-hidden rounded-full bg-white ring-1 ring-pink-100">
              <div className="h-full rounded-full bg-gradient-to-l from-brand to-pink-400" style={{ width: data.percent + '%' }}/>
            </div>
          </div>
        </div>
        <div className="grid gap-3 px-4 sm:grid-cols-2 sm:gap-x-5 sm:px-5">
          {[
            ['professional_title', 'عنوان حرفه‌ای', 'work', 'مثلاً طراح رابط کاربری'],
            ['location', 'محل زندگی', 'pin', 'مثلاً اهواز'],
          ].map(([name, label, icon, placeholder]) => <label key={name}>
            {label}
            <span className="relative mt-2 block">
              <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-slate-500"><Icon name={icon}/></span>
              <Control className="account-input" name={name} maxLength={100} defaultValue={data[name] || ''} placeholder={placeholder}/>
            </span>
          </label>)}
          <label className="sm:col-span-2">درباره من
            <Control as="textarea" name="bio" rows={3} className="account-input" defaultValue={data.bio || ''}
              placeholder="از تخصص، تجربه و پروژه‌هایی که دوست داری انجام بدی بنویس…"/>
          </label>
        </div>
      </>}
    </AccountForm>
  </section>
}

export default function Profile({ data, user, token, django }) {
  const skills = data.skillOptions.filter(skill => data.skills.includes(skill.id))
  return <div className="space-y-4">
    <ProfileEditor data={data} user={user} token={token} django={django}/>
    <section className="rounded-2xl border border-slate-200 bg-white px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 className="font-bold">مهارت‌ها</h2>
        <div className="flex flex-wrap gap-x-4">
          <a className="account-link" href="/onboarding/skills/">انتخاب مهارت‌ها</a>
          <a className="account-link" href="/onboarding/categories/">ویرایش حوزه‌های فعالیت</a>
        </div>
      </div>
      <ul className="mt-2 flex flex-wrap gap-2 empty:hidden">
        {skills.map(skill => <li key={skill.id} className="rounded-full bg-slate-100 px-3 py-1 text-sm">{skill.name}</li>)}
      </ul>
    </section>
    <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
      {Object.keys(sections).map(kind => <Records key={kind} kind={kind} token={token} records={data[kind]}/>)}
    </div>
    <a className="account-link" href="/dashboard/?tab=my_projects">مشاهده پروژه‌های من در داشبورد ←</a>
  </div>
}
