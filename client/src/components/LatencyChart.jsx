import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from 'recharts'

const time = (d) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

export default function LatencyChart({ checks }) {
  if (!checks.length) return <p className="muted">No checks yet. The first one runs within a few seconds.</p>

  const data = checks.map((c) => ({
    t: c.createdAt,
    latency: c.ok ? c.latencyMs : null,
    failed: c.ok ? null : 0,
  }))

  return (
    <div style={{ width: '100%', height: 260 }}>
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 10, right: 10, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="t" tickFormatter={time} minTickGap={40} stroke="var(--muted)" fontSize={12} />
          <YAxis unit=" ms" width={70} stroke="var(--muted)" fontSize={12} />
          <Tooltip
            labelFormatter={(d) => new Date(d).toLocaleString()}
            formatter={(v, name) => (name === 'failed' ? ['failed', 'Check'] : [`${v} ms`, 'Latency'])}
            contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8 }}
          />
          <Line type="monotone" dataKey="latency" stroke="var(--accent)" dot={false} strokeWidth={2} connectNulls={false} isAnimationActive={false} />
          <Scatter dataKey="failed" fill="var(--down)" isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
