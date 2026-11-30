import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, PackageOpen, ScanLine, Plus, Star } from 'lucide-react'
import { useAuth } from '../features/auth/hooks/useAuth'
import { useOrders } from '../features/orders/hooks/useOrders'
import { isActive } from '../features/orders/components/OrderStatusBadge'
import { LiveWashCard } from '../features/orders/components/LiveWashCard'
import { ConnectBagCard } from '../features/orders/components/ConnectBag'
import { useServices } from '../features/services/components/ServiceList'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Skeleton } from '../components/ui/Spinner'
import { EmptyState } from '../components/feedback/EmptyState'
import { ErrorMessage } from '../components/feedback/ErrorMessage'
import { api, useApi } from '../services/api-client'
import { formatCurrency } from '../utils/formatCurrency'

/** Asks for a rating on the latest delivered order that hasn't been rated. Tapping a star opens the order with it picked. */
function RatePrompt({ order }) {
  const [hover, setHover] = useState(0)
  return (
    <Card className="flex flex-wrap items-center gap-x-4 gap-y-2 border-amber-200 bg-gradient-to-r from-amber-50/70 to-white p-5">
      <div className="min-w-0 flex-1">
        <p className="font-bold">How was order {order.reference}?</p>
        <p className="text-sm text-navy-500">Tap a star. It takes 5 seconds.</p>
      </div>
      <div className="flex gap-0.5" aria-label={`Rate order ${order.reference}`} onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Link key={n} to={`/customer/orders/${order.id}?rate=${n}`} onMouseEnter={() => setHover(n)} onFocus={() => setHover(n)} aria-label={`${n} star${n > 1 ? 's' : ''}`} className="rounded-lg p-0.5 transition hover:scale-110 active:scale-95">
            <Star className={`size-7 text-amber-400 transition ${n <= hover ? 'fill-amber-400' : ''}`} strokeWidth={1.75} aria-hidden />
          </Link>
        ))}
      </div>
    </Card>
  )
}

function Stat({ label, value }) {
  return (
    <div className="rounded-2xl border border-line bg-white px-4 py-4 shadow-soft">
      <p className="text-xs font-medium text-navy-500">{label}</p>
      <p className="mt-0.5 text-lg font-extrabold tabular-nums">{value}</p>
    </div>
  )
}

const PAY_LABEL = {
  PAID: { text: 'Paid', className: 'text-brand-700' },
  PENDING: { text: 'Checking', className: 'text-navy-500' },
  UNPAID: { text: 'Due', className: 'text-amber-700' },
}

function RecentBills({ orders }) {
  return (
    <section className="space-y-3" aria-labelledby="recent-bills">
      <div className="flex items-baseline justify-between">
        <h2 id="recent-bills" className="font-bold">Recent bills</h2>
        <Link to="/customer/orders" className="inline-flex items-center gap-0.5 text-sm font-semibold text-brand-700 hover:underline">See all <ChevronRight className="size-4" aria-hidden /></Link>
      </div>
      {orders.map((o) => {
        const pay = PAY_LABEL[o.payment?.status] ?? PAY_LABEL.UNPAID
        const kg = o.items[0]?.pricingUnit === 'KG' && o.items[0].quantity != null ? `${o.items[0].quantity} kg · ` : ''
        return (
          <Link key={o.id} to={`/customer/orders/${o.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3.5 shadow-soft transition hover:border-brand-200 active:scale-[0.99]">
            <div className="min-w-0 flex-1">
              <p className="font-bold tabular-nums">{o.reference} · {formatCurrency(o.bill.totalPaise)}</p>
              <p className="truncate text-xs text-navy-500">{kg}{o.items[0]?.serviceName}</p>
            </div>
            <span className={`text-sm font-bold ${pay.className}`}>{pay.text}</span>
          </Link>
        )
      })}
    </section>
  )
}

/** The customer's first name for the greeting, from their profile (or their email if no name yet). */
function firstName(user) {
  const raw = user?.fullName?.trim().split(/\s+/)[0] || user?.email?.split('@')[0] || 'there'
  return raw.charAt(0).toUpperCase() + raw.slice(1)
}

export default function DashboardPage() {
  const { user } = useAuth()
  const orders = useOrders({ status: 'all', pageSize: 50 })
  const services = useServices()
  const bag = useApi(() => api.myBag().catch((err) => { if (err.status === 404) return { data: null }; throw err }), [])

  const list = orders.data ?? []
  // Orders being worked on first (most recently updated), then booked pickups by date.
  const active = list
    .filter((o) => isActive(o.currentStatus))
    .sort((a, b) => (a.currentStatus === 'BOOKED') - (b.currentStatus === 'BOOKED') || new Date(b.updatedAt) - new Date(a.updatedAt))
  const serviceOf = (o) => services.data?.find((s) => s.id === o?.items[0].serviceId)

  const now = new Date()
  const thisMonth = list.filter((o) => o.currentStatus !== 'CANCELLED' && new Date(o.createdAt).getMonth() === now.getMonth() && new Date(o.createdAt).getFullYear() === now.getFullYear())
  const spentPaise = thisMonth.filter((o) => o.bill && o.payment?.status === 'PAID').reduce((sum, o) => sum + o.bill.totalPaise, 0)
  const bills = list.filter((o) => o.bill).sort((a, b) => new Date(b.bill.finalizedAt) - new Date(a.bill.finalizedAt)).slice(0, 3)
  const toRate = list.filter((o) => o.currentStatus === 'DELIVERED' && !o.feedback).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))[0]
  const hasBag = Boolean(bag.data)
  const waitingForBag = active.find((o) => o.bag?.needsNewBag && !o.bag?.code)

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-5 animate-fade-up text-2xl font-extrabold sm:mb-6 sm:text-[28px] tracking-tight">Hey {firstName(user)}</h1>

      {orders.error ? (
        <ErrorMessage error={orders.error} onRetry={orders.reload} />
      ) : orders.loading ? (
        <div className="space-y-6"><Skeleton className="h-52 rounded-3xl" /><Skeleton className="h-20 rounded-2xl" /><Skeleton className="h-12 rounded-2xl" /></div>
      ) : (
        <div className="space-y-6">
          {waitingForBag && !hasBag && (
            <div className="animate-fade-up"><ConnectBagCard order={waitingForBag} onLinked={() => { orders.reload({ silent: true }); bag.reload({ silent: true }) }} /></div>
          )}

          <div className="animate-fade-up" style={{ animationDelay: '40ms' }}>
            <LiveWashCard orders={active} serviceOf={serviceOf} />
          </div>

          <div className="grid animate-fade-up grid-cols-2 gap-3" style={{ animationDelay: '80ms' }}>
            <Stat label="This month" value={`${thisMonth.length} order${thisMonth.length === 1 ? '' : 's'}`} />
            <Stat label="Spent" value={formatCurrency(spentPaise)} />
          </div>

          {/* The empty green card already has a Book button, so only show this when it adds something. */}
          {(active.length > 0 || hasBag) && <div className="animate-fade-up" style={{ animationDelay: '110ms' }}>
            <Button size="lg" to={hasBag ? '/customer/book?scan=1' : '/customer/book'} className="w-full">
              {hasBag ? <><ScanLine className="size-5" aria-hidden /> Scan bag and book</> : <><Plus className="size-5" aria-hidden /> Book a pickup</>}
            </Button>
            {hasBag && <p className="mt-2 text-center text-xs text-navy-500">Your bag: <span className="font-semibold text-navy-700">{bag.data.code}</span></p>}
          </div>}

          {toRate && <div className="animate-fade-up" style={{ animationDelay: '130ms' }}><RatePrompt order={toRate} /></div>}

          <div className="animate-fade-up" style={{ animationDelay: '150ms' }}>
            {bills.length ? (
              <RecentBills orders={bills} />
            ) : !list.length ? (
              <Card><EmptyState icon={PackageOpen} title="Your bills will show up here" description="After your first pickup, you’ll see the weight and bill for each order." /></Card>
            ) : null}
          </div>
        </div>
      )}
    </div>
  )
}
