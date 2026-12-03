import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { LogoMark } from '../components/navigation/Navbar'
import { PageSkeleton } from '../components/ui/Spinner'
import { useAuth } from '../features/auth/hooks/useAuth'
import { homeFor } from '../utils/bookingValidation'
import { cn } from '../utils/cn'
import { useConfirmLogout } from '../features/auth/components/ConfirmLogout'

/**
 * Phone-first shell for the team portals (delivery partner, laundry): a slim top bar and a
 * bottom tab bar. UI guard only; the server checks every request's role.
 */
export function TeamShell({ roles, tabs, title, badge, action }) {
  const { user, status, loggedOut } = useAuth()
  const { askLogout, logoutDialog } = useConfirmLogout()
  const location = useLocation()

  if (status === 'loading') return <div className="mx-auto max-w-lg p-4"><PageSkeleton /></div>
  if (!user) {
    if (loggedOut) return <Navigate to="/team-login" replace />
    return <Navigate to={`/team-login?redirect=${encodeURIComponent(location.pathname)}`} replace />
  }
  if (!roles.includes(user.role)) return <Navigate to={homeFor(user)} replace />

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex max-w-lg items-center gap-2.5 px-4 py-2.5">
          <LogoMark className="size-8 shrink-0 text-brand-700" />
          <p className="min-w-0 flex-1 truncate text-[15px] font-extrabold">{typeof title === 'function' ? title(user) : title}</p>
          {badge}
          {action}
          <button onClick={askLogout} className="grid size-9 place-items-center rounded-full text-navy-500 hover:bg-canvas hover:text-red-600" aria-label="Log out">
            <LogOut className="size-[18px]" aria-hidden />
          </button>
          {logoutDialog}
        </div>
      </header>

      <main className="mx-auto w-full max-w-lg px-4 pt-4 pb-28">
        <Outlet key={location.pathname + location.search} />
      </main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-lg" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
          {tabs.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => cn('flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold transition', isActive ? 'text-brand-700' : 'text-navy-500 hover:text-navy-900')}
            >
              {({ isActive }) => (
                <>
                  <span className={cn('grid h-7 w-12 place-items-center rounded-full transition', isActive && 'bg-brand-50')}><Icon className="size-[19px]" aria-hidden /></span>
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
