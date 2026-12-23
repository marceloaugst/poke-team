// Progresso em cada jogo (insígnias e cidade atual) e o que dá para alcançar a partir dele.
import gymData from './gyms.json'
import { IMPORTABLE } from '../shared/imports'
import { isBase } from './games'
import type { ImportedGame } from './useImports'
import type { GameId } from './types'

export interface Progress {
  city: string
  /** números (ordem) dos ginásios vencidos */
  badges: number[]
  /** número do inicial escolhido */
  starter?: number
  /** itens das rotas já pegos */
  items?: string[]
}
export const NO_PROGRESS: Progress = { city: '', badges: [] }

export interface GymStep { order: number; town: string; leader: string; type: string; level: number }

const topLevel = (team: { level: number | string }[]) => Math.max(0, ...team.map((m) => Number(m.level) || 0))

export function gymSteps(game: GameId, imported: ImportedGame[]): GymStep[] {
  if (!isBase(game)) {
    return (imported.find((g) => g.id === game)?.gyms ?? []).map((g) => ({
      order: g.order, town: g.town, leader: g.leader, type: g.type.toLowerCase(), level: topLevel(g.team),
    }))
  }
  if (game === 'sv') {
    return gymData.sv.map((g) => ({ order: g.order, town: g.town, leader: g.leader, type: g.type.toLowerCase(), level: topLevel(g.team) }))
  }
  return gymData.za.map((b, i) => ({ order: i + 1, town: b.location, leader: b.leader, type: '', level: topLevel(b.team) }))
}

// ordem em que os lugares aparecem na história; jogos fora daqui usam o nível do próximo líder
const KANTO = [
  'Pallet Town', 'Rota 1', 'Viridian City', 'Rota 22', 'Rota 2', 'Viridian Forest', 'Pewter City', 'Rota 3', 'Mt. Moon', 'Rota 4',
  'Cerulean City', 'Rota 24', 'Rota 25', 'Rota 5', 'Rota 6', 'Vermilion City', 'S.S. Anne', 'Rota 11', "Diglett's Cave", 'Rota 9', 'Rota 10',
  'Rock Tunnel', 'Lavender Town', 'Rota 8', 'Rota 7', 'Celadon City', 'Pokémon Tower', 'Rota 12', 'Rota 13', 'Rota 14', 'Rota 15',
  'Rota 16', 'Rota 17', 'Rota 18', 'Fuchsia City', 'Safari Zone', 'Saffron City', 'Kanto Power Plant', 'Rota 19', 'Rota 20',
  'Seafoam Islands', 'Cinnabar Island', 'Pokémon Mansion', 'Rota 21', 'Rota 23', 'Victory Road', 'Indigo Plateau',
]
const HOENN = [
  'Littleroot Town', 'Rota 101', 'Oldale Town', 'Rota 103', 'Rota 102', 'Petalburg City', 'Rota 104', 'Petalburg Woods', 'Rustboro City',
  'Rota 116', 'Rusturf Tunnel', 'Dewford Town', 'Granite Cave', 'Rota 106', 'Rota 107', 'Rota 109', 'Slateport City', 'Rota 110',
  'Mauville City', 'Rota 117', 'Rota 111', 'Rota 112', 'Fiery Path', 'Rota 113', 'Fallarbor Town', 'Rota 114', 'Meteor Falls', 'Rota 115',
  'Lavaridge Town', 'Rota 105', 'Rota 108', 'Rota 118', 'Rota 119', 'Fortree City', 'Rota 120', 'Rota 121', 'Rota 122', 'Mt. Pyre',
  'Rota 123', 'Lilycove City', 'Rota 124', 'Mossdeep City', 'Rota 125', 'Shoal Cave', 'Rota 126', 'Rota 127', 'Rota 128',
  'Sootopolis City', 'Seafloor Cavern', 'Rota 129', 'Rota 130', 'Rota 131', 'Victory Road', 'Ever Grande City',
]

export function storyOrder(game: GameId): string[] | null {
  if (isBase(game)) return null
  const [region, other] = IMPORTABLE[game].regions
  if (other) return null // HeartGold/SoulSilver misturam Johto e Kanto
  return region === 'kanto' ? KANTO : region === 'hoenn' ? HOENN : null
}

export function cityOptions(game: GameId, imported: ImportedGame[]): string[] {
  const order = storyOrder(game)
  if (order) return order.filter((name) => / (City|Town|Island)$|Plateau$/.test(name))
  return [...new Set(gymSteps(game, imported).map((g) => g.town))]
}

/** ginásio da cidade na lista de lugares ("Pewter" e "Pewter City") */
const townIndex = (order: string[], town: string) => order.findIndex((name) => name === town || name.startsWith(`${town} `))

/**
 * Lugares da história que já dá para visitar: até a cidade do próximo ginásio (ou a atual, se
 * estiver mais adiante). Devolve também a posição da cidade atual, para ordenar por proximidade.
 */
export function reachable(order: string[], progress: Progress, gyms: GymStep[]) {
  const here = Math.max(0, order.indexOf(progress.city))
  const next = gyms.find((g) => !progress.badges.includes(g.order))
  const limit = next ? townIndex(order, next.town) : order.length - 1
  return { places: order.slice(0, Math.max(here, limit) + 1), here }
}

/** imagem da insígnia (PokéAPI), quando há */
export function badgeImage(game: GameId, order: number): string | null {
  if (isBase(game)) return null
  const region = IMPORTABLE[game].regions[0]
  const n = order > 8
    ? (region === 'johto' ? order - 8 : null)
    : region === 'kanto' ? order : region === 'johto' ? order + 8 : region === 'hoenn' ? order + 16 : null
  return n === null ? null : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/badges/${n}.png`
}
