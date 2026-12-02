import { AuthTabs } from '../features/auth/components/AuthTabs'

/** Customer sign-up: the Sign up tab (Google, or email with a code and a password). */
export default function RegisterPage() {
  return <AuthTabs tab="signup" />
}
