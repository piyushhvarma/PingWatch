const BASE = import.meta.env.VITE_API_URL || ''

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message)
    this.status = status
    this.details = details
  }
}

// Single place for every API call: adds the token, unwraps { success, data }, turns failures into ApiError.
export async function api(path, { method = 'GET', body } = {}) {
  const token = localStorage.getItem('token')
  let res
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method,
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
    })
  } catch {
    throw new ApiError('Cannot reach the server. Is the API running?', 0)
  }

  const json = await res.json().catch(() => null)

  if (res.status === 401 && token) {
    localStorage.removeItem('token')
    window.dispatchEvent(new Event('auth:logout'))
  }
  if (!res.ok || !json?.success) {
    throw new ApiError(json?.error?.message || `Request failed (${res.status})`, res.status, json?.error?.details)
  }
  return json.data
}

// Turns server validation details into { field: message } for showing next to inputs.
export const fieldErrors = (err) =>
  Object.fromEntries((err?.details || []).map((d) => [d.field, d.message]))
