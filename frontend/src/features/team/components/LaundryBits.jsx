import { Check } from 'lucide-react'
import { kmText, panel } from '../teamUtils'
import { cn } from '../../../utils/cn'

export function Badge({ tone = 'brand', children }) {
  const tones = { brand: 'bg-brand-50 text-brand-700', amber: 'bg-amber-100 text-amber-800', red: 'bg-red-100 text-red-700', navy: 'bg-navy-100 text-navy-700', green: 'bg-emerald-100 text-emerald-700' }
  return <span className={cn('inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-bold', tones[tone])}>{children}</span>
}

export function StatTile({ value, label, className }) {
  return (
    <div className={cn(panel, 'p-3.5', className)}>
      <p className="text-2xl font-extrabold tabular-nums">{value}</p>
      <p className="text-sm text-navy-500">{label}</p>
    </div>
  )
}

/** One order row: "WL-1051 · Priya S." with service, items, distance and badges. Optional checkbox. */
export function OrderRow({ o, selected, onToggle, right }) {
  const body = (
    <>
      {onToggle && (
        <span className={cn('grid size-5 shrink-0 place-items-center rounded-md border', selected ? 'border-brand-700 bg-brand-700 text-white' : 'border-navy-400/60 bg-white')}>
          {selected && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{o.reference} · {o.customer}</span>
        <span className="block truncate text-xs text-navy-500">
          {[o.serviceName, o.itemCount != null ? `${o.itemCount} items` : null, o.weightKg != null ? `${o.weightKg} kg` : null, o.distanceKm != null ? kmText(o.distanceKm) : null].filter(Boolean).join(' · ')}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {o.express && <Badge tone="amber">Express</Badge>}
        {o.newBag && <Badge>New bag</Badge>}
        {o.mismatch && <Badge tone="red">Mismatch</Badge>}
        {right}
      </span>
    </>
  )
  const cls = cn(panel, 'flex w-full items-center gap-3 p-3 text-left text-sm transition', onToggle && 'hover:border-brand-500', selected && 'border-brand-500 bg-brand-50/40')
  return onToggle
    ? <button type="button" role="checkbox" aria-checked={selected} onClick={onToggle} className={cls}>{body}</button>
    : <div className={cls}>{body}</div>
}

/** Pick one of the laundry's riders: "Amit · free", "Ravi · on run (3)". */
export function RiderPicker({ riders, value, onChange }) {
  return (
    <div className="space-y-2" role="radiogroup" aria-label="Rider">
      {riders.map((r) => (
        <button key={r.id} type="button" role="radio" aria-checked={value === r.id} onClick={() => onChange(r.id)}
          className={cn(panel, 'flex w-full items-center justify-between p-3 text-left text-sm', value === r.id && 'border-brand-500 ring-1 ring-brand-500/40')}>
          <span><b>{r.fullName}</b> · <span className="text-navy-500">{r.openJobs ? `on run (${r.openJobs})` : 'free'}</span></span>
          {value === r.id ? <Badge>Picked</Badge> : <span className="text-xs font-semibold text-brand-700">{r.openJobs ? 'busy' : 'Pick'}</span>}
        </button>
      ))}
    </div>
  )
}
