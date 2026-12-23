// Leitura da PokéAPI, usada pelo navegador (src/api.ts) e pela carga do banco (server/setup.ts).

import type { ImportedGameId } from './imports.ts'

/** jogos que já vêm no app */
export type BaseGameId = 'sv' | 'za'
export type GameId = BaseGameId | ImportedGameId

export interface Pokemon {
  id: number
  name: string
  types: string[]
  games: GameId[]
}

export const POKEDEXES: Record<BaseGameId, string[]> = {
  sv: ['paldea', 'kitakami', 'blueberry'],
  za: ['lumiose-city', 'hyperspace'],
}

export const TYPE_NAMES: Record<string, string> = {
  normal: 'Normal', fire: 'Fogo', water: 'Água', electric: 'Elétrico', grass: 'Planta',
  ice: 'Gelo', fighting: 'Lutador', poison: 'Venenoso', ground: 'Terrestre',
  flying: 'Voador', psychic: 'Psíquico', bug: 'Inseto', rock: 'Pedra', ghost: 'Fantasma',
  dragon: 'Dragão', dark: 'Sombrio', steel: 'Aço', fairy: 'Fada',
}

const API = 'https://pokeapi.co/api/v2'

interface PokedexResponse {
  pokemon_entries: { pokemon_species: { name: string; url: string } }[]
}

interface TypeResponse {
  pokemon: { slot: number; pokemon: { url: string } }[]
}

const idFromUrl = (url: string) => Number(url.split('/').filter(Boolean).pop())

const formatName = (slug: string) =>
  slug.split('-').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ')

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API}/${path}`)
  if (!response.ok) throw new Error(`PokéAPI respondeu ${response.status} em /${path}`)
  return response.json() as Promise<T>
}

/** Os 18 endpoints de tipo cobrem todos os pokémon sem precisar de uma requisição por pokémon. */
export async function fetchTypes(): Promise<Map<number, string[]>> {
  const names = Object.keys(TYPE_NAMES)
  const responses = await Promise.all(names.map((n) => getJson<TypeResponse>(`type/${n}`)))
  const types = new Map<number, string[]>()
  responses.forEach((response, index) => {
    for (const { slot, pokemon } of response.pokemon) {
      const id = idFromUrl(pokemon.url)
      const list = types.get(id) ?? []
      list[slot - 1] = names[index]
      types.set(id, list)
    }
  })
  return types
}

export async function fetchPokemon(): Promise<Pokemon[]> {
  const dexRequests = (Object.keys(POKEDEXES) as BaseGameId[]).flatMap((game) =>
    POKEDEXES[game].map(async (dex) => ({
      game,
      response: await getJson<PokedexResponse>(`pokedex/${dex}`),
    })),
  )
  const [dexes, types] = await Promise.all([Promise.all(dexRequests), fetchTypes()])

  const byId = new Map<number, Pokemon>()
  for (const { game, response } of dexes) {
    for (const { pokemon_species } of response.pokemon_entries) {
      const id = idFromUrl(pokemon_species.url)
      const pokemon = byId.get(id) ?? {
        id,
        name: formatName(pokemon_species.name),
        types: (types.get(id) ?? []).filter(Boolean),
        games: [] as GameId[],
      }
      if (!pokemon.games.includes(game)) pokemon.games.push(game)
      byId.set(id, pokemon)
    }
  }
  return [...byId.values()].sort((a, b) => a.id - b.id)
}
