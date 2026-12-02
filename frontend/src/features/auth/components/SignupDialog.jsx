import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Lock, ArrowLeft } from 'lucide-react'
import { Modal } from '../../../components/ui/Modal'
import { Input, PasswordInput, control } from '../../../components/ui/Input'
import { Button } from '../../../components/ui/Button'
import { useAuth } from '../hooks/useAuth'
import { api } from '../../../services/api-client'
import { cn } from '../../../utils/cn'
import { isEmail, isPhone, safeRedirect, homeFor } from '../../../utils/bookingValidation'
import { useCountdown } from './OtpLoginForm'
import { AreaCheckBody } from './AreaCheck'
import { PhoneField, digitsOnly } from './ProfileStep'

const CODE_LENGTH = 6
const STEPS = ['email', 'code', 'password', 'details']
const TITLES = {
  email: 'Sign up with email',
  code: 'Check your email',
  password: 'Set a password',
  details: 'Your details',
}

/**
 * Email sign-up pop-up, four short steps:
 * 1. email → we send a 6-digit code   2. enter the code (proves the email is real)
 * 3. password + confirm               4. name, mobile, area check → account is created
 * Nothing is saved until step 4; the code is checked again by the server then.
 */
export function SignupDialog({ open, onClose }) {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [step, setStep] = useState('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [areaOk, setAreaOk] = useState(false)
  const [resendAt, setResendAt] = useState(null)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [pending, setPending] = useState(false)
  const codeRef = useRef(null)
  const secondsLeft = useCountdown(resendAt)
  const cleanEmail = email.trim().toLowerCase()

  // Start fresh every time the pop-up opens.
  useEffect(() => {
    if (!open) return
    setStep('email'); setCode(''); setPassword(''); setConfirm(''); setAreaOk(false)
    setErrors({}); setFormError(''); setPending(false)
  }, [open])

  function fail(err, fallbackStep) {
    const f = err.fields || {}
    if (f.code && fallbackStep) setStep(fallbackStep)
    if (f.email || f.code || f.password || f.fullName || f.phone) setErrors(f)
    else setFormError(err.message || 'Something went wrong. Try again.')
    setPending(false)
  }

  const begin = () => { setPending(true); setErrors({}); setFormError('') }

  async function sendCode(e) {
    e?.preventDefault()
    if (!isEmail(cleanEmail)) return setErrors({ email: 'Enter a valid email address.' })
    begin()
    try {
      const res = await api.requestEmailCode({ email: cleanEmail, purpose: 'signup' })
      setResendAt(res.data.resendAvailableAt)
      setCode('')
      setStep('code')
      setPending(false)
      setTimeout(() => codeRef.current?.focus(), 50)
    } catch (err) {
      fail(err)
    }
  }

  async function checkCode(value = code) {
    if (value.length !== CODE_LENGTH) return setErrors({ code: 'Enter the 6-digit code.' })
    if (pending) return
    begin()
    try {
      await api.checkSignupCode({ email: cleanEmail, code: value })
      setStep('password')
      setPending(false)
    } catch (err) {
      setCode('')
      fail(err)
    }
  }

  function savePassword(e) {
    e.preventDefault()
    const found = {}
    if (password.length < 8) found.password = 'Use at least 8 characters.'
    if (confirm !== password) found.confirm = 'The passwords don’t match.'
    setErrors(found)
    if (!Object.keys(found).length) setStep('details')
  }

  async function createAccount(e) {
    e.preventDefault()
    const name = fullName.trim()
    const mobile = digitsOnly(phone).slice(-10)
    const found = {}
    if (name.length < 2) found.fullName = 'Enter your name.'
    if (!isPhone(mobile) || mobile.length !== 10) found.phone = 'Enter a valid 10-digit mobile number.'
    if (!areaOk) found.area = 'Check your area first.'
    setErrors(found)
    if (Object.keys(found).length) return
    begin()
    try {
      const me = await register({ fullName: name, email: cleanEmail, phone: mobile, password, code })
      navigate(safeRedirect(params.get('redirect'), homeFor(me)), { replace: true })
    } catch (err) {
      // An expired or burned code sends them back to get a new one.
      fail(err, 'email')
    }
  }

  const stepNo = STEPS.indexOf(step) + 1
  const back = { code: 'email', password: 'code', details: 'password' }[step]

  return (
    <Modal open={open} onClose={onClose} title={TITLES[step]} description={`Step ${stepNo} of 4`}>
      <div className="space-y-4">
        <div className="flex gap-1.5" aria-hidden>
          {STEPS.map((s, i) => <span key={s} className={cn('h-1 flex-1 rounded-full', i < stepNo ? 'bg-brand-600' : 'bg-line')} />)}
        </div>

        {formError && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">{formError}</p>}

        {step === 'email' && (
          <form onSubmit={sendCode} noValidate className="space-y-4">
            <Input label="Email" type="email" inputMode="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} placeholder="you@example.com" hint="We’ll email you a 6-digit code." />
            <Button type="submit" size="lg" className="w-full" loading={pending}>Send code</Button>
          </form>
        )}

        {step === 'code' && (
          <form onSubmit={(e) => { e.preventDefault(); checkCode() }} noValidate className="space-y-3">
            <p className="text-sm text-navy-700">We sent a code to <span className="font-semibold">{cleanEmail}</span>. It works for 10 minutes.</p>
            <label htmlFor="signup-code" className="sr-only">6-digit code</label>
            <input
              id="signup-code"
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
                if (v.length === CODE_LENGTH) checkCode(v)
              }}
              aria-invalid={errors.code ? true : undefined}
              aria-describedby={errors.code ? 'signup-code-error' : undefined}
              className={cn(control, 'h-12 w-full text-center text-lg font-bold tracking-[0.4em] placeholder:text-base placeholder:font-normal placeholder:tracking-normal sm:text-lg', errors.code ? 'border-red-400' : 'border-line')}
            />
            {errors.code && <p id="signup-code-error" className="text-sm font-medium text-red-600">{errors.code}</p>}
            <Button type="submit" size="lg" className="w-full" loading={pending}>Verify</Button>
            <p className="text-center text-sm text-navy-500">
              {secondsLeft > 0 ? (
                <>Resend in <span className="font-semibold tabular-nums">0:{String(secondsLeft).padStart(2, '0')}</span></>
              ) : (
                <button type="button" onClick={sendCode} disabled={pending} className="font-semibold text-brand-700 hover:underline disabled:opacity-50">Resend code</button>
              )}
            </p>
          </form>
        )}

        {step === 'password' && (
          <form onSubmit={savePassword} noValidate className="space-y-4">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-brand-700"><CheckCircle2 className="size-4" aria-hidden /> Email verified</p>
            <PasswordInput label="New password" autoComplete="new-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} hint="At least 8 characters." />
            <PasswordInput label="Confirm password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={errors.confirm} />
            <Button type="submit" size="lg" className="w-full">Sign up</Button>
          </form>
        )}

        {step === 'details' && (
          <form onSubmit={createAccount} noValidate className="space-y-4">
            <Input label="Full name" autoComplete="name" autoFocus value={fullName} onChange={(e) => setFullName(e.target.value)} error={errors.fullName} placeholder="Your name" />
            <PhoneField value={phone} onChange={setPhone} error={errors.phone} />
            <div className="relative">
              <Input label="Email" value={cleanEmail} readOnly inputClassName="pr-10 text-navy-500" />
              <Lock className="absolute right-3.5 bottom-3.5 size-4 text-navy-400" aria-label="Verified, can’t be changed" />
            </div>
            <div>
              <p className="mb-1.5 text-sm font-medium text-navy-700">Your area</p>
              {areaOk ? (
                <p className="flex items-center gap-1.5 rounded-xl bg-brand-50 px-3.5 py-2.5 text-sm font-semibold text-brand-700"><CheckCircle2 className="size-4" aria-hidden /> We serve your area</p>
              ) : (
                <AreaCheckBody compact onPass={() => { setAreaOk(true); setErrors((x) => ({ ...x, area: undefined })) }} />
              )}
              {errors.area && <p className="mt-1.5 text-sm font-medium text-red-600">{errors.area}</p>}
            </div>
            <Button type="submit" size="lg" className="w-full" loading={pending}>Create account</Button>
          </form>
        )}

        {back && !pending && (
          <button type="button" onClick={() => { setErrors({}); setFormError(''); setStep(back) }} className="mx-auto flex items-center gap-1 text-sm font-semibold text-navy-500 hover:text-navy-900">
            <ArrowLeft className="size-4" aria-hidden /> Back
          </button>
        )}
      </div>
    </Modal>
  )
}
