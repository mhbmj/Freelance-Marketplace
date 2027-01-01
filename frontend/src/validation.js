export const digits = value => String(value).trim().replace(/[۰-۹٠-٩]/g, c => String(c.charCodeAt(0) & 15))
export const cleanAmount = value => digits(value).replace(/[,٬]/g, '').replace('٫', '.')
const fa = n => Number(n).toLocaleString('fa-IR')

export function amountError(value) {
  const raw = digits(value)
  if (!raw) return 'مبلغ را وارد کنید.'
  if (!/^-?(?:\d+|\d{1,3}(?:[,٬]\d{3})+)(?:[.٫]\d+)?$/.test(raw)) return 'مبلغ را به عدد وارد کنید، مثلاً ۲۵٬۰۰۰.'
  const amount = cleanAmount(raw)
  if (Number(amount) <= 1000) return 'مبلغ باید بیشتر از ۱٬۰۰۰ تومان باشد.'
  const [whole, fraction = ''] = amount.split('.')
  if (whole.length > 10) return 'مبلغ نباید بیشتر از ۱۰ رقم صحیح داشته باشد.'
  if (fraction.length > 2) return 'مبلغ حداکثر ۲ رقم اعشار دارد.'
  return ''
}

export function fieldError(field, fields) {
  const { name, type, required, validity, files, accept } = field
  const value = field.value.trim()
  const read = key => fields.namedItem(key)?.value ?? ''
  if (type === 'radio') return required && !read(name) ? 'یکی از گزینه‌ها را انتخاب کنید.' : ''
  if (name === 'terms' && value.length > 4000) return 'متن قرارداد حداکثر ۴٬۰۰۰ کاراکتر است.'
  if (name === 'amount' || name === 'bid_amount' || name === 'budget') return amountError(value)
  if (name === 'issue_date' && validity.rangeOverflow) return 'تاریخ صدور نمی‌تواند در آینده باشد.'
  if (name === 'issue_date' && validity.badInput) return 'تاریخ صدور معتبر نیست.'
  if (validity.badInput) return 'یک عدد معتبر وارد کنید.'
  if (name === 'result_url' && !value && !fields.namedItem('attachment')?.files.length) return 'لینک خروجی را وارد کنید یا فایل تحویل را پیوست کنید.'
  if (name === 'content' && !value && !fields.namedItem('attachment')?.files.length) return 'متن پیام را بنویسید یا یک فایل پیوست کنید.'
  if (!value) return required ? 'تکمیل این فیلد الزامی است.' : ''
  if (type === 'file' && files.length) {
    const file = files[0]
    const limit = Number(field.dataset?.maxMb) || (name === 'attachment' ? 20 : 5)
    if (!file.size || file.size > limit * 1024 * 1024) return 'فایل نباید خالی یا بزرگ‌تر از ' + fa(limit) + ' مگابایت باشد.'
    if (accept && !accept.split(',').some(ext => file.name.toLowerCase().endsWith(ext))) return 'فرمت‌های مجاز عبارت‌اند از ' + accept.replaceAll('.', '').replaceAll(',', '، ')
  }
  if (name === 'duration' || name === 'estimated_duration') {
    if (!/^-?\d+$/.test(digits(value))) return 'مدت انجام را به تعداد روز کامل وارد کنید.'
    if (Number(digits(value)) < 1) return 'مدت انجام باید حداقل ۱ روز باشد.'
    if (name === 'duration' && Number(digits(value)) > 36500) return 'مدت انجام نباید بیشتر از ۳۶٬۵۰۰ روز باشد.'
    if (Number(digits(value)) > 2147483647) return 'مدت انجام نباید بیشتر از ۲٬۱۴۷٬۴۸۳٬۶۴۷ روز باشد.'
  }
  if (name === 'max_price' && read('min_price') && Number(value) < Number(read('min_price')) && Number(value) >= 0)
    return 'حداکثر مبلغ باید برابر یا بیشتر از حداقل مبلغ باشد.'
  if (name === 'username' && !/^[a-zA-Z0-9_]+$/.test(value)) return 'فقط از حروف انگلیسی، عدد و زیرخط استفاده کنید.'
  if (field.autocomplete === 'new-password') {
    if (name.endsWith('_confirm')) {
      if (value !== read(name.replace('_confirm', '')).trim()) return 'تکرار رمز عبور باید با رمز عبور یکسان باشد.'
    } else if (value.length < 8 || /^\p{L}+$/u.test(value) || /^\p{N}+$/u.test(value)) {
      return 'رمز عبور باید حداقل ۸ کاراکتر داشته باشد. از ترکیب حروف و اعداد استفاده کنید.'
    }
  }
  if (type === 'email' && (validity.typeMismatch || !/@[^@]+\.[^@]+$/.test(value))) return 'ایمیل را به شکل name@example.com وارد کنید.'
  if (type === 'url' && (validity.typeMismatch || !/^https?:\/\//i.test(value))) return 'لینک کامل را وارد کنید، مثلاً https://example.com.'
  if (['min_price', 'max_price'].includes(name) && validity.rangeUnderflow) return 'مبلغ باید صفر یا بیشتر باشد.'
  if (validity.rangeUnderflow) return 'مقدار باید حداقل ' + fa(field.min) + ' باشد.'
  if (validity.rangeOverflow) return 'مقدار باید حداکثر ' + fa(field.max) + ' باشد.'
  if (validity.stepMismatch) return field.step === '1' || !field.step ? 'عدد صحیح و بدون اعشار وارد کنید.' : 'مقدار را با گام ' + fa(field.step) + ' وارد کنید.'
  if (validity.tooShort) return 'حداقل ' + fa(field.minLength) + ' کاراکتر وارد کنید.'
  if (validity.tooLong) return 'حداکثر ' + fa(field.maxLength) + ' کاراکتر وارد کنید.'
  if (!validity.valid) return field.title || 'قالب ورودی درست نیست.'
  return ''
}
