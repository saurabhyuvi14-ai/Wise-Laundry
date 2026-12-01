import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Phone, Navigation, ScanLine, CheckCircle2, Minus, Plus, Banknote, QrCode, Smartphone } from 'lucide-react'
import { api, useApi } from '../../services/api-client'
import { Button } from '../../components/ui/Button'
import { Skeleton } from '../../components/ui/Spinner'
import { ErrorMessage } from '../../components/feedback/ErrorMessage'
import { useToast } from '../../components/feedback/Toast'
import { UpiQr } from '../../features/orders/components/Payment'
import { PhotoCapture } from '../../features/team/components/PhotoCapture'
import { QrScanModal } from '../../features/team/components/QrScanModal'
import { mapsPlaceUrl, panel } from '../../features/team/teamUtils'
import { formatCurrency } from '../../utils/formatCurrency'
import { cn } from '../../utils/cn'

const BAG = /WL-B-\d{4,6}/i

function Row({ children, className }) {
  return <div className={cn(panel, 'flex items-center justify-between gap-3 p-3.5', className)}>{children}</div>
}

/** At the door for a pickup: bag, count, matched or not, photo, then Picked up. */
function PickupStop({ stop, onDone }) {
  const toast = useToast()
  const [bag, setBag] = useState('')
  const [scanning, setScanning] = useState(false)
  const [count, setCount] = useState(stop.expectedCount ?? 0)
  const [matched, setMatched] = useState(null)
  const [note, setNote] = useState('')
  const [photo, setPhoto] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const ready = bag && matched !== null && (matched || note.trim().length >= 3) && photo
  const missing = !bag ? 'Scan the bag first' : matched === null ? 'Choose Matched or Not matched' : !matched && note.trim().length < 3 ? 'Add a short note' : !photo ? 'Take the photo' : ''

  async function save() {
    setSaving(true)
    setError('')
    try {
      await api.riderPickup(stop.reference, { bagCode: bag, countedCount: count, matched, note: matched ? '' : note.trim(), photo })
      toast(`${stop.reference} picked up`)
      onDone()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-2.5">
      <Row>
        <span>
          <span className="block font-bold">Bag {bag || stop.bag.code || ''}</span>
          <span className="block text-xs text-navy-500">{stop.bag.newBag && !bag ? 'First order: scan the new bag you give them' : 'Scan the QR on the bag'}</span>
        </span>
        {bag ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-700"><CheckCircle2 className="size-3.5" aria-hidden /> Scanned</span>
        ) : (
          <Button size="sm" onClick={() => setScanning(true)}><ScanLine className="size-4" aria-hidden /> Scan</Button>
        )}
      </Row>

      <Row>
        <span>
          <span className="block font-bold">Expected items</span>
          <span className="block text-xs text-navy-500">{stop.bookedItems.map((i) => `${i.name} × ${i.count}`).join(', ') || 'Customer did not list them'}</span>
        </span>
        <span className="text-xl font-extrabold tabular-nums">{stop.expectedCount ?? '–'}</span>
      </Row>

      <Row>
        <span className="font-bold">Counted</span>
        <span className="flex items-center gap-2">
          <button type="button" aria-label="One fewer" onClick={() => setCount((n) => Math.max(0, n - 1))} className="grid size-9 place-items-center rounded-lg border border-line active:scale-95"><Minus className="size-4" /></button>
          <span className="w-8 text-center text-xl font-extrabold tabular-nums" aria-live="polite">{count}</span>
          <button type="button" aria-label="One more" onClick={() => setCount((n) => Math.min(500, n + 1))} className="grid size-9 place-items-center rounded-lg border border-brand-500 bg-brand-50 text-brand-700 active:scale-95"><Plus className="size-4" /></button>
        </span>
      </Row>

      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Does the count match?">
        {[[true, 'Matched'], [false, 'Not matched']].map(([value, label]) => (
          <button
            key={label}
            type="button"
            role="radio"
            aria-checked={matched === value}
            onClick={() => setMatched(value)}
            className={cn('h-11 rounded-xl border text-sm font-bold transition',
              matched === value ? (value ? 'border-brand-700 bg-brand-700 text-white' : 'border-amber-500 bg-amber-500 text-white') : 'border-line bg-white text-navy-700')}
          >
            {label}
          </button>
        ))}
      </div>
      {matched === false && (
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={300} placeholder={`e.g. Counted ${count}: 2 shirts missing, customer informed`}
          className="w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-[16px] outline-none focus:border-brand-500 sm:text-sm" aria-label="What does not match" />
      )}

      <PhotoCapture value={photo} onChange={setPhoto} label="Photo of the clothes" />

      {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">{error}</p>}
      <Button className="w-full" size="lg" disabled={!ready} loading={saving} onClick={save}>Picked up</Button>
      {!ready && <p className="text-center text-xs text-navy-500">{missing}</p>}

      <QrScanModal
        open={scanning}
        onClose={() => setScanning(false)}
        title="Scan the bag"
        description={stop.bag.code ? `This customer's bag is ${stop.bag.code}.` : 'Scan the new bag you are giving this customer.'}
        typeLabel="Bag code"
        placeholder="WL-B-0142"
        onScan={(text) => {
          const code = text.match(BAG)?.[0]?.toUpperCase()
          if (!code) throw new Error('That is not a Wise Laundry bag.')
          if (stop.bag.code && code !== stop.bag.code) throw new Error(`Wrong bag. Look for ${stop.bag.code}.`)
          setBag(code)
          setScanning(false)
        }}
      />
    </div>
  )
}

/** At the door for a delivery: paid? then scan the customer's QR. */
function DeliveryStop({ stop, onChanged, onDone }) {
  const toast = useToast()
  const [scanning, setScanning] = useState(false)
  const [paying, setPaying] = useState(null)
  const paid = stop.payment === 'PAID'

  async function markPaid(method) {
    setPaying(method)
    try {
      await api.riderPayment(stop.reference, method)
      toast(`${formatCurrency(stop.totalPaise)} received by ${method === 'CASH' ? 'cash' : 'UPI'}`)
      onChanged()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setPaying(null)
    }
  }

  return (
    <div className="space-y-2.5">
      <Row>
        <span className="font-bold">Bag {stop.bag.code}</span>
        <span className="text-xl font-extrabold tabular-nums">{formatCurrency(stop.totalPaise)}</span>
      </Row>

      {paid ? (
        <Row className="border-brand-200 bg-brand-50/60"><span className="inline-flex items-center gap-2 font-bold text-brand-800"><CheckCircle2 className="size-5" aria-hidden /> Paid</span></Row>
      ) : (
        <section className={panel}>
          <h2 className="font-bold">1. Collect payment</h2>
          {stop.upi ? (
            <div className="mt-3 flex flex-col items-center gap-2 text-center">
              <UpiQr value={stop.upi.link} size={168} />
              <p className="text-sm text-navy-500">Customer scans with any UPI app. Check their success screen.</p>
            </div>
          ) : <p className="mt-1 text-sm text-navy-500">Take UPI to the shop's ID or cash.</p>}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button variant="secondary" loading={paying === 'UPI'} onClick={() => markPaid('UPI')}><Smartphone className="size-4" aria-hidden /> Paid by UPI</Button>
            <Button variant="secondary" loading={paying === 'CASH'} onClick={() => markPaid('CASH')}><Banknote className="size-4" aria-hidden /> Took cash</Button>
          </div>
        </section>
      )}

      <section className={panel}>
        <h2 className="font-bold">{paid ? '' : '2. '}Hand over</h2>
        <p className="mt-0.5 text-sm text-navy-500">Ask the customer to open their order and show the QR.</p>
        <Button className="mt-3 w-full" size="lg" disabled={!paid} onClick={() => setScanning(true)}><QrCode className="size-5" aria-hidden /> Scan customer QR</Button>
      </section>

      <QrScanModal
        open={scanning}
        onClose={() => setScanning(false)}
        title="Scan the customer's QR"
        description="It's on their order page. You can also type the 4-digit code."
        typeLabel="4-digit code"
        placeholder="4821"
        onScan={async (text) => {
          await api.riderDeliver(stop.reference, text)
          setScanning(false)
          toast(`${stop.reference} delivered`)
          onDone()
        }}
      />
    </div>
  )
}

export default function RiderStopPage() {
  const { ref } = useParams()
  const navigate = useNavigate()
  const { data: stop, loading, error, reload } = useApi(() => api.riderStop(ref), [ref])

  if (error) return <ErrorMessage error={error} onRetry={reload} />
  if (loading && !stop) return <div className="space-y-2.5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-2xl" />)}</div>

  const back = stop.type === 'DELIVERY' ? '/rider/deliveries' : '/rider/pickups'
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <button onClick={() => navigate(back)} className="inline-flex items-center gap-1 text-sm font-semibold text-navy-700"><ArrowLeft className="size-4" aria-hidden /> {stop.type === 'DELIVERY' ? 'Delivery run' : 'Pickup run'}</button>
        {stop.customer.phone && <a href={`tel:${stop.customer.phone}`} className="inline-flex items-center gap-1 text-sm font-bold text-brand-700"><Phone className="size-4" aria-hidden /> Call</a>}
      </div>

      <section className={panel}>
        <p className="font-bold">{stop.customer.name} · {stop.reference}</p>
        <p className="mt-0.5 text-sm text-navy-500">{stop.address}</p>
        {stop.instructions && <p className="mt-1 text-sm text-navy-700">“{stop.instructions}”</p>}
        <a href={mapsPlaceUrl(stop)} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-brand-700"><Navigation className="size-4" aria-hidden /> Navigate</a>
      </section>

      {stop.type === 'PICKUP' && <PickupStop stop={stop} onDone={() => navigate('/rider/pickups')} />}
      {stop.type === 'DELIVERY' && <DeliveryStop stop={stop} onChanged={() => reload({ silent: true })} onDone={() => navigate('/rider/deliveries')} />}
      {stop.type === 'DONE' && <p className={cn(panel, 'text-center text-sm text-navy-500')}>This job is done.</p>}
    </div>
  )
}
