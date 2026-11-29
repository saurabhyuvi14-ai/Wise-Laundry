import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarCheck, ChevronLeft, ChevronRight, Flame, PackageCheck, Truck, Warehouse } from 'lucide-react'
import { stageLabel } from './OrderStatusBadge'
import { Button } from '../../../components/ui/Button'
import { cn } from '../../../utils/cn'

const IST = 'Asia/Kolkata'
const dayLabel = (d) => {
  const key = (x) => new Intl.DateTimeFormat('en-CA', { timeZone: IST }).format(x)
  const today = new Date()
  if (key(d) === key(today)) return 'Today'
  if (key(d) === key(new Date(today.getTime() + 86400000))) return 'Tomorrow'
  return new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: IST }).format(d)
}
const istHour = (d) => Number(new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hour12: false, timeZone: IST }).format(d))
/** "Wed, 8–10 AM" style label for a pickup or drop window start. */
export function windowLabel(iso) {
  const d = new Date(iso)
  const h = istHour(d)
  const time = h === 8 ? '8–10 AM' : h === 18 ? '6–8 PM' : new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: IST }).format(d)
  return `${dayLabel(d)}, ${time}`
}

/** The next window a new booking can still make (it must start at least an hour from now). */
export function nextPickupWindow() {
  const ist = new Date(Date.now() + 330 * 60000)
  const base = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - 330 * 60000
  for (let day = 0; day < 3; day++) {
    for (const h of [8, 18]) {
      const start = base + day * 86400000 + h * 3600000
      if (start > Date.now() + 3600000) return new Date(start).toISOString()
    }
  }
  return null
}

// What the big line says at each stage, and which icon sits in the drum.
const COPY = {
  BOOKED: { line: 'Pickup booked', icon: CalendarCheck },
  PICKED_UP: { line: 'Your bag is on its way to us', icon: PackageCheck },
  RECEIVED: { line: 'Your bag reached the laundry', icon: Warehouse },
  WASHING: { line: 'Your clothes are in the wash', drum: true },
  IRONING: { line: 'Your clothes are being ironed', icon: Flame },
  READY_FOR_DELIVERY: { line: 'Packed and ready to go', icon: PackageCheck },
  OUT_FOR_DELIVERY: { line: 'On the way to you', icon: Truck },
}

/** A washing-machine door; the inner drum turns while clothes are being washed. */
function Drum({ spinning, icon: Icon }) {
  return (
    <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-white/15" aria-hidden>
      {Icon && !spinning ? (
        <Icon className="size-7 text-white" strokeWidth={1.75} />
      ) : (
        <span className="grid size-12 place-items-center rounded-full border-[3px] border-white/85">
          <span className={cn('size-7 rounded-full border-[3px] border-dashed border-brand-200', spinning && 'motion-safe:animate-spin [animation-duration:2.4s]')} />
        </span>
      )}
    </span>
  )
}

function OrderSlide({ order, service }) {
  const copy = COPY[order.currentStatus] ?? { line: stageLabel(order.currentStatus, service) }
  const stages = service?.stages ?? []
  const step = Math.max(0, stages.indexOf(order.currentStatus)) + 1
  const item = order.items[0]
  const weight = item?.pricingUnit === 'KG' && item.quantity != null ? `${item.quantity} kg` : order.estimate ? `≈ ${(order.estimate.weightGrams / 1000).toFixed(1)} kg` : null
  const when = order.currentStatus === 'BOOKED'
    ? <>Pickup <b className="font-bold">{windowLabel(order.pickupScheduledAt)}</b></>
    : order.estimatedDeliveryAt ? <>Back <b className="font-bold">{windowLabel(order.estimatedDeliveryAt)}</b></> : 'Delivery time after weighing'

  return (
    <div className="flex w-full shrink-0 snap-center flex-col gap-3.5 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="truncate text-white/85">{order.reference} · {item?.serviceName}</span>
        <span className="shrink-0 rounded-full bg-white/18 px-2.5 py-0.5 text-xs font-bold">{stageLabel(order.currentStatus, service)}</span>
      </div>
      <div className="flex items-center gap-3.5">
        <Drum spinning={copy.drum} icon={copy.icon} />
        <div className="min-w-0">
          <p className="text-base leading-snug font-extrabold sm:text-lg">{copy.line}</p>
          <p className="text-sm text-white/80">{[weight, stages.length ? `step ${step} of ${stages.length}` : null].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      {stages.length > 0 && (
        <div className="flex gap-1" role="progressbar" aria-valuemin={0} aria-valuemax={stages.length} aria-valuenow={step} aria-label="Order progress">
          {stages.map((s, i) => <span key={s} className={cn('h-1.5 flex-1 rounded-full', i < step ? 'bg-white' : 'bg-white/25')} />)}
        </div>
      )}
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="text-white/90">{when}</span>
        <Link to={`/customer/orders/${order.id}/tracking`} className="inline-flex shrink-0 items-center gap-1 font-bold hover:underline">
          Track <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </div>
  )
}

/**
 * The big green card at the top of the dashboard. One slide per active order;
 * with two or more, arrows and dots switch between them (or swipe on a phone).
 */
export function LiveWashCard({ orders, serviceOf }) {
  const track = useRef(null)
  const [index, setIndex] = useState(0)
  const count = orders.length

  useEffect(() => { if (index > count - 1) setIndex(Math.max(0, count - 1)) }, [count, index])

  function go(to) {
    const el = track.current
    if (!el) return
    const next = (to + count) % count
    el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' })
    setIndex(next)
  }

  if (!count) {
    const next = nextPickupWindow()
    return (
      <section className="rounded-3xl bg-brand-700 p-5 text-white shadow-lift" aria-label="Your laundry">
        <div className="flex items-center gap-3.5">
          <Drum />
          <div>
            <p className="text-base font-extrabold sm:text-lg">Nothing in the wash</p>
            {next && <p className="text-sm text-white/85">Next pickup <b className="font-bold">{windowLabel(next)}</b></p>}
          </div>
        </div>
        <Button to="/customer/book" variant="secondary" className="mt-4 w-full border-0 bg-white text-brand-800 hover:bg-brand-50">Book a pickup</Button>
      </section>
    )
  }

  return (
    <section className="relative overflow-hidden rounded-3xl bg-brand-700 text-white shadow-lift" aria-roledescription="carousel" aria-label="Your active orders">
      <div
        ref={track}
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {orders.map((o, i) => (
          <div key={o.id} className="contents" aria-hidden={i !== index || undefined}>
            <OrderSlide order={o} service={serviceOf(o)} />
          </div>
        ))}
      </div>

      {count > 1 && (
        <div className="flex items-center justify-between border-t border-white/15 px-3 py-2">
          <button type="button" onClick={() => go(index - 1)} aria-label="Previous order" className="grid size-9 place-items-center rounded-full bg-white/15 transition hover:bg-white/25 active:scale-95">
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <div className="flex items-center gap-1.5" aria-live="polite">
            <span className="sr-only">Order {index + 1} of {count}</span>
            {orders.map((o, i) => (
              <button key={o.id} type="button" onClick={() => go(i)} aria-label={`Show ${o.reference}`} className={cn('h-2 rounded-full transition-all', i === index ? 'w-5 bg-white' : 'w-2 bg-white/40')} />
            ))}
          </div>
          <button type="button" onClick={() => go(index + 1)} aria-label="Next order" className="grid size-9 place-items-center rounded-full bg-white/15 transition hover:bg-white/25 active:scale-95">
            <ChevronRight className="size-5" aria-hidden />
          </button>
        </div>
      )}
    </section>
  )
}
