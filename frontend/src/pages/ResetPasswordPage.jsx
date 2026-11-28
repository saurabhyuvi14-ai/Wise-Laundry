import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2 } from 'lucide-react'
import { api } from '../services/api-client'
import { PasswordInput } from '../components/ui/Input'
import { Button } from '../components/ui/Button'

export default function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token') || ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [pending, setPending] = useState(false)
  const [done, setDone] = useState(false)

  if (!token) {
    return (
      <div className="text-center">
        <h1 className="text-xl font-bold">This link isn't valid</h1>
        <p className="mt-2 text-sm text-navy-500">The reset link is missing or broken. Please request a new one.</p>
        <Link to="/forgot-password" className="mt-6 inline-block text-sm font-semibold text-brand-700 hover:underline">Request a new link</Link>
      </div>
    )
  }

  async function submit(e) {
    e.preventDefault()
    const found = {}
    if (password.length < 8) found.password = 'Use at least 8 characters.'
    if (confirm !== password) found.confirm = 'Passwords do not match.'
    setErrors(found)
    if (Object.keys(found).length) return
    setPending(true)
    setFormError('')
    try {
      await api.resetPassword({ token, newPassword: password })
      setDone(true)
    } catch (err) {
      setFormError(err.message || 'This link may have expired. Request a new one.')
      setPending(false)
    }
  }

  if (done) {
    return (
      <div className="text-center">
        <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-700"><CheckCircle2 className="size-7" aria-hidden /></span>
        <h1 className="text-xl font-bold">Password updated</h1>
        <p className="mt-2 text-sm text-navy-500">Your password has been reset. You can log in with it now.</p>
        <Button to="/login" size="lg" className="mt-6 w-full">Go to login</Button>
      </div>
    )
  }

  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight">Set a new password</h1>
      <p className="mt-1 mb-6 text-sm text-navy-500">Choose a new password for your account.</p>
      <form onSubmit={submit} noValidate className="space-y-4">
        {formError && (
          <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
            {formError} <Link to="/forgot-password" className="font-semibold underline">Request a new link</Link>
          </p>
        )}
        <PasswordInput label="New password" autoComplete="new-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} hint="At least 8 characters." />
        <PasswordInput label="Confirm new password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={errors.confirm} />
        <Button type="submit" size="lg" className="w-full" loading={pending}>Reset password</Button>
      </form>
    </>
  )
}
