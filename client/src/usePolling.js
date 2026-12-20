import { useCallback, useEffect, useState } from 'react'

// Loads data now and then every `ms`, so the dashboard stays live without a page refresh.
export function usePolling(fetcher, ms = 15000) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  const reload = useCallback(async () => {
    try {
      setData(await fetcher())
      setError(null)
    } catch (err) {
      setError(err)
    }
  }, [fetcher])

  useEffect(() => {
    reload()
    const id = setInterval(reload, ms)
    return () => clearInterval(id)
  }, [reload, ms])

  return { data, error, reload }
}
