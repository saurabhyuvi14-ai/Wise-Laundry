import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Mail } from 'lucide-react'
import { Button } from '../../../components/ui/Button'
import { cn } from '../../../utils/cn'
import { GoogleSignIn } from './GoogleSignIn'
import { EmailLoginForm } from './LoginForm'
import { SignupDialog } from './SignupDialog'

/**
 * One card with two tabs.
 * Log in: Google, or email + password.  Sign up: Google, or email (opens the 4-step pop-up).
 * Each tab has its own address (/login, /register) so links can open the right one.
 */
export function AuthTabs({ tab }) {
  const [params] = useSearchParams()
  const [signupOpen, setSignupOpen] = useState(false)
  const query = params.toString() ? `?${params}` : ''

  const tabLink = (to, label, active) => (
    <Link
      to={`${to}${query}`}
      replace
      role="tab"
      aria-selected={active}
      className={cn('flex-1 rounded-lg py-2 text-center text-sm font-semibold transition', active ? 'bg-white text-navy-900 shadow-sm' : 'text-navy-500 hover:text-navy-900')}
    >
      {label}
    </Link>
  )

  return (
    <>
      <div role="tablist" aria-label="Log in or sign up" className="mb-6 flex rounded-xl bg-canvas p-1">
        {tabLink('/login', 'Log in', tab === 'login')}
        {tabLink('/register', 'Sign up', tab === 'signup')}
      </div>

      {/* Both tabs keep the same height, so switching never makes the card jump. */}
      <div role="tabpanel" className="min-h-[21rem]">
        {tab === 'login' ? (
          <GoogleSignIn mode="signin">
            <EmailLoginForm />
          </GoogleSignIn>
        ) : (
          <GoogleSignIn mode="signup">
            <Button variant="secondary" size="lg" className="w-full" onClick={() => setSignupOpen(true)}>
              <Mail className="size-4" aria-hidden /> Sign up with email
            </Button>
            <p className="text-center text-xs text-navy-500">We’ll verify your email with a code, then you set a password.</p>
            <SignupDialog open={signupOpen} onClose={() => setSignupOpen(false)} />
          </GoogleSignIn>
        )}
      </div>

      <p className="mt-6 text-center text-sm text-navy-500">
        {tab === 'login' ? (
          <>New to Wise Laundry? <Link to={`/register${query}`} replace className="font-semibold text-brand-700 hover:underline">Sign up</Link></>
        ) : (
          <>Already have an account? <Link to={`/login${query}`} replace className="font-semibold text-brand-700 hover:underline">Log in</Link></>
        )}
      </p>
    </>
  )
}
