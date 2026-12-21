// Dados da ficha, lidos da PokéAPI só quando ela é aberta.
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

const VERSION_GROUPS: Record<GameId, string[]> = {
  sv: ['scarlet-violet', 'the-teal-mask', 'the-indigo-disk'],
  za: ['legends-za', 'mega-dimension'],
}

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
  level: number
  name: string
  type: string
  power: number | null
  accuracy: number | null
  pp: number
}

export interface Details {
  base: Record<string, number>
  abilities: { name: string; hidden: boolean; effect: string }[]
  moves: Record<GameId, { byLevel: Move[]; machine: string[]; egg: string[] }>
  natures: Nature[]
}

const title = (slug: string) =>
  slug.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ')

export async function loadDetails(id: number): Promise<Details> {
  const [pokemon, natureList] = await Promise.all([get(`pokemon/${id}`), get('nature?limit=25')])

  const natures: Nature[] = (
    await Promise.all(natureList.results.map((n: any) => get(`nature/${n.name}`)))
  ).map((n: any) => ({
    name: title(n.name),
    up: n.increased_stat?.name ?? null,
    down: n.decreased_stat?.name ?? null,
  }))

  const abilities = await Promise.all(
    pokemon.abilities.map(async (a: any) => {
      const data = await get(`ability/${a.ability.name}`)
      const english = (e: any) => e.language.name === 'en'
      return {
        name: title(a.ability.name),
        hidden: a.is_hidden,
        effect:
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
        } else if (method === 'machine') machine.add(title(move.name))
        else if (method === 'egg') egg.add(title(move.name))
      }
    }
    const byLevel: Move[] = await Promise.all(
      [...levels.values()].map(async ({ name, level }) => {
        const data = await get(`move/${name}`)
        return {
          level, name: title(name), type: data.type.name,
          power: data.power, accuracy: data.accuracy, pp: data.pp,
        }
      }),
    )
    byLevel.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))
    return { byLevel, machine: [...machine].sort(), egg: [...egg].sort() }
  }

  const [sv, za] = await Promise.all([movesFor('sv'), movesFor('za')])

  return {
    base: Object.fromEntries(pokemon.stats.map((s: any) => [s.stat.name, s.base_stat])),
    abilities,
    moves: { sv, za },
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
