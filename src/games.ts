import { createContext, useContext, type CSSProperties } from 'react'
import logoScarlet from './assets/logo-scarlet.png'
import logoZa from './assets/logo-za.png'
import { IMPORTABLE, IMPORTABLE_IDS, type ImportedGameId } from '../shared/imports'
import type { BaseGameId, GameId } from './types'

export const GAMES = {
  sv: { name: 'Scarlet', logo: logoScarlet, color: 'var(--sv)' },
  za: { name: 'Legends Z-A', logo: logoZa, color: 'var(--za)' },
  ...Object.fromEntries(IMPORTABLE_IDS.map((id) => [id, { name: IMPORTABLE[id].name, color: IMPORTABLE[id].color }])),
} as Record<GameId, { name: string; color: string; logo?: string }>

export const BASE_GAMES: BaseGameId[] = ['sv', 'za']
export const ALL_GAMES: GameId[] = [...BASE_GAMES, ...IMPORTABLE_IDS]
export const TEAM_SIZE = 6
export const isBase = (game: GameId): game is BaseGameId => game === 'sv' || game === 'za'
/** para onde um pokémon do time pode ser movido; jogos importados não trocam entre si */
export const otherGame = (game: GameId): BaseGameId | null => (game === 'sv' ? 'za' : game === 'za' ? 'sv' : null)
/** cor do jogo nos botões e painéis */
export const gameStyle = (game: GameId) => ({ '--game': GAMES[game].color }) as CSSProperties

/** jogos habilitados: os do app mais os que o usuário importou */
export const GameIdsContext = createContext<GameId[]>(BASE_GAMES)
export const useGameIds = () => useContext(GameIdsContext)

/** logos enviadas pelo usuário para os jogos importados */
export const GameLogosContext = createContext<Partial<Record<GameId, string>>>({})
export const useGameLogo = () => {
  const logos = useContext(GameLogosContext)
  return (game: GameId) => GAMES[game].logo ?? logos[game]
}
export type { ImportedGameId }
