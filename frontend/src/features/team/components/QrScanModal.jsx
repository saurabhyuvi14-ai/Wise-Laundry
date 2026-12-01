import { useState } from 'react'
import { Keyboard } from 'lucide-react'
import { Modal } from '../../../components/ui/Modal'
import { Button } from '../../../components/ui/Button'
import { Input } from '../../../components/ui/Input'
import { CameraScanner } from '../../orders/components/BagStep'

/**
 * Camera QR reader in a pop-up, with typing as a fallback.
 * onScan(text) may be async; throw an Error to show its message and scan again.
 */
export function QrScanModal({ open, onClose, onScan, title, description, typeLabel = 'Code', placeholder }) {
  const [manual, setManual] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)

  async function submit(value) {
    setBusy(true)
    setError('')
    try {
      await onScan(value)
      setText('')
    } catch (err) {
      setError(err.message || 'That did not work. Try again.')
      setAttempt((n) => n + 1)
    } finally {
      setBusy(false)
    }
  }

  const [onResult] = useState(() => (value) => submit(value))
  const [onUnavailable] = useState(() => () => setManual(true))

  return (
    <Modal open={open} onClose={() => { setError(''); onClose() }} title={title} description={description}>
      <div className="space-y-4">
        {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">{error}</p>}
        {open && !manual && !busy && <CameraScanner key={attempt} onResult={onResult} onUnavailable={onUnavailable} />}
        {manual ? (
          <form onSubmit={(e) => { e.preventDefault(); submit(text) }} className="space-y-3">
            <Input label={typeLabel} value={text} onChange={(e) => setText(e.target.value.toUpperCase())} placeholder={placeholder} autoFocus />
            <Button type="submit" className="w-full" loading={busy} disabled={!text.trim()}>Check</Button>
          </form>
        ) : (
          <button type="button" onClick={() => setManual(true)} className="mx-auto flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
            <Keyboard className="size-4" aria-hidden /> Type it instead
          </button>
        )}
      </div>
    </Modal>
  )
}
