import { cn } from '../../../utils/cn'
import { panel } from '../teamUtils'
import { Badge } from './LaundryBits'

export const STATUS_TEXT = {
  BOOKED: 'Booked', PICKED_UP: 'Picked up', RECEIVED: 'At laundry', WASHING: 'Washing', IRONING: 'Ironing',
  READY_FOR_DELIVERY: 'Packed', OUT_FOR_DELIVERY: 'Out', DELIVERED: 'Delivered', CANCELLED: 'Cancelled',
}
const STATUS_TONE = { DELIVERED: 'green', OUT_FOR_DELIVERY: 'green', CANCELLED: 'navy', BOOKED: 'brand' }
export const StatusBadge = ({ status, mismatch }) => mismatch ? <Badge tone="amber">Mismatch</Badge> : <Badge tone={STATUS_TONE[status] ?? 'brand'}>{STATUS_TEXT[status] ?? status}</Badge>
export const PayBadge = ({ payment }) => payment ? <Badge tone={payment === 'PAID' ? 'green' : payment === 'PENDING' ? 'amber' : 'amber'}>{payment === 'PAID' ? 'Paid' : payment === 'PENDING' ? 'Checking' : 'Unpaid'}</Badge> : <span className="text-navy-400">–</span>

export function AdminHeader({ title, subtitle, action }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-navy-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

/** Plain table that scrolls sideways on a phone. */
export function Table({ head, children, className }) {
  return (
    <div className={cn(panel, 'overflow-x-auto p-0', className)}>
      <table className="w-full min-w-[40rem] text-left text-sm">
        <thead className="border-b border-line bg-canvas/60 text-[11px] tracking-wide text-navy-500 uppercase">
          <tr>{head.map((h) => <th key={h} className="px-4 py-2.5 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  )
}
export const Td = ({ className, children, ...props }) => <td className={cn('px-4 py-2.5', className)} {...props}>{children}</td>

export function Select({ label, value, onChange, options, className }) {
  return (
    <label className={cn('flex flex-col gap-1 text-xs font-semibold text-navy-500', className)}>
      {label}
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value)} className="h-10 rounded-xl border border-line bg-white px-3 text-sm font-medium text-navy-900 outline-none focus:border-brand-500">
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  )
}
