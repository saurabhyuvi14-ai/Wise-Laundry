import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { api, useApi } from '../../services/api-client'
import { Skeleton } from '../../components/ui/Spinner'
import { ErrorMessage } from '../../components/feedback/ErrorMessage'
import { Badge, OrderRow } from '../../features/team/components/LaundryBits'
import { panel } from '../../features/team/teamUtils'
import { formatDateTime } from '../../utils/formatDate'

export const ALERT_TONE = { MISMATCH: ['Mismatch', 'amber'], UNPAID: ['Unpaid', 'red'], LATE: ['Late', 'amber'] }

/** Alerts for this laundry and the latest finished orders. */
export default function LaundryHistoryPage() {
  const { data, loading, error, reload } = useApi(() => api.laundryHistory(), [])
  if (error) return <ErrorMessage error={error} onRetry={reload} />
  if (loading && !data) return <Skeleton className="h-48 rounded-2xl" />
  return (
    <div className="space-y-4">
      <Link to="/laundry" className="inline-flex items-center gap-1 text-sm font-semibold text-navy-700"><ArrowLeft className="size-4" aria-hidden /> Today</Link>
      <section className="space-y-2">
        <h1 className="text-lg font-extrabold">Alerts · {data.alerts.length}</h1>
        {data.alerts.length ? (
          <ul className={`${panel} divide-y divide-line p-0`}>
            {data.alerts.map((a) => (
              <li key={`${a.kind}-${a.reference}`} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1"><b>{a.reference}</b> {a.text}<span className="block truncate text-xs text-navy-500">{a.customer}{a.note ? ` · “${a.note}”` : ''}</span></span>
                <Badge tone={ALERT_TONE[a.kind][1]}>{ALERT_TONE[a.kind][0]}</Badge>
              </li>
            ))}
          </ul>
        ) : <p className={`${panel} text-sm text-navy-500`}>No alerts. All good.</p>}
      </section>
      <section className="space-y-2">
        <h2 className="font-bold">Recently finished</h2>
        {data.recent.map((o) => <OrderRow key={o.reference} o={o} right={<span className="text-[11px] text-navy-500">{o.status === 'CANCELLED' ? 'Cancelled' : 'Delivered'} · {formatDateTime(o.at)}</span>} />)}
        {!data.recent.length && <p className="text-sm text-navy-500">Nothing yet.</p>}
      </section>
    </div>
  )
}
