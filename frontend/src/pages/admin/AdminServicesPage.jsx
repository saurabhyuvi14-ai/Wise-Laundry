import { useState } from 'react'
import { api, useApi } from '../../services/api-client'
import { Button } from '../../components/ui/Button'
import { Skeleton } from '../../components/ui/Spinner'
import { useToast } from '../../components/feedback/Toast'
import { AdminHeader, Table, Td } from '../../features/team/components/AdminBits'
import { panel } from '../../features/team/teamUtils'
import ManageServicesPage from '../ManageServicesPage'

function ItemRow({ item, onSaved }) {
  const toast = useToast()
  const [name, setName] = useState(item?.name ?? '')
  const [grams, setGrams] = useState(item?.avgWeightGrams ?? '')
  const [active, setActive] = useState(item?.active ?? true)
  const dirty = !item || name !== item.name || Number(grams) !== item.avgWeightGrams || active !== item.active
  async function save() {
    try {
      await api.adminSaveItem(item?.id, { name: name.trim(), avgWeightGrams: Number(grams), active })
      toast(`${name} saved`)
      if (!item) { setName(''); setGrams('') }
      onSaved()
    } catch (err) {
      toast(err.message, 'error')
    }
  }
  const field = 'h-9 w-full rounded-lg border border-line bg-white px-2 text-sm'
  return (
    <tr>
      <Td><input aria-label="Item name" value={name} onChange={(e) => setName(e.target.value)} placeholder="New item, e.g. Saree" className={field} /></Td>
      <Td><input aria-label="Average weight in grams" type="number" min="20" value={grams} onChange={(e) => setGrams(e.target.value)} placeholder="300" className={`${field} w-24`} /></Td>
      <Td><input aria-label="Shown to customers" type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="accent-brand-700" /></Td>
      <Td><Button size="sm" variant={item ? 'secondary' : 'primary'} disabled={!dirty || name.trim().length < 2 || !(Number(grams) >= 20)} onClick={save}>{item ? 'Save' : 'Add'}</Button></Td>
    </tr>
  )
}

/** Services and prices, plus the clothing list customers pick from (its weights drive the estimate). */
export default function AdminServicesPage() {
  const items = useApi(() => api.adminItems(), [])
  return (
    <>
      <ManageServicesPage />
      <section className="mt-8">
        <AdminHeader title="Clothing items" subtitle="What customers pick when booking. The average weight drives the estimate; the laundry's scale decides the bill." />
        {items.loading && !items.data ? <Skeleton className="h-40 rounded-2xl" /> : (
          <Table head={['Item', 'Avg. grams', 'Shown', '']} className={panel}>
            {(items.data ?? []).map((i) => <ItemRow key={i.id} item={i} onSaved={() => items.reload({ silent: true })} />)}
            <ItemRow onSaved={() => items.reload({ silent: true })} />
          </Table>
        )}
      </section>
    </>
  )
}
