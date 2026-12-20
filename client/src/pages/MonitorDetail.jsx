import { useCallback, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { usePolling } from '../usePolling'
import { duration, ms, pct, timeAgo, INTERVALS } from '../format'
import StatusBadge from '../components/StatusBadge'
import MonitorForm from '../components/MonitorForm'
import LatencyChart from '../components/LatencyChart'

export default function MonitorDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const fetchDetail = useCallback(
    () => Promise.all([api(`/monitors/${id}`), api(`/monitors/${id}/incidents`)]),
    [id]
  )
  const { data, error, reload } = usePolling(fetchDetail, 10000)
  const [editing, setEditing] = useState(false)
  const [actionError, setActionError] = useState('')

  if (error?.status === 404) {
    return (
      <main className="container">
        <p className="alert">Monitor not found.</p>
        <Link to="/">← Back to monitors</Link>
      </main>
    )
  }
  if (!data) return <main className="container"><p className="muted">{error ? error.message : 'Loading…'}</p></main>

  const [{ monitor, stats24h, stats7d, recentChecks }, incidents] = data
  const intervalLabel = INTERVALS.find((i) => i.value === monitor.intervalSec)?.label ?? `${monitor.intervalSec}s`

  async function togglePause() {
    setActionError('')
    try {
      await api(`/monitors/${id}`, { method: 'PATCH', body: { active: !monitor.active } })
      reload()
    } catch (err) {
      setActionError(err.message)
    }
  }

  async function remove() {
    if (!confirm(`Delete "${monitor.name}" and all its history? This cannot be undone.`)) return
    try {
      await api(`/monitors/${id}`, { method: 'DELETE' })
      navigate('/')
    } catch (err) {
      setActionError(err.message)
    }
  }

  return (
    <main className="container">
      <Link to="/" className="muted small">← All monitors</Link>

      <div className="row between wrap">
        <div>
          <h1 className="row">{monitor.name} <StatusBadge monitor={monitor} /></h1>
          <a href={monitor.url} target="_blank" rel="noreferrer" className="url">{monitor.url}</a>
          <p className="muted small">{intervalLabel} · expects HTTP {monitor.expectedStatus} · timeout {monitor.timeoutMs} ms</p>
        </div>
        <div className="row">
          <button className="btn ghost" onClick={() => setEditing((v) => !v)}>{editing ? 'Close' : 'Edit'}</button>
          <button className="btn ghost" onClick={togglePause}>{monitor.active ? 'Pause' : 'Resume'}</button>
          <button className="btn danger" onClick={remove}>Delete</button>
        </div>
      </div>

      {actionError && <p className="alert">{actionError}</p>}
      {editing && <MonitorForm monitor={monitor} onSaved={() => { setEditing(false); reload() }} onCancel={() => setEditing(false)} />}

      <div className="panel stats">
        <Stat label="Uptime 24h" value={pct(stats24h.uptime)} hint={`${stats24h.up} of ${stats24h.total} checks`} />
        <Stat label="Uptime 7d" value={pct(stats7d.uptime)} hint={`${stats7d.up} of ${stats7d.total} checks`} />
        <Stat label="Avg latency 24h" value={ms(stats24h.avgLatencyMs)} />
        <Stat label="Last check" value={timeAgo(monitor.lastCheckedAt)} hint={monitor.consecutiveFailures ? `${monitor.consecutiveFailures} failed in a row` : undefined} />
      </div>

      <section className="panel section">
        <h2>Response time</h2>
        <p className="muted small">Last {recentChecks.length} checks. Red dots are failed checks.</p>
        <LatencyChart checks={recentChecks} />
      </section>

      <section className="panel section">
        <h2>Incidents</h2>
        {incidents.length === 0 ? (
          <p className="muted">No downtime recorded.</p>
        ) : (
          <table>
            <thead>
              <tr><th>Started</th><th>Duration</th><th>Cause</th></tr>
            </thead>
            <tbody>
              {incidents.map((i) => (
                <tr key={i._id}>
                  <td>{new Date(i.startedAt).toLocaleString()}</td>
                  <td>{i.endedAt ? duration(i.durationMs) : <span className="text-down">Ongoing</span>}</td>
                  <td className="muted">{i.cause}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  )
}

function Stat({ label, value, hint }) {
  return (
    <div className="stat">
      <span className="muted small">{label}</span>
      <b className="num">{value}</b>
      {hint && <span className="muted small">{hint}</span>}
    </div>
  )
}
