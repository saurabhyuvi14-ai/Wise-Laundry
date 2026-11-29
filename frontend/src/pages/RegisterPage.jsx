import { Navigate, useSearchParams } from 'react-router-dom'

/** There is no separate sign-up: Google or an email code creates the account on first login. */
export default function RegisterPage() {
  const [params] = useSearchParams()
  return <Navigate to={`/login${params.toString() ? `?${params}` : ''}`} replace />
}
