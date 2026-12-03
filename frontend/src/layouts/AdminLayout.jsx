import { useEffect, useState } from 'react'
import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Gauge, ListOrdered, BellRing, Store, Users, ShoppingBag, Tags, IndianRupee, Settings, History, LogOut, Menu, X } from 'lucide-react'
import { LogoMark } from '../components/navigation/Navbar'
import { PageSkeleton } from '../components/ui/Spinner'
import { useAuth } from '../features/auth/hooks/useAuth'
import { api, useApi } from '../services/api-client'
import { homeFor } from '../utils/bookingValidation'
import { cn } from '../utils/cn'
import { useConfirmLogout } from '../features/auth/components/ConfirmLogout'

const NAV = [
  { to: '/admin', label: 'Overview', icon: Gauge, end: true },
  { to: '/admin/orders', label: 'Orders', icon: ListOrdered },
  { to: '/admin/alerts', label: 'Alerts', icon: BellRing, alerts: true },
  { to: '/admin/laundries', label: 'Laundries', icon: Store },
  { to: '/admin/team', label: 'Team', icon: Users },
  { to: '/admin/bags', label: 'Bags', icon: ShoppingBag },
  { to: '/admin/services', label: 'Services & items', icon: Tags },
  { to: '/admin/payments', label: 'Payments', icon: IndianRupee },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
  { to: '/admin/activity', label: 'Activity log', icon: History },
]

function SideNav({ alertCount, onNavigate }) {
  const { user } = useAuth()
  const { askLogout, logoutDialog } = useConfirmLogout()
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-3 text-brand-700"><LogoMark className="size-8" /><span className="font-extrabold text-navy-900">Wise Laundry</span></div>
      <nav aria-label="Admin" className="mt-6 flex flex-col gap-0.5" onClick={(e) => e.target.closest('a') && onNavigate?.()}>
        {NAV.map(({ to, label, icon: Icon, end, alerts }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => cn('flex items-center gap-3 rounded-xl px-3 py-2 text-[14px] font-medium transition', isActive ? 'bg-brand-50 font-semibold text-brand-700' : 'text-navy-700 hover:bg-canvas')}>
            <Icon className="size-[18px]" aria-hidden />
            <span className="flex-1">{label}</span>
            {alerts && alertCount > 0 && <span className="rounded-full bg-amber-100 px-1.5 text-xs font-bold text-amber-800">{alertCount}</span>}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto flex items-center gap-2 rounded-xl border border-line p-2">
        <span className="grid size-8 place-items-center rounded-full bg-brand-700 text-sm font-bold text-white">{user?.fullName?.[0]}</span>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{user?.fullName}</span>
        <button onClick={askLogout} aria-label="Log out" className="rounded-lg p-1.5 text-navy-500 hover:text-red-600"><LogOut className="size-4" /></button>
        {logoutDialog}
      </div>
    </div>
  )
}

/** Admin portal: desktop first (sidebar), works on a phone (slide-out menu). */
export function AdminLayout() {
  const { user, status, loggedOut } = useAuth()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const alerts = useApi(() => (user?.role === 'ADMIN' ? api.adminAlerts() : Promise.resolve(null)), [user?.role, location.pathname])
  useEffect(() => setOpen(false), [location.pathname])

  if (status === 'loading') return <div className="p-6"><PageSkeleton /></div>
  if (!user) return <Navigate to={loggedOut ? '/team-login' : `/team-login?redirect=${encodeURIComponent(location.pathname)}`} replace />
  if (user.role !== 'ADMIN') return <Navigate to={homeFor(user)} replace />
  const alertCount = alerts.data?.length ?? 0

  return (
    <div className="flex min-h-dvh bg-canvas">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 border-r border-line bg-white px-3 py-5 lg:block"><SideNav alertCount={alertCount} /></aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-label="Menu">
          <button className="absolute inset-0 bg-navy-950/40" aria-label="Close menu" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 bg-white px-3 py-5 shadow-2xl">
            <button onClick={() => setOpen(false)} aria-label="Close menu" className="absolute top-4 right-3 rounded-lg p-1.5 text-navy-500"><X className="size-5" /></button>
            <SideNav alertCount={alertCount} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-white/90 px-4 py-2.5 backdrop-blur lg:hidden">
          <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-lg p-1.5"><Menu className="size-5" /></button>
          <span className="font-extrabold">Admin</span>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
          <Outlet key={location.pathname} />
        </main>
      </div>
    </div>
  )
}
