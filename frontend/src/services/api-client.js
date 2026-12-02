import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

// The ONE place HTTP calls go through.
// Defaults to '/api/v1' which proxies locally via Vite and routes same-origin in staging/production.
const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api/v1'

function getCsrfToken() {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(/(?:^|;\s*)wise_csrf_token=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

export class ApiError extends Error {
  constructor(status, code, message, fields = {}) {
    super(message)
    this.status = status
    this.code = code
    this.fields = fields
  }
}

export async function apiClient(path, { method = 'GET', body, headers = {}, signal } = {}) {
  let response
  const csrf = getCsrfToken()
  const defaultHeaders = {
    ...(body ? { 'Content-Type': 'application/json' } : {}),
    ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
    ...headers,
  }

  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      signal,
      credentials: 'include', // auth lives in an HttpOnly cookie set by Express
      headers: defaultHeaders,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch (err) {
    if (err.name === 'AbortError') throw err
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server. Check your connection and retry.')
  }

  // Signing in, out or up changes whose data this is: forget every saved screen.
  if (method === 'POST' && path.startsWith('/auth/')) clearApiCache()

  if (response.status === 204) return null

  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const e = payload?.error ?? {}
    throw new ApiError(response.status, e.code ?? 'UNKNOWN', e.message ?? 'Something went wrong.', e.fields)
  }
  return payload
}

// Backend endpoints (guide §10).

export const laundryApi = {
  // auth
  login: (body) => apiClient('/auth/login', { method: 'POST', body }),
  register: (body) => apiClient('/auth/register', { method: 'POST', body }),
  googleSignIn: (body) => apiClient('/auth/google', { method: 'POST', body }),
  requestOtp: (body) => apiClient('/auth/otp/request', { method: 'POST', body }),
  verifyOtp: (body) => apiClient('/auth/otp/verify', { method: 'POST', body }),
  requestEmailCode: (body) => apiClient('/auth/email/request', { method: 'POST', body }),
  verifyEmailCode: (body) => apiClient('/auth/email/verify', { method: 'POST', body }),
  checkSignupCode: (body) => apiClient('/auth/signup/check-code', { method: 'POST', body }),
  forgotPassword: (body) => apiClient('/auth/forgot-password', { method: 'POST', body }),
  resetPassword: (body) => apiClient('/auth/reset-password', { method: 'POST', body }),
  logout: () => apiClient('/auth/logout', { method: 'POST' }),
  me: () => apiClient('/auth/me'),
  updateMe: (body) => apiClient('/users/me', { method: 'PATCH', body }),

  // catalogue
  listServices: () => apiClient('/services'),
  listItems: () => apiClient('/catalog/items'),
  checkArea: ({ lat, lng }) => apiClient('/catalog/area-check', { method: 'POST', body: { lat, lng } }),
  myBag: () => apiClient('/bags/mine'),
  checkBag: (code) => apiClient('/bags/check', { method: 'POST', body: { code } }),
  linkBag: (code) => apiClient('/bags/link', { method: 'POST', body: { code } }),

  // addresses
  listAddresses: () => apiClient('/addresses'),
  createAddress: (body) => apiClient('/addresses', { method: 'POST', body }),
  updateAddress: (id, body) => apiClient(`/addresses/${id}`, { method: 'PATCH', body }),
  deleteAddress: (id) => apiClient(`/addresses/${id}`, { method: 'DELETE' }),
  reverseGeocode: (body) => apiClient('/addresses/reverse-geocode', { method: 'POST', body }),
  geocodeAddress: (body) => apiClient('/addresses/geocode', { method: 'POST', body }),

  // orders
  createOrder: (body, idempotencyKey) =>
    apiClient('/orders', { method: 'POST', body, headers: { 'Idempotency-Key': idempotencyKey } }),
  listOrders: ({ status = 'all', page = 1, pageSize = 10 } = {}) =>
    apiClient(`/orders?status=${status}&page=${page}&pageSize=${pageSize}`),
  getOrder: (id) => apiClient(`/orders/${id}`),
  staffDashboard: (day) => apiClient(`/staff/dashboard${day ? `?day=${encodeURIComponent(day)}` : ''}`),
  staffRun: (day) => apiClient(`/staff/run${day ? `?day=${encodeURIComponent(day)}` : ''}`),
  staffWorkList: (day) => apiClient(`/staff/work${day ? `?day=${encodeURIComponent(day)}` : ''}`),
  staffAdvanceStatus: (id, from, extra) => apiClient(`/staff/orders/${encodeURIComponent(id)}/status`, { method: 'POST', body: { from, ...extra } }),
  staffRiders: () => apiClient('/staff/riders'),
  staffAssignRider: (id, riderId) => apiClient(`/staff/orders/${encodeURIComponent(id)}/rider`, { method: 'POST', body: { riderId } }),
  staffTeam: () => apiClient('/staff/team'),
  staffSetRole: (body) => apiClient('/staff/team', { method: 'POST', body }),
  staffServices: () => apiClient('/staff/services'),
  staffCreateService: (body) => apiClient('/staff/services', { method: 'POST', body }),
  staffUpdateService: (id, body) => apiClient(`/staff/services/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
  staffGetOrder: (id) => apiClient(`/staff/orders/${encodeURIComponent(id)}`),
  staffSaveBill: (id, body) => apiClient(`/staff/orders/${encodeURIComponent(id)}/bill`, { method: 'POST', body }),
  cancelOrder: (id, body) => apiClient(`/orders/${id}/cancel`, { method: 'POST', body }),
  rescheduleOrder: (id, body) => apiClient(`/orders/${id}/reschedule`, { method: 'POST', body }),
  getTracking: (id, signal) => apiClient(`/orders/${id}/tracking`, { signal }),
  setExpress: (id, body) => apiClient(`/orders/${id}/express`, { method: 'POST', body }),
  markPaid: (id, body) => apiClient(`/orders/${id}/pay`, { method: 'POST', body }),
  staffSetPayment: (id, status, method) => apiClient(`/staff/orders/${encodeURIComponent(id)}/payment`, { method: 'POST', body: { status, method } }),
  submitFeedback: (id, body) => apiClient(`/orders/${id}/feedback`, { method: 'POST', body }),

  // updates feed (built from order status changes)
  // Delivery partner portal
  riderToday: () => apiClient('/rider/today'),
  riderPickups: () => apiClient('/rider/pickups'),
  riderDrop: () => apiClient('/rider/pickups/drop', { method: 'POST' }),
  riderDeliveries: () => apiClient('/rider/deliveries'),
  riderStartDeliveries: (bagCodes) => apiClient('/rider/deliveries/start', { method: 'POST', body: { bagCodes } }),
  riderHistory: () => apiClient('/rider/history'),
  riderStop: (ref) => apiClient(`/rider/stops/${encodeURIComponent(ref)}`),
  riderPickup: (ref, body) => apiClient(`/rider/stops/${encodeURIComponent(ref)}/pickup`, { method: 'POST', body }),
  riderPayment: (ref, method) => apiClient(`/rider/stops/${encodeURIComponent(ref)}/payment`, { method: 'POST', body: { method } }),
  riderDeliver: (ref, qr) => apiClient(`/rider/stops/${encodeURIComponent(ref)}/deliver`, { method: 'POST', body: { qr } }),

  // Laundry portal (admins may pick the laundry; see laundryQuery)
  laundryToday: () => apiClient(`/laundry/today${laundryQuery()}`),
  laundryRiders: () => apiClient(`/laundry/riders${laundryQuery()}`),
  laundryInviteRider: (email) => apiClient(`/laundry/riders/invite${laundryQuery()}`, { method: 'POST', body: { email } }),
  laundryCancelInvite: (id) => apiClient(`/laundry/riders/invites/${id}${laundryQuery()}`, { method: 'DELETE' }),
  laundryRemoveRider: (id) => apiClient(`/laundry/riders/${id}${laundryQuery()}`, { method: 'DELETE' }),
  laundryPickups: () => apiClient(`/laundry/pickups${laundryQuery()}`),
  laundryAssign: (body) => apiClient(`/laundry/assign${laundryQuery()}`, { method: 'POST', body }),
  laundryIntakeScan: (code) => apiClient(`/laundry/intake/scan${laundryQuery()}`, { method: 'POST', body: { code } }),
  laundryIntake: (ref, body) => apiClient(`/laundry/intake/${encodeURIComponent(ref)}${laundryQuery()}`, { method: 'POST', body }),
  laundryProcess: () => apiClient(`/laundry/process${laundryQuery()}`),
  laundryMove: (ref, from) => apiClient(`/laundry/process/${encodeURIComponent(ref)}${laundryQuery()}`, { method: 'POST', body: { from } }),
  laundryDispatch: () => apiClient(`/laundry/dispatch${laundryQuery()}`),
  laundryHistory: () => apiClient(`/laundry/history${laundryQuery()}`),

  // Admin portal
  adminOverview: () => apiClient('/admin/overview'),
  adminOrders: (params = {}) => apiClient(`/admin/orders?${new URLSearchParams(Object.entries(params).filter(([, v]) => v))}`),
  adminOrder: (ref) => apiClient(`/admin/orders/${encodeURIComponent(ref)}`),
  adminMoveOrder: (ref, laundryId) => apiClient(`/admin/orders/${encodeURIComponent(ref)}/move`, { method: 'POST', body: { laundryId } }),
  adminAlerts: () => apiClient('/admin/alerts'),
  adminResolve: (ref) => apiClient(`/admin/alerts/${encodeURIComponent(ref)}/resolve`, { method: 'POST' }),
  adminLaundries: () => apiClient('/admin/laundries'),
  adminSaveLaundry: (id, body) => apiClient(id ? `/admin/laundries/${id}` : '/admin/laundries', { method: id ? 'PATCH' : 'POST', body }),
  adminTeam: () => apiClient('/admin/team'),
  adminInvite: (body) => apiClient('/admin/team/invites', { method: 'POST', body }),
  adminCancelInvite: (id) => apiClient(`/admin/team/invites/${id}`, { method: 'DELETE' }),
  adminUpdateMember: (id, body) => apiClient(`/admin/team/${id}`, { method: 'PATCH', body }),
  adminRemoveMember: (id) => apiClient(`/admin/team/${id}`, { method: 'DELETE' }),
  adminBags: (params = {}) => apiClient(`/admin/bags?${new URLSearchParams(Object.entries(params).filter(([, v]) => v))}`),
  adminAddBags: (from, to) => apiClient('/admin/bags', { method: 'POST', body: { from, to } }),
  adminLostBag: (code) => apiClient(`/admin/bags/${encodeURIComponent(code)}/lost`, { method: 'POST' }),
  adminItems: () => apiClient('/admin/items'),
  adminSaveItem: (id, body) => apiClient(id ? `/admin/items/${id}` : '/admin/items', { method: id ? 'PATCH' : 'POST', body }),
  adminPayments: (status) => apiClient(`/admin/payments${status ? `?status=${status}` : ''}`),
  adminSettings: () => apiClient('/admin/settings'),
  adminSaveSettings: (body) => apiClient('/admin/settings', { method: 'PUT', body }),
  adminActivity: (page = 1) => apiClient(`/admin/activity?page=${page}`),

  listNotifications: () => apiClient('/notifications'),
  markNotificationsSeen: () => apiClient('/notifications/seen', { method: 'POST' }),

  // web push
  pushKey: () => apiClient('/push/key'),
  pushSubscribe: (subscription) => apiClient('/push/subscribe', { method: 'POST', body: { subscription } }),
  pushUnsubscribe: (endpoint) => apiClient('/push/unsubscribe', { method: 'POST', body: { endpoint } }),
}

export const api = laundryApi

/** Admins can open any laundry's portal; the choice lives for this browser tab. */
const LAUNDRY_KEY = 'wl_laundry'
export const chosenLaundry = () => sessionStorage.getItem(LAUNDRY_KEY)
export const chooseLaundry = (id) => (id ? sessionStorage.setItem(LAUNDRY_KEY, id) : sessionStorage.removeItem(LAUNDRY_KEY))
function laundryQuery() {
  const id = chosenLaundry()
  return id ? `?laundryId=${encodeURIComponent(id)}` : ''
}

/** Address of an order's proof photo: kind is 'pickup' (rider at the door) or 'scale' (laundry). */
export const orderPhotoUrl = (id, kind) => `${BASE_URL}/orders/${encodeURIComponent(id)}/photos/${kind}`

/** Fetch an order's PDF invoice and save it to the device. Throws ApiError on failure. */
export async function downloadInvoice(id, reference) {
  const res = await fetch(`${BASE_URL}/orders/${encodeURIComponent(id)}/invoice`, { credentials: 'include' })
  if (!res.ok) {
    const payload = await res.json().catch(() => null)
    const e = payload?.error ?? {}
    throw new ApiError(res.status, e.code ?? 'UNKNOWN', e.message ?? 'Could not download the invoice.', e.fields)
  }
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `invoice-${reference || id}.pdf`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

// Last answer for each screen's data, kept in memory for this tab. Opening a screen you've
// seen before shows it at once while fresh data loads quietly in the background.
// Cleared on log in / log out so one person never sees another's data.
const apiCache = new Map()
const MAX_CACHED = 60
export function clearApiCache() {
  apiCache.clear()
}

function cacheKey(fetcher, deps) {
  let laundry = ''
  try { laundry = sessionStorage.getItem('wl_laundry') || '' } catch { /* storage blocked */ }
  return `${fetcher.toString()}|${JSON.stringify(deps)}|${laundry}`
}

function remember(key, value) {
  apiCache.delete(key)
  apiCache.set(key, value)
  if (apiCache.size > MAX_CACHED) apiCache.delete(apiCache.keys().next().value)
}

/**
 * Small data hook: { data, meta, error, loading, reload } for any api.* call.
 * Shows the last copy straight away (if any) and refreshes in the background. Also
 * refreshes quietly when you come back to the tab or your internet comes back.
 */
export function useApi(fetcher, deps = []) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const key = useMemo(() => cacheKey(fetcher, deps), deps)
  const [state, setState] = useState(() => {
    const hit = apiCache.get(key)
    return hit ? { ...hit, error: null, loading: false } : { data: null, meta: null, error: null, loading: true }
  })
  const latest = useRef(0)

  const load = useCallback(async ({ silent = false } = {}) => {
    const id = ++latest.current
    const hit = apiCache.get(key)
    if (hit) setState({ ...hit, error: null, loading: false })
    else if (!silent) setState((s) => ({ ...s, loading: true, error: null }))
    try {
      const res = await fetcher()
      const fresh = { data: res?.data ?? null, meta: res?.meta ?? null }
      remember(key, fresh)
      if (id === latest.current) setState({ ...fresh, error: null, loading: false })
    } catch (error) {
      if (error?.name === 'AbortError') return
      // Keep showing the last copy if we have one; only show the error when there's nothing.
      if (id === latest.current) setState((s) => (s.data != null && hit ? { ...s, loading: false } : { ...s, error, loading: false }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => { load() }, [load])

  // Coming back to the app, or getting the internet back: fetch fresh data quietly.
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') load({ silent: true }) }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [load])

  const setData = useCallback((data) => {
    setState((s) => {
      remember(key, { data, meta: s.meta })
      return { ...s, data }
    })
  }, [key])

  return { ...state, reload: load, setData }
}
