import {
  AiConfig,
  BRAZIL_STATES,
  ExtractedReturnData,
  PLATFORMS,
  Platform,
} from '../types'
import { extractWithLocalOcr, OcrProgress } from './localOcr'

const EXTRACTION_PROMPT = `Você é um assistente especialista em logística e pós-venda de e-commerce brasileiro.
Analise o print (captura de tela) de uma devolução / reembolso / cancelamento de marketplace (Mercado Livre, Shopee, TikTok Shop, Amazon, Magalu, Shein, Loja Própria, Bling, Tiny, etc.) e extraia os dados estruturados.

Regras importantes:
1. Identifique a "plataforma" pelo layout, cores, logos, URL ou formato do ID do pedido. Use exatamente uma destas opções: "Mercado Livre", "Shopee", "TikTok Shop", "Amazon", "Magalu", "Shein", "Loja Própria", "Outro".
2. Extraia apenas o que estiver visível ou claramente identificável no print. Se um campo NÃO aparecer na imagem, retorne string vazia "" (não invente dados).
3. Para "estado", extraia apenas a sigla UF de 2 letras maiúsculas da ORIGEM DO COMPRADOR (ex: "São Paulo" -> "SP"). NÃO use o endereço do depósito/vendedor (ex: "Dados da devolução" ou "Dados do depósito" no Mercado Livre). Se a origem do comprador não aparecer, retorne "".
4. Para "dataPrevista", extraia a DATA EM QUE O COMPRADOR SOLICITOU A DEVOLUÇÃO/REEMBOLSO no formato YYYY-MM-DD (ex: "06-12-2026 08:54" -> "2026-12-06"); caso não apareça, retorne "".
5. Para "quantidade", retorne número inteiro (padrão 1).
6. Em "observacoes", se houver descrição ou comentário do comprador no print, comece com "Comentário do cliente: " seguido do texto; inclua outros detalhes úteis apenas se relevantes.
7. Em "camposEncontrados", liste os nomes das chaves que você realmente encontrou no print (ex: ["plataforma", "idPedido", "nomeItem", "sku", "motivo"]).

Retorne SOMENTE um objeto JSON válido com exatamente estas chaves:
{
  "plataforma": "Mercado Livre | Shopee | TikTok Shop | Amazon | Magalu | Shein | Loja Própria | Outro",
  "idPedido": "",
  "nomeCliente": "",
  "nomeItem": "",
  "sku": "",
  "quantidade": 1,
  "estado": "",
  "motivo": "",
  "codigoRastreio": "",
  "dataPrevista": "",
  "observacoes": "",
  "camposEncontrados": []
}`

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/)
  if (!match) {
    throw new Error('Formato de imagem inválido.')
  }
  return { mimeType: match[1], base64: match[2] }
}

function normalizePlatform(value: unknown): Platform {
  if (typeof value !== 'string') return 'Outro'
  const lower = value.toLowerCase().trim()
  if (lower.includes('mercado')) return 'Mercado Livre'
  if (lower.includes('shopee')) return 'Shopee'
  if (lower.includes('tiktok')) return 'TikTok Shop'
  if (lower.includes('amazon')) return 'Amazon'
  if (lower.includes('magalu') || lower.includes('magazine')) return 'Magalu'
  if (lower.includes('shein')) return 'Shein'
  if (lower.includes('loja') || lower.includes('nuvem') || lower.includes('shopify') || lower.includes('tray')) {
    return 'Loja Própria'
  }
  const exact = PLATFORMS.find((p) => p.toLowerCase() === lower)
  return exact ?? 'Outro'
}

function normalizeState(value: unknown): string {
  if (typeof value !== 'string') return ''
  const upper = value.trim().toUpperCase()
  if (BRAZIL_STATES.includes(upper)) return upper
  const map: Record<string, string> = {
    'SAO PAULO': 'SP',
    'SÃO PAULO': 'SP',
    'RIO DE JANEIRO': 'RJ',
    'MINAS GERAIS': 'MG',
    'PARANA': 'PR',
    'PARANÁ': 'PR',
    'SANTA CATARINA': 'SC',
    'RIO GRANDE DO SUL': 'RS',
    'BAHIA': 'BA',
    'PERNAMBUCO': 'PE',
    'CEARA': 'CE',
    'CEARÁ': 'CE',
    'DISTRITO FEDERAL': 'DF',
    'GOIAS': 'GO',
    'GOIÁS': 'GO',
    'ESPIRITO SANTO': 'ES',
    'ESPÍRITO SANTO': 'ES',
  }
  return map[upper] ?? ''
}

function normalizeExtracted(raw: Record<string, unknown>): ExtractedReturnData {
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  const qty = Number(raw.quantidade)
  const result: ExtractedReturnData = {
    plataforma: normalizePlatform(raw.plataforma),
    idPedido: str(raw.idPedido),
    nomeCliente: str(raw.nomeCliente),
    nomeItem: str(raw.nomeItem),
    sku: str(raw.sku),
    quantidade: Number.isFinite(qty) && qty > 0 ? Math.round(qty) : 1,
    estado: normalizeState(raw.estado),
    motivo: str(raw.motivo),
    codigoRastreio: str(raw.codigoRastreio),
    valor: str(raw.valor),
    dataPrevista: /^\d{4}-\d{2}-\d{2}$/.test(str(raw.dataPrevista))
      ? str(raw.dataPrevista)
      : '',
    observacoes: str(raw.observacoes),
    camposEncontrados: Array.isArray(raw.camposEncontrados)
      ? raw.camposEncontrados.filter((x): x is string => typeof x === 'string')
      : [],
  }

  if (result.camposEncontrados.length === 0) {
    const keys: (keyof ExtractedReturnData)[] = [
      'plataforma',
      'idPedido',
      'nomeCliente',
      'nomeItem',
      'sku',
      'estado',
      'motivo',
      'codigoRastreio',
      'valor',
      'dataPrevista',
    ]
    result.camposEncontrados = keys.filter((k) => {
      const val = result[k]
      return typeof val === 'string' && val.length > 0 && val !== 'Outro'
    })
  }

  return result
}

function extractJsonObject(text: string): Record<string, unknown> {
  const trimmed = text.trim()
  try {
    return JSON.parse(trimmed)
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
    if (fenced) {
      return JSON.parse(fenced[1].trim())
    }
    const start = trimmed.indexOf('{')
    const end = trimmed.lastIndexOf('}')
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1))
    }
    throw new Error('A IA não retornou um JSON válido. Tente novamente.')
  }
}

export async function extractFromScreenshot(
  imageDataUrls: string | string[],
  config: AiConfig,
  onProgress?: (progress: OcrProgress) => void
): Promise<ExtractedReturnData> {
  const images = (
    Array.isArray(imageDataUrls) ? imageDataUrls : [imageDataUrls]
  )
    .filter(Boolean)
    .slice(0, 2)

  if (images.length === 0) {
    throw new Error('Nenhuma imagem enviada.')
  }

  if (config.provider === 'local_ocr') {
    return extractWithLocalOcr(images, onProgress)
  }

  const apiKey = config.apiKey.trim()
  if (!apiKey) {
    throw new Error(
      'Configure sua chave de API nas Configurações ou selecione o modo OCR Local.'
    )
  }

  const resizedUrls = await Promise.all(
    images.map((url) => resizeImage(url, 1600, 0.9))
  )

  const multiNote =
    resizedUrls.length > 1
      ? '\n\nOBSERVAÇÃO: Foram enviados 2 prints em sequência da MESMA página de devolução (continuação um do outro). Combine as informações de ambas as imagens em um único JSON.'
      : ''
  const promptText = EXTRACTION_PROMPT + multiNote

  if (config.provider === 'gemini') {
    const model = config.model || 'gemini-3.5-flash-lite'
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`

    const imageParts = resizedUrls.map((url) => {
      const { mimeType, base64 } = parseDataUrl(url)
      return {
        inlineData: {
          mimeType,
          data: base64,
        },
      }
    })

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: promptText }, ...imageParts],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    })

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}))
      const msg =
        errBody?.error?.message || `Erro na API Gemini (HTTP ${res.status})`
      throw new Error(msg)
    }

    const data = await res.json()
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text
    if (!text) {
      throw new Error('Resposta vazia da API Gemini.')
    }
    return normalizeExtracted(extractJsonObject(text))
  }

  // OpenAI
  const model = config.model || 'gpt-4o-mini'
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: promptText },
            ...resizedUrls.map((url) => ({
              type: 'image_url',
              image_url: { url },
            })),
          ],
        },
      ],
    }),
  })

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}))
    const msg =
      errBody?.error?.message || `Erro na API OpenAI (HTTP ${res.status})`
    throw new Error(msg)
  }

  const data = await res.json()
  const text = data?.choices?.[0]?.message?.content
  if (!text) {
    throw new Error('Resposta vazia da API OpenAI.')
  }
  return normalizeExtracted(extractJsonObject(text))
}

export async function testAiConnection(config: AiConfig): Promise<string> {
  if (config.provider === 'local_ocr') {
    return 'OCR Local no navegador está pronto para uso (sem chave de API)!'
  }

  const apiKey = config.apiKey.trim()
  if (!apiKey) {
    throw new Error('Informe a chave de API primeiro.')
  }

  if (config.provider === 'gemini') {
    const model = config.model || 'gemini-3.5-flash-lite'
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Responda apenas: OK' }] }],
        }),
      }
    )
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err?.error?.message || `Erro HTTP ${res.status}`)
    }
    return `Conexão com Gemini (${model}) validada com sucesso!`
  }

  const model = config.model || 'gpt-4o-mini'
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      max_tokens: 5,
      messages: [{ role: 'user', content: 'Responda apenas: OK' }],
    }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err?.error?.message || `Erro HTTP ${res.status}`)
  }
  return `Conexão com OpenAI (${model}) validada com sucesso!`
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo de imagem.'))
    reader.readAsDataURL(file)
  })
}

export function resizeImage(
  dataUrl: string,
  maxWidth: number,
  quality: number
): Promise<string> {
  return new Promise((resolve) => {
    if (dataUrl.startsWith('data:image/svg+xml')) {
      resolve(dataUrl)
      return
    }
    const img = new Image()
    img.onload = () => {
      const scale = img.width > maxWidth ? maxWidth / img.width : 1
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
      resolve(canvas.toDataURL('image/jpeg', quality))
    }
    img.onerror = () => resolve(dataUrl)
    img.src = dataUrl
  })
}

export function compressImageForStorage(dataUrl: string): Promise<string> {
  return resizeImage(dataUrl, 640, 0.65)
}

export interface DemoPreset {
  id: string
  label: string
  platform: Platform
  imageDataUrl: string
  extracted: ExtractedReturnData
}

function buildSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`
}

export const DEMO_PRESETS: DemoPreset[] = [
  {
    id: 'demo-ml',
    label: 'Print Mercado Livre',
    platform: 'Mercado Livre',
    imageDataUrl: buildSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
        <rect width="640" height="400" fill="#f5f5f5"/>
        <rect width="640" height="54" fill="#FFE600"/>
        <text x="24" y="34" font-family="Arial,sans-serif" font-size="18" font-weight="700" fill="#2D3277">Mercado Livre • Central de Devoluções</text>
        <rect x="20" y="72" width="600" height="308" rx="10" fill="#ffffff" stroke="#e5e7eb"/>
        <text x="40" y="106" font-family="Arial,sans-serif" font-size="15" font-weight="700" fill="#111827">Devolução a caminho do seu endereço</text>
        <rect x="440" y="88" width="160" height="26" rx="13" fill="#FEF3C7"/>
        <text x="462" y="105" font-family="Arial,sans-serif" font-size="12" font-weight="600" fill="#92400E">Chega até 18/12</text>
        <line x1="40" y1="126" x2="600" y2="126" stroke="#f3f4f6"/>
        <text x="40" y="154" font-family="Arial,sans-serif" font-size="12" fill="#6b7280">Venda #2000010482917362 • Rastreio: MEL883920145BR</text>
        <text x="40" y="184" font-family="Arial,sans-serif" font-size="15" font-weight="600" fill="#111827">Air Fryer Digital 5,5L Inox 127V c/ Visor</text>
        <text x="40" y="206" font-family="Arial,sans-serif" font-size="13" fill="#374151">SKU: AF-DIG-55L-127V  |  Qtd: 1 unidade  |  Valor: R$ 349,90</text>
        <rect x="40" y="226" width="560" height="62" rx="8" fill="#F9FAFB" stroke="#E5E7EB"/>
        <text x="56" y="250" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="#374151">Motivo informado pelo comprador:</text>
        <text x="56" y="272" font-family="Arial,sans-serif" font-size="13" fill="#111827">Voltagem errada — "Comprei 127V mas minha casa é 220V"</text>
        <text x="40" y="320" font-family="Arial,sans-serif" font-size="13" fill="#374151">Comprador: Fernanda Alves Pereira</text>
        <text x="40" y="344" font-family="Arial,sans-serif" font-size="13" fill="#374151">Origem da devolução: Campinas - SP</text>
      </svg>
    `),
    extracted: {
      plataforma: 'Mercado Livre',
      idPedido: '2000010482917362',
      nomeCliente: 'Fernanda Alves Pereira',
      nomeItem: 'Air Fryer Digital 5,5L Inox 127V c/ Visor',
      sku: 'AF-DIG-55L-127V',
      quantidade: 1,
      estado: 'SP',
      motivo: 'Voltagem errada (comprou 127V em vez de 220V)',
      codigoRastreio: 'MEL883920145BR',
      valor: 'R$ 349,90',
      dataPrevista: '2026-12-18',
      observacoes: 'Compradora relatou que a casa é 220V. Verificar lacre original na chegada.',
      camposEncontrados: [
        'plataforma',
        'idPedido',
        'nomeCliente',
        'nomeItem',
        'sku',
        'estado',
        'motivo',
        'codigoRastreio',
        'valor',
        'dataPrevista',
      ],
    },
  },
  {
    id: 'demo-shopee',
    label: 'Print Shopee',
    platform: 'Shopee',
    imageDataUrl: buildSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
        <rect width="640" height="400" fill="#f6f6f6"/>
        <rect width="640" height="54" fill="#EE4D2D"/>
        <text x="24" y="34" font-family="Arial,sans-serif" font-size="18" font-weight="700" fill="#ffffff">Shopee Central do Vendedor • Devolução / Reembolso</text>
        <rect x="20" y="72" width="600" height="308" rx="10" fill="#ffffff" stroke="#e5e7eb"/>
        <text x="40" y="106" font-family="Arial,sans-serif" font-size="14" font-weight="700" fill="#EE4D2D">ID do Pedido: 261213X8P2Q9LM</text>
        <text x="420" y="106" font-family="Arial,sans-serif" font-size="12" fill="#6b7280">Devolução em trânsito</text>
        <line x1="40" y1="124" x2="600" y2="124" stroke="#f3f4f6"/>
        <text x="40" y="156" font-family="Arial,sans-serif" font-size="15" font-weight="600" fill="#111827">Luminária LED Mesa Touch Recarregável USB Branca</text>
        <text x="40" y="180" font-family="Arial,sans-serif" font-size="13" fill="#374151">SKU da Variação: LUM-LED-TOUCH-BR  |  Qtd: 2</text>
        <text x="40" y="204" font-family="Arial,sans-serif" font-size="13" fill="#374151">Valor do Reembolso: R$ 98,00</text>
        <rect x="40" y="224" width="560" height="60" rx="8" fill="#FFF7ED" stroke="#FED7AA"/>
        <text x="56" y="248" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="#9A3412">Motivo da Solicitação:</text>
        <text x="56" y="270" font-family="Arial,sans-serif" font-size="13" fill="#7C2D12">Produto com defeito — Uma das unidades não carrega</text>
        <text x="40" y="316" font-family="Arial,sans-serif" font-size="13" fill="#374151">Comprador: diego_mendes92 (Diego Mendes)</text>
        <text x="40" y="340" font-family="Arial,sans-serif" font-size="13" fill="#374151">Estado: Belo Horizonte / MG  •  Rastreio: BR269001827364S</text>
      </svg>
    `),
    extracted: {
      plataforma: 'Shopee',
      idPedido: '261213X8P2Q9LM',
      nomeCliente: 'Diego Mendes (diego_mendes92)',
      nomeItem: 'Luminária LED Mesa Touch Recarregável USB Branca',
      sku: 'LUM-LED-TOUCH-BR',
      quantidade: 2,
      estado: 'MG',
      motivo: 'Produto com defeito (uma unidade não carrega)',
      codigoRastreio: 'BR269001827364S',
      valor: 'R$ 98,00',
      dataPrevista: '',
      observacoes: 'Testar carregamento das 2 unidades ao receber.',
      camposEncontrados: [
        'plataforma',
        'idPedido',
        'nomeCliente',
        'nomeItem',
        'sku',
        'estado',
        'motivo',
        'codigoRastreio',
        'valor',
      ],
    },
  },
  {
    id: 'demo-tiktok',
    label: 'Print TikTok Shop',
    platform: 'TikTok Shop',
    imageDataUrl: buildSvgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
        <rect width="640" height="400" fill="#f4f4f5"/>
        <rect width="640" height="54" fill="#18181b"/>
        <text x="24" y="34" font-family="Arial,sans-serif" font-size="18" font-weight="700" fill="#ffffff">TikTok Shop Seller Center • Return Request</text>
        <rect x="20" y="72" width="600" height="308" rx="10" fill="#ffffff" stroke="#e4e4e7"/>
        <text x="40" y="106" font-family="Arial,sans-serif" font-size="14" font-weight="700" fill="#18181b">Order ID: 578192039485716201</text>
        <rect x="445" y="88" width="155" height="24" rx="12" fill="#FCE7F3"/>
        <text x="464" y="104" font-family="Arial,sans-serif" font-size="12" font-weight="600" fill="#BE185D">Awaiting receipt</text>
        <line x1="40" y1="124" x2="600" y2="124" stroke="#f4f4f5"/>
        <text x="40" y="156" font-family="Arial,sans-serif" font-size="15" font-weight="600" fill="#18181b">Sérum Facial Vitamina C 20% 30ml + Protetor Labial</text>
        <text x="40" y="180" font-family="Arial,sans-serif" font-size="13" fill="#3f3f46">Seller SKU: KIT-VITC-30ML-02  |  Qty: 1  |  R$ 64,90</text>
        <rect x="40" y="204" width="560" height="60" rx="8" fill="#F4F4F5" stroke="#E4E4E7"/>
        <text x="56" y="228" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="#27272a">Return Reason:</text>
        <text x="56" y="250" font-family="Arial,sans-serif" font-size="13" fill="#18181b">No longer needed / Mudou de ideia</text>
        <text x="40" y="298" font-family="Arial,sans-serif" font-size="13" fill="#3f3f46">Buyer: Nome oculto pela plataforma</text>
        <text x="40" y="322" font-family="Arial,sans-serif" font-size="13" fill="#3f3f46">Region: Curitiba - PR  •  Tracking: TTK449102837BR</text>
      </svg>
    `),
    extracted: {
      plataforma: 'TikTok Shop',
      idPedido: '578192039485716201',
      nomeCliente: '',
      nomeItem: 'Sérum Facial Vitamina C 20% 30ml + Protetor Labial',
      sku: 'KIT-VITC-30ML-02',
      quantidade: 1,
      estado: 'PR',
      motivo: 'Arrependimento / Mudou de ideia',
      codigoRastreio: 'TTK449102837BR',
      valor: 'R$ 64,90',
      dataPrevista: '',
      observacoes: 'Nome do comprador oculto pela plataforma. Conferir se embalagem está lacrada.',
      camposEncontrados: [
        'plataforma',
        'idPedido',
        'nomeItem',
        'sku',
        'estado',
        'motivo',
        'codigoRastreio',
        'valor',
      ],
    },
  },
]
