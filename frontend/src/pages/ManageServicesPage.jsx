import { useState } from 'react'
import { ShieldAlert, Plus, Check, EyeOff, Eye } from 'lucide-react'
import { api, useApi } from '../services/api-client'
import { useAuth } from '../features/auth/hooks/useAuth'
import { PageHeader } from '../components/ui/PageHeader'
import { Card, CardHeader, CardBody } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Skeleton } from '../components/ui/Spinner'
import { EmptyState } from '../components/feedback/EmptyState'
import { ErrorMessage } from '../components/feedback/ErrorMessage'
import { useToast } from '../components/feedback/Toast'
import { cn } from '../utils/cn'

const unitWord = (u) => (u === 'KG' ? 'kg' : 'piece')
const toRupees = (paise) => (paise / 100).toString()
const toPaise = (rupees) => Math.round(parseFloat(rupees) * 100)

function ServiceRow({ service, onSaved }) {
  const toast = useToast()
  const [name, setName] = useState(service.name)
  const [description, setDescription] = useState(service.description)
  const [price, setPrice] = useState(toRupees(service.unitPricePaise))
  const [hours, setHours] = useState(String(service.turnaroundHours))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const dirty =
    name !== service.name ||
    description !== service.description ||
    toPaise(price) !== service.unitPricePaise ||
    Number(hours) !== service.turnaroundHours

  async function patch(body, okMsg) {
    setBusy(true)
    setError('')
    try {
      await api.staffUpdateService(service.id, body)
      toast(okMsg)
      onSaved()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  function save(e) {
    e.preventDefault()
    const paise = toPaise(price)
    if (!(paise >= 100)) { setError('Price must be at least ₹1.'); return }
    if (!(Number(hours) >= 1)) { setError('Turnaround must be at least 1 hour.'); return }
    patch({ name: name.trim(), description: description.trim(), unitPricePaise: paise, turnaroundHours: Number(hours) }, 'Saved')
  }

  return (
    <form onSubmit={save} className={cn('rounded-2xl border border-line p-4 sm:p-5', !service.active && 'bg-canvas')}>
      <div className="mb-3 flex items-center gap-2">
        <span className="rounded-md bg-navy-100 px-2 py-0.5 font-mono text-xs text-navy-600">{service.code}</span>
        <span className="text-xs text-navy-500">per {unitWord(service.pricingUnit)}</span>
        {!service.active && <span className="rounded-full bg-navy-100 px-2 py-0.5 text-xs font-semibold text-navy-600">Hidden</span>}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <Input label={`Price (₹ / ${unitWord(service.pricingUnit)})`} type="number" inputMode="decimal" step="1" min="1" value={price} onChange={(e) => setPrice(e.target.value)} />
          <Input label="Turnaround (hrs)" type="number" inputMode="numeric" step="1" min="1" value={hours} onChange={(e) => setHours(e.target.value)} />
        </div>
      </div>
      <div className="mt-3">
        <Input label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>

      {error && <p role="alert" className="mt-2 text-sm font-medium text-red-700">{error}</p>}

      <div className="mt-3 flex items-center gap-2">
        <Button type="submit" size="sm" loading={busy} disabled={!dirty}>
          <Check className="size-4" aria-hidden /> Save
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => patch({ active: !service.active }, service.active ? 'Hidden from customers' : 'Now visible')}
        >
          {service.active ? <><EyeOff className="size-4" aria-hidden /> Hide</> : <><Eye className="size-4" aria-hidden /> Show</>}
        </Button>
      </div>
    </form>
  )
}

function AddService({ onAdded }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ name: '', description: '', pricingUnit: 'KG', price: '', hours: '48' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.staffCreateService({
        name: form.name.trim(),
        description: form.description.trim(),
        pricingUnit: form.pricingUnit,
        unitPricePaise: toPaise(form.price),
        turnaroundHours: Number(form.hours),
      })
      toast('Service added')
      setForm({ name: '', description: '', pricingUnit: 'KG', price: '', hours: '48' })
      setOpen(false)
      onAdded()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (!open) {
    return <Button variant="secondary" onClick={() => setOpen(true)}><Plus className="size-4" aria-hidden /> Add a service</Button>
  }

  return (
    <Card>
      <CardHeader title="New service" />
      <CardBody className="pt-3">
        <form onSubmit={submit} className="space-y-3">
          <Input label="Name" value={form.name} onChange={set('name')} placeholder="e.g. Dry Clean" autoFocus />
          <Input label="Description" value={form.description} onChange={set('description')} placeholder="What's included" />
          <div className="grid grid-cols-3 gap-3">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-navy-700">Charged by</span>
              <select value={form.pricingUnit} onChange={set('pricingUnit')} className="h-11 w-full rounded-xl border border-line bg-white px-3 text-sm">
                <option value="KG">Per kg</option>
                <option value="PIECE">Per piece</option>
              </select>
            </label>
            <Input label="Price (₹)" type="number" inputMode="decimal" step="1" min="1" value={form.price} onChange={set('price')} />
            <Input label="Turnaround (hrs)" type="number" inputMode="numeric" step="1" min="1" value={form.hours} onChange={set('hours')} />
          </div>
          {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
          <div className="flex gap-2">
            <Button type="submit" loading={busy}>Add service</Button>
            <Button type="button" variant="ghost" onClick={() => { setOpen(false); setError('') }}>Cancel</Button>
          </div>
        </form>
      </CardBody>
    </Card>
  )
}

/** Admin only: change prices, rename, hide/show, or add services — no redeploy needed. */
export default function ManageServicesPage() {
  const { user } = useAuth()
  const { data, loading, error, reload } = useApi(() => api.staffServices(), [])
  const isAdmin = user?.role === 'ADMIN'

  if (user && !isAdmin) {
    return <EmptyState icon={ShieldAlert} title="Admins only" description="Ask an admin to change prices or services." action={<Button to="/laundry">Go to laundry portal</Button>} />
  }

  return (
    <>
      <PageHeader title="Services" description="Change prices, rename, hide or add services. Changes apply to new bookings right away; orders already placed keep their original price." />

      {error ? (
        <ErrorMessage error={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-44 rounded-2xl" />)}</div>
      ) : (
        <div className="space-y-4">
          {data.map((s) => <ServiceRow key={s.id} service={s} onSaved={reload} />)}
          <AddService onAdded={reload} />
        </div>
      )}
    </>
  )
}
