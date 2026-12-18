
import React, { useEffect, useMemo, useState } from "react"
import { jsPDF } from "jspdf"
import JsBarcode from "jsbarcode"
import QRCode from "qrcode"
import {
  LayoutDashboard, FileText, Users, Package, ChartNoAxesCombined,
  Settings, Plus, Search, Download, Eye, Trash2, CheckCircle2,
  Clock3, AlertCircle, X, Menu, Printer, FilePlus2, Save,
  Building2, UserRound, CreditCard, Receipt, RefreshCw
} from "lucide-react"
import "./App.css"

const STORAGE_KEY = "invoice-generator-data-v2"

const today = () => {
  const date = new Date()
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}
const dateAfter = (days) => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}
const money = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value) || 0)

const emptyItem = () => ({
  id: crypto.randomUUID(),
  name: "",
  description: "",
  sku: "",
  hsnSac: "",
  quantity: 1,
  unit: "pcs",
  price: 0,
  discount: 0,
  gst: 18,
})

const blankInvoice = () => ({
  invoiceNumber: `INV-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`,
  invoiceDate: today(),
  supplyDate: today(),
  dueDate: dateAfter(14),
  invoiceType: "GST Tax Invoice",
  reverseCharge: "No",
  poNumber: "",
  sellerStateCode: "",
  buyerStateCode: "",
  orderNumber: "",
  sellerName: "",
  sellerEmail: "",
  sellerPhone: "",
  sellerAddress: "",
  sellerGstin: "",
  sellerState: "",
  buyerName: "",
  buyerCompany: "",
  buyerEmail: "",
  buyerPhone: "",
  buyerAddress: "",
  shippingAddress: "",
  buyerGstin: "",
  buyerState: "",
  placeOfSupply: "",
  items: [emptyItem()],
  shipping: 0,
  additionalCharges: 0,
  paidAmount: 0,
  paymentMethod: "Bank Transfer",
  transactionId: "",
  bankName: "",
  accountName: "",
  accountNumber: "",
  ifsc: "",
  upiId: "",
  paymentTerms: "Payment due within 14 days.",
  deliveryMethod: "",
  deliveryDate: "",
  notes: "",
  terms: "Goods once sold will not be returned unless agreed otherwise.",
  signature: "",
  watermarkEnabled: false,
  watermarkText: "DRAFT",
  taxType: "auto",
  status: "Pending",
})

const initialInvoices = [
  {
    ...blankInvoice(),
    invoiceNumber: "INV-2026-001",
    sellerName: "Your Company",
    sellerEmail: "hello@company.com",
    sellerPhone: "+91 98765 43210",
    sellerAddress: "New Delhi, India",
    buyerName: "Rahul Sharma",
    buyerCompany: "RS Enterprises",
    buyerEmail: "rahul@example.com",
    buyerPhone: "+91 98765 12345",
    buyerAddress: "Delhi, India",
    items: [
      { ...emptyItem(), name: "Website Design", description: "Business website design", quantity: 1, price: 8000, gst: 18 },
      { ...emptyItem(), name: "Hosting Setup", description: "Hosting configuration", quantity: 1, price: 2000, gst: 18 },
    ],
    paidAmount: 5000,
    paymentMethod: "UPI",
    transactionId: "UPI123456",
    status: "Partial",
  },
  {
    ...blankInvoice(),
    invoiceNumber: "INV-2026-002",
    sellerName: "Your Company",
    buyerName: "Priya Verma",
    buyerEmail: "priya@example.com",
    buyerAddress: "Gurugram, Haryana",
    items: [
      { ...emptyItem(), name: "Graphic Design Package", quantity: 2, price: 2500, gst: 18 },
    ],
    paidAmount: 0,
    status: "Pending",
  },
]

function calculateInvoice(invoice) {
  const items = Array.isArray(invoice.items) ? invoice.items : []
  const isInterState = (() => {
    const sellerCode = String(invoice.sellerStateCode || "").trim()
    const buyerCode = String(invoice.buyerStateCode || "").trim()
    if (sellerCode && buyerCode) return sellerCode !== buyerCode
    const sellerState = String(invoice.sellerState || "").trim().toLowerCase()
    const buyerState = String(invoice.placeOfSupply || invoice.buyerState || "").trim().toLowerCase()
    return Boolean(sellerState && buyerState && sellerState !== buyerState)
  })()

  let subtotal = 0
  let discount = 0
  let tax = 0
  let cgst = 0
  let sgst = 0
  let igst = 0
  let cess = 0

  items.forEach((item) => {
    const qty = Math.max(0, Number(item.quantity) || 0)
    const price = Math.max(0, Number(item.price) || 0)
    const line = qty * price
    const lineDiscount = line * Math.min(100, Math.max(0, Number(item.discount) || 0)) / 100
    const taxableLine = Math.max(0, line - lineDiscount)
    const rate = Math.max(0, Number(item.gst) || 0)
    const cessRate = Math.max(0, Number(item.cess) || 0)
    const lineTax = taxableLine * rate / 100
    const lineCess = taxableLine * cessRate / 100

    subtotal += line
    discount += lineDiscount
    tax += lineTax
    cess += lineCess

    if (isInterState) {
      igst += lineTax
    } else {
      cgst += lineTax / 2
      sgst += lineTax / 2
    }
  })

  const taxable = Math.max(0, subtotal - discount)
  const shipping = Math.max(0, Number(invoice.shipping) || 0)
  const additional = Math.max(0, Number(invoice.additionalCharges) || 0)
  const total = taxable + tax + cess + shipping + additional
  const paid = Math.min(total, Math.max(0, Number(invoice.paidAmount) || 0))
  const balance = Math.max(0, total - paid)

  return {
    subtotal, discount, taxable, tax, cgst, sgst, igst, cess,
    shipping, additional, total, paid, balance, isInterState,
  }
}

function getStatus(invoice) {
  const { total, paid, balance } = calculateInvoice(invoice)
  if (total > 0 && balance <= 0) return "Paid"
  if (paid > 0) return "Partial"
  if (invoice.dueDate && invoice.dueDate < today()) return "Overdue"
  return "Pending"
}

function formatDate(date) {
  if (!date) return "—"
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
  })
}


async function createPdf(invoice) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })
  const totals = calculateInvoice(invoice)
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 13
  const right = pageWidth - margin
  const width = right - margin
  let y = 17

  const currency = (value) =>
    `INR ${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

  const txt = (value, x, yy, size = 8, style = "normal", color = [45, 45, 60], align = "left") => {
    doc.setFont("helvetica", style)
    doc.setFontSize(size)
    doc.setTextColor(...color)
    doc.text(String(value ?? ""), x, yy, { align })
  }

  const rule = () => {
    doc.setDrawColor(225, 225, 232)
    doc.line(margin, y, right, y)
  }

  const wrap = (value, x, yy, maxWidth, size = 8, leading = 4) => {
    doc.setFont("helvetica", "normal")
    doc.setFontSize(size)
    const lines = doc.splitTextToSize(String(value || "—"), maxWidth)
    doc.text(lines, x, yy)
    return Math.max(1, lines.length) * leading
  }

  const ensure = (space = 12) => {
    if (y + space > pageHeight - 20) {
      doc.addPage()
      y = 18
    }
  }

  const heading = (label) => {
    ensure(12)
    txt(label.toUpperCase(), margin, y, 8.5, "bold", [92, 61, 141])
    y += 6
  }

  const keyValue = (label, value, opts = {}) => {
    ensure(7)
    txt(label, opts.x ?? margin, y, 7.5, "normal", [110, 110, 120])
    txt(value || "—", opts.valueX ?? 75, y, 7.5, "bold", [45, 45, 60])
    y += 5.2
  }

  // Header
  txt(invoice.sellerName || "Your Company", margin, y, 16, "bold", [92, 61, 141])
  txt(invoice.invoiceType || "GST Tax Invoice", right, y, 12, "bold", [92, 61, 141], "right")
  y += 6
  y += wrap(invoice.sellerAddress, margin, y, 105, 7.5, 3.8)
  const sellerContact = [invoice.sellerEmail, invoice.sellerPhone].filter(Boolean).join(" | ")
  if (sellerContact) y += wrap(sellerContact, margin, y, 115, 7.5, 3.8)
  if (invoice.sellerGstin) {
    txt(`GSTIN: ${invoice.sellerGstin}`, margin, y, 7.5, "bold")
    y += 5
  }
  txt(`Invoice No: ${invoice.invoiceNumber}`, right, 27, 8, "bold", [45, 45, 60], "right")
  y += 2
  rule()
  y += 7

  // Parties
  heading("Seller / Bill From")
  const sellerY = y
  let sellerEnd = sellerY
  sellerEnd += wrap(invoice.sellerName, margin, sellerEnd, 78, 8.5)
  if (invoice.sellerAddress) sellerEnd += wrap(invoice.sellerAddress, margin, sellerEnd, 78, 7.5)
  if (invoice.sellerEmail) sellerEnd += wrap(invoice.sellerEmail, margin, sellerEnd, 78, 7.5)
  if (invoice.sellerPhone) sellerEnd += wrap(invoice.sellerPhone, margin, sellerEnd, 78, 7.5)
  if (invoice.sellerGstin) sellerEnd += wrap(`GSTIN: ${invoice.sellerGstin}`, margin, sellerEnd, 78, 7.5)

  let buyerY = sellerY
  txt("BILL TO", 108, buyerY, 8.5, "bold", [92, 61, 141])
  buyerY += 6
  buyerY += wrap(invoice.buyerName, 108, buyerY, 88, 8.5)
  for (const value of [invoice.buyerCompany, invoice.buyerAddress, invoice.shippingAddress ? `Ship to: ${invoice.shippingAddress}` : "", invoice.buyerEmail, invoice.buyerPhone, invoice.buyerGstin ? `GSTIN: ${invoice.buyerGstin}` : ""]) {
    if (value) buyerY += wrap(value, 108, buyerY, 88, 7.5)
  }
  y = Math.max(sellerEnd, buyerY) + 5

  heading("Invoice & Supply Information")
  const info = [
    ["Invoice Number", invoice.invoiceNumber],
    ["Invoice Date", formatDate(invoice.invoiceDate)],
    ["Supply Date", formatDate(invoice.supplyDate)],
    ["Due Date", formatDate(invoice.dueDate)],
    ["PO / Order Reference", invoice.poNumber || invoice.orderNumber || "—"],
    ["Place of Supply", invoice.placeOfSupply || invoice.buyerState || invoice.buyerAddress || "Not specified"],
    ["Reverse Charge", invoice.reverseCharge || "No"],
  ]
  info.forEach(([label, value]) => keyValue(label, String(value || "—")))
  y += 2
  rule()
  y += 7

  // Product table
  heading("Product / Service Details")
  const columns = { desc: 15, hsn: 91, qty: 116, rate: 137, gst: 157, amount: right - 1 }
  const tableHeader = () => {
    ensure(12)
    doc.setFillColor(244, 240, 250)
    doc.roundedRect(margin, y - 4, width, 9, 1, 1, "F")
    txt("DESCRIPTION", columns.desc, y + 1, 6.7, "bold")
    txt("HSN/SAC", columns.hsn, y + 1, 6.7, "bold")
    txt("QTY", columns.qty, y + 1, 6.7, "bold", [70, 70, 85], "right")
    txt("RATE", columns.rate, y + 1, 6.7, "bold", [70, 70, 85], "right")
    txt("GST", columns.gst, y + 1, 6.7, "bold", [70, 70, 85], "right")
    txt("AMOUNT", columns.amount, y + 1, 6.7, "bold", [70, 70, 85], "right")
    y += 9
  }
  tableHeader()

  ;(invoice.items || []).forEach((item) => {
    const qty = Number(item.quantity) || 0
    const rate = Number(item.price) || 0
    const discount = Number(item.discount) || 0
    const gst = Number(item.gst) || 0
    const base = qty * rate
    const taxable = base - base * discount / 100
    const amount = taxable + taxable * gst / 100 + taxable * (Number(item.cess) || 0) / 100
    const desc = [item.name || "Unnamed item", item.description, item.sku ? `SKU: ${item.sku}` : ""].filter(Boolean).join("\n")
    doc.setFont("helvetica", "normal")
    doc.setFontSize(7)
    const lines = doc.splitTextToSize(desc, 70)
    const rowHeight = Math.max(9, lines.length * 3.5 + 3)
    if (y + rowHeight > pageHeight - 24) {
      doc.addPage()
      y = 18
      tableHeader()
    }
    doc.setFont("helvetica", "normal")
    doc.setFontSize(7)
    doc.setTextColor(45, 45, 60)
    doc.text(lines, columns.desc, y)
    txt(item.hsnSac || "—", columns.hsn, y, 6.7)
    txt(`${qty} ${item.unit || ""}`, columns.qty, y, 6.7, "normal", [45, 45, 60], "right")
    txt(currency(rate), columns.rate, y, 6.7, "normal", [45, 45, 60], "right")
    txt(`${gst}%`, columns.gst, y, 6.7, "normal", [45, 45, 60], "right")
    txt(currency(amount), columns.amount, y, 6.7, "bold", [45, 45, 60], "right")
    y += rowHeight
    doc.setDrawColor(235, 233, 240)
    doc.line(margin, y - 1, right, y - 1)
  })

  y += 4
  heading("Tax & Amount Summary")
  keyValue("Subtotal", currency(totals.subtotal))
  keyValue("Discount", `- ${currency(totals.discount)}`)
  keyValue("Taxable Value", currency(totals.taxable))
  if (totals.isInterState) {
    keyValue("IGST", currency(totals.igst))
  } else {
    keyValue("CGST", currency(totals.cgst))
    keyValue("SGST", currency(totals.sgst))
  }
  if (totals.cess) keyValue("Cess", currency(totals.cess))
  keyValue("Shipping", currency(totals.shipping))
  keyValue("Other Charges", currency(totals.additional))
  ensure(15)
  doc.setFillColor(244, 240, 250)
  doc.roundedRect(105, y - 4, width - 92, 11, 1, 1, "F")
  txt("GRAND TOTAL", 109, y + 3, 9, "bold", [92, 61, 141])
  txt(currency(totals.total), right - 2, y + 3, 9, "bold", [92, 61, 141], "right")
  y += 14
  keyValue("Amount Paid", currency(totals.paid))
  keyValue("Balance Due", currency(totals.balance))

  heading("Payment Details")
  keyValue("Payment Method", invoice.paymentMethod || "—")
  keyValue("Transaction ID / UTR", invoice.transactionId || "—")
  if (invoice.upiId) keyValue("UPI ID", invoice.upiId)
  if (invoice.bankName) keyValue("Bank", invoice.bankName)
  if (invoice.accountName) keyValue("Account Name", invoice.accountName)
  if (invoice.accountNumber) keyValue("Account Number", invoice.accountNumber)
  if (invoice.ifsc) keyValue("IFSC", invoice.ifsc)

  const paragraph = (title, value) => {
    if (!value) return
    const lines = doc.splitTextToSize(String(value), width)
    ensure(8 + lines.length * 3.8)
    heading(title)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(7.5)
    doc.setTextColor(75, 75, 90)
    doc.text(lines, margin, y)
    y += lines.length * 3.8 + 4
  }
  paragraph("Payment Terms", invoice.paymentTerms)
  paragraph("Notes", invoice.notes)
  paragraph("Terms & Conditions", invoice.terms)

  if (invoice.signature) {
    ensure(15)
    y += 3
    txt("Authorized Signatory", margin, y, 7.5, "bold")
    y += 6
    txt(invoice.signature, margin, y, 8.5, "bold")
    y += 4
  }

  // Compact barcode + QR block: keep it on the invoice page whenever space allows.
  ensure(23)
  try {
    const canvas = document.createElement("canvas")
    JsBarcode(canvas, String(invoice.invoiceNumber || "INVOICE"), {
      format: "CODE128", displayValue: false, height: 42, width: 1.5, margin: 2,
    })
    doc.addImage(canvas.toDataURL("image/png"), "PNG", margin, y, 55, 10)
    txt(String(invoice.invoiceNumber || ""), margin, y + 13, 6.5, "bold")
  } catch (error) {
    console.warn("Barcode could not be generated:", error)
  }
  try {
    const qrData = await QRCode.toDataURL(JSON.stringify({
      invoice: invoice.invoiceNumber,
      sellerGstin: invoice.sellerGstin || "",
      buyerGstin: invoice.buyerGstin || "",
      total: Number(totals.total.toFixed(2)),
      currency: "INR",
    }), { width: 180, margin: 1 })
    doc.addImage(qrData, "PNG", right - 18, y - 1, 17, 17)
    txt("Invoice QR", right - 9.5, y + 18, 6, "normal", [90, 90, 100], "center")
  } catch (error) {
    console.warn("QR code could not be generated:", error)
  }

  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page)
    if (invoice.watermarkEnabled && String(invoice.watermarkText || "").trim()) {
      doc.setFont("helvetica", "bold")
      doc.setFontSize(34)
      doc.setTextColor(238, 235, 242)
      doc.text(String(invoice.watermarkText).trim().toUpperCase(), pageWidth / 2, pageHeight / 2, {
        align: "center", angle: 35,
      })
    }
    doc.setDrawColor(225, 225, 232)
    doc.line(margin, pageHeight - 14, right, pageHeight - 14)
    txt(`Invoice ${invoice.invoiceNumber} | Page ${page} of ${pages}`, pageWidth / 2, pageHeight - 8, 7, "normal", [130, 130, 140], "center")
  }
  return doc
}

function StatusBadge({ status }) {
  const Icon = status === "Paid" ? CheckCircle2 : status === "Overdue" ? AlertCircle : Clock3
  return <span className={`status-badge ${status.toLowerCase()}`}><Icon size={13} />{status}</span>
}

function Field({ label, value, onChange, type = "text", placeholder = "", required = false, ...props }) {
  return (
    <label className="field">
      <span>{label}{required && <b className="required">*</b>}</span>
      <input type={type} value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} required={required} {...props} />
    </label>
  )
}

function TextField({ label, value, onChange, placeholder = "", rows = 3 }) {
  return (
    <label className="field">
      <span>{label}</span>
      <textarea value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={rows} />
    </label>
  )
}

function InvoiceEditor({ invoice, onClose, onSave }) {
  const [form, setForm] = useState(() => structuredClone(invoice || blankInvoice()))
  const [preview, setPreview] = useState(false)
  const [pdfUrl, setPdfUrl] = useState("")
  const [pdfError, setPdfError] = useState("")
  const previewFrame = React.useRef(null)
  const totals = useMemo(() => calculateInvoice(form), [form])

  useEffect(() => {
    if (!preview) return
    let active = true
    setPdfUrl("")
    setPdfError("")
    createPdf(form)
      .then((doc) => {
        if (active) setPdfUrl(doc.output("datauristring"))
      })
      .catch((error) => {
        console.error("PDF preview failed:", error)
        if (active) setPdfError("PDF preview could not be generated. Check the invoice details and try again.")
      })
    return () => { active = false }
  }, [form, preview])

  const update = (key, value) => setForm((prev) => ({ ...prev, [key]: value }))
  const updateItem = (id, key, value) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((item) => item.id === id ? { ...item, [key]: value } : item),
    }))
  }
  const addItem = () => update("items", [...form.items, emptyItem()])
  const removeItem = (id) => {
    if (form.items.length === 1) return
    update("items", form.items.filter((item) => item.id !== id))
  }
  const download = async () => {
    try {
      const doc = await createPdf(form)
      doc.save(`${String(form.invoiceNumber || "invoice").replace(/[\\/:*?"<>|]/g, "-")}.pdf`)
    } catch (error) {
      console.error("PDF download failed:", error)
      alert("PDF could not be generated. Please check the invoice details and try again.")
    }
  }

  const printPreview = () => {
    const frame = previewFrame.current
    if (!frame?.contentWindow) {
      alert("PDF preview is still loading. Please try again in a moment.")
      return
    }
    frame.contentWindow.focus()
    frame.contentWindow.print()
  }
  const save = (event) => {
    event.preventDefault()
    if (!form.sellerName.trim() || !form.buyerName.trim() || !form.items.some((item) => item.name.trim())) {
      alert("Company name, customer name and at least one product are required.")
      return
    }
    onSave({ ...form, status: getStatus(form) })
  }

  return (
    <div className="editor-overlay">
      <div className="editor-shell">
        <header className="editor-topbar">
          <div className="editor-heading">
            <button className="icon-btn" onClick={onClose}><X size={20} /></button>
            <div><h2>{invoice ? "Edit Invoice" : "Create Invoice"}</h2><p>{form.invoiceNumber}</p></div>
          </div>
          <div className="editor-actions">
            <button className="btn btn-light" type="button" onClick={() => setPreview(true)}><Eye size={16} /> Preview PDF</button>
            <button className="btn btn-primary" type="button" onClick={save}><Save size={16} /> Save Invoice</button>
          </div>
        </header>

        <form className="editor-content" onSubmit={save}>
          <section className="editor-section">
            <div className="section-title"><span className="section-icon"><Receipt size={18} /></span><div><h3>Invoice Information</h3><p>Invoice identity and transaction dates</p></div></div>
            <div className="form-grid four">
              <Field label="Invoice Number" value={form.invoiceNumber} onChange={(v) => update("invoiceNumber", v)} required />
              <Field label="Invoice Date" type="date" value={form.invoiceDate} onChange={(v) => update("invoiceDate", v)} />
              <Field label="Supply Date" type="date" value={form.supplyDate} onChange={(v) => update("supplyDate", v)} />
              <Field label="Due Date" type="date" value={form.dueDate} onChange={(v) => update("dueDate", v)} />
              <Field label="Order / Reference ID" value={form.orderNumber} onChange={(v) => update("orderNumber", v)} placeholder="ORD-001" />
              <label className="field"><span>Invoice Type</span><select value={form.invoiceType} onChange={(e) => update("invoiceType", e.target.value)}><option>GST Tax Invoice</option><option>Bill of Supply</option><option>Export Invoice</option><option>Commercial Invoice</option></select></label>
              <Field label="Purchase Order Number" value={form.poNumber} onChange={(v) => update("poNumber", v)} />
              <label className="field"><span>Reverse Charge</span><select value={form.reverseCharge} onChange={(e) => update("reverseCharge", e.target.value)}><option>No</option><option>Yes</option></select></label>
            </div>
          </section>

          <div className="form-grid two">
            <section className="editor-section">
              <div className="section-title"><span className="section-icon"><Building2 size={18} /></span><div><h3>Seller / Company Details</h3><p>Who is issuing this invoice?</p></div></div>
              <div className="form-stack">
                <Field label="Company / Business Name" value={form.sellerName} onChange={(v) => update("sellerName", v)} required />
                <Field label="Business Email" type="email" value={form.sellerEmail} onChange={(v) => update("sellerEmail", v)} />
                <Field label="Phone Number" value={form.sellerPhone} onChange={(v) => update("sellerPhone", v)} />
                <TextField label="Business Address" value={form.sellerAddress} onChange={(v) => update("sellerAddress", v)} />
                <Field label="GSTIN (Optional)" value={form.sellerGstin} onChange={(v) => update("sellerGstin", v)} placeholder="15-character GSTIN" />
                <Field label="State" value={form.sellerState} onChange={(v) => update("sellerState", v)} />
                <Field label="State Code" value={form.sellerStateCode} onChange={(v) => update("sellerStateCode", v)} placeholder="e.g. 07" />
              </div>
            </section>

            <section className="editor-section">
              <div className="section-title"><span className="section-icon"><UserRound size={18} /></span><div><h3>Buyer / Customer Details</h3><p>Who is receiving this invoice?</p></div></div>
              <div className="form-stack">
                <Field label="Customer Name" value={form.buyerName} onChange={(v) => update("buyerName", v)} required />
                <Field label="Company Name (Optional)" value={form.buyerCompany} onChange={(v) => update("buyerCompany", v)} />
                <Field label="Customer Email" type="email" value={form.buyerEmail} onChange={(v) => update("buyerEmail", v)} />
                <Field label="Phone Number" value={form.buyerPhone} onChange={(v) => update("buyerPhone", v)} />
                <TextField label="Billing Address" value={form.buyerAddress} onChange={(v) => update("buyerAddress", v)} />
                <TextField label="Shipping Address (Optional)" value={form.shippingAddress} onChange={(v) => update("shippingAddress", v)} rows={2} />
                <Field label="Customer GSTIN (Optional)" value={form.buyerGstin} onChange={(v) => update("buyerGstin", v)} />
                <Field label="Place of Supply / State" value={form.placeOfSupply} onChange={(v) => update("placeOfSupply", v)} />
                <Field label="Buyer State Code" value={form.buyerStateCode} onChange={(v) => update("buyerStateCode", v)} placeholder="e.g. 07" />
              </div>
            </section>
          </div>

          <section className="editor-section">
            <div className="section-title"><span className="section-icon"><Package size={18} /></span><div><h3>Products & Services</h3><p>Add every item included in this transaction</p></div></div>
            <div className="items-list">
              {form.items.map((item, index) => {
                const lineSubtotal = Number(item.quantity || 0) * Number(item.price || 0)
                const lineDiscount = lineSubtotal * Number(item.discount || 0) / 100
                const taxableLine = Math.max(0, lineSubtotal - lineDiscount)
                const lineTotal = taxableLine * (1 + (Number(item.gst || 0) + Number(item.cess || 0)) / 100)
                return (
                  <div className="product-editor-row" key={item.id}>
                    <div className="product-row-heading"><b>Item {index + 1}</b><button type="button" className="remove-btn" onClick={() => removeItem(item.id)} disabled={form.items.length === 1}><Trash2 size={15} /> Remove</button></div>
                    <div className="form-grid product-grid">
                      <Field label="Product / Service Name" value={item.name} onChange={(v) => updateItem(item.id, "name", v)} placeholder="e.g. Website Development" />
                      <Field label="SKU / Product ID" value={item.sku} onChange={(v) => updateItem(item.id, "sku", v)} placeholder="SKU-001" />
                      <Field label="HSN / SAC Code" value={item.hsnSac} onChange={(v) => updateItem(item.id, "hsnSac", v)} placeholder="HSN or SAC" />
                      <Field label="Quantity" type="number" min="0" value={item.quantity} onChange={(v) => updateItem(item.id, "quantity", v)} />
                      <label className="field"><span>Unit</span><select value={item.unit} onChange={(e) => updateItem(item.id, "unit", e.target.value)}><option>pcs</option><option>hours</option><option>days</option><option>kg</option><option>metre</option><option>box</option><option>service</option></select></label>
                      <Field label="Unit Price (₹)" type="number" min="0" value={item.price} onChange={(v) => updateItem(item.id, "price", v)} />
                      <Field label="Discount (%)" type="number" min="0" max="100" value={item.discount} onChange={(v) => updateItem(item.id, "discount", v)} />
                      <label className="field"><span>GST Rate</span><select value={item.gst} onChange={(e) => updateItem(item.id, "gst", Number(e.target.value))}><option value="0">0%</option><option value="5">5%</option><option value="12">12%</option><option value="18">18%</option><option value="28">28%</option></select></label>
                      <Field label="Cess (%)" type="number" min="0" value={item.cess || 0} onChange={(v) => updateItem(item.id, "cess", v)} />
                    </div>
                    <TextField label="Product Description" value={item.description} onChange={(v) => updateItem(item.id, "description", v)} placeholder="Describe the product or service..." rows={2} />
                    <div className="line-total">Line total <strong>{money(lineTotal)}</strong></div>
                  </div>
                )
              })}
            </div>
            <button type="button" className="btn btn-outline add-item-btn" onClick={addItem}><Plus size={16} /> Add Another Product</button>
          </section>

          <div className="form-grid two">
            <section className="editor-section">
              <div className="section-title"><span className="section-icon"><CreditCard size={18} /></span><div><h3>Payment & Delivery</h3><p>Record how the transaction is being settled</p></div></div>
              <div className="form-stack">
                <label className="field"><span>Payment Method</span><select value={form.paymentMethod} onChange={(e) => update("paymentMethod", e.target.value)}><option>Bank Transfer</option><option>UPI</option><option>Cash</option><option>Credit Card</option><option>Debit Card</option><option>Cheque</option><option>Other</option></select></label>
                <Field label="Transaction ID / UTR" value={form.transactionId} onChange={(v) => update("transactionId", v)} />
                <Field label="UPI ID" value={form.upiId} onChange={(v) => update("upiId", v)} placeholder="business@upi" />
                <Field label="Bank Name" value={form.bankName} onChange={(v) => update("bankName", v)} />
                <Field label="Account Name" value={form.accountName} onChange={(v) => update("accountName", v)} />
                <Field label="Account Number" value={form.accountNumber} onChange={(v) => update("accountNumber", v)} />
                <Field label="IFSC Code" value={form.ifsc} onChange={(v) => update("ifsc", v)} />
                <Field label="Amount Already Paid (₹)" type="number" min="0" value={form.paidAmount} onChange={(v) => update("paidAmount", v)} />
                <Field label="Delivery Method" value={form.deliveryMethod} onChange={(v) => update("deliveryMethod", v)} placeholder="Courier, email, in person..." />
                <Field label="Delivery Date" type="date" value={form.deliveryDate} onChange={(v) => update("deliveryDate", v)} />
                <Field label="Payment Terms" value={form.paymentTerms} onChange={(v) => update("paymentTerms", v)} />
              </div>
            </section>

            <section className="editor-section">
              <div className="section-title"><span className="section-icon"><ChartNoAxesCombined size={18} /></span><div><h3>Charges & Summary</h3><p>Additional invoice charges</p></div></div>
              <div className="form-stack">
                <Field label="Shipping Charges (₹)" type="number" min="0" value={form.shipping} onChange={(v) => update("shipping", v)} />
                <Field label="Additional Charges (₹)" type="number" min="0" value={form.additionalCharges} onChange={(v) => update("additionalCharges", v)} />
              </div>
              <div className="totals-card">
                <div><span>Subtotal</span><b>{money(totals.subtotal)}</b></div>
                <div><span>Discount</span><b className="discount-text">− {money(totals.discount)}</b></div>
                <div><span>Taxable Amount</span><b>{money(totals.taxable)}</b></div>
                {totals.isInterState
                  ? <div><span>IGST</span><b>{money(totals.igst)}</b></div>
                  : <><div><span>CGST</span><b>{money(totals.cgst)}</b></div><div><span>SGST</span><b>{money(totals.sgst)}</b></div></>}
                {totals.cess > 0 && <div><span>Cess</span><b>{money(totals.cess)}</b></div>}
                <div><span>Shipping + Other</span><b>{money(totals.shipping + totals.additional)}</b></div>
                <div className="grand-total"><span>Grand Total</span><strong>{money(totals.total)}</strong></div>
                <div><span>Amount Paid</span><b>{money(totals.paid)}</b></div>
                <div className="balance-row"><span>Balance Due</span><strong>{money(totals.balance)}</strong></div>
              </div>
              <p className="tax-note">Tax is calculated per product using the GST rate selected for that item. Confirm the correct tax treatment for your transaction.</p>
            </section>
          </div>

          <section className="editor-section">
            <div className="section-title"><span className="section-icon"><FileText size={18} /></span><div><h3>Notes & Authorization</h3><p>Additional information for both parties</p></div></div>
            <div className="form-grid two">
              <TextField label="Notes" value={form.notes} onChange={(v) => update("notes", v)} placeholder="Any extra details about this transaction..." />
              <TextField label="Terms & Conditions" value={form.terms} onChange={(v) => update("terms", v)} />
              <Field label="Authorized Person Name" value={form.signature} onChange={(v) => update("signature", v)} placeholder="Name of authorized person" />
              <label className="field watermark-toggle"><span>PDF Watermark</span><select value={form.watermarkEnabled ? "yes" : "no"} onChange={(e) => update("watermarkEnabled", e.target.value === "yes")}><option value="no">Disabled</option><option value="yes">Enabled</option></select></label>
              {form.watermarkEnabled && <Field label="Watermark Text" value={form.watermarkText} onChange={(v) => update("watermarkText", v)} placeholder="e.g. ORIGINAL / PAID / DRAFT" />}
            </div>
          </section>

          <div className="editor-footer">
            <button className="btn btn-light" type="button" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary" type="submit"><Save size={16} /> Save Invoice</button>
          </div>
        </form>
      </div>

      {preview && (
        <div className="preview-overlay">
          <div className="preview-shell">
            <header className="preview-header">
              <div><h3>PDF Preview</h3><p>{form.invoiceNumber}.pdf · Code128 barcode + QR included</p></div>
              <div className="editor-actions">
                <button type="button" className="btn btn-light" onClick={printPreview}><Printer size={16} /> Print</button>
                <button className="btn btn-primary" onClick={download}><Download size={16} /> Download PDF</button>
                <button className="icon-btn" onClick={() => setPreview(false)}><X size={20} /></button>
              </div>
            </header>
            {pdfUrl ? <iframe ref={previewFrame} className="pdf-frame" title="Invoice PDF Preview" src={pdfUrl} /> : <div className="preview-loading">{pdfError || "Preparing PDF preview..."}</div>}
          </div>
        </div>
      )}
    </div>
  )
}

export default function App() {
  const [invoices, setInvoices] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      return saved ? JSON.parse(saved) : initialInvoices
    } catch {
      return initialInvoices
    }
  })
  const [activePage, setActivePage] = useState("Dashboard")
  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState("All")
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingInvoice, setEditingInvoice] = useState(null)
  const [viewInvoice, setViewInvoice] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [toast, setToast] = useState("")

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(invoices))
    } catch (error) {
      console.error("Could not save invoices to browser storage:", error)
    }
  }, [invoices])

  const showToast = (message) => {
    setToast(message)
    window.setTimeout(() => setToast(""), 2800)
  }

  const allTotals = useMemo(() => invoices.reduce((acc, invoice) => {
    const totals = calculateInvoice(invoice)
    acc.revenue += totals.paid
    acc.outstanding += totals.balance
    acc.total += totals.total
    return acc
  }, { revenue: 0, outstanding: 0, total: 0 }), [invoices])

  const filteredInvoices = useMemo(() => invoices.filter((invoice) => {
    const status = getStatus(invoice)
    const matchesFilter = filter === "All" || status === filter
    const query = search.toLowerCase()
    const matchesSearch = [invoice.invoiceNumber, invoice.buyerName, invoice.buyerCompany, invoice.buyerEmail]
      .some((value) => String(value || "").toLowerCase().includes(query))
    return matchesFilter && matchesSearch
  }), [invoices, filter, search])

  const saveInvoice = (invoice) => {
    const exists = invoices.some((item) => item.invoiceNumber === invoice.invoiceNumber)
    if (editingInvoice) {
      setInvoices((prev) => prev.map((item) => item.invoiceNumber === editingInvoice.invoiceNumber ? invoice : item))
      showToast("Invoice updated successfully")
    } else if (exists) {
      showToast("Invoice number already exists. Change the invoice number.")
      return
    } else {
      setInvoices((prev) => [invoice, ...prev])
      showToast("Invoice created successfully")
    }
    setEditorOpen(false)
    setEditingInvoice(null)
  }

  const openNewInvoice = () => {
    setEditingInvoice(null)
    setEditorOpen(true)
  }

  const openEditInvoice = (invoice) => {
    setEditingInvoice(invoice)
    setEditorOpen(true)
    setViewInvoice(null)
  }

  const deleteInvoice = (invoiceNumber) => {
    if (!window.confirm("Are you sure you want to delete this invoice?")) return
    setInvoices((prev) => prev.filter((invoice) => invoice.invoiceNumber !== invoiceNumber))
    setViewInvoice(null)
    showToast("Invoice deleted")
  }

  const downloadInvoice = async (invoice) => {
    const doc = await createPdf(invoice)
    doc.save(`${invoice.invoiceNumber}.pdf`)
  }

  const markPaid = (invoice) => {
    const total = calculateInvoice(invoice).total
    setInvoices((prev) => prev.map((item) => item.invoiceNumber === invoice.invoiceNumber
      ? { ...item, paidAmount: total, status: "Paid" } : item))
    setViewInvoice(null)
    showToast("Invoice marked as paid")
  }

  const exportCsv = () => {
    const headers = ["Invoice Number", "Customer", "Email", "Invoice Date", "Due Date", "Subtotal", "Tax", "Total", "Paid", "Balance", "Status"]
    const rows = invoices.map((invoice) => {
      const t = calculateInvoice(invoice)
      return [invoice.invoiceNumber, invoice.buyerName, invoice.buyerEmail, invoice.invoiceDate, invoice.dueDate, t.subtotal, t.tax, t.total, t.paid, t.balance, getStatus(invoice)]
    })
    const csv = [headers, ...rows].map((row) => row.map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")).join("\n")
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }))
    const link = document.createElement("a")
    link.href = url
    link.download = "invoice-report.csv"
    link.click()
    URL.revokeObjectURL(url)
  }

  const navItems = [
    { name: "Dashboard", icon: LayoutDashboard },
    { name: "Invoices", icon: FileText },
    { name: "Customers", icon: Users },
    { name: "Products", icon: Package },
    { name: "Reports", icon: ChartNoAxesCombined },
    { name: "Settings", icon: Settings },
  ]

  const customers = [...new Map(invoices.filter((invoice) => invoice.buyerName).map((invoice) => [
    invoice.buyerEmail || invoice.buyerName,
    { name: invoice.buyerName, company: invoice.buyerCompany, email: invoice.buyerEmail, phone: invoice.buyerPhone, count: invoices.filter((i) => i.buyerEmail === invoice.buyerEmail).length },
  ])).values()]

  const products = [...new Map(invoices.flatMap((invoice) => invoice.items).filter((item) => item.name).map((item) => [item.name, item])).values()]

  const pageTitle = activePage === "Dashboard" ? "Dashboard" : activePage

  return (
    <div className="app-layout">
      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><Receipt size={22} /></div>
          <div><strong>Invoice<span>Flow</span></strong><small>BUSINESS MANAGEMENT</small></div>
          <button className="mobile-close icon-btn" onClick={() => setSidebarOpen(false)}><X size={18} /></button>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="sidebar-nav">
          {navItems.map(({ name, icon: Icon }) => (
            <button key={name} className={`nav-link ${activePage === name ? "active" : ""}`} onClick={() => { setActivePage(name); setSidebarOpen(false) }}>
              <Icon size={18} /><span>{name}</span>
              {name === "Invoices" && <small>{invoices.length}</small>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-icon">?</div><strong>Need some help?</strong><p>Manage your invoices with confidence.</p></div>
          <div className="profile-row"><div className="avatar">AD</div><div><strong>Admin User</strong><small>Workspace Owner</small></div><Settings size={17} /></div>
        </div>
      </aside>

      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu icon-btn" onClick={() => setSidebarOpen(true)}><Menu size={21} /></button>
            <div><p className="breadcrumb">Workspace / <strong>{pageTitle}</strong></p><h1>{pageTitle}</h1></div>
          </div>
          <div className="topbar-right">
            <span className="today-label">{formatDate(today())}</span>
            <button className="btn btn-primary" onClick={openNewInvoice}><Plus size={17} /> Create Invoice</button>
          </div>
        </header>

        <div className="page-content">
          {activePage === "Dashboard" && (
            <>
              <div className="welcome-row"><div><h2>Welcome back, Admin 👋</h2><p>Here's what's happening with your business today.</p></div><button className="btn btn-light" onClick={exportCsv}><Download size={16} /> Export Report</button></div>
              <div className="stats-grid">
                <div className="stat-card"><div className="stat-top"><span>Total Invoiced</span><div className="stat-icon purple"><Receipt size={19} /></div></div><strong>{money(allTotals.total)}</strong><small>Across {invoices.length} invoices</small></div>
                <div className="stat-card"><div className="stat-top"><span>Amount Received</span><div className="stat-icon green"><CheckCircle2 size={19} /></div></div><strong>{money(allTotals.revenue)}</strong><small>Payments collected</small></div>
                <div className="stat-card"><div className="stat-top"><span>Outstanding</span><div className="stat-icon orange"><Clock3 size={19} /></div></div><strong>{money(allTotals.outstanding)}</strong><small>Amount yet to be paid</small></div>
                <div className="stat-card"><div className="stat-top"><span>Total Invoices</span><div className="stat-icon blue"><FileText size={19} /></div></div><strong>{invoices.length}</strong><small>{invoices.filter((i) => getStatus(i) === "Paid").length} fully paid</small></div>
              </div>
              <InvoiceTable invoices={filteredInvoices} search={search} setSearch={setSearch} filter={filter} setFilter={setFilter} onView={setViewInvoice} onDownload={downloadInvoice} onDelete={deleteInvoice} />
            </>
          )}

          {activePage === "Invoices" && <InvoiceTable invoices={filteredInvoices} search={search} setSearch={setSearch} filter={filter} setFilter={setFilter} onView={setViewInvoice} onDownload={downloadInvoice} onDelete={deleteInvoice} />}
          {activePage === "Customers" && <section className="panel"><div className="panel-heading"><div><h2>Customers</h2><p>Customer records from your invoices</p></div><span className="count-pill">{customers.length} customers</span></div><div className="table-wrap"><table><thead><tr><th>Customer</th><th>Company</th><th>Email</th><th>Phone</th><th>Invoices</th></tr></thead><tbody>{customers.map((c) => <tr key={c.email || c.name}><td><strong>{c.name}</strong></td><td>{c.company || "—"}</td><td>{c.email || "—"}</td><td>{c.phone || "—"}</td><td>{c.count}</td></tr>)}{!customers.length && <EmptyRow text="No customer records yet." />}</tbody></table></div></section>}
          {activePage === "Products" && <section className="panel"><div className="panel-heading"><div><h2>Products & Services</h2><p>Items used in your invoices</p></div><span className="count-pill">{products.length} items</span></div><div className="table-wrap"><table><thead><tr><th>Product / Service</th><th>SKU</th><th>Unit</th><th>Price</th><th>GST</th></tr></thead><tbody>{products.map((p) => <tr key={p.name}><td><strong>{p.name}</strong><small className="table-sub">{p.description}</small></td><td>{p.sku || "—"}</td><td>{p.unit}</td><td>{money(p.price)}</td><td>{p.gst}%</td></tr>)}{!products.length && <EmptyRow text="Products will appear here after you create invoices." />}</tbody></table></div></section>}
          {activePage === "Reports" && <section className="panel"><div className="panel-heading"><div><h2>Business Reports</h2><p>Summary based on your saved invoices</p></div><button className="btn btn-light" onClick={exportCsv}><Download size={16} /> Export CSV</button></div><div className="report-grid"><div className="report-box"><span>Total Invoiced</span><strong>{money(allTotals.total)}</strong></div><div className="report-box"><span>Collected</span><strong>{money(allTotals.revenue)}</strong></div><div className="report-box"><span>Outstanding</span><strong>{money(allTotals.outstanding)}</strong></div></div><div className="report-status">{["Paid", "Partial", "Pending", "Overdue"].map((status) => <div key={status}><StatusBadge status={status} /><strong>{invoices.filter((i) => getStatus(i) === status).length}</strong></div>)}</div></section>}
          {activePage === "Settings" && <section className="panel settings-panel"><div className="panel-heading"><div><h2>Settings</h2><p>Workspace information</p></div></div><div className="settings-info"><div className="settings-icon"><Building2 size={22} /></div><div><strong>InvoiceFlow Workspace</strong><p>Your invoice data is currently saved in this browser using local storage.</p><small>Business profile details are entered while creating each invoice.</small></div></div><button className="btn btn-outline" onClick={() => { if (window.confirm("This will delete all saved invoices from this browser. Continue?")) { setInvoices([]); showToast("Invoice data cleared") } }}><RefreshCw size={16} /> Clear all invoice data</button><p className="tax-note">This is currently a frontend prototype. Data is not synced to an online database or shared between devices.</p></section>}
        </div>
      </main>

      {editorOpen && <InvoiceEditor invoice={editingInvoice} onClose={() => { setEditorOpen(false); setEditingInvoice(null) }} onSave={saveInvoice} />}

      {viewInvoice && (
        <div className="modal-overlay" onClick={() => setViewInvoice(null)}>
          <div className="detail-modal" onClick={(e) => e.stopPropagation()}>
            <header className="detail-header"><div><h2>Invoice Details</h2><p>{viewInvoice.invoiceNumber}</p></div><button className="icon-btn" onClick={() => setViewInvoice(null)}><X size={20} /></button></header>
            <div className="detail-content">
              <div className="detail-status"><StatusBadge status={getStatus(viewInvoice)} /><span>{formatDate(viewInvoice.invoiceDate)}</span></div>
              <div className="detail-parties"><div><small>FROM</small><strong>{viewInvoice.sellerName || "—"}</strong><p>{viewInvoice.sellerEmail}</p><p>{viewInvoice.sellerPhone}</p><p>{viewInvoice.sellerAddress}</p></div><div><small>BILL TO</small><strong>{viewInvoice.buyerName}</strong><p>{viewInvoice.buyerCompany}</p><p>{viewInvoice.buyerEmail}</p><p>{viewInvoice.buyerPhone}</p><p>{viewInvoice.buyerAddress}</p></div></div>
              <div className="table-wrap"><table><thead><tr><th>Product</th><th>Qty</th><th>Price</th><th>GST</th></tr></thead><tbody>{viewInvoice.items.map((item) => <tr key={item.id}><td><strong>{item.name}</strong><small className="table-sub">{item.description}</small></td><td>{item.quantity} {item.unit}</td><td>{money(item.price)}</td><td>{item.gst}%</td></tr>)}</tbody></table></div>
              <div className="detail-totals">{Object.entries({
                Subtotal: calculateInvoice(viewInvoice).subtotal,
                Discount: -calculateInvoice(viewInvoice).discount,
                "Taxable Value": calculateInvoice(viewInvoice).taxable,
                ...(calculateInvoice(viewInvoice).isInterState
                  ? { IGST: calculateInvoice(viewInvoice).igst }
                  : { CGST: calculateInvoice(viewInvoice).cgst, SGST: calculateInvoice(viewInvoice).sgst }),
                Cess: calculateInvoice(viewInvoice).cess,
                Shipping: calculateInvoice(viewInvoice).shipping,
                "Additional Charges": calculateInvoice(viewInvoice).additional,
                "Grand Total": calculateInvoice(viewInvoice).total,
                "Amount Paid": calculateInvoice(viewInvoice).paid,
                "Balance Due": calculateInvoice(viewInvoice).balance,
              }).map(([label, value]) => <div className={label === "Grand Total" || label === "Balance Due" ? "strong" : ""} key={label}><span>{label}</span><b>{money(value)}</b></div>)}</div>
              <div className="payment-detail"><strong>Payment Details</strong><p>Method: {viewInvoice.paymentMethod}</p><p>Transaction ID: {viewInvoice.transactionId || "—"}</p><p>Due Date: {formatDate(viewInvoice.dueDate)}</p></div>
            </div>
            <footer className="detail-footer">
              <button className="btn btn-light" onClick={() => downloadInvoice(viewInvoice)}><Download size={16} /> Download PDF</button>
              <button className="btn btn-light" onClick={() => openEditInvoice(viewInvoice)}>Edit Invoice</button>
              {getStatus(viewInvoice) !== "Paid" && <button className="btn btn-primary" onClick={() => markPaid(viewInvoice)}><CheckCircle2 size={16} /> Mark Paid</button>}
            </footer>
          </div>
        </div>
      )}

      {toast && <div className="toast"><CheckCircle2 size={17} />{toast}</div>}
    </div>
  )
}

function EmptyRow({ text }) {
  return <tr><td colSpan="6" className="empty-cell">{text}</td></tr>
}

function InvoiceTable({ invoices, search, setSearch, filter, setFilter, onView, onDownload, onDelete }) {
  return (
    <section className="panel">
      <div className="panel-heading"><div><h2>Recent Invoices</h2><p>Manage and track your customer invoices</p></div><span className="count-pill">{invoices.length} records</span></div>
      <div className="table-toolbar">
        <div className="search-box"><Search size={17} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice, customer or email..." /></div>
        <div className="filter-tabs">{["All", "Paid", "Partial", "Pending", "Overdue"].map((item) => <button key={item} className={filter === item ? "selected" : ""} onClick={() => setFilter(item)}>{item}</button>)}</div>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Invoice</th><th>Customer</th><th>Date</th><th>Due Date</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {invoices.map((invoice) => <tr key={invoice.invoiceNumber}>
              <td><strong>{invoice.invoiceNumber}</strong><small className="table-sub">{invoice.orderNumber || "No order reference"}</small></td>
              <td><strong>{invoice.buyerName || "Unnamed customer"}</strong><small className="table-sub">{invoice.buyerEmail}</small></td>
              <td>{formatDate(invoice.invoiceDate)}</td><td>{formatDate(invoice.dueDate)}</td>
              <td><strong>{money(calculateInvoice(invoice).total)}</strong></td><td><StatusBadge status={getStatus(invoice)} /></td>
              <td><div className="table-actions"><button title="View details" onClick={() => onView(invoice)}><Eye size={16} /></button><button title="Download PDF" onClick={() => onDownload(invoice)}><Download size={16} /></button><button title="Delete invoice" className="delete-action" onClick={() => onDelete(invoice.invoiceNumber)}><Trash2 size={16} /></button></div></td>
            </tr>)}
            {!invoices.length && <EmptyRow text="No invoices found. Create your first invoice to get started." />}
          </tbody>
        </table>
      </div>
    </section>
  )
}