import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ScanLine, Check, Truck, Navigation, X } from 'lucide-react'
import { api, useApi } from '../../services/api-client'
import { Button } from '../../components/ui/Button'
import { Skeleton } from '../../components/ui/Spinner'
import { EmptyState } from '../../components/feedback/EmptyState'
import { ErrorMessage } from '../../components/feedback/ErrorMessage'
import { useToast } from '../../components/feedback/Toast'
import { CameraScanner } from '../../features/orders/components/BagStep'
import { kmText, mapsRouteUrl, panel } from '../../features/team/teamUtils'
import { cn } from '../../utils/cn'

const BAG = /WL-B-\d{4,6}/i

/** At the laundry: scan every packed bag, each adds a row, then go out for delivery together. */
function ScanOut({ toCollect, laundryName, onStarted }) {
  const toast = useToast()
  const [scanned, setScanned] = useState([])
  const [camera, setCamera] = useState(false)
  const [typed, setTyped] = useState('')
  const [notice, setNotice] = useState('')
  const [starting, setStarting] = useState(false)
  const [round, setRound] = useState(0)
  const expected = new Map(toCollect.filter((b) => b.bagCode).map((b) => [b.bagCode, b]))

  function add(text) {
    const code = String(text).match(BAG)?.[0]?.toUpperCase()
    if (!code) return setNotice('That is not a Wise Laundry bag.')
    if (!expected.has(code)) return setNotice(`${code} is not packed for you.`)
    setNotice('')
    setScanned((list) => (list.includes(code) ? list : [...list, code]))
  }
  // Keep the camera running for the next bag.
  const [onResult] = useState(() => (text) => { add(text); setTimeout(() => setRound((n) => n + 1), 900) })
  const [onUnavailable] = useState(() => () => setCamera(false))

  async function start() {
    setStarting(true)
    try {
      await api.riderStartDeliveries(scanned)
      toast(`Out for delivery · ${scanned.length}`)
      onStarted()
    } catch (err) {
      setNotice(err.message)
    } finally {
      setStarting(false)
    }
  }

  return (
    <div className="space-y-3">
      {camera ? (
        <div className="relative">
          <CameraScanner key={round} onResult={onResult} onUnavailable={onUnavailable} />
          <button onClick={() => setCamera(false)} aria-label="Close camera" className="absolute top-2 right-2 grid size-9 place-items-center rounded-full bg-navy-950/60 text-white"><X className="size-5" /></button>
        </div>
      ) : (
        <button type="button" onClick={() => setCamera(true)} className="grid h-28 w-full place-items-center rounded-2xl border-2 border-dashed border-brand-500 bg-brand-50/50 font-bold text-brand-700">
          <span className="inline-flex items-center gap-2"><ScanLine className="size-5" aria-hidden /> Scan next bag</span>
        </button>
      )}
      <form onSubmit={(e) => { e.preventDefault(); add(typed); setTyped('') }} className="flex gap-2">
        <input value={typed} onChange={(e) => setTyped(e.target.value.toUpperCase())} placeholder="or type WL-B-0118" aria-label="Bag code"
          className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-[16px] outline-none focus:border-brand-500 sm:text-sm" />
        <Button type="submit" variant="secondary" size="sm" className="h-10" disabled={!typed.trim()}>Add</Button>
      </form>
      {notice && <p role="alert" className="rounded-xl bg-amber-50 px-3.5 py-2 text-sm font-medium text-amber-800">{notice}</p>}

      <ul className="space-y-2">
        {toCollect.map((b) => {
          const done = scanned.includes(b.bagCode)
          return (
            <li key={b.reference} className={cn(panel, 'flex items-center justify-between p-3.5', !done && 'opacity-60')}>
              <span className="text-sm"><b>{b.bagCode ?? 'No bag'}</b> · {b.reference}<span className="block text-xs text-navy-500">{b.customerName}</span></span>
              {done ? <Check className="size-5 text-brand-700" aria-label="Scanned" /> : <span className="text-xs font-semibold text-navy-500">to scan</span>}
            </li>
          )
        })}
      </ul>
      <Button className="w-full bg-emerald-600 hover:bg-emerald-700" size="lg" disabled={!scanned.length} loading={starting} onClick={start}>
        <Truck className="size-5" aria-hidden /> Out for delivery · {scanned.length}
      </Button>
      <p className="text-center text-xs text-navy-500">Collect the bags from {laundryName}. Each bag you scan adds a row.</p>
    </div>
  )
}

export default function RiderDeliveriesPage() {
  const { data, loading, error, reload } = useApi(() => api.riderDeliveries(), [])
  if (error) return <ErrorMessage error={error} onRetry={reload} />
  if (loading && !data) return <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>

  const route = mapsRouteUrl(data.stops)
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-extrabold">Delivery run</h1>

      {data.stops.length > 0 && (
        <section className="space-y-2" aria-label="Out for delivery">
          <div className="flex items-baseline justify-between">
            <h2 className="font-bold">Out for delivery · {data.stops.length}</h2>
            <span className="text-sm text-navy-500">{kmText(data.totalKm)}</span>
          </div>
          <ol className="space-y-2">
            {data.stops.map((s) => (
              <li key={s.reference}>
                <Link to={`/rider/stops/${s.reference}`} className={cn(panel, 'flex items-center gap-3 p-3.5 hover:border-brand-500')}>
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-700 text-xs font-bold text-white">{s.seq}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{s.customer.name}</span>
                    <span className="block truncate text-xs text-navy-500">{s.bag.code} · {s.reference}</span>
                  </span>
                  <span className={cn('rounded-full px-2 py-0.5 text-xs font-bold', s.payment === 'PAID' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800')}>{s.payment === 'PAID' ? 'Paid' : 'Unpaid'}</span>
                </Link>
              </li>
            ))}
          </ol>
          {route && <Button href={route} target="_blank" rel="noreferrer" className="w-full"><Navigation className="size-4" aria-hidden /> Open route in Google Maps</Button>}
        </section>
      )}

      {data.toCollect.length > 0 ? (
        <ScanOut key={data.toCollect.map((b) => b.reference).join()} toCollect={data.toCollect} laundryName={data.laundry?.name ?? 'the laundry'} onStarted={() => reload()} />
      ) : !data.stops.length && (
        <div className={panel}><EmptyState icon={Truck} title="No deliveries yet" description="When the laundry packs bags for you, scan them here to start your delivery run." /></div>
      )}
    </div>
  )
}
