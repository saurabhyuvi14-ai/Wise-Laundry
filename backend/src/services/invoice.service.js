import { readFileSync } from 'node:fs'
import PDFDocument from 'pdfkit'
import { config } from '../config/env.js'

// Subset DejaVu fonts (they include the ₹ glyph, which pdfkit's built-in fonts lack).
// `new URL(..., import.meta.url)` is a traced path, so these files ship with the serverless build.
const FONT_REGULAR = readFileSync(new URL('../assets/fonts/Invoice-Regular.ttf', import.meta.url))
const FONT_BOLD = readFileSync(new URL('../assets/fonts/Invoice-Bold.ttf', import.meta.url))

const BRAND = '#0f766e'
const MUTED = '#64748b'
const LINE = '#e2e8f0'

const rupees = (paise) => `₹${((paise || 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const onDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '')

const PAYMENT_LABEL = { PAID: 'Paid', PENDING: 'Payment pending confirmation', UNPAID: 'Unpaid' }

/** One-page PDF invoice for an order (the toJSON shape, with a finalized bill). Resolves to a Buffer. */
export function buildInvoicePdf(order) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 })
    const chunks = []
    doc.on('data', (c) => chunks.push(c))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
    doc.registerFont('reg', FONT_REGULAR)
    doc.registerFont('bold', FONT_BOLD)

    const left = doc.page.margins.left
    const right = doc.page.width - doc.page.margins.right
    const width = right - left

    // Header: brand on the left, invoice meta on the right.
    doc.font('bold').fontSize(22).fillColor(BRAND).text('Wise Laundry', left, 50)
    doc.font('reg').fontSize(9).fillColor(MUTED).text('Doorstep laundry service', left, 77)
    doc.font('bold').fontSize(16).fillColor('#0f172a').text('INVOICE', left, 50, { align: 'right', width })
    doc.font('reg').fontSize(10).fillColor(MUTED)
      .text(`Order ${order.reference}`, left, 74, { align: 'right', width })
      .text(onDate(order.bill?.finalizedAt || order.createdAt), { align: 'right', width })

    doc.moveTo(left, 104).lineTo(right, 104).strokeColor(LINE).stroke()

    // Bill to + payment status.
    const a = order.addressSnapshot || {}
    const addressLines = [a.recipientName, a.phone, a.addressLine1, a.addressLine2, [a.city, a.postalCode].filter(Boolean).join(' ')].filter(Boolean)
    doc.font('bold').fontSize(10).fillColor('#0f172a').text('Billed to', left, 120)
    doc.font('reg').fontSize(10).fillColor('#334155')
    addressLines.forEach((l, i) => doc.text(l, left, 136 + i * 14, { width: width / 2 }))

    const pay = order.payment || {}
    const payText = pay.status === 'PAID'
      ? `Paid${pay.method ? ` by ${pay.method === 'CASH' ? 'cash' : 'UPI'}` : ''}${pay.confirmedAt ? ` on ${onDate(pay.confirmedAt)}` : ''}`
      : PAYMENT_LABEL[pay.status] || 'Unpaid'
    doc.font('bold').fontSize(10).fillColor('#0f172a').text('Payment', left, 120, { align: 'right', width })
    doc.font('reg').fontSize(10).fillColor(pay.status === 'PAID' ? BRAND : '#b45309').text(payText, left, 136, { align: 'right', width })

    // Items table.
    let y = 136 + Math.max(addressLines.length * 14, 28) + 24
    doc.font('bold').fontSize(9).fillColor(MUTED)
    doc.text('ITEM', left, y)
    doc.text('AMOUNT', left, y, { align: 'right', width })
    y += 16
    doc.moveTo(left, y).lineTo(right, y).strokeColor(LINE).stroke()
    y += 10

    const lines = order.bill?.lines?.length ? order.bill.lines : [{ label: order.items?.[0]?.serviceName || 'Laundry', detail: '', amountPaise: order.bill?.totalPaise || 0 }]
    for (const ln of lines) {
      doc.font('reg').fontSize(11).fillColor('#0f172a').text(ln.label, left, y, { width: width - 120 })
      doc.font('reg').fontSize(11).fillColor('#0f172a').text(rupees(ln.amountPaise), left, y, { align: 'right', width })
      y += 15
      if (ln.detail) { doc.font('reg').fontSize(9).fillColor(MUTED).text(ln.detail, left, y, { width: width - 120 }); y += 14 }
      y += 4
    }

    y += 6
    doc.moveTo(left, y).lineTo(right, y).strokeColor(LINE).stroke()
    y += 12
    if (order.bill?.subtotalPaise != null && order.bill.subtotalPaise !== order.bill.totalPaise) {
      doc.font('reg').fontSize(10).fillColor(MUTED).text('Subtotal', left, y).text(rupees(order.bill.subtotalPaise), left, y, { align: 'right', width })
      y += 18
    }
    doc.font('bold').fontSize(13).fillColor('#0f172a').text('Total', left, y).text(rupees(order.bill?.totalPaise), left, y, { align: 'right', width })

    // Footer.
    const footerY = doc.page.height - 90
    doc.moveTo(left, footerY).lineTo(right, footerY).strokeColor(LINE).stroke()
    doc.font('reg').fontSize(9).fillColor(MUTED).text('Thank you for choosing Wise Laundry.', left, footerY + 12)
    if (config?.UPI_ID) doc.text(`Payments to UPI: ${config.UPI_ID}`, left, footerY + 26)

    doc.end()
  })
}
