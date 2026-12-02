import { useState } from 'react'
import { LocateFixed, MapPin } from 'lucide-react'
import { Modal } from '../../../components/ui/Modal'
import { Button } from '../../../components/ui/Button'
import { api } from '../../../services/api-client'

function currentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('unsupported'))
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 })
  })
}

/**
 * Wise Laundry only serves a small area, and the server decides.
 * Inside the area we move straight on with no message; outside it we say so in one line.
 * `compact` is the one-row version used inside the sign-up pop-up.
 */
export function AreaCheckBody({ onPass, compact = false }) {
  const [checking, setChecking] = useState(false)
  const [message, setMessage] = useState('')

  async function check() {
    setChecking(true)
    setMessage('')
    try {
      const pos = await currentPosition()
      const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude }
      const res = await api.checkArea(coords)
      if (res.data.serviceable) {
        onPass(coords)
        return
      }
      setMessage('Not serviceable at this location')
    } catch (err) {
      if (err?.code === 1) setMessage('Allow location access to continue')
      else if (err?.code === 2 || err?.code === 3) setMessage('Turn on location and try again')
      else setMessage(err?.message === 'unsupported' ? 'Location isn’t available on this browser' : 'Something went wrong. Try again')
    }
    setChecking(false)
  }

  if (compact) {
    return (
      <div className="space-y-2">
        <Button type="button" variant="secondary" className="w-full" loading={checking} onClick={check}>
          {!checking && <LocateFixed className="size-4" aria-hidden />}
          {checking ? 'Checking…' : 'Check my area'}
        </Button>
        {message ? <p role="alert" className="text-sm font-medium text-red-600">{message}</p> : <p className="text-xs text-navy-500">We use your location once to check that we serve your area.</p>}
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <span className="grid size-14 place-items-center rounded-full bg-brand-50 text-brand-700"><MapPin className="size-7" aria-hidden /></span>
      <p className="text-sm text-navy-500">We need it to check that we serve your area.</p>
      {message && <p role="alert" className="w-full rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{message}</p>}
      <Button size="lg" className="w-full" loading={checking} onClick={check}>
        {!checking && <LocateFixed className="size-4" aria-hidden />}
        {checking ? 'Checking…' : 'Use my current location'}
      </Button>
    </div>
  )
}

/** Sign-up pop-up asking for the location (used by Google sign-up). */
export function AreaCheck({ open = true, onPass, onClose }) {
  return (
    <Modal open={open} onClose={onClose ?? (() => {})} title="Use your location">
      <AreaCheckBody onPass={onPass} />
    </Modal>
  )
}
