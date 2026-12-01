import { Link } from 'react-router-dom'
import { Play, ScanLine, ChevronRight } from 'lucide-react'
import { api, useApi } from '../../services/api-client'
import { Button } from '../../components/ui/Button'
import { Skeleton } from '../../components/ui/Spinner'
import { ErrorMessage } from '../../components/feedback/ErrorMessage'
import { windowLabel } from '../../features/orders/components/LiveWashCard'
import { kmText, panel } from '../../features/team/teamUtils'
import { cn } from '../../utils/cn'

function Stat({ value, label }) {
  return (
    <div className={cn(panel, 'p-3.5')}>
      <p className="text-2xl font-extrabold tabular-nums">{value}</p>
      <p className="text-sm text-navy-500">{label}</p>
    </div>
  )
}

/** Both runs at a glance, each with one start button. */
export default function RiderTodayPage() {
  const { data, loading, error, reload } = useApi(() => api.riderToday(), [])
  if (error) return <ErrorMessage error={error} onRetry={reload} />
  if (loading && !data) return <div className="space-y-3"><Skeleton className="h-36 rounded-2xl" /><Skeleton className="h-32 rounded-2xl" /></div>

  const { pickupRun, deliveryRun, laundry, stats } = data
  const laundryName = laundry?.name ?? 'the laundry'
  return (
    <div className="space-y-3">
      <section className={cn(panel, 'border-brand-500 ring-1 ring-brand-500/40')} aria-label="Pickup run">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">Pickup run</h2>
          <span className="text-sm font-bold text-brand-700">{pickupRun.stops} stop{pickupRun.stops === 1 ? '' : 's'}</span>
        </div>
        <p className="mt-0.5 text-sm text-navy-500">{pickupRun.windowAt ? windowLabel(pickupRun.windowAt) : 'No pickups given to you yet'} · {laundryName}</p>
        {pickupRun.stops > 0 ? (
          <Button to="/rider/pickups" className="mt-3 w-full"><Play className="size-4 fill-current" aria-hidden /> Start pickup run</Button>
        ) : pickupRun.toDrop > 0 ? (
          <Button to="/rider/pickups" variant="soft" className="mt-3 w-full">Drop {pickupRun.toDrop} bag{pickupRun.toDrop === 1 ? '' : 's'} at {laundryName}</Button>
        ) : null}
      </section>

      <section className={panel} aria-label="Delivery run">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">Delivery run</h2>
          <span className="text-sm font-bold text-brand-700">{deliveryRun.toCollect} bag{deliveryRun.toCollect === 1 ? '' : 's'}</span>
        </div>
        <p className="mt-0.5 text-sm text-navy-500">{deliveryRun.out ? `${deliveryRun.out} out for delivery now` : `Collect from ${laundryName}`}</p>
        {deliveryRun.out > 0 ? (
          <Button to="/rider/deliveries" className="mt-3 w-full">Continue deliveries <ChevronRight className="size-4" aria-hidden /></Button>
        ) : deliveryRun.toCollect > 0 ? (
          <Button to="/rider/deliveries" variant="secondary" className="mt-3 w-full border-brand-500 text-brand-700"><ScanLine className="size-4" aria-hidden /> Scan bags to start</Button>
        ) : null}
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Stat value={stats.doneToday} label="Done today" />
        <Stat value={kmText(stats.kmToday) || '0 km'} label="Travelled" />
      </div>
      <p className="px-1 text-center text-xs text-navy-500">Jobs are given to you by {laundryName}. <Link to="/rider/history" className="font-semibold text-brand-700">See history</Link></p>
    </div>
  )
}
