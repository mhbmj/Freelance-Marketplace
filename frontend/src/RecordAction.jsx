export default function RecordAction({ remove = false, target, href, caption, className = '', ...props }) {
  const Tag = href ? 'a' : 'button'
  const label = (remove ? 'حذف ' : 'ویرایش ') + target
  const tone = remove ? 'hover:text-red-700 focus-visible:text-red-700' : 'hover:text-brand focus-visible:text-brand'
  return <Tag {...(href ? { href } : { type: 'button' })} {...props} title={label} aria-label={label}
    className={'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 text-sm text-slate-800 transition-colors disabled:opacity-40 ' + tone + ' ' + className}>
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {remove ? <path d="M3 6h18M9 6V3h6v3M5 6l1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M10 10v7m4-7v7"/>
        : <path d="m15 5 4 4M3 21l5-1L21 7a2.83 2.83 0 0 0-4-4L4 16z"/>}
    </svg>
    {caption}
  </Tag>
}
