import { Link } from 'react-router-dom'
import { api, useApi } from '../../services/api-client'
import { Skeleton } from '../../components/ui/Spinner'
import { ErrorMessage } from '../../components/feedback/ErrorMessage'
import { useToast } from '../../components/feedback/Toast'
import { AdminHeader, Table, Td } from '../../features/team/components/AdminBits'
import { Badge } from '../../features/team/components/LaundryBits'
import { ALERT_TONE } from '../laundry/LaundryHistoryPage'
import { formatDateTime } from '../../utils/formatDate'

/** Mismatches, unpaid and late orders. Mismatches stay until someone marks them sorted. */
export default function AdminAlertsPage() {
  const { data, loading, error, reload } = useApi(() => api.adminAlerts(), [])
  const laundries = useApi(() => api.adminLaundries(), [])
  const toast = useToast()
  const name = (id) => laundries.data?.find((l) => l.id === id)?.name ?? '—'
  async function resolve(ref) {
    try {
      await api.adminResolve(ref)
      toast(`${ref} marked sorted`)
      reload({ silent: true })
    } catch (err) {
      toast(err.message, 'error')
    }
  }
  return (
    <>
      <AdminHeader title="Alerts" subtitle="Count mismatches at pickup, bills unpaid for 2+ days, and orders past their delivery time." />
      {error ? <ErrorMessage error={error} onRetry={reload} /> : loading && !data ? <Skeleton className="h-48 rounded-2xl" /> : (
        <Table head={['Order', 'Problem', 'Customer', 'Laundry', 'Since', '']}>
          {data.map((a) => (
            <tr key={`${a.kind}-${a.reference}`}>
              <Td className="font-bold"><Link to={`/admin/orders?q=${a.reference}`} className="hover:underline">{a.reference}</Link></Td>
              <Td><Badge tone={ALERT_TONE[a.kind][1]}>{ALERT_TONE[a.kind][0]}</Badge> <span className="ml-1">{a.text}</span>{a.note && <span className="block text-xs text-navy-500">“{a.note}”</span>}</Td>
              <Td>{a.customer}</Td>
              <Td>{name(a.laundryId)}</Td>
              <Td className="text-navy-500">{formatDateTime(a.at)}</Td>
              <Td>{a.kind === 'MISMATCH' && <button onClick={() => resolve(a.reference)} className="font-semibold text-brand-700 hover:underline">Mark sorted</button>}</Td>
            </tr>
          ))}
          {!data.length && <tr><Td colSpan={6} className="py-8 text-center text-navy-500">No alerts. All good.</Td></tr>}
        </Table>
      )}
    </>
  )
}
