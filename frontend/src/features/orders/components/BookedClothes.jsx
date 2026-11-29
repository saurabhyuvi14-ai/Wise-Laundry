import { Scale, Shirt, ShoppingBag } from 'lucide-react'
import { formatCurrency } from '../../../utils/formatCurrency'
import { kg } from './ClothesPicker'

/**
 * What the customer said was in the bag, the estimate from booking, and, once the laundry
 * has weighed it, the real weight next to the estimate.
 */
export function BookedClothes({ order }) {
  const { bookedItems = [], estimate, bag } = order
  const item = order.items[0]
  const weighedKg = item?.pricingUnit === 'KG' && item.quantity != null ? item.quantity : null
  if (!bookedItems.length && !estimate && !bag?.code && !bag?.needsNewBag) return null

  return (
    <div className="space-y-4">
      {bookedItems.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {bookedItems.map((i) => (
            <li key={i.itemId} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas px-3 py-1 text-sm">
              <Shirt className="size-3.5 text-navy-500" aria-hidden />
              <span className="font-semibold tabular-nums">{i.count}</span> {i.name}
            </li>
          ))}
        </ul>
      )}

      <dl className="grid grid-cols-2 gap-3 text-sm">
        {estimate && (
          <div className="rounded-xl border border-line p-3">
            <dt className="text-navy-500">Estimated at booking</dt>
            <dd className="mt-0.5 font-bold tabular-nums">≈ {kg(estimate.weightGrams)} · ≈ {formatCurrency(estimate.pricePaise)}</dd>
            <dd className="text-xs text-navy-500">{estimate.itemCount} items</dd>
          </div>
        )}
        <div className={weighedKg != null ? 'rounded-xl border border-brand-200 bg-brand-50/60 p-3' : 'rounded-xl border border-dashed border-line p-3'}>
          <dt className="flex items-center gap-1.5 text-navy-500"><Scale className="size-3.5" aria-hidden /> Weighed at laundry</dt>
          <dd className="mt-0.5 font-bold tabular-nums">{weighedKg != null ? `${weighedKg} kg` : 'Not weighed yet'}</dd>
          {order.bill && <dd className="text-xs text-navy-500">Final bill {formatCurrency(order.bill.totalPaise)}</dd>}
        </div>
      </dl>

      {(bag?.code || (bag?.needsNewBag && order.currentStatus === 'BOOKED')) && (
        <p className="flex items-center gap-2 text-sm text-navy-700">
          <ShoppingBag className="size-4 text-navy-500" aria-hidden />
          {bag.code ? <>Bag <span className="font-semibold">{bag.code}</span></> : 'Your rider brings a new Wise Laundry bag at pickup.'}
        </p>
      )}
    </div>
  )
}
