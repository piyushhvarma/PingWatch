export function timeAgo(date) {
  if (!date) return 'never'
  const sec = Math.round((Date.now() - new Date(date)) / 1000)
  if (sec < 60) return `${sec}s ago`
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`
  return `${Math.floor(sec / 86400)}d ago`
}

export function duration(ms) {
  if (ms == null) return 'ongoing'
  const min = Math.round(ms / 60000)
  if (min < 1) return '< 1 min'
  if (min < 60) return `${min} min`
  return `${Math.floor(min / 60)} h ${min % 60} min`
}

export const pct = (v) => (v == null ? '—' : `${v}%`)
export const ms = (v) => (v == null ? '—' : `${v} ms`)

export const INTERVALS = [
  { value: 30, label: 'Every 30 seconds' },
  { value: 60, label: 'Every minute' },
  { value: 300, label: 'Every 5 minutes' },
  { value: 600, label: 'Every 10 minutes' },
]
