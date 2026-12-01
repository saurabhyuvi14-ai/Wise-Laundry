import { useState } from 'react'
import { Truck } from 'lucide-react'
import { api, useApi } from '../../services/api-client'
import { Button } from '../../components/ui/Button'
import { Skeleton } from '../../components/ui/Spinner'
import { EmptyState } from '../../components/feedback/EmptyState'
import { ErrorMessage } from '../../components/feedback/ErrorMessage'
import { useToast } from '../../components/feedback/Toast'
import { OrderRow, RiderPicker, Badge } from '../../features/team/components/LaundryBits'
import { panel } from '../../features/team/teamUtils'

/** Packed bags go to a rider's delivery run; the rider scans them out. */
export default function LaundryDispatchPage() {
  const { data, loading, error, reload } = useApi(() => api.laundryDispatch(), [])
  const toast = useToast()
  const [picked, setPicked] = useState([])
  const [riderId, setRiderId] = useState(null)
  const [saving, setSaving] = useState(false)

  if (error) return <ErrorMessage error={error} onRetry={reload} />
  if (loading && !data) return <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>

  const rider = data.riders.find((r) => r.id === riderId)
  const toggle = (ref) => setPicked((p) => (p.includes(ref) ? p.filter((x) => x !== ref) : [...p, ref]))
  async function assign() {
    setSaving(true)
    try {
      const res = await api.laundryAssign({ riderId, references: picked, stage: 'DELIVERY' })
      toast(`${res.data.assigned} bag${res.data.assigned === 1 ? '' : 's'} for ${res.data.rider}'s delivery run`)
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
      <h1 className="text-lg font-extrabold">Dispatch</h1>
      {data.packed.length ? (
        <section className="space-y-2">
          <p className="text-sm font-semibold text-navy-500">Packed · select bags, then choose the delivery rider</p>
          {data.packed.map((o) => (
            <OrderRow key={o.reference} o={o} selected={picked.includes(o.reference)} onToggle={() => toggle(o.reference)}
              right={o.rider ? <Badge tone="navy">{o.rider.fullName}</Badge> : <Badge tone={o.payment === 'PAID' ? 'green' : 'navy'}>{o.payment === 'PAID' ? 'Paid' : 'Unpaid'}</Badge>} />
          ))}
          <RiderPicker riders={data.riders} value={riderId} onChange={setRiderId} />
          <Button className="w-full" disabled={!picked.length || !riderId} loading={saving} onClick={assign}>
            {picked.length && rider ? `Give ${picked.length} to ${rider.fullName.split(' ')[0]}'s delivery run` : 'Select bags and a rider'}
          </Button>
        </section>
      ) : (
        <div className={panel}><EmptyState icon={Truck} title="Nothing packed yet" description="Bags you mark Packed in Process show up here." /></div>
      )}
      {data.out.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-bold">Out for delivery · {data.out.length}</h2>
          {data.out.map((o) => <OrderRow key={o.reference} o={o} right={<Badge tone="navy">{o.rider?.fullName ?? '—'}</Badge>} />)}
        </section>
      )}
    </div>
  )
}
