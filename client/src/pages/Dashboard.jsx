import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { usePolling } from '../usePolling'
import { ms, pct, timeAgo } from '../format'
import StatusBadge from '../components/StatusBadge'
import MonitorForm from '../components/MonitorForm'
import CheckBars from '../components/CheckBars'

export default function Dashboard() {
  const fetchMonitors = useCallback(() => api('/monitors'), [])
  const { data: monitors, error, reload } = usePolling(fetchMonitors, 10000)
  const [adding, setAdding] = useState(false)

  return (
    <main className="container">
      <div className="page-head">
        <h1>Monitors</h1>
        {!adding && <button className="btn" onClick={() => setAdding(true)}>Add monitor</button>}
      </div>

      {adding && (
        <MonitorForm
          onSaved={() => { setAdding(false); reload() }}
          onCancel={() => setAdding(false)}
        />
      )}

      {error && <p className="alert">{error.message}</p>}
      {!monitors && !error && <p className="muted">Loading…</p>}

      {monitors?.length > 0 && <Summary monitors={monitors} />}

      {monitors?.length === 0 && !adding && (
        <div className="panel empty">
          <h2>No monitors yet</h2>
          <p className="muted">Add a URL and PingWatch will check it on a schedule and alert you when it goes down.</p>
          <button className="btn" onClick={() => setAdding(true)}>Add your first monitor</button>
        </div>
      )}

      {monitors?.length > 0 && (
        <div className="panel list">
          <div className="list-row list-head">
            <span>Monitor</span>
            <span className="hide-sm">Last 30 checks</span>
            <span className="num">Uptime 24h</span>
            <span className="num hide-sm">Latency</span>
            <span className="num hide-sm">Checked</span>
          </div>

          {monitors.map((m) => (
            <Link key={m._id} to={`/monitors/${m._id}`} className="list-row">
              <div className="name-cell">
                <div className="name-line">
                  <strong className="truncate">{m.name}</strong>
                  <StatusBadge monitor={m} />
                </div>
                <span className="url truncate">{m.url}</span>
              </div>
              <div className="hide-sm"><CheckBars checks={m.recentChecks} /></div>
              <span className="num">{pct(m.stats24h.uptime)}</span>
              <span className="num hide-sm">{ms(m.lastLatencyMs)}</span>
              <span className="num muted hide-sm">{timeAgo(m.lastCheckedAt)}</span>
            </Link>
          ))}
        </div>
      )}
    </main>
  )
}

// The one-line status at the top: green when everything is up, red when anything is down.
function Summary({ monitors }) {
  const active = monitors.filter((m) => m.active)
  const down = active.filter((m) => m.status === 'down').length
  const up = active.filter((m) => m.status === 'up').length
  const paused = monitors.length - active.length

  let tone = 'ok'
  let message = 'All monitors are up'
  if (down > 0) {
    tone = 'bad'
    message = `${down} ${down === 1 ? 'monitor is' : 'monitors are'} down`
  } else if (up < active.length) {
    tone = 'wait'
    message = 'Waiting for first checks'
  }

  return (
    <div className={`summary summary-${tone}`}>
      <strong>{message}</strong>
      <span className="muted">
        {up} up · {down} down{paused > 0 && ` · ${paused} paused`}
      </span>
    </div>
  )
}
