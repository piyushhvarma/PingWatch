import { useState } from 'react'
import { api, fieldErrors } from '../api'
import { useAuth } from '../AuthContext'

export default function Login() {
  const { signIn } = useAuth()
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const isRegister = mode === 'register'
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    setFormError('')
    try {
      const body = isRegister ? form : { email: form.email, password: form.password }
      signIn(await api(`/auth/${mode}`, { method: 'POST', body }))
    } catch (err) {
      setErrors(fieldErrors(err))
      setFormError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-wrap">
      <form className="panel form auth" onSubmit={submit} noValidate>
        <p className="wordmark">PingWatch</p>
        <h1>{isRegister ? 'Create an account' : 'Log in'}</h1>
        <p className="muted">Uptime checks and outage alerts for your sites and APIs.</p>
        {formError && <p className="alert">{formError}</p>}

        {isRegister && (
          <label className="field">
            <span>Name</span>
            <input value={form.name} onChange={set('name')} autoComplete="name" />
            {errors.name && <small className="error">{errors.name}</small>}
          </label>
        )}
        <label className="field">
          <span>Email</span>
          <input type="email" value={form.email} onChange={set('email')} autoComplete="email" />
          {errors.email && <small className="error">{errors.email}</small>}
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            value={form.password}
            onChange={set('password')}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
          />
          {errors.password && <small className="error">{errors.password}</small>}
        </label>

        <button className="btn full" disabled={busy}>{busy ? 'Please wait…' : isRegister ? 'Sign up' : 'Log in'}</button>
        <button type="button" className="link" onClick={() => { setMode(isRegister ? 'login' : 'register'); setErrors({}); setFormError('') }}>
          {isRegister ? 'Already have an account? Log in' : 'New here? Create an account'}
        </button>
      </form>
    </div>
  )
}
