import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { customerNav, activeNavItem, BOOK_PATH, BookIcon, SidebarMenu } from './CustomerSidebar'
import { Logo } from './Navbar'
import { useAuth } from '../../features/auth/hooks/useAuth'
import { cn } from '../../utils/cn'
import { NotificationBell } from '../../features/notifications/components/NotificationBell'

/**
 * Phone slide-out menu: the same options as the desktop sidebar, sliding in from the right.
 * Native <dialog> gives focus trapping, Esc to close and a backdrop for free.
 */
function MenuDrawer({ open, onClose }) {
  const ref = useRef(null)
  const [closing, setClosing] = useState(false)
  const { user } = useAuth()
  const { pathname } = useLocation()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) { setClosing(false); dialog.showModal() }
    if (!open && dialog.open) setClosing(true) // play the slide-out, then close
  }, [open])

  // Safety net: if the slide-out's animationend never arrives (background tab, some
  // browsers), close anyway so an invisible backdrop can't block the page.
  useEffect(() => {
    if (!closing) return
    const t = setTimeout(() => { ref.current?.close(); setClosing(false) }, 350)
    return () => clearTimeout(t)
  }, [closing])

  // Close when the page changes (e.g. back button) or the screen grows to the desktop layout.
  useEffect(() => { onClose() }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)')
    const onChange = (e) => e.matches && onClose()
    desktop.addEventListener('change', onChange)
    return () => desktop.removeEventListener('change', onChange)
  }, [onClose])

  return (
    <dialog
      ref={ref}
      aria-label="Menu"
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => e.target === ref.current && onClose()}
      onAnimationEnd={(e) => { if (closing && e.target === e.currentTarget) { ref.current?.close(); setClosing(false) } }}
      className={cn(
        'fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-[min(84vw,20rem)] max-w-none border-l border-line bg-white p-0 text-navy-900 shadow-2xl',
        'backdrop:bg-navy-950/40 backdrop:backdrop-blur-[2px] lg:hidden',
        closing ? 'animate-drawer-out' : 'animate-drawer-in',
      )}
    >
      <div className="flex h-full flex-col px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between">
          <Logo to={user?.role === 'RIDER' ? '/staff' : '/customer'} className="px-3 [&_span]:text-[15px] [&_svg]:size-8" />
          <button onClick={onClose} aria-label="Close menu" className="grid size-10 place-items-center rounded-full text-navy-700 hover:bg-canvas">
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <SidebarMenu onNavigate={onClose} className="overflow-y-auto" />
      </div>
    </dialog>
  )
}

/**
 * Phone top bar.
 * Customers: Updates bell + profile circle (everything else is in the bottom tab bar).
 * Riders, staff and admins: one ☰ button that slides in the full menu.
 */
export function MobileTopBar() {
  const { user } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const isRider = user?.role === 'RIDER'
  const isTeam = ['RIDER', 'STAFF', 'ADMIN'].includes(user?.role)
  const closeMenu = useRef(() => setMenuOpen(false)).current

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-white/90 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur lg:hidden">
      <Logo to={isRider ? '/staff' : '/customer'} className="[&_span]:text-[15px] [&_svg]:size-8" />
      {isTeam ? (
        <>
          <button
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            aria-expanded={menuOpen}
            aria-haspopup="dialog"
            className="grid size-10 place-items-center rounded-full text-navy-900 hover:bg-canvas"
          >
            <Menu className="size-6" aria-hidden />
          </button>
          <MenuDrawer open={menuOpen} onClose={closeMenu} />
        </>
      ) : (
        <div className="flex items-center gap-1.5">
          <NotificationBell />
          <Link to="/customer/profile" aria-label="Profile" className="grid size-9 place-items-center rounded-full bg-brand-700 text-sm font-bold text-white">
            {user?.fullName?.[0]?.toUpperCase() ?? '?'}
          </Link>
        </div>
      )}
    </header>
  )
}

function Tab({ to, label, icon: Icon, active }) {
  return (
    <NavLink
      to={to}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl py-2 text-[10px] font-semibold outline-none focus-visible:bg-brand-50 sm:text-[11px]',
        active ? 'text-brand-700' : 'text-navy-500',
      )}
    >
      <span className={cn('grid h-7 w-12 place-items-center rounded-full transition', active && 'bg-brand-50')}>
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="w-full truncate text-center">{label}</span>
    </NavLink>
  )
}

/** Phone tab bar: Dashboard · My Orders · [+] · Tracking · Profile */
export function MobileNav() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const current = activeNavItem(pathname)
  const [dash, orders, tracking, profile] = customerNav
  if (user?.role === 'RIDER') return null

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5 items-end">
        <Tab {...dash} active={current === dash.to} />
        <Tab {...orders} active={current === orders.to} />
        <div className="flex justify-center">
          <Link
            to={BOOK_PATH}
            aria-label="Book a pickup"
            aria-current={current === BOOK_PATH ? 'page' : undefined}
            className="-mt-5 mb-1.5 grid size-14 place-items-center rounded-full bg-brand-700 text-white shadow-lift ring-4 ring-white transition active:scale-95"
          >
            <BookIcon className="size-6" strokeWidth={2.5} aria-hidden />
          </Link>
        </div>
        <Tab {...tracking} active={current === tracking.to} />
        <Tab {...profile} active={current === profile.to} />
      </div>
    </nav>
  )
}
