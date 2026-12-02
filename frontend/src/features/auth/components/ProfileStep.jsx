import { Input, FieldShell } from '../../../components/ui/Input'
import { Button } from '../../../components/ui/Button'
import { cn } from '../../../utils/cn'

export const digitsOnly = (v) => v.replace(/\D/g, '')

/** Mobile number with a fixed +91 in front. */
export function PhoneField({ value, onChange, error, autoFocus }) {
  return (
    <FieldShell label="Mobile number" error={error}>
      {({ id, describedBy, invalid }) => (
        <div className={cn('flex h-11 items-center overflow-hidden rounded-xl border bg-white transition focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100', invalid ? 'border-red-400' : 'border-line')}>
          <span className="border-r border-line px-3 text-sm font-semibold text-navy-700">+91</span>
          <input
            id={id}
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            autoFocus={autoFocus}
            placeholder="98765 43210"
            value={value}
            onChange={(e) => onChange(digitsOnly(e.target.value).slice(0, 10))}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            className="h-full min-w-0 flex-1 px-3 text-[16px] tracking-wide text-navy-900 placeholder:text-navy-400 focus:outline-none sm:text-sm"
          />
        </div>
      )}
    </FieldShell>
  )
}

/** Name + mobile, the last step for a new customer signing up with Google. */
export function ProfileStep({ fullName, onFullName, nameLocked, phone, onPhone, errors = {}, pending, onSubmit }) {
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <h2 className="text-lg font-bold">Your details</h2>
      <Input label="Full name" autoComplete="name" autoFocus={!nameLocked} readOnly={nameLocked} value={fullName} onChange={(e) => onFullName?.(e.target.value)} error={errors.fullName} placeholder="Your name" />
      <PhoneField value={phone} onChange={onPhone} error={errors.phone} autoFocus={nameLocked} />
      <Button type="submit" size="lg" className="w-full" loading={pending}>Create account</Button>
    </form>
  )
}
