import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api, useApi, orderPhotoUrl } from '../../services/api-client'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Skeleton } from '../../components/ui/Spinner'
import { ErrorMessage } from '../../components/feedback/ErrorMessage'
import { useToast } from '../../components/feedback/Toast'
import { AdminHeader, PayBadge, Select, StatusBadge, STATUS_TEXT, Table, Td } from '../../features/team/components/AdminBits'
import { ProofPhoto } from '../../features/orders/components/OrderProof'
import { formatCurrency } from '../../utils/formatCurrency'
import { formatDateTime } from '../../utils/formatDate'

const STAGES = [['', 'All stages'], ['BOOKED', 'Booked'], ['PICKUP_RUN', 'Pickup run'], ['AT_LAUNDRY', 'At laundry'], ['WASHING', 'Washing'], ['PACKED', 'Packed'], ['OUT', 'Out'], ['DELIVERED', 'Delivered'], ['CANCELLED', 'Cancelled']]

/** Every step with who did it and when, plus the photos; Move before pickup. */
function OrderDetail({ reference, laundries, onClose, onMoved }) {
  const toast = useToast()
  const { data: o, loading, error } = useApi(() => api.adminOrder(reference), [reference])
  const [target, setTarget] = useState('')
  async function move() {
    try {
      const res = await api.adminMoveOrder(reference, target)
      toast(`${reference} moved to ${res.data.laundry}`)
      onMoved()
    } catch (err) {
      toast(err.message, 'error')
    }
  }
  return (
    <Modal open onClose={onClose} title={`Order ${reference}`} description={o ? `${o.customer?.fullName ?? ''} · ${o.items[0].serviceName} · ${o.laundry}` : undefined}>
      {error ? <p className="text-sm text-red-700">{error.message}</p> : loading || !o ? <Skeleton className="h-40 rounded-xl" /> : (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap gap-3">
            {o.pickupCheck?.hasPhoto && <div className="text-center"><ProofPhoto src={orderPhotoUrl(reference, 'pickup')} label="Photo at pickup" /><p className="mt-1 text-xs text-navy-500">Pickup</p></div>}
            {o.intake?.hasPhoto && <div className="text-center"><ProofPhoto src={orderPhotoUrl(reference, 'scale')} label="Scale photo" /><p className="mt-1 text-xs text-navy-500">Scale</p></div>}
            <div className="min-w-0 flex-1 space-y-0.5">
              {o.pickupCheck && <p>Counted <b>{o.pickupCheck.countedCount}</b> of {o.pickupCheck.expectedCount ?? '?'} {o.pickupCheck.matched ? '· matched' : `· not matched: “${o.pickupCheck.note}”`}</p>}
              {o.intake && <p>Weighed <b>{o.intake.weightKg ?? o.intake.count}</b>{o.intake.weightKg != null ? ' kg' : ' items'}</p>}
              {o.bill && <p>Bill <b>{formatCurrency(o.bill.totalPaise)}</b> · {o.payment.status.toLowerCase()}</p>}
              <p className="text-navy-500">Bag {o.bag.code ?? 'not yet'} · routed {o.routing.day} #{o.routing.seq ?? '–'}{o.routing.movedBy ? ` · moved by ${o.routing.movedBy}` : ''}</p>
            </div>
          </div>
          <ol className="space-y-2 border-l-2 border-line pl-4">
            {o.timeline.map((t, i) => (
              <li key={i}><b>{STATUS_TEXT[t.status] ?? t.status}</b> · {t.by} <span className="text-navy-500">· {formatDateTime(t.at)}</span>{t.note && <span className="block text-xs text-navy-500">{t.note}</span>}</li>
            ))}
          </ol>
          {o.currentStatus === 'BOOKED' && (
            <div className="flex items-end gap-2 border-t border-line pt-3">
              <Select label="Move to laundry" className="flex-1" value={target} onChange={setTarget} options={[['', 'Pick a laundry'], ...laundries.filter((l) => l.id !== o.laundryId && l.active).map((l) => [l.id, l.name])]} />
              <Button disabled={!target} onClick={move}>Move</Button>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

/** Every order across all laundries. */
export default function AdminOrdersPage() {
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState(null)
  const filters = { laundryId: params.get('laundryId') || '', stage: params.get('stage') || '', day: params.get('day') || '', q: params.get('q') || '', page: params.get('page') || '' }
  const set = (k, v) => { const p = new URLSearchParams(params); v ? p.set(k, v) : p.delete(k); if (k !== 'page') p.delete('page'); setParams(p, { replace: true }) }
  const { data, loading, error, reload } = useApi(() => api.adminOrders(filters), [params.toString()])
  const laundries = useApi(() => api.adminLaundries(), [])

  return (
    <>
      <AdminHeader title="Orders" subtitle="Every order across both laundries. Open one to see every step, photos, or move it before pickup." />
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Select label="Laundry" value={filters.laundryId} onChange={(v) => set('laundryId', v)} options={[['', 'All laundries'], ...(laundries.data ?? []).map((l) => [l.id, l.name])]} />
        <Select label="Stage" value={filters.stage} onChange={(v) => set('stage', v)} options={STAGES} />
        <label className="flex flex-col gap-1 text-xs font-semibold text-navy-500">Booked on<input type="date" value={filters.day} onChange={(e) => set('day', e.target.value)} className="h-10 rounded-xl border border-line bg-white px-3 text-sm text-navy-900" /></label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-navy-500">Order number<input value={filters.q} onChange={(e) => set('q', e.target.value)} placeholder="WL-10" className="h-10 rounded-xl border border-line bg-white px-3 text-sm text-navy-900" /></label>
      </div>
      {error ? <ErrorMessage error={error} onRetry={reload} /> : loading && !data ? <Skeleton className="h-64 rounded-2xl" /> : (
        <>
          <Table head={['Order', 'Customer', 'Laundry', 'Stage', 'Weight', 'Payment', '']}>
            {data.orders.map((o) => (
              <tr key={o.reference} className="hover:bg-canvas/60">
                <Td className="font-bold">{o.reference}</Td>
                <Td>{o.customer}</Td>
                <Td>{o.laundry}</Td>
                <Td><StatusBadge status={o.status} mismatch={o.mismatch} /></Td>
                <Td className="tabular-nums">{o.weightKg != null ? `${o.weightKg} kg` : '–'}</Td>
                <Td><PayBadge payment={o.payment} /></Td>
                <Td><button onClick={() => setOpen(o.reference)} className="font-semibold text-brand-700 hover:underline">{o.status === 'BOOKED' ? 'Move' : 'View'}</button></Td>
              </tr>
            ))}
            {!data.orders.length && <tr><Td colSpan={7} className="py-8 text-center text-navy-500">No orders match.</Td></tr>}
          </Table>
          <div className="mt-3 flex items-center justify-between text-sm text-navy-500">
            <span>{data.total} order{data.total === 1 ? '' : 's'}</span>
            <span className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={data.page <= 1} onClick={() => set('page', String(data.page - 1))}>Previous</Button>
              <Button size="sm" variant="secondary" disabled={data.page * data.pageSize >= data.total} onClick={() => set('page', String(data.page + 1))}>Next</Button>
            </span>
          </div>
        </>
      )}
      {open && <OrderDetail reference={open} laundries={laundries.data ?? []} onClose={() => setOpen(null)} onMoved={() => { setOpen(null); reload({ silent: true }) }} />}
    </>
  )
}
