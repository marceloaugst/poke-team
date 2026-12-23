// Leitura da seção "Game locations" da Bulbapedia (API do MediaWiki). Usada por server/bulbapedia.ts.
// Conteúdo da Bulbapedia: CC BY-NC-SA 2.5 (https://bulbapedia.bulbagarden.net/wiki/Bulbapedia:Copyrights).
import type { BaseGameId as GameId } from './pokeapi.ts'

const API = 'https://bulbapedia.bulbagarden.net/w/api.php'
const USER_AGENT = 'pokedex-times-personal-project/1.0'

/** Cada jogo do projeto agrupa os jogos da Bulbapedia (o DLC entra com um rótulo). */
const GAME_LABELS: Record<string, { game: GameId; label: string }> = {
  Scarlet: { game: 'sv', label: '' },
  'The Hidden Treasure of Area Zero': { game: 'sv', label: 'DLC Área Zero' },
  'Legends: Z-A': { game: 'za', label: '' },
  'Mega Dimension': { game: 'za', label: 'Mega Dimension' },
}

export const pageUrl = (title: string) =>
  `https://bulbapedia.bulbagarden.net/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}`

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function query(params: Record<string, string>): Promise<any> {
  const url = `${API}?${new URLSearchParams({ format: 'json', formatversion: '2', redirects: '1', ...params })}`
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } })
    if (response.ok) return response.json()
    if (attempt === 4 || (response.status !== 429 && response.status < 500)) {
      throw new Error(`Bulbapedia respondeu ${response.status}`)
    }
    await sleep(2000 * attempt)
  }
}

/** Wikitext da seção "Game locations" da página, ou null se a página ou a seção não existir. */
export async function fetchGameLocations(title: string): Promise<{ title: string; wikitext: string } | null> {
  const sections = await query({ action: 'parse', page: title, prop: 'sections' })
  if (sections.error) return null
  const section = sections.parse.sections.find((s: { line: string }) => s.line === 'Game locations')
  if (!section) return null
  const page = await query({ action: 'parse', page: title, prop: 'wikitext', section: section.index })
  return { title: page.parse.title, wikitext: page.parse.wikitext }
}

/** Divide por "|" só no nível de cima: ignora os que estão dentro de [[ ]] ou {{ }}. */
export function splitParams(text: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < text.length; i++) {
    const two = text.slice(i, i + 2)
    if (two === '{{' || two === '[[') { depth++; i++ }
    else if (two === '}}' || two === ']]') { depth--; i++ }
    else if (text[i] === '|' && depth === 0) { parts.push(text.slice(start, i)); start = i + 1 }
  }
  parts.push(text.slice(start))
  return parts
}

/** Texto de wiki → texto simples. */
export function cleanWikitext(text: string): string {
  let out = text
  // templates: fica o último argumento ({{DL|página|Pikachu|2★}} → 2★); os de dentro primeiro
  for (let guard = 0; guard < 10 && out.includes('{{'); guard++) {
    out = out.replace(/\{\{([^{}]*)\}\}/g, (_, inner: string) => {
      const [name, ...rest] = splitParams(inner)
      const args = rest.filter((a) => !/^[a-z0-9]+=/i.test(a.trim()))
      // {{sup/s|S}} é um marcador de versão: fica entre parênteses para não colar na palavra anterior
      if (/^sup\//i.test(name.trim())) return args.at(-1) ? ` (${args.at(-1)})` : ''
      return args.at(-1) ?? ''
    })
  }
  return out
    .replace(/<ref[^>]*>.*?<\/ref>/gs, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<sup>(.*?)<\/sup>/gis, ' ($1)')
    .replace(/<[^>]+>/g, '')
    .replace(/\[\[(?:File|Image):[^\]]*\]\]/gi, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/'{2,}/g, '')
    .replaceAll('&nbsp;', ' ')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
}

/** Lê os templates {{Availability/Entry…}} de Scarlet/Violet e Legends Z-A (com DLCs). */
export function parseAvailability(wikitext: string): Partial<Record<GameId, string>> {
  const lines: Record<GameId, string[]> = { sv: [], za: [] }
  let from = 0
  for (;;) {
    const start = wikitext.indexOf('{{Availability/Entry', from)
    if (start === -1) break
    let depth = 0
    let end = start
    for (; end < wikitext.length; end++) {
      const two = wikitext.slice(end, end + 2)
      if (two === '{{') { depth++; end++ }
      else if (two === '}}' && --depth === 0) break
      else if (two === '}}') end++
    }
    from = end
    const params = splitParams(wikitext.slice(start + 2, end)).slice(1)
    const value = (key: string) => params.find((p) => p.startsWith(`${key}=`))?.slice(key.length + 1).trim()
    const entry = GAME_LABELS[value('v') ?? '']
    const area = cleanWikitext(value('area') ?? '')
    if (!entry || !area) continue
    lines[entry.game].push(entry.label ? `${entry.label}: ${area}` : area)
  }
  const result: Partial<Record<GameId, string>> = {}
  for (const game of ['sv', 'za'] as const) {
    if (lines[game].length) result[game] = lines[game].join('\n')
  }
  return result
}

// ---------- Itens ----------

export interface Item {
  name: string
  title: string
  pocket: string
  locations: Partial<Record<GameId, string>>
}

/** Categorias da lista da Bulbapedia que entram no app (TMs, materiais e piquenique têm páginas de outro formato). */
const POCKETS: Record<string, string> = {
  'Poké Balls': 'Poké Bolas',
  Medicine: 'Remédios',
  Medicines: 'Remédios',
  'Battle Items': 'Itens de batalha',
  'Other Items': 'Outros itens',
  Berries: 'Berries',
  'Mega Stones': 'Mega Stones',
  Treasures: 'Tesouros',
  'Key Items': 'Itens-chave',
}

/** Abreviações de jogo da geração IX nas tabelas de aquisição. */
const ACQUISITION_GAMES: Record<string, { game: GameId; label: string }> = {
  SV: { game: 'sv', label: '' },
  TM: { game: 'sv', label: 'DLC Máscara Turquesa' },
  ID: { game: 'sv', label: 'DLC Disco Índigo' },
  ZA: { game: 'za', label: '' },
  MD: { game: 'za', label: 'Mega Dimension' },
}

/** Itens de Scarlet/Violet e Z-A da lista "by index number in Generation IX" (sem repetidos). */
export async function fetchItemIndex(): Promise<{ name: string; title: string; pocket: string }[]> {
  const page = await query({
    action: 'parse',
    page: 'List of items by index number in Generation IX',
    prop: 'wikitext',
    section: '1',
  })
  const items = new Map<string, { name: string; title: string; pocket: string }>()
  for (const line of page.parse.wikitext.split('\n')) {
    if (!line.startsWith('{{hexlist|') || !line.endsWith('}}')) continue
    const params = splitParams(line.slice(2, -2)).slice(1)
    const named = (key: string) => params.find((p) => p.startsWith(`${key}=`))?.slice(key.length + 1).trim()
    const pocket = POCKETS[named('7') ?? '']
    if (!pocket || !['SV', 'ZA'].includes(named('game') ?? '')) continue
    const [title, shown] = params[0].split('{{!}}')
    const name = (shown ?? title).trim()
    if (!items.has(name)) items.set(name, { name, title: title.trim(), pocket })
  }
  return [...items.values()]
}

/** Wikitext completo de várias páginas de uma vez (até 50). Devolve por título pedido; falta = não existe. */
export async function fetchPages(titles: string[]): Promise<Map<string, string>> {
  const data = await query({
    action: 'query',
    prop: 'revisions',
    rvprop: 'content',
    rvslots: 'main',
    titles: titles.join('|'),
  })
  const renamed = new Map<string, string>()
  for (const { from, to } of [...(data.query.normalized ?? []), ...(data.query.redirects ?? [])]) renamed.set(from, to)
  const content = new Map<string, string>()
  for (const page of data.query.pages) {
    const text = page.revisions?.[0]?.slots?.main?.content
    if (text) content.set(page.title, text)
  }
  const result = new Map<string, string>()
  for (const title of titles) {
    let final = title
    for (let hops = 0; hops < 3 && renamed.has(final); hops++) final = renamed.get(final)!
    const text = content.get(final)
    if (text) result.set(title, text)
  }
  return result
}

/** Lê a tabela "Acquisition" da página de um item: só as linhas de Scarlet/Violet e Legends Z-A. */
export function parseItemAcquisition(wikitext: string): Partial<Record<GameId, string>> {
  const heading = /^(=+)\s*Acquisition\s*=+\s*$/m.exec(wikitext)
  if (!heading) return {}
  const rest = wikitext.slice(heading.index + heading[0].length)
  // só a tabela de aquisição: termina no próximo título (Distribution etc. têm outra tabela)
  const next = rest.search(/^=+[^=\n]+=+\s*$/m)
  const body = next === -1 ? rest : rest.slice(0, next)

  const lines: Record<GameId, string[]> = { sv: [], za: [] }
  for (const row of body.split(/^\|-.*$/m).slice(1)) {
    const cells: string[] = []
    for (const line of row.split('\n')) {
      if (line.startsWith('|}') || line.startsWith('{|')) continue
      if (line.startsWith('|')) cells.push(line.slice(1))
      else if (cells.length) cells[cells.length - 1] += `\n${line}`
    }
    if (cells.length < 2) continue
    const codes = [...cells[0].matchAll(/\{\{gameabbrev9\|(\w+)\}\}/g)].map((m) => m[1])
    const entries = codes.map((c) => ACQUISITION_GAMES[c]).filter(Boolean)
    if (!entries.length) continue
    // um rótulo de DLC vale mais que "SV" sozinho
    const entry = entries.find((e) => e.label) ?? entries[0]
    const text = cleanWikitext(
      cells.slice(1).map((c) => c.replace(/^\s*(?:rowspan|colspan|style|class)=[^|]*\|/, '')).filter((c) => c.trim()).join('\n'),
    )
    if (text) lines[entry.game].push(entry.label ? `${entry.label}: ${text}` : text)
  }
  const result: Partial<Record<GameId, string>> = {}
  for (const game of ['sv', 'za'] as const) {
    if (lines[game].length) result[game] = lines[game].join('\n')
  }
  return result
}
