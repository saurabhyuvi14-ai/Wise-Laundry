import { useState } from 'react'
import { Printer } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { api, useApi } from '../../services/api-client'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { Skeleton } from '../../components/ui/Spinner'
import { ErrorMessage } from '../../components/feedback/ErrorMessage'
import { useToast } from '../../components/feedback/Toast'
import { AdminHeader, Select, Table, Td } from '../../features/team/components/AdminBits'
import { Badge, StatTile } from '../../features/team/components/LaundryBits'
import { panel } from '../../features/team/teamUtils'
import { formatCurrency } from '../../utils/formatCurrency'
import { formatDate } from '../../utils/formatDate'

const STATUS = { IN_STOCK: ['In stock', 'brand'], WITH_CUSTOMER: ['With customer', 'green'], LOST: ['Lost', 'red'] }

/** Printable sheet of QR stickers (the browser's print dialog does the rest). */
function Stickers({ codes, onClose }) {
  return (
    <Modal open onClose={onClose} title={`Stickers · ${codes.length}`} description="Print on sticker paper and put one on each bag.">
      <div className="print-area grid max-h-[60dvh] grid-cols-3 gap-3 overflow-y-auto">
        {codes.map((c) => (
          <div key={c} className="flex flex-col items-center rounded-xl border border-line p-2 break-inside-avoid">
            <QRCodeSVG value={c} size={88} marginSize={0} />
            <p className="mt-1 font-mono text-xs font-bold">{c}</p>
          </div>
        ))}
      </div>
      <Button className="mt-4 w-full" onClick={() => window.print()}><Printer className="size-4" aria-hidden /> Print</Button>
    </Modal>
  )
}

/** Every bag: who has it, add new ones, mark lost, print stickers. */
export default function AdminBagsPage() {
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const { data, loading, error, reload } = useApi(() => api.adminBags({ status, q }), [status, q])
  const toast = useToast()
  const [range, setRange] = useState({ from: '', to: '' })
  const [stickers, setStickers] = useState(null)

  async function add(e) {
    e.preventDefault()
    try {
      const res = await api.adminAddBags(Number(range.from), Number(range.to))
      toast(`${res.data.added} bags added${res.data.skipped ? ` (${res.data.skipped} already existed)` : ''}`)
      if (res.data.codes.length) setStickers(res.data.codes)
      reload({ silent: true })
    } catch (err) {
      toast(err.message, 'error')
    }
  }
  async function lost(code) {
    if (!window.confirm(`Mark ${code} as lost?`)) return
    try {
      await api.adminLostBag(code)
      toast(`${code} marked lost`)
      reload({ silent: true })
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  return (
    <>
      <AdminHeader title="Bags" subtitle={data ? `One bag per customer. Lost bag fee ${formatCurrency(data.lostFeePaise)}.` : undefined} />
      {data && (
        <div className="mb-4 grid grid-cols-3 gap-3">
          <StatTile value={data.counts.IN_STOCK ?? 0} label="In stock" />
          <StatTile value={data.counts.WITH_CUSTOMER ?? 0} label="With customers" />
          <StatTile value={data.counts.LOST ?? 0} label="Lost" />
        </div>
      )}
      <form onSubmit={add} className={`${panel} mb-4 grid items-end gap-2 sm:grid-cols-[1fr_1fr_auto]`}>
        <Input label="New bags from number" type="number" min="1" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} placeholder="201" />
        <Input label="to number" type="number" min="1" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} placeholder="260" />
        <Button type="submit" disabled={!range.from || !range.to}>Add & print stickers</Button>
      </form>
      <div className="mb-3 grid grid-cols-2 gap-2 sm:max-w-md">
        <Select label="Status" value={status} onChange={setStatus} options={[['', 'All'], ['IN_STOCK', 'In stock'], ['WITH_CUSTOMER', 'With customer'], ['LOST', 'Lost']]} />
        <label className="flex flex-col gap-1 text-xs font-semibold text-navy-500">Search<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="WL-B-01" className="h-10 rounded-xl border border-line bg-white px-3 text-sm text-navy-900" /></label>
      </div>
      {error ? <ErrorMessage error={error} onRetry={reload} /> : loading && !data ? <Skeleton className="h-48 rounded-2xl" /> : (
        <>
          <Table head={['Bag', 'Status', 'Customer', 'Since', '']}>
            {data.bags.map((b) => (
              <tr key={b.code}>
                <Td className="font-mono font-bold">{b.code}</Td>
                <Td><Badge tone={STATUS[b.status][1]}>{STATUS[b.status][0]}</Badge></Td>
                <Td>{b.owner ?? '–'}</Td>
                <Td className="text-navy-500">{b.issuedAt ? formatDate(b.issuedAt) : '–'}</Td>
                <Td className="space-x-3 whitespace-nowrap">
                  <button onClick={() => setStickers([b.code])} className="font-semibold text-brand-700 hover:underline">Sticker</button>
                  {b.status !== 'LOST' && <button onClick={() => lost(b.code)} className="font-semibold text-red-600 hover:underline">Lost</button>}
                </Td>
              </tr>
            ))}
            {!data.bags.length && <tr><Td colSpan={5} className="py-8 text-center text-navy-500">No bags match.</Td></tr>}
          </Table>
          {data.bags.length > 1 && <Button variant="secondary" size="sm" className="mt-3" onClick={() => setStickers(data.bags.filter((b) => b.status === 'IN_STOCK').map((b) => b.code))}><Printer className="size-4" aria-hidden /> Print stickers for bags in stock</Button>}
        </>
      )}
      {stickers && <Stickers codes={stickers} onClose={() => setStickers(null)} />}
    </>
  )
}
