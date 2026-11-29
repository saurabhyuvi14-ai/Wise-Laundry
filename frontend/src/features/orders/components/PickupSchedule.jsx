import { useMemo, useRef } from 'react'
import { cn } from '../../../utils/cn'
import { SlidingHighlight } from '../../../components/ui/SlidingHighlight'

export const SLOT_HOURS = 2
// Pickups and drops happen in two windows a day (India time): morning 8–10 AM, evening 6–8 PM.
const SLOT_STARTS = [8, 18]
const WINDOW_NAME = { 8: 'Morning', 18: 'Evening' }

const pad = (n) => String(n).padStart(2, '0')
export const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const hourLabel = (h) => `${((h + 11) % 12) + 1} ${h < 12 ? 'AM' : 'PM'}`
export const slotLabel = (h) => `${hourLabel(h)} – ${hourLabel(h + SLOT_HOURS)}`

/** Date key + hour in India time -> ISO string (UTC), whatever time zone the phone is set to. */
export function toPickupIso(dateKey, hour) {
  if (!dateKey || hour == null) return null
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, hour) - 330 * 60 * 1000).toISOString()
}

function isSlotOpen(dateKey, hour, minLeadMinutes = 60, excludeIso = null, maxAheadDays = null) {
  const t = new Date(toPickupIso(dateKey, hour)).getTime()
  if (excludeIso && t === new Date(excludeIso).getTime()) return false
  if (maxAheadDays != null && t > Date.now() + maxAheadDays * 24 * 60 * 60 * 1000) return false
  return t > Date.now() + minLeadMinutes * 60 * 1000
}

/**
 * minLeadMinutes: how far ahead a slot must start (rescheduling uses the change cutoff).
 * excludeIso: a slot to hide (the current pickup when rescheduling).
 * maxAheadDays: latest a slot can be (rescheduling allows 7 days ahead).
 */
export function PickupSchedule({ date, slotHour, onChange, error, minLeadMinutes = 60, excludeIso = null, maxAheadDays = null, hint }) {
  const daysRef = useRef(null)
  const slotsRef = useRef(null)
  const open = (key, h) => isSlotOpen(key, h, minLeadMinutes, excludeIso, maxAheadDays)
  const { days, today, tomorrow } = useMemo(() => {
    const list = []
    const start = new Date()
    for (let i = 0; list.length < 7 && i < 14; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
      if (SLOT_STARTS.some((h) => isSlotOpen(toKey(d), h, minLeadMinutes, excludeIso, maxAheadDays))) list.push(d)
    }
    const now = new Date()
    return {
      days: list,
      today: toKey(now),
      tomorrow: toKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)),
    }
  }, [minLeadMinutes, excludeIso, maxAheadDays])

  return (
    <div className="space-y-5">
      <fieldset className="min-w-0">
        <legend className="mb-2.5 text-sm font-medium text-navy-700">Pickup date</legend>
        <div ref={daysRef} className="relative -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
          <SlidingHighlight containerRef={daysRef} activeKey={date} className="bg-brand-700 shadow-lift" />
          {days.map((d) => {
            const key = toKey(d)
            const selected = key === date
            const top = key === today ? 'Today' : key === tomorrow ? 'Tomorrow' : d.toLocaleDateString('en-IN', { weekday: 'short' })
            return (
              <button
                type="button"
                key={key}
                data-option={key}
                aria-pressed={selected}
                onClick={() => onChange({ date: key, slotHour: slotHour != null && open(key, slotHour) ? slotHour : null })}
                className={cn(
                  'relative z-10 flex min-w-[4.75rem] shrink-0 flex-col items-center rounded-xl border px-3 py-2.5 transition-[color,border-color,background-color,transform] duration-300 active:scale-95',
                  // The green fill comes from the gliding box behind the selected day.
                  selected ? 'border-transparent text-white' : 'border-line bg-white hover:border-navy-400/50',
                )}
              >
                <span className={cn('text-[11px] font-semibold uppercase tracking-wide transition-colors duration-300', selected ? 'text-brand-100' : 'text-navy-500')}>{top}</span>
                <span className="text-lg leading-tight font-extrabold">{d.getDate()}</span>
                <span className={cn('text-xs transition-colors duration-300', selected ? 'text-brand-100' : 'text-navy-500')}>{d.toLocaleDateString('en-IN', { month: 'short' })}</span>
              </button>
            )
          })}
        </div>
      </fieldset>

      <fieldset disabled={!date} className="min-w-0">
        <legend className="mb-2.5 text-sm font-medium text-navy-700">Time window</legend>
        <div ref={slotsRef} className="relative grid grid-cols-2 gap-2">
          <SlidingHighlight containerRef={slotsRef} activeKey={slotHour != null && date && open(date, slotHour) ? slotHour : null} className="border border-brand-500 bg-brand-50 ring-2 ring-brand-500/30" />
          {SLOT_STARTS.map((h) => {
            const isOpen = date && open(date, h)
            const selected = slotHour === h && isOpen
            return (
              <button
                type="button"
                key={h}
                data-option={h}
                disabled={!isOpen}
                aria-pressed={selected}
                onClick={() => onChange({ slotHour: h })}
                className={cn(
                  'relative z-10 flex h-16 flex-col items-center justify-center rounded-xl border transition-[color,border-color,transform] duration-300 enabled:active:scale-95 disabled:cursor-not-allowed disabled:border-dashed disabled:text-navy-400/70',
                  selected ? 'border-transparent text-brand-700' : 'border-line bg-white enabled:hover:border-navy-400/50',
                )}
              >
                <span className="text-sm font-bold">{WINDOW_NAME[h]}</span>
                <span className="text-xs font-medium opacity-80">{slotLabel(h)}</span>
                {!isOpen && date && <span className="sr-only">(not available)</span>}
              </button>
            )
          })}
        </div>
        <p className={cn('mt-3 text-sm', error ? 'font-medium text-red-600' : 'text-navy-500')}>
          {error ?? (date ? (hint ?? 'We pick up and deliver in these two windows only. Times in IST.') : 'Choose a date first.')}
        </p>
      </fieldset>
    </div>
  )
}
