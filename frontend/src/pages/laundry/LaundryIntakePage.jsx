import { useState } from 'react'
import { ScanLine, CheckCircle2, AlertTriangle } from 'lucide-react'
import { api, useApi, orderPhotoUrl } from '../../services/api-client'
import { ProofPhoto } from '../../features/orders/components/OrderProof'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { useToast } from '../../components/feedback/Toast'
import { QrScanModal } from '../../features/team/components/QrScanModal'
import { PhotoCapture } from '../../features/team/components/PhotoCapture'
import { Badge, OrderRow } from '../../features/team/components/LaundryBits'
import { panel } from '../../features/team/teamUtils'
import { formatCurrency } from '../../utils/formatCurrency'
import { cn } from '../../utils/cn'

/** Scan the bag, weigh it with a scale photo; "Reached laundry" sends the bill to the customer. */
export default function LaundryIntakePage() {
  const toast = useToast()
  const queue = useApi(() => api.laundryToday(), [])
  const [scanning, setScanning] = useState(false)
  const [order, setOrder] = useState(null)
  const [qty, setQty] = useState('')
  const [photo, setPhoto] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function scan(text) {
    const res = await api.laundryIntakeScan(text)
    setOrder(res.data)
    setQty('')
    setPhoto(null)
    setError('')
    setScanning(false)
  }

  const kg = order?.pricingUnit !== 'PIECE'
  const n = Number(qty)
  const bill = order && n > 0 ? Math.round((n * order.unitPricePaise * (1 + (order.expressPercent || 0) / 100)) / 100) * 100 : null

  async function save() {
    setSaving(true)
    setError('')
    try {
      const res = await api.laundryIntake(order.reference, { quantity: n, photo })
      toast(`${order.reference} reached laundry · bill ${formatCurrency(res.data.bill?.totalPaise)} sent`)
      setOrder(null)
      queue.reload({ silent: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const waiting = queue.data?.intakeQueue ?? []
  return (
    <div className="space-y-3">
      <h1 className="text-lg font-extrabold">Intake</h1>
      <button type="button" onClick={() => setScanning(true)} className="grid h-28 w-full place-items-center rounded-2xl border-2 border-dashed border-brand-500 bg-brand-50/50 font-bold text-brand-700">
        <span className="inline-flex items-center gap-2"><ScanLine className="size-5" aria-hidden /> Scan bag QR</span>
      </button>

      {order && (
        <section className="space-y-2.5">
          <div className={cn(panel, 'p-3.5')}>
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold">{order.bagCode} · {order.reference}</p>
              {order.pickupCheck?.matched === false ? <Badge tone="red">Not matched</Badge> : <Badge tone="green">Matched</Badge>}
            </div>
            <p className="text-sm text-navy-500">{order.customer} · {order.serviceName} · {order.pickupCheck?.countedCount ?? order.itemCount ?? '?'} items</p>
            {order.pickupCheck?.matched === false && (
              <p className="mt-1.5 flex items-start gap-1.5 text-sm text-amber-800"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> Rider counted {order.pickupCheck.countedCount} of {order.pickupCheck.expectedCount}: “{order.pickupCheck.note}”</p>
            )}
            {order.pickupCheck?.hasPhoto && (
              <div className="mt-2 flex items-center gap-3 text-sm text-navy-700">
                <ProofPhoto src={orderPhotoUrl(order.reference, 'pickup')} label={`Rider's photo at pickup · ${order.reference}`} />
                <span>Rider's photo at the door. Check it matches the bag.</span>
              </div>
            )}
          </div>
          <Input label={kg ? 'Weight (kg)' : 'Number of items'} type="number" inputMode="decimal" step={kg ? '0.1' : '1'} min="0" value={qty} onChange={(e) => setQty(e.target.value)} placeholder={kg ? '3.6' : '12'} />
          <PhotoCapture value={photo} onChange={setPhoto} label="Scale photo" />
          <div className={cn(panel, 'flex items-center justify-between p-3.5')}>
            <span className="text-sm text-navy-500">Bill{bill != null ? ' (before any delivery fee)' : ''}</span>
            <span className="text-lg font-extrabold tabular-nums">{bill != null ? formatCurrency(bill) : '—'}</span>
          </div>
          {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">{error}</p>}
          <Button className="w-full" size="lg" disabled={!(n > 0) || !photo} loading={saving} onClick={save}><CheckCircle2 className="size-5" aria-hidden /> Reached laundry</Button>
          {!(n > 0 && photo) && <p className="text-center text-xs text-navy-500">{!(n > 0) ? 'Enter the weight' : 'Take the scale photo'}</p>}
        </section>
      )}

      {!order && waiting.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-bold">Picked up, waiting to scan · {waiting.length}</h2>
          {waiting.map((o) => <OrderRow key={o.reference} o={o} right={<Badge tone={o.dropped ? 'green' : 'navy'}>{o.dropped ? 'Dropped' : 'With rider'}</Badge>} />)}
        </section>
      )}

      <QrScanModal open={scanning} onClose={() => setScanning(false)} onScan={scan} title="Scan bag QR" description="Scan the QR on a bag the rider dropped off." typeLabel="Bag code" placeholder="WL-B-0142" />
    </div>
  )
}
