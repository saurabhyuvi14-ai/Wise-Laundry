import { useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Input, FieldShell, control } from '../../../components/ui/Input'
import { Button } from '../../../components/ui/Button'
import { useAuth } from '../hooks/useAuth'
import { cn } from '../../../utils/cn'
import { isEmail, isPhone, safeRedirect, homeFor } from '../../../utils/bookingValidation'
import { useCountdown } from './OtpLoginForm'
import { AreaCheck } from './AreaCheck'

const CODE_LENGTH = 6
const digitsOnly = (v) => v.replace(/\D/g, '')

/** Name + mobile, the last step for a new customer. Shared with Google sign-up. */
export function ProfileStep({ fullName, onFullName, nameLocked, phone, onPhone, errors = {}, pending, onSubmit }) {
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <h2 className="text-lg font-bold">Your details</h2>
      <Input label="Full name" autoComplete="name" autoFocus={!nameLocked} readOnly={nameLocked} value={fullName} onChange={(e) => onFullName?.(e.target.value)} error={errors.fullName} placeholder="Your name" />
      <FieldShell label="Mobile number" error={errors.phone}>
        {({ id, describedBy, invalid }) => (
          <div className={cn('flex h-11 items-center overflow-hidden rounded-xl border bg-white transition focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100', invalid ? 'border-red-400' : 'border-line')}>
            <span className="border-r border-line px-3 text-sm font-semibold text-navy-700">+91</span>
            <input
              id={id}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              autoFocus={nameLocked}
              placeholder="98765 43210"
              value={phone}
              onChange={(e) => onPhone(digitsOnly(e.target.value).slice(0, 10))}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              className="h-full min-w-0 flex-1 px-3 text-[16px] tracking-wide text-navy-900 placeholder:text-navy-400 focus:outline-none sm:text-sm"
            />
          </div>
        )}
      </FieldShell>
      <Button type="submit" size="lg" className="w-full" loading={pending}>Create account</Button>
    </form>
  )
}

/**
 * Passwordless login on one screen: type the email, the code box appears underneath
 * with Verify beside it. New customers then share their location and add name + mobile.
 */
export function EmailCodeLoginForm() {
  const { requestEmailCode, verifyEmailCode } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [step, setStep] = useState('email') // email | area | profile
  const [sent, setSent] = useState(false)
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [resendAt, setResendAt] = useState(null)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [pending, setPending] = useState(false)
  const codeRef = useRef(null)
  const secondsLeft = useCountdown(resendAt)

  const cleanEmail = email.trim().toLowerCase()
  const done = (me) => navigate(safeRedirect(params.get('redirect'), homeFor(me)), { replace: true })

  function fail(err) {
    const f = err.fields || {}
    if (f.code || f.email || f.phone || f.fullName) setErrors({ code: f.code, email: f.email, phone: f.phone, fullName: f.fullName })
    else setFormError(err.message)
    setPending(false)
  }

  async function sendCode(e) {
    e?.preventDefault()
    if (!isEmail(cleanEmail)) {
      setErrors({ email: 'Enter a valid email address.' })
      return
    }
    setPending(true)
    setErrors({})
    setFormError('')
    try {
      const res = await requestEmailCode(cleanEmail)
      setResendAt(res.data.resendAvailableAt)
      setCode('')
      setSent(true)
      setPending(false)
      setTimeout(() => codeRef.current?.focus(), 50)
    } catch (err) {
      fail(err)
    }
  }

  async function verify(value = code) {
    if (value.length !== CODE_LENGTH) {
      setErrors({ code: 'Enter the 6-digit code.' })
      return
    }
    if (pending) return
    setPending(true)
    setErrors({})
    setFormError('')
    try {
      const res = await verifyEmailCode(cleanEmail, value)
      if (res.isNewUser) {
        setStep('area')
        setPending(false)
      } else {
        done(res.user)
      }
    } catch (err) {
      setCode('')
      fail(err)
    }
  }

  async function saveProfile(e) {
    e.preventDefault()
    const name = fullName.trim()
    const tenDigits = digitsOnly(phone).slice(-10)
    const found = {}
    if (name.length < 2) found.fullName = 'Enter your name.'
    if (!isPhone(tenDigits) || tenDigits.length !== 10) found.phone = 'Enter a valid 10-digit mobile number.'
    if (Object.keys(found).length) { setErrors(found); return }
    setPending(true)
    setErrors({})
    setFormError('')
    try {
      const res = await verifyEmailCode(cleanEmail, code, { fullName: name, phone: tenDigits })
      done(res.user)
    } catch (err) {
      fail(err)
    }
  }

  const alert = formError && (
    <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">{formError}</p>
  )

  if (step === 'profile') {
    return (
      <>
        {alert}
        <ProfileStep fullName={fullName} onFullName={setFullName} phone={phone} onPhone={setPhone} errors={errors} pending={pending} onSubmit={saveProfile} />
      </>
    )
  }

  return (
    <div className="space-y-4">
      {alert}
      <form onSubmit={sendCode} noValidate className="space-y-3">
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => { setEmail(e.target.value); if (sent) { setSent(false); setCode('') } }}
          error={errors.email}
          placeholder="you@example.com"
        />
        {!sent && <Button type="submit" size="lg" className="w-full" loading={pending}>Continue with email</Button>}
      </form>

      {sent && (
        <form onSubmit={(e) => { e.preventDefault(); verify() }} noValidate className="animate-fade-up space-y-2">
          <label htmlFor="email-code" className="text-sm font-medium text-navy-700">Code sent to your email</label>
          <div className="flex gap-2">
            <input
              id="email-code"
              ref={codeRef}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="6-digit code"
              maxLength={CODE_LENGTH}
              value={code}
              disabled={pending}
              onChange={(e) => {
                const v = digitsOnly(e.target.value).slice(0, CODE_LENGTH)
                setCode(v)
                setErrors({})
                if (v.length === CODE_LENGTH) verify(v)
              }}
              aria-invalid={errors.code ? true : undefined}
              aria-describedby={errors.code ? 'email-code-error' : undefined}
              className={cn(control, 'h-12 min-w-0 flex-1 text-center text-lg font-bold tracking-[0.4em] placeholder:text-base placeholder:font-normal placeholder:tracking-normal sm:text-lg', errors.code ? 'border-red-400' : 'border-line')}
            />
            <Button type="submit" size="lg" className="shrink-0 px-5" loading={pending}>Verify</Button>
          </div>
          {errors.code && <p id="email-code-error" className="text-sm font-medium text-red-600">{errors.code}</p>}
          <p className="text-sm text-navy-500">
            {secondsLeft > 0 ? (
              <>Resend in <span className="font-semibold tabular-nums">0:{String(secondsLeft).padStart(2, '0')}</span></>
            ) : (
              <button type="button" onClick={sendCode} disabled={pending} className="font-semibold text-brand-700 hover:underline disabled:opacity-50">Resend code</button>
            )}
          </p>
        </form>
      )}

      <AreaCheck open={step === 'area'} onPass={() => setStep('profile')} onClose={() => setStep((s) => (s === 'area' ? 'email' : s))} />
    </div>
  )
}
