import { CalendarCheck, PackageCheck, Truck, History } from 'lucide-react'
import { TeamShell } from './TeamShell'

const TABS = [
  { to: '/rider', label: 'Today', icon: CalendarCheck, end: true },
  { to: '/rider/pickups', label: 'Pickups', icon: PackageCheck },
  { to: '/rider/deliveries', label: 'Deliveries', icon: Truck },
  { to: '/rider/history', label: 'History', icon: History },
]

/** Delivery partner portal: two runs a day, a pickup run and a delivery run. */
export function RiderLayout() {
  return (
    <TeamShell
      roles={['RIDER']}
      tabs={TABS}
      title={(user) => `Hi ${user.fullName.split(' ')[0]}`}
      badge={<span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">On duty</span>}
    />
  )
}
