import { useState } from 'react'
import { LogOut } from 'lucide-react'
import { Modal } from '../../../components/ui/Modal'
import { Button } from '../../../components/ui/Button'
import { useAuth } from '../hooks/useAuth'

/**
 * Every "Log out" button asks first: "Confirm logout?" → Yes, log out / Cancel.
 * Usage: const { askLogout, logoutDialog } = useConfirmLogout(); <button onClick={askLogout}/> {logoutDialog}
 * `beforeLogout` runs only once they confirm (e.g. closing the phone menu).
 */
export function useConfirmLogout(beforeLogout) {
  const { logout } = useAuth()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function confirm() {
    setBusy(true)
    setError('')
    try {
      beforeLogout?.()
      await logout()
    } catch {
      setError('Could not log out. Check your connection and try again.')
      setBusy(false)
    }
  }

  const logoutDialog = (
    <Modal open={open} onClose={() => !busy && setOpen(false)} title="Confirm logout?" description="You’ll need to log in again to use Wise Laundry.">
      {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">{error}</p>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
        <Button variant="danger" loading={busy} onClick={confirm}><LogOut className="size-4" aria-hidden /> Yes, log out</Button>
      </div>
    </Modal>
  )

  return { askLogout: () => { setError(''); setOpen(true) }, logoutDialog }
}
