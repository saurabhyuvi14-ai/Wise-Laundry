import { useState } from 'react'
import { UserPlus, Mail, X, Bike } from 'lucide-react'
import { api, useApi } from '../../../services/api-client'
import { Modal } from '../../../components/ui/Modal'
import { Button } from '../../../components/ui/Button'
import { Input } from '../../../components/ui/Input'
import { useToast } from '../../../components/feedback/Toast'
import { isEmail } from '../../../utils/bookingValidation'

/**
 * "Invite rider" (top right of the laundry portal). The laundry enters the rider's email;
 * when the rider signs in with that email they get the delivery partner portal, and their
 * name shows up wherever the laundry picks a rider.
 */
export function InviteRiderButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button size="sm" variant="soft" onClick={() => setOpen(true)} className="h-8 px-2.5"><UserPlus className="size-4" aria-hidden /> Invite rider</Button>
      {open && <InviteRiderModal onClose={() => setOpen(false)} />}
    </>
  )
}

function InviteRiderModal({ onClose }) {
  const toast = useToast()
  const team = useApi(() => api.laundryRiders(), [])
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  async function invite(e) {
    e.preventDefault()
    if (!isEmail(email)) return setError('Enter a valid email.')
    setSending(true)
    setError('')
    try {
      const res = await api.laundryInviteRider(email.trim())
      toast(res.data.emailed ? `Invite emailed to ${res.data.email}` : `${res.data.email} invited. Ask them to sign in with this email.`)
      setEmail('')
      team.reload({ silent: true })
    } catch (err) {
      setError(err.fields?.email || err.message)
    } finally {
      setSending(false)
    }
  }

  async function act(fn, msg) {
    try {
      await fn()
      toast(msg)
      team.reload({ silent: true })
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const riders = team.data?.riders ?? []
  const invites = team.data?.invites ?? []
  return (
    <Modal open onClose={onClose} title="Invite rider" description="They sign in with this email and get the delivery partner app. Their name then shows up when you assign orders.">
      <form onSubmit={invite} className="flex items-start gap-2">
        <div className="flex-1"><Input label="Rider's email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="amit@gmail.com" error={error} autoFocus /></div>
        <Button type="submit" loading={sending} className="mt-6">Invite</Button>
      </form>

      <div className="mt-5 space-y-2">
        <p className="text-sm font-bold">Your riders · {riders.length}</p>
        {team.loading && !team.data ? <p className="text-sm text-navy-500">Loading…</p> : null}
        <ul className="divide-y divide-line rounded-xl border border-line">
          {riders.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
              <Bike className="size-4 text-brand-700" aria-hidden />
              <span className="min-w-0 flex-1"><b>{r.fullName}</b><span className="block truncate text-xs text-navy-500">{r.email}{r.openJobs ? ` · ${r.openJobs} open jobs` : ''}</span></span>
              <button onClick={() => window.confirm(`Remove ${r.fullName}? Their open jobs go back to unassigned.`) && act(() => api.laundryRemoveRider(r.id), `${r.fullName} removed`)} className="text-xs font-semibold text-red-600 hover:underline">Remove</button>
            </li>
          ))}
          {invites.map((i) => (
            <li key={i.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
              <Mail className="size-4 text-amber-600" aria-hidden />
              <span className="min-w-0 flex-1"><span className="block truncate">{i.email}</span><span className="block text-xs text-amber-700">Invited · waiting for them to sign in</span></span>
              <button aria-label={`Cancel invite for ${i.email}`} onClick={() => act(() => api.laundryCancelInvite(i.id), 'Invite cancelled')} className="rounded-lg p-1 text-navy-500 hover:bg-canvas"><X className="size-4" /></button>
            </li>
          ))}
          {!riders.length && !invites.length && !team.loading && <li className="px-3 py-4 text-center text-sm text-navy-500">No riders yet. Invite your first one above.</li>}
        </ul>
      </div>
    </Modal>
  )
}
