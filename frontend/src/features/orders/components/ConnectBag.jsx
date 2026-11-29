import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { QrCode } from 'lucide-react'
import { Button } from '../../../components/ui/Button'
import { useToast } from '../../../components/feedback/Toast'
import { api } from '../../../services/api-client'
import { BagScanner } from './BagStep'

/**
 * First order: when the rider hands over a new Wise Laundry bag, the customer scans it here.
 * The bag becomes theirs and is attached to that order. Shown until it's done.
 */
export function ConnectBagCard({ order, onLinked }) {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState(false)

  // Opened from the "Connect your bag" notification.
  useEffect(() => {
    if (params.get('connect') === '1') {
      setOpen(true)
      params.delete('connect')
      setParams(params, { replace: true })
    }
  }, [params, setParams])

  return (
    <section className="flex items-center gap-3.5 rounded-2xl border border-amber-200 bg-amber-50 p-4" aria-label="Connect your bag">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-amber-700"><QrCode className="size-6" aria-hidden /></span>
      <div className="min-w-0 flex-1">
        <p className="font-bold">Connect your bag</p>
        <p className="text-sm text-navy-700">Scan the QR on the bag your rider gives you{order?.reference ? ` for ${order.reference}` : ''}.</p>
      </div>
      <Button size="sm" onClick={() => setOpen(true)}>Scan</Button>
      <BagScanner
        open={open}
        onClose={() => setOpen(false)}
        onCheck={api.linkBag}
        title="Connect your bag"
        description="Scan the QR on the new bag your rider gave you."
        onScanned={(code) => {
          setOpen(false)
          toast(`Bag ${code} is now linked to your account`)
          onLinked?.()
        }}
      />
    </section>
  )
}
