// Os iniciais de cada jogo (número na Pokédex).
import { IMPORTABLE } from '../shared/imports'
import { isBase } from './games'
import type { GameId } from './types'

const BY_REGION: Record<string, number[]> = {
  kanto: [1, 4, 7], johto: [152, 155, 158], hoenn: [252, 255, 258], sinnoh: [387, 390, 393],
  unova: [495, 498, 501], kalos: [650, 653, 656], alola: [722, 725, 728], galar: [810, 813, 816], hisui: [722, 155, 501],
}
const LETS_GO = [25, 133]

export function startersOf(game: GameId): number[] {
  if (game === 'sv') return [906, 909, 912]
  if (game === 'za') return [152, 498, 158]
  if (IMPORTABLE[game].versionGroup.startsWith('lets-go')) return LETS_GO
  return BY_REGION[IMPORTABLE[game].regions[0]] ?? []
}

/** o inicial e as evoluções dele; os de Let's Go não têm linha em sequência */
export function starterLine(game: GameId, starter: number): number[] {
  const single = !isBase(game) && IMPORTABLE[game].versionGroup.startsWith('lets-go')
  return single ? [starter] : [starter, starter + 1, starter + 2]
}

export const allStarterLines = (game: GameId) => new Set(startersOf(game).flatMap((id) => starterLine(game, id)))
