import { LayoutDashboard, PackageCheck, ScanLine, WashingMachine, Truck } from 'lucide-react'
import { TeamShell } from './TeamShell'
import { InviteRiderButton } from '../features/team/components/InviteRider'

const TABS = [
  { to: '/laundry', label: 'Today', icon: LayoutDashboard, end: true },
  { to: '/laundry/pickups', label: 'Pickups', icon: PackageCheck },
  { to: '/laundry/intake', label: 'Intake', icon: ScanLine },
  { to: '/laundry/process', label: 'Process', icon: WashingMachine },
  { to: '/laundry/dispatch', label: 'Dispatch', icon: Truck },
]

/** Laundry portal: the day runs left to right — new orders, pickups, intake, washing, dispatch. */
export function LaundryLayout() {
  return <TeamShell roles={['STAFF', 'ADMIN']} tabs={TABS} title="Laundry" action={<InviteRiderButton />} />
}
