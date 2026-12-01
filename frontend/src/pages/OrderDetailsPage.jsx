import { Link, useParams } from 'react-router-dom'
import { MapPin, CalendarDays, Receipt, MessageSquareText, ArrowRight, Headset, Shirt } from 'lucide-react'
import { useOrder } from '../features/orders/hooks/useOrders'
import { OrderStatusBadge, STATUS, stageLabel } from '../features/orders/components/OrderStatusBadge'
import { ServiceIcon } from '../features/services/components/ServiceCard'
import { useServices } from '../features/services/components/ServiceList'
import { PageHeader } from '../components/ui/PageHeader'
import { Card, CardHeader, CardBody } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { PageSkeleton } from '../components/ui/Spinner'
import { ErrorMessage } from '../components/feedback/ErrorMessage'
import { formatCurrency, UNIT_LABEL } from '../utils/formatCurrency'
import { formatDate, formatDateTime, formatSlot } from '../utils/formatDate'
import { ADDRESS_LABELS, formatAddress } from '../features/addresses/components/AddressCard'
import { OrderChanges } from '../features/orders/components/OrderChanges'
import { OrderBill } from '../features/orders/components/OrderBill'
import { useToast } from '../components/feedback/Toast'
import { BookAgainButton } from '../features/orders/components/BookAgainButton'
import { OrderFeedback } from '../features/orders/components/OrderFeedback'
import { ExpressBadge } from '../features/orders/components/DeliverySpeed'
import { ExpressSwitch } from '../features/orders/components/ExpressSwitch'
import { RiderCard, DeliveryCode } from '../features/orders/components/RiderCard'
import { CustomerPayment } from '../features/orders/components/Payment'
import { BookedClothes } from '../features/orders/components/BookedClothes'
import { OrderProof } from '../features/orders/components/OrderProof'

const unitWord = { KG: 'kg', PIECE: 'items' }

export default function OrderDetailsPage() {
  const { orderId } = useParams()
  const { data: order, loading, error, reload, setData } = useOrder(orderId)
  const services = useServices()
  const toast = useToast()

  // After a reschedule or cancel: show the updated order, or reload it if the change was refused.
  function onChanged(updated, message, tone = 'success') {
    // Change responses don't include the rider or code, so keep what we already have.
    if (updated) setData({ rider: order?.rider, deliveryCode: order?.deliveryCode, upiPayment: order?.upiPayment, ...updated })
    else reload({ silent: true })
    if (message) toast(message, tone)
  }

  if (loading && !order) return <PageSkeleton />
  if (error) return <ErrorMessage error={error} onRetry={reload} />

  const item = order.items[0]
  const service = services.data?.find((s) => s.id === item.serviceId)
  const a = order.addressSnapshot
  const cancelled = order.currentStatus === 'CANCELLED'

  return (
    <>
      <PageHeader
        back={{ to: '/customer/orders', label: 'My Orders' }}
        title={`Order ${order.reference}`}
        description={`Placed on ${formatDate(order.createdAt)}`}
        badge={<span className="inline-flex flex-wrap items-center gap-2"><OrderStatusBadge status={order.currentStatus} label={stageLabel(order.currentStatus, service)} />{order.express && <ExpressBadge />}</span>}
        action={
          ['DELIVERED', 'CANCELLED'].includes(order.currentStatus) ? (
            <BookAgainButton order={order} variant="primary" />
          ) : (
            <Button to={`/customer/orders/${order.id}/tracking`}>Track live <ArrowRight className="size-4" /></Button>
          )
        }
      />

      <div className="grid animate-fade-up gap-3 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-3 sm:space-y-5">
          <RiderCard rider={order.rider} status={order.currentStatus} />
          <DeliveryCode code={order.deliveryCode} reference={order.reference} />
          <CustomerPayment order={order} onPaid={onChanged} />
          <OrderFeedback order={order} onSaved={onChanged} />
          <Card className="flex items-center gap-4 border-brand-200 bg-brand-50/40 p-4 sm:p-5">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-700 text-white">
              {(() => { const I = STATUS[order.currentStatus]?.icon; return I && <I className="size-5" /> })()}
            </span>
            <div>
              <p className="font-bold">{stageLabel(order.currentStatus, service)}</p>
              <p className="text-sm text-navy-700">{STATUS[order.currentStatus]?.message} <span className="text-navy-500">· Updated {formatDateTime(order.updatedAt)}</span></p>
            </div>
          </Card>

          {(order.bookedItems?.length > 0 || order.estimate || order.bag?.code || order.bag?.needsNewBag) && (
            <Card>
              <CardHeader icon={Shirt} title="Your clothes & weight" />
              <CardBody className="space-y-4"><BookedClothes order={order} /><OrderProof order={order} /></CardBody>
            </Card>
          )}

          <Card>
            <CardHeader icon={Receipt} title={order.bill ? "Your final bill" : "Items & price"} />
            <CardBody>
              {order.bill ? <OrderBill order={order} /> : (
              <>
              <div className="flex items-center gap-4 rounded-xl border border-line p-4">
                <span className="grid size-11 place-items-center rounded-xl bg-canvas text-navy-700"><ServiceIcon name={item.serviceName} /></span>
                <div className="flex-1">
                  <p className="font-bold">{item.serviceName}</p>
                  <p className="text-sm text-navy-500">{formatCurrency(item.unitPricePaise)} {UNIT_LABEL[item.pricingUnit]}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-navy-500">Quantity</p>
                  <p className="font-semibold">{item.quantity != null ? `${item.quantity} ${unitWord[item.pricingUnit]}` : 'At pickup'}</p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-dashed border-line pt-4">
                <span className="font-semibold">Total</span>
                {order.totalPaise != null ? (
                  <span className="text-xl font-extrabold">{formatCurrency(order.totalPaise)}</span>
                ) : (
                  <span className="text-sm font-medium text-navy-500">{cancelled ? 'No charge' : order.estimate ? `≈ ${formatCurrency(order.estimate.pricePaise)} · final after weighing` : 'Confirmed after collection'}</span>
                )}
              </div>
              </>
              )}
            </CardBody>
          </Card>

          {order.instructions && (
            <Card>
              <CardHeader icon={MessageSquareText} title="Pickup & delivery instructions" />
              <CardBody><p className="text-sm text-navy-700">“{order.instructions}”</p></CardBody>
            </Card>
          )}
        </div>

        <div className="space-y-3 sm:space-y-5">
          <Card>
            <CardHeader icon={CalendarDays} title="Pickup" />
            <CardBody className="pt-3">
              <p className="font-semibold">{formatSlot(order.pickupScheduledAt, order.pickupSlotHours)}</p>
              <p className="text-xs text-navy-500">Pickup window · IST</p>
              <p className="mt-4 text-sm text-navy-500">Estimated delivery</p>
              <p className="font-semibold">{order.estimatedDeliveryAt ? formatDateTime(order.estimatedDeliveryAt) : 'Not estimated yet'}</p>
            </CardBody>
          </Card>
          <ExpressSwitch order={order} standardHours={service?.turnaroundHours} onChanged={onChanged} />
          <OrderChanges order={order} onChanged={onChanged} />
          <Card>
            <CardHeader icon={MapPin} title={`${ADDRESS_LABELS[a.label] ?? 'Address'}`} />
            <CardBody className="pt-3 text-sm">
              <p className="font-semibold">{a.recipientName} · {a.phone}</p>
              <p className="mt-1 text-navy-700">{formatAddress(a)}</p>
              {a.landmark && <p className="mt-1 text-navy-500">Landmark: {a.landmark}</p>}
            </CardBody>
          </Card>
          <Card className="flex items-center gap-3 p-4 sm:p-5">
            <Headset className="size-5 text-brand-700" aria-hidden />
            <div className="text-sm">
              <p className="font-semibold">Need help with this order?</p>
              <Link to={`/customer/help?order=${encodeURIComponent(order.reference)}`} className="font-semibold text-brand-700 hover:underline">Get help</Link>
            </div>
          </Card>
        </div>
      </div>
    </>
  )
}
