import { useState } from 'react'
import { api, useApi } from '../../services/api-client'
import { Skeleton } from '../../components/ui/Spinner'
import { ErrorMessage } from '../../components/feedback/ErrorMessage'
import { useToast } from '../../components/feedback/Toast'
import { AdminHeader, PayBadge, Select, StatusBadge, Table, Td } from '../../features/team/components/AdminBits'
import { StatTile } from '../../features/team/components/LaundryBits'
import { formatCurrency } from '../../utils/formatCurrency'
import { formatDateTime } from '../../utils/formatDate'

/** Money in today, money still owed, and every billed order. */
export default function AdminPaymentsPage() {
  const [status, setStatus] = useState('')
  const { data, loading, error, reload } = useApi(() => api.adminPayments(status), [status])
  const toast = useToast()
  async function confirm(ref) {
    try {
      await api.staffSetPayment(ref, 'PAID', 'UPI')
      toast(`${ref} marked paid`)
      reload({ silent: true })
    } catch (err) {
      toast(err.message, 'error')
    }
  }
  return (
    <>
      <AdminHeader title="Payments" subtitle="Money goes straight to the shop's UPI; riders confirm cash or UPI at the door." />
      {data && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile value={formatCurrency(data.totals.paidTodayPaise)} label="Paid today" />
          <StatTile value={formatCurrency(data.totals.upiTodayPaise)} label="UPI today" />
          <StatTile value={formatCurrency(data.totals.cashTodayPaise)} label="Cash today" />
          <StatTile value={formatCurrency(data.totals.outstandingPaise)} label={`Owed · ${data.totals.outstandingCount} orders`} />
        </div>
      )}
      <Select label="Show" className="mb-3 max-w-xs" value={status} onChange={setStatus} options={[['', 'All billed orders'], ['UNPAID', 'Unpaid'], ['PENDING', 'Customer says paid'], ['PAID', 'Paid']]} />
      {error ? <ErrorMessage error={error} onRetry={reload} /> : loading && !data ? <Skeleton className="h-48 rounded-2xl" /> : (
        <Table head={['Order', 'Customer', 'Laundry', 'Stage', 'Amount', 'Payment', 'When', '']}>
          {data.orders.map((o) => (
            <tr key={o.reference}>
              <Td className="font-bold">{o.reference}</Td>
              <Td>{o.customer}</Td>
              <Td>{o.laundry}</Td>
              <Td><StatusBadge status={o.status} /></Td>
              <Td className="font-semibold tabular-nums">{formatCurrency(o.totalPaise)}</Td>
              <Td><PayBadge payment={o.payment} />{o.method && <span className="ml-1 text-xs text-navy-500">{o.method}{o.confirmedBy ? ` · ${o.confirmedBy}` : ''}</span>}</Td>
              <Td className="text-navy-500">{formatDateTime(o.at)}</Td>
              <Td>{o.payment === 'PENDING' && <button onClick={() => confirm(o.reference)} className="font-semibold text-brand-700 hover:underline">Confirm</button>}</Td>
            </tr>
          ))}
          {!data.orders.length && <tr><Td colSpan={8} className="py-8 text-center text-navy-500">No billed orders yet.</Td></tr>}
        </Table>
      )}
    </>
  )
}
