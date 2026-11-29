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
  const { draft, update, services, addresses, reloadAddresses, service, address, scheduled, items, bag, bagReady, hasClothes, stepsDone, totalSteps, submitting, errors, submit } = useBooking()
  const [pickerOpen, setPickerOpen] = useState(false)
  const express = Boolean(draft.express && service?.express)

  // When an address with saved instructions is picked and the box is empty, fill them in.
  const filledFor = useRef(null)
  useEffect(() => {
    if (!address || filledFor.current === address.id) return
    filledFor.current = address.id
    if (!draft.instructions.trim() && address.instructions) update({ instructions: address.instructions.slice(0, 240) })
  }, [address, draft.instructions, update])

  function pickService(serviceId) {
    update({ serviceId })
    // Straight into the clothes pop-up the first time a service is chosen.
    if (!hasClothes) setPickerOpen(true)
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="space-y-3 sm:space-y-5">
        <BookingStep number={1} title="Your bag" done={bagReady}>
          <BagStep bag={bag} bagCode={draft.bagCode} onChange={(bagCode) => update({ bagCode })} />
          {errors.bagCode && <p className="mt-2 text-sm font-medium text-red-600">{errors.bagCode}</p>}
        </BookingStep>

        <BookingStep number={2} title="Service & clothes" done={Boolean(service && hasClothes)}>
          <ServiceSelector
            services={services.data ?? []}
            loading={services.loading}
            value={draft.serviceId}
            onChange={pickService}
            error={errors['items.0.serviceId']}
          />
          <ClothesSummary service={service} items={items} counts={draft.clothes || {}} express={express} onEdit={() => setPickerOpen(true)} error={errors.bookedItems} />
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

        <BookingStep number={3} title="Pickup address" done={Boolean(address)}>
          <AddressSelector
            addresses={addresses.data}
            loading={addresses.loading}
            value={draft.addressId}
            onChange={(addressId) => update({ addressId })}
            onReloadAddresses={reloadAddresses}
            error={errors.addressId}
          />
        </BookingStep>

        <BookingStep number={4} title="Pickup window" done={scheduled}>
          <PickupSchedule date={draft.date} slotHour={draft.slotHour} onChange={update} error={errors.pickupScheduledAt} />
        </BookingStep>

        <BookingStep number={5} title="Pickup & delivery instructions" optional done={Boolean(draft.instructions.trim())}>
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
      </div>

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
        submitting={submitting}
        onSubmit={submit}
      />
    </div>
  )
}
