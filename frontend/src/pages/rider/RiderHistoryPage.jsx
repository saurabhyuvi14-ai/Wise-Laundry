import { History, PackageCheck, Truck } from 'lucide-react'
import { api, useApi } from '../../services/api-client'
import { Skeleton } from '../../components/ui/Spinner'
import { EmptyState } from '../../components/feedback/EmptyState'
import { ErrorMessage } from '../../components/feedback/ErrorMessage'
import { formatDateTime } from '../../utils/formatDate'
import { panel } from '../../features/team/teamUtils'
import { cn } from '../../utils/cn'

/** Last two weeks of jobs this rider finished. */
export default function RiderHistoryPage() {
  const { data, loading, error, reload } = useApi(() => api.riderHistory(), [])
  if (error) return <ErrorMessage error={error} onRetry={reload} />
  if (loading && !data) return <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>

  return (
    <div className="space-y-3">
      <h1 className="text-lg font-extrabold">History</h1>
      <div className="grid grid-cols-2 gap-3">
        <div className={cn(panel, 'p-3.5')}><p className="text-2xl font-extrabold">{data.totals.pickups}</p><p className="text-sm text-navy-500">Pickups · 14 days</p></div>
        <div className={cn(panel, 'p-3.5')}><p className="text-2xl font-extrabold">{data.totals.deliveries}</p><p className="text-sm text-navy-500">Deliveries · 14 days</p></div>
      </div>
      {data.jobs.length ? (
        <ul className={cn(panel, 'divide-y divide-line p-0')}>
          {data.jobs.map((j) => (
            <li key={`${j.reference}-${j.kind}`} className="flex items-center gap-3 px-4 py-3 text-sm">
              {j.kind === 'PICKUP' ? <PackageCheck className="size-4 text-sky-600" aria-hidden /> : <Truck className="size-4 text-brand-700" aria-hidden />}
              <span className="min-w-0 flex-1"><b>{j.customerName}</b> · {j.reference}<span className="block text-xs text-navy-500">{j.kind === 'PICKUP' ? 'Picked up' : 'Delivered'} · {formatDateTime(j.at)}</span></span>
            </li>
          ))}
        </ul>
      ) : (
        <div className={panel}><EmptyState icon={History} title="Nothing yet" description="Your finished pickups and deliveries show up here." /></div>
      )}
    </div>
  )
}
