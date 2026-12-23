// Batalhas contra o rival e qual é a próxima, pelo progresso marcado no Perfil.
import data from './rivals.json'
import { gymSteps, storyOrder, type Progress } from './progress'
import type { ImportedGame } from './useImports'
import type { Member } from './components/routes/types'
import type { GameId } from './types'

export interface Battle {
  stage: string
  place: string
  /** inicial do jogador para o qual o rival leva este time */
  player: number
  team: Pick<Member, 'dex' | 'name' | 'level' | 'types' | 'ability' | 'moves'>[]
}

const BY_GAME: Partial<Record<string, { rival: string; battles: Battle[] }>> = {
  firered: { rival: 'Blue', battles: data.frlg },
  leafgreen: { rival: 'Blue', battles: data.frlg },
  sv: { rival: 'Nemona', battles: data.sv },
  za: { rival: 'Urbain/Taunie', battles: data.za },
}

const STAGES: [string, string][] = [
  ['First', '1ª batalha'], ['Second', '2ª batalha'], ['Third', '3ª batalha'], ['Fourth', '4ª batalha'],
  ['Fifth', '5ª batalha'], ['Sixth', '6ª batalha'], ['Seventh', '7ª batalha'], ['Eighth', 'Campeão'], ['Ninth', 'Campeão (revanche)'],
  ['Reward', 'Partida de recompensa'],
]
export const stageName = (stage: string) => STAGES.find(([key]) => stage.startsWith(key))?.[1] ?? stage

export const rivalOf = (game: GameId) => BY_GAME[game]

export const topLevel = (battle: Battle) => Math.max(...battle.team.map((m) => m.level))

/** onde a batalha fica na ordem da história (os nomes da lista de lugares) */
function placeIndex(order: string[], battle: Battle) {
  // a 2ª passagem pela Rota 22 é no fim da história, a caminho da Liga
  const place = battle.place === 'Kanto Route 22' ? (topLevel(battle) > 30 ? 'Rota 23' : 'Rota 22')
    : battle.place === "Professor Oak's Laboratory" ? 'Pallet Town'
    : battle.place === 'Silph Co.' ? 'Saffron City'
    : battle.place
  return order.indexOf(place)
}

/** posição da próxima batalha na lista */
export function nextBattle(game: GameId, battles: Battle[], progress: Progress, imported: ImportedGame[]): number {
  const order = storyOrder(game)
  let next: number
  if (order) {
    const here = Math.max(0, order.indexOf(progress.city))
    next = battles.findIndex((b) => placeIndex(order, b) >= here)
  } else {
    // sem a ordem dos lugares: a primeira mais forte que o último líder vencido
    const beaten = Math.max(0, ...gymSteps(game, imported).filter((g) => progress.badges.includes(g.order)).map((g) => g.level))
    next = battles.findIndex((b) => topLevel(b) > beaten)
  }
  return next < 0 ? battles.length - 1 : next
}
