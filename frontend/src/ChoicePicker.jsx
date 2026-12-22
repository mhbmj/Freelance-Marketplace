import { useId, useState } from 'react'

const fa = value => value.toLocaleString('fa-IR')
const normalize = text => text.trim().toLowerCase().replaceAll('ي', 'ی').replaceAll('ك', 'ک').replace(/[\s‌]+/g, ' ')

function Mark({ kind }) {
  const paths = { check: 'M4 12l5 5L20 6', plus: 'M5 12h14M12 5v14', close: 'M6 6l12 12M6 18 18 6' }
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={paths[kind]}/></svg>
}

export default function ChoicePicker({ options, selected, onChange, categories = false, limit, allowNew = false }) {
  const [query, setQuery] = useState('')
  const id = useId()
  const key = normalize(query)
  const names = new Map(options.map(item => [item.id, item.name]))
  const matches = options.filter(item => normalize(item.name).includes(key))
  const exact = matches.find(item => normalize(item.name) === key)
  const full = limit && selected.length >= limit
  const canCreate = allowNew && key && !exact && !selected.some(value => normalize(value) === key)
  const noun = categories ? 'حوزه' : 'مهارت'

  function toggle(value) {
    if (selected.includes(value)) onChange(selected.filter(item => item !== value))
    else if (!full) {
      onChange([...selected, value])
      setQuery('')
    }
  }

  function onKeyDown(event) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape' && query) {
      event.preventDefault()
      setQuery('')
    }
    if (event.key !== 'Enter') return
    event.preventDefault()
    if (!key || full) return
    const value = exact?.id ?? (canCreate ? query.trim() : matches[0]?.id)
    if (value != null && !selected.includes(value)) toggle(value)
  }

  return <section aria-labelledby={id} className="min-w-0 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id={id} className="font-bold">{limit ? 'مهارت‌های مورد نیاز' : categories ? 'حوزه‌های انتخابی' : 'مهارت‌های من'}</h2>
      <span role="status" className="rounded-full bg-pink-50 px-3 py-1 text-xs font-bold text-brand">
        {fa(selected.length)} {limit ? 'از ' + fa(limit) : 'انتخاب شده'}
      </span>
    </div>
    {selected.length > 0 && <div className="flex flex-wrap gap-2">
      {selected.map(value => {
        const name = names.get(value) ?? value
        return <button type="button" key={value} aria-label={'حذف ' + name} onClick={() => toggle(value)}
          className="inline-flex max-w-full items-center gap-2 rounded-full border border-pink-200 bg-pink-50 py-1.5 pe-1.5 ps-3 text-sm font-medium text-pink-900 hover:border-pink-400">
          <bdi className="min-w-0 [overflow-wrap:anywhere]">{name}</bdi>
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white text-brand"><Mark kind="close"/></span>
        </button>
      })}
    </div>}
    {full ? <p className="rounded-xl bg-slate-50 p-3 text-sm leading-6 text-slate-600">برای انتخاب مهارت جدید، یکی از مهارت‌های بالا رو حذف کن.</p> :
      <div className="choice-picker">
        <div className="flex items-center gap-3 border-b border-slate-100 px-4">
          <svg aria-hidden="true" className="shrink-0 text-brand" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
          </svg>
          <input type="search" dir={query ? 'auto' : 'rtl'} autoComplete="off" maxLength={allowNew ? 50 : undefined}
            aria-label={'جستجوی ' + noun} aria-controls={id + '-options'} onKeyDown={onKeyDown}
            placeholder={allowNew ? 'جستجو یا افزودن مهارت…' : categories ? 'جستجو در حوزه‌ها…' : 'جستجو در مهارت‌ها…'}
            className="min-w-0 flex-1 bg-transparent py-4 text-right text-sm focus-visible:outline-none"
            value={query} onChange={event => setQuery(event.target.value)}/>
          {key && <span className="text-xs text-slate-500">{fa(matches.length)} نتیجه</span>}
        </div>
        <div id={id + '-options'} className={'choice-grid ' + (categories ? '' : 'sm:grid-cols-2')}>
          {canCreate && <button className="col-span-full flex items-center gap-2 rounded-xl bg-pink-50 p-3 text-sm font-bold text-brand"
            type="button" onClick={() => toggle(query.trim())}><Mark kind="plus"/> افزودن <bdi className="min-w-0 [overflow-wrap:anywhere]">{query.trim()}</bdi></button>}
          {matches.map(({ id, name }) => {
            const checked = selected.includes(id)
            return <button type="button" key={id} aria-pressed={checked} className="choice-item" onClick={() => toggle(id)}>
              <bdi className="min-w-0 [overflow-wrap:anywhere]">{name}</bdi>
              <span><Mark kind={checked ? 'check' : 'plus'}/></span>
            </button>
          })}
          {!matches.length && !canCreate && <p role="status" className="col-span-full py-5 text-center text-sm text-slate-600">
            {allowNew && selected.some(value => normalize(value) === key) ? 'این مهارت رو قبلاً انتخاب کردی.' : 'گزینه‌ای پیدا نشد.'}
          </p>}
        </div>
      </div>}
  </section>
}
