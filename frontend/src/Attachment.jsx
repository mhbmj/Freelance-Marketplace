import { useEffect, useRef, useState } from 'react'
import { Control, FieldError } from './ValidatedForm'

function sizeLabel(bytes) {
  const mb = bytes >= 1024 * 1024
  const size = bytes / (mb ? 1024 * 1024 : 1024)
  return size.toLocaleString('fa-IR', { maximumFractionDigits: 2 }) + (mb ? ' مگابایت' : ' کیلوبایت')
}

export default function Attachment({ name = 'attachment', accept = '.pdf,.docx,.xlsx,.pptx,.txt,.zip,.png,.jpg,.jpeg,.webp' }) {
  const input = useRef(null)
  const [file, setFile] = useState(null)

  useEffect(() => {
    const form = input.current.form
    const reset = () => setFile(null)
    form.addEventListener('reset', reset)
    return () => form.removeEventListener('reset', reset)
  }, [])

  function remove() {
    input.current.value = ''
    input.current.dispatchEvent(new Event('change', { bubbles: true }))
    input.current.focus()
  }

  return <div className="min-w-0 [contain:inline-size]">
    <div className="flex items-center gap-2 rounded-2xl border border-dashed border-pink-300 bg-pink-50/40 p-3 hover:bg-pink-50 focus-within:ring-2 focus-within:ring-brand has-[[aria-invalid=true]]:border-red-700">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
        <Control separateError ref={input} type="file" name={name} data-max-mb="20" className="sr-only"
          aria-label={file ? 'تغییر فایل پیوست' : 'انتخاب فایل پیوست'}
          accept={accept}
          onChange={event => setFile(event.target.files[0] || null)}/>
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-brand shadow-sm">
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="m20 11-8.5 8.5a6 6 0 0 1-8.5-8.5l9-9a4 4 0 0 1 5.7 5.7l-9 9a2 2 0 0 1-2.8-2.8L14 6"/>
          </svg>
        </span>
        <span className="min-w-0 space-y-1 text-right" aria-live="polite">
          <bdi dir="auto" className="block truncate text-sm font-bold text-brand" title={file?.name}>{file?.name || 'افزودن فایل'}</bdi>
          <span className="block text-xs leading-5 text-slate-600">{file ? sizeLabel(file.size) + ' · تغییر فایل' : 'حداکثر ۲۰ مگابایت'}</span>
        </span>
      </label>
      {file && <button type="button" aria-label="حذف پیوست" title="حذف پیوست" onClick={remove}
        className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-xl text-slate-600 hover:text-red-700">×</button>}
    </div>
    <FieldError name={name}/>
  </div>
}
