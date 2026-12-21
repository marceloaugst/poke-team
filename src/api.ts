import { fetchPokemon } from '../shared/pokeapi'
import type { Pokemon } from './types'

export { TYPE_NAMES } from '../shared/pokeapi'

const CACHE_KEY = 'pokedex-times:pokemon:v1'
const CACHE_TTL = 7 * 24 * 60 * 60 * 1000

export const spriteUrl = (id: number) =>
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`

function readCache(): Pokemon[] | null {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null')
    return cached && Date.now() - cached.savedAt < CACHE_TTL ? cached.data : null
  } catch {
    return null
  }
}

export async function loadPokemon(): Promise<Pokemon[]> {
  const cached = readCache()
  if (cached) return cached

  const data = await fetchPokemon()
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data }))
  } catch {
    // sem espaço no navegador: segue sem cache
  }
  return data
}
