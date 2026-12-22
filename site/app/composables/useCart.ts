import type { CartLine } from '#shared/pricing'

/**
 * The cart (PRD CHK-01, CHK-03; TECHNICAL_DESIGN §5): editions, one dedication per copy, and the price last shown.
 * Kept in this browser's local storage, so it survives a reload; never on the server, so cached pages stay the same
 * for everyone. The server prices it whenever it is shown.
 */

const STORAGE_KEY = 'lhb.cart'
/** Ceiling in the browser; the real limit comes from the server's settings */
export const CART_COPY_CEILING = 50

export interface CartBook {
  editionId: string
  slug: string
  preorder: boolean
  priceCents: number
}

function readStored(): CartLine[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as { v?: number; lines?: CartLine[] } | null
    if (raw?.v !== 1 || !Array.isArray(raw.lines)) return []
    return raw.lines
      .filter((l) => typeof l?.editionId === 'string' && Array.isArray(l.dedications) && l.dedications.length > 0)
      .map((l) => ({
        editionId: l.editionId,
        dedications: l.dedications.slice(0, CART_COPY_CEILING).map((d) => (typeof d === 'string' ? d : '')),
        ...(typeof l.shownPriceCents === 'number' ? { shownPriceCents: l.shownPriceCents } : {}),
      }))
  } catch {
    return []
  }
}

export function useCart() {
  const lines = useState<CartLine[]>('cart', () => [])
  /** False until the stored cart has been read, so pages don't flash "empty" */
  const ready = useState('cart-ready', () => false)
  const track = useTrack()

  if (import.meta.client && !ready.value) {
    onMounted(() => {
      if (ready.value) return
      lines.value = readStored()
      ready.value = true
      window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_KEY) lines.value = readStored()
      })
    })
  }

  const save = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, lines: lines.value }))
    } catch {
      // Storage full or blocked: the cart still works until the page closes
    }
  }

  const count = computed(() => lines.value.reduce((n, l) => n + l.dedications.length, 0))

  /** Add one copy (signature only) of a book */
  function add(book: CartBook) {
    const line = lines.value.find((l) => l.editionId === book.editionId)
    if (line) {
      if (line.dedications.length >= CART_COPY_CEILING) return
      line.dedications.push('')
      line.shownPriceCents = book.priceCents
    } else lines.value.push({ editionId: book.editionId, dedications: [''], shownPriceCents: book.priceCents })
    save()
    track('add_to_cart', { book: book.slug, edition: book.editionId, preorder: book.preorder, quantity: 1, valueCents: book.priceCents })
  }

  /** Change the number of copies; extra copies start with the signature only, and the last ones go first */
  function setQuantity(editionId: string, quantity: number, about?: { slug: string; preorder: boolean }) {
    const line = lines.value.find((l) => l.editionId === editionId)
    if (!line) return
    const wanted = Math.max(0, Math.min(CART_COPY_CEILING, Math.floor(quantity)))
    const before = line.dedications.length
    if (wanted === 0) return remove(editionId, about)
    if (wanted > before) line.dedications.push(...Array.from({ length: wanted - before }, () => ''))
    else line.dedications.splice(wanted)
    save()
    if (wanted !== before && about) {
      track(wanted > before ? 'add_to_cart' : 'remove_from_cart', { book: about.slug, edition: editionId, preorder: about.preorder, quantity: Math.abs(wanted - before) })
    }
  }

  function setDedication(editionId: string, copy: number, text: string) {
    const line = lines.value.find((l) => l.editionId === editionId)
    if (!line || copy < 0 || copy >= line.dedications.length) return
    line.dedications[copy] = text
    save()
  }

  function remove(editionId: string, about?: { slug: string; preorder: boolean }) {
    const line = lines.value.find((l) => l.editionId === editionId)
    if (!line) return
    lines.value = lines.value.filter((l) => l !== line)
    save()
    if (about) track('remove_from_cart', { book: about.slug, edition: editionId, preorder: about.preorder, quantity: line.dedications.length })
  }

  /** Remember the prices just shown, so a later change can be pointed out (CHK-16) */
  function rememberPrices(prices: Record<string, number>) {
    let changed = false
    for (const line of lines.value) {
      const p = prices[line.editionId]
      if (p !== undefined && line.shownPriceCents !== p) {
        line.shownPriceCents = p
        changed = true
      }
    }
    if (changed) save()
  }

  function clear() {
    lines.value = []
    save()
  }

  return { lines, ready, count, add, setQuantity, setDedication, remove, rememberPrices, clear }
}
