import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { usePolling } from '../usePolling'
import { ms, pct, timeAgo } from '../format'
import StatusBadge from '../components/StatusBadge'
import MonitorForm from '../components/MonitorForm'

export default function Dashboard() {
  const fetchMonitors = useCallback(() => api('/monitors'), [])
  const { data: monitors, error, reload } = usePolling(fetchMonitors, 10000)
  const [adding, setAdding] = useState(false)

  const down = monitors?.filter((m) => m.active && m.status === 'down').length ?? 0

  return (
    <main className="container">
      <div className="row between">
        <div>
          <h1>Monitors</h1>
          {monitors && (
            <p className="muted">
              {monitors.length} monitor{monitors.length === 1 ? '' : 's'}
              {down > 0 && <span className="text-down"> · {down} down</span>}
            </p>
          )}
        </div>
        {!adding && <button className="btn" onClick={() => setAdding(true)}>+ Add monitor</button>}
      </div>

      {adding && (
        <MonitorForm
          onSaved={() => { setAdding(false); reload() }}
          onCancel={() => setAdding(false)}
        />
      )}

      {error && <p className="alert">{error.message}</p>}
      {!monitors && !error && <p className="muted">Loading…</p>}

      {monitors?.length === 0 && !adding && (
        <div className="card empty">
          <h2>No monitors yet</h2>
          <p className="muted">Add a URL and PingWatch will check it on a schedule and alert you when it goes down.</p>
          <button className="btn" onClick={() => setAdding(true)}>Add your first monitor</button>
        </div>
      )}

      <div className="cards">
        {monitors?.map((m) => (
          <Link key={m._id} to={`/monitors/${m._id}`} className={`card monitor ${m.active ? m.status : 'paused'}`}>
            <div className="row between">
              <strong className="truncate">{m.name}</strong>
              <StatusBadge monitor={m} />
            </div>
            <p className="muted truncate small">{m.url}</p>
            <div className="mini-stats">
              <div><span>Uptime 24h</span><b>{pct(m.stats24h.uptime)}</b></div>
              <div><span>Latency</span><b>{ms(m.lastLatencyMs)}</b></div>
              <div><span>Checked</span><b>{timeAgo(m.lastCheckedAt)}</b></div>
            </div>
          </Link>
        ))}
      </div>
    </main>
  )
}
