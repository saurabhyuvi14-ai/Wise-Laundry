import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { api, useApi } from '../../services/api-client'
import { Button } from '../../components/ui/Button'
import { Skeleton } from '../../components/ui/Spinner'
import { ErrorMessage } from '../../components/feedback/ErrorMessage'
import { useToast } from '../../components/feedback/Toast'
import { cn } from '../../utils/cn'

const COLUMNS = [['washing', 'Washing'], ['ironing', 'Ironing'], ['packed', 'Packed']]
const NEXT_LABEL = { WASHING: 'Start washing', IRONING: 'Move to ironing', READY_FOR_DELIVERY: 'Packed' }

/** A simple board of what's in each machine stage. Tap a card, then move it on. */
export default function LaundryProcessPage() {
  const { data, loading, error, reload } = useApi(() => api.laundryProcess(), [])
  const toast = useToast()
  const [selected, setSelected] = useState(null)
  const [moving, setMoving] = useState(false)

  if (error) return <ErrorMessage error={error} onRetry={reload} />
  if (loading && !data) return <Skeleton className="h-64 rounded-2xl" />

  const all = Object.values(data.columns).flat()
  const card = all.find((c) => c.reference === selected)

  async function move() {
    setMoving(true)
    try {
      await api.laundryMove(card.reference, card.status)
      toast(`${card.reference} · ${NEXT_LABEL[card.next]}`)
      setSelected(null)
      reload({ silent: true })
    } catch (err) {
      toast(err.message, 'error')
      reload({ silent: true })
    } finally {
      setMoving(false)
    }
  }

  return (
    <div className="space-y-3">
      <h1 className="text-lg font-extrabold">In process</h1>
      <div className="grid grid-cols-3 gap-2">
        {COLUMNS.map(([key, title]) => (
          <section key={key} className="min-w-0" aria-label={title}>
            <h2 className="mb-1.5 text-[11px] font-bold tracking-wide text-navy-500 uppercase">{title} · {data.columns[key].length}</h2>
            <div className="space-y-1.5">
              {data.columns[key].map((c) => (
                <button key={c.reference} type="button" onClick={() => setSelected(c.reference === selected ? null : c.reference)}
                  className={cn('w-full rounded-xl border bg-white p-2 text-left text-xs shadow-soft transition', selected === c.reference ? 'border-brand-500 ring-1 ring-brand-500/40' : 'border-line')}>
                  <span className="block font-bold">{c.reference}</span>
                  <span className="block text-navy-500">{c.weightKg != null ? `${c.weightKg} kg` : c.serviceName}</span>
                  {c.status === 'RECEIVED' && <span className="block font-semibold text-amber-700">Waiting</span>}
                  {key === 'packed' && <span className={cn('block font-semibold', c.payment === 'PAID' ? 'text-emerald-700' : 'text-navy-500')}>{c.payment === 'PAID' ? 'Paid ✓' : 'Unpaid'}</span>}
                  {c.express && <span className="block font-semibold text-amber-700">Express</span>}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      {card ? (
        <div className="sticky bottom-24 rounded-2xl border border-line bg-white p-3 shadow-lift">
          <p className="text-sm"><b>{card.reference}</b> · {card.customer} · {card.serviceName}</p>
          {card.next ? (
            <Button className="mt-2 w-full" loading={moving} onClick={move}>{NEXT_LABEL[card.next]} <ArrowRight className="size-4" aria-hidden /></Button>
          ) : <p className="mt-1 text-sm text-navy-500">Packed. Give it to a rider in Dispatch.</p>}
        </div>
      ) : (
        <p className="text-xs text-navy-500">Tap a card, then move it to the next stage. Iron only skips Washing; Wash &amp; Fold skips Ironing.</p>
      )}
    </div>
  )
}
