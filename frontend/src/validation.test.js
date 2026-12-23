import test from 'node:test'
import assert from 'node:assert/strict'
import { amountError, cleanAmount, fieldError } from './validation.js'

function check(name, value, props = {}, siblings = {}) {
  return fieldError({ name, value, validity: { valid: true }, ...props }, { namedItem: key => siblings[key] })
}

test('project prices must exceed 1000 and preserve two decimal places', () => {
  for (const value of ['-200', '۰', '۱٬۰۰۰', '1000.00']) {
    assert.match(amountError(value), /بیشتر از ۱٬۰۰۰/)
  }
  for (const value of ['1000.01', '۱٬۲۰۰٫۰۵', '٢٥٠٠', '9,999,999,999.99']) assert.equal(amountError(value), '')
  assert.equal(cleanAmount('۱٬۲۰۰٫۰۵'), '1200.05')
  assert.match(amountError('1001.001'), /اعشار/)
  assert.match(amountError('10000000000'), /۱۰ رقم/)
  for (const value of ['', '1,23,45', '2e6', 'NaN']) assert.ok(amountError(value))
})

test('contract values validate localized amounts, whole days and terms', () => {
  assert.ok(check('amount', '۱۰۰۰'))
  assert.equal(check('amount', '۲٬۵۰۰'), '')
  assert.ok(check('duration', '۳۶۵۰۱'))
  assert.equal(check('duration', '۸'), '')
  assert.ok(check('terms', ' '.repeat(3), { required: true }))
  assert.ok(check('terms', 'a'.repeat(4001)))
})

test('duration accepts optional whole positive days', () => {
  for (const value of ['0', '-۱', '2.5', '2147483648']) assert.ok(check('estimated_duration', value))
  for (const value of ['', '۱', '365']) assert.equal(check('estimated_duration', value), '')
})

test('certificate date and credential links', () => {
  assert.match(check('issue_date', '2999-01-01', { validity: { rangeOverflow: true } }), /آینده/)
  assert.ok(check('credential_url', 'ftp://example.com', { type: 'url' }))
  assert.equal(check('credential_url', '', { type: 'url' }), '')
})

test('required, related and optional form fields give specific errors', () => {
  assert.match(check('title', '  ', { required: true }), /الزامی/)
  assert.match(check('max_price', '2000', {}, { min_price: { value: '3000' } }), /حداقل/)
  assert.match(check('email', 'a@b', { type: 'email' }), /ایمیل/)
  assert.match(check('password_confirm', 'bad', { autocomplete: 'new-password' }, { password: { value: 'new12345' } }), /یکسان/)
  assert.match(check('result_url', 'ftp://example.com', { type: 'url' }), /لینک کامل/)
  assert.match(check('result_url', ''), /لینک خروجی/)
  assert.equal(check('result_url', '', {}, { attachment: { files: [{}] } }), '')
  assert.match(check('content', '  '), /پیوست/)
  assert.equal(check('content', '', {}, { attachment: { files: [{}] } }), '')
  assert.match(check('file', 'a.jpg', { type: 'file', files: [{ size: 6000000 }] }), /۵ مگابایت/)
})
