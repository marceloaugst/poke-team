// Rotas (Áreas) de Paldea e líderes de Ginásio a partir do wikitext da Bulbapedia.
import { cleanWikitext, splitParams } from './bulbapedia.ts'

export interface WildEntry {
  dex: number
  name: string
  form: string
  types: string[]
  biome: string // código do bioma na Bulbapedia (P, Fo, L...)
  levels: string
  /** chance em % (a Bulbapedia dá um valor por horário; "all" vale para o dia todo) */
  rate: { all?: number; morning?: number; day?: number; evening?: number; night?: number; base?: number }
  scarlet: boolean
  violet: boolean
}

export interface FixedEntry {
  dex: number
  name: string
  form: string
  types: string[]
  where: string
  levels: string
  respawns: string
  /** tipo Tera do encontro (seção "Terastallized encounters") */
  tera: string
  scarlet: boolean
  violet: boolean
}

export interface PartyMember {
  dex: number
  name: string
  level: number
  types: string[]
  tera: string
  ability: string
  moves: string[]
  gender: string
}

export interface SpecialEntry extends PartyMember {
  note: string
}

export interface RouteItem {
  name: string
  qty: number
  note: string
  hidden: boolean
  scarlet: boolean
  violet: boolean
}

/** texto da seção "==Nome==" (até o próximo título de nível 2) */
export function section(raw: string, title: string): string {
  const wikitext = raw.replace(/<!--[\s\S]*?-->/g, '') // títulos comentados não contam
  const match = new RegExp(`^==\\s*${title}\\s*==\\s*$`, 'm').exec(wikitext)
  if (!match) return ''
  const rest = wikitext.slice(match.index + match[0].length)
  const next = /^==[^=]/m.exec(rest)
  return next ? rest.slice(0, next.index) : rest
}

/** templates "{{nome|...}}" com chaves balanceadas, em qualquer número de linhas */
export function templates(text: string, name: string): string[] {
  const out: string[] = []
  const start = new RegExp(`\\{\\{\\s*${name}\\s*(?=[|\\n}])`, 'gi')
  for (let m = start.exec(text); m; m = start.exec(text)) {
    let depth = 0
    let i = m.index
    for (; i < text.length; i++) {
      if (text.startsWith('{{', i)) { depth++; i++ }
      else if (text.startsWith('}}', i)) { depth--; i++; if (depth === 0) break }
    }
    out.push(text.slice(m.index + 2, i - 1))
    start.lastIndex = i
  }
  return out
}

export const kv = (parts: string[]): { named: Record<string, string>; positional: string[] } => {
  const named: Record<string, string> = {}
  const positional: string[] = []
  for (const raw of parts) {
    const eq = /^\s*([A-Za-z0-9_]+)\s*=([\s\S]*)$/.exec(raw)
    if (eq) named[eq[1].toLowerCase()] = eq[2].trim()
    else positional.push(raw.trim())
  }
  return { named, positional }
}

const cap = (type: string | undefined) => (type ? type.charAt(0).toUpperCase() + type.slice(1).toLowerCase() : '')
const typesOf = (named: Record<string, string>) => [named.type1, named.type2].filter(Boolean).map(cap)
const dexOf = (raw: string) => Number.parseInt(raw, 10) || 0
const yes = (raw: string | undefined) => (raw ?? 'yes').toLowerCase() !== 'no'

/** tabela "==Pokémon==": uma linha por Pokémon e bioma */
export function parseWild(wikitext: string): WildEntry[] {
  const body = section(wikitext, 'Pok[ée]mon')
  const result: WildEntry[] = []
  let biome = ''
  for (const line of body.split('\n')) {
    const div = /^\{\{Catch\/div\/9\|([^}|]+)/.exec(line.trim())
    if (div) { biome = div[1].trim(); continue }
    if (!/^\{\{Catch\/entry9\|/.test(line.trim())) continue
    const inner = line.trim().replace(/^\{\{/, '').replace(/\}\}$/, '')
    const { named, positional } = kv(splitParams(inner).slice(1))
    const [dex, name, sc, v, levels, base] = positional
    if (!name) continue
    const num = (key: string) => (named[key] !== undefined && named[key] !== '' ? Number(named[key]) : undefined)
    const rate: WildEntry['rate'] = {
      all: num('all'), morning: num('morning'), day: num('day'), evening: num('evening'), night: num('night'),
      base: base !== undefined && /^\d+(\.\d+)?$/.test(base) ? Number(base) : undefined,
    }
    for (const k of Object.keys(rate) as (keyof WildEntry['rate'])[]) if (rate[k] === undefined || Number.isNaN(rate[k])) delete rate[k]
    result.push({
      dex: dexOf(dex), name: cleanWikitext(name), form: cleanWikitext(named.form ?? '').replace(/\u00a0| /g, ' ').replace(/&#8209;/g, '-'),
      types: typesOf(named), biome, levels: levels ?? '', rate, scarlet: yes(sc), violet: yes(v),
    })
  }
  return result
}

export function parseFixed(wikitext: string, title = 'Fixed encounters'): FixedEntry[] {
  const body = section(wikitext, title)
  const result: FixedEntry[] = []
  for (const inner of templates(body, 'Catch/entry9/special')) {
    const { named, positional } = kv(splitParams(inner).slice(1))
    const [dex, name, sc, v, where, levels, respawns] = positional
    if (!name) continue
    result.push({
      dex: dexOf(dex), name: cleanWikitext(name), form: cleanWikitext(named.form ?? ''), types: typesOf(named),
      where: cleanWikitext(where ?? ''),
      levels: (levels ?? '').replace(/\[\[[^\]]*\]\]/g, '').trim(),
      respawns: cleanWikitext(respawns ?? ''),
      tera: cap(/TeraGem_([A-Za-z]+)/i.exec(levels ?? '')?.[1]),
      scarlet: yes(sc), violet: yes(v),
    })
  }
  return result
}

/** Pokémon Terastalizados fixos no mundo */
export const parseTera = (wikitext: string) => parseFixed(wikitext, 'Terastallized encounters')

/** "14", ou um por dificuldade: "{{tt|10|Easy Mode}}/{{tt|11|Normal Mode}}" (vale o Normal) */
const levelOf = (raw = '') => Number(/\{\{tt\|(\d+)\|Normal/.exec(raw)?.[1] ?? /\d+/.exec(raw)?.[0] ?? 0)

/** {{Pokémon|...}} de times e de encontros especiais */
export function parsePartyMembers(text: string): PartyMember[] {
  return templates(text, 'Pok[ée]mon').map((inner) => {
    const { named } = kv(splitParams(inner).slice(1))
    const moves = [named.move1, named.move2, named.move3, named.move4].filter(Boolean).map((m) => cleanWikitext(m))
    return {
      dex: dexOf(named.ndex ?? ''), name: cleanWikitext(named.pokemon ?? ''), level: levelOf(named.level),
      types: typesOf(named), tera: cap(named.tera), ability: cleanWikitext(named.ability ?? ''), moves, gender: named.gender ?? '',
    }
  }).filter((p) => p.name)
}

export function parseSpecial(wikitext: string): SpecialEntry[] {
  const body = section(wikitext, 'Special encounters')
  const result: SpecialEntry[] = []
  let cursor = 0
  for (const member of parsePartyMembers(body)) {
    const at = body.search(new RegExp(`\\|\\s*pokemon\\s*=\\s*${member.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'))
    const upto = at < 0 ? body.length : body.lastIndexOf('{{', at)
    const note = cleanWikitext(body.slice(cursor, Math.max(cursor, upto)).replace(/^=+[^=\n]+=+[ \t]*$/gm, '').replace(/\[\[File:[^\]]*\]\]/gi, '').replace(/\{\{Shiny\}\}/gi, 'shiny'))
      .replace(/\s+/g, ' ').trim().slice(0, 300)
    if (at >= 0) {
      // pula o {{Pokémon ...}} inteiro, senão o texto dele vira a nota do próximo
      let depth = 0, end = upto
      for (; end < body.length; end++) {
        if (body.startsWith('{{', end)) { depth++; end++ } else if (body.startsWith('}}', end)) { depth--; end++; if (depth <= 0) { end++; break } }
      }
      cursor = end
    }
    result.push({ ...member, note })
  }
  return result
}

/** "==Items==": regulares e ocultos, com a descrição de onde achar */
export function parseItems(wikitext: string): RouteItem[] {
  const body = section(wikitext, 'Items')
  const result: RouteItem[] = []
  // cada {{itemlist|...}} fica sob um "===Hidden items===" ou não
  const hiddenAt = body.search(/^===\s*Hidden items\s*===/m)
  for (const block of templates(body, 'itemlist')) {
    const position = body.indexOf(block)
    const parts = splitParams(block).slice(1)
    const { named, positional } = kv(parts)
    // {{TM|047|Endure}} → "TM047 Endure" (o texto limpo ficaria só com o golpe)
    const display = cleanWikitext((named.display ?? '').replace(/\{\{TM\|(\d+)\|([^}]*)\}\}/gi, 'TM$1 $2'))
    if (!display) continue
    const qty = /[×x]\s*(\d+)\s*$/.exec(display)
    const note = cleanWikitext(positional.slice(1).join(' | ').replace(/\n\s*\*\s*/g, '; ').replace(/^\s*\*\s*/, ''))
      .replace(/\s+/g, ' ').trim()
    result.push({
      name: display.replace(/\s*[×x]\s*\d+\s*$/, '').trim(),
      qty: qty ? Number(qty[1]) : 1,
      note,
      hidden: hiddenAt >= 0 && position > hiddenAt,
      scarlet: yes(named.sc), violet: yes(named.v),
    })
  }
  return result
}

/** time do ginásio: os Pokémon da seção "Gym battle" (sem revanche) */
export function parseGymTeam(wikitext: string): PartyMember[] {
  const match = /^====\s*Gym battle\s*====\s*$/m.exec(wikitext)
  if (!match) return []
  const rest = wikitext.slice(match.index + match[0].length)
  const next = /^====?[^=]/m.exec(rest)
  return parsePartyMembers(next ? rest.slice(0, next.index) : rest)
}

// ---- Legends: Z-A (zonas selvagens de Lumiose City) ----

export interface ZaWild {
  dex: number
  name: string
  form: string
  types: string[]
  levels: string
  alpha: boolean
  /** "Only during Main Mission 40", "Alpha Pokémon"…; vazio = aparece normalmente */
  group: string
  day: boolean
  night: boolean
  weather: { clear: boolean; sun: boolean; cloudy: boolean; rain: boolean; fog: boolean }
}

const mark = (raw: string | undefined) => Boolean(raw && raw.trim())

/** "==Pokémon==" de uma zona selvagem. A Bulbapedia não dá % para Z-A: só horário e clima em que aparece. */
export function parseWildZone(wikitext: string): ZaWild[] {
  const result: ZaWild[] = []
  let group = ''
  for (const line of section(wikitext, 'Pok[ée]mon').split('\n')) {
    const text = line.trim()
    if (/^\{\{Catch\/div\|/.test(text)) {
      const inner = splitParams(text.replace(/^\{\{/, '').replace(/\}\}$/, ''))
      group = cleanWikitext(inner.slice(2).join('|')).replace(/\s+/g, ' ').trim()
      continue
    }
    if (!/^\{\{Catch\/entryza\|/.test(text)) continue
    const { named, positional } = kv(splitParams(text.replace(/^\{\{/, '').replace(/\}\}$/, '')).slice(1))
    const [dex, name, levels, all, day, night, allWeather, clear, sun, cloudy, rain, fog] = positional
    if (!name) continue
    const everyTime = mark(all)
    const everyWeather = mark(allWeather)
    result.push({
      dex: dexOf(dex), name: cleanWikitext(name), form: cleanWikitext(named.form ?? ''), types: typesOf(named),
      levels: levels ?? '', alpha: named.alpha === 'yes', group: /^Alpha Pok/i.test(group) ? '' : group,
      day: everyTime || mark(day), night: everyTime || mark(night),
      weather: {
        clear: everyWeather || mark(clear), sun: everyWeather || mark(sun), cloudy: everyWeather || mark(cloudy),
        rain: everyWeather || mark(rain), fog: everyWeather || mark(fog),
      },
    })
  }
  return result
}

/** distrito da zona ("Bleu District") a partir do infobox */
export function zoneDistrict(wikitext: string): string {
  const location = /\|\s*location\s*=([^\n]*)/.exec(wikitext)?.[1] ?? ''
  return /\[\[([A-Za-zé]+) District/.exec(location)?.[1] ?? /\[\[([^\]|]+)/.exec(location)?.[1] ?? ''
}

// ---- Legends: Z-A Royale ----

export interface Opponent {
  className: string
  location: string
  prize: string
  team: PartyMember[]
}

/** linhas da tabela "Promotion matches": rank, adversário e dinheiro da promoção */
export function parseRoyaleRanks(wikitext: string): { rank: string; names: string[]; reward: string }[] {
  const body = section(wikitext, 'Promotion matches')
  return body.split(/^\|-\s*$/m).flatMap((row) => {
    const rank = /'''([A-Z?]{1,3})'''/.exec(row)?.[1]
    if (!rank) return []
    const names = [...row.matchAll(/\[\[([^\]|:]+)(?:\|[^\]]*)?\]\]/g)].map((m) => m[1]).filter((n) => !/^(File|Quasartico|Team )/i.test(n))
    const reward = /\{\{PDollar\}\}([\d,]+)/.exec(row)?.[1] ?? ''
    return [{ rank, names, reward }]
  })
}

/** as batalhas da seção "Pokémon" de um adversário ("====Nome====" + time) */
function battles(wikitext: string): Opponent[] {
  const body = section(wikitext, 'In the core series games')
  const start = /^===\s*Pok[ée]mon\s*===\s*$/m.exec(body)
  if (!start) return []
  const rest = body.slice(start.index + start[0].length)
  const parts = rest.split(/^====[^=\n]+====\s*$/m).slice(1)
  return parts.flatMap((text) => {
    const party = templates(text, 'Party')[0]
    const { named } = kv(party ? splitParams(party).slice(1) : [])
    const team = parsePartyMembers(text)
    if (!team.length) return []
    return [{
      className: cleanWikitext(named.class2 ?? named.class ?? '').replace(/^the\s+/i, ''),
      location: cleanWikitext(named.location ?? ''),
      prize: cleanWikitext(named.prize ?? '').replace(/^\$/, ''),
      team,
    }]
  })
}

/** a batalha do Royale: a que paga o prêmio da tabela; sem coincidência, a primeira */
export function parseOpponent(wikitext: string, reward = ''): Opponent | null {
  const list = battles(wikitext)
  return list.find((b) => reward && b.prize === reward) ?? list[0] ?? null
}
