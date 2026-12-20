// One small bar per recent check: green if it passed, red if it failed.
// Empty grey slots fill the left side until a new monitor has enough history.
const SLOTS = 30

export default function CheckBars({ checks = [] }) {
  const empty = Math.max(0, SLOTS - checks.length)

  return (
    <div className="bars" aria-label={`Last ${checks.length} checks`}>
      {Array.from({ length: empty }, (_, i) => (
        <span key={`empty-${i}`} className="bar" />
      ))}
      {checks.map((c) => (
        <span
          key={c._id}
          className={`bar ${c.ok ? 'bar-ok' : 'bar-fail'}`}
          title={`${c.ok ? 'OK' : 'Failed'} · ${new Date(c.createdAt).toLocaleTimeString()}`}
        />
      ))}
    </div>
  )
}
