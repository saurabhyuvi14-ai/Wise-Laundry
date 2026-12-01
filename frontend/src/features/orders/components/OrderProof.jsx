import { useState } from 'react'
import { Camera, CheckCircle2, AlertTriangle, Scale } from 'lucide-react'
import { Modal } from '../../../components/ui/Modal'
import { orderPhotoUrl } from '../../../services/api-client'
import { formatDateTime } from '../../../utils/formatDate'
import { cn } from '../../../utils/cn'

/** A small photo that opens full size. */
export function ProofPhoto({ src, label }) {
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  if (failed) return null
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="group relative size-16 shrink-0 overflow-hidden rounded-xl border border-line bg-canvas" aria-label={`View ${label}`}>
        <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} className="size-full object-cover transition group-hover:scale-105" />
        <Camera className="absolute right-1 bottom-1 size-3.5 text-white drop-shadow" aria-hidden />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={label}>
        <img src={src} alt={label} className="w-full rounded-xl" />
      </Modal>
    </>
  )
}

/**
 * What the team recorded: the rider's count at the door (matched or not, with a photo)
 * and the weight on the laundry's scale (with a photo).
 */
export function OrderProof({ order }) {
  const check = order.pickupCheck
  const intake = order.intake
  if (!check && !intake) return null
  return (
    <div className="space-y-3">
      {check && (
        <div className={cn('flex items-center gap-3 rounded-xl border p-3', check.matched ? 'border-brand-200 bg-brand-50/50' : 'border-amber-200 bg-amber-50')}>
          {check.hasPhoto && <ProofPhoto src={orderPhotoUrl(order.id, 'pickup')} label="Photo at pickup" />}
          <div className="min-w-0 flex-1 text-sm">
            <p className="flex items-center gap-1.5 font-bold">
              {check.matched ? <CheckCircle2 className="size-4 text-brand-700" aria-hidden /> : <AlertTriangle className="size-4 text-amber-700" aria-hidden />}
              {check.matched ? 'Count matched at pickup' : 'Count did not match'}
            </p>
            <p className="text-navy-700">Rider counted <b>{check.countedCount}</b>{check.expectedCount != null && <> of {check.expectedCount} you listed</>}</p>
            {check.note && <p className="text-navy-700">“{check.note}”</p>}
            <p className="text-xs text-navy-500">{formatDateTime(check.at)}</p>
          </div>
        </div>
      )}
      {intake && (
        <div className="flex items-center gap-3 rounded-xl border border-line p-3">
          {intake.hasPhoto && <ProofPhoto src={orderPhotoUrl(order.id, 'scale')} label="Bag on the laundry scale" />}
          <div className="min-w-0 flex-1 text-sm">
            <p className="flex items-center gap-1.5 font-bold"><Scale className="size-4 text-brand-700" aria-hidden /> Weighed at the laundry</p>
            <p className="text-navy-700">{intake.weightKg != null ? <><b>{intake.weightKg} kg</b> on the scale</> : <><b>{intake.count}</b> items counted</>}</p>
            <p className="text-xs text-navy-500">{formatDateTime(intake.at)}</p>
          </div>
        </div>
      )}
    </div>
  )
}
