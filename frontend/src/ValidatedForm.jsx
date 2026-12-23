import { createContext, useContext, useId, useState } from 'react'
import { fieldError } from './validation'

const Validation = createContext(null)

export function FieldError({ name }) {
  const { errors, id } = useContext(Validation)
  const message = errors[name]?.[0]
  return message ? <span id={id + name} role="alert" className={name === '__all__' ? 'feedback-error block' : 'field-error'}>{message}</span> : null
}

export function Control({ as: Tag = 'input', name, separateError, ...props }) {
  const { errors, id } = useContext(Validation)
  const invalid = !!errors[name]?.length
  return <>
    <Tag {...props} name={name} aria-invalid={invalid} aria-describedby={invalid ? id + name : undefined}/>
    {!separateError && <FieldError name={name}/>}
  </>
}

const related = { min_price: 'max_price', password: 'password_confirm', new_password: 'new_password_confirm', attachment: 'content' }

export default function ValidatedForm({ onSubmit, onChange, children, errorState, ...props }) {
  const id = useId()
  const localState = useState({})
  const [errors, setErrors] = errorState ?? localState

  function check(event) {
    const field = event.target
    if (!field.name || !field.willValidate) return
    if (event.type === 'blur' && errors[field.name]) return
    const fields = event.currentTarget.elements
    const other = field.name === 'attachment' && fields.namedItem('result_url') ||
      (related[field.name] && fields.namedItem(related[field.name]))
    const checks = [[field.name, fieldError(field, fields)]]
    if (other && (other.value || errors[other.name])) checks.push([other.name, fieldError(other, fields)])
    setErrors(current => {
      const next = { ...current }
      if (event.type === 'change') delete next.__all__
      for (const [name, message] of checks) {
        if (message) next[name] = [message]
        else delete next[name]
      }
      return next
    })
  }

  function submit(event) {
    event.preventDefault()
    const issues = {}
    const fields = event.currentTarget.elements
    let first
    for (const field of fields) {
      if (!field.name || !field.willValidate) continue
      const message = fieldError(field, fields)
      if (message) {
        issues[field.name] = [message]
        first ??= field
      }
    }
    setErrors(issues)
    if (first) first.focus()
    else onSubmit(event, setErrors)
  }

  return <Validation.Provider value={{ id, errors }}>
    <form {...props} noValidate onSubmit={submit} onBlur={check} onChange={event => {
      check(event)
      onChange?.(event)
    }}>
      {children}
    </form>
  </Validation.Provider>
}
