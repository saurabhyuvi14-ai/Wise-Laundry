import { useState } from 'react'
import { PackageCheck, UserPlus } from 'lucide-react'
import { api, useApi } from '../../services/api-client'
import { Button } from '../../components/ui/Button'
import { Skeleton } from '../../components/ui/Spinner'
import { EmptyState } from '../../components/feedback/EmptyState'
import { ErrorMessage } from '../../components/feedback/ErrorMessage'
import { useToast } from '../../components/feedback/Toast'
import { windowLabel } from '../../features/orders/components/LiveWashCard'
import { OrderRow, RiderPicker, Badge } from '../../features/team/components/LaundryBits'
import { panel } from '../../features/team/teamUtils'

/** Select orders, then choose a rider: they go into that rider's pickup run. */
export default function LaundryPickupsPage() {
  const { data, loading, error, reload } = useApi(() => api.laundryPickups(), [])
  const toast = useToast()
  const [picked, setPicked] = useState([])
  const [riderId, setRiderId] = useState(null)
  const [saving, setSaving] = useState(false)

  if (error) return <ErrorMessage error={error} onRetry={reload} />
  if (loading && !data) return <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>

  const open = data.orders.filter((o) => !o.rider)
  const assigned = data.orders.filter((o) => o.rider)
  const windows = [...new Set(open.map((o) => o.pickupScheduledAt))]
  const rider = data.riders.find((r) => r.id === riderId)
  const toggle = (ref) => setPicked((p) => (p.includes(ref) ? p.filter((x) => x !== ref) : [...p, ref]))

  async function assign() {
    setSaving(true)
    try {
      const res = await api.laundryAssign({ riderId, references: picked })
      toast(`${res.data.assigned} added to ${res.data.rider}'s pickup run`)
      setPicked([])
      reload({ silent: true })
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-extrabold">Pickups</h1>
      {open.length ? windows.map((w) => (
        <section key={w} className="space-y-2">
          <p className="text-sm font-semibold text-navy-500">{windowLabel(w)} · select orders, then choose a rider</p>
          {open.filter((o) => o.pickupScheduledAt === w).map((o) => <OrderRow key={o.reference} o={o} selected={picked.includes(o.reference)} onToggle={() => toggle(o.reference)} />)}
        </section>
      )) : (
        <div className={panel}><EmptyState icon={PackageCheck} title="Every pickup has a rider" description="New orders waiting for a rider show up here." /></div>
      )}

      {open.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-bold">Rider</h2>
          {data.riders.length ? <RiderPicker riders={data.riders} value={riderId} onChange={setRiderId} /> : (
            <p className={`${panel} flex items-center gap-2 text-sm text-navy-700`}><UserPlus className="size-4 text-brand-700" aria-hidden /> No riders yet. Use <b>Invite rider</b> at the top.</p>
          )}
          {data.invites.length > 0 && <p className="text-xs text-navy-500">{data.invites.length} invited rider{data.invites.length === 1 ? '' : 's'} will appear here once they sign in.</p>}
          <Button className="w-full" disabled={!picked.length || !riderId} loading={saving} onClick={assign}>
            {picked.length && rider ? `Add ${picked.length} to ${rider.fullName.split(' ')[0]}'s pickup run` : 'Select orders and a rider'}
          </Button>
        </section>
      )}

      {assigned.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-bold">On a pickup run · {assigned.length}</h2>
          {assigned.map((o) => <OrderRow key={o.reference} o={o} right={<Badge tone="navy">{o.rider.fullName}</Badge>} />)}
        </section>
      )}
    </div>
  )
}
