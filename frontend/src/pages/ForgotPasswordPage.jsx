import { useState } from 'react'
import { Link } from 'react-router-dom'
import { MailCheck } from 'lucide-react'
import { api } from '../services/api-client'
import { Input } from '../components/ui/Input'
import { Button } from '../components/ui/Button'
import { isEmail } from '../utils/bookingValidation'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState(false)

  async function submit(e) {
    e.preventDefault()
    if (!isEmail(email.trim())) { setError('Enter a valid email address.'); return }
    setPending(true)
    setError('')
    try {
      await api.forgotPassword({ email: email.trim().toLowerCase() })
      setSent(true)
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  if (sent) {
    return (
      <div className="text-center">
        <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-700"><MailCheck className="size-7" aria-hidden /></span>
        <h1 className="text-xl font-bold">Check your email</h1>
        <p className="mt-2 text-sm text-navy-500">If an account exists for <span className="font-semibold text-navy-900">{email.trim().toLowerCase()}</span>, we've sent a link to reset your password. It works for 1 hour.</p>
        <p className="mt-4 text-sm text-navy-500">Didn't get it? Check spam, or <button type="button" onClick={() => { setSent(false); setPending(false) }} className="font-semibold text-brand-700 hover:underline">try again</button>.</p>
        <Link to="/login" className="mt-6 inline-block text-sm font-semibold text-brand-700 hover:underline">Back to login</Link>
      </div>
    )
  }

  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight">Forgot password?</h1>
      <p className="mt-1 mb-6 text-sm text-navy-500">Enter your email and we'll send you a link to set a new one. (If you signed up with Google or an email code, just use that to log in.)</p>
      <form onSubmit={submit} noValidate className="space-y-4">
        {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">{error}</p>}
        <Input label="Email" type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        <Button type="submit" size="lg" className="w-full" loading={pending}>Send reset link</Button>
      </form>
      <p className="mt-6 text-center text-sm text-navy-500">
        Remembered it? <Link to="/login" className="font-semibold text-brand-700 hover:underline">Back to login</Link>
      </p>
    </>
  )
}
