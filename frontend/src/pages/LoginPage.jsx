import { GoogleSignIn } from '../features/auth/components/GoogleSignIn'
import { LoginForm } from '../features/auth/components/LoginForm'

/** Customer login: Google, or a one-time code by email. The logo above the card is all the heading it needs. */
export default function LoginPage() {
  return (
    <GoogleSignIn mode="signin">
      <LoginForm />
    </GoogleSignIn>
  )
}
