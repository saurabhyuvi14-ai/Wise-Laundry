import { Info, ArrowRight } from 'lucide-react'
import { Button } from '../../../components/ui/Button'
import { ADDRESS_LABELS } from '../../addresses/components/AddressCard'
import { formatCurrency, UNIT_LABEL } from '../../../utils/formatCurrency'
import { formatShortDate } from '../../../utils/formatDate'
import { slotLabel } from './PickupSchedule'
import { hoursText } from './DeliverySpeed'
import { estimateClothes, kg } from './ClothesPicker'

function Row({ label, value, muted }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line py-2.5 text-sm last:border-0 sm:py-3">
      <dt className="text-navy-500">{label}</dt>
      <dd className={muted ? 'text-right text-navy-400' : 'text-right font-semibold'}>{value}</dd>
    </div>
  )
}

export function BookingSummary({ service, express, address, date, slotHour, bag, bagReady, items, clothes, stepsDone, totalSteps, addressServiceable = true, submitting, onSubmit }) {
  const ready = stepsDone === totalSteps && addressServiceable
  const est = estimateClothes(service, items.data ?? [], clothes, express)
  const scheduled = date && slotHour != null
  return (
    <aside className="rounded-2xl border border-line bg-white p-4 shadow-soft sm:p-6 lg:sticky lg:top-6">
      <h2 className="text-lg font-bold">Order summary</h2>

      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-canvas" aria-hidden>
        <div className="h-full rounded-full bg-brand-500 transition-all duration-500" style={{ width: `${(stepsDone / totalSteps) * 100}%` }} />
      </div>
      <p className="mt-2 text-xs text-navy-500">{stepsDone} of {totalSteps} required steps done</p>

      <dl className="mt-3">
        {bag.data && <Row label="Bag" value={bagReady ? `${bag.data.code} ✓` : 'Scan your bag'} muted={!bagReady} />}
        <Row label="Service" value={service ? `${service.name} · ${formatCurrency(service.unitPricePaise)} ${UNIT_LABEL[service.pricingUnit]}` : 'Not selected'} muted={!service} />
        <Row label="Clothes" value={est.itemCount ? `${est.itemCount} items` : 'Not added'} muted={!est.itemCount} />
        <Row label="Estimated weight" value={est.itemCount ? `≈ ${kg(est.weightGrams)}` : '—'} muted={!est.itemCount} />
        {service && (
          <Row
            label="Delivery"
            value={express ? <span className="text-amber-700">Express · {hoursText(service.express.turnaroundHours)} (+{service.express.surchargePercent}%)</span> : `Standard · ${hoursText(service.turnaroundHours)}`}
          />
        )}
        <Row label="Address" value={address ? ADDRESS_LABELS[address.label] : 'Not selected'} muted={!address} />
        <Row label="Pickup" value={scheduled ? `${formatShortDate(date)}, ${slotLabel(slotHour)}` : 'Not scheduled'} muted={!scheduled} />
      </dl>

      <div className="mt-3 flex items-baseline justify-between border-t border-dashed border-line pt-4">
        <span className="font-semibold">Estimated price</span>
        <span className="text-xl font-extrabold tabular-nums">{est.pricePaise != null ? `≈ ${formatCurrency(est.pricePaise)}` : '—'}</span>
      </div>

      <p className="mt-4 flex gap-2.5 rounded-xl bg-brand-50 p-3.5 text-sm text-brand-800">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        Your final bill is based on the real weight at the laundry. You'll see it in My Orders.
      </p>

      <Button size="lg" className="mt-4 w-full sm:mt-5" disabled={!ready} loading={submitting} onClick={onSubmit}>
        {submitting ? 'Booking…' : 'Book pickup'}
        {!submitting && <ArrowRight className="size-4" />}
      </Button>
      <p className="mt-3 text-center text-xs text-navy-500">
        {!addressServiceable ? 'This pickup address is outside our service area.' : ready ? 'Review your details before booking.' : 'Complete the steps to book.'}
      </p>
    </aside>
  )
}
