import { useState } from 'react'
import { api, useApi } from '../../services/api-client'
import { Button } from '../../components/ui/Button'
import { Skeleton } from '../../components/ui/Spinner'
import { ErrorMessage } from '../../components/feedback/ErrorMessage'
import { AdminHeader, Table, Td } from '../../features/team/components/AdminBits'
import { formatDateTime } from '../../utils/formatDate'

const ROLE = { RIDER: 'Rider', STAFF: 'Laundry', ADMIN: 'Admin', CUSTOMER: 'Customer', SYSTEM: 'System' }
const label = (a) => a.charAt(0) + a.slice(1).toLowerCase().replace(/_/g, ' ')

/** Who did what, when. */
export default function AdminActivityPage() {
  const [page, setPage] = useState(1)
  const { data, loading, error, reload } = useApi(() => api.adminActivity(page), [page])
  return (
    <>
      <AdminHeader title="Activity log" subtitle="Every booking, pickup, weigh-in, stage change, payment and team change." />
      {error ? <ErrorMessage error={error} onRetry={reload} /> : loading && !data ? <Skeleton className="h-64 rounded-2xl" /> : (
        <>
          <Table head={['When', 'Who', 'What', 'Order', 'Laundry', 'Detail']}>
            {data.rows.map((r) => (
              <tr key={r.id}>
                <Td className="whitespace-nowrap text-navy-500">{formatDateTime(r.at)}</Td>
                <Td className="whitespace-nowrap">{r.who} <span className="text-xs text-navy-500">· {ROLE[r.role] ?? r.role}</span></Td>
                <Td className="whitespace-nowrap font-semibold">{label(r.action)}</Td>
                <Td>{r.reference ?? '–'}</Td>
                <Td>{r.laundry ?? '–'}</Td>
                <Td className="text-navy-500">{r.detail}</Td>
              </tr>
            ))}
            {!data.rows.length && <tr><Td colSpan={6} className="py-8 text-center text-navy-500">Nothing yet.</Td></tr>}
          </Table>
          <div className="mt-3 flex justify-end gap-2">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Newer</Button>
            <Button size="sm" variant="secondary" disabled={page * data.pageSize >= data.total} onClick={() => setPage(page + 1)}>Older</Button>
          </div>
        </>
      )}
    </>
  )
}
