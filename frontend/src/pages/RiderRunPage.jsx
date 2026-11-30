import { Phone, Navigation, PackageCheck, Truck, ClipboardList, MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api, useApi } from '../services/api-client'
import { PageHeader } from '../components/ui/PageHeader'
import { Button } from '../components/ui/Button'
import { Skeleton } from '../components/ui/Spinner'
import { EmptyState } from '../components/feedback/EmptyState'
import { ErrorMessage } from '../components/feedback/ErrorMessage'
import { formatSlot } from '../utils/formatDate'
import { cn } from '../utils/cn'

function mapsHref(stop) {
  if (stop.coordinates?.lat != null) return `https://www.google.com/maps/search/?api=1&query=${stop.coordinates.lat},${stop.coordinates.lng}`
  const q = [stop.address.line1, stop.address.line2, stop.address.city, stop.address.postalCode].filter(Boolean).join(', ')
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
}

function Stop({ stop }) {
  const pickup = stop.type === 'PICKUP'
  const addr = [stop.address.line1, stop.address.line2, stop.address.landmark, stop.address.city, stop.address.postalCode].filter(Boolean).join(', ')
  return (
    <li className="flex gap-3 rounded-2xl border border-line bg-white p-4">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-700 text-sm font-bold text-white">{stop.seq}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold', pickup ? 'bg-sky-50 text-sky-700' : 'bg-brand-50 text-brand-700')}>
            {pickup ? <PackageCheck className="size-3.5" aria-hidden /> : <Truck className="size-3.5" aria-hidden />}
            {pickup ? 'Pick up' : 'Deliver'}
          </span>
          <span className="font-semibold tabular-nums text-navy-500">{stop.reference}</span>
        </div>
        <p className="mt-1 font-semibold">{stop.customer.name}</p>
        <p className="flex items-start gap-1 text-sm text-navy-500"><MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {addr}</p>
        {pickup && stop.pickupWindow && <p className="mt-0.5 text-sm text-navy-500">Window: {formatSlot(stop.pickupWindow.at, stop.pickupWindow.slotHours)}</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          <a href={mapsHref(stop)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-800">
            <Navigation className="size-4" aria-hidden /> Navigate
          </a>
          {stop.customer.phone && (
            <a href={`tel:${stop.customer.phone}`} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm font-semibold text-navy-700 hover:bg-canvas">
              <Phone className="size-4" aria-hidden /> Call
            </a>
          )}
        </div>
      </div>
    </li>
  )
}

/** Rider only: the day's pickups and drops in one ordered, navigable sequence. */
export default function RiderRunPage() {
  const { data, loading, error, reload } = useApi(() => api.staffRun(), [])

  return (
    <>
      <PageHeader
        title="My run"
        description="Your pickups and drops for today, ordered to drive in sequence. Mark each step done in the jobs list."
        action={<Button variant="secondary" size="sm" to="/staff"><ClipboardList className="size-4" aria-hidden /> Jobs & actions</Button>}
      />

      {error ? (
        <ErrorMessage error={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>
      ) : data?.stops?.length ? (
        <>
          <p className="mb-4 text-sm text-navy-500">{data.counts.pickups} to pick up · {data.counts.drops} to deliver</p>
          <ol className="space-y-3">
            {data.stops.map((s) => <Stop key={`${s.type}-${s.id}`} stop={s} />)}
          </ol>
        </>
      ) : (
        <EmptyState icon={Navigation} title="No stops yet" description="When staff assign you pickups or deliveries, your route shows up here in order." action={<Button to="/staff">Go to jobs</Button>} />
      )}
    </>
  )
}
