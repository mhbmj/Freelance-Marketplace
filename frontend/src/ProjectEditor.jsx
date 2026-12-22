import { useState } from 'react'
import ThreeDot from './ThreeDot'
import useCatalog from './useCatalog'

const fa = n => Number(n).toLocaleString('fa-IR')
const primary = 'w-full rounded-xl bg-brand px-4 py-3 font-bold text-white hover:bg-pink-800 disabled:opacity-60'
const secondary = 'w-full rounded-xl border border-pink-200 bg-white px-4 py-3 font-bold text-brand hover:bg-pink-50'
const cleanAmount = value => value.replace(/[۰-۹٠-٩]/g, c => String(c.charCodeAt(0) & 15))
  .replace(/[,٬]/g, '').replace('٫', '.').trim()
const pricing = { FIXED_PRICE: 'قیمت ثابت', HOURLY: 'ساعتی' }

function SkillPicker({ choices, selected, change }) {
  const [query, setQuery] = useState('')
  const key = query.trim().toLowerCase()
  const available = choices.filter(name => !selected.some(s => s.toLowerCase() === name.toLowerCase()))
  const matches = available.filter(name => name.toLowerCase().includes(key)).slice(0, 8)
  const add = name => {
    if (!name || selected.length >= 5 || selected.some(s => s.toLowerCase() === name.toLowerCase())) return
    change([...selected, name])
    setQuery('')
  }
  return <fieldset className="min-w-0 space-y-3">
    <legend className="font-bold">مهارت‌های مورد نیاز <span className="ms-2 text-sm font-normal text-slate-500">{fa(selected.length)} از ۵</span></legend>
    {selected.length > 0 && <div className="flex flex-wrap gap-2">
      {selected.map(name => <button key={name} type="button" className="max-w-full rounded-lg bg-pink-50 px-3 py-2 text-sm text-brand [overflow-wrap:anywhere]"
        aria-label={'حذف ' + name} onClick={() => change(selected.filter(s => s !== name))}><bdi>{name}</bdi> ×</button>)}
    </div>}
    {selected.length < 5 && <>
      <input type="search" className="account-input" value={query} maxLength={50} aria-label="جستجوی مهارت"
        placeholder="جستجو یا افزودن مهارت…" onChange={event => setQuery(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault()
            add(matches.find(name => name.toLowerCase() === key) || query.trim())
          }
        }}/>
      <div className="flex flex-wrap gap-2">
        {matches.map(name => <button type="button" key={name} className="max-w-full rounded-lg bg-slate-100 px-3 py-2 text-sm hover:bg-pink-50 hover:text-brand [overflow-wrap:anywhere]" onClick={() => add(name)}>+ <bdi>{name}</bdi></button>)}
        {key && ![...selected, ...matches].some(name => name.toLowerCase() === key) &&
          <button type="button" className="account-link max-w-full [overflow-wrap:anywhere]" onClick={() => add(query.trim())}>افزودن «{query.trim()}»</button>}
      </div>
    </>}
  </fieldset>
}

function Editor({ data, endpoint, token }) {
  const editing = !!data.project
  const [form, setForm] = useState(data.project || {
    title: '', description: '', category: '', skills: [], pricing_type: 'FIXED_PRICE', budget: '',
  })
  const [review, setReview] = useState(false)
  const [pending, setPending] = useState('')
  const [errors, setErrors] = useState({})
  const amount = cleanAmount(form.budget)
  const validAmount = /^\d{1,10}(\.\d{1,2})?$/.test(amount) && Number(amount) > 0
  const hourly = form.pricing_type === 'HOURLY'
  const category = data.categories.find(item => String(item.id) === String(form.category))
  function update(field, value) {
    setForm(current => ({ ...current, [field]: value }))
    setErrors(current => ({ ...current, [field]: undefined, __all__: undefined }))
  }
  function changeStep(next) {
    setReview(next)
    window.scrollTo(0, 0)
  }
  function validate() {
    const issues = {}
    if (!form.title.trim()) issues.title = ['عنوان پروژه رو وارد کن.']
    if (!form.description.trim()) issues.description = ['توضیح پروژه رو وارد کن.']
    if (!validAmount) issues.budget = ['مبلغ مثبت با حداکثر ۱۰ رقم و دو رقم اعشار وارد کن.']
    setErrors(issues)
    return !Object.keys(issues).length
  }
  async function save(action) {
    if (pending || !validate()) return
    const body = new FormData()
    for (const field of ['title', 'description', 'pricing_type', 'category']) body.set(field, form[field] ?? '')
    body.set('budget', amount)
    body.set('action', action)
    form.skills.forEach(name => body.append('skills', name))
    setPending(action)
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'X-CSRFToken': token }, body })
      if (response.status === 403 || response.status === 401) {
        setErrors({ __all__: ['برای ادامه، وضعیت ورود به حساب رو بررسی کن.'] })
      } else {
        const result = await response.json()
        if (response.ok && result.id) {
          location.assign(action === 'publish' ? '/projects/?project=' + result.id :
            '/dashboard/?tab=my_projects&subtab=' + result.status.toLowerCase())
          return
        }
        setErrors(result.errors || { __all__: ['ذخیره پروژه ممکن نشد.'] })
      }
    } catch {
      setErrors({ __all__: ['نتیجه ذخیره مشخص نیست. قبل از تلاش دوباره، داشبورد رو بررسی کن.'] })
    }
    setPending('')
    changeStep(false)
  }
  function error(field) {
    return errors[field] && <span role="alert" className="mt-1 block text-sm font-normal text-brand">{errors[field][0]}</span>
  }
  return <>
    <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-2xl font-extrabold sm:text-3xl">{review ? 'بازبینی پروژه' : editing ? 'ویرایش پروژه' : 'ثبت پروژه جدید'}</h1>
      <a className="account-link" href="/dashboard/?tab=my_projects">پروژه‌های من ←</a>
    </div>
    <form className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]" onSubmit={event => {
      event.preventDefault()
      if (!review && validate()) changeStep(true)
    }}>
      <fieldset disabled={!!pending} className="account-panel min-w-0 space-y-6">
        {review ? <div className="space-y-5 [overflow-wrap:anywhere]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-extrabold">{form.title}</h2>
            <button type="button" className="account-link" onClick={() => changeStep(false)}>ویرایش جزئیات</button>
          </div>
          {category && <p className="text-sm text-slate-500">{category.name}</p>}
          <p className="whitespace-pre-line leading-8 text-slate-700">{form.description}</p>
          <div className="flex flex-wrap gap-2">{form.skills.map(name => <bdi key={name} className="rounded-lg bg-pink-50 px-3 py-1 text-sm text-brand">{name}</bdi>)}</div>
        </div> : <>
          <label className="block font-bold">عنوان پروژه
            <input className="account-input font-normal" value={form.title} maxLength={200} required
              placeholder="مثلاً طراحی سایت فروشگاه کتاب" onChange={e => update('title', e.target.value)}/>
            {error('title')}
          </label>
          <label className="block font-bold">دسته‌بندی
            <select className="account-input bg-white font-normal" value={form.category ?? ''} onChange={e => update('category', e.target.value)}>
              <option value="">انتخاب دسته‌بندی</option>
              {data.categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            {error('category')}
          </label>
          <label className="block font-bold">توضیحات پروژه
            <textarea className="account-input font-normal leading-7" rows={6} required value={form.description}
              placeholder="چه کاری باید انجام بشه؟ خروجی مورد انتظار و جزئیات مهم رو بنویس." onChange={e => update('description', e.target.value)}/>
            {error('description')}
          </label>
          <SkillPicker choices={data.skills} selected={form.skills} change={skills => update('skills', skills)}/>
        </>}
      </fieldset>
      <fieldset disabled={!!pending} className="min-w-0 overflow-hidden rounded-3xl border border-pink-100 bg-white shadow-sm lg:sticky lg:top-24">
        <div className="profile-identity p-5">
          <h2 className="font-extrabold">{review ? pricing[form.pricing_type] : 'بودجه و پرداخت'}</h2>
          <p className="mt-2 text-lg font-bold text-brand">{validAmount ? fa(amount) + ' تومان' + (hourly ? ' در ساعت' : '') : 'مبلغ تعیین نشده'}</p>
        </div>
        <div className="space-y-5 p-5 text-sm">
          {!review && <>
            <div className="flex flex-wrap gap-3">
              {Object.entries(pricing).map(([key, title]) => <label key={key} className="flex cursor-pointer items-center gap-2">
                <input type="radio" name="pricing" checked={form.pricing_type === key} onChange={() => update('pricing_type', key)} className="accent-brand"/>{title}
              </label>)}
            </div>
            {error('pricing_type')}
            <label className="block font-bold">{hourly ? 'مبلغ هر ساعت' : 'بودجه کل'} (تومان)
              <input className="account-input text-left font-normal" dir="ltr" inputMode="decimal" required value={form.budget}
                placeholder={hourly ? '300,000' : '25,000,000'} onChange={e => update('budget', e.target.value)}/>
              {error('budget')}
            </label>
            {!hourly && <div className="flex flex-wrap gap-2">{[25, 65, 215].map(n => <button key={n} type="button"
              className="rounded-lg bg-slate-100 px-2 py-1.5 hover:text-brand" onClick={() => update('budget', String(n * 1000000))}>{fa(n)} میلیون</button>)}</div>}
          </>}
          <p className="leading-6 text-slate-600">{editing ? (form.status === 'OPEN' ? 'تغییرات بعد از ذخیره برای همه نمایش داده می‌شن.' : 'پروژه بعد از ذخیره پیش‌نویس می‌مونه.') : 'مهلت پروژه از زمان ثبت ۱۴ روزه.'}</p>
          {error('__all__')}
          {review ? <button type="button" className={primary} onClick={() => save(editing ? 'save' : 'publish')}>
            {pending && pending !== 'draft' ? <ThreeDot inverse/> : editing ? 'ذخیره تغییرات' : 'انتشار پروژه'}
          </button> : <button type="submit" className={primary}>بازبینی پروژه ←</button>}
          {!editing && <button type="button" className={secondary} onClick={() => save('draft')}>
            {pending === 'draft' ? <ThreeDot/> : 'ذخیره پیش‌نویس'}
          </button>}
          {review && <button className="account-link" type="button" onClick={() => changeStep(false)}>بازگشت به فرم</button>}
        </div>
      </fieldset>
    </form>
  </>
}

export default function ProjectEditor({ session, id }) {
  const endpoint = id ? '/api/projects/' + id + '/edit/' : '/api/projects/new/'
  const { data, error } = useCatalog(session.data?.user ? endpoint : null)
  const messages = { 403: 'حساب مدیر امکان ثبت پروژه ندارد.', 404: 'پروژه در دسترس نیست.', 409: 'فقط پروژه‌های باز یا پیش‌نویس قابل ویرایش هستند.' }
  return <main className="site-width py-8 sm:py-12">
    {error?.cause === 401 || (session.data && !session.data.user) ? <a href="/login/" className="account-link">برای ادامه وارد حساب شو ←</a>
      : session.error || error ? <div role="alert"><p>{messages[error?.cause] || 'دریافت اطلاعات پروژه ممکن نشد.'}</p>
        <a className="account-link" href="/dashboard/">بازگشت به داشبورد ←</a></div>
        : data ? <Editor data={data} endpoint={endpoint} token={session.data.csrfToken}/> : <ThreeDot label="در حال دریافت اطلاعات پروژه"/>}
  </main>
}
