const common = new Set([
  '12345678', 'password', 'password123', 'qwerty123', '11111111',
  'admin123', '123456789', 'letmein123', 'pass1234',
])

export function passwordStrength(input) {
  if (!input) return null
  const value = input.trim()
  const length = Array.from(value).length
  if (length < 8 || common.has(value.toLowerCase()) ||
      !/\p{L}/u.test(value) || !/\p{Nd}/u.test(value)) return 'weak'

  const mixedCase = /\p{Lu}/u.test(value) && /\p{Ll}/u.test(value)
  return length >= 12 || mixedCase || /[\p{P}\p{S}]/u.test(value) ? 'strong' : 'medium'
}
