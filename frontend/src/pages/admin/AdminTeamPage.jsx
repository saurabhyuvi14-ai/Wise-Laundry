import { useState } from 'react'
import { Mail, X } from 'lucide-react'
import { api, useApi } from '../../services/api-client'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Skeleton } from '../../components/ui/Spinner'
import { ErrorMessage } from '../../components/feedback/ErrorMessage'
import { useToast } from '../../components/feedback/Toast'
import { AdminHeader, Select, Table, Td } from '../../features/team/components/AdminBits'
import { panel } from '../../features/team/teamUtils'
import { isEmail } from '../../utils/bookingValidation'

const ROLE = { STAFF: 'Laundry staff', RIDER: 'Delivery partner', ADMIN: 'Admin' }

/** Admin invites every team member. Nobody can sign themselves up as staff. */
export default function AdminTeamPage() {
  const { data, loading, error, reload } = useApi(() => api.adminTeam(), [])
  const laundries = useApi(() => api.adminLaundries(), [])
  const toast = useToast()
  const [form, setForm] = useState({ email: '', role: 'STAFF', laundryId: '' })
  const [formError, setFormError] = useState('')
  const [sending, setSending] = useState(false)
  const laundryOptions = [['', 'Pick a laundry'], ...(laundries.data ?? []).map((l) => [l.id, l.name])]

  async function invite(e) {
    e.preventDefault()
    if (!isEmail(form.email)) return setFormError('Enter a valid email.')
    if (form.role !== 'ADMIN' && !form.laundryId) return setFormError('Pick the laundry.')
    setSending(true)
    setFormError('')
    try {
      const res = await api.adminInvite({ email: form.email.trim(), role: form.role, laundryId: form.role === 'ADMIN' ? null : form.laundryId })
      toast(res.data.emailed ? `Invite emailed to ${res.data.email}` : `${res.data.email} invited. Ask them to sign in with this email.`)
      setForm({ ...form, email: '' })
      reload({ silent: true })
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSending(false)
    }
  }
  async function act(fn, msg) {
    try {
      await fn()
      toast(msg)
      reload({ silent: true })
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  return (
    <>
      <AdminHeader title="Team" subtitle="Invite laundry staff and riders by email. They sign in with that email and get their portal." />
      <form onSubmit={invite} className={`${panel} mb-4 grid items-end gap-2 sm:grid-cols-[1fr_11rem_11rem_auto]`}>
        <Input label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="name@gmail.com" />
        <Select label="Role" value={form.role} onChange={(role) => setForm({ ...form, role })} options={Object.entries(ROLE)} />
        <Select label="Laundry" value={form.role === 'ADMIN' ? '' : form.laundryId} onChange={(laundryId) => setForm({ ...form, laundryId })} options={form.role === 'ADMIN' ? [['', 'All (admin)']] : laundryOptions} />
        <Button type="submit" loading={sending}>Invite</Button>
        {formError && <p role="alert" className="text-sm font-medium text-red-700 sm:col-span-4">{formError}</p>}
      </form>

      {error ? <ErrorMessage error={error} onRetry={reload} /> : loading && !data ? <Skeleton className="h-48 rounded-2xl" /> : (
        <>
          <Table head={['Name', 'Role', 'Laundry', 'Contact', '']}>
            {data.members.map((m) => (
              <tr key={m.id}>
                <Td className="font-semibold">{m.fullName}</Td>
                <Td>{ROLE[m.role]}</Td>
                <Td>
                  {m.role === 'ADMIN' ? '—' : (
                    <select aria-label={`Laundry for ${m.fullName}`} value={m.laundryId ?? ''} onChange={(e) => act(() => api.adminUpdateMember(m.id, { role: m.role, laundryId: e.target.value }), `${m.fullName} moved`)} className="rounded-lg border border-line bg-white px-2 py-1 text-sm">
                      {laundryOptions.map(([v, t]) => <option key={v} value={v} disabled={!v}>{t}</option>)}
                    </select>
                  )}
                </Td>
                <Td className="text-navy-500">{m.email}{m.phone ? ` · ${m.phone}` : ''}</Td>
                <Td><button onClick={() => window.confirm(`Remove ${m.fullName} from the team? They are signed out and become a customer account.`) && act(() => api.adminRemoveMember(m.id), `${m.fullName} removed`)} className="font-semibold text-red-600 hover:underline">Remove</button></Td>
              </tr>
            ))}
          </Table>
          {data.invites.length > 0 && (
            <section className={`${panel} mt-4`}>
              <h2 className="font-bold">Waiting to sign in · {data.invites.length}</h2>
              <ul className="mt-2 divide-y divide-line text-sm">
                {data.invites.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 py-2">
                    <Mail className="size-4 text-amber-600" aria-hidden />
                    <span className="min-w-0 flex-1">{i.email} <span className="text-navy-500">· {ROLE[i.role]}{i.laundry ? ` · ${i.laundry}` : ''} · by {i.invitedBy}</span></span>
                    <button aria-label={`Cancel invite for ${i.email}`} onClick={() => act(() => api.adminCancelInvite(i.id), 'Invite cancelled')} className="rounded-lg p-1 text-navy-500 hover:bg-canvas"><X className="size-4" /></button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  )
}
