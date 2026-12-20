import { useState } from 'react'
import { api, fieldErrors } from '../api'
import { INTERVALS } from '../format'

const EMPTY = { name: '', url: 'https://', intervalSec: 60, expectedStatus: 200, timeoutMs: 10000, webhookUrl: '' }

// Used both to create a monitor and to edit one (when `monitor` is passed).
export default function MonitorForm({ monitor, onSaved, onCancel }) {
  const [form, setForm] = useState(() => (monitor ? { ...EMPTY, ...monitor, webhookUrl: monitor.webhookUrl || '' } : EMPTY))
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const set = (key, cast = String) => (e) => setForm((f) => ({ ...f, [key]: cast(e.target.value) }))

  async function submit(e) {
    e.preventDefault()
    setSaving(true)
    setErrors({})
    setFormError('')
    const body = {
      name: form.name,
      url: form.url,
      intervalSec: form.intervalSec,
      expectedStatus: form.expectedStatus,
      timeoutMs: form.timeoutMs,
      webhookUrl: form.webhookUrl.trim(),
    }
    try {
      const saved = monitor
        ? await api(`/monitors/${monitor._id}`, { method: 'PATCH', body })
        : await api('/monitors', { method: 'POST', body })
      onSaved(saved)
    } catch (err) {
      setErrors(fieldErrors(err))
      setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="panel form section" onSubmit={submit} noValidate>
      <h2>{monitor ? 'Edit monitor' : 'Add a monitor'}</h2>
      {formError && <p className="alert">{formError}</p>}

      <div className="grid2">
        <Field label="Name" error={errors.name}>
          <input value={form.name} onChange={set('name')} placeholder="My portfolio" required />
        </Field>
        <Field label="URL" error={errors.url}>
          <input value={form.url} onChange={set('url')} placeholder="https://example.com" required />
        </Field>
        <Field label="Check interval" error={errors.intervalSec}>
          <select value={form.intervalSec} onChange={set('intervalSec', Number)}>
            {INTERVALS.map((i) => (
              <option key={i.value} value={i.value}>{i.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Expected status code" error={errors.expectedStatus}>
          <input type="number" value={form.expectedStatus} onChange={set('expectedStatus', Number)} min="100" max="599" />
        </Field>
        <Field label="Timeout (ms)" error={errors.timeoutMs}>
          <input type="number" value={form.timeoutMs} onChange={set('timeoutMs', Number)} min="1000" max="30000" step="500" />
        </Field>
        <Field label="Discord or Slack webhook (optional)" error={errors.webhookUrl}>
          <input value={form.webhookUrl} onChange={set('webhookUrl')} placeholder="https://discord.com/api/webhooks/..." />
        </Field>
      </div>

      <div className="row end">
        {onCancel && <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>}
        <button className="btn" disabled={saving}>{saving ? 'Saving…' : monitor ? 'Save changes' : 'Start monitoring'}</button>
      </div>
    </form>
  )
}

function Field({ label, error, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {error && <small className="error">{error}</small>}
    </label>
  )
}
