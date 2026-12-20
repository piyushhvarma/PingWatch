export default function StatusBadge({ monitor }) {
  const status = monitor.active ? monitor.status : 'paused'
  const label = { up: 'Up', down: 'Down', pending: 'Pending', paused: 'Paused' }[status]
  return (
    <span className={`badge badge-${status}`}>
      <span className="dot" aria-hidden="true" />
      {label}
    </span>
  )
}
