import { useEffect, useState } from 'react'
import { MapPin } from 'lucide-react'
import { api, useApi } from '../../services/api-client'
import { Button } from '../../components/ui/Button'
import { Skeleton } from '../../components/ui/Spinner'
import { ErrorMessage } from '../../components/feedback/ErrorMessage'
import { useToast } from '../../components/feedback/Toast'
import { AdminHeader, Select } from '../../features/team/components/AdminBits'
import { panel } from '../../features/team/teamUtils'
import { formatDateTime } from '../../utils/formatDate'

function Row({ label, hint, children }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <span className="text-sm text-navy-700">{label}{hint && <span className="block text-xs text-navy-500">{hint}</span>}</span>
      {children}
    </div>
  )
}
const num = 'h-9 w-28 rounded-lg border border-line bg-white px-2 text-right text-sm font-semibold'

/** Every number in the rules lives here, so changing the radius or the block size needs no code change. */
export default function AdminSettingsPage() {
  const { data, loading, error, reload } = useApi(() => api.adminSettings(), [])
  const toast = useToast()
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => { if (data) setForm({ blockSize: data.blockSize, rotationStartLaundryId: data.rotationStartLaundryId, serviceRadiusKm: data.serviceRadiusKm, bookingCutoffMinutes: data.bookingCutoffMinutes, lostBagFee: data.lostBagFeePaise / 100 }) }, [data])

  if (error) return <ErrorMessage error={error} onRetry={reload} />
  if ((loading && !data) || !form) return <Skeleton className="h-64 rounded-2xl" />

  async function save() {
    setSaving(true)
    try {
      const body = { blockSize: Number(form.blockSize), serviceRadiusKm: Number(form.serviceRadiusKm), bookingCutoffMinutes: Number(form.bookingCutoffMinutes), lostBagFeePaise: Math.round(Number(form.lostBagFee) * 100) }
      if (form.rotationStartLaundryId !== data.rotationStartLaundryId) body.rotationStartLaundryId = form.rotationStartLaundryId
      await api.adminSaveSettings(body)
      toast('Settings saved')
      reload({ silent: true })
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }
  const set = (k) => (e) => setForm({ ...form, [k]: e.target ? e.target.value : e })
  const blockSize = Number(form.blockSize) || 50
  return (
    <>
      <AdminHeader title="Settings" subtitle={data.updatedBy ? `Last changed by ${data.updatedBy} · ${formatDateTime(data.updatedAt)}` : undefined} />
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={panel}>
          <h2 className="font-bold">Routing</h2>
          <Row label="Block size"><input type="number" min="1" className={num} value={form.blockSize} onChange={set('blockSize')} aria-label="Block size" /></Row>
          <Row label="Rotation starts with" hint="Changing it makes that laundry's day today."><Select value={form.rotationStartLaundryId} onChange={set('rotationStartLaundryId')} options={data.laundries.map((l) => [l.id, l.name])} /></Row>
          <p className="text-xs text-navy-500">Day's laundry: 1–{blockSize}, other: {blockSize + 1}–{blockSize * 2}, then repeat. Days alternate.</p>
        </section>
        <section className={panel}>
          <h2 className="font-bold">Service area</h2>
          <Row label="Centre point" hint="Kept private in the server settings, never shown to customers."><span className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-sm"><MapPin className="size-4 text-brand-700" aria-hidden /> {data.centreSet ? 'Set' : 'Not set'}</span></Row>
          <Row label="Radius (km)"><input type="number" step="0.1" min="0.5" className={num} value={form.serviceRadiusKm} onChange={set('serviceRadiusKm')} aria-label="Radius in km" /></Row>
        </section>
        <section className={panel}>
          <h2 className="font-bold">Pickup and drop</h2>
          {data.windows.map((w) => <Row key={w.label} label={`${w.label} window`}><span className="text-sm font-semibold">{w.time}</span></Row>)}
          <Row label="Booking closes" hint="Minutes before a window starts."><input type="number" min="0" className={num} value={form.bookingCutoffMinutes} onChange={set('bookingCutoffMinutes')} aria-label="Booking cut-off in minutes" /></Row>
        </section>
        <section className={panel}>
          <h2 className="font-bold">Bags and delivery</h2>
          <Row label="Lost bag fee (₹)"><input type="number" min="0" className={num} value={form.lostBagFee} onChange={set('lostBagFee')} aria-label="Lost bag fee" /></Row>
          <p className="text-xs text-navy-500">Turnaround and express prices are set per service in Services &amp; items.</p>
        </section>
      </div>
      <Button className="mt-4" loading={saving} onClick={save}>Save settings</Button>
    </>
  )
}
