/**
 * The chosen shipments' addresses as a spreadsheet, for printing labels (BO-13). One row per shipment.
 * Every cell is quoted, and a cell starting with = + - @ is prefixed with ' so a spreadsheet never runs it.
 */
export default defineEventHandler(async (event) => {
  await requireStaff(event)
  const slips = await useStore().admin.packingSlips(await shipmentIdsForRequest(event))
  const cell = (v: string | number | null) => {
    const s = String(v ?? '')
    return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`
  }
  const rows = [
    ['Order', 'Name', 'Address 1', 'Address 2', 'City', 'State', 'ZIP', 'Copies'],
    ...slips.map((s) => [s.label, s.ship.name, s.ship.line1, s.ship.line2, s.ship.city, s.ship.state, s.ship.postal, s.items.length]),
  ]
  setResponseHeader(event, 'content-type', 'text/csv; charset=utf-8')
  setResponseHeader(event, 'content-disposition', 'attachment; filename="addresses.csv"')
  return rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
})
