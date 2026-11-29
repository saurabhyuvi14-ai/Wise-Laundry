import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ShoppingBag, ScanLine, CheckCircle2, Keyboard } from 'lucide-react'
import { Modal } from '../../../components/ui/Modal'
import { Button } from '../../../components/ui/Button'
import { Input } from '../../../components/ui/Input'
import { Skeleton } from '../../../components/ui/Spinner'
import { api } from '../../../services/api-client'

/** Live camera QR reader. Calls onResult(text) once, then stops. */
function CameraScanner({ onResult, onUnavailable }) {
  const videoRef = useRef(null)
  const done = useRef(false)

  useEffect(() => {
    let scanner
    let cancelled = false
    import('qr-scanner')
      .then(async ({ default: QrScanner }) => {
        if (cancelled || !videoRef.current) return
        scanner = new QrScanner(
          videoRef.current,
          (result) => {
            if (done.current) return
            done.current = true
            scanner.stop()
            onResult(result.data)
          },
          { preferredCamera: 'environment', highlightScanRegion: true, highlightCodeOutline: true, returnDetailedScanResult: true },
        )
        await scanner.start()
      })
      .catch(() => !cancelled && onUnavailable())
    return () => {
      cancelled = true
      scanner?.stop()
      scanner?.destroy()
    }
  }, [onResult, onUnavailable])

  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-navy-950">
      <video ref={videoRef} className="size-full object-cover" muted playsInline />
      <p className="absolute inset-x-0 bottom-3 text-center text-xs font-medium text-white/85">Point at the QR sticker on your bag</p>
    </div>
  )
}

/** Pop-up to scan the bag, with typing the code as a fallback. */
function BagScanner({ open, onClose, onScanned }) {
  const [manual, setManual] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (open) { setError(''); setCode(''); setChecking(false) }
  }, [open])

  async function check(raw) {
    setChecking(true)
    setError('')
    try {
      const res = await api.checkBag(raw)
      onScanned(res.data.code)
    } catch (err) {
      setError(err.fields?.bagCode ? err.message : err.message || 'Could not check this bag.')
      setChecking(false)
      setAttempt((n) => n + 1) // restart the camera for another try
    }
  }

  const [onResult] = useState(() => (text) => check(text))
  const [onUnavailable] = useState(() => () => setManual(true))

  return (
    <Modal open={open} onClose={onClose} title="Scan your bag" description="Scan the QR sticker on your Wise Laundry bag to book with it.">
      <div className="space-y-4">
        {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">{error}</p>}
        {open && !manual && !checking && <CameraScanner key={attempt} onResult={onResult} onUnavailable={onUnavailable} />}
        {checking && <Skeleton className="aspect-square w-full rounded-xl" />}
        {manual ? (
          <form onSubmit={(e) => { e.preventDefault(); check(code) }} className="space-y-3">
            <Input label="Bag code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="WL-B-0142" hint="Printed under the QR on your bag." autoFocus />
            <Button type="submit" className="w-full" loading={checking}>Check bag</Button>
          </form>
        ) : (
          <button type="button" onClick={() => setManual(true)} className="mx-auto flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
            <Keyboard className="size-4" aria-hidden /> Type the code instead
          </button>
        )}
      </div>
    </Modal>
  )
}

/**
 * Step 1 of booking. First order: nothing to do, the rider brings a bag.
 * Repeat customers scan their own bag before they can book.
 */
export function BagStep({ bag, bagCode, onChange }) {
  const [params] = useSearchParams()
  const [open, setOpen] = useState(false)
  // From the dashboard's "Scan bag and book": open the scanner as soon as we know they have a bag.
  const autoOpened = useRef(false)
  useEffect(() => {
    if (autoOpened.current || params.get('scan') !== '1' || !bag.data || bagCode === bag.data.code) return
    autoOpened.current = true
    setOpen(true)
  }, [params, bag.data, bagCode])

  if (bag.loading) return <Skeleton className="h-20 rounded-xl" />

  if (!bag.data) {
    return (
      <div className="flex gap-3.5 rounded-xl border border-brand-200 bg-brand-50/60 p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-700 text-white"><ShoppingBag className="size-5" aria-hidden /></span>
        <div className="text-sm">
          <p className="font-bold text-navy-900">Your first order? Just book.</p>
          <p className="mt-0.5 text-navy-700">Our rider brings you a Wise Laundry bag at pickup and links it to your account. Next time, you'll scan that bag to book.</p>
        </div>
      </div>
    )
  }

  const scanned = bagCode === bag.data.code
  return (
    <>
      {scanned ? (
        <div className="flex items-center gap-3.5 rounded-xl border border-brand-200 bg-brand-50/60 p-4">
          <CheckCircle2 className="size-6 shrink-0 text-brand-700" aria-hidden />
          <div className="flex-1 text-sm">
            <p className="font-bold">Bag {bag.data.code} scanned</p>
            <p className="text-navy-700">Fill this bag and keep it ready for pickup.</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>Scan again</Button>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-navy-700">You have a Wise Laundry bag (<span className="font-semibold">{bag.data.code}</span>). Scan its QR to book with it.</p>
          <Button className="w-full sm:w-auto" onClick={() => setOpen(true)}><ScanLine className="size-4" aria-hidden /> Scan your bag</Button>
        </div>
      )}
      <BagScanner open={open} onClose={() => setOpen(false)} onScanned={(code) => { onChange(code); setOpen(false) }} />
    </>
  )
}
