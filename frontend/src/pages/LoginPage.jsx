import { AuthTabs } from '../features/auth/components/AuthTabs'

/** Customer login: the Log in tab (Google, or email + password). */
export default function LoginPage() {
  return <AuthTabs tab="login" />
}
