import { Outlet, Navigate, Link, useLocation, useSearchParams } from 'react-router-dom'
import { Truck, Scale, MapPinned, ShieldCheck } from 'lucide-react'
import { Logo, LogoMark } from '../components/navigation/Navbar'
import { useAuth } from '../features/auth/hooks/useAuth'
import { safeRedirect, homeFor } from '../utils/bookingValidation'

const PERKS = [
  { icon: Truck, text: 'Pickup and delivery at your door' },
  { icon: Scale, text: 'Weighed in front of you, billed fairly' },
  { icon: MapPinned, text: 'Track every step till it’s back' },
]

/**
 * Login, sign-up and password pages. One card: on wide screens a teal brand panel on the
 * left and the form on the right; on phones just the form, with the logo at its top.
 */
export function AuthLayout() {
  const { user, status } = useAuth()
  const [params] = useSearchParams()
  const { pathname } = useLocation()
  const welcome = pathname === '/login' || pathname === '/register'
  if (status === 'ready' && user) return <Navigate to={safeRedirect(params.get('redirect'), homeFor(user))} replace />

  return (
    <div className="relative grid min-h-dvh place-items-start justify-items-center overflow-hidden bg-canvas px-4 py-8 sm:py-12 md:place-items-center">
      <div className="pointer-events-none absolute -top-40 -left-32 size-[28rem] rounded-full bg-brand-100/60 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -right-32 -bottom-40 size-[28rem] rounded-full bg-brand-50 blur-3xl" aria-hidden />

      <div className="relative grid w-full max-w-md animate-fade-up overflow-hidden rounded-3xl border border-line bg-white shadow-soft md:min-h-[36rem] md:max-w-4xl md:grid-cols-[1fr_1.05fr]">
        {/* Brand panel (wide screens) */}
        <aside className="relative hidden flex-col justify-between overflow-hidden bg-brand-700 p-10 text-white md:flex">
          <div className="pointer-events-none absolute -right-16 -bottom-16 size-64 rounded-full border-[28px] border-white/5" aria-hidden />
          <div className="pointer-events-none absolute top-24 -right-10 size-28 rounded-full border-[14px] border-white/5" aria-hidden />

          <Link to="/" className="flex items-center gap-2.5 text-white" aria-label="Wise Laundry home">
            <LogoMark />
            <span className="text-[17px] leading-[1.05] font-extrabold tracking-tight">Wise<br />Laundry</span>
          </Link>

          <div className="relative">
            <h2 className="text-3xl leading-tight font-extrabold tracking-tight">Laundry, picked up.<br /><span className="text-brand-200">Tracked till it’s back.</span></h2>
            <ul className="mt-8 space-y-4">
              {PERKS.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-3 text-sm text-white/90">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/10"><Icon className="size-4.5" aria-hidden /></span>
                  {text}
                </li>
              ))}
            </ul>
          </div>

          <p className="relative flex items-center gap-2 text-xs text-white/70"><ShieldCheck className="size-4" aria-hidden /> Your details stay private and secure.</p>
        </aside>

        {/* Form side */}
        <main className="p-6 sm:p-10">
          <div className="mb-6 flex flex-col items-center text-center md:items-start md:text-left">
            <Logo className="md:hidden" />
            {welcome && (
              <>
                <h1 className="mt-4 text-2xl font-extrabold tracking-tight md:mt-0">Welcome to Wise Laundry</h1>
                <p className="mt-1 text-sm text-navy-500">Laundry pickup in Bengaluru, tracked from your phone.</p>
              </>
            )}
          </div>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
