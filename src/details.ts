// Dados da ficha, lidos da PokéAPI só quando ela é aberta.
import { TYPE_NAMES } from '../shared/pokeapi'
import { IMPORTABLE, IMPORTABLE_IDS } from '../shared/imports'
import type { GameId } from './types'

const API = 'https://pokeapi.co/api/v2'
const cache = new Map<string, Promise<any>>()

function get(path: string): Promise<any> {
  let request = cache.get(path)
  if (!request) {
    request = fetch(`${API}/${path}`).then((r) => {
      if (!r.ok) throw new Error(`PokéAPI respondeu ${r.status}`)
      return r.json()
    })
    request.catch(() => cache.delete(path))
    cache.set(path, request)
  }
  return request
}

const VERSION_GROUPS = {
  sv: ['scarlet-violet', 'the-teal-mask', 'the-indigo-disk'],
  za: ['legends-za', 'mega-dimension'],
  ...Object.fromEntries(IMPORTABLE_IDS.map((id) => [id, [IMPORTABLE[id].versionGroup]])),
} as Record<GameId, string[]>

export const STATS = [
  ['hp', 'HP'], ['attack', 'Ataque'], ['defense', 'Defesa'],
  ['special-attack', 'Atq. Esp.'], ['special-defense', 'Def. Esp.'], ['speed', 'Velocidade'],
] as const

export interface Nature {
  name: string
  up: string | null
  down: string | null
}

export interface Move {
  name: string
  type: string
  category: 'physical' | 'special' | 'status'
  power: number | null
  accuracy: number | null
  pp: number
}

export interface LevelMove extends Move {
  level: number
}

export interface Details {
  base: Record<string, number>
  abilities: { name: string; hidden: boolean; effect: string }[]
  moves: Record<GameId, { byLevel: LevelMove[]; machine: string[]; egg: string[] }>
  natures: Nature[]
}

const title = (slug: string) =>
  slug.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ')

/** Tipo, poder, precisão e PP de um golpe. */
export async function loadMove(slug: string): Promise<Move> {
  const data = await get(`move/${slug}`)
  return { name: title(slug), type: data.type.name, category: data.damage_class.name, power: data.power, accuracy: data.accuracy, pp: data.pp }
}

export interface Mega {
  id: number
  name: string
  types: string[]
  base: Record<string, number>
}

/** Formas Mega da espécie (vazio para quem não tem). */
export async function loadMegas(id: number): Promise<Mega[]> {
  const species = await get(`pokemon-species/${id}`)
  const forms = species.varieties.filter((v: any) => /-mega(-[xyz])?$/.test(v.pokemon.name))
  return Promise.all(
    forms.map(async (v: any) => {
      const data = await get(`pokemon/${v.pokemon.name}`)
      return {
        id: data.id,
        name: title(data.name),
        types: data.types.map((t: any) => t.type.name),
        base: Object.fromEntries(data.stats.map((s: any) => [s.stat.name, s.base_stat])),
      }
    }),
  )
}

/** Multiplicador do dano que um pokémon com estes tipos recebe de cada tipo de golpe. */
export async function loadEffectiveness(types: string[]): Promise<Record<string, number>> {
  const result = Object.fromEntries(Object.keys(TYPE_NAMES).map((t) => [t, 1]))
  for (const { damage_relations: d } of await Promise.all(types.map((t) => get(`type/${t}`)))) {
    for (const { name } of d.double_damage_from) result[name] *= 2
    for (const { name } of d.half_damage_from) result[name] *= 0.5
    for (const { name } of d.no_damage_from) result[name] = 0
  }
  return result
}

export async function loadDetails(id: number): Promise<Details> {
  const [pokemon, natureList] = await Promise.all([get(`pokemon/${id}`), get('nature?limit=25')])

  const natures: Nature[] = (
    await Promise.all(natureList.results.map((n: any) => get(`nature/${n.name}`)))
  ).map((n: any) => ({
    name: title(n.name),
    up: n.increased_stat?.name ?? null,
    down: n.decreased_stat?.name ?? null,
  }))

  // efeitos em português; habilidade fora do arquivo aparece em inglês
  const abilityPt: Record<string, string> = (await import('./abilities-pt.json')).default
  const abilities = await Promise.all(
    pokemon.abilities.map(async (a: any) => {
      const data = await get(`ability/${a.ability.name}`)
      const english = (e: any) => e.language.name === 'en'
      return {
        name: title(a.ability.name),
        hidden: a.is_hidden,
        effect:
          abilityPt[a.ability.name] ??
          data.effect_entries.find(english)?.short_effect ??
          data.flavor_text_entries.find(english)?.flavor_text ?? '',
      }
    }),
  )

  const movesFor = async (game: GameId) => {
    const levels = new Map<string, { name: string; level: number }>()
    const machine = new Set<string>()
    const egg = new Set<string>()
    for (const { move, version_group_details } of pokemon.moves) {
      for (const d of version_group_details) {
        if (!VERSION_GROUPS[game].includes(d.version_group.name)) continue
        const method = d.move_learn_method.name
        if (method === 'level-up') {
          levels.set(`${move.name}:${d.level_learned_at}`, { name: move.name, level: d.level_learned_at })
        } else if (method === 'machine') machine.add(move.name)
        else if (method === 'egg') egg.add(move.name)
      }
    }
    const byLevel: LevelMove[] = await Promise.all(
      [...levels.values()].map(async ({ name, level }) => ({ ...(await loadMove(name)), level })),
    )
    byLevel.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))
    return { byLevel, machine: [...machine].sort(), egg: [...egg].sort() }
  }

  const games = Object.keys(VERSION_GROUPS) as GameId[]
  const moves = Object.fromEntries(await Promise.all(games.map(async (g) => [g, await movesFor(g)]))) as Details['moves']

  return {
    base: Object.fromEntries(pokemon.stats.map((s: any) => [s.stat.name, s.base_stat])),
    abilities,
    moves,
    natures,
  }
}

/** Fórmula padrão dos jogos, com IV 31 e EV 0. */
export function statAt(stat: string, base: number, level: number, nature: Nature, id: number) {
  const common = Math.floor(((2 * base + 31) * level) / 100)
  if (stat === 'hp') return id === 292 ? 1 : common + level + 10 // Shedinja tem sempre 1
  const factor = nature.up === nature.down ? 1 : nature.up === stat ? 1.1 : nature.down === stat ? 0.9 : 1
  return Math.floor((common + 5) * factor)
}

/**
 * Status digitado, levado para outro nível ou natureza. Do valor anotado sai o quanto o pokémon
 * tem de IV + treino (EV/4), e a mesma fórmula é refeita no nível e na natureza novos.
 */
export function projectStat(
  stat: string, base: number, value: number,
  from: { level: number; nature: Nature }, to: { level: number; nature: Nature }, id: number,
) {
  if (from.level === to.level && from.nature.name === to.nature.name) return value
  if (stat === 'hp' && id === 292) return 1
  const factor = (nature: Nature) =>
    stat === 'hp' || nature.up === nature.down ? 1 : nature.up === stat ? 1.1 : nature.down === stat ? 0.9 : 1
  const flat = (level: number) => (stat === 'hp' ? level + 10 : 5)
  // menor parcela que dá o valor anotado (a folga evita erro de arredondamento do ponto flutuante)
  const common = stat === 'hp' ? value - flat(from.level) : Math.ceil(value / factor(from.nature) - 1e-9) - 5
  const grown = Math.floor((common * to.level) / from.level)
  return Math.max(1, Math.floor((grown + flat(to.level)) * factor(to.nature) + 1e-9))
}

// Descrição e efeito de um item, lidos só quando o modal abre. A PokéAPI não tem português:
// items-pt.json traz a tradução ([descrição, efeito]); item fora dele aparece em inglês.
export async function loadItemInfo(slug: string): Promise<{ effect: string; description: string }> {
  const translated = (await import('./items-pt.json')).default as unknown as Record<string, [string, string]>
  if (translated[slug]) {
    const [description, effect] = translated[slug]
    return { description, effect }
  }
  const data = await get(`item/${slug}`)
  const english = (e: any) => e.language.name === 'en'
  const clean = (text?: string) => (text ?? '').replace(/\s+/g, ' ').trim()
  return {
    effect: clean(data.effect_entries?.find(english)?.short_effect),
    description: clean(data.flavor_text_entries?.filter(english).at(-1)?.text),
  }
}

export interface Evolution {
  id: number
  name: string
  how: string // como evolui a partir do estágio anterior ('' para o primeiro)
  next: Evolution[]
}

const TRIGGERS: Record<string, string> = { trade: 'Troca', 'use-item': 'Item', 'level-up': 'Nível' }

function describeEvolution(details: any[]): string {
  // a PokéAPI lista um método por jogo, do mais antigo ao mais novo: vale o de SV/Z-A,
  // senão o padrão atual (ex.: Leafeon é Leaf Stone, não mais Eterna Forest)
  const games = [...VERSION_GROUPS.sv, ...VERSION_GROUPS.za]
  const d = details?.find((e) => games.includes(e.version_group?.name))
    ?? details?.find((e) => e.is_default)
    ?? details?.[0]
  if (!d) return ''
  const parts: string[] = []
  if (d.min_level) parts.push(`Nível ${d.min_level}`)
  if (d.item) parts.push(title(d.item.name))
  if (d.held_item) parts.push(`segurando ${title(d.held_item.name)}`)
  if (d.min_happiness) parts.push('amizade alta')
  if (d.known_move) parts.push(`sabendo ${title(d.known_move.name)}`)
  if (d.known_move_type) parts.push(`sabendo um golpe do tipo ${TYPE_NAMES[d.known_move_type.name as keyof typeof TYPE_NAMES]}`)
  if (d.time_of_day) parts.push(d.time_of_day === 'day' ? 'de dia' : 'de noite')
  if (d.location) parts.push(`em ${title(d.location.name)}`)
  if (!parts.length || d.trigger?.name === 'trade') parts.unshift(TRIGGERS[d.trigger?.name] ?? 'Especial')
  return parts.join(', ')
}

/** Linha evolutiva completa (PokéAPI), com ramificações como a do Eevee. */
export async function loadEvolutions(id: number): Promise<Evolution> {
  const species = await get(`pokemon-species/${id}`)
  const chain = await get(species.evolution_chain.url.split('/api/v2/')[1].replace(/\/$/, ''))
  const walk = (node: any): Evolution => ({
    id: Number(node.species.url.split('/').filter(Boolean).pop()),
    name: title(node.species.name),
    how: describeEvolution(node.evolution_details),
    next: node.evolves_to.map(walk),
  })
  return walk(chain.chain)
}

/** Só os status base (para avaliar a natureza no card do time). */
export async function loadBase(id: number): Promise<Record<string, number>> {
  const data = await get(`pokemon/${id}`)
  return Object.fromEntries(data.stats.map((s: any) => [s.stat.name, s.base_stat]))
}

/** Só as naturezas (para escolher ao adicionar ao time, sem carregar a ficha toda). */
export async function loadNatures(): Promise<Nature[]> {
  const list = await get('nature?limit=25')
  return (await Promise.all(list.results.map((n: any) => get(`nature/${n.name}`)))).map((n: any) => ({
    name: title(n.name),
    up: n.increased_stat?.name ?? null,
    down: n.decreased_stat?.name ?? null,
  }))
}
