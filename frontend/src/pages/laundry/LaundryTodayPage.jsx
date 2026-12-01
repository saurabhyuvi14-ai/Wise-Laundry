import { Link } from 'react-router-dom'
import { Inbox, ChevronRight, BellRing } from 'lucide-react'
import { api, useApi } from '../../services/api-client'
import { Button } from '../../components/ui/Button'
import { Skeleton } from '../../components/ui/Spinner'
import { EmptyState } from '../../components/feedback/EmptyState'
import { ErrorMessage } from '../../components/feedback/ErrorMessage'
import { Badge, OrderRow, StatTile } from '../../features/team/components/LaundryBits'
import { panel } from '../../features/team/teamUtils'

/** Counts by stage and the new orders routed here. */
export default function LaundryTodayPage() {
  const { data, loading, error, reload } = useApi(() => api.laundryToday(), [])
  if (error) return <ErrorMessage error={error} onRetry={reload} />
  if (loading && !data) return <div className="grid grid-cols-2 gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div>
  const { counts } = data
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-extrabold">{data.laundry.name}</h1>
        {data.yourDay && <Badge tone="green">Today is your day</Badge>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <StatTile value={counts.new} label="New" />
        <StatTile value={counts.awaitingPickup} label="Awaiting pickup" />
        <StatTile value={counts.atLaundry} label="At laundry" />
        <StatTile value={counts.readyToSend} label="Ready to send" />
      </div>
      {counts.toIntake > 0 && (
        <Link to="/laundry/intake" className={`${panel} flex items-center justify-between border-amber-200 bg-amber-50 p-3.5 text-sm font-semibold text-amber-900`}>
          {counts.toIntake} bag{counts.toIntake === 1 ? '' : 's'} picked up · scan in at Intake <ChevronRight className="size-4" aria-hidden />
        </Link>
      )}
      <section className="space-y-2">
        <h2 className="font-bold">New orders</h2>
        {data.newOrders.length ? (
          <>
            {data.newOrders.map((o) => <OrderRow key={o.reference} o={o} />)}
            <Button to="/laundry/pickups" className="w-full">Assign riders</Button>
          </>
        ) : (
          <div className={panel}><EmptyState icon={Inbox} title="No new orders" description="Orders routed to your laundry show up here." /></div>
        )}
      </section>
      <Link to="/laundry/history" className="flex items-center justify-center gap-1.5 text-sm font-semibold text-brand-700"><BellRing className="size-4" aria-hidden /> History & alerts</Link>
    </div>
  )
}
