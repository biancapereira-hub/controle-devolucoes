import { createWorker } from 'tesseract.js'
import { BRAZIL_STATES, ExtractedReturnData, Platform } from '../types'

export interface OcrProgress {
  status: string
  pct: number
}

interface OcrWord {
  text: string
  x0: number
  y0: number
  x1: number
  y1: number
}

const STATE_NAME_MAP: Record<string, string> = {
  'acre': 'AC',
  'alagoas': 'AL',
  'amapa': 'AP',
  'amapá': 'AP',
  'amazonas': 'AM',
  'bahia': 'BA',
  'ceara': 'CE',
  'ceará': 'CE',
  'distrito federal': 'DF',
  'espirito santo': 'ES',
  'espírito santo': 'ES',
  'goias': 'GO',
  'goiás': 'GO',
  'maranhao': 'MA',
  'maranhão': 'MA',
  'mato grosso do sul': 'MS',
  'mato grosso': 'MT',
  'minas gerais': 'MG',
  'pará': 'PA',
  'paraiba': 'PB',
  'paraíba': 'PB',
  'parana': 'PR',
  'paraná': 'PR',
  'pernambuco': 'PE',
  'piaui': 'PI',
  'piauí': 'PI',
  'rio de janeiro': 'RJ',
  'rio grande do norte': 'RN',
  'rio grande do sul': 'RS',
  'rondonia': 'RO',
  'rondônia': 'RO',
  'roraima': 'RR',
  'santa catarina': 'SC',
  'sao paulo': 'SP',
  'são paulo': 'SP',
  'sergipe': 'SE',
  'tocantins': 'TO',
}

function preprocessImageForOcr(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      let scale = 1
      if (img.width < 1100) {
        scale = Math.min(2, 1400 / img.width)
      } else if (img.width > 2000) {
        scale = 2000 / img.width
      }
      const width = Math.round(img.width * scale)
      const height = Math.round(img.height * scale)
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(dataUrl)
        return
      }
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(img, 0, 0, width, height)
      resolve(canvas.toDataURL('image/png'))
    }
    img.onerror = () => resolve(dataUrl)
    img.src = dataUrl
  })
}

function groupWordsIntoLines(words: OcrWord[]): string {
  if (words.length === 0) return ''
  const sorted = [...words].sort(
    (a, b) => (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2 || a.x0 - b.x0
  )
  const lines: { cy: number; words: OcrWord[] }[] = []

  for (const w of sorted) {
    const cy = (w.y0 + w.y1) / 2
    const h = Math.max(10, w.y1 - w.y0)
    let line = lines.find((l) => Math.abs(l.cy - cy) < Math.max(12, h * 0.85))
    if (!line) {
      line = { cy, words: [] }
      lines.push(line)
    }
    line.words.push(w)
  }

  return lines
    .map((l) =>
      l.words
        .sort((a, b) => a.x0 - b.x0)
        .map((w) => w.text)
        .join(' ')
    )
    .join('\n')
}

function buildAmazonTableText(words: OcrWord[]): string | null {
  const orderWords = words
    .filter((w) => /^[7T]\d{2}-\d{7}-\d{7}$/i.test(w.text))
    .sort((a, b) => a.y0 - b.y0)

  if (orderWords.length === 0) return null

  const firstOrder = orderWords[0]
  const maxX = Math.max(...words.map((w) => w.x1), 1)
  const maxY = Math.max(...words.map((w) => w.y1), 1)
  const nextOrderY =
    orderWords.length > 1 ? orderWords[1].y0 - 8 : maxY
  const rowTop = firstOrder.y0 - 14
  const rowBottom = Math.min(nextOrderY, firstOrder.y0 + 135)

  const rowWords = words.filter((w) => w.y0 >= rowTop && w.y0 < rowBottom)
  const orderId = firstOrder.text.replace(/^T/i, '7')

  // Anchor: English month date (e.g. "Dec 11, 2026")
  const dateMonth = rowWords.find(
    (w) =>
      w.x0 > firstOrder.x1 + 40 &&
      /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\.?$/i.test(w.text)
  )
  // Anchor: ASIN token (e.g. "B07V7G187R" or "B07V7G187R|82786|x1")
  const asinWord = rowWords.find(
    (w) =>
      w.x0 > firstOrder.x1 + 40 &&
      /^B[0O][A-Z0-9]{7,9}/i.test(w.text)
  )
  // Anchor: Action button ("Emitir")
  const actionWord = rowWords.find(
    (w) =>
      w.x0 > (dateMonth ? dateMonth.x1 : firstOrder.x1 + 200) &&
      /^Emitir/i.test(w.text)
  )

  const lines: string[] = [
    'Plataforma: Amazon',
    `ID do pedido: ${orderId}`,
  ]

  // Buyer name: directly under the Order ID in the same column
  const buyerWords = rowWords.filter(
    (w) =>
      w.x0 >= firstOrder.x0 - 18 &&
      w.x0 <= firstOrder.x1 + 55 &&
      w.y0 > firstOrder.y1 - 2
  )
  const buyerName = groupWordsIntoLines(buyerWords)
    .replace(/\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (buyerName.length >= 3) {
    lines.push(`Comprador: ${buyerName}`)
  }

  // Date column
  const dateColLeft = dateMonth ? dateMonth.x0 - 12 : maxX * 0.62
  let dateColRight = dateMonth ? dateMonth.x0 + 125 : maxX * 0.72
  if (dateMonth) {
    const dateCy = (dateMonth.y0 + dateMonth.y1) / 2
    const dateLineWords = rowWords
      .filter(
        (w) =>
          w.x0 >= dateMonth.x0 - 8 &&
          w.x0 <= dateMonth.x0 + 150 &&
          Math.abs((w.y0 + w.y1) / 2 - dateCy) < 12
      )
      .sort((a, b) => a.x0 - b.x0)
    const yearWord = dateLineWords.find((w) => /^20\d{2}$/.test(w.text))
    if (yearWord) {
      dateColRight = yearWord.x1 + 10
    }
    const dateStr = dateLineWords.map((w) => w.text).join(' ').trim()
    if (dateStr) {
      lines.push(`Data da solicitação: ${dateStr}`)
    }
  }

  // Product name + ASIN | SKU | x Qty
  if (asinWord) {
    const prodColLeft = asinWord.x0 - 18
    const prodColRight = dateColLeft - 8
    const asinCy = (asinWord.y0 + asinWord.y1) / 2

    const asinLineText = rowWords
      .filter(
        (w) =>
          w.x0 >= prodColLeft &&
          w.x0 < prodColRight &&
          Math.abs((w.y0 + w.y1) / 2 - asinCy) < 12
      )
      .sort((a, b) => a.x0 - b.x0)
      .map((w) => w.text)
      .join(' ')

    const skuQty = asinLineText.match(
      /B[0O][A-Z0-9]{7,9}\s*[|I/]\s*([A-Z0-9-]{2,20})\s*[|I/]\s*x\s*(\d{1,3})/i
    )
    if (skuQty?.[1]) lines.push(`SKU: ${skuQty[1].trim()}`)
    if (skuQty?.[2]) lines.push(`Quantidade: ${skuQty[2]}`)

    const prodNameWords = rowWords.filter(
      (w) =>
        w.x0 >= prodColLeft &&
        w.x0 < prodColRight &&
        w.y1 <= asinWord.y0 + 4
    )
    const prodName = groupWordsIntoLines(prodNameWords)
      .replace(/\n+/g, ' ')
      .replace(/^[\s—–\-|•]+/, '')
      .replace(/\s+(?:IM|I[A-Z]|\([0-9a-zà-ÿ.]+|[0-9]+[º°]|\[\]|Z|2\.?)$/i, '')
      .replace(/\s+/g, ' ')
      .trim()
    if (prodName.length >= 4) {
      lines.push(`Produto: ${prodName}`)
    }
  }

  // Reason column ("Motivos da devolução")
  const reasonLeft = dateColRight + 4
  const reasonRight = actionWord ? actionWord.x0 - 12 : maxX * 0.83
  if (reasonRight > reasonLeft + 20) {
    const reasonWords = rowWords.filter(
      (w) => w.x0 >= reasonLeft && w.x0 < reasonRight
    )
    let reason = groupWordsIntoLines(reasonWords)
      .replace(/\n+/g, ' ')
      .replace(/[._|><]{2,}/g, ' ')
      .replace(/[\s|]+$/, '')
      .replace(/\s+\d{2,}$/, '')
      .replace(/\s+/g, ' ')
      .trim()
    // Normalize common Amazon Seller Central reasons when dashed underlines distort OCR
    if (/produto/i.test(reason) && /embalag|danific|gopaag/i.test(reason)) {
      reason = 'Produto e embalagem danificados'
    } else if (/descri[çc][ãa]o\s+imprecisa/i.test(reason)) {
      reason = 'Descrição imprecisa no site'
    } else if (/comprado\s+por\s+engano/i.test(reason)) {
      reason = 'Comprado por engano'
    } else if (/produto\s+incorreto/i.test(reason)) {
      reason = 'Produto incorreto enviado'
    }
    if (reason.length >= 4) {
      lines.push(`Motivo da devolução: ${reason}`)
    }
  }

  return lines.join('\n')
}

export function buildColumnAwareText(
  blocks: Array<{
    paragraphs?: Array<{
      lines?: Array<{
        words?: Array<{
          text: string
          bbox: { x0: number; y0: number; x1: number; y1: number }
        }>
      }>
    }>
  }> | null,
  fallbackText: string
): string {
  if (!blocks || blocks.length === 0) return fallbackText

  const words: OcrWord[] = []
  for (const b of blocks) {
    for (const p of b.paragraphs ?? []) {
      for (const l of p.lines ?? []) {
        for (const w of l.words ?? []) {
          const t = w.text.trim()
          if (t) {
            words.push({
              text: t,
              x0: w.bbox.x0,
              y0: w.bbox.y0,
              x1: w.bbox.x1,
              y1: w.bbox.y1,
            })
          }
        }
      }
    }
  }

  if (words.length < 10) return fallbackText

  // Amazon Seller Central "Gerenciar devoluções" table layout
  const amazonStructured = buildAmazonTableText(words)
  if (amazonStructured) {
    return amazonStructured
  }

  const maxX = Math.max(...words.map((w) => w.x1), 1)
  const maxY = Math.max(...words.map((w) => w.y1), 1)
  const headerCutoffY = maxY * 0.16
  const splitX = maxX * 0.65

  const headerWords = words.filter((w) => w.y0 <= headerCutoffY)
  const bodyWords = words.filter((w) => w.y0 > headerCutoffY)
  const leftWords = bodyWords.filter((w) => w.x0 < splitX)
  const rightWords = bodyWords.filter((w) => w.x0 >= splitX)

  // Only split into two columns if there is a meaningful right sidebar
  const hasRightSidebar = rightWords.length >= 6 && leftWords.length >= 10
  if (!hasRightSidebar) return fallbackText

  const sections = [
    groupWordsIntoLines(headerWords),
    groupWordsIntoLines(leftWords),
    groupWordsIntoLines(rightWords),
  ].filter((s) => s.trim().length > 0)

  return sections.join('\n\n')
}

function detectPlatform(text: string): Platform {
  const lower = text.toLowerCase()
  if (
    lower.includes('shopee') ||
    lower.includes('central do vendedor') ||
    lower.includes('detalhes da solicitação') ||
    lower.includes('ver pedido relacionado') ||
    /\bbr\d{11,13}[a-z]\b/i.test(text)
  ) {
    return 'Shopee'
  }
  if (
    lower.includes('mercado livre') ||
    lower.includes('mercadolivre') ||
    lower.includes('mercado envios') ||
    /\bmel\d{6,}/i.test(text) ||
    /\b20000\d{11}\b/.test(text)
  ) {
    return 'Mercado Livre'
  }
  if (
    lower.includes('tiktok') ||
    lower.includes('tik tok') ||
    /\bttk\d{6,}/i.test(text)
  ) {
    return 'TikTok Shop'
  }
  if (
    lower.includes('amazon') ||
    lower.includes('sellercentral') ||
    lower.includes('gerenciar devoluções') ||
    lower.includes('código asin') ||
    /\b[7T]0\d-\d{7}-\d{7}\b/.test(text)
  ) {
    return 'Amazon'
  }
  if (lower.includes('magalu') || lower.includes('magazine luiza')) {
    return 'Magalu'
  }
  if (lower.includes('shein')) {
    return 'Shein'
  }
  if (
    lower.includes('nuvemshop') ||
    lower.includes('shopify') ||
    lower.includes('woocommerce') ||
    lower.includes('tray')
  ) {
    return 'Loja Própria'
  }
  return 'Outro'
}

const INVALID_ORDER_WORDS = new Set([
  'relacionado',
  'devolvido',
  'postado',
  'chegou',
  'pendente',
  'em',
  'de',
  'do',
  'da',
  'foi',
  'para',
  'pelo',
  'detalhes',
])

function isValidOrderId(candidate: string): boolean {
  const clean = candidate.trim()
  if (clean.length < 6 || clean.length > 25) return false
  if (INVALID_ORDER_WORDS.has(clean.toLowerCase())) return false
  // Must contain at least 4 digits
  const digits = (clean.match(/\d/g) ?? []).length
  return digits >= 4
}

function extractOrderId(text: string, platform: Platform): string {
  // 1. Shopee: "<ID> — Ver pedido relacionado"
  const shopeeRel = text.match(
    /\b([A-Z0-9]{10,18})\b\s*[—–-]*\s*Ver\s+pedido\s+relacionado/i
  )
  if (shopeeRel?.[1] && isValidOrderId(shopeeRel[1])) {
    return shopeeRel[1].toUpperCase()
  }

  // 2. Explicit "Nº do pedido" / "ID do pedido" / "Order ID" (same line or next line)
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const inline = line.match(
      /(?:id\s*do\s*pedido|order\s*id|n[º°o.]?\s*do\s*pedido|venda\s*#?)\s*[:#-]?\s*#?\s*([A-Z0-9-]{6,25})/i
    )
    if (inline?.[1] && isValidOrderId(inline[1])) {
      return inline[1].replace(/^#/, '').trim()
    }
    if (/(?:id\s*do\s*pedido|order\s*id|n[º°o.]?\s*do\s*pedido)/i.test(line)) {
      const next = lines[i + 1]
      const token = next?.match(/\b([A-Z0-9-]{8,25})\b/)?.[1]
      if (token && isValidOrderId(token)) {
        return token
      }
    }
  }

  // 3. Platform-specific ID patterns
  if (platform === 'Amazon') {
    const amz = text.match(/\b([7T]\d{2}-\d{7}-\d{7})\b/i)
    if (amz) return amz[1].replace(/^T/i, '7')
  }
  if (platform === 'Mercado Livre') {
    const ml = text.match(/\b(2000\d{12})\b/)
    if (ml) return ml[1]
  }
  if (platform === 'TikTok Shop') {
    const tt = text.match(/\b(57\d{15,17})\b/)
    if (tt) return tt[1]
  }
  if (platform === 'Shopee') {
    // Prefer 14-char Shopee order ID (15-char is usually Nº da solicitação)
    const sh14 = text.match(/\b(2\d{5}[A-Z0-9]{8})\b/)
    if (sh14 && isValidOrderId(sh14[1])) return sh14[1]
    const shAny = text.match(/\b(2\d{5}[A-Z0-9]{8,10})\b/)
    if (shAny && isValidOrderId(shAny[1])) return shAny[1]
  }

  const generic = text.match(/#\s*([A-Z0-9-]{8,22})/i)
  if (generic?.[1] && isValidOrderId(generic[1])) return generic[1]

  return ''
}

function extractTracking(text: string): string {
  const labeled = text.match(
    /(?:n[úu]mero\s*de\s*rastreio|rastreio|rastreamento|tracking|etiqueta|c[óo]digo\s*de\s*envio)\s*[:-]?\s*([A-Z0-9]{8,22})/i
  )
  if (labeled?.[1] && /\d{5,}/.test(labeled[1])) {
    return labeled[1].toUpperCase()
  }

  const patterns = [
    /\b(MEL\d{8,14}BR)\b/i,
    /\b(TTK\d{8,14}BR)\b/i,
    /\b(AMZ\d{8,14}BR)\b/i,
    /\b(BR\d{11,14}[A-Z])\b/i,
    /\b([A-Z]{2}\d{9}BR)\b/i,
  ]
  for (const rx of patterns) {
    const m = text.match(rx)
    if (m?.[1]) return m[1].toUpperCase()
  }
  return ''
}

function extractSku(text: string): string {
  const match = text.match(
    /(?:seller\s*sku|sku\s*(?:da\s*varia[çc][ãa]o|do\s*an[úu]ncio|do\s*produto)?|c[óo]digo\s*sku|ref\.?)\s*[:-]?\s*([A-Z0-9._/-]{3,32})/i
  )
  if (match?.[1] && !/^(da|do|de)$/i.test(match[1])) {
    return match[1].replace(/[|,.;:]+$/, '').trim()
  }
  // Amazon ASIN | SKU | x Qty line fallback
  const amzSku = text.match(
    /\bB[0O][A-Z0-9]{7,9}\s*[|I/]\s*([A-Z0-9-]{2,20})\s*[|I/]\s*x\s*\d{1,3}\b/i
  )
  if (amzSku?.[1]) return amzSku[1].trim()

  // Shopee "Opção: <variacao>" when not empty
  const opt = text.match(/op[çc][ãa]o\s*:\s*([^\n]{2,40})/i)
  if (opt?.[1]) {
    const val = opt[1].trim()
    if (!/^de\s+envio/i.test(val) && !/^quantidade/i.test(val)) {
      return val
    }
  }
  return ''
}

function extractQuantity(text: string): number {
  const match = text.match(
    /(?:qtd\.?|quantidade|qty\.?)\s*[:-]?\s*(\d{1,3})/i
  )
  if (match?.[1]) {
    const n = Number(match[1])
    if (Number.isFinite(n) && n > 0 && n < 500) return n
  }
  const unitBefore = text.match(/\b(\d{1,2})\s*unidades?\b/i)
  if (unitBefore?.[1]) {
    const n = Number(unitBefore[1])
    if (n > 0) return n
  }
  return 1
}

function extractState(text: string, platform: Platform): string {
  // 1. Prioritize buyer posting origin: "Pedido postado: São Roque - SP"
  const posted = text.match(
    /pedido\s+postado\s*[:-]?\s*[^\n]{2,40}[-/,]\s*([A-Z]{2})\b/i
  )
  if (posted?.[1] && BRAZIL_STATES.includes(posted[1].toUpperCase())) {
    return posted[1].toUpperCase()
  }

  // On Mercado Livre & Amazon return screens, buyer state is not shown (only seller warehouse or "BR")
  if (platform === 'Mercado Livre' || platform === 'Amazon') {
    const origin = text.match(
      /(?:origem\s+do\s+comprador|enviado\s+de|despachado\s+de)\s*[:-]?\s*[^\n]{2,40}[-/,]\s*([A-Z]{2})\b/i
    )
    if (origin?.[1] && BRAZIL_STATES.includes(origin[1].toUpperCase())) {
      return origin[1].toUpperCase()
    }
    return ''
  }

  // 2. Pattern like "Campinas - SP" or "Belo Horizonte / MG"
  const cityUf = text.match(/[A-Za-zÀ-ÿ]{3,}\s*[-/,]\s*([A-Z]{2})\b/g)
  if (cityUf) {
    for (const chunk of cityUf) {
      const m = chunk.match(/([A-Z]{2})$/)
      if (m && BRAZIL_STATES.includes(m[1])) {
        return m[1]
      }
    }
  }

  // 3. Labeled "UF: SP" or "Estado: SP"
  const labeled = text.match(
    /(?:uf|estado|regi[ãa]o|region)\s*[:-]?\s*([^\n|•]{2,30})/i
  )
  if (labeled?.[1]) {
    const seg = labeled[1].trim()
    const ufInSeg = seg.match(/\b([A-Z]{2})\b/)
    if (ufInSeg && BRAZIL_STATES.includes(ufInSeg[1])) {
      return ufInSeg[1]
    }
    const lowerSeg = seg.toLowerCase()
    for (const [name, uf] of Object.entries(STATE_NAME_MAP)) {
      if (lowerSeg.includes(name)) return uf
    }
  }

  // 4. Full state name anywhere in text
  const lower = text.toLowerCase()
  for (const [name, uf] of Object.entries(STATE_NAME_MAP)) {
    if (lower.includes(name)) return uf
  }

  return ''
}

function extractCustomer(text: string): string {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  // Case 0 (Mercado Livre): Buyer name is the line right above "... | CPF 123..." or "CNPJ ..."
  for (let i = 1; i < lines.length; i++) {
    if (/\b(?:CPF|CNPJ)\s*[:.]?\s*\d{6,}/i.test(lines[i])) {
      const prev = lines[i - 1]
        .replace(/^[A-Z]{2}\s+(?=[A-Z][a-zÀ-ÿ])/, '')
        .replace(/[\s|•:;,-]+$/, '')
        .trim()
      if (
        prev.length >= 3 &&
        prev.length <= 60 &&
        !/^(detalhe|p[óo]s-venda|informa[çc][õo]es|devolu[çc][ãa]o|#|1?\d{10,})/i.test(
          prev
        )
      ) {
        return prev
      }
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]

    // Case 1: Standalone "Comprador" / "Cliente" / "Buyer" header with value on next line (Shopee layout)
    if (/^(?:comprador(?:a)?|cliente|destinat[áa]rio|buyer)\s*:?$/i.test(line)) {
      const next = lines[i + 1]?.trim() ?? ''
      if (
        next &&
        next.length >= 2 &&
        next.length <= 50 &&
        !/^(conversar|informa[çc][õo]es|detalhes|solicit|pendente|oculto|indispon)/i.test(
          next
        )
      ) {
        return next
      }
    }

    // Case 2: Inline "Comprador: Nome" (MUST have colon, so "Comprador solicitou..." is ignored!)
    const inline = line.match(
      /^(?:comprador(?:a)?|cliente|destinat[áa]rio|buyer)\s*:\s*([^\n|•]{2,60})/i
    )
    if (inline?.[1]) {
      const cleaned = inline[1].trim()
      if (
        !/oculto|indispon[íi]vel|privado|hidden|n[ãa]o\s*informado|solicitou|pendente/i.test(
          cleaned
        )
      ) {
        return cleaned
      }
    }
  }

  return ''
}

function extractReason(text: string): string {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const inline = line.match(
      /(?:problema\s+da\s+venda|motivo\s+da\s+devolu[çc][ãa]o|motivo\s+da\s+solicita[çc][ãa]o|motivo\s+informado[^:]*|return\s+reason|raz[ãa]o)\s*[:-]\s*(.+)/i
    )
    if (inline?.[1] && inline[1].trim().length > 8) {
      return inline[1].trim()
    }
    if (
      /(?:problema\s+da\s+venda|motivo\s+da\s+devolu[çc][ãa]o|motivo\s+da\s+solicita[çc][ãa]o|motivo\s+informado|return\s+reason)/i.test(
        line
      ) &&
      lines[i + 1]
    ) {
      return lines[i + 1]
    }
  }

  const reasonHints = [
    /(arrependimento[^\n]*)/i,
    /(desist[êe]ncia[^\n]*)/i,
    /(n[ãa]o\s+serviu[^\n]*)/i,
    /(produto\s+com\s+defeito[^\n]*)/i,
    /(avariado[^\n]*)/i,
    /(item\s+errado[^\n]*)/i,
    /(voltagem\s+errada[^\n]*)/i,
    /(diferente\s+do\s+anunciado[^\n]*)/i,
    /(mudou\s+de\s+ideia[^\n]*)/i,
    /(no\s+longer\s+needed[^\n]*)/i,
  ]
  for (const rx of reasonHints) {
    const m = text.match(rx)
    if (m?.[1]) return m[1].trim()
  }

  return ''
}

const PT_MONTHS: Record<string, string> = {
  jan: '01',
  fev: '02',
  mar: '03',
  abr: '04',
  mai: '05',
  jun: '06',
  jul: '07',
  ago: '08',
  set: '09',
  out: '10',
  nov: '11',
  dez: '12',
}

const EN_MONTHS: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
}

function parseDateToIso(str: string): string {
  // English month: "Dec 11, 2026" (Amazon Seller Central)
  const enMonth = str.match(
    /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2}),?\s+(20\d{2})\b/i
  )
  if (enMonth) {
    const m = EN_MONTHS[enMonth[1].slice(0, 3).toLowerCase()]
    const d = Number(enMonth[2])
    const y = enMonth[3]
    if (m && d >= 1 && d <= 31) {
      return `${y}-${m}-${String(d).padStart(2, '0')}`
    }
  }
  // DD-MM-YYYY or DD/MM/YYYY
  const dmy = str.match(/\b(\d{2})[-/](\d{2})[-/](20\d{2})\b/)
  if (dmy) {
    const [, d, m, y] = dmy
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m}-${d}`
    }
  }
  // YYYY-MM-DD
  const ymd = str.match(/\b(20\d{2})[-/](\d{2})[-/](\d{2})\b/)
  if (ymd) {
    const [, y, m, d] = ymd
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m}-${d}`
    }
  }
  // Compact DDMMYYYY (when Tesseract drops dashes like 06122026)
  const dmyCompact = str.match(/\b(\d{2})(\d{2})(20\d{2})\b/)
  if (dmyCompact) {
    const [, d, m, y] = dmyCompact
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m}-${d}`
    }
  }
  // Compact YYYYMMDD (like 20261206)
  const ymdCompact = str.match(/\b(20\d{2})(\d{2})(\d{2})\b/)
  if (ymdCompact) {
    const [, y, m, d] = ymdCompact
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m}-${d}`
    }
  }
  // Portuguese short month: "15 dez." or "15 dez 2026" (Mercado Livre)
  const ptMonth = str.match(
    /\b(\d{1,2})\s+(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\.?(?:\s+(?:de\s+)?(20\d{2}))?\b/i
  )
  if (ptMonth) {
    const dayNum = Number(ptMonth[1])
    const monthStr = PT_MONTHS[ptMonth[2].toLowerCase()]
    if (monthStr && dayNum >= 1 && dayNum <= 31) {
      const now = new Date()
      let year = ptMonth[3] ? Number(ptMonth[3]) : now.getFullYear()
      if (!ptMonth[3]) {
        const candidate = new Date(year, Number(monthStr) - 1, dayNum)
        if (candidate.getTime() - now.getTime() > 45 * 24 * 60 * 60 * 1000) {
          year -= 1
        }
      }
      const dd = String(dayNum).padStart(2, '0')
      return `${year}-${monthStr}-${dd}`
    }
  }
  return ''
}

function extractRequestDate(text: string): string {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  // 1. Shopee top stepper: "Comprador solicitou" / "Devolução/ Reembolso" followed by date
  for (let i = 0; i < lines.length; i++) {
    if (
      /comprador\s+solicitou|devolu[çc][ãa]o\s*\/?\s*reembolso|data\s+da\s+solicita[çc][ãa]o/i.test(
        lines[i]
      )
    ) {
      const windowText = lines.slice(i, i + 4).join(' ')
      const found = parseDateToIso(windowText)
      if (found) return found
    }
  }

  // 2. Mercado Livre return timeline: "15 dez. 10:17 | O comprador despachou seu pacote"
  for (let i = 0; i < lines.length; i++) {
    if (
      /comprador\s+despachou|devolu[çc][ãa]o\s+iniciada|iniciou\s+uma\s+devolu[çc][ãa]o/i.test(
        lines[i]
      )
    ) {
      const windowText = lines.slice(Math.max(0, i - 1), i + 2).join(' ')
      const found = parseDateToIso(windowText)
      if (found) return found
    }
  }

  // 3. Timeline: "Aguardando postagem do pedido de devolução pelo comprador" -> date right before/after
  for (let i = 0; i < lines.length; i++) {
    if (/aguardando\s+postagem/i.test(lines[i])) {
      const windowText = lines.slice(Math.max(0, i - 1), i + 3).join(' ')
      const found = parseDateToIso(windowText)
      if (found) return found
    }
  }

  return ''
}

function extractDescription(text: string): string {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  const descIdx = lines.findIndex((l) => /^descri[çc][ãa]o\s*:/i.test(l))
  if (descIdx === -1) return ''

  const collected: string[] = [
    lines[descIdx].replace(/^descri[çc][ãa]o\s*:\s*/i, '').trim(),
  ]
  for (let i = descIdx + 1; i < Math.min(lines.length, descIdx + 6); i++) {
    const line = lines[i]
    if (
      /^(responsabilidade|respons[áa]vel|motivo|---|\W{1,4}$|[A-Z]{2,4},?$)/i.test(
        line
      )
    ) {
      break
    }
    if (line.length < 4) break
    collected.push(line)
  }

  const body = collected.filter(Boolean).join(' ').trim()
  return body ? `Comentário do cliente: ${body}` : ''
}

function joinWrappedItemLines(itemLines: string[]): string {
  let result = ''
  for (const raw of itemLines) {
    const line = raw.trim()
    if (!line) continue
    if (!result) {
      result = line
      continue
    }
    // Fix mid-word wrap like "... com Pedal e B" + "alde Interno Removível"
    const endsWithBrokenWord = /\s[A-Za-zÀ-ÿ]{1,2}$/.test(result)
    const startsLower = /^[a-zà-ÿ]/.test(line)
    if (endsWithBrokenWord && startsLower) {
      result += line
    } else {
      result += ' ' + line
    }
  }
  return result.trim()
}

function extractItemName(text: string): string {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^---\s*Print\s*\d+\s*---$/i.test(l))

  // 1. Shopee: "Informações do item:" followed by thumbnail noise (short 1-4 char lines) then item name until Opção / Quantidade / Preço
  const infoIdx = lines.findIndex((l) => /informa[çc][õo]es\s+do\s+item/i.test(l))
  if (infoIdx !== -1) {
    const itemLines: string[] = []
    for (let i = infoIdx + 1; i < Math.min(lines.length, infoIdx + 8); i++) {
      const line = lines[i]
      if (/^(op[çc][ãa]o|quantidade|qtd|pre[çc]o|valor|sku)\b/i.test(line)) {
        break
      }
      // Skip tiny OCR noise from product thumbnail image (e.g. "sn", "II", "|")
      if (line.replace(/[^A-Za-zÀ-ÿ0-9]/g, '').length <= 3 && itemLines.length === 0) {
        continue
      }
      itemLines.push(line)
    }
    const joined = joinWrappedItemLines(itemLines)
    if (joined.length >= 6) return joined
  }

  // 1b. Mercado Livre: big product title right below "Detalhe da venda" (and right above #20000...)
  const mlDetailIdx = lines.findIndex((l) => /detalhe\s+da\s+venda/i.test(l))
  if (mlDetailIdx !== -1 && lines[mlDetailIdx + 1]) {
    const candidate = lines[mlDetailIdx + 1].trim()
    if (
      candidate.length >= 6 &&
      !/^(#|1?\d{10,}|informa[çc][õo]es|pagamento)/i.test(candidate)
    ) {
      return candidate
    }
  }

  // 2. Explicit label "Produto: ..." or "Item: ..."
  for (const line of lines) {
    const m = line.match(/^(?:produto|item|an[úu]ncio)\s*:\s*(.{6,120})/i)
    if (m?.[1]) return m[1].trim()
  }

  // 3. Line right above SKU
  const skuIdx = lines.findIndex((l) => /\bsku\b/i.test(l))
  if (skuIdx > 0) {
    const candidate = lines[skuIdx - 1]
    if (
      candidate.length >= 8 &&
      !/^(venda|pedido|id\s*do\s*pedido|order\s*id|devolu[çc][ãa]o|mercado\s*livre|shopee|tiktok)/i.test(
        candidate
      )
    ) {
      return candidate
    }
  }

  // 4. Fallback: first substantial line not matching metadata/headers
  const ignorePattern =
    /^(home|minhas\s*vendas|mercado\s*livre|shopee|tiktok|amazon|magalu|shein|central|detalhes|devolu[çc][ãa]o|id\s*do\s*pedido|order\s*id|n[º°o.]?\s*d|venda\s*#|rastreio|n[úu]mero\s*de\s*rastreio|comprador|cliente|buyer|motivo|return\s*reason|estado|origem|region|valor|pre[çc]o|sku|qtd|quantidade|chega|o\s+pedido|endere[çc]o|status\s+do|op[çc][ãa]o|pedido\s+postado|aguardando|solicitado|resultado|descri[çc][ãa]o|responsabilidade)/i
  const best = lines.find((l) => !ignorePattern.test(l) && l.length >= 12)
  return best ?? ''
}

function translateStatus(status: string): string {
  switch (status) {
    case 'loading tesseract core':
      return 'Carregando motor OCR...'
    case 'initializing tesseract':
      return 'Inicializando OCR...'
    case 'loading language traineddata':
      return 'Baixando idioma português (só na 1ª vez)...'
    case 'initializing api':
      return 'Preparando leitura...'
    case 'recognizing text':
      return 'Lendo texto do print...'
    default:
      return 'Processando imagem...'
  }
}

export function parseOcrText(cleanText: string): ExtractedReturnData {
  const plataforma = detectPlatform(cleanText)
  const idPedido = extractOrderId(cleanText, plataforma)
  const codigoRastreio = extractTracking(cleanText)
  const sku = extractSku(cleanText)
  const quantidade = extractQuantity(cleanText)
  const valor = ''
  const estado = extractState(cleanText, plataforma)
  const nomeCliente = extractCustomer(cleanText)
  const motivo = extractReason(cleanText)
  const dataPrevista = extractRequestDate(cleanText)
  const nomeItem = extractItemName(cleanText)
  const observacoes = extractDescription(cleanText)

  const camposEncontrados: string[] = []
  if (plataforma !== 'Outro') camposEncontrados.push('plataforma')
  if (idPedido) camposEncontrados.push('idPedido')
  if (nomeCliente) camposEncontrados.push('nomeCliente')
  if (nomeItem) camposEncontrados.push('nomeItem')
  if (sku) camposEncontrados.push('sku')
  if (estado) camposEncontrados.push('estado')
  if (motivo) camposEncontrados.push('motivo')
  if (codigoRastreio) camposEncontrados.push('codigoRastreio')
  if (dataPrevista) camposEncontrados.push('dataPrevista')
  if (observacoes) camposEncontrados.push('observacoes')

  return {
    plataforma,
    idPedido,
    nomeCliente,
    nomeItem,
    sku,
    quantidade,
    estado,
    motivo,
    codigoRastreio,
    valor,
    dataPrevista,
    observacoes,
    camposEncontrados,
    textoOcrBruto: cleanText,
  }
}

export async function extractWithLocalOcr(
  imageDataUrls: string[],
  onProgress?: (progress: OcrProgress) => void
): Promise<ExtractedReturnData> {
  const images = imageDataUrls.filter(Boolean).slice(0, 2)
  const total = images.length
  onProgress?.({ status: 'Preparando imagem...', pct: 5 })

  const processedUrls = await Promise.all(
    images.map((url) => preprocessImageForOcr(url))
  )

  let currentIdx = 0
  const worker = await createWorker('por', 1, {
    logger: (m) => {
      if (typeof m.progress === 'number') {
        const prefix = total > 1 ? `Print ${currentIdx + 1}/${total}: ` : ''
        const base = (currentIdx / total) * 100
        const pct = Math.min(
          99,
          Math.max(8, Math.round(base + (m.progress * 100) / total))
        )
        onProgress?.({
          status: `${prefix}${translateStatus(m.status)}`,
          pct,
        })
      }
    },
  })

  try {
    const texts: string[] = []
    for (let i = 0; i < processedUrls.length; i++) {
      currentIdx = i
      const res = await worker.recognize(
        processedUrls[i],
        {},
        { blocks: true }
      )
      const structured = buildColumnAwareText(
        res.data.blocks,
        res.data.text
      )
      const cleaned = structured.replace(/\r/g, '').trim()
      if (cleaned) {
        texts.push(total > 1 ? `--- Print ${i + 1} ---\n${cleaned}` : cleaned)
      }
    }

    const cleanText = texts.join('\n\n')
    return parseOcrText(cleanText)
  } finally {
    await worker.terminate()
  }
}
