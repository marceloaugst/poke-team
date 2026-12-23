// Importação de um jogo (botão "Importar"): quatro passos, cada um numa requisição.
// Pokédex e encontros vêm da PokéAPI; itens e times de líder, da Bulbapedia.
import type pg from 'pg'
import { cleanWikitext, fetchPages, splitParams } from '../shared/bulbapedia.ts'
import { kv, parsePartyMembers, templates } from '../shared/bulbapedia-routes.ts'
import { IMPORTABLE, type ImportedGameId, type ImportStep } from '../shared/imports.ts'
import { fetchTypes } from '../shared/pokeapi.ts'

const API = 'https://pokeapi.co/api/v2'
const SPRITES = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites'

export interface ImportedData {
  dex?: { id: number; name: string; types: string[] }[]
  routes?: ImportedRoute[]
  items?: { name: string; pocket: string; sprite: string; url: string; location: string }[]
  gyms?: ImportedGym[]
}

export interface ImportedRoute {
  id: string
  name: string
  /** título da página na Bulbapedia */
  page: string
  wild: { dex: number; name: string; form: string; types: string[]; biome: string; levels: string; rate: { all?: number }; /** chance em cada andar, quando muda de um para outro */ floors?: string; scarlet: boolean; violet: boolean }[]
  items: { name: string; qty: number; note: string; hidden: boolean; scarlet: boolean; violet: boolean; sprite: string | null }[]
}

export interface ImportedGym {
  id: string
  order: number
  town: string
  leader: string
  type: string
  team: ReturnType<typeof parsePartyMembers>
}

async function getJson<T>(url: string): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url.startsWith('http') ? url : `${API}/${url}`).catch(() => null)
    if (response?.ok) return response.json() as Promise<T>
    if (attempt === 3) throw new Error(`PokéAPI não respondeu em ${url}`)
    await new Promise((resolve) => setTimeout(resolve, 800 * attempt))
  }
}

/** como Promise.all, mas poucas requisições por vez */
async function mapLimit<T, R>(list: T[], run: (item: T) => Promise<R>, limit = 12): Promise<R[]> {
  const result: R[] = []
  for (let i = 0; i < list.length; i += limit) result.push(...await Promise.all(list.slice(i, i + limit).map(run)))
  return result
}

const idFromUrl = (url: string) => Number(url.split('/').filter(Boolean).pop())
const title = (slug: string) => slug.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ')
const wikiUrl = (page: string) => `https://bulbapedia.bulbagarden.net/wiki/${encodeURIComponent(page.replaceAll(' ', '_'))}`

async function wikiPages(titles: string[]) {
  const pages = new Map<string, string>()
  for (let i = 0; i < titles.length; i += 20) for (const [k, v] of await fetchPages(titles.slice(i, i + 20))) pages.set(k, v)
  return pages
}

async function loadDex(game: ImportedGameId) {
  const [dexes, types] = await Promise.all([
    Promise.all(IMPORTABLE[game].pokedexes.map((name) =>
      getJson<{ pokemon_entries: { pokemon_species: { name: string; url: string } }[] }>(`pokedex/${name}`))),
    fetchTypes(),
  ])
  const all = new Map(dexes.flatMap((d) => d.pokemon_entries).map(({ pokemon_species: s }) => {
    const id = idFromUrl(s.url)
    return [id, { id, name: title(s.name), types: (types.get(id) ?? []).filter(Boolean) }]
  }))
  return [...all.values()].sort((a, b) => a.id - b.id)
}

/** métodos em que "chance de aparecer" não faz sentido */
const NO_CHANCE = ['Presente', 'Ovo de presente', 'Encontro único', 'Troca com personagem']

const METHODS: Record<string, string> = {
  walk: 'Andando', surf: 'Surfando', 'old-rod': 'Vara velha', 'good-rod': 'Vara boa', 'super-rod': 'Super vara',
  'rock-smash': 'Quebrando pedras', gift: 'Presente', 'gift-egg': 'Ovo de presente', 'only-one': 'Encontro único',
  'pokeflute': 'Com a Poké Flauta', 'npc-trade': 'Troca com personagem', 'seaweed': 'Mergulhando', 'roaming-grass': 'Vagando pelo mapa', 'roaming-water': 'Vagando pelo mapa',
}

// páginas da Bulbapedia cujo título não é o nome em inglês da PokéAPI
const PAGE_NAMES: Record<string, string> = {
  ...Object.fromEntries(['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos'].map((r) => [`${r}:Victory Road`, `Victory Road (${title(r)})`])),
  'kanto:Safari Zone': 'Kanto Safari Zone', 'hoenn:Safari Zone': 'Hoenn Safari Zone', 'johto:Safari Zone': 'Johto Safari Zone',
}

const WATER: Record<string, string> = { Surfing: 'Surfando', Fishing: 'Pescando' }

/** tabelas {{Catch/entry7|…}}, entry8, entrybdsp e entryla das páginas de local */
export function wikiEncounters(wikitext: string, { template, column }: { template: string; column: 0 | 1 | null }): ImportedRoute['wild'] {
  const found = new Map<string, ImportedRoute['wild'][number]>()
  let water = ''
  let area = ''
  for (const raw of wikitext.split('\n')) {
    const line = raw.trim()
    const parts = line.startsWith('{{') ? splitParams(line.replace(/^\{\{/, '').replace(/\}\}$/, '')) : []
    const name = parts[0]?.trim().toLowerCase()
    if (name === 'catch/div') {
      const label = cleanWikitext(parts.at(-1) ?? '')
      water = parts[1]?.trim() === 'water' ? WATER[label] ?? label : ''
      area = water ? '' : label
      continue
    }
    if (name !== template.toLowerCase()) continue
    const { named, positional } = kv(parts.slice(1))
    const [dex, mon] = positional
    if (!mon || !Number.parseInt(dex, 10) || (column !== null && positional[2 + column] !== 'yes')) continue
    const arceus = column === null
    const method = positional[4]
    const biome = water || (arceus ? area || 'Andando' : method === 'Grass' ? 'Na grama' : method || 'Andando')
    const levels = cleanWikitext((arceus ? positional[2] || positional[3] : positional[5]) ?? '')
    // há um valor por horário ou clima: fica o maior
    const rates = [...(arceus ? [] : positional.slice(6)), ...['all', 'morning', 'day', 'night', 'clear', 'sun', 'cloudy', 'rain', 'thunderstorm', 'snow', 'blizzard', 'sandstorm', 'fog'].map((k) => named[k])]
      .flatMap((v) => /^([\d.]+)%$/.exec(v?.trim() ?? '')?.[1] ?? []).map(Number).filter((n) => n > 0)
    const form = cleanWikitext(named.form ?? '')
    const key = `${biome}:${dex}:${form}`
    const previous = found.get(key)
    const all = Math.max(previous?.rate.all ?? 0, ...rates)
    const numbers = [previous?.levels, levels].join(' ').match(/\d+/g)?.map(Number) ?? []
    const [min, max] = [Math.min(...numbers), Math.max(...numbers)]
    found.set(key, {
      dex: Number.parseInt(dex, 10), name: cleanWikitext(mon), form, biome,
      types: [named.type1, named.type2].filter(Boolean).map(title),
      levels: numbers.length ? (min === max ? String(min) : `${min}-${max}`) : '?',
      rate: all ? { all } : {}, scarlet: true, violet: true,
    })
  }
  return [...found.values()]
}

interface LocationResponse {
  name: string
  names: { name: string; language: { name: string } }[]
  areas: { url: string }[]
}
interface AreaResponse {
  name: string
  pokemon_encounters: {
    pokemon: { name: string; url: string }
    version_details: {
      version: { name: string }
      encounter_details: { min_level: number; max_level: number; chance: number; method: { name: string }; condition_values: { name: string }[] }[]
    }[]
  }[]
}

async function loadRoutes(game: ImportedGameId, dex: NonNullable<ImportedData['dex']>): Promise<ImportedRoute[]> {
  const { wiki } = IMPORTABLE[game]
  const regions = await Promise.all(IMPORTABLE[game].regions.map(async (region) =>
    (await getJson<{ locations: { url: string }[] }>(`region/${region}`)).locations.map((l) => ({ ...l, region }))))
  const types = new Map(dex.map((p) => [p.id, p.types]))
  // quem não é da Pokédex regional (pós-jogo) precisa dos tipos também
  const allTypes = wiki ? new Map<number, string[]>() : await fetchTypes()

  const routes = await mapLimit(regions.flat(), async ({ url, region }) => {
    const location = await getJson<LocationResponse>(url)
    const english = location.names.find((n) => n.language.name === 'en')?.name ?? title(location.name.replace(`${region}-`, ''))
    const number = /route-(\d+)$/.exec(location.name)?.[1]
    const found = new Map<string, { dex: number; name: string; method: string; min: number; max: number; chance: number }>()
    const areas = wiki ? [] : await Promise.all(location.areas.map((a) => getJson<AreaResponse>(a.url)))
    const floors = new Map<string, [string, number][]>()
    for (const area of areas) {
      // a chance é por área: com vários andares, vale a maior
      const chances = new Map<string, number>()
      for (const { pokemon, version_details } of area.pokemon_encounters) {
        for (const detail of version_details) {
          if (detail.version.name !== game) continue
          for (const e of detail.encounter_details) {
            const id = idFromUrl(pokemon.url)
            const method = METHODS[e.method.name] ?? title(e.method.name)
            const key = `${method}:${id}`
            const entry = found.get(key) ?? { dex: id, name: title(pokemon.name), method, min: e.min_level, max: e.max_level, chance: 0 }
            entry.min = Math.min(entry.min, e.min_level)
            entry.max = Math.max(entry.max, e.max_level)
            chances.set(key, (chances.get(key) ?? 0) + e.chance)
            found.set(key, entry)
          }
        }
      }
      const floor = area.name.replace(location.name, '').replace(/^-/, '').replace(/-/g, ' ').toUpperCase() || 'ENTRADA'
      for (const [key, chance] of chances) {
        found.get(key)!.chance = Math.max(found.get(key)!.chance, Math.min(100, chance))
        floors.set(key, [...(floors.get(key) ?? []), [floor, Math.min(100, chance)]])
      }
    }
    const name = number ? `Rota ${number}` : english
    const page = number ? `${title(region)} Route ${number}` : PAGE_NAMES[`${region}:${english}`] ?? english
    return {
      sort: number ? Number(number) : 1000,
      id: `${game}:${location.name}`,
      name,
      page,
      items: [],
      wild: [...found].map(([key, e]): ImportedRoute['wild'][number] => ({
        floors: areas.length > 1 && !NO_CHANCE.includes(e.method)
          ? floors.get(key)!.map(([floor, chance]) => `${floor} ${chance}%`).join(', ')
          : undefined,
        dex: e.dex, name: e.name, form: '', biome: e.method,
        types: (types.get(e.dex) ?? allTypes.get(e.dex) ?? []).filter(Boolean).map(title),
        levels: e.min === e.max ? String(e.min) : `${e.min}-${e.max}`,
        rate: NO_CHANCE.includes(e.method) ? {} : { all: e.chance }, scarlet: true, violet: true,
      })),
    }
  })
  if (wiki) {
    const pages = await wikiPages([...new Set(routes.map((r) => r.page))])
    for (const route of routes) route.wild = wikiEncounters(pages.get(route.page) ?? '', wiki)
  }
  // a PokéAPI divide alguns lugares em dois (ex.: Victory Road): vira um só
  const byName = new Map<string, (typeof routes)[number]>()
  for (const route of routes) {
    const same = byName.get(route.name)
    if (!same) byName.set(route.name, route)
    else same.wild.push(...route.wild.filter((w) => !same.wild.some((s) => s.dex === w.dex && s.biome === w.biome)))
  }
  return [...byName.values()].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name)).map(({ sort: _, ...route }) => route)
}

const pocketOf = (name: string) =>
  /^(TM|HM)/.test(name) ? 'TMs e HMs' : /Ball$/.test(name) ? 'Pokébolas' : /Berry$/.test(name) ? 'Berries' : 'Itens'

/** {{Itemlist|nome|onde|FR=yes|display=…}} do jogo pedido */
function pageItems(wikitext: string, key: string) {
  return templates(wikitext.replace(/<!--[\s\S]*?-->/g, ''), 'itemlist').flatMap((block) => {
    const { named, positional } = kv(splitParams(block).slice(1))
    if (named[key.toLowerCase()] !== 'yes') return []
    const [rawName, ...where] = positional
    const internal = rawName?.replace(/\s+(BDSP|LA|SwSh|SM|USUM|VI|VII|VIII)$/, '')
    const display = cleanWikitext((named.display ?? internal ?? '').replace(/\{\{(TM|HM)\|(\d+)\|([^}]*)\}\}/gi, '$1$2 $3'))
    const quantity = /[×x]\s*(\d+)\s*$/.exec(display)
    const clean = display.replace(/[\s-]*\{\{.*$/s, '').replace(/\s*[×x]\s*\d+\s*$/, '').trim()
    if (!clean) return []
    const note = cleanWikitext(where.join(' | ').replace(/\n\s*\*\s*/g, '; ')).replace(/\s+/g, ' ').trim()
    // o 1º parâmetro é o nome do sprite; "None" marca presentes que não são um item da mochila
    const base = !internal || internal === 'None' ? clean : internal
    const slug = base.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    return [{
      // TM/HM: o nome com número e golpe; o resto, o nome atual do item
      name: /^(TM|HM)\d/.test(clean) || internal === 'None' || internal.includes('{{') ? clean : internal,
      qty: quantity ? Number(quantity[1]) : 1,
      note,
      hidden: /hidden/i.test(note),
      sprite: `${SPRITES}/items/${slug}.png`,
    }]
  })
}

async function loadItems(game: ImportedGameId, routes: ImportedRoute[]) {
  const pages = await wikiPages(routes.map((r) => r.page))
  const items = new Map<string, { name: string; pocket: string; sprite: string; url: string; places: string[] }>()
  const updated = routes.map((route) => {
    const found = pageItems(pages.get(route.page) ?? '', IMPORTABLE[game].itemKey)
    for (const item of found) {
      const entry = items.get(item.name) ?? { name: item.name, pocket: pocketOf(item.name), sprite: item.sprite, url: wikiUrl(item.name), places: [] }
      entry.places.push(`${route.name}: ${item.note || 'sem descrição'}`)
      items.set(item.name, entry)
    }
    return { ...route, items: found.map((i) => ({ ...i, scarlet: true, violet: true })) }
  })
  return {
    routes: updated,
    items: [...items.values()].map(({ places, ...item }) => ({ ...item, location: places.join('\n') })),
  }
}

/** a primeira batalha do líder neste jogo (as seguintes são revanches) */
export function leaderTeam(wikitext: string, partyKeys: string[], leader: string) {
  const battles = wikitext.split(/(?=\{\{Party\s*\n)/).flatMap((block) => {
    const header = block.slice(0, block.indexOf('}}\n{{'))
    const version = /\|\s*game\s*=\s*([^\n|]+)/.exec(header)?.[1].trim()
    if (!version || !partyKeys.includes(version)) return []
    const end = block.indexOf('{{Party/end')
    const team = parsePartyMembers(end < 0 ? block : block.slice(0, end))
    const name = /\|\s*name\s*=([^\n]*)/.exec(header)?.[1] ?? ''
    return team.length ? [{ team, named: name.includes(leader), isLeader: /Leader/.test(header) }] : []
  })
  // pelo nome (há ginásios com mais de um líder); senão, quem estiver marcado como líder
  return (battles.find((b) => b.named) ?? battles.find((b) => b.isLeader))?.team ?? []
}

async function loadGyms(game: ImportedGameId): Promise<ImportedGym[]> {
  const { gyms, partyKeys } = IMPORTABLE[game]
  const pageOf = (town: string, page?: string) => page ?? `${town} Gym`
  const pages = await wikiPages(gyms.map(([town, , , page]) => pageOf(town, page)))
  return gyms.map(([town, leader, type, page], index) => {
    const team = leaderTeam(pages.get(pageOf(town, page)) ?? '', partyKeys, leader)
    if (!team.length) throw new Error(`Sem o time de ${leader} na Bulbapedia`)
    return { id: `${game}:${town.toLowerCase()}`, order: index + 1, town, leader, type, team }
  })
}

/** cadastra o jogo e a Pokédex dele: os times só aceitam quem está em pokemon_games */
async function saveDex(pool: pg.Pool, game: ImportedGameId, dex: NonNullable<ImportedData['dex']>) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query('INSERT INTO games (id, name) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING', [game, IMPORTABLE[game].name])
    await client.query(
      `INSERT INTO pokemon (id, name, sprite_url)
       SELECT id, name, $3 || '/pokemon/other/official-artwork/' || id || '.png' FROM unnest($1::int[], $2::text[]) AS t (id, name)
       ON CONFLICT (id) DO NOTHING`,
      [dex.map((p) => p.id), dex.map((p) => p.name), SPRITES])
    await client.query(
      'INSERT INTO pokemon_games (pokemon_id, game_id) SELECT unnest($1::int[]), $2::text ON CONFLICT DO NOTHING',
      [dex.map((p) => p.id), game])
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    client.release()
  }
}

/** Executa um passo e devolve quantas coisas ele encontrou. Os passos rodam na ordem de IMPORT_STEPS. */
export async function runImportStep(pool: pg.Pool, userId: number, game: ImportedGameId, step: ImportStep): Promise<number> {
  const save = (data: ImportedData, ready = false) => pool.query(
    'UPDATE imported_games SET data = data || $3::jsonb, ready = ready OR $4, imported_at = now() WHERE user_id = $1 AND game_id = $2',
    [userId, game, JSON.stringify(data), ready])

  if (step === 'dex') {
    const dex = await loadDex(game)
    await saveDex(pool, game, dex)
    await pool.query('INSERT INTO imported_games (user_id, game_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, game])
    await save({ dex })
    return dex.length
  }

  const { rows } = await pool.query('SELECT data FROM imported_games WHERE user_id = $1 AND game_id = $2', [userId, game])
  const data = rows[0]?.data as ImportedData | undefined
  if (step === 'routes' && data?.dex) {
    const routes = await loadRoutes(game, data.dex)
    await save({ routes })
    return routes.length
  }
  if (step === 'items' && data?.routes) {
    const { routes, items } = await loadItems(game, data.routes)
    // locais sem encontro nem item (casas, cidades vazias) ficam de fora
    await save({ routes: routes.filter((r) => r.wild.length || r.items.length), items })
    return items.length
  }
  if (step === 'gyms' && data?.items) {
    const gyms = await loadGyms(game)
    await save({ gyms }, true)
    return gyms.length
  }
  throw new Error(`Passo fora de ordem: ${step}`)
}
