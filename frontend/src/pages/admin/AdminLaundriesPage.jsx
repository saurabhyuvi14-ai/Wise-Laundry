import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Store } from 'lucide-react'
import { api, useApi, chooseLaundry } from '../../services/api-client'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { Skeleton } from '../../components/ui/Spinner'
import { ErrorMessage } from '../../components/feedback/ErrorMessage'
import { useToast } from '../../components/feedback/Toast'
import { AdminHeader } from '../../features/team/components/AdminBits'
import { Badge } from '../../features/team/components/LaundryBits'
import { panel } from '../../features/team/teamUtils'

function LaundryForm({ laundry, onClose, onSaved }) {
  const toast = useToast()
  const [form, setForm] = useState({ name: laundry?.name ?? '', area: laundry?.area ?? '', phone: laundry?.phone ?? '', active: laundry?.active ?? true })
  const [saving, setSaving] = useState(false)
  async function save(e) {
    e.preventDefault()
    setSaving(true)
    try {
      await api.adminSaveLaundry(laundry?.id, form)
      toast(`${form.name} saved`)
      onSaved()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }
  return (
    <Modal open onClose={onClose} title={laundry ? `Edit ${laundry.name}` : 'Add laundry'}>
      <form onSubmit={save} className="space-y-3">
        <Input label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <Input label="Area" value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} placeholder="Kengeri" />
        <Input label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        {laundry && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} className="accent-brand-700" /> Takes new orders</label>}
        <Button type="submit" loading={saving} className="w-full">Save</Button>
      </form>
    </Modal>
  )
}

/** Partner laundries, how busy each is, and a way into each one's portal. */
export default function AdminLaundriesPage() {
  const { data, loading, error, reload } = useApi(() => api.adminLaundries(), [])
  const [editing, setEditing] = useState(null)
  const navigate = useNavigate()
  return (
    <>
      <AdminHeader title="Laundries" subtitle="New orders rotate in blocks between active laundries that have staff. A laundry with no staff yet gets no orders." action={<Button size="sm" onClick={() => setEditing({})}><Plus className="size-4" aria-hidden /> Add laundry</Button>} />
      {error ? <ErrorMessage error={error} onRetry={reload} /> : loading && !data ? <Skeleton className="h-40 rounded-2xl" /> : (
        <div className="grid gap-3 sm:grid-cols-2">
          {data.map((l) => (
            <section key={l.id} className={panel}>
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-700"><Store className="size-5" aria-hidden /></span>
                <div className="min-w-0 flex-1"><p className="font-bold">{l.name}</p><p className="text-xs text-navy-500">{[l.code, l.area, l.phone].filter(Boolean).join(' · ')}</p></div>
                {!l.active ? <Badge tone="navy">Paused</Badge> : l.staff ? <Badge tone="green">Active</Badge> : <Badge tone="amber">Not onboarded</Badge>}
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2 text-center text-sm">
                {[[l.today, 'Today'], [l.openOrders, 'Open'], [l.staff, 'Staff'], [l.riders, 'Riders']].map(([v, t]) => <div key={t} className="rounded-xl bg-canvas py-2"><p className="font-extrabold">{v}</p><p className="text-xs text-navy-500">{t}</p></div>)}
              </div>
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => setEditing(l)}>Edit</Button>
                <Button size="sm" variant="soft" onClick={() => { chooseLaundry(l.id); navigate('/laundry') }}>Open laundry portal</Button>
              </div>
            </section>
          ))}
        </div>
      )}
      {editing && <LaundryForm laundry={editing.id ? editing : null} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload({ silent: true }) }} />}
    </>
  )
}
