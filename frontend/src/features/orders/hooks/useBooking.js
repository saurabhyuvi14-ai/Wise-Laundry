import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useServices } from '../../services/components/ServiceList'
import { useAddresses } from '../../addresses/components/AddressCard'
import { useBookingDraft } from '../../../context/BookingContext'
import { useToast } from '../../../components/feedback/Toast'
import { SLOT_HOURS, toPickupIso } from '../components/PickupSchedule'
import { api, useApi } from '../../../services/api-client'
import { FALLBACK_ITEMS } from '../clothingItems'

/**
 * Booking flow state: catalogue + saved addresses + unsent draft + submit.
 * Keeps the draft on failure, blocks double submit, sends an idempotency key (guide §5).
 */
export function useBooking() {
  const navigate = useNavigate()
  const toast = useToast()
  const { draft, update, clear } = useBookingDraft()
  const services = useServices()
  const addresses = useAddresses()
  // Never leave the clothes pop-up empty: fall back to the built-in list if the server's can't load.
  const items = useApi(() => api.listItems().then((res) => (res?.data?.length ? res : { data: FALLBACK_ITEMS })).catch(() => ({ data: FALLBACK_ITEMS })), [])
  // A server without bag support answers 404: treat that as "no bag yet" (first-order flow).
  const bag = useApi(() => api.myBag().catch((err) => { if (err.status === 404) return { data: null }; throw err }), [])
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState({})

  // Pre-select the default saved address.
  useEffect(() => {
    const list = addresses.data
    if (!list?.length) return
    if (!draft.addressId || !list.some((a) => a.id === draft.addressId)) {
      update({ addressId: (list.find((a) => a.isDefault) ?? list[0]).id })
    }
  }, [addresses.data, draft.addressId, update])

  const service = services.data?.find((s) => s.id === draft.serviceId)
  const address = addresses.data?.find((a) => a.id === draft.addressId)
  const scheduled = Boolean(draft.date && draft.slotHour != null)
  const clothes = draft.clothes || {}
  const hasClothes = Object.values(clothes).some((n) => n > 0)
  // First order (no bag yet): nothing to scan. Repeat customers must scan their own bag.
  const hasBag = Boolean(bag.data)
  // If the bag check fails, don't block booking: the server still checks the bag when the order is placed.
  const bagReady = !bag.loading && (Boolean(bag.error) || !hasBag || draft.bagCode === bag.data.code)
  // Returning customers scan their bag first; nothing else unlocks until they do.
  const locked = !bagReady
  const steps = [service && hasClothes, address, scheduled]
  if (hasBag) steps.unshift(bagReady)
  const stepsDone = steps.filter(Boolean).length
  const STEPS = steps.length

  async function submit() {
    if (submitting || stepsDone < STEPS) return
    setSubmitting(true)
    setErrors({})
    try {
      const res = await api.createOrder(
        {
          items: [{ serviceId: draft.serviceId }], // quantity is confirmed by staff after pickup
          addressId: draft.addressId,
          pickupScheduledAt: toPickupIso(draft.date, draft.slotHour),
          pickupSlotHours: SLOT_HOURS,
          instructions: draft.instructions,
          express: Boolean(draft.express && service?.express),
          bookedItems: Object.entries(clothes).filter(([, n]) => n > 0).map(([itemId, count]) => ({ itemId, count })),
          bagCode: bag.data ? draft.bagCode : '',
        },
        draft.idempotencyKey,
      )
      clear()
      navigate(`/customer/orders/${res.data.id}/confirmation`, { replace: true })
    } catch (err) {
      // Draft is kept so nothing the customer entered is lost.
      setErrors(err.fields ?? {})
      toast(err.message ?? 'Could not book. Please retry.', 'error')
      setSubmitting(false)
    }
  }

  return {
    draft,
    update,
    services,
    addresses,
    reloadAddresses: addresses.reload,
    service,
    address,
    scheduled,
    items,
    bag,
    hasBag,
    bagReady,
    locked,
    hasClothes,
    stepsDone,
    totalSteps: STEPS,
    submitting,
    errors,
    submit,
  }
}

/**
 * "Book again": copy service, address and instructions from a past order into the
 * booking draft, then open Book a Pickup so the customer only picks a new time.
 * Older orders don't store the address id, so match the saved copy of the address.
 */
export function useBookAgain() {
  const { update } = useBookingDraft()
  const navigate = useNavigate()

  return useCallback(
    (order, savedAddresses = []) => {
      const snap = order.addressSnapshot || {}
      const same = (a) =>
        a.addressLine1 === snap.addressLine1 && a.postalCode === snap.postalCode && (a.label === snap.label || !snap.label)
      const address = savedAddresses.find((a) => a.id === order.addressId) || savedAddresses.find(same)
      update({
        serviceId: order.items[0].serviceId,
        clothes: Object.fromEntries((order.bookedItems || []).map((i) => [i.itemId, i.count])),
        addressId: address?.id ?? null,
        instructions: order.instructions || '',
        express: Boolean(order.express),
        date: null,
        slotHour: null,
      })
      navigate(`/customer/book?again=${encodeURIComponent(order.reference)}`)
    },
    [update, navigate],
  )
}
