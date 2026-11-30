import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { InstructionChips } from './InstructionChips'
import { DeliverySpeed } from './DeliverySpeed'
import { cn } from '../../../utils/cn'
import { ServiceSelector } from './ServiceSelector'
import { AddressSelector } from './AddressSelector'
import { PickupSchedule } from './PickupSchedule'
import { useBooking } from '../hooks/useBooking'
import { BookingSummary } from './BookingSummary'
import { Textarea } from '../../../components/ui/Input'
import { BagStep } from './BagStep'
import { ClothesPicker, ClothesSummary } from './ClothesPicker'

/** Numbered section of the booking flow; turns teal with a tick when complete. */
export function BookingStep({ number, title, optional, done, children, action }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-4 shadow-soft sm:p-6" aria-labelledby={`step-${number}`}>
      <div className="mb-3 flex items-center justify-between gap-3 sm:mb-4">
        <h2 id={`step-${number}`} className="flex items-center gap-3 text-base font-bold">
          <span
            className={cn(
              'grid size-7 place-items-center rounded-full text-xs font-bold transition-all',
              done ? 'bg-brand-700 text-white' : 'bg-canvas text-navy-500 ring-1 ring-line',
            )}
          >
            {done ? <Check className="size-4 animate-pop" strokeWidth={3} /> : number}
          </span>
          {title}
          {optional && <span className="text-sm font-normal text-navy-400">(optional)</span>}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function BookingForm() {
  const { draft, update, services, addresses, reloadAddresses, service, address, addressServiceable, scheduled, items, bag, hasBag, bagReady, locked, hasClothes, stepsDone, totalSteps, submitting, errors, submit } = useBooking()
  const [pickerOpen, setPickerOpen] = useState(false)
  const express = Boolean(draft.express && service?.express)

  // When an address with saved instructions is picked and the box is empty, fill them in.
  const filledFor = useRef(null)
  useEffect(() => {
    if (!address || filledFor.current === address.id) return
    filledFor.current = address.id
    if (!draft.instructions.trim() && address.instructions) update({ instructions: address.instructions.slice(0, 240) })
  }, [address, draft.instructions, update])

  // Tapping any service opens the clothes list.
  function pickService(serviceId) {
    update({ serviceId })
    setPickerOpen(true)
  }

  // Step numbers start at 1 whether or not the bag step is shown.
  const first = hasBag || bag.loading || bag.error ? 2 : 1

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="space-y-3 sm:space-y-5">
        {(hasBag || bag.loading || bag.error) && (
          <BookingStep number={1} title="Scan your bag" done={bagReady}>
            <BagStep bag={bag} bagCode={draft.bagCode} onChange={(bagCode) => update({ bagCode })} />
            {errors.bagCode && <p className="mt-2 text-sm font-medium text-red-600">{errors.bagCode}</p>}
          </BookingStep>
        )}

        {!locked && (
          <>
            <BookingStep number={first} title="Service & clothes" done={Boolean(service && hasClothes)}>
              <ServiceSelector
                services={services.data ?? []}
                loading={services.loading}
                value={draft.serviceId}
                onChange={pickService}
                error={errors['items.0.serviceId'] ?? errors.bookedItems}
              />
              <ClothesSummary service={service} items={items} counts={draft.clothes || {}} express={express} onEdit={() => setPickerOpen(true)} />
              <DeliverySpeed service={service} express={express} onChange={(express) => update({ express })} />
              <ClothesPicker
                open={pickerOpen}
                onClose={() => setPickerOpen(false)}
                service={service}
                items={items}
                counts={draft.clothes || {}}
                express={express}
                onSave={(clothes) => { update({ clothes }); setPickerOpen(false) }}
              />
            </BookingStep>

            <BookingStep number={first + 1} title="Pickup address" done={Boolean(address)}>
              <AddressSelector
                addresses={addresses.data}
                loading={addresses.loading}
                value={draft.addressId}
                onChange={(addressId) => update({ addressId })}
                onReloadAddresses={reloadAddresses}
                error={errors.addressId}
              />
              {!addressServiceable && (
                <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">
                  Not serviceable at the moment — we only cover Bengaluru (560xxx). Pick or add an address inside our area to book.
                </p>
              )}
            </BookingStep>

            <BookingStep number={first + 2} title="Pickup window" done={scheduled}>
              <PickupSchedule date={draft.date} slotHour={draft.slotHour} onChange={update} error={errors.pickupScheduledAt} />
            </BookingStep>

            <BookingStep number={first + 3} title="Pickup & delivery instructions" optional done={Boolean(draft.instructions.trim())}>
              <InstructionChips value={draft.instructions} onChange={(instructions) => update({ instructions })} />
              <Textarea
                aria-label="Pickup and delivery instructions"
                placeholder="Gate number, floor, or anything else our rider should know"
                maxLength={240}
                value={draft.instructions}
                onChange={(e) => update({ instructions: e.target.value })}
                hint={`${draft.instructions.length}/240`}
              />
            </BookingStep>
          </>
        )}
      </div>

      {!locked && (
        <BookingSummary
          service={service}
          express={express}
          address={address}
          date={draft.date}
          slotHour={draft.slotHour}
          bag={bag}
          bagReady={bagReady}
          items={items}
          clothes={draft.clothes || {}}
          stepsDone={stepsDone}
          totalSteps={totalSteps}
          addressServiceable={addressServiceable}
          submitting={submitting}
          onSubmit={submit}
        />
      )}
    </div>
  )
}
