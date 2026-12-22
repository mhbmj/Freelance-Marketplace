import { useState } from 'react'
import AccountForm from './AccountForm'

const sections = {
  experience: ['سوابق کاری', 'سابقه کاری', 'title', 'عنوان شغلی', 'company', 'نام شرکت'],
  education: ['تحصیلات', 'سابقه تحصیلی', 'degree', 'مدرک یا رشته', 'institution', 'نام دانشگاه یا آموزشگاه'],
  portfolio: ['نمونه‌کارها', 'نمونه‌کار', 'title', 'عنوان نمونه‌کار', 'service_type', 'نوع خدمت'],
}

function Input({ label, ...props }) {
  return <label className="block min-w-0 text-sm">{label}
    <input className="account-input" {...props}/>
  </label>
}

function Records({ kind, records, token }) {
  const [heading, item, first, label, second, other] = sections[kind]
  const [current, setCurrent] = useState(false)
  const portfolio = kind === 'portfolio'
  return <section className="account-panel space-y-4">
    <h2 className="text-xl font-bold">{heading}</h2>
    {records.map(record => <article key={record.id} className="border-b pb-3 [overflow-wrap:anywhere]">
      <strong>{record[first]}</strong> {record[second]}
      {!portfolio && <p className="text-sm text-slate-600">{[record.start_date, record.end_date].filter(Boolean).join(' تا ')}</p>}
      <p className="whitespace-pre-line text-sm leading-7 text-slate-700">{record.description}</p>
    </article>)}
    <details>
      <summary className="mb-4 cursor-pointer font-bold text-brand">افزودن {item}</summary>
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
              <Input label="حداقل مبلغ (تومان)" type="number" min="0" name="min_price"/>
              <Input label="حداکثر مبلغ (تومان)" type="number" min="0" name="max_price"/>
              <Input label="لینک نمونه‌کار" type="url" name="project_url" dir="ltr"/>
              <Input label="تصویر یا PDF تا ۵ مگابایت" name="file" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf"/>
            </> : <>
              <Input label="از تاریخ" name="start_date" maxLength={50} placeholder="مثلاً مهر ۱۴۰۲"/>
              <Input label="تا تاریخ" name="end_date" maxLength={50} disabled={current}/>
              <label className="flex items-center gap-2"><input className="accent-brand" name="is_current" type="checkbox" checked={current} onChange={event => setCurrent(event.target.checked)}/>تا امروز</label>
            </>}
          </div>
          <label className="block text-sm">توضیحات<textarea className="account-input" name="description" rows={3}/></label>
        </>}
      </AccountForm>
    </details>
  </section>
}

export default function Profile({ data, user, token, django }) {
  const skills = data.skillOptions.filter(skill => data.skills.includes(skill.id))
  return <div className="space-y-5">
    <section className="account-panel">
      <div className="mb-6 flex flex-wrap items-center gap-4">
        {data.avatar ? <img src={new URL(data.avatar, django).href} className="size-20 rounded-full object-cover" alt="عکس پروفایل"/>
          : <span className="grid size-16 place-items-center rounded-full bg-pink-50 text-2xl font-bold text-brand">{data.name[0]}</span>}
        <div className="min-w-0 break-words">
          <h2 className="text-xl font-bold">{data.name}</h2>
          <a className="account-link" href="/select-role/">{user.role === 'EMPLOYER' ? 'کارفرما' : 'فریلنسر'} · ویرایش نقش و نام کاربری</a>
        </div>
        <label className="text-sm sm:ms-auto">تکمیل پروفایل {data.percent.toLocaleString('fa-IR')}٪
          <progress className="mt-1 block w-36 accent-brand" value={data.percent} max="100"/>
        </label>
      </div>
      <AccountForm token={token} action="profile" submit="ذخیره اطلاعات" onSaved={() => location.reload()}>
        {() => <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="عنوان حرفه‌ای" name="professional_title" maxLength={100} defaultValue={data.professional_title || ''}/>
            <Input label="محل زندگی" name="location" maxLength={100} defaultValue={data.location || ''}/>
          </div>
          <label className="block text-sm">درباره من<textarea name="bio" rows={4} className="account-input" defaultValue={data.bio || ''}/></label>
          <Input type="file" name="avatar" label="عکس پروفایل · JPG، PNG یا WebP تا ۵ مگابایت" accept=".jpg,.jpeg,.png,.webp"/>
        </>}
      </AccountForm>
    </section>
    <section className="account-panel">
      <h2 className="text-xl font-bold">مهارت‌ها</h2>
      <ul className="my-4 flex flex-wrap gap-2">
        {skills.map(skill => <li key={skill.id} className="rounded-full bg-slate-100 px-3 py-1 text-sm">{skill.name}</li>)}
      </ul>
      <div className="flex flex-wrap gap-5">
        <a className="account-link" href="/onboarding/skills/">انتخاب مهارت‌ها</a>
        <a className="account-link" href="/onboarding/categories/">ویرایش حوزه‌های فعالیت</a>
      </div>
    </section>
    {Object.keys(sections).map(kind => <Records key={kind} kind={kind} token={token} records={data[kind]}/>)}
    <a className="account-link" href={django + '/dashboard/'}>مشاهده پروژه‌های من در داشبورد ←</a>
  </div>
}
