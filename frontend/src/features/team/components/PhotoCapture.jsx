import { useRef, useState } from 'react'
import { Camera, RotateCcw } from 'lucide-react'
import { cn } from '../../../utils/cn'

const MAX_SIDE = 1280

/** Shrink a camera photo on the phone before upload (JPEG, longest side 1280 px). */
export async function shrinkPhoto(file) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()
  for (const quality of [0.7, 0.55, 0.4]) {
    const url = canvas.toDataURL('image/jpeg', quality)
    if (url.length < 780_000) return url
  }
  throw new Error('That photo is too large. Try again.')
}

/** Big "Take photo" box. Opens the back camera on phones; shows the photo once taken. */
export function PhotoCapture({ value, onChange, label = 'Take photo', className }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function pick(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    setError('')
    try {
      onChange(await shrinkPhoto(file))
    } catch (err) {
      setError(err.message || 'Could not read that photo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={className}>
      <input ref={input} type="file" accept="image/*" capture="environment" className="sr-only" onChange={pick} tabIndex={-1} aria-hidden />
      <button
        type="button"
        onClick={() => input.current?.click()}
        className={cn(
          'relative grid h-36 w-full place-items-center overflow-hidden rounded-xl border-2 border-dashed text-sm font-semibold transition',
          value ? 'border-brand-500' : 'border-line bg-[repeating-linear-gradient(135deg,#f6f8fa_0_10px,#eef2f5_10px_20px)] text-navy-700 hover:border-brand-500',
        )}
      >
        {value ? (
          <>
            <img src={value} alt="Photo taken" className="absolute inset-0 size-full object-cover" />
            <span className="relative inline-flex items-center gap-1.5 rounded-full bg-navy-950/70 px-3 py-1 text-xs text-white"><RotateCcw className="size-3.5" aria-hidden /> Retake</span>
          </>
        ) : (
          <span className="inline-flex items-center gap-2">{busy ? 'Reading photo…' : <><Camera className="size-5" aria-hidden /> {label}</>}</span>
        )}
      </button>
      {error && <p role="alert" className="mt-1.5 text-sm font-medium text-red-700">{error}</p>}
    </div>
  )
}
