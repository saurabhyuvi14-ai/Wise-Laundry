import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Navigation, PackageCheck, Warehouse, CheckCircle2, AlertTriangle } from 'lucide-react'
import { api, useApi } from '../../services/api-client'
import { Button } from '../../components/ui/Button'
import { Skeleton } from '../../components/ui/Spinner'
import { EmptyState } from '../../components/feedback/EmptyState'
import { ErrorMessage } from '../../components/feedback/ErrorMessage'
import { useToast } from '../../components/feedback/Toast'
import { windowLabel } from '../../features/orders/components/LiveWashCard'
import { kmText, mapsRouteUrl, panel } from '../../features/team/teamUtils'
import { cn } from '../../utils/cn'

/** Stops already sorted into the shortest order from the laundry. */
export default function RiderPickupsPage() {
  const { data, loading, error, reload } = useApi(() => api.riderPickups(), [])
  const toast = useToast()
  const [dropping, setDropping] = useState(false)

  async function drop() {
    setDropping(true)
    try {
      const res = await api.riderDrop()
      toast(`${res.data.dropped} bag${res.data.dropped === 1 ? '' : 's'} handed to the laundry`)
      reload()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setDropping(false)
    }
  }

  if (error) return <ErrorMessage error={error} onRetry={reload} />
  if (loading && !data) return <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>

  const route = mapsRouteUrl(data.stops)
  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between">
        <h1 className="text-lg font-extrabold">Pickup run</h1>
        <span className="text-sm font-semibold text-navy-500">{data.windowAt ? windowLabel(data.windowAt) : ''}{data.totalKm ? ` · ${kmText(data.totalKm)}` : ''}</span>
      </div>

      {data.stops.length ? (
        <>
          <ol className="space-y-2">
            {data.stops.map((s) => (
              <li key={s.reference}>
                <Link to={`/rider/stops/${s.reference}`} className={cn(panel, 'flex items-center gap-3 p-3.5 transition hover:border-brand-500')}>
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-700 text-xs font-bold text-white">{s.seq}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{s.customer.name}</span>
                    <span className="block truncate text-xs text-navy-500">{s.reference} · {s.expectedCount != null ? `${s.expectedCount} items` : s.serviceName}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-0.5">
                    {s.bag.newBag && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-bold text-brand-700">New bag</span>}
                    <span className="text-xs text-navy-500 tabular-nums">{kmText(s.legKm)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
          {route && (
            <Button href={route} target="_blank" rel="noreferrer" className="w-full"><Navigation className="size-4" aria-hidden /> Open route in Google Maps</Button>
          )}
        </>
      ) : (
        <div className={panel}><EmptyState icon={PackageCheck} title="No pickups right now" description="When the laundry adds stops to your run, they show up here in driving order." /></div>
      )}

      {data.pickedUp.length > 0 && (
        <section className={panel} aria-label="Picked up">
          <h2 className="font-bold">Picked up · {data.pickedUp.length}</h2>
          <ul className="mt-2 divide-y divide-line text-sm">
            {data.pickedUp.map((s) => (
              <li key={s.reference} className="flex items-center gap-2 py-2">
                {s.matched ? <CheckCircle2 className="size-4 text-brand-700" aria-hidden /> : <AlertTriangle className="size-4 text-amber-600" aria-hidden />}
                <span className="flex-1 font-semibold">{s.customer.name}</span>
                <span className="text-navy-500">{s.bag.code} · {s.countedCount} items</span>
              </li>
            ))}
          </ul>
          <Button onClick={drop} loading={dropping} variant="soft" className="mt-3 w-full"><Warehouse className="size-4" aria-hidden /> Drop at {data.laundry?.name ?? 'laundry'}</Button>
        </section>
      )}
    </div>
  )
}
