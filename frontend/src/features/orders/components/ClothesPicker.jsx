import { useEffect, useState } from 'react'
import { Minus, Plus, Shirt, Pencil } from 'lucide-react'
import { Modal } from '../../../components/ui/Modal'
import { Button } from '../../../components/ui/Button'
import { Skeleton } from '../../../components/ui/Spinner'
import { formatCurrency } from '../../../utils/formatCurrency'

/** Same maths as the server: KG services by weight, PIECE services by count, express on top, whole rupees. */
export function estimateClothes(service, items = [], counts = {}, express = false) {
  const lines = items.filter((i) => counts[i.id] > 0)
  const itemCount = lines.reduce((n, i) => n + counts[i.id], 0)
  const weightGrams = lines.reduce((g, i) => g + counts[i.id] * i.avgWeightGrams, 0)
  if (!service || !itemCount) return { itemCount, weightGrams, pricePaise: null }
  let price = service.pricingUnit === 'PIECE' ? itemCount * service.unitPricePaise : (weightGrams / 1000) * service.unitPricePaise
  if (express && service.express) price *= 1 + service.express.surchargePercent / 100
  return { itemCount, weightGrams, pricePaise: Math.round(price / 100) * 100 }
}

export const kg = (grams) => `${(grams / 1000).toLocaleString('en-IN', { maximumFractionDigits: 1 })} kg`

function Stepper({ value, onStep, label }) {
  return (
    <div className="flex items-center gap-2">
      <button type="button" aria-label={`Fewer ${label}`} disabled={!value} onClick={() => onStep(-1)}
        className="grid size-8 place-items-center rounded-lg border border-line text-navy-700 transition enabled:hover:bg-canvas enabled:active:scale-95 disabled:opacity-40">
        <Minus className="size-4" />
      </button>
      <span className="w-6 text-center font-bold tabular-nums" aria-live="polite">{value}</span>
      <button type="button" aria-label={`More ${label}`} disabled={value >= 200} onClick={() => onStep(1)}
        className="grid size-8 place-items-center rounded-lg border border-brand-500 bg-brand-50 text-brand-700 transition hover:bg-brand-100 active:scale-95">
        <Plus className="size-4" />
      </button>
    </div>
  )
}

/** Pop-up: how many of each kind of clothing, with a running estimate. */
export function ClothesPicker({ open, onClose, service, items, counts, express, onSave }) {
  const [draft, setDraft] = useState(counts)
  useEffect(() => { if (open) setDraft(counts) }, [open, counts])

  const est = estimateClothes(service, items.data ?? [], draft, express)
  // Functional update so quick repeated taps all count.
  const step = (id, by) => setDraft((d) => ({ ...d, [id]: Math.min(200, Math.max(0, (d[id] || 0) + by)) }))

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="What's in your bag?"
      description={service ? `${service.name} · add each kind of clothing you're sending.` : undefined}
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <div className="text-sm">
            <p className="font-bold tabular-nums">{est.itemCount} item{est.itemCount === 1 ? '' : 's'} · ≈ {kg(est.weightGrams)}</p>
            <p className="text-navy-500">{est.pricePaise != null ? <>Estimated <span className="font-semibold text-navy-900">≈ {formatCurrency(est.pricePaise)}</span></> : 'Add at least one item'}</p>
          </div>
          <Button disabled={!est.itemCount} onClick={() => onSave(Object.fromEntries(Object.entries(draft).filter(([, n]) => n > 0)))}>Done</Button>
        </div>
      }
    >
      {items.error ? (
        <div role="alert" className="space-y-3 py-6 text-center">
          <p className="font-semibold">We couldn’t load the clothes list.</p>
          <p className="text-sm text-navy-500">Check your connection and try again.</p>
          <Button variant="secondary" onClick={() => items.reload()}>Try again</Button>
        </div>
      ) : items.loading ? (
        <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12 rounded-xl" />)}</div>
      ) : (
        <ul className="-my-1 max-h-[50dvh] divide-y divide-line overflow-y-auto">
          {!(items.data ?? []).length && <li className="py-6 text-center text-sm text-navy-500">No clothing types are set up yet.</li>}
          {(items.data ?? []).map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 py-2.5">
              <div>
                <p className="font-semibold">{i.name}</p>
                <p className="text-xs text-navy-500">about {i.avgWeightGrams} g each</p>
              </div>
              <Stepper value={draft[i.id] || 0} onStep={(by) => step(i.id, by)} label={i.name} />
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}

/** The line under the service picker: what's chosen so far, and a button to (re)open the pop-up. */
export function ClothesSummary({ service, items, counts, express, onEdit }) {
  const est = estimateClothes(service, items.data ?? [], counts, express)
  if (!service) return null
  if (!est.itemCount) return null
  const names = (items.data ?? []).filter((i) => counts[i.id] > 0).map((i) => `${i.name} × ${counts[i.id]}`)
  return (
    <div className="mt-4 flex items-center gap-3 rounded-xl border border-line p-3 sm:mt-5 sm:p-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-canvas text-navy-700"><Shirt className="size-5" aria-hidden /></span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="text-navy-700">Estimated weight <span className="font-bold tabular-nums text-navy-900">≈ {kg(est.weightGrams)}</span></p>
        <p className="text-navy-700">Estimated price <span className="font-bold tabular-nums text-navy-900">≈ {formatCurrency(est.pricePaise)}</span></p>
        <p className="truncate text-xs text-navy-500">{est.itemCount} items · {names.join(', ')}</p>
      </div>
      <Button variant="ghost" size="sm" onClick={onEdit}><Pencil className="size-3.5" aria-hidden /> Edit</Button>
    </div>
  )
}
