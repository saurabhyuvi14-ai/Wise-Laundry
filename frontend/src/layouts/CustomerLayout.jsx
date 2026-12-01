import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { CustomerSidebar } from '../components/navigation/CustomerSidebar'
import { MobileNav, MobileTopBar } from '../components/navigation/MobileNavigation'
import { PageSkeleton } from '../components/ui/Spinner'
import { useAuth } from '../features/auth/hooks/useAuth'
import { NotificationsProvider } from '../context/NotificationsContext'
import { homeFor } from '../utils/bookingValidation'

/** Shell for signed-in customers. UI guard only — the backend still enforces access. */
export function CustomerLayout() {
  const { user, status, loggedOut } = useAuth()
  const location = useLocation()

  if (status === 'ready' && !user) {
    // After "Log out" go to a clean login page; otherwise remember where the customer was going.
    if (loggedOut) return <Navigate to="/login" replace />
    const redirect = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?redirect=${redirect}`} replace />
  }
  // Delivery partners, laundry staff and admins have their own portals.
  if (['RIDER', 'STAFF', 'ADMIN'].includes(user?.role)) return <Navigate to={homeFor(user)} replace />

  const shell = (
    <div className="flex min-h-dvh bg-canvas print:bg-white">
      {user && <div className="contents print:hidden"><CustomerSidebar /></div>}
      <div className="flex min-w-0 flex-1 flex-col">
        {user && <div className="print:hidden"><MobileTopBar /></div>}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-28 sm:px-6 sm:pt-6 lg:px-10 lg:pt-10 lg:pb-12 print:max-w-none print:p-0">
          {status === 'loading' ? <PageSkeleton /> : <Outlet key={location.pathname} />}
        </main>
      </div>
      {user && <div className="print:hidden"><MobileNav /></div>}
    </div>
  )
  return user ? <NotificationsProvider key={user.id}>{shell}</NotificationsProvider> : shell
}
