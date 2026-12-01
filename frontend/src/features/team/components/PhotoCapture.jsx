import { useEffect, useRef, useState } from 'react'
import { Camera, RotateCcw, ImageUp } from 'lucide-react'
import { Modal } from '../../../components/ui/Modal'
import { Button } from '../../../components/ui/Button'
import { cn } from '../../../utils/cn'

const MAX_SIDE = 1280

/** Draw a picture (camera frame or image) into a JPEG no bigger than 1280 px on its longest side. */
function toJpeg(source, width, height) {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height)
  for (const quality of [0.7, 0.55, 0.4]) {
    const url = canvas.toDataURL('image/jpeg', quality)
    if (url.length < 780_000) return url
  }
  throw new Error('That photo is too large. Try again.')
}

/** Shrink a picked image file before upload (fallback when the live camera can't be used). */
export async function shrinkPhoto(file) {
  const bitmap = await createImageBitmap(file)
  try {
    return toJpeg(bitmap, bitmap.width, bitmap.height)
  } finally {
    bitmap.close?.()
  }
}

/**
 * Live camera inside the app. Opening it makes the phone ask for camera permission;
 * once allowed, the back camera shows and "Take photo" captures the frame.
 */
function CameraModal({ open, onClose, onTaken, title }) {
  const video = useRef(null)
  const fileInput = useRef(null)
  const [state, setState] = useState('starting') // starting | live | blocked
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return undefined
    let stream
    let cancelled = false
    setState('starting')
    setError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setState('blocked')
      setError('This browser cannot open the camera. Upload a photo instead.')
      return undefined
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop())
        stream = s
        video.current.srcObject = s
        video.current.play().catch(() => {})
        setState('live')
      })
      .catch((err) => {
        if (cancelled) return
        setState('blocked')
        setError(err?.name === 'NotAllowedError'
          ? 'Camera permission was not allowed. Allow the camera in your browser settings, or upload a photo.'
          : 'No camera found. Upload a photo instead.')
      })
    return () => {
      cancelled = true
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [open])

  function take() {
    const v = video.current
    try {
      onTaken(toJpeg(v, v.videoWidth, v.videoHeight))
    } catch (err) {
      setError(err.message)
    }
  }

  async function pickFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      onTaken(await shrinkPhoto(file))
    } catch (err) {
      setError(err.message || 'Could not read that photo.')
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="space-y-3">
        <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-navy-950">
          <video ref={video} className={cn('size-full object-cover', state !== 'live' && 'invisible')} muted playsInline />
          {state === 'starting' && <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-white/85">Allow the camera when your phone asks…</p>}
          {state === 'blocked' && <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-white/85">{error}</p>}
        </div>
        {state === 'live' && error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
        <Button className="w-full" size="lg" disabled={state !== 'live'} onClick={take}><Camera className="size-5" aria-hidden /> Take photo</Button>
        <input ref={fileInput} type="file" accept="image/*" capture="environment" className="sr-only" onChange={pickFile} tabIndex={-1} aria-hidden />
        <button type="button" onClick={() => fileInput.current?.click()} className="mx-auto flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
          <ImageUp className="size-4" aria-hidden /> Upload a photo instead
        </button>
      </div>
    </Modal>
  )
}

/** Big camera box. Tap it to open the live camera; shows the photo once taken (tap again to retake). */
export function PhotoCapture({ value, onChange, label = 'Take photo', className }) {
  const [open, setOpen] = useState(false)
  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => setOpen(true)}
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
          <span className="inline-flex items-center gap-2"><Camera className="size-5" aria-hidden /> {label}</span>
        )}
      </button>
      <CameraModal open={open} title={label} onClose={() => setOpen(false)} onTaken={(url) => { onChange(url); setOpen(false) }} />
    </div>
  )
}
