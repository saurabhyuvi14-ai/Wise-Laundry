import { CalendarClock } from 'lucide-react'
import { formatDate, formatTime } from '../../../utils/formatDate'

// Drops happen in the morning (8–10 AM) or evening (6–8 PM) window.
function deliveryWindow(iso) {
  const h = Number(new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date(iso)))
  if (h === 8) return 'Morning, 8–10 AM'
  if (h === 18) return 'Evening, 6–8 PM'
  return `By ${formatTime(iso)}`
}

export function DeliveryEstimate({ estimatedDeliveryAt, delivered, deliveredAt }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-line bg-white p-4 shadow-soft sm:p-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
        <CalendarClock className="size-5" aria-hidden />
      </span>
      <div>
        <p className="text-sm text-navy-500">{delivered ? 'Delivered on' : 'Estimated delivery'}</p>
        {delivered ? (
          <p className="text-lg font-bold">{formatDate(deliveredAt)}</p>
        ) : estimatedDeliveryAt ? (
          <>
            <p className="text-lg font-bold">{formatDate(estimatedDeliveryAt)}</p>
            <p className="text-xs text-navy-500">{deliveryWindow(estimatedDeliveryAt)} · IST</p>
          </>
        ) : (
          <>
            <p className="text-lg font-bold">Not estimated yet</p>
            <p className="text-xs text-navy-500">We'll share it once your items are counted.</p>
          </>
        )}
      </div>
    </div>
  )
}
