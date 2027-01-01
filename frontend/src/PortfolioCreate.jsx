import { useConfirm } from './ConfirmDialog'
import { useState } from 'react'
import AccountForm from './AccountForm'
import Attachment from './Attachment'
import ThreeDot from './ThreeDot'
import { Control } from './ValidatedForm'
import useCatalog from './useCatalog'

function CountedField({ label, name, limit, value, change }) {
  return <label className="block min-w-0">
    <span className="flex justify-between gap-2">{label}
      <bdi dir="ltr" className="text-xs text-slate-500">{value.length.toLocaleString('fa-IR')} / {limit.toLocaleString('fa-IR')}</bdi>
    </span>
    <Control className="account-input" name={name} value={value} onChange={e => change(e.target.value)} maxLength={limit} required/>
  </label>
}

export default function PortfolioCreate({ token }) {
  const { data, error } = useCatalog('/api/auth/portfolio/')
  const [errors, setErrors] = useState({})
  const [title, setTitle] = useState('')
  const [role, setRole] = useState('')
  const [skills, setSkills] = useState('')

  const confirm = useConfirm()
  async function fill(event) {
    const project = data.projects.find(p => String(p.id) === event.target.value)
    if (!project) return
    if (title || skills) {
      if (!await confirm({
        title: 'جایگزینی اطلاعات نمونه‌کار', action: 'جایگزینی',
        message: project.skills.length ? 'عنوان و مهارت‌های فعلی با اطلاعات پروژه جایگزین می‌شوند.' : 'عنوان فعلی با عنوان پروژه جایگزین می‌شود.',
      })) {
        event.target.value = ''
        return
      }
    }
    const next = { ...errors }
    delete next.title
    if (project.skills.length) delete next.skills
    setErrors(next)
    setTitle(project.title.slice(0, 80))
    if (project.skills.length) setSkills(project.skills.join('، ').slice(0, 255))
    event.target.value = ''
  }

  if (error) return <p role="alert" className="feedback-error">دریافت اطلاعات ممکن نشد. <a className="account-link" href="">تلاش دوباره</a></p>
  if (!data) return <ThreeDot label="در حال دریافت اطلاعات نمونه‌کار"/>
  return <div className="space-y-4 text-sm">
    <a className="account-link" href="/profile/#portfolio">→ بازگشت به نمونه‌کارها</a>
    <AccountForm errorState={[errors, setErrors]} token={token} endpoint="portfolio" submit="ثبت نمونه‌کار" onSaved={() => location.assign('/profile/#portfolio')}>
      {() => <>
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <h2 className="text-base font-bold">اطلاعات اصلی</h2>
          {data.projects.length > 0 && <label className="block">پر کردن عنوان و مهارت‌ها از پروژه تکمیل‌شده (اختیاری)
            <select className="account-input bg-white" onChange={fill}>
              <option value="">انتخاب پروژه</option>
              {data.projects.map(p => <option value={p.id} key={p.id}>{p.title}</option>)}
            </select>
          </label>}
          <CountedField name="title" label="عنوان نمونه‌کار" limit={80} value={title} change={setTitle}/>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label>نوع خدمت
              <Control as="select" name="service_type" className="account-input bg-white" required>
                <option value="">انتخاب نوع خدمت</option>
                {data.services.map(service => <option key={service}>{service}</option>)}
              </Control>
            </label>
            <CountedField name="user_role" label="نقش من" limit={30} value={role} change={setRole}/>
          </div>
          <label className="block">توضیحات
            <Control as="textarea" className="account-input leading-7" name="description" rows={3} required
              placeholder="در این پروژه چه کاری انجام دادی و نتیجه چه بود؟"/>
          </label>
          <label className="block">مهارت‌ها
            <Control name="skills" className="account-input" maxLength={255} required value={skills}
              onChange={e => setSkills(e.target.value)} placeholder="مثلاً React، طراحی رابط کاربری"/>
          </label>
        </section>
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <h2 className="text-base font-bold">جزئیات تکمیلی (اختیاری)</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label>برچسب‌ها<Control className="account-input" name="tags" maxLength={255}/></label>
            <div className="grid grid-cols-2 gap-2">
              <label>مدت اجرا<Control name="duration_number" className="account-input" type="number" min="1" max="2147483647"/></label>
              <label>واحد زمان
                <Control as="select" className="account-input bg-white" name="duration_unit">
                  {data.units.map(unit => <option key={unit}>{unit}</option>)}
                </Control>
              </label>
            </div>
            <label>حداقل مبلغ (تومان)<Control className="account-input" name="min_price" type="number" min="0" max="999999999999"/></label>
            <label>حداکثر مبلغ (تومان)<Control className="account-input" name="max_price" type="number" min="0" max="999999999999"/></label>
          </div>
          <label className="block">لینک نمونه‌کار
            <Control className="account-input" name="project_url" type="url" maxLength={255} dir="ltr" placeholder="https://example.com"/>
          </label>
          <p>فایل عمومی نمونه‌کار · تصویر، PDF، MP4 یا MP3</p>
          <Attachment name="file" accept=".jpg,.jpeg,.png,.webp,.pdf,.mp4,.mp3"/>
        </section>
        <a className="account-link" href="/terms/" target="_blank" rel="noopener noreferrer">مطالعه قوانین و مقررات ↗</a>
      </>}
    </AccountForm>
  </div>
}
