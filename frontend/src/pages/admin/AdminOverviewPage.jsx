import { Link } from 'react-router-dom'
import { api, useApi } from '../../services/api-client'
import { Skeleton } from '../../components/ui/Spinner'
import { ErrorMessage } from '../../components/feedback/ErrorMessage'
import { AdminHeader } from '../../features/team/components/AdminBits'
import { Badge, StatTile } from '../../features/team/components/LaundryBits'
import { ALERT_TONE } from '../laundry/LaundryHistoryPage'
import { panel } from '../../features/team/teamUtils'
import { formatCurrency } from '../../utils/formatCurrency'
import { cn } from '../../utils/cn'

const PIPELINE = [['BOOKED', 'Booked'], ['PICKUP_RUN', 'Pickup run'], ['AT_LAUNDRY', 'At laundry'], ['WASHING', 'Washing'], ['PACKED', 'Packed'], ['OUT', 'Out'], ['DELIVERED', 'Delivered']]

/** Whose day it is, where the next order goes, the pipeline, alerts and live runs. */
export default function AdminOverviewPage() {
  const { data, loading, error, reload } = useApi(() => api.adminOverview(), [])
  if (error) return <ErrorMessage error={error} onRetry={reload} />
  if (loading && !data) return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>

  const weekday = new Date(`${data.day}T12:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'Asia/Kolkata' })
  const { routing } = data
  return (
    <>
      <AdminHeader title={`Today · ${weekday}`} action={routing.dayLaundry && <Badge tone="green">{routing.dayLaundry.name}'s day</Badge>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile value={data.ordersToday} label="Orders today" />
        {data.perLaundry.map((l, i) => <StatTile key={l.id} value={l.today} label={`${l.name} (block ${i + 1})`} />)}
        <StatTile value={formatCurrency(data.paidTodayPaise)} label="Paid today" />
      </div>
      {routing.next && <p className="mt-3 text-sm text-navy-700">Next order goes to <b>{routing.next.name}</b> · {routing.leftInBlock} left in this block of {routing.blockSize}</p>}

      <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {PIPELINE.map(([key, label]) => (
          <Link key={key} to={`/admin/orders?stage=${key}`} className={cn(panel, 'p-3 text-center transition hover:border-brand-500')}>
            <p className="text-xl font-extrabold tabular-nums">{data.pipeline[key]}</p>
            <p className="text-xs text-navy-500">{label}</p>
          </Link>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className={panel}>
          <div className="flex items-center justify-between"><h2 className="font-bold">Alerts</h2><Link to="/admin/alerts" className="text-sm font-semibold text-brand-700">All {data.alertCount}</Link></div>
          <ul className="mt-2 space-y-1.5 text-sm">
            {data.alerts.map((a) => (
              <li key={`${a.kind}-${a.reference}`} className="flex items-center justify-between gap-2"><span><b>{a.reference}</b> {a.text}</span><Badge tone={ALERT_TONE[a.kind][1]}>{ALERT_TONE[a.kind][0]}</Badge></li>
            ))}
            {!data.alerts.length && <li className="text-navy-500">No alerts.</li>}
          </ul>
        </section>
        <section className={panel}>
          <h2 className="font-bold">Live runs</h2>
          <ul className="mt-2 space-y-1.5 text-sm">
            {data.liveRuns.map((r) => <li key={`${r.rider}-${r.kind}`} className="flex justify-between"><span>{r.rider} · {r.kind}</span><span className="text-navy-500">stop {r.stop} of {r.of}</span></li>)}
            {!data.liveRuns.length && <li className="text-navy-500">No rider is on a run right now.</li>}
          </ul>
        </section>
      </div>
    </>
  )
}
