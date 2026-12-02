import { useLocation } from 'react-router-dom'
import { AuthTabs } from '../features/auth/components/AuthTabs'

/** Customer login and sign-up: one page, two tabs (/login and /register). */
export default function LoginPage() {
  const { pathname } = useLocation()
  return <AuthTabs tab={pathname === '/register' ? 'signup' : 'login'} />
}
