import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { EmailLoginForm } from '../features/auth/components/LoginForm'

/** Laundry staff, riders and admins sign in with the login the admin gave them. */
export default function TeamLoginPage() {
  return (
    <>
      <Link to="/login" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Customer login
      </Link>
      <h1 className="text-2xl font-extrabold tracking-tight">Team login</h1>
      <p className="mt-1 mb-6 text-sm text-navy-500">For Wise Laundry staff, riders and admins. Use the login your admin gave you.</p>
      <EmailLoginForm />
    </>
  )
}
