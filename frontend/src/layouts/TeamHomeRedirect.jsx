import { Navigate } from 'react-router-dom'
import { useAuth } from '../features/auth/hooks/useAuth'
import { PageSkeleton } from '../components/ui/Spinner'
import { homeFor } from '../utils/bookingValidation'

/** Sends anyone to their own portal (used for old /staff links). */
export function TeamHomeRedirect() {
  const { user, status } = useAuth()
  if (status === 'loading') return <PageSkeleton />
  return <Navigate to={user ? homeFor(user) : '/team-login'} replace />
}
